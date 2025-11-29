-- =====================================================
-- FIX TENANT ACTIVE CHECK
-- =====================================================
-- The set_tenant_context_schema() function checks for
-- is_active column, but tenants table uses status column.
-- This migration fixes the function to use status = 'active'.
-- =====================================================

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
    -- Validate tenant exists and is active (using status column, not is_active)
    SELECT EXISTS(
        SELECT 1 FROM public.tenants 
        WHERE id = tenant_id_param 
        AND status = 'active'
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

COMMENT ON FUNCTION set_tenant_context_schema IS 'Set tenant context with schema-based isolation (uses status column)';

-- Grant permissions
GRANT EXECUTE ON FUNCTION set_tenant_context_schema TO authenticated;
GRANT EXECUTE ON FUNCTION set_tenant_context_schema TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '✓ set_tenant_context_schema function updated to use status column';
    RAISE NOTICE '=== Tenant Active Check Fix Complete ===';
END $$;
