-- =====================================================
-- TENANT CONTEXT MANAGEMENT SYSTEM
-- =====================================================
-- This migration creates functions and utilities for managing
-- tenant context at the database level, ensuring proper data
-- isolation and security through Row-Level Security (RLS).
--
-- Author: HSA Development Team
-- Date: 2024-11-28
-- Task: 2.1.3a - Context Management System
-- =====================================================

-- =====================================================
-- 1. SESSION CONFIGURATION SETTINGS
-- =====================================================
-- Define custom session variables for tenant context
-- These variables persist for the duration of a database session

-- Enable custom session variables
ALTER DATABASE postgres SET app.current_tenant_id = '';
ALTER DATABASE postgres SET app.current_user_id = '';
ALTER DATABASE postgres SET app.current_user_role = '';

-- =====================================================
-- 2. CONTEXT SETTING FUNCTIONS
-- =====================================================

-- -----------------------------------------------------
-- Function: set_tenant_context
-- Purpose: Sets the tenant context for the current session
-- Parameters:
--   - tenant_id_param: UUID of the tenant
--   - user_id_param: UUID of the user (optional)
--   - user_role_param: Role of the user (optional)
-- Returns: BOOLEAN (true if successful)
-- Usage: SELECT set_tenant_context('tenant-uuid', 'user-uuid', 'support_agent');
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION set_tenant_context(
    tenant_id_param UUID,
    user_id_param UUID DEFAULT NULL,
    user_role_param TEXT DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    tenant_exists BOOLEAN;
    user_has_access BOOLEAN;
BEGIN
    -- Validate tenant exists
    SELECT EXISTS(
        SELECT 1 FROM public.tenants 
        WHERE id = tenant_id_param 
        AND is_active = true
    ) INTO tenant_exists;
    
    IF NOT tenant_exists THEN
        RAISE EXCEPTION 'Invalid or inactive tenant: %', tenant_id_param;
    END IF;
    
    -- If user_id provided, validate user has access to this tenant
    IF user_id_param IS NOT NULL THEN
        SELECT EXISTS(
            SELECT 1 FROM public.user_tenant_mapping
            WHERE user_id = user_id_param
            AND tenant_id = tenant_id_param
            AND is_active = true
        ) INTO user_has_access;
        
        IF NOT user_has_access THEN
            RAISE EXCEPTION 'User % does not have access to tenant %', user_id_param, tenant_id_param;
        END IF;
    END IF;
    
    -- Set session variables
    PERFORM set_config('app.current_tenant_id', tenant_id_param::text, false);
    
    IF user_id_param IS NOT NULL THEN
        PERFORM set_config('app.current_user_id', user_id_param::text, false);
    END IF;
    
    IF user_role_param IS NOT NULL THEN
        PERFORM set_config('app.current_user_role', user_role_param, false);
    END IF;
    
    -- Log context setting (optional, for debugging)
    RAISE NOTICE 'Tenant context set: tenant=%, user=%, role=%', 
        tenant_id_param, user_id_param, user_role_param;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION set_tenant_context(UUID, UUID, TEXT) TO authenticated;

-- -----------------------------------------------------
-- Function: get_current_tenant_id
-- Purpose: Retrieves the current tenant ID from session
-- Returns: UUID of current tenant, or NULL if not set
-- Usage: SELECT get_current_tenant_id();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION get_current_tenant_id()
RETURNS UUID AS $$
DECLARE
    tenant_id TEXT;
BEGIN
    -- Get the session variable
    tenant_id := current_setting('app.current_tenant_id', true);
    
    -- Return NULL if empty or not set
    IF tenant_id IS NULL OR tenant_id = '' THEN
        RETURN NULL;
    END IF;
    
    -- Convert to UUID and return
    RETURN tenant_id::UUID;
EXCEPTION
    WHEN OTHERS THEN
        -- Return NULL on any error (e.g., invalid UUID format)
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION get_current_tenant_id() TO authenticated;

-- -----------------------------------------------------
-- Function: get_current_user_id
-- Purpose: Retrieves the current user ID from session
-- Returns: UUID of current user, or NULL if not set
-- Usage: SELECT get_current_user_id();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION get_current_user_id()
RETURNS UUID AS $$
DECLARE
    user_id TEXT;
BEGIN
    user_id := current_setting('app.current_user_id', true);
    
    IF user_id IS NULL OR user_id = '' THEN
        RETURN NULL;
    END IF;
    
    RETURN user_id::UUID;
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_current_user_id() TO authenticated;

-- -----------------------------------------------------
-- Function: get_current_user_role
-- Purpose: Retrieves the current user role from session
-- Returns: TEXT role name, or NULL if not set
-- Usage: SELECT get_current_user_role();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION get_current_user_role()
RETURNS TEXT AS $$
DECLARE
    user_role TEXT;
BEGIN
    user_role := current_setting('app.current_user_role', true);
    
    IF user_role IS NULL OR user_role = '' THEN
        RETURN NULL;
    END IF;
    
    RETURN user_role;
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_current_user_role() TO authenticated;

-- -----------------------------------------------------
-- Function: clear_tenant_context
-- Purpose: Clears the tenant context from the current session
-- Returns: BOOLEAN (true if successful)
-- Usage: SELECT clear_tenant_context();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION clear_tenant_context()
RETURNS BOOLEAN AS $$
BEGIN
    -- Clear all session variables
    PERFORM set_config('app.current_tenant_id', '', false);
    PERFORM set_config('app.current_user_id', '', false);
    PERFORM set_config('app.current_user_role', '', false);
    
    RAISE NOTICE 'Tenant context cleared';
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION clear_tenant_context() TO authenticated;

-- =====================================================
-- 3. CONTEXT VALIDATION FUNCTIONS
-- =====================================================

-- -----------------------------------------------------
-- Function: validate_tenant_context
-- Purpose: Validates that tenant context is set and valid
-- Returns: BOOLEAN (true if valid, raises exception if not)
-- Usage: SELECT validate_tenant_context();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION validate_tenant_context()
RETURNS BOOLEAN AS $$
DECLARE
    current_tenant UUID;
BEGIN
    current_tenant := get_current_tenant_id();
    
    IF current_tenant IS NULL THEN
        RAISE EXCEPTION 'No tenant context set. Please set tenant context before accessing data.';
    END IF;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION validate_tenant_context() TO authenticated;

-- -----------------------------------------------------
-- Function: is_tenant_context_set
-- Purpose: Checks if tenant context is currently set
-- Returns: BOOLEAN (true if set, false otherwise)
-- Usage: SELECT is_tenant_context_set();
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION is_tenant_context_set()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN get_current_tenant_id() IS NOT NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION is_tenant_context_set() TO authenticated;

-- =====================================================
-- 4. HELPER FUNCTIONS FOR COMMON OPERATIONS
-- =====================================================

-- -----------------------------------------------------
-- Function: ensure_tenant_context
-- Purpose: Ensures tenant context is set for a user
-- Parameters:
--   - user_id_param: UUID of the user
-- Returns: UUID of the tenant
-- Usage: SELECT ensure_tenant_context('user-uuid');
-- Note: This function looks up the user's default tenant
--       and sets the context automatically
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION ensure_tenant_context(
    user_id_param UUID
) RETURNS UUID AS $$
DECLARE
    user_tenant_id UUID;
    user_role TEXT;
BEGIN
    -- Check if context is already set
    IF is_tenant_context_set() THEN
        RETURN get_current_tenant_id();
    END IF;
    
    -- Look up user's primary tenant
    SELECT 
        utm.tenant_id,
        utm.role
    INTO 
        user_tenant_id,
        user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = user_id_param
    AND utm.is_active = true
    ORDER BY utm.created_at ASC -- Use first/oldest mapping as primary
    LIMIT 1;
    
    IF user_tenant_id IS NULL THEN
        RAISE EXCEPTION 'User % has no active tenant mapping', user_id_param;
    END IF;
    
    -- Set the context
    PERFORM set_tenant_context(user_tenant_id, user_id_param, user_role);
    
    RETURN user_tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION ensure_tenant_context(UUID) TO authenticated;

-- =====================================================
-- 5. AUDIT AND LOGGING
-- =====================================================

-- Create a table for context access logs (optional, for security auditing)
CREATE TABLE IF NOT EXISTS public.tenant_context_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id),
    user_id UUID,
    user_role TEXT,
    action TEXT NOT NULL, -- 'set', 'clear', 'validate'
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_context_audit_tenant 
    ON public.tenant_context_audit(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_context_audit_user 
    ON public.tenant_context_audit(user_id, created_at DESC);

-- Enable RLS on audit table
ALTER TABLE public.tenant_context_audit ENABLE ROW LEVEL SECURITY;

-- Policy: System admins can view all audit logs
CREATE POLICY "System admins can view audit logs"
    ON public.tenant_context_audit
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.user_tenant_mapping
            WHERE user_id = auth.uid()
            AND role = 'system_admin'
        )
    );

