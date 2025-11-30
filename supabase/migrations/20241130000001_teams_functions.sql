-- =====================================================
-- Teams Management Functions
-- =====================================================
-- Migration: 20241130000001_teams_functions.sql
-- Purpose: Create database functions for teams CRUD operations
-- Dependencies: template schema (teams table)
-- =====================================================

-- =====================================================
-- 1. LIST TEAMS
-- =====================================================
-- List teams with filtering, pagination, and member counts
CREATE OR REPLACE FUNCTION list_teams(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    id UUID,
    name VARCHAR,
    description TEXT,
    settings JSONB,
    is_active BOOLEAN,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    member_count BIGINT,
    active_tickets_count BIGINT,
    total_count BIGINT
) AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_is_active BOOLEAN;
    v_sort_by TEXT;
    v_sort_order TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with dynamic filtering and sorting
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id,
            t.name,
            t.description,
            t.settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            COALESCE(member_counts.count, 0) as member_count,
            COALESCE(ticket_counts.count, 0) as active_tickets_count,
            COUNT(*) OVER() as total_count
        FROM %I.teams t
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.users
            WHERE is_active = true
            GROUP BY team_id
        ) member_counts ON t.id = member_counts.team_id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY team_id
        ) ticket_counts ON t.id = ticket_counts.team_id
        WHERE ($1 IS NULL OR t.name ILIKE $1 OR t.description ILIKE $1)
          AND ($2 IS NULL OR t.is_active = $2)
        ORDER BY %I %s
        LIMIT $3 OFFSET $4
    ', v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING 
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_is_active,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. CREATE TEAM
-- =====================================================
-- Create a new team with validation
CREATE OR REPLACE FUNCTION create_team(
    p_tenant_id UUID,
    p_team_data JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_team_id UUID;
    v_name VARCHAR;
    v_description TEXT;
    v_settings JSONB;
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Extract and validate data
    v_name := TRIM(p_team_data->>'name');
    v_description := TRIM(p_team_data->>'description');
    v_settings := COALESCE(p_team_data->'settings', '{}'::JSONB);

    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Team name must be at least 2 characters long';
    END IF;

    -- Check for duplicate name
    EXECUTE format('
        SELECT id FROM %I.teams WHERE LOWER(name) = LOWER($1)
    ', v_schema_name) INTO v_team_id USING v_name;

    IF v_team_id IS NOT NULL THEN
        RAISE EXCEPTION 'Team name already exists: %', v_name;
    END IF;

    -- Insert team
    EXECUTE format('
        INSERT INTO %I.teams (name, description, settings, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, true, NOW(), NOW())
        RETURNING id, name, description, settings, is_active, created_at, updated_at
    ', v_schema_name)
    INTO v_result
    USING v_name, v_description, v_settings;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'CREATE_TEAM',
        'teams',
        (v_result->>'id')::UUID,
        jsonb_build_object(
            'name', v_name,
            'description', v_description,
            'settings', v_settings
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. GET TEAM
-- =====================================================
-- Get single team with details
CREATE OR REPLACE FUNCTION get_team(
    p_tenant_id UUID,
    p_team_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get team with member and ticket counts
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', t.id,
            ''name'', t.name,
            ''description'', t.description,
            ''settings'', t.settings,
            ''is_active'', t.is_active,
            ''created_at'', t.created_at,
            ''updated_at'', t.updated_at,
            ''member_count'', COALESCE(member_counts.count, 0),
            ''active_tickets_count'', COALESCE(ticket_counts.count, 0),
            ''members'', COALESCE(members.members, ''[]''::jsonb)
        )
        FROM %I.teams t
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.users
            WHERE is_active = true
            GROUP BY team_id
        ) member_counts ON t.id = member_counts.team_id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY team_id
        ) ticket_counts ON t.id = ticket_counts.team_id
        LEFT JOIN (
            SELECT 
                team_id,
                jsonb_agg(
                    jsonb_build_object(
                        ''id'', id,
                        ''name'', name,
                        ''email'', email,
                        ''role'', role,
                        ''avatar_url'', avatar_url
                    )
                ) as members
            FROM %I.users
            WHERE is_active = true
            GROUP BY team_id
        ) members ON t.id = members.team_id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. UPDATE TEAM
-- =====================================================
-- Update team with audit logging
CREATE OR REPLACE FUNCTION update_team(
    p_tenant_id UUID,
    p_team_id UUID,
    p_updates JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_old_values JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get old values for audit
    EXECUTE format('
        SELECT jsonb_build_object(
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active
        )
        FROM %I.teams WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_team_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Update team (only allowed fields)
    EXECUTE format('
        UPDATE %I.teams
        SET 
            name = COALESCE(TRIM($1->>''name''), name),
            description = COALESCE(TRIM($1->>''description''), description),
            settings = COALESCE($1->''settings'', settings),
            is_active = COALESCE(($1->>''is_active'')::BOOLEAN, is_active),
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_team_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'UPDATE_TEAM',
        'teams',
        p_team_id,
        jsonb_build_object(
            'old', v_old_values,
            'new', p_updates
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. DELETE TEAM (Soft Delete)
-- =====================================================
-- Soft delete team by marking as inactive
CREATE OR REPLACE FUNCTION delete_team(
    p_tenant_id UUID,
    p_team_id UUID,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_team_name VARCHAR;
    v_member_count BIGINT;
    v_active_tickets BIGINT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Check if team exists and get info
    EXECUTE format('
        SELECT name FROM %I.teams WHERE id = $1
    ', v_schema_name) INTO v_team_name USING p_team_id;

    IF v_team_name IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Check for active members
    EXECUTE format('
        SELECT COUNT(*) FROM %I.users WHERE team_id = $1 AND is_active = true
    ', v_schema_name) INTO v_member_count USING p_team_id;

    -- Check for active tickets
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets 
        WHERE team_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', v_schema_name) INTO v_active_tickets USING p_team_id;

    IF v_member_count > 0 OR v_active_tickets > 0 THEN
        RAISE EXCEPTION 'Cannot delete team with active members (%) or tickets (%)', v_member_count, v_active_tickets;
    END IF;

    -- Soft delete (mark as inactive)
    EXECUTE format('
        UPDATE %I.teams SET is_active = false, updated_at = NOW() WHERE id = $1
    ', v_schema_name) USING p_team_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'DELETE_TEAM',
        'teams',
        p_team_id,
        jsonb_build_object('team_name', v_team_name)
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Team deleted successfully',
        'team_id', p_team_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. ADD TEAM MEMBER
-- =====================================================
-- Add user to team
CREATE OR REPLACE FUNCTION add_team_member(
    p_tenant_id UUID,
    p_team_id UUID,
    p_user_id UUID,
    p_added_by UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_team_name VARCHAR;
    v_user_name VARCHAR;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Verify team exists
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
    INTO v_team_name USING p_team_id;

    IF v_team_name IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Verify user exists
    EXECUTE format('SELECT name FROM %I.users WHERE id = $1 AND is_active = true', v_schema_name)
    INTO v_user_name USING p_user_id;

    IF v_user_name IS NULL THEN
        RAISE EXCEPTION 'User not found or inactive: %', p_user_id;
    END IF;

    -- Add user to team
    EXECUTE format('
        UPDATE %I.users SET team_id = $1, updated_at = NOW() WHERE id = $2
    ', v_schema_name) USING p_team_id, p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_added_by,
        'ADD_TEAM_MEMBER',
        'teams',
        p_team_id,
        jsonb_build_object(
            'team_name', v_team_name,
            'user_id', p_user_id,
            'user_name', v_user_name
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User added to team successfully',
        'team_id', p_team_id,
        'user_id', p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 7. REMOVE TEAM MEMBER
-- =====================================================
-- Remove user from team
CREATE OR REPLACE FUNCTION remove_team_member(
    p_tenant_id UUID,
    p_team_id UUID,
    p_user_id UUID,
    p_removed_by UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_team_name VARCHAR;
    v_user_name VARCHAR;
    v_active_tickets BIGINT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get team name
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
    INTO v_team_name USING p_team_id;

    -- Get user name
    EXECUTE format('SELECT name FROM %I.users WHERE id = $1', v_schema_name)
    INTO v_user_name USING p_user_id;

    -- Check for active assigned tickets
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', v_schema_name) INTO v_active_tickets USING p_user_id;

    IF v_active_tickets > 0 THEN
        RAISE EXCEPTION 'Cannot remove user from team with % active assigned tickets. Reassign tickets first.', v_active_tickets;
    END IF;

    -- Remove user from team
    EXECUTE format('
        UPDATE %I.users SET team_id = NULL, updated_at = NOW() WHERE id = $1
    ', v_schema_name) USING p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_removed_by,
        'REMOVE_TEAM_MEMBER',
        'teams',
        p_team_id,
        jsonb_build_object(
            'team_name', v_team_name,
            'user_id', p_user_id,
            'user_name', v_user_name
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User removed from team successfully',
        'team_id', p_team_id,
        'user_id', p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Grant execute permissions to authenticated users
-- =====================================================
GRANT EXECUTE ON FUNCTION list_teams(UUID, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION create_team(UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_team(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION update_team(UUID, UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_team(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION add_team_member(UUID, UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION remove_team_member(UUID, UUID, UUID, UUID) TO authenticated;

-- =====================================================
-- Comments for documentation
-- =====================================================
COMMENT ON FUNCTION list_teams IS 'List teams with filtering, pagination, member counts, and active ticket counts';
COMMENT ON FUNCTION create_team IS 'Create a new team with validation and audit logging';
COMMENT ON FUNCTION get_team IS 'Get single team with full details including members';
COMMENT ON FUNCTION update_team IS 'Update team details with audit logging';
COMMENT ON FUNCTION delete_team IS 'Soft delete team (mark as inactive) with validation';
COMMENT ON FUNCTION add_team_member IS 'Add user to team with validation and audit logging';
COMMENT ON FUNCTION remove_team_member IS 'Remove user from team with active ticket validation';
