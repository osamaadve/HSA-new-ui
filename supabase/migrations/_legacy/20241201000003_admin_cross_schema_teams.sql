-- =====================================================
-- ADMIN CROSS-SCHEMA TEAM MANAGEMENT FUNCTIONS
-- =====================================================
-- Allow system admins to manage teams in tenant schemas
-- Phase 1.2: Team CRUD operations
-- =====================================================

-- =====================================================
-- Function: admin_get_tenant_teams
-- Description: Get all teams from a tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_teams(
    tenant_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0,
    search_param TEXT DEFAULT NULL,
    status_filter BOOLEAN DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    where_clauses TEXT[] := ARRAY[]::TEXT[];
    where_clause TEXT := '';
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Build WHERE clause dynamically
    IF search_param IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('(name ILIKE %L OR description ILIKE %L)', 
                '%' || search_param || '%', 
                '%' || search_param || '%')
        );
    END IF;
    
    IF status_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('is_active = %L', status_filter)
        );
    END IF;
    
    IF array_length(where_clauses, 1) > 0 THEN
        where_clause := 'WHERE ' || array_to_string(where_clauses, ' AND ');
    END IF;
    
    -- Dynamic query to tenant's schema
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''teams'', COALESCE((
                SELECT JSON_AGG(row_to_json(t))
                FROM (
                    SELECT 
                        id,
                        name,
                        description,
                        settings,
                        is_active,
                        created_at,
                        updated_at,
                        (SELECT COUNT(*) FROM %I.users WHERE team_id = teams.id AND is_active = true) as member_count
                    FROM %I.teams
                    %s
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                ) t
            ), ''[]''::json),
            ''total'', (SELECT COUNT(*) FROM %I.teams %s),
            ''page'', %s,
            ''limit'', %s
        )',
        schema_name_var,
        schema_name_var,
        where_clause,
        limit_param,
        offset_param,
        schema_name_var,
        where_clause,
        (offset_param / limit_param) + 1,
        limit_param
    );
    
    EXECUTE query INTO result;
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to query tenant teams: ' || SQLERRM
        );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_teams TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_teams IS 'System admin: Get teams from tenant isolated schema with search/filter and member count';

-- =====================================================
-- Function: admin_get_tenant_team_by_id
-- Description: Get single team details from tenant schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_team_by_id(
    tenant_id_param UUID,
    team_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''team'', row_to_json(t.*)
        )
        FROM (
            SELECT 
                teams.*,
                (SELECT COUNT(*) FROM %I.users WHERE team_id = teams.id AND is_active = true) as member_count,
                (SELECT JSON_AGG(JSON_BUILD_OBJECT(
                    ''id'', id,
                    ''email'', email,
                    ''full_name'', full_name,
                    ''role'', role
                )) FROM %I.users WHERE team_id = teams.id AND is_active = true) as members
            FROM %I.teams
            WHERE teams.id = %L
        ) t',
        schema_name_var,
        schema_name_var,
        schema_name_var,
        team_id_param
    );
    
    EXECUTE query INTO result;
    
    IF result IS NULL OR result->>'success' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team not found');
    END IF;
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_team_by_id TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_team_by_id IS 'System admin: Get single team with member details from tenant isolated schema';