-- Policy: Users can view their own audit logs
CREATE POLICY "Users can view own audit logs"
    ON public.tenant_context_audit
    FOR SELECT
    USING (user_id = auth.uid());

-- -----------------------------------------------------
-- Function: log_context_action
-- Purpose: Logs context-related actions for auditing
-- Parameters:
--   - action_param: Action type ('set', 'clear', 'validate')
-- Returns: BOOLEAN
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION log_context_action(
    action_param TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    current_tenant UUID;
    current_user UUID;
    current_role TEXT;
BEGIN
    current_tenant := get_current_tenant_id();
    current_user := get_current_user_id();
    current_role := get_current_user_role();
    
    -- Only log if tenant context is set
    IF current_tenant IS NOT NULL THEN
        INSERT INTO public.tenant_context_audit (
            tenant_id,
            user_id,
            user_role,
            action
        ) VALUES (
            current_tenant,
            current_user,
            current_role,
            action_param
        );
    END IF;
    
    RETURN true;
EXCEPTION
    WHEN OTHERS THEN
        -- Don't fail on logging errors
        RAISE WARNING 'Failed to log context action: %', SQLERRM;
        RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION log_context_action(TEXT) TO authenticated;

-- =====================================================
-- 6. COMMENTS AND DOCUMENTATION
-- =====================================================

COMMENT ON FUNCTION set_tenant_context IS 
'Sets the tenant context for the current database session. This function validates the tenant exists and is active, and optionally validates user access.';

COMMENT ON FUNCTION get_current_tenant_id IS 
'Retrieves the currently set tenant ID from the session. Returns NULL if no context is set.';

COMMENT ON FUNCTION clear_tenant_context IS 
'Clears all tenant context variables from the current session.';

COMMENT ON FUNCTION validate_tenant_context IS 
'Validates that a tenant context is currently set. Raises an exception if not set.';

COMMENT ON FUNCTION ensure_tenant_context IS 
'Automatically sets tenant context for a user by looking up their primary tenant mapping.';

COMMENT ON TABLE public.tenant_context_audit IS 
'Audit log for tenant context operations. Tracks when context is set, cleared, or validated for security monitoring.';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Verification query to test the functions
DO $$
BEGIN
    RAISE NOTICE '✅ Tenant Context Management System installed successfully';
    RAISE NOTICE 'Functions created:';
    RAISE NOTICE '  - set_tenant_context(tenant_id, user_id, role)';
    RAISE NOTICE '  - get_current_tenant_id()';
    RAISE NOTICE '  - get_current_user_id()';
    RAISE NOTICE '  - get_current_user_role()';
    RAISE NOTICE '  - clear_tenant_context()';
    RAISE NOTICE '  - validate_tenant_context()';
    RAISE NOTICE '  - is_tenant_context_set()';
    RAISE NOTICE '  - ensure_tenant_context(user_id)';
    RAISE NOTICE '  - log_context_action(action)';
    RAISE NOTICE '';
    RAISE NOTICE 'Next steps:';
    RAISE NOTICE '  1. Update RLS policies to use get_current_tenant_id()';
    RAISE NOTICE '  2. Create middleware to set context on each request';
    RAISE NOTICE '  3. Test context isolation between tenants';
END $$;
