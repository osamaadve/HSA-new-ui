-- =====================================================
-- ADMIN CROSS-SCHEMA USER MANAGEMENT FUNCTIONS
-- =====================================================
-- Allow system admins to manage users in tenant schemas
-- Phase 1.1: User CRUD operations
-- =====================================================

-- =====================================================
-- Function: admin_get_tenant_users
-- Description: Get all users from a tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_users(
    tenant_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0,
    search_param TEXT DEFAULT NULL,
    role_filter TEXT DEFAULT NULL,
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
            FORMAT('(email ILIKE %L OR full_name ILIKE %L)', 
                '%' || search_param || '%', 
                '%' || search_param || '%')
        );
    END IF;
    
    IF role_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('role = %L', role_filter)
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
            ''users'', COALESCE((
                SELECT JSON_AGG(row_to_json(u))
                FROM (
                    SELECT 
                        id,
                        auth_user_id,
                        email,
                        full_name,
                        role,
                        team_id,
                        avatar_url,
                        is_active,
                        created_at,
                        updated_at
                    FROM %I.users
                    %s
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                ) u
            ), ''[]''::json),
            ''total'', (SELECT COUNT(*) FROM %I.users %s),
            ''page'', %s,
            ''limit'', %s
        )',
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
            'error', 'Failed to query tenant users: ' || SQLERRM
        );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_users TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_users IS 'System admin: Get users from tenant isolated schema with search/filter';

-- =====================================================
-- Function: admin_create_tenant_user
-- Description: Create a new user in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_create_tenant_user(
    tenant_id_param UUID,
    user_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_user_id UUID;
BEGIN
    -- Get schema name
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF user_data->>'email' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Email is required');
    END IF;
    
    IF user_data->>'auth_user_id' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Auth user ID is required');
    END IF;
    
    -- Check if user already exists in this schema
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE email = %L', 
        schema_name_var, user_data->>'email');
    
    DECLARE
        user_exists INTEGER;
    BEGIN
        EXECUTE query INTO user_exists;
        IF user_exists > 0 THEN
            RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User with this email already exists in tenant');
        END IF;
    END;
    
    -- Generate new user ID
    new_user_id := gen_random_uuid();
    
    -- Insert into tenant schema
    query := FORMAT('
        INSERT INTO %I.users (
            id, auth_user_id, email, full_name, role, team_id, avatar_url, is_active
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(users.*)',
        schema_name_var,
        new_user_id,
        user_data->>'auth_user_id',
        user_data->>'email',
        COALESCE(user_data->>'full_name', ''),
        COALESCE(user_data->>'role', 'customer'),
        (user_data->>'team_id')::UUID,
        user_data->>'avatar_url',
        COALESCE((user_data->>'is_active')::BOOLEAN, true)
    );
    
    EXECUTE query INTO result;
    
    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), 
        tenant_id_param, 
        'admin_create_tenant_user',
        schema_name_var || '.users', 
        new_user_id,
        JSON_BUILD_OBJECT(
            'created_user', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'user', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create user: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_user TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_user IS 'System admin: Create user in tenant isolated schema';

-- =====================================================
-- Function: admin_update_tenant_user
-- Description: Update user in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_user(
    tenant_id_param UUID,
    user_id_param UUID,
    user_data JSONB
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
    query := FORMAT('SELECT row_to_json(users.*) FROM %I.users WHERE id = %L',
        schema_name_var, user_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User not found');
    END IF;
    
    -- Build SET clause dynamically (only update provided fields)
    IF user_data ? 'email' THEN
        set_clauses := array_append(set_clauses, FORMAT('email = %L', user_data->>'email'));
    END IF;
    
    IF user_data ? 'full_name' THEN
        set_clauses := array_append(set_clauses, FORMAT('full_name = %L', user_data->>'full_name'));
    END IF;
    
    IF user_data ? 'role' THEN
        set_clauses := array_append(set_clauses, FORMAT('role = %L', user_data->>'role'));
    END IF;
    
    IF user_data ? 'team_id' THEN
        IF user_data->>'team_id' IS NULL OR user_data->>'team_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'team_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('team_id = %L::UUID', user_data->>'team_id'));
        END IF;
    END IF;
    
    IF user_data ? 'avatar_url' THEN
        set_clauses := array_append(set_clauses, FORMAT('avatar_url = %L', user_data->>'avatar_url'));
    END IF;
    
    IF user_data ? 'is_active' THEN
        set_clauses := array_append(set_clauses, FORMAT('is_active = %L', (user_data->>'is_active')::BOOLEAN));
    END IF;
    
    -- Always update updated_at
    set_clauses := array_append(set_clauses, 'updated_at = NOW()');
    
    IF array_length(set_clauses, 1) = 1 THEN -- Only updated_at
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;
    
    set_clause := array_to_string(set_clauses, ', ');
    
    -- Update user
    query := FORMAT('
        UPDATE %I.users SET %s
        WHERE id = %L
        RETURNING row_to_json(users.*)',
        schema_name_var,
        set_clause,
        user_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_user',
        schema_name_var || '.users', user_id_param,
        JSON_BUILD_OBJECT(
            'old', old_data, 
            'new', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'user', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update user: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_update_tenant_user TO authenticated;
COMMENT ON FUNCTION admin_update_tenant_user IS 'System admin: Update user in tenant isolated schema';

-- =====================================================
-- Function: admin_delete_tenant_user  
-- Description: Soft delete user in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_delete_tenant_user(
    tenant_id_param UUID,
    user_id_param UUID,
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
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get data for audit before deletion
    query := FORMAT('SELECT row_to_json(users.*) FROM %I.users WHERE id = %L',
        schema_name_var, user_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User not found');
    END IF;
    
    IF hard_delete THEN
        -- Hard delete (permanent)
        query := FORMAT('DELETE FROM %I.users WHERE id = %L', 
            schema_name_var, user_id_param);
        EXECUTE query;
        
        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_hard_delete_tenant_user',
            schema_name_var || '.users', user_id_param,
            JSON_BUILD_OBJECT(
                'deleted_user', old_data,
                'hard_delete', true,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'User permanently deleted');
    ELSE
        -- Soft delete (set is_active = false)
        query := FORMAT('
            UPDATE %I.users SET is_active = false, updated_at = NOW()
            WHERE id = %L',
            schema_name_var, user_id_param
        );
        EXECUTE query;
        
        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_soft_delete_tenant_user',
            schema_name_var || '.users', user_id_param,
            JSON_BUILD_OBJECT(
                'deactivated_user', old_data,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'User deactivated');
    END IF;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete user: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_tenant_user TO authenticated;
COMMENT ON FUNCTION admin_delete_tenant_user IS 'System admin: Soft or hard delete user in tenant isolated schema';

-- =====================================================
-- Function: admin_get_tenant_user_by_id
-- Description: Get single user details from tenant schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_user_by_id(
    tenant_id_param UUID,
    user_id_param UUID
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
            ''user'', row_to_json(u.*)
        )
        FROM %I.users u
        WHERE u.id = %L',
        schema_name_var,
        user_id_param
    );
    
    EXECUTE query INTO result;
    
    IF result IS NULL OR result->>'success' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User not found');
    END IF;
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_user_by_id TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_user_by_id IS 'System admin: Get single user from tenant isolated schema';
