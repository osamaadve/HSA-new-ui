-- =====================================================
-- PHASE 2: SCHEMA-BASED CONTEXT MANAGEMENT
-- =====================================================
-- This migration enhances tenant context management for schema-based isolation
-- Compatible with Phase 1 (no schemas) and Phase 2 (with schemas)
-- =====================================================

-- =====================================================
-- AUDIT TABLE FOR CONTEXT TRACKING
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_context_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID,
    schema_name TEXT NOT NULL,
    user_id UUID,
    user_role TEXT,
    action TEXT NOT NULL CHECK (action IN ('set_schema_context', 'clear_context', 'validate_context')),
    session_id TEXT,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_tenant_context_audit_tenant_id ON public.tenant_context_audit(tenant_id);
CREATE INDEX idx_tenant_context_audit_user_id ON public.tenant_context_audit(user_id);
CREATE INDEX idx_tenant_context_audit_created_at ON public.tenant_context_audit(created_at DESC);
CREATE INDEX idx_tenant_context_audit_action ON public.tenant_context_audit(action);

COMMENT ON TABLE public.tenant_context_audit IS 'Audit log for tenant schema context operations';

-- =====================================================
-- ENHANCED SCHEMA CONTEXT FUNCTION
-- =====================================================
-- Replaces simple Phase 1 version with enhanced tracking

