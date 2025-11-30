-- =====================================================
-- Users Management Functions
-- =====================================================
-- Migration: 20241130000002_users_functions.sql
-- Purpose: Create database functions for tenant users CRUD operations
-- Dependencies: template schema (users table)
-- =====================================================

-- =====================================================
-- 1. LIST TENANT USERS
-- =====================================================
-- List users in tenant with filtering and pagination
CREATE OR REPLACE FUNCTION list_tenant_users(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    id UUID,
    name VARCHAR,
    email VARCHAR,
    role VARCHAR,
    status VARCHAR,
    team_id UUID,
    avatar_url TEXT,
    phone VARCHAR,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    team_name VARCHAR,
    assigned_tickets_count BIGINT,
    total_count BIGINT
) AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_role TEXT;
    v_status TEXT;
    v_team_id UUID;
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
    v_role := p_filters->>'role';
    v_status := p_filters->>'status';
    v_team_id := (p_filters->>'team_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with dynamic filtering
    RETURN QUERY EXECUTE format('
        SELECT 
            u.id,
            u.name,
            u.email,
            u.role,
            u.status,
            u.team_id,
            u.avatar_url,
            u.phone,
            u.last_login,
            u.created_at,
            u.updated_at,
            t.name as team_name,
            COALESCE(ticket_counts.count, 0) as assigned_tickets_count,
            COUNT(*) OVER() as total_count
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        LEFT JOIN (
            SELECT assignee_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY assignee_id
        ) ticket_counts ON u.id = ticket_counts.assignee_id
        WHERE ($1 IS NULL OR u.name ILIKE $1 OR u.email ILIKE $1)
          AND ($2 IS NULL OR u.role = $2)
          AND ($3 IS NULL OR u.status = $3)
          AND ($4 IS NULL OR u.team_id = $4)
        ORDER BY %I %s
        LIMIT $5 OFFSET $6
    ', v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING 
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_role,
        v_status,
        v_team_id,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. CREATE TENANT USER
-- =====================================================
-- Create a new user in tenant
CREATE OR REPLACE FUNCTION create_tenant_user(
    p_tenant_id UUID,
    p_user_data JSONB,
    p_creator_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_user_id UUID;
    v_email VARCHAR;
    v_name VARCHAR;
    v_role VARCHAR;
    v_team_id UUID;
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
    v_email := TRIM(LOWER(p_user_data->>'email'));
    v_name := TRIM(p_user_data->>'name');
    v_role := COALESCE(p_user_data->>'role', 'customer');
    v_team_id := (p_user_data->>'team_id')::UUID;

    -- Validate email
    IF v_email IS NULL OR v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$' THEN
        RAISE EXCEPTION 'Invalid email address: %', v_email;
    END IF;

    -- Validate name
    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Name must be at least 2 characters long';
    END IF;

    -- Validate role
    IF v_role NOT IN ('customer', 'support_agent', 'support_manager', 'system_admin') THEN
        RAISE EXCEPTION 'Invalid role: %', v_role;
    END IF;

    -- Check for duplicate email
    EXECUTE format('
        SELECT id FROM %I.users WHERE LOWER(email) = LOWER($1)
    ', v_schema_name) INTO v_user_id USING v_email;

    IF v_user_id IS NOT NULL THEN
        RAISE EXCEPTION 'Email already exists: %', v_email;
    END IF;

    -- Insert user
    EXECUTE format('
        INSERT INTO %I.users (
            email, name, role, team_id, status, 
            avatar_url, phone, settings,
            created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, ''active'', $5, $6, $7, NOW(), NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''email'', email,
            ''name'', name,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''avatar_url'', avatar_url,
            ''phone'', phone,
            ''created_at'', created_at
        )
    ', v_schema_name)
    INTO v_result
    USING 
        v_email, 
        v_name, 
        v_role, 
        v_team_id,
        p_user_data->>'avatar_url',
        p_user_data->>'phone',
        COALESCE(p_user_data->'settings', '{}'::JSONB);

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
        p_creator_id,
        'CREATE_USER',
        'users',
        (v_result->>'id')::UUID,
        jsonb_build_object(
            'email', v_email,
            'name', v_name,
            'role', v_role
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. GET TENANT USER
-- =====================================================
-- Get single user with statistics
CREATE OR REPLACE FUNCTION get_tenant_user(
    p_tenant_id UUID,
    p_user_id UUID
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

    -- Get user with statistics
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', u.id,
            ''email'', u.email,
            ''name'', u.name,
            ''role'', u.role,
            ''status'', u.status,
            ''team_id'', u.team_id,
            ''avatar_url'', u.avatar_url,
            ''phone'', u.phone,
            ''settings'', u.settings,
            ''last_login'', u.last_login,
            ''created_at'', u.created_at,
            ''updated_at'', u.updated_at,
            ''team'', CASE 
                WHEN t.id IS NOT NULL THEN jsonb_build_object(
                    ''id'', t.id,
                    ''name'', t.name
                )
                ELSE NULL
            END,
            ''statistics'', jsonb_build_object(
                ''assigned_tickets'', COALESCE(stats.assigned_count, 0),
                ''resolved_tickets'', COALESCE(stats.resolved_count, 0),
                ''open_tickets'', COALESCE(stats.open_count, 0)
            )
        )
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        LEFT JOIN (
            SELECT 
                assignee_id,
                COUNT(*) FILTER (WHERE status IN (''open'', ''in_progress'', ''pending'')) as assigned_count,
                COUNT(*) FILTER (WHERE status = ''resolved'') as resolved_count,
                COUNT(*) FILTER (WHERE status = ''open'') as open_count
            FROM %I.tickets
            WHERE assignee_id = $1
            GROUP BY assignee_id
        ) stats ON u.id = stats.assignee_id
        WHERE u.id = $1
    ', v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_user_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. UPDATE TENANT USER
-- =====================================================
-- Update user details with audit logging
CREATE OR REPLACE FUNCTION update_tenant_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_updates JSONB,
    p_updater_id UUID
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
            ''email'', email,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''phone'', phone
        )
        FROM %I.users WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_user_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Update user (only allowed fields)
    EXECUTE format('
        UPDATE %I.users
        SET 
            name = COALESCE(TRIM($1->>''name''), name),
            email = COALESCE(TRIM(LOWER($1->>''email'')), email),
            role = COALESCE($1->>''role'', role),
            team_id = COALESCE(($1->>''team_id'')::UUID, team_id),
            status = COALESCE($1->>''status'', status),
            avatar_url = COALESCE($1->>''avatar_url'', avatar_url),
            phone = COALESCE($1->>''phone'', phone),
            settings = COALESCE($1->''settings'', settings),
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''email'', email,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''phone'', phone,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_user_id;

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
        p_updater_id,
        'UPDATE_USER',
        'users',
        p_user_id,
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
-- 5. DEACTIVATE TENANT USER
-- =====================================================
-- Deactivate user (soft delete)
CREATE OR REPLACE FUNCTION deactivate_tenant_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_deactivator_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_user_email VARCHAR;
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

    -- Check if user exists and get info
    EXECUTE format('
        SELECT email, name FROM %I.users WHERE id = $1
    ', v_schema_name) INTO v_user_email, v_user_name USING p_user_id;

    IF v_user_email IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Check for active assigned tickets
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', v_schema_name) INTO v_active_tickets USING p_user_id;

    IF v_active_tickets > 0 THEN
        RAISE EXCEPTION 'Cannot deactivate user with % active assigned tickets. Reassign tickets first.', v_active_tickets;
    END IF;

    -- Deactivate user
    EXECUTE format('
        UPDATE %I.users 
        SET status = ''inactive'', updated_at = NOW() 
        WHERE id = $1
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
        p_deactivator_id,
        'DEACTIVATE_USER',
        'users',
        p_user_id,
        jsonb_build_object(
            'user_email', v_user_email,
            'user_name', v_user_name,
            'active_tickets', v_active_tickets
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User deactivated successfully',
        'user_id', p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. GET USER STATISTICS
-- =====================================================
-- Get detailed user performance statistics
CREATE OR REPLACE FUNCTION get_user_statistics(
    p_tenant_id UUID,
    p_user_id UUID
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

    -- Get statistics
    EXECUTE format('
        SELECT jsonb_build_object(
            ''user_id'', $1,
            ''total_assigned'', COUNT(*),
            ''open_tickets'', COUNT(*) FILTER (WHERE status = ''open''),
            ''in_progress_tickets'', COUNT(*) FILTER (WHERE status = ''in_progress''),
            ''pending_tickets'', COUNT(*) FILTER (WHERE status = ''pending''),
            ''resolved_tickets'', COUNT(*) FILTER (WHERE status = ''resolved''),
            ''closed_tickets'', COUNT(*) FILTER (WHERE status = ''closed''),
            ''avg_resolution_time_hours'', EXTRACT(EPOCH FROM AVG(resolved_at - created_at))/3600 FILTER (WHERE resolved_at IS NOT NULL),
            ''avg_first_response_hours'', EXTRACT(EPOCH FROM AVG(first_response_at - created_at))/3600 FILTER (WHERE first_response_at IS NOT NULL),
            ''last_ticket_date'', MAX(created_at),
            ''this_week'', COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL ''7 days''),
            ''this_month'', COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL ''30 days'')
        )
        FROM %I.tickets
        WHERE assignee_id = $1
    ', v_schema_name)
    INTO v_result
    USING p_user_id;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN COALESCE(v_result, jsonb_build_object(
        'user_id', p_user_id,
        'total_assigned', 0,
        'message', 'No ticket data available'
    ));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Grant execute permissions to authenticated users
-- =====================================================
GRANT EXECUTE ON FUNCTION list_tenant_users(UUID, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION create_tenant_user(UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_tenant_user(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION update_tenant_user(UUID, UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION deactivate_tenant_user(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_statistics(UUID, UUID) TO authenticated;

-- =====================================================
-- Comments for documentation
-- =====================================================
COMMENT ON FUNCTION list_tenant_users IS 'List users in tenant with filtering, pagination, and statistics';
COMMENT ON FUNCTION create_tenant_user IS 'Create a new user in tenant with validation and audit logging';
COMMENT ON FUNCTION get_tenant_user IS 'Get single user with team info and ticket statistics';
COMMENT ON FUNCTION update_tenant_user IS 'Update user details with audit logging';
COMMENT ON FUNCTION deactivate_tenant_user IS 'Deactivate user (soft delete) with active ticket validation';
COMMENT ON FUNCTION get_user_statistics IS 'Get detailed user performance statistics and metrics';
