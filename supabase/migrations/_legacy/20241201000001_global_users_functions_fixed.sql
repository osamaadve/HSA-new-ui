-- =====================================================
-- Global User Management Functions (FIXED)
-- =====================================================
-- Migration: 20241201000001_global_users_functions_fixed.sql
-- Purpose: Fix column references to match actual schema
-- Fixes:
--   - deleted_at → removed (use is_active instead)
--   - auth_user_id → user_id
--   - tenant_role → role
--   - status → removed (use is_active)
-- =====================================================

-- Drop existing functions
DROP FUNCTION IF EXISTS list_global_users(UUID, JSONB, JSONB);
DROP FUNCTION IF EXISTS get_global_user(UUID, UUID);
DROP FUNCTION IF EXISTS update_global_user(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS delete_global_user(UUID, UUID);
DROP FUNCTION IF EXISTS create_global_user_mapping(UUID, UUID, UUID, VARCHAR);

-- =====================================================
-- 1. LIST GLOBAL USERS (Cross-Tenant)
-- =====================================================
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
    v_is_active BOOLEAN;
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
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_tenant_id := (p_filters->>'tenant_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sort_by', 'created_at');
    v_sort_order := UPPER(COALESCE(p_filters->>'sort_order', 'DESC'));

    -- Get total count
    SELECT COUNT(*)
    INTO v_total_count
    FROM public.user_tenant_mapping utm
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id);

    -- Get users with tenant info
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', utm.id,
            'user_id', utm.user_id,
            'tenant_id', utm.tenant_id,
            'tenant_name', t.name,
            'role', utm.role,
            'is_active', utm.is_active,
            'joined_at', utm.joined_at,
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
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id)
    LIMIT v_limit OFFSET v_offset;

    RETURN jsonb_build_object(
        'users', COALESCE(v_users, '[]'::jsonb),
        'pagination', jsonb_build_object(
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
    SELECT jsonb_build_object(
        'id', utm.id,
        'user_id', utm.user_id,
        'tenant_id', utm.tenant_id,
        'tenant_name', t.name,
        'role', utm.role,
        'is_active', utm.is_active,
        'joined_at', utm.joined_at,
        'last_login', utm.last_login,
        'created_at', utm.created_at,
        'updated_at', utm.updated_at
    )
    INTO v_result
    FROM public.user_tenant_mapping utm
    LEFT JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE utm.id = p_user_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. UPDATE GLOBAL USER
-- =====================================================
CREATE OR REPLACE FUNCTION update_global_user(
    p_requesting_user_id UUID,
    p_user_id UUID,
    p_updates JSONB
) RETURNS JSONB AS $$
DECLARE
    v_old_values JSONB;
    v_result JSONB;
    v_user_id UUID;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Get old values and user_id for audit
    SELECT 
        jsonb_build_object(
            'role', role,
            'is_active', is_active,
            'tenant_id', tenant_id
        ),
        user_id
    INTO v_old_values, v_user_id
    FROM public.user_tenant_mapping
    WHERE id = p_user_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Prevent self-modification of critical fields
    IF v_user_id = p_requesting_user_id THEN
        IF p_updates ? 'is_active' OR p_updates ? 'role' THEN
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
        role = COALESCE(p_updates->>'role', role),
        is_active = COALESCE((p_updates->>'is_active')::BOOLEAN, is_active),
        tenant_id = COALESCE((p_updates->>'tenant_id')::UUID, tenant_id),
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'tenant_id', tenant_id,
        'role', role,
        'is_active', is_active,
        'updated_at', updated_at
    ) INTO v_result;

    -- Audit log (if audit_logs table exists)
    BEGIN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            user_id,
            changes,
            created_at
        ) VALUES (
            'user_tenant_mapping',
            p_user_id,
            'UPDATE_GLOBAL_USER',
            p_requesting_user_id,
            jsonb_build_object(
                'old', v_old_values,
                'new', p_updates
            ),
            NOW()
        );
    EXCEPTION
        WHEN undefined_table THEN
            -- Audit logs table doesn't exist yet, skip
            NULL;
    END;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. DELETE GLOBAL USER (Deactivate)
-- =====================================================
CREATE OR REPLACE FUNCTION delete_global_user(
    p_requesting_user_id UUID,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_user_id UUID;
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

    -- Get user's user_id
    SELECT user_id INTO v_user_id
    FROM public.user_tenant_mapping
    WHERE id = p_user_id;

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Prevent self-deletion
    IF v_user_id = p_requesting_user_id THEN
        RAISE EXCEPTION 'Cannot delete yourself';
    END IF;

    -- Check if user is a system admin
    SELECT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = v_user_id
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

    -- Deactivate user (soft delete)
    UPDATE public.user_tenant_mapping
    SET 
        is_active = false,
        updated_at = NOW()
    WHERE id = p_user_id;

    -- Audit log (if audit_logs table exists)
    BEGIN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            user_id,
            changes,
            created_at
        ) VALUES (
            'user_tenant_mapping',
            p_user_id,
            'DELETE_GLOBAL_USER',
            p_requesting_user_id,
            jsonb_build_object(
                'user_id', v_user_id,
                'deleted_by_system_admin', true
            ),
            NOW()
        );
    EXCEPTION
        WHEN undefined_table THEN
            -- Audit logs table doesn't exist yet, skip
            NULL;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User deactivated successfully',
        'user_id', p_user_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. CREATE GLOBAL USER
-- =====================================================
CREATE OR REPLACE FUNCTION create_global_user_mapping(
    p_requesting_user_id UUID,
    p_user_id UUID,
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
    RETURNING jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'tenant_id', tenant_id,
        'role', role,
        'is_active', is_active,
        'created_at', created_at
    ) INTO v_result;

    -- Audit log (if audit_logs table exists)
    BEGIN
        INSERT INTO public.audit_logs (
            table_name,
            record_id,
            action,
            user_id,
            changes,
            created_at
        ) VALUES (
            'user_tenant_mapping',
            (v_result->>'id')::UUID,
            'CREATE_GLOBAL_USER',
            p_requesting_user_id,
            jsonb_build_object(
                'user_id', p_user_id,
                'tenant_id', p_tenant_id,
                'role', p_role
            ),
            NOW()
        );
    EXCEPTION
        WHEN undefined_table THEN
            -- Audit logs table doesn't exist yet, skip
            NULL;
    END;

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
COMMENT ON FUNCTION delete_global_user IS 'Deactivate a user with safety checks (system admin only)';
COMMENT ON FUNCTION create_global_user_mapping IS 'Create user mapping after auth.users creation (system admin only)';
