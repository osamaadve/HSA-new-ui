-- =====================================================
-- SYSTEM ADMINS TABLE AND INFRASTRUCTURE
-- =====================================================
-- Creates dedicated table for platform administrators
-- Updates session tracking to support system admins
-- Adds admin management functions
-- =====================================================

-- =====================================================
-- STEP 1: CREATE SYSTEM ADMINS TABLE
-- =====================================================

CREATE TABLE public.system_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Profile Information
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE CHECK (email ~ '^[^@]+@[^@]+\.[^@]+$'),
    phone VARCHAR(50),
    avatar_url TEXT,
    
    -- Admin-Specific Fields
    admin_level VARCHAR(50) NOT NULL DEFAULT 'admin' 
        CHECK (admin_level IN ('super_admin', 'admin', 'support')),
    permissions JSONB DEFAULT '{
        "create_tenants": true,
        "delete_tenants": false,
        "manage_users": true,
        "manage_billing": false,
        "access_all_data": false,
        "manage_system_settings": true
    }'::jsonb NOT NULL,
    
    -- Feature Flags
    can_create_tenants BOOLEAN DEFAULT true NOT NULL,
    can_delete_tenants BOOLEAN DEFAULT false NOT NULL,
    can_manage_billing BOOLEAN DEFAULT false NOT NULL,
    can_access_all_data BOOLEAN DEFAULT false NOT NULL,
    
    -- Security
    mfa_enabled BOOLEAN DEFAULT false NOT NULL,
    mfa_method VARCHAR(50),
    api_key_hash VARCHAR(255),
    last_password_change TIMESTAMPTZ,
    failed_login_attempts INTEGER DEFAULT 0 NOT NULL,
    account_locked_until TIMESTAMPTZ,
    
    -- Activity Tracking
    last_login TIMESTAMPTZ,
    last_active TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0 NOT NULL,
    
    -- Settings & Preferences
    preferences JSONB DEFAULT '{
        "theme": "system",
        "language": "en",
        "dashboard_layout": "default"
    }'::jsonb NOT NULL,
    notification_settings JSONB DEFAULT '{
        "email_notifications": true,
        "system_alerts": true,
        "tenant_activity": false
    }'::jsonb NOT NULL,
    timezone VARCHAR(50) DEFAULT 'UTC' NOT NULL,
    
    -- Status & Metadata
    is_active BOOLEAN DEFAULT true NOT NULL,
    status VARCHAR(50) DEFAULT 'active' NOT NULL
        CHECK (status IN ('active', 'suspended', 'inactive', 'pending')),
    notes TEXT,
    
    -- Audit Fields
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    deleted_at TIMESTAMPTZ
);