CREATE OR REPLACE FUNCTION set_tenant_context_schema(
    tenant_id_param UUID,
    schema_name_param TEXT,
    user_id_param UUID DEFAULT NULL,
    user_role_param TEXT DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    tenant_exists BOOLEAN;
    schema_exists BOOLEAN;
BEGIN
    -- Validate tenant exists and is active
    SELECT EXISTS(
        SELECT 1 FROM public.tenants 
        WHERE id = tenant_id_param 
        AND is_active = true
    ) INTO tenant_exists;
    
    IF NOT tenant_exists THEN
        RAISE EXCEPTION 'Invalid or inactive tenant: %', tenant_id_param;
    END IF;
    
    -- Validate schema name format
    IF schema_name_param !~ '^tenant_[a-z0-9_]+$' THEN
        RAISE EXCEPTION 'Invalid schema name format: %', schema_name_param;
    END IF;
    
    -- Check if schema exists (Phase 2+)
    SELECT EXISTS(
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = schema_name_param
    ) INTO schema_exists;
    
    IF NOT schema_exists THEN
        RAISE NOTICE 'Schema % does not exist yet (Phase 1 - using public schema)', schema_name_param;
        -- Don't fail - Phase 1 doesn't have tenant schemas yet
        -- Queries will fall back to public schema
    ELSE
        -- Phase 2: Set search_path to tenant schema
        EXECUTE format('SET search_path TO %I, public', schema_name_param);
        RAISE NOTICE 'Set search_path to schema: %', schema_name_param;
    END IF;
    
    -- Set session tracking variables (works in both Phase 1 and 2)
    PERFORM set_config('app.current_tenant_id', tenant_id_param::text, false);
    PERFORM set_config('app.current_schema_name', schema_name_param, false);
    PERFORM set_config('app.current_user_id', COALESCE(user_id_param::text, ''), false);
    PERFORM set_config('app.current_user_role', COALESCE(user_role_param, ''), false);
    PERFORM set_config('app.context_set_at', NOW()::text, false);
    
    -- Audit log
    INSERT INTO public.tenant_context_audit (
        tenant_id,
        schema_name,
        user_id,
        user_role,
        action,
        session_id
    ) VALUES (
        tenant_id_param,
        schema_name_param,
        user_id_param,
        user_role_param,
        'set_schema_context',
        current_setting('application_name', true)
    );
    
    RETURN true;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to set tenant context: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION set_tenant_context_schema IS 'Set tenant context with schema-based isolation (Phase 2 compatible)';

-- =====================================================
-- GETTER FUNCTIONS FOR CONTEXT
-- =====================================================

-- Get current tenant ID from session
CREATE OR REPLACE FUNCTION get_current_tenant_id() RETURNS UUID AS $$
DECLARE
    tenant_id_text TEXT;
BEGIN
    tenant_id_text := current_setting('app.current_tenant_id', true);
    
    IF tenant_id_text IS NULL OR tenant_id_text = '' THEN
        RETURN NULL;
    END IF;
    
    RETURN tenant_id_text::UUID;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_current_tenant_id IS 'Get current tenant ID from session context';

-- Get current schema name from session
CREATE OR REPLACE FUNCTION get_current_tenant_schema() RETURNS TEXT AS $$
BEGIN
    RETURN current_setting('app.current_schema_name', true);
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_current_tenant_schema IS 'Get current tenant schema name from session';

-- Get current user ID from session
CREATE OR REPLACE FUNCTION get_current_user_id() RETURNS UUID AS $$
DECLARE
    user_id_text TEXT;
BEGIN
    user_id_text := current_setting('app.current_user_id', true);
    
    IF user_id_text IS NULL OR user_id_text = '' THEN
        RETURN NULL;
    END IF;
    
    RETURN user_id_text::UUID;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_current_user_id IS 'Get current user ID from session context';

-- Get current user role from session
CREATE OR REPLACE FUNCTION get_current_user_role() RETURNS TEXT AS $$
BEGIN
    RETURN current_setting('app.current_user_role', true);
EXCEPTION
    WHEN OTHERS THEN
        RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_current_user_role IS 'Get current user role from session context';

-- =====================================================
-- VALIDATION AND UTILITY FUNCTIONS
-- =====================================================

-- Check if context is set
CREATE OR REPLACE FUNCTION is_tenant_context_set() RETURNS BOOLEAN AS $$
DECLARE
    tenant_id_val TEXT;
    schema_name_val TEXT;
BEGIN
    tenant_id_val := current_setting('app.current_tenant_id', true);
    schema_name_val := current_setting('app.current_schema_name', true);
    
    RETURN tenant_id_val IS NOT NULL 
       AND tenant_id_val != '' 
       AND schema_name_val IS NOT NULL 
       AND schema_name_val != '';
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION is_tenant_context_set IS 'Check if tenant context is currently set';

-- Validate schema context (comprehensive check)
CREATE OR REPLACE FUNCTION validate_tenant_context() RETURNS BOOLEAN AS $$
DECLARE
    tenant_id_val TEXT;
    schema_name_val TEXT;
    tenant_exists BOOLEAN;
BEGIN
    -- Check if context variables are set
    tenant_id_val := current_setting('app.current_tenant_id', true);
    schema_name_val := current_setting('app.current_schema_name', true);
    
    IF tenant_id_val IS NULL OR tenant_id_val = '' THEN
        RAISE EXCEPTION 'Tenant context not set - tenant_id is missing';
    END IF;
    
    IF schema_name_val IS NULL OR schema_name_val = '' THEN
        RAISE EXCEPTION 'Tenant context not set - schema_name is missing';
    END IF;
    
    -- Verify tenant exists and is active
    SELECT EXISTS(
        SELECT 1 FROM public.tenants 
        WHERE id = tenant_id_val::UUID 
        AND is_active = true
    ) INTO tenant_exists;
    
    IF NOT tenant_exists THEN
        RAISE EXCEPTION 'Tenant % is invalid or inactive', tenant_id_val;
    END IF;
    
    -- Log validation
    INSERT INTO public.tenant_context_audit (
        tenant_id,
        schema_name,
        action
    ) VALUES (
        tenant_id_val::UUID,
        schema_name_val,
        'validate_context'
    );
    
    RETURN true;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Context validation failed: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION validate_tenant_context IS 'Validate that tenant context is properly set and valid';

-- Clear tenant context
CREATE OR REPLACE FUNCTION clear_tenant_context() RETURNS BOOLEAN AS $$
DECLARE
    tenant_id_val TEXT;
    schema_name_val TEXT;
BEGIN
    -- Get current values for audit
    tenant_id_val := current_setting('app.current_tenant_id', true);
    schema_name_val := current_setting('app.current_schema_name', true);
    
    -- Log clearing
    IF tenant_id_val IS NOT NULL AND tenant_id_val != '' THEN
        INSERT INTO public.tenant_context_audit (
            tenant_id,
            schema_name,
            action
        ) VALUES (
            tenant_id_val::UUID,
            schema_name_val,
            'clear_context'
        );
    END IF;
    
    -- Clear session variables
    PERFORM set_config('app.current_tenant_id', '', false);
    PERFORM set_config('app.current_schema_name', '', false);
    PERFORM set_config('app.current_user_id', '', false);
    PERFORM set_config('app.current_user_role', '', false);
    PERFORM set_config('app.context_set_at', '', false);
    
    -- Reset search_path to default
    SET search_path TO public;
    
    RETURN true;
    
EXCEPTION
    WHEN OTHERS THEN
        -- Still try to reset search_path
        SET search_path TO public;
        RETURN false;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION clear_tenant_context IS 'Clear tenant context and reset search_path';

-- Ensure context for user (auto-set based on user's tenant)
CREATE OR REPLACE FUNCTION ensure_tenant_context(
    user_id_param UUID
) RETURNS BOOLEAN AS $$
DECLARE
    tenant_rec RECORD;
BEGIN
    -- Check if context already set
    IF is_tenant_context_set() THEN
        RETURN true;
    END IF;
    
    -- Look up user's primary tenant
    SELECT 
        t.id as tenant_id,
        t.schema_name,
        utm.role as user_role
    INTO tenant_rec
    FROM public.user_tenant_mapping utm
    JOIN public.tenants t ON t.id = utm.tenant_id
    WHERE utm.user_id = user_id_param
    AND utm.is_active = true
    AND t.is_active = true
    ORDER BY utm.created_at ASC
    LIMIT 1;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No active tenant found for user %', user_id_param;
    END IF;
    
    -- Set context
    RETURN set_tenant_context_schema(
        tenant_rec.tenant_id,
        tenant_rec.schema_name,
        user_id_param,
        tenant_rec.user_role
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to ensure context for user %: %', user_id_param, SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION ensure_tenant_context IS 'Automatically set tenant context based on user ID';

-- =====================================================
-- BACKWARD COMPATIBILITY
-- =====================================================

-- Keep old function signature for backward compatibility
-- This ensures existing middleware continues to work
CREATE OR REPLACE FUNCTION set_tenant_context(
    tenant_schema_name TEXT
) RETURNS VOID AS $$
DECLARE
    tenant_rec RECORD;
BEGIN
    -- Look up tenant by schema name
    SELECT id, schema_name
    INTO tenant_rec
    FROM public.tenants
    WHERE schema_name = tenant_schema_name
    AND is_active = true;
    
    IF NOT FOUND THEN
        RAISE NOTICE 'Tenant with schema % not found, setting search_path anyway', tenant_schema_name;
        -- Still set the search_path for Phase 1 compatibility
        EXECUTE format('SET search_path TO %I, public', tenant_schema_name);
        RETURN;
    END IF;
    
    -- Call enhanced function
    PERFORM set_tenant_context_schema(
        tenant_rec.id,
        tenant_rec.schema_name,
        NULL,
        NULL
    );
    
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION set_tenant_context IS 'Backward compatible - calls enhanced set_tenant_context_schema';

-- =====================================================
-- GRANTS
-- =====================================================

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION set_tenant_context_schema TO authenticated;
GRANT EXECUTE ON FUNCTION get_current_tenant_id TO authenticated;
GRANT EXECUTE ON FUNCTION get_current_tenant_schema TO authenticated;
GRANT EXECUTE ON FUNCTION get_current_user_id TO authenticated;
GRANT EXECUTE ON FUNCTION get_current_user_role TO authenticated;
GRANT EXECUTE ON FUNCTION is_tenant_context_set TO authenticated;
GRANT EXECUTE ON FUNCTION validate_tenant_context TO authenticated;
GRANT EXECUTE ON FUNCTION clear_tenant_context TO authenticated;
GRANT EXECUTE ON FUNCTION ensure_tenant_context TO authenticated;
GRANT EXECUTE ON FUNCTION set_tenant_context TO authenticated;

-- =====================================================
-- COMPLETION
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '✅ Schema-based Context Management migration complete';
    RAISE NOTICE '   - Enhanced set_tenant_context_schema() function';
    RAISE NOTICE '   - Session tracking variables';
    RAISE NOTICE '   - Audit logging table';
    RAISE NOTICE '   - Backward compatible with Phase 1';
    RAISE NOTICE '   - Ready for Phase 2 schema isolation';
END $$;
