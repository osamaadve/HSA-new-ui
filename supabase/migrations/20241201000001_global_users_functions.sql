-- =====================================================
-- Global User Management Functions
-- =====================================================
-- Migration: 20241201000001_global_users_functions.sql
-- Purpose: Create database functions for cross-tenant user management
-- Dependencies: user_tenant_mapping table, system_admins table
-- =====================================================

-- =====================================================
-- 1. LIST GLOBAL USERS (Cross-Tenant)
-- =====================================================
-- List all users across all tenants with filtering and pagination
CREATE OR REPLACE FUNCTION list_global_users(
    p_requesting_user_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS JSONB AS $$
DECLARE
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_role TEXT;
    v_status TEXT;
    v_tenant_id UUID;
    v_sort_by TEXT;
    v_sort_order TEXT;
    v_users JSONB;
    v_total_count INTEGER;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 25), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_role := p_filters->>'role';
    v_status := p_filters->>'status';
    v_tenant_id := (p_filters->>'tenant_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sort_by', 'created_at');
    v_sort_order := UPPER(COALESCE(p_filters->>'sort_order', 'desc'));

    -- Get total count
    SELECT COUNT(*)
    INTO v_total_count
    FROM public.user_tenant_mapping utm
    WHERE utm.deleted_at IS NULL
      AND (v_role IS NULL OR utm.tenant_role = v_role)
      AND (v_status IS NULL OR utm.status = v_status)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id);

    -- Get users with tenant info (without auth.users join - will be done in app)
    SELECT json_agg(
        json_build_object(
            'id', utm.id,
            'auth_user_id', utm.auth_user_id,
            'tenant_id', utm.tenant_id,
            'tenant_name', t.name,
            'role', utm.tenant_role,
            'status', utm.status,
            'is_active', utm.is_active,
            'last_login', utm.last_login,
            'created_at', utm.created_at,
            'updated_at', utm.updated_at
        )
        ORDER BY 
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'ASC' THEN utm.created_at END ASC,
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'DESC' THEN utm.created_at END DESC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'ASC' THEN utm.updated_at END ASC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'DESC' THEN utm.updated_at END DESC
    )
    INTO v_users
    FROM public.user_tenant_mapping utm
    LEFT JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE utm.deleted_at IS NULL
      AND (v_role IS NULL OR utm.tenant_role = v_role)
      AND (v_status IS NULL OR utm.status = v_status)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id)
    LIMIT v_limit OFFSET v_offset;

    RETURN json_build_object(
        'users', COALESCE(v_users, '[]'::json),
        'pagination', json_build_object(
            'page', v_page,
            'limit', v_limit,
            'total', v_total_count,
            'total_pages', CEIL(v_total_count::FLOAT / v_limit)
        )
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. GET GLOBAL USER
-- =====================================================
-- Get single user by ID with tenant info
CREATE OR REPLACE FUNCTION get_global_user(
    p_requesting_user_id UUID,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Get user with tenant info
    SELECT json_build_object(
        'id', utm.id,
        'auth_user_id', utm.auth_user_id,
        'tenant_id', utm.tenant_id,
        'tenant_name', t.name,
        'role', utm.tenant_role,
        'status', utm.status,
        'is_active', utm.is_active,
        'last_login', utm.last_login,
        'created_at', utm.created_at,
        'updated_at', utm.updated_at
    )
    INTO v_result
    FROM public.user_tenant_mapping utm
    LEFT JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE utm.id = p_user_id AND utm.deleted_at IS NULL;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. UPDATE GLOBAL USER
-- =====================================================
-- Update user information with audit logging
CREATE OR REPLACE FUNCTION update_global_user(
    p_requesting_user_id UUID,
    p_user_id UUID,
    p_updates JSONB
) RETURNS JSONB AS $$
DECLARE
    v_old_values JSONB;
    v_result JSONB;
    v_auth_user_id UUID;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Get old values and auth_user_id for audit
    SELECT 
        json_build_object(
            'tenant_role', tenant_role,
            'status', status,
            'tenant_id', tenant_id
        ),
        auth_user_id
    INTO v_old_values, v_auth_user_id
    FROM public.user_tenant_mapping
    WHERE id = p_user_id AND deleted_at IS NULL;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Prevent self-modification of critical fields
    IF v_auth_user_id = p_requesting_user_id THEN
        IF p_updates ? 'status' OR p_updates ? 'role' THEN
            RAISE EXCEPTION 'Cannot change own status or role';
        END IF;
    END IF;

    -- Verify new tenant exists if changing tenant
    IF p_updates ? 'tenant_id' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.tenants WHERE id = (p_updates->>'tenant_id')::UUID
        ) THEN
            RAISE EXCEPTION 'Tenant not found: %', p_updates->>'tenant_id';
        END IF;
    END IF;

    -- Update user
    UPDATE public.user_tenant_mapping
    SET 
        tenant_role = COALESCE(p_updates->>'role', tenant_role),
        status = COALESCE(p_updates->>'status', status),
        tenant_id = COALESCE((p_updates->>'tenant_id')::UUID, tenant_id),
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING json_build_object(
        'id', id,
        'auth_user_id', auth_user_id,
        'tenant_id', tenant_id,
        'role', tenant_role,
        'status', status,
        'updated_at', updated_at
    ) INTO v_result;

    -- Audit log
    INSERT INTO public.audit_logs (
        table_name,
        record_id,
        action,
        performed_by,
        changes,
        created_at
    ) VALUES (
        'user_tenant_mapping',
        p_user_id,
        'UPDATE_GLOBAL_USER',
        p_requesting_user_id,
        json_build_object(
            'old', v_old_values,
            'new', p_updates
        ),
        NOW()
    );

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. DELETE GLOBAL USER (Soft Delete)
-- =====================================================
-- Soft delete a user with safety checks
CREATE OR REPLACE FUNCTION delete_global_user(
    p_requesting_user_id UUID,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_auth_user_id UUID;
    v_is_system_admin BOOLEAN;
    v_system_admin_count INTEGER;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Get user's auth_user_id
    SELECT auth_user_id INTO v_auth_user_id
    FROM public.user_tenant_mapping
    WHERE id = p_user_id AND deleted_at IS NULL;

    IF v_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Prevent self-deletion
    IF v_auth_user_id = p_requesting_user_id THEN
        RAISE EXCEPTION 'Cannot delete yourself';
    END IF;

    -- Check if user is a system admin
    SELECT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = v_auth_user_id
    ) INTO v_is_system_admin;

    -- If user is system admin, check if they're the last one
    IF v_is_system_admin THEN
        SELECT COUNT(*) INTO v_system_admin_count
        FROM public.system_admins
        WHERE is_active = true;

        IF v_system_admin_count <= 1 THEN
            RAISE EXCEPTION 'Cannot delete the last system admin';
        END IF;
    END IF;

    -- Soft delete - set deleted_at timestamp
    UPDATE public.user_tenant_mapping
    SET 
        deleted_at = NOW(),
        status = 'inactive',
        is_active = false,
        updated_at = NOW()
    WHERE id = p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        table_name,
        record_id,
        action,
        performed_by,
        changes,
        created_at
    ) VALUES (
        'user_tenant_mapping',
        p_user_id,
        'DELETE_GLOBAL_USER',
        p_requesting_user_id,
        json_build_object(
            'auth_user_id', v_auth_user_id,
            'deleted_by_system_admin', true
        ),
        NOW()
    );

    RETURN json_build_object(
        'success', true,
        'message', 'User deleted successfully',
        'user_id', p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. CREATE GLOBAL USER
-- =====================================================
-- Create a new user in user_tenant_mapping
-- Note: auth.users creation must be done via Supabase Admin API in the application
CREATE OR REPLACE FUNCTION create_global_user_mapping(
    p_requesting_user_id UUID,
    p_auth_user_id UUID,
    p_tenant_id UUID,
    p_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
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

    -- Verify tenant exists if tenant_id provided
    IF p_tenant_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant_id) THEN
            RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
        END IF;
    END IF;

    -- Insert user mapping
    INSERT INTO public.user_tenant_mapping (
        auth_user_id,
        tenant_id,
        tenant_role,
        status,
        is_active,
        created_at,
        updated_at
    ) VALUES (
        p_auth_user_id,
        p_tenant_id,
        p_role,
        'active',
        true,
        NOW(),
        NOW()
    )
    RETURNING json_build_object(
        'id', id,
        'auth_user_id', auth_user_id,
        'tenant_id', tenant_id,
        'role', tenant_role,
        'status', status,
        'created_at', created_at
    ) INTO v_result;

    -- Audit log
    INSERT INTO public.audit_logs (
        table_name,
        record_id,
        action,
        performed_by,
        changes,
        created_at
    ) VALUES (
        'user_tenant_mapping',
        (v_result->>'id')::UUID,
        'CREATE_GLOBAL_USER',
        p_requesting_user_id,
        json_build_object(
            'auth_user_id', p_auth_user_id,
            'tenant_id', p_tenant_id,
            'role', p_role
        ),
        NOW()
    );

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Grant execute permissions
-- =====================================================
GRANT EXECUTE ON FUNCTION list_global_users(UUID, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION get_global_user(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION update_global_user(UUID, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_global_user(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION create_global_user_mapping(UUID, UUID, UUID, VARCHAR) TO authenticated;

-- =====================================================
-- Comments for documentation
-- =====================================================
COMMENT ON FUNCTION list_global_users IS 'List all users across all tenants with filtering and pagination (system admin only)';
COMMENT ON FUNCTION get_global_user IS 'Get single user by ID with tenant information (system admin only)';
COMMENT ON FUNCTION update_global_user IS 'Update user information with audit logging (system admin only)';
COMMENT ON FUNCTION delete_global_user IS 'Soft delete a user with safety checks (system admin only)';
COMMENT ON FUNCTION create_global_user_mapping IS 'Create user mapping after auth.users creation (system admin only)';
