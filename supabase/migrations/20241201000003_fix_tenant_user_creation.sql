-- =====================================================
-- Fix Tenant User Creation
-- =====================================================
-- Migration: 20241201000003_fix_tenant_user_creation.sql
-- Purpose: Fix admin_create_tenant_user to also create user_tenant_mapping
-- Issues Fixed:
--   1. Creates entry in public.user_tenant_mapping for tenant linkage
--   2. Ensures tenant users are properly linked to tenants
-- =====================================================

-- Drop and recreate the function with mapping creation
DROP FUNCTION IF EXISTS admin_create_tenant_user(UUID, JSONB);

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
    auth_user_id_var UUID;
    mapping_id UUID;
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
        auth_user_id_var,
        user_data->>'email',
        COALESCE(user_data->>'full_name', ''),
        COALESCE(user_data->>'role', 'customer'),
        (user_data->>'team_id')::UUID,
        user_data->>'avatar_url',
        COALESCE((user_data->>'is_active')::BOOLEAN, true)
    );
    
    EXECUTE query INTO result;
    
    -- Create entry in public.user_tenant_mapping
    -- This links the auth user to the tenant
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
        new_user_id,
        JSON_BUILD_OBJECT(
            'created_user', result,
            'mapping_id', mapping_id,
            'admin_user_id', auth.uid()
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
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_user TO authenticated;

COMMENT ON FUNCTION admin_create_tenant_user IS 
'System admin: Create user in tenant isolated schema AND create mapping in public.user_tenant_mapping. Tenant users cannot be system_admin.';
