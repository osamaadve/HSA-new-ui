-- ============================================================
-- MIGRATION: Team Members Junction Table
-- Date: 2026-03-25
-- Purpose: Support multiple teams per manager via junction table
-- ============================================================

-- ============================================================
-- STEP 0: Drop old function versions (clean replacement)
-- ============================================================
-- Drop old versions of updated RPCs
DROP FUNCTION IF EXISTS public.admin_create_tenant_team(UUID, JSONB);
DROP FUNCTION IF EXISTS public.admin_get_tenant_teams(UUID, INTEGER, INTEGER, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS public.create_team(UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS public.update_team(UUID, UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS public.get_team(UUID, UUID);
DROP FUNCTION IF EXISTS public.list_teams(UUID, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.admin_delete_tenant_team(UUID, UUID, BOOLEAN);
DROP FUNCTION IF EXISTS template.get_my_managed_teams();

-- Drop new RPCs for idempotency (in case migration re-runs)
DROP FUNCTION IF EXISTS public.admin_get_team_members(UUID, UUID, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.admin_add_team_member(UUID, UUID, UUID, VARCHAR);
DROP FUNCTION IF EXISTS public.admin_remove_team_member(UUID, UUID, UUID);
DROP FUNCTION IF EXISTS public.migrate_existing_team_members();

-- ============================================================
-- STEP 1: Create team_members junction table in template schema
-- ============================================================
CREATE TABLE IF NOT EXISTS template.team_members (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role_in_team VARCHAR(50) NOT NULL DEFAULT 'agent', -- 'manager', 'agent'
    is_primary_manager BOOLEAN NOT NULL DEFAULT false, -- Is this the primary manager (teams.manager_id)
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    CONSTRAINT team_members_pkey PRIMARY KEY (id),
    CONSTRAINT team_members_team_id_fkey FOREIGN KEY (team_id) 
        REFERENCES template.teams(id) ON DELETE CASCADE,
    CONSTRAINT team_members_user_id_fkey FOREIGN KEY (user_id) 
        REFERENCES template.users(id) ON DELETE CASCADE,
    CONSTRAINT team_members_unique_user_team UNIQUE (team_id, user_id),
    CONSTRAINT team_members_role_check CHECK (
        role_in_team IN ('manager', 'agent')
    )
) TABLESPACE pg_default;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_team_members_team_id 
    ON template.team_members USING btree (team_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_team_members_user_id 
    ON template.team_members USING btree (user_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_team_members_role 
    ON template.team_members USING btree (role_in_team) TABLESPACE pg_default;

COMMENT ON TABLE template.team_members IS 'Junction table linking users to teams (many-to-many)';
COMMENT ON COLUMN template.team_members.role_in_team IS 'User role within this specific team: manager or agent';
COMMENT ON COLUMN template.team_members.is_primary_manager IS 'True if this user is the teams.manager_id for this team';

-- ============================================================
-- STEP 2: Create updated_at trigger for team_members
-- ============================================================
CREATE OR REPLACE FUNCTION template.update_team_members_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_update_team_members_updated_at ON template.team_members;
CREATE TRIGGER tr_update_team_members_updated_at
    BEFORE UPDATE ON template.team_members
    FOR EACH ROW
    EXECUTE FUNCTION template.update_team_members_updated_at();

-- ============================================================
-- STEP 3: Update admin_create_tenant_team to add manager to team_members
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_create_tenant_team(
    tenant_id_param UUID, 
    team_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_team_id UUID;
    v_name TEXT;
    v_description TEXT;
    v_manager_id UUID;
    v_settings JSONB;
    v_escalation_settings JSONB;
    v_is_active BOOLEAN;
    v_manager_role TEXT;
    v_team_name_exists BOOLEAN;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Extract fields
    v_name := team_data->>'name';
    v_description := team_data->>'description';
    v_manager_id := (team_data->>'manager_id')::UUID;
    v_settings := COALESCE(team_data->'settings', '{
        "auto_assign": true,
        "distribution_method": "round_robin",
        "max_tickets_per_agent": 20
    }'::jsonb);
    v_escalation_settings := COALESCE(team_data->'escalation_settings', '{
        "allow_agent_escalation": false,
        "allowed_target_teams": [],
        "require_manager_approval": false,
        "auto_assign_on_receive": true,
        "notify_on_incoming_escalation": ["manager"]
    }'::jsonb);
    v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, true);

    -- Validate name
    IF v_name IS NULL OR length(trim(v_name)) < 2 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
    END IF;

    -- Validate manager_id is provided
    IF v_manager_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'manager_id is required');
    END IF;

    -- Validate manager exists and has correct role
    EXECUTE format(
        'SELECT role FROM %I.users WHERE id = $1',
        v_schema_name
    ) INTO v_manager_role USING v_manager_id;

    IF v_manager_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Manager not found');
    END IF;

    IF v_manager_role != 'support_manager' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Specified user is not a support_manager');
    END IF;

    -- Check for duplicate team name
    EXECUTE format(
        'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1))',
        v_schema_name
    ) INTO v_team_name_exists USING v_name;

    IF v_team_name_exists THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
    END IF;

    -- Insert team
    EXECUTE format($q$
        INSERT INTO %I.teams (name, description, manager_id, settings, escalation_settings, is_active)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    $q$, v_schema_name)
    INTO v_team_id
    USING v_name, v_description, v_manager_id, v_settings, v_escalation_settings, v_is_active;

    -- NEW: Add manager to team_members junction table
    EXECUTE format($q$
        INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
        VALUES ($1, $2, 'manager', true)
        ON CONFLICT (team_id, user_id) 
        DO UPDATE SET role_in_team = 'manager', is_primary_manager = true, updated_at = NOW()
    $q$, v_schema_name)
    USING v_team_id, v_manager_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id, user_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        tenant_id_param,
        auth.uid(),
        'CREATE_TEAM_WITH_MANAGER',
        v_schema_name || '.teams',
        v_team_id,
        jsonb_build_object(
            'team_name', v_name,
            'manager_id', v_manager_id,
            'manager_added_to_team_members', true
        ),
        NOW()
    );

    RETURN jsonb_build_object(
        'success', true,
        'team', jsonb_build_object(
            'id', v_team_id,
            'name', v_name,
            'manager_id', v_manager_id,
            'manager_added_as_member', true
        )
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 4: Create admin_get_team_members RPC (uses junction table)
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_get_team_members(
    tenant_id_param UUID,
    team_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_members JSONB;
    v_total INTEGER;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build query to fetch members from junction table with user details
    EXECUTE format($q$
        SELECT 
            jsonb_agg(
                jsonb_build_object(
                    'id', u.id,
                    'team_member_id', tm.id,
                    'full_name', u.full_name,
                    'email', u.email,
                    'role', u.role,
                    'role_in_team', tm.role_in_team,
                    'is_primary_manager', tm.is_primary_manager,
                    'avatar_url', u.avatar_url,
                    'is_active', u.is_active,
                    'joined_at', tm.joined_at,
                    'district_id', u.district_id,
                    'team_id', tm.team_id
                ) ORDER BY tm.is_primary_manager DESC, tm.joined_at ASC
            ),
            COUNT(*)::INTEGER
        FROM %I.team_members tm
        JOIN %I.users u ON tm.user_id = u.id
        WHERE tm.team_id = $1
    $q$, v_schema_name, v_schema_name)
    INTO v_members, v_total
    USING team_id_param;

    RETURN jsonb_build_object(
        'success', true,
        'members', COALESCE(v_members, '[]'::jsonb),
        'total', COALESCE(v_total, 0),
        'page', jsonb_build_object(
            'limit', limit_param,
            'offset', offset_param
        )
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 5: Create admin_add_team_member for junction table
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_add_team_member(
    tenant_id_param UUID,
    team_id_param UUID,
    user_id_param UUID,
    role_in_team_param VARCHAR(50) DEFAULT 'agent',
    is_primary_manager_param BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_team_exists BOOLEAN;
    v_user_exists BOOLEAN;
    v_user_role TEXT;
    v_existing_manager UUID;
    v_team_name TEXT;
    v_user_name TEXT;
    v_member_id UUID;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Validate role_in_team is valid
    IF role_in_team_param NOT IN ('manager', 'agent') THEN
        RETURN jsonb_build_object('success', false, 'error', 'role_in_team must be manager or agent');
    END IF;

    -- Validate team exists
    EXECUTE format(
        'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE id = $1)',
        v_schema_name
    ) INTO v_team_exists USING team_id_param;

    IF NOT v_team_exists THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team not found');
    END IF;

    -- Validate user exists and get details
    EXECUTE format(
        'SELECT role, full_name FROM %I.users WHERE id = $1 AND is_active = true',
        v_schema_name
    ) INTO v_user_role, v_user_name USING user_id_param;

    IF v_user_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'User not found or inactive');
    END IF;

    -- Get team name for audit
    EXECUTE format(
        'SELECT name FROM %I.teams WHERE id = $1',
        v_schema_name
    ) INTO v_team_name USING team_id_param;

    -- Check for existing primary manager when adding a new primary manager
    IF role_in_team_param = 'manager' AND is_primary_manager_param THEN
        EXECUTE format(
            'SELECT user_id FROM %I.team_members 
             WHERE team_id = $1 AND is_primary_manager = true',
            v_schema_name
        ) INTO v_existing_manager USING team_id_param;
    END IF;

    -- Insert into team_members (or update if exists)
    EXECUTE format($q$
        INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (team_id, user_id) 
        DO UPDATE SET 
            role_in_team = EXCLUDED.role_in_team,
            is_primary_manager = EXCLUDED.is_primary_manager,
            updated_at = NOW()
        RETURNING id
    $q$, v_schema_name)
    INTO v_member_id
    USING team_id_param, user_id_param, role_in_team_param, is_primary_manager_param;

    -- If this is a primary manager, update the team's manager_id and demote existing primary
    IF role_in_team_param = 'manager' AND is_primary_manager_param THEN
        -- Demote existing primary manager if different user
        IF v_existing_manager IS NOT NULL AND v_existing_manager != user_id_param THEN
            EXECUTE format(
                'UPDATE %I.team_members 
                 SET is_primary_manager = false, role_in_team = ''manager'', updated_at = NOW()
                 WHERE team_id = $1 AND user_id = $2',
                v_schema_name
            ) USING team_id_param, v_existing_manager;
        END IF;

        -- Set new primary manager
        EXECUTE format(
            'UPDATE %I.teams SET manager_id = $1, updated_at = NOW() WHERE id = $2',
            v_schema_name
        ) USING user_id_param, team_id_param;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id, user_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        tenant_id_param,
        auth.uid(),
        'ADD_TEAM_MEMBER',
        v_schema_name || '.team_members',
        v_member_id,
        jsonb_build_object(
            'team_id', team_id_param,
            'team_name', v_team_name,
            'user_id', user_id_param,
            'user_name', v_user_name,
            'role_in_team', role_in_team_param
        ),
        NOW()
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Member added to team successfully',
        'team_member_id', v_member_id,
        'user_id', user_id_param,
        'role_in_team', role_in_team_param,
        'is_primary_manager', is_primary_manager_param,
        'replaced_primary_manager', CASE WHEN v_existing_manager IS NOT NULL AND v_existing_manager != user_id_param THEN v_existing_manager ELSE NULL END,
        'warning', CASE WHEN v_existing_manager IS NOT NULL AND v_existing_manager != user_id_param 
                   THEN 'Existing primary manager was demoted to normal manager role' 
                   ELSE NULL END
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 6: Create admin_remove_team_member for junction table
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_remove_team_member(
    tenant_id_param UUID,
    team_id_param UUID,
    user_id_param UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_was_primary_manager BOOLEAN;
    v_team_name TEXT;
    v_user_name TEXT;
    v_active_tickets INTEGER;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check if user is primary manager
    EXECUTE format(
        'SELECT is_primary_manager FROM %I.team_members 
         WHERE team_id = $1 AND user_id = $2',
        v_schema_name
    ) INTO v_was_primary_manager USING team_id_param, user_id_param;

    -- Get names for audit
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
        INTO v_team_name USING team_id_param;
    EXECUTE format('SELECT full_name FROM %I.users WHERE id = $1', v_schema_name)
        INTO v_user_name USING user_id_param;

    -- Check for active tickets
    EXECUTE format($q$
        SELECT COUNT(*) FROM %I.tickets
        WHERE assignee_id = $1 
        AND team_id = $2
        AND status IN ('open', 'in_progress', 'pending')
    $q$, v_schema_name)
    INTO v_active_tickets USING user_id_param, team_id_param;

    IF v_active_tickets > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', format('Cannot remove member with %s active tickets. Reassign tickets first.', v_active_tickets),
            'active_tickets', v_active_tickets
        );
    END IF;

    -- Remove from team_members
    EXECUTE format(
        'DELETE FROM %I.team_members WHERE team_id = $1 AND user_id = $2',
        v_schema_name
    ) USING team_id_param, user_id_param;

    -- If was primary manager, update teams.manager_id to NULL or next manager
    IF v_was_primary_manager THEN
        -- Check if there's another manager in the team
        EXECUTE format($q$
            UPDATE %I.teams 
            SET manager_id = (
                SELECT user_id FROM %I.team_members 
                WHERE team_id = $1 AND role_in_team = 'manager' 
                ORDER BY joined_at ASC 
                LIMIT 1
            ),
            updated_at = NOW()
            WHERE id = $1
        $q$, v_schema_name, v_schema_name)
        USING team_id_param;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id, user_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        tenant_id_param,
        auth.uid(),
        'REMOVE_TEAM_MEMBER',
        v_schema_name || '.team_members',
        team_id_param,
        jsonb_build_object(
            'team_id', team_id_param,
            'team_name', v_team_name,
            'user_id', user_id_param,
            'user_name', v_user_name,
            'was_primary_manager', v_was_primary_manager
        ),
        NOW()
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Member removed from team successfully',
        'was_primary_manager', v_was_primary_manager
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 7: Migration helper - Populate team_members from existing data
-- ============================================================
CREATE OR REPLACE FUNCTION public.migrate_existing_team_members()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tenant_ids UUID[] := ARRAY[
        '02ec7c54-2183-4f3a-9093-3e33383d834b'::UUID,
        '06d54898-5424-4b59-8fdc-bca0a212be4f'::UUID,
        '1e754477-c264-4134-ba10-ac1c482e695f'::UUID,
        '1fb773a2-4a47-4936-845d-ca5885515341'::UUID,
        '8e2355fb-e0b5-4131-901d-397c4f6c17d6'::UUID,
        'cd43f314-4692-43e7-b393-27f0e5822586'::UUID,
        'd58873c4-7194-4672-bb22-478824c0854b'::UUID
    ];
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_inserted_count INTEGER := 0;
    v_manager_count INTEGER := 0;
    v_total_managers INTEGER := 0;
    v_total_members INTEGER := 0;
    v_tenant_results JSONB[];
BEGIN
    -- Loop through hardcoded tenant IDs
    FOREACH v_tenant_id IN ARRAY v_tenant_ids
    LOOP
        v_inserted_count := 0;
        v_manager_count := 0;
        
        -- Get tenant schema
        SELECT schema_name INTO v_schema_name
        FROM public.tenants WHERE id = v_tenant_id;

        IF v_schema_name IS NULL THEN
            v_tenant_results := array_append(v_tenant_results, jsonb_build_object(
                'tenant_id', v_tenant_id,
                'success', false,
                'error', 'Tenant not found'
            ));
            CONTINUE;
        END IF;

        -- Insert existing manager relationships (from teams.manager_id)
        EXECUTE format($q$
            INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
            SELECT 
                t.id as team_id,
                t.manager_id as user_id,
                'manager' as role_in_team,
                true as is_primary_manager
            FROM %I.teams t
            WHERE t.manager_id IS NOT NULL
            ON CONFLICT (team_id, user_id) DO NOTHING
        $q$, v_schema_name, v_schema_name);

        GET DIAGNOSTICS v_manager_count = ROW_COUNT;
        v_total_managers := v_total_managers + v_manager_count;

        -- Insert existing member relationships (from users.team_id)
        EXECUTE format($q$
            INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
            SELECT 
                u.team_id as team_id,
                u.id as user_id,
                CASE 
                    WHEN u.role = 'support_manager' THEN 'manager'
                    WHEN u.role = 'support_agent' THEN 'agent'
                    ELSE 'agent'
                END as role_in_team,
                false as is_primary_manager
            FROM %I.users u
            WHERE u.team_id IS NOT NULL
              AND NOT EXISTS (
                  SELECT 1 FROM %I.team_members tm 
                  WHERE tm.team_id = u.team_id AND tm.user_id = u.id
              )
            ON CONFLICT (team_id, user_id) DO NOTHING
        $q$, v_schema_name, v_schema_name, v_schema_name);

        GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
        v_total_members := v_total_members + v_inserted_count;

        v_tenant_results := array_append(v_tenant_results, jsonb_build_object(
            'tenant_id', v_tenant_id,
            'schema_name', v_schema_name,
            'success', true,
            'managers_migrated', v_manager_count,
            'members_migrated', v_inserted_count
        ));
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Migration completed for all tenants',
        'total_managers_migrated', v_total_managers,
        'total_members_migrated', v_total_members,
        'tenants_processed', jsonb_agg(v_tenant_results)
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 8: Update admin_get_tenant_teams to use junction table for member count
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_get_tenant_teams(
    tenant_id_param UUID, 
    limit_param INTEGER DEFAULT 50, 
    offset_param INTEGER DEFAULT 0, 
    search_param TEXT DEFAULT NULL, 
    status_filter BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_teams JSONB;
    v_total INTEGER;
    v_sql TEXT;
    v_where_clauses TEXT[];
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build WHERE clauses
    v_where_clauses := ARRAY[]::TEXT[];

    IF search_param IS NOT NULL AND trim(search_param) != '' THEN
        v_where_clauses := array_append(v_where_clauses,
            format('(t.name ILIKE %L OR t.description ILIKE %L)',
            '%' || search_param || '%', '%' || search_param || '%'));
    END IF;

    IF status_filter IS NOT NULL THEN
        v_where_clauses := array_append(v_where_clauses,
            format('t.is_active = %L', status_filter));
    END IF;

    -- UPDATED: Use team_members junction table for member count and manager check
    v_sql := format($q$
        SELECT jsonb_agg(
            jsonb_build_object(
                'id', t.id,
                'name', t.name,
                'description', t.description,
                'manager_id', t.manager_id,
                'manager_name', m.full_name,
                'manager_email', m.email,
                'settings', t.settings,
                'escalation_settings', t.escalation_settings,
                'is_active', t.is_active,
                'created_at', t.created_at,
                'updated_at', t.updated_at,
                'member_count', (
                    SELECT COUNT(*) FROM %I.team_members tm
                    WHERE tm.team_id = t.id
                ),
                'active_tickets_count', (
                    SELECT COUNT(*) FROM %I.tickets tk
                    WHERE tk.team_id = t.id AND tk.status IN ('open', 'in_progress', 'pending')
                ),
                'has_manager', EXISTS (
                    SELECT 1 FROM %I.team_members tm2
                    WHERE tm2.team_id = t.id AND tm2.role_in_team = 'manager'
                )
            ) ORDER BY t.name
        )
        FROM %I.teams t
        LEFT JOIN %I.users m ON t.manager_id = m.id
    $q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name);

    IF array_length(v_where_clauses, 1) > 0 THEN
        v_sql := v_sql || ' WHERE ' || array_to_string(v_where_clauses, ' AND ');
    END IF;

    -- Get count first
    EXECUTE format($q$
        SELECT COUNT(*) FROM %I.teams t
        %s
    $q$, v_schema_name,
    CASE WHEN array_length(v_where_clauses, 1) > 0
    THEN ' WHERE ' || array_to_string(v_where_clauses, ' AND ')
    ELSE '' END
    ) INTO v_total;

    -- Add pagination
    v_sql := v_sql || format(' LIMIT %s OFFSET %s', limit_param, offset_param);

    -- Execute query
    EXECUTE v_sql INTO v_teams;

    RETURN jsonb_build_object(
        'success', true,
        'teams', COALESCE(v_teams, '[]'::jsonb),
        'total', v_total,
        'page', jsonb_build_object(
            'limit', limit_param,
            'offset', offset_param,
            'has_more', (offset_param + limit_param) < v_total
        )
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- ============================================================
-- STEP 9: Grant execute permissions
-- ============================================================
GRANT EXECUTE ON FUNCTION public.admin_create_tenant_team TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_team_members TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_team_member TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_team_member TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_tenant_teams TO authenticated;
GRANT EXECUTE ON FUNCTION public.migrate_existing_team_members TO authenticated;

-- ============================================================
-- STEP 10: Update create_team RPC to add creator to team_members
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_team(
    p_tenant_id UUID,
    p_team_data JSONB,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_team_id UUID;
    v_name VARCHAR;
    v_description TEXT;
    v_settings JSONB;
    v_result JSONB;
    v_creator_role VARCHAR;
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

    -- Get creator role
    EXECUTE format('
        SELECT role FROM %I.users WHERE id = $1
    ', v_schema_name) INTO v_creator_role USING p_user_id;

    -- Insert team
    EXECUTE format('
        INSERT INTO %I.teams (name, description, settings, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, true, NOW(), NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active,
            ''created_at'', created_at,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING v_name, v_description, v_settings;

    -- NEW: If creator is a manager, add them to team_members
    IF v_creator_role = 'support_manager' THEN
        v_team_id := (v_result->>'id')::UUID;
        
        EXECUTE format('
            INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
            VALUES ($1, $2, ''manager'', true)
            ON CONFLICT (team_id, user_id) DO NOTHING
        ', v_schema_name)
        USING v_team_id, p_user_id;

        -- Also set as team manager
        EXECUTE format('
            UPDATE %I.teams SET manager_id = $1 WHERE id = $2
        ', v_schema_name)
        USING p_user_id, v_team_id;
    END IF;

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
            'settings', v_settings,
            'creator_added_as_manager', v_creator_role = 'support_manager'
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

EXCEPTION WHEN OTHERS THEN
    PERFORM clear_tenant_context();
    RAISE;
END;
$$;

-- ============================================================
-- STEP 11: Update update_team RPC to sync with team_members
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_team(
    p_tenant_id UUID,
    p_team_id UUID,
    p_updates JSONB,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_old_values JSONB;
    v_new_manager_id UUID;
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
            ''is_active'', is_active,
            ''manager_id'', manager_id
        )
        FROM %I.teams WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_team_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- NEW: Handle manager_id update via junction table
    IF p_updates ? 'manager_id' THEN
        v_new_manager_id := (p_updates->>'manager_id')::UUID;
        
        IF v_new_manager_id IS NOT NULL THEN
            -- Add new manager to team_members
            EXECUTE format('
                INSERT INTO %I.team_members (team_id, user_id, role_in_team, is_primary_manager)
                VALUES ($1, $2, ''manager'', true)
                ON CONFLICT (team_id, user_id) 
                DO UPDATE SET role_in_team = ''manager'', is_primary_manager = true, updated_at = NOW()
            ', v_schema_name)
            USING p_team_id, v_new_manager_id;
        END IF;
    END IF;

    -- Update team (only allowed fields)
    EXECUTE format('
        UPDATE %I.teams
        SET
            name = COALESCE(TRIM($1->>''name''), name),
            description = COALESCE(TRIM($1->>''description''), description),
            settings = COALESCE($1->''settings'', settings),
            is_active = COALESCE(($1->>''is_active'')::BOOLEAN, is_active),
            manager_id = COALESCE(($1->>''manager_id'')::UUID, manager_id),
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active,
            ''manager_id'', manager_id,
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
            'new', v_result,
            'manager_updated_via_junction', v_new_manager_id IS NOT NULL
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

EXCEPTION WHEN OTHERS THEN
    PERFORM clear_tenant_context();
    RAISE;
END;
$$;

-- ============================================================
-- STEP 12: Create template.get_my_managed_teams with junction table support
-- ============================================================
CREATE OR REPLACE FUNCTION template.get_my_managed_teams()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID;
    v_user_role VARCHAR;
    v_teams JSONB;
    v_total INTEGER;
BEGIN
    -- Get current user from auth.uid()
    SELECT id, role INTO v_user_id, v_user_role
    FROM template.users
    WHERE auth_user_id = auth.uid();

    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'User not found'
        );
    END IF;

    -- Only managers and admins can call this
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Insufficient permissions'
        );
    END IF;

    -- UPDATED: Get teams where user is in team_members (primary manager or member)
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', t.id,
            'name', t.name,
            'description', t.description,
            'manager_id', t.manager_id,
            'manager_name', u.full_name,
            'settings', t.settings,
            'escalation_settings', t.escalation_settings,
            'is_active', t.is_active,
            'created_at', t.created_at,
            'updated_at', t.updated_at,
            'is_primary_manager', tm.is_primary_manager,
            'role_in_team', tm.role_in_team,
            'agent_count', (
                SELECT COUNT(*) FROM template.team_members tm2
                JOIN template.users a ON tm2.user_id = a.id
                WHERE tm2.team_id = t.id
                  AND a.role = 'support_agent'
                  AND a.is_active = true
            )
        ) ORDER BY t.name
    )
    INTO v_teams
    FROM template.team_members tm
    JOIN template.teams t ON tm.team_id = t.id
    LEFT JOIN template.users u ON t.manager_id = u.id
    WHERE tm.user_id = v_user_id
      AND t.is_active = true;

    -- Get count
    SELECT COUNT(DISTINCT team_id) INTO v_total
    FROM template.team_members
    WHERE user_id = v_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'teams', COALESCE(v_teams, '[]'::jsonb),
        'total', v_total,
        'user_id', v_user_id
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION template.get_my_managed_teams() TO authenticated;

-- ============================================================
-- STEP 13: Update get_team RPC to use team_members for member data
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_team(
    p_tenant_id UUID,
    p_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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

    -- UPDATED: Get team with member data from team_members junction table
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', t.id,
            ''name'', t.name,
            ''description'', t.description,
            ''settings'', t.settings,
            ''is_active'', t.is_active,
            ''created_at'', t.created_at,
            ''updated_at'', t.updated_at,
            ''manager_id'', t.manager_id,
            ''member_count'', COALESCE(member_counts.count, 0),
            ''active_tickets_count'', COALESCE(ticket_counts.count, 0),
            ''members'', COALESCE(members_agg.members, ''[]''::jsonb)
        )
        FROM %I.teams t
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.team_members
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
                tm.team_id,
                jsonb_agg(
                    jsonb_build_object(
                        ''id'', u.id,
                        ''name'', u.full_name,
                        ''email'', u.email,
                        ''role'', u.role,
                        ''role_in_team'', tm.role_in_team,
                        ''is_primary_manager'', tm.is_primary_manager,
                        ''avatar_url'', u.avatar_url
                    ) ORDER BY tm.is_primary_manager DESC, u.full_name ASC
                ) as members
            FROM %I.team_members tm
            JOIN %I.users u ON tm.user_id = u.id
            GROUP BY tm.team_id
        ) members_agg ON t.id = members_agg.team_id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

EXCEPTION WHEN OTHERS THEN
    PERFORM clear_tenant_context();
    RAISE;
END;
$$;

-- ============================================================
-- STEP 14: Update list_teams RPC to use team_members for counts
-- ============================================================
CREATE OR REPLACE FUNCTION public.list_teams(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}'::JSONB,
    p_pagination JSONB DEFAULT '{}'::JSONB
)
RETURNS TABLE(
    id UUID,
    name VARCHAR,
    description TEXT,
    settings JSONB,
    is_active BOOLEAN,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    manager_id UUID,
    manager_name VARCHAR,
    manager_email VARCHAR,
    escalation_settings JSONB,
    member_count BIGINT,
    active_tickets_count BIGINT,
    total_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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

    -- UPDATED: Use team_members for member count
    RETURN QUERY EXECUTE format('
        SELECT
            t.id,
            t.name,
            t.description,
            t.settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            t.manager_id,
            m.full_name as manager_name,
            m.email as manager_email,
            t.escalation_settings,
            COALESCE(member_counts.count, 0)::BIGINT as member_count,
            COALESCE(ticket_counts.count, 0)::BIGINT as active_tickets_count,
            COUNT(*) OVER()::BIGINT as total_count
        FROM %I.teams t
        LEFT JOIN %I.users m ON t.manager_id = m.id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.team_members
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
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_is_active,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();

END;
$$;

-- ============================================================
-- MIGRATION COMPLETE
-- ============================================================
-- Run this to migrate existing data:
-- SELECT * FROM public.migrate_existing_team_members();
--

-- ============================================================
-- STEP 15: Update admin_delete_tenant_team to use junction table
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_delete_tenant_team(
    tenant_id_param UUID, 
    team_id_param UUID, 
    hard_delete BOOLEAN DEFAULT false
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    query TEXT;
    old_data JSON;
    member_count INTEGER;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get data for audit before deletion
    query := FORMAT('SELECT row_to_json(teams.*) FROM %I.teams WHERE id = %L',
        schema_name_var, team_id_param);
    EXECUTE query INTO old_data;

    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team not found');
    END IF;

    -- UPDATED: Check for active members using team_members junction table
    query := FORMAT($q$
        SELECT COUNT(*) 
        FROM %I.team_members tm
        JOIN %I.users u ON tm.user_id = u.id
        WHERE tm.team_id = %L AND u.is_active = true
    $q$, schema_name_var, schema_name_var);
    EXECUTE query INTO member_count USING team_id_param;

    IF member_count > 0 AND NOT hard_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', FORMAT('Cannot delete team with %s active members. Deactivate members first or use hard delete.', member_count),
            'member_count', member_count
        );
    END IF;

    IF hard_delete THEN
        -- Hard delete (permanent) - team_members will be CASCADE deleted by FK constraint
        query := FORMAT('DELETE FROM %I.teams WHERE id = %L',
            schema_name_var, team_id_param);
        EXECUTE query;

        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_hard_delete_tenant_team',
            schema_name_var || '.teams', team_id_param,
            JSON_BUILD_OBJECT(
                'deleted_team', old_data,
                'hard_delete', true,
                'members_removed_from_junction_table', member_count,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );

        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Team permanently deleted and members removed from junction table');
    ELSE
        -- Soft delete (set is_active = false)
        query := FORMAT('
            UPDATE %I.teams SET is_active = false, updated_at = NOW()
            WHERE id = %L',
            schema_name_var, team_id_param
        );
        EXECUTE query;

        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_soft_delete_tenant_team',
            schema_name_var || '.teams', team_id_param,
            JSON_BUILD_OBJECT(
                'deactivated_team', old_data,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );

        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Team deactivated');
    END IF;

EXCEPTION
    WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete team: ' || SQLERRM);
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.admin_delete_tenant_team TO authenticated;

-- ============================================================
-- STEP 16: Create admin_update_team_member for updating member roles
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_update_team_member(
    tenant_id_param UUID,
    team_id_param UUID,
    user_id_param UUID,
    role_in_team_param VARCHAR(50),
    is_primary_manager_param BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_existing_primary_manager UUID;
    v_current_role VARCHAR(50);
    v_current_is_primary BOOLEAN;
    v_team_exists BOOLEAN;
    v_team_name TEXT;
    v_user_name TEXT;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = tenant_id_param;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Validate role_in_team is valid
    IF role_in_team_param NOT IN ('manager', 'agent') THEN
        RETURN jsonb_build_object('success', false, 'error', 'role_in_team must be manager or agent');
    END IF;

    -- Validate team exists
    EXECUTE format(
        'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE id = $1)',
        v_schema_name
    ) INTO v_team_exists USING team_id_param;

    IF NOT v_team_exists THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team not found');
    END IF;

    -- Get current member data
    EXECUTE format(
        'SELECT role_in_team, is_primary_manager FROM %I.team_members 
         WHERE team_id = $1 AND user_id = $2',
        v_schema_name
    ) INTO v_current_role, v_current_is_primary USING team_id_param, user_id_param;

    IF v_current_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Member not found in team');
    END IF;

    -- Get names for audit
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
        INTO v_team_name USING team_id_param;
    EXECUTE format('SELECT full_name FROM %I.users WHERE id = $1', v_schema_name)
        INTO v_user_name USING user_id_param;

    -- Check for existing primary manager when promoting to primary
    IF is_primary_manager_param AND NOT v_current_is_primary THEN
        EXECUTE format(
            'SELECT user_id FROM %I.team_members 
             WHERE team_id = $1 AND is_primary_manager = true AND user_id != $2',
            v_schema_name
        ) INTO v_existing_primary_manager USING team_id_param, user_id_param;
    END IF;

    -- Update team_members
    EXECUTE format($q$
        UPDATE %I.team_members 
        SET role_in_team = $1, 
            is_primary_manager = $2,
            updated_at = NOW()
        WHERE team_id = $3 AND user_id = $4
        RETURNING id
    $q$, v_schema_name)
    USING role_in_team_param, is_primary_manager_param, team_id_param, user_id_param;

    -- Handle primary manager changes
    IF is_primary_manager_param AND role_in_team_param = 'manager' THEN
        -- Demote existing primary manager if different user
        IF v_existing_primary_manager IS NOT NULL THEN
            EXECUTE format(
                'UPDATE %I.team_members 
                 SET is_primary_manager = false, updated_at = NOW()
                 WHERE team_id = $1 AND user_id = $2',
                v_schema_name
            ) USING team_id_param, v_existing_primary_manager;

            -- Update teams.manager_id to new primary
            EXECUTE format(
                'UPDATE %I.teams SET manager_id = $1, updated_at = NOW() WHERE id = $2',
                v_schema_name
            ) USING user_id_param, team_id_param;
        ELSIF v_current_is_primary THEN
            -- Already primary, no change needed to teams table
            NULL;
        ELSE
            -- New primary, update teams.manager_id
            EXECUTE format(
                'UPDATE %I.teams SET manager_id = $1, updated_at = NOW() WHERE id = $2',
                v_schema_name
            ) USING user_id_param, team_id_param;
        END IF;
    ELSIF v_current_is_primary AND (NOT is_primary_manager_param OR role_in_team_param != 'manager') THEN
        -- User was primary but is being demoted or changed role
        -- Clear teams.manager_id and find another manager or set NULL
        EXECUTE format($q$
            UPDATE %I.teams 
            SET manager_id = (
                SELECT user_id FROM %I.team_members 
                WHERE team_id = $1 AND role_in_team = 'manager' AND is_primary_manager = true
                LIMIT 1
            ),
            updated_at = NOW()
            WHERE id = $1
        $q$, v_schema_name, v_schema_name)
        USING team_id_param;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id, user_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        tenant_id_param,
        auth.uid(),
        'UPDATE_TEAM_MEMBER',
        v_schema_name || '.team_members',
        user_id_param,
        jsonb_build_object(
            'team_id', team_id_param,
            'team_name', v_team_name,
            'user_id', user_id_param,
            'user_name', v_user_name,
            'old_role', v_current_role,
            'new_role', role_in_team_param,
            'old_is_primary', v_current_is_primary,
            'new_is_primary', is_primary_manager_param,
            'demoted_primary_manager', CASE WHEN v_existing_primary_manager IS NOT NULL THEN v_existing_primary_manager ELSE NULL END
        ),
        NOW()
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Member role updated successfully',
        'team_id', team_id_param,
        'user_id', user_id_param,
        'role_in_team', role_in_team_param,
        'is_primary_manager', is_primary_manager_param,
        'replaced_primary_manager', CASE WHEN v_existing_primary_manager IS NOT NULL THEN v_existing_primary_manager ELSE NULL END,
        'warning', CASE WHEN v_existing_primary_manager IS NOT NULL 
                   THEN 'Existing primary manager was demoted' 
                   ELSE NULL END
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.admin_update_team_member TO authenticated;