-- Indexes for performance
CREATE INDEX idx_system_admins_auth_user ON public.system_admins(auth_user_id);
CREATE INDEX idx_system_admins_email ON public.system_admins(email);
CREATE INDEX idx_system_admins_active ON public.system_admins(is_active) WHERE is_active = true;
CREATE INDEX idx_system_admins_status ON public.system_admins(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_system_admins_level ON public.system_admins(admin_level);
CREATE INDEX idx_system_admins_last_login ON public.system_admins(last_login DESC);
CREATE INDEX idx_system_admins_created_at ON public.system_admins(created_at DESC);

COMMENT ON TABLE public.system_admins IS 'Platform administrators with system-wide access';
COMMENT ON COLUMN public.system_admins.auth_user_id IS 'References auth.users.id - the authentication user';
COMMENT ON COLUMN public.system_admins.admin_level IS 'Admin hierarchy: super_admin > admin > support';
COMMENT ON COLUMN public.system_admins.permissions IS 'Granular permission flags for admin capabilities';

-- =====================================================
-- STEP 2: UPDATE PERSISTENT SESSIONS FOR ADMINS
-- =====================================================

-- Make tenant_id nullable to support system admin sessions
ALTER TABLE public.persistent_sessions 
    ALTER COLUMN tenant_id DROP NOT NULL;

-- Add admin-specific columns
ALTER TABLE public.persistent_sessions
    ADD COLUMN IF NOT EXISTS is_admin_session BOOLEAN DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES public.system_admins(id);

-- Add indexes
CREATE INDEX idx_persistent_sessions_admin ON public.persistent_sessions(admin_id) 
    WHERE is_admin_session = true;

COMMENT ON COLUMN public.persistent_sessions.is_admin_session IS 'True if this is a system admin session (no tenant context)';
COMMENT ON COLUMN public.persistent_sessions.admin_id IS 'References system_admins.id for admin sessions';

-- =====================================================
-- STEP 3: ADMIN ACTIVITY LOG TABLE
-- =====================================================

CREATE TABLE public.system_admin_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID NOT NULL REFERENCES public.system_admins(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100),
    resource_id UUID,
    details JSONB DEFAULT '{}' NOT NULL,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN DEFAULT true NOT NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_admin_activity_admin ON public.system_admin_activity(admin_id);
CREATE INDEX idx_admin_activity_action ON public.system_admin_activity(action);
CREATE INDEX idx_admin_activity_resource ON public.system_admin_activity(resource_type, resource_id);
CREATE INDEX idx_admin_activity_created ON public.system_admin_activity(created_at DESC);

COMMENT ON TABLE public.system_admin_activity IS 'Tracks all system admin actions for security and audit';

-- =====================================================
-- STEP 4: ADMIN MANAGEMENT FUNCTIONS
-- =====================================================

-- Function: Create System Admin
CREATE OR REPLACE FUNCTION public.create_system_admin(
    auth_user_id_param UUID,
    full_name_param VARCHAR,
    email_param VARCHAR,
    admin_level_param VARCHAR DEFAULT 'admin',
    created_by_param UUID DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    admin_id UUID,
    message TEXT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_admin_id UUID;
    v_existing_admin UUID;
BEGIN
    -- Validate admin level
    IF admin_level_param NOT IN ('super_admin', 'admin', 'support') THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Invalid admin level. Must be: super_admin, admin, or support'::TEXT;
        RETURN;
    END IF;

    -- Check if auth user exists
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = auth_user_id_param) THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Auth user does not exist'::TEXT;
        RETURN;
    END IF;

    -- Check if already a system admin
    SELECT id INTO v_existing_admin
    FROM public.system_admins
    WHERE auth_user_id = auth_user_id_param
    AND deleted_at IS NULL;

    IF v_existing_admin IS NOT NULL THEN
        RETURN QUERY SELECT false, v_existing_admin, 'User is already a system admin'::TEXT;
        RETURN;
    END IF;

    -- Create system admin record
    INSERT INTO public.system_admins (
        auth_user_id,
        full_name,
        email,
        admin_level,
        created_by,
        is_active,
        status
    ) VALUES (
        auth_user_id_param,
        full_name_param,
        email_param,
        admin_level_param,
        created_by_param,
        true,
        'active'
    )
    RETURNING id INTO v_admin_id;

    -- Update auth.users metadata
    UPDATE auth.users
    SET 
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || 
            jsonb_build_object('role', 'system_admin', 'admin_level', admin_level_param),
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || 
            jsonb_build_object('role', 'system_admin', 'is_system_admin', true, 'admin_id', v_admin_id)
    WHERE id = auth_user_id_param;

    -- Log the action
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_CREATED',
        'system_admins',
        v_admin_id,
        jsonb_build_object(
            'admin_level', admin_level_param,
            'email', email_param,
            'created_by', created_by_param
        ),
        created_by_param
    );

    RETURN QUERY SELECT true, v_admin_id, 'System admin created successfully'::TEXT;
END;
$$;

-- Function: Update System Admin
CREATE OR REPLACE FUNCTION public.update_system_admin(
    admin_id_param UUID,
    full_name_param VARCHAR DEFAULT NULL,
    admin_level_param VARCHAR DEFAULT NULL,
    permissions_param JSONB DEFAULT NULL,
    is_active_param BOOLEAN DEFAULT NULL,
    status_param VARCHAR DEFAULT NULL,
    updated_by_param UUID DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_changes JSONB := '{}'::jsonb;
BEGIN
    -- Check if admin exists
    IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = admin_id_param AND deleted_at IS NULL) THEN
        RETURN QUERY SELECT false, 'System admin not found'::TEXT;
        RETURN;
    END IF;

    -- Build changes object and update
    UPDATE public.system_admins
    SET
        full_name = COALESCE(full_name_param, full_name),
        admin_level = COALESCE(admin_level_param, admin_level),
        permissions = COALESCE(permissions_param, permissions),
        is_active = COALESCE(is_active_param, is_active),
        status = COALESCE(status_param, status),
        updated_by = updated_by_param,
        updated_at = NOW()
    WHERE id = admin_id_param;

    -- Build changes for audit
    v_changes := jsonb_build_object(
        'full_name', full_name_param,
        'admin_level', admin_level_param,
        'is_active', is_active_param,
        'status', status_param
    );

    -- Log the update
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_UPDATED',
        'system_admins',
        admin_id_param,
        v_changes,
        updated_by_param
    );

    RETURN QUERY SELECT true, 'System admin updated successfully'::TEXT;
END;
$$;

