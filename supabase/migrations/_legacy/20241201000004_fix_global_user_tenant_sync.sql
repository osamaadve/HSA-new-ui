-- =====================================================
-- Fix Global User Tenant Sync
-- =====================================================
-- Migration: 20241201000004_fix_global_user_tenant_sync.sql
-- Purpose: Update create_global_user_mapping to also create user in tenant's isolated schema
-- Issues Fixed:
--   1. Users created from global users feature now appear in tenant users table
--   2. Creates entry in both user_tenant_mapping AND tenant's isolated schema
-- =====================================================

DROP FUNCTION IF EXISTS create_global_user_mapping(UUID, UUID, UUID, VARCHAR);

CREATE OR REPLACE FUNCTION create_global_user_mapping(
    p_requesting_user_id UUID,
    p_user_id UUID,
    p_tenant_id UUID,
    p_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
    v_schema_name TEXT;
    v_auth_user RECORD;
    v_tenant_user_id UUID;
    v_query TEXT;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Validate role
    IF p_role NOT IN ('customer', 'support_agent', 'support_manager', 'system_admin') THEN
        RAISE EXCEPTION 'Invalid role: %', p_role;
    END IF;

    -- Get auth user details
    SELECT id, email, raw_user_meta_data
    INTO v_auth_user
    FROM auth.users
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Auth user not found: %', p_user_id;
    END IF;

    -- If tenant is assigned, get schema name and create user in tenant schema
    IF p_tenant_id IS NOT NULL THEN
        -- Get tenant schema name
        SELECT schema_name INTO v_schema_name
        FROM public.tenants
        WHERE id = p_tenant_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
        END IF;

        -- Check if user already exists in tenant schema
        v_query := FORMAT('SELECT id FROM %I.users WHERE auth_user_id = %L', v_schema_name, p_user_id);
        EXECUTE v_query INTO v_tenant_user_id;

        -- Only create if doesn't exist
        IF v_tenant_user_id IS NULL THEN
            v_tenant_user_id := gen_random_uuid();
            
            -- Create user in tenant's isolated schema
            v_query := FORMAT('
                INSERT INTO %I.users (
                    id,
                    auth_user_id,
                    email,
                    full_name,
                    role,
                    is_active,
                    created_at,
                    updated_at
                ) VALUES (
                    %L,
                    %L,
                    %L,
                    %L,
                    %L,
                    true,
                    NOW(),
                    NOW()
                )',
                v_schema_name,
                v_tenant_user_id,
                p_user_id,
                v_auth_user.email,
                COALESCE(v_auth_user.raw_user_meta_data->>'name', v_auth_user.email),
                p_role
            );
            
            EXECUTE v_query;
        END IF;
    END IF;

    -- Insert or update user mapping in public.user_tenant_mapping
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        p_user_id,
        p_tenant_id,
        p_role,
        true,
        NOW(),
        NOW(),
        NOW()
    )
    ON CONFLICT (user_id, tenant_id) DO UPDATE SET
        role = EXCLUDED.role,
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
    RETURNING jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'tenant_id', tenant_id,
        'role', role,
        'is_active', is_active,
        'created_at', created_at,
        'tenant_user_created', p_tenant_id IS NOT NULL
    ) INTO v_result;

    -- Audit log
    BEGIN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            user_id,
            tenant_id,
            changes,
            created_at
        ) VALUES (
            'user_tenant_mapping',
            (v_result->>'id')::UUID,
            'CREATE_GLOBAL_USER',
            p_requesting_user_id,
            p_tenant_id,
            jsonb_build_object(
                'user_id', p_user_id,
                'tenant_id', p_tenant_id,
                'role', p_role,
                'schema_name', v_schema_name,
                'tenant_user_id', v_tenant_user_id
            ),
            NOW()
        );
    EXCEPTION
        WHEN undefined_table THEN
            NULL;
    END;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION create_global_user_mapping(UUID, UUID, UUID, VARCHAR) TO authenticated;

COMMENT ON FUNCTION create_global_user_mapping IS 
'Create global user mapping. If tenant is assigned, also creates user in tenant isolated schema. System admin only.';
