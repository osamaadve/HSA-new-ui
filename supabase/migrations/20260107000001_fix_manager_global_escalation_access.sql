-- =====================================================
-- Migration: 20260107000001_fix_manager_global_escalation_access.sql
-- Purpose: Fix manager access to global escalation settings
-- =====================================================
-- This migration:
-- 1. Updates tenant schema get_global_escalation_settings() to return all fields
-- 2. Creates missing public.get_global_escalation_settings(tenant_id) wrapper
-- =====================================================

-- =====================================================
-- PART 1: Create helper function to update tenant schema function
-- =====================================================

CREATE OR REPLACE FUNCTION create_updated_get_global_escalation_settings_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_global_escalation_settings()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_role VARCHAR;
            v_settings RECORD;
        BEGIN
            -- Check user role - allow system_admin and support_manager
            SELECT role INTO v_user_role FROM %I.users WHERE auth_user_id = auth.uid();

            IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
            END IF;

            -- Get settings from singleton table
            SELECT * INTO v_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_settings IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Global escalation settings not configured');
            END IF;

            -- Return ALL fields including auto-escalation settings
            RETURN jsonb_build_object(
                'success', true,
                'settings', jsonb_build_object(
                    'escalation_enabled', v_settings.escalation_enabled,
                    'allowed_escalation_matrix', v_settings.allowed_escalation_matrix,
                    'require_escalation_reason', v_settings.require_escalation_reason,
                    'notify_source_manager_on_escalation', v_settings.notify_source_manager_on_escalation,
                    'max_escalations_per_ticket', v_settings.max_escalations_per_ticket,
                    'escalation_cooldown_hours', v_settings.escalation_cooldown_hours,
                    'auto_escalation_enabled', v_settings.auto_escalation_enabled,
                    'auto_escalation_thresholds', v_settings.auto_escalation_thresholds,
                    'notify_requester_on_escalation', v_settings.notify_requester_on_escalation
                )
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name);
    
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_global_escalation_settings() TO authenticated', schema_name);
    
    RAISE NOTICE 'Updated get_global_escalation_settings for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 2: Apply to all template schemas
-- =====================================================

SELECT create_updated_get_global_escalation_settings_for_schema('template_hotel');
SELECT create_updated_get_global_escalation_settings_for_schema('template_hospital');
SELECT create_updated_get_global_escalation_settings_for_schema('template_software');
SELECT create_updated_get_global_escalation_settings_for_schema('template_education');
SELECT create_updated_get_global_escalation_settings_for_schema('template_retail');
SELECT create_updated_get_global_escalation_settings_for_schema('template_realestate');
SELECT create_updated_get_global_escalation_settings_for_schema('template_manufacturing');
SELECT create_updated_get_global_escalation_settings_for_schema('template_finance');

-- =====================================================
-- PART 3: Apply to all active tenant schemas
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM create_updated_get_global_escalation_settings_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- =====================================================
-- PART 4: Create PUBLIC wrapper function (the missing piece!)
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_global_escalation_settings(tenant_id_param UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get the tenant's schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Call the tenant-specific function
    EXECUTE format('SELECT %I.get_global_escalation_settings()', v_schema_name)
    INTO v_result;
    
    RETURN v_result;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_global_escalation_settings(UUID) TO authenticated;

-- =====================================================
-- PART 5: Add comment for documentation
-- =====================================================

COMMENT ON FUNCTION public.get_global_escalation_settings(UUID) IS
    'Public wrapper that routes to tenant-specific get_global_escalation_settings function. Allows managers to view admin-configured global escalation settings.';

COMMENT ON FUNCTION create_updated_get_global_escalation_settings_for_schema(TEXT) IS
    'Helper function to update get_global_escalation_settings in a schema to include all fields including auto-escalation settings.';

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
DECLARE
    v_wrapper_exists BOOLEAN;
BEGIN
    -- Check if public wrapper was created
    SELECT EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public'
        AND p.proname = 'get_global_escalation_settings'
    ) INTO v_wrapper_exists;

    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MIGRATION COMPLETE: Manager Global Escalation Access';
    RAISE NOTICE '=====================================================';
    
    IF v_wrapper_exists THEN
        RAISE NOTICE '✅ Public wrapper created: public.get_global_escalation_settings(UUID)';
    ELSE
        RAISE NOTICE '❌ ERROR: Public wrapper was NOT created!';
    END IF;
    
    RAISE NOTICE '✅ Tenant schema functions updated with all fields';
    RAISE NOTICE '';
    RAISE NOTICE 'Usage from API:';
    RAISE NOTICE '  supabase.rpc(''get_global_escalation_settings'', { tenant_id_param: tenantId })';
    RAISE NOTICE '=====================================================';
END $$;