-- Function: List System Admins
CREATE OR REPLACE FUNCTION public.list_system_admins(
    include_inactive BOOLEAN DEFAULT false,
    admin_level_filter VARCHAR DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    auth_user_id UUID,
    full_name VARCHAR,
    email VARCHAR,
    admin_level VARCHAR,
    permissions JSONB,
    is_active BOOLEAN,
    status VARCHAR,
    last_login TIMESTAMPTZ,
    login_count INTEGER,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        sa.id,
        sa.auth_user_id,
        sa.full_name,
        sa.email,
        sa.admin_level,
        sa.permissions,
        sa.is_active,
        sa.status,
        sa.last_login,
        sa.login_count,
        sa.created_at,
        sa.updated_at
    FROM public.system_admins sa
    WHERE sa.deleted_at IS NULL
        AND (include_inactive = true OR sa.is_active = true)
        AND (admin_level_filter IS NULL OR sa.admin_level = admin_level_filter)
    ORDER BY sa.created_at DESC;
END;
$$;

-- Function: Get System Admin by Auth User ID
CREATE OR REPLACE FUNCTION public.get_system_admin_by_auth_user(
    auth_user_id_param UUID
)
RETURNS TABLE (
    id UUID,
    auth_user_id UUID,
    full_name VARCHAR,
    email VARCHAR,
    admin_level VARCHAR,
    permissions JSONB,
    is_active BOOLEAN,
    status VARCHAR,
    last_login TIMESTAMPTZ,
    login_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT
        sa.id,
        sa.auth_user_id,
        sa.full_name,
        sa.email,
        sa.admin_level,
        sa.permissions,
        sa.is_active,
        sa.status,
        sa.last_login,
        sa.login_count
    FROM public.system_admins sa
    WHERE sa.auth_user_id = auth_user_id_param
        AND sa.deleted_at IS NULL
        AND sa.is_active = true;
END;
$$;

-- Function: Update Admin Login Activity
CREATE OR REPLACE FUNCTION public.update_admin_login_activity(
    auth_user_id_param UUID,
    ip_address_param INET DEFAULT NULL,
    user_agent_param TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_admin_id UUID;
BEGIN
    -- Get admin ID
    SELECT id INTO v_admin_id
    FROM public.system_admins
    WHERE auth_user_id = auth_user_id_param
    AND deleted_at IS NULL;

    IF v_admin_id IS NULL THEN
        RETURN false;
    END IF;

    -- Update login activity
    UPDATE public.system_admins
    SET
        last_login = NOW(),
        last_active = NOW(),
        login_count = login_count + 1,
        failed_login_attempts = 0,
        updated_at = NOW()
    WHERE id = v_admin_id;

    -- Log activity
    INSERT INTO public.system_admin_activity (
        admin_id,
        action,
        ip_address,
        user_agent,
        success
    ) VALUES (
        v_admin_id,
        'LOGIN',
        ip_address_param,
        user_agent_param,
        true
    );

    RETURN true;
END;
$$;

-- Function: Revoke Admin Access (Soft Delete)
CREATE OR REPLACE FUNCTION public.revoke_system_admin(
    admin_id_param UUID,
    revoked_by_param UUID
)
RETURNS TABLE (
    success BOOLEAN,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_auth_user_id UUID;
BEGIN
    -- Get auth user ID
    SELECT auth_user_id INTO v_auth_user_id
    FROM public.system_admins
    WHERE id = admin_id_param;

    IF v_auth_user_id IS NULL THEN
        RETURN QUERY SELECT false, 'System admin not found'::TEXT;
        RETURN;
    END IF;

    -- Soft delete
    UPDATE public.system_admins
    SET
        is_active = false,
        status = 'inactive',
        deleted_at = NOW(),
        updated_by = revoked_by_param,
        updated_at = NOW()
    WHERE id = admin_id_param;

    -- Update auth.users metadata
    UPDATE auth.users
    SET 
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) - 'role' - 'admin_level',
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'role' - 'is_system_admin' - 'admin_id'
    WHERE id = v_auth_user_id;

    -- Log revocation
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_REVOKED',
        'system_admins',
        admin_id_param,
        jsonb_build_object('revoked_by', revoked_by_param),
        revoked_by_param
    );

    RETURN QUERY SELECT true, 'System admin access revoked'::TEXT;
END;
$$;

-- =====================================================
-- STEP 5: CREATE ADMIN SESSION FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_admin_session(
    session_id_param VARCHAR,
    user_id_param UUID,
    admin_id_param UUID,
    device_info_param JSONB DEFAULT '{}',
    ip_address_param INET DEFAULT NULL,
    user_agent_param TEXT DEFAULT NULL,
    expires_in_hours_param INTEGER DEFAULT 24
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_session_id UUID;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_expires_at := NOW() + (expires_in_hours_param || ' hours')::INTERVAL;

    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        admin_id,
        is_admin_session,
        tenant_id,
        tenant_role,
        schema_name,
        device_info,
        ip_address,
        user_agent,
        expires_at,
        is_active
    ) VALUES (
        session_id_param,
        user_id_param,
        admin_id_param,
        true,
        NULL,  -- No tenant for admin sessions
        'system_admin',
        'public',
        device_info_param,
        ip_address_param,
        user_agent_param,
        v_expires_at,
        true
    )
    RETURNING id INTO v_session_id;

    RETURN v_session_id;
END;
$$;

-- =====================================================
-- STEP 6: ADD AUDIT LOG INDEX FOR ADMIN ACTIONS
-- =====================================================

CREATE INDEX idx_audit_logs_admin_actions 
    ON public.audit_logs(action) 
    WHERE action LIKE 'SYSTEM_ADMIN_%';

-- =====================================================
-- STEP 7: GRANT PERMISSIONS
-- =====================================================

-- Grant execute on functions
GRANT EXECUTE ON FUNCTION public.create_system_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_system_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_system_admins TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_system_admin_by_auth_user TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_admin_login_activity TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_system_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_admin_session TO authenticated;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

COMMENT ON SCHEMA public IS 'System admins infrastructure created - migration 20241130000000';