-- =====================================================
-- Function: admin_create_tenant_team
-- Description: Create a new team in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_create_tenant_team(
    tenant_id_param UUID,
    team_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_team_id UUID;
    default_settings JSONB;
BEGIN
    -- Get schema name
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF team_data->>'name' IS NULL OR team_data->>'name' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team name is required');
    END IF;
    
    -- Check if team with same name exists
    query := FORMAT('SELECT COUNT(*) FROM %I.teams WHERE name = %L', 
        schema_name_var, team_data->>'name');
    
    DECLARE
        team_exists INTEGER;
    BEGIN
        EXECUTE query INTO team_exists;
        IF team_exists > 0 THEN
            RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team with this name already exists in tenant');
        END IF;
    END;
    
    -- Generate new team ID
    new_team_id := gen_random_uuid();
    
    -- Default settings if not provided
    default_settings := COALESCE(
        (team_data->'settings')::JSONB,
        '{
            "distribution_method": "round_robin",
            "max_tickets_per_agent": 20,
            "auto_assign": true
        }'::JSONB
    );
    
    -- Insert into tenant schema
    query := FORMAT('
        INSERT INTO %I.teams (
            id, name, description, settings, is_active
        ) VALUES (
            %L, %L, %L, %L, %L
        ) RETURNING row_to_json(teams.*)',
        schema_name_var,
        new_team_id,
        team_data->>'name',
        COALESCE(team_data->>'description', ''),
        default_settings,
        COALESCE((team_data->>'is_active')::BOOLEAN, true)
    );
    
    EXECUTE query INTO result;
    
    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), 
        tenant_id_param, 
        'admin_create_tenant_team',
        schema_name_var || '.teams', 
        new_team_id,
        JSON_BUILD_OBJECT(
            'created_team', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'team', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create team: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_team TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_team IS 'System admin: Create team in tenant isolated schema';

-- =====================================================
-- Function: admin_update_tenant_team
-- Description: Update team in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_team(
    tenant_id_param UUID,
    team_id_param UUID,
    team_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    old_data JSON;
    set_clauses TEXT[] := ARRAY[]::TEXT[];
    set_clause TEXT;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get old data for audit
    query := FORMAT('SELECT row_to_json(teams.*) FROM %I.teams WHERE id = %L',
        schema_name_var, team_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team not found');
    END IF;
    
    -- Build SET clause dynamically (only update provided fields)
    IF team_data ? 'name' THEN
        set_clauses := array_append(set_clauses, FORMAT('name = %L', team_data->>'name'));
    END IF;
    
    IF team_data ? 'description' THEN
        set_clauses := array_append(set_clauses, FORMAT('description = %L', team_data->>'description'));
    END IF;
    
    IF team_data ? 'settings' THEN
        set_clauses := array_append(set_clauses, FORMAT('settings = %L::JSONB', team_data->>'settings'));
    END IF;
    
    IF team_data ? 'is_active' THEN
        set_clauses := array_append(set_clauses, FORMAT('is_active = %L', (team_data->>'is_active')::BOOLEAN));
    END IF;
    
    -- Always update updated_at
    set_clauses := array_append(set_clauses, 'updated_at = NOW()');
    
    IF array_length(set_clauses, 1) = 1 THEN -- Only updated_at
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;
    
    set_clause := array_to_string(set_clauses, ', ');
    
    -- Update team
    query := FORMAT('
        UPDATE %I.teams SET %s
        WHERE id = %L
        RETURNING row_to_json(teams.*)',
        schema_name_var,
        set_clause,
        team_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_team',
        schema_name_var || '.teams', team_id_param,
        JSON_BUILD_OBJECT(
            'old', old_data, 
            'new', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'team', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update team: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_update_tenant_team TO authenticated;
COMMENT ON FUNCTION admin_update_tenant_team IS 'System admin: Update team in tenant isolated schema';

-- =====================================================
-- Function: admin_delete_tenant_team  
-- Description: Soft delete team in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_delete_tenant_team(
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
    
    -- Check for active members
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE team_id = %L AND is_active = true',
        schema_name_var, team_id_param);
    EXECUTE query INTO member_count;
    
    IF member_count > 0 AND NOT hard_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false, 
            'error', FORMAT('Cannot delete team with %s active members. Deactivate members first or use hard delete.', member_count),
            'member_count', member_count
        );
    END IF;
    
    IF hard_delete THEN
        -- Hard delete (permanent) - removes team, nullifies user team_ids
        query := FORMAT('UPDATE %I.users SET team_id = NULL WHERE team_id = %L',
            schema_name_var, team_id_param);
        EXECUTE query;
        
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
                'members_unassigned', member_count,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Team permanently deleted and members unassigned');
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

GRANT EXECUTE ON FUNCTION admin_delete_tenant_team TO authenticated;
COMMENT ON FUNCTION admin_delete_tenant_team IS 'System admin: Soft or hard delete team in tenant isolated schema';
