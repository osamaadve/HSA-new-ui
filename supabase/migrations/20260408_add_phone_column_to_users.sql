-- ============================================================
-- Migration: Add phone column to users tables and update RPC
-- ============================================================

-- 1. Add phone to template.users
ALTER TABLE template.users
  ADD COLUMN IF NOT EXISTS phone character varying(20) NULL;

CREATE INDEX IF NOT EXISTS idx_users_phone ON template.users USING btree (phone)
  WHERE phone IS NOT NULL;

-- 2. Add phone column to ALL existing tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE schema_name IS NOT NULL
    LOOP
        -- Add phone column
        EXECUTE FORMAT(
            'ALTER TABLE %I.users ADD COLUMN IF NOT EXISTS phone character varying(20) NULL',
            tenant_record.schema_name
        );
        -- Add index
        EXECUTE FORMAT(
            'CREATE INDEX IF NOT EXISTS idx_users_phone ON %I.users USING btree (phone) WHERE phone IS NOT NULL',
            tenant_record.schema_name
        );
    END LOOP;
END;
$$;

-- 3. Update admin_create_tenant_user RPC to handle phone
CREATE OR REPLACE FUNCTION public.admin_create_tenant_user(tenant_id_param uuid, user_data jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    auth_user_id_var UUID;
    mapping_id UUID;
    user_exists_count INTEGER;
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
    
    auth_user_id_var := (user_data->>'auth_user_id')::UUID;
    
    -- Validate role (only allow tenant roles, not system_admin)
    IF user_data->>'role' = 'system_admin' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Cannot create system admin from tenant users');
    END IF;
    
    -- Check if user already exists in this schema (by id = auth_user_id)
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE id = %L', 
        schema_name_var, auth_user_id_var);
    EXECUTE query INTO user_exists_count;
    
    IF user_exists_count > 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User already exists in tenant');
    END IF;
    
    -- Also check by email
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE email = %L', 
        schema_name_var, user_data->>'email');
    EXECUTE query INTO user_exists_count;
    
    IF user_exists_count > 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User with this email already exists in tenant');
    END IF;
    
    -- Insert into tenant schema - USE auth_user_id AS the id FOR CONSISTENCY
    -- Includes phone and district_id columns
    query := FORMAT('
        INSERT INTO %I.users (
            id, auth_user_id, email, full_name, phone, role, team_id, district_id, avatar_url, is_active, created_at, updated_at
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, NOW(), NOW()
        ) RETURNING row_to_json(users.*)',
        schema_name_var,
        auth_user_id_var,  -- id = auth_user_id
        auth_user_id_var,  -- auth_user_id
        user_data->>'email',
        COALESCE(user_data->>'full_name', ''),
        user_data->>'phone',  -- nullable
        COALESCE(user_data->>'role', 'customer'),
        (user_data->>'team_id')::UUID,
        (user_data->>'district_id')::UUID,
        user_data->>'avatar_url',
        COALESCE((user_data->>'is_active')::BOOLEAN, true)
    );
    
    EXECUTE query INTO result;
    
    -- Create entry in public.user_tenant_mapping (without phone)
    INSERT INTO public.user_tenant_mapping (
        id,
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        auth_user_id_var,
        tenant_id_param,
        COALESCE(user_data->>'role', 'customer'),
        COALESCE((user_data->>'is_active')::BOOLEAN, true),
        NOW(),
        NOW(),
        NOW()
    )
    ON CONFLICT (user_id, tenant_id) DO UPDATE
    SET 
        role = EXCLUDED.role,
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
    RETURNING id INTO mapping_id;
    
    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), 
        tenant_id_param, 
        'admin_create_tenant_user',
        schema_name_var || '.users', 
        auth_user_id_var,
        JSON_BUILD_OBJECT(
            'created_user', result,
            'mapping_id', mapping_id,
            'admin_user_id', auth.uid(),
            'note', 'id = auth_user_id for consistency'
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT(
        'success', true, 
        'user', result,
        'mapping_id', mapping_id
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create user: ' || SQLERRM);
END;
$function$;

-- 4. Update admin_get_tenant_users — add phone to SELECT list + search
CREATE OR REPLACE FUNCTION public.admin_get_tenant_users(tenant_id_param uuid, limit_param integer DEFAULT 50, offset_param integer DEFAULT 0, search_param text DEFAULT NULL::text, role_filter text DEFAULT NULL::text, status_filter boolean DEFAULT NULL::boolean)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    where_clauses TEXT[] := ARRAY[]::TEXT[];
    where_clause TEXT := '';
BEGIN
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
            FORMAT('(email ILIKE %L OR full_name ILIKE %L OR phone ILIKE %L)',
                '%' || search_param || '%',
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
                        phone,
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
$function$;

-- 5. Update admin_update_tenant_user
CREATE OR REPLACE FUNCTION public.admin_update_tenant_user(tenant_id_param uuid, user_id_param uuid, user_data jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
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

    IF user_data ? 'phone' THEN
        IF user_data->>'phone' IS NULL OR user_data->>'phone' = 'null' THEN
            set_clauses := array_append(set_clauses, 'phone = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('phone = %L', user_data->>'phone'));
        END IF;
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

    IF user_data ? 'district_id' THEN
        IF user_data->>'district_id' IS NULL OR user_data->>'district_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'district_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', user_data->>'district_id'));
        END IF;
    END IF;

    -- Always update updated_at
    set_clauses := array_append(set_clauses, 'updated_at = NOW()');

    IF array_length(set_clauses, 1) = 1 THEN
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

    -- Sync role to user_tenant_mapping if role was updated
    IF user_data ? 'role' THEN
        UPDATE public.user_tenant_mapping
        SET role = user_data->>'role',
            updated_at = NOW()
        WHERE user_id = user_id_param
          AND tenant_id = tenant_id_param;
    END IF;

    -- Sync is_active to user_tenant_mapping if changed
    IF user_data ? 'is_active' THEN
        UPDATE public.user_tenant_mapping
        SET is_active = (user_data->>'is_active')::BOOLEAN,
            updated_at = NOW()
        WHERE user_id = user_id_param
          AND tenant_id = tenant_id_param;
    END IF;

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
$function$;