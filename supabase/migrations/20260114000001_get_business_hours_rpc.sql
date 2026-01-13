-- =====================================================
-- Migration: 20260114000001_get_business_hours_rpc.sql
-- Purpose: Add RPC function for customer ticket creation business hours display
-- =====================================================
-- This migration adds a function to:
-- 1. Get tenant business hours settings (working_hours, holidays, timezone)
-- 2. Used by customer ticket creation page for dynamic support availability
-- NOTE: business_settings is in tenant schema, not public schema
-- =====================================================

-- =====================================================
-- FUNCTION: get_tenant_business_hours
-- Returns business hours, holidays, and timezone for a tenant
-- =====================================================
CREATE OR REPLACE FUNCTION get_tenant_business_hours(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'working_hours', '{}'::jsonb,
            'holidays', '[]'::jsonb,
            'timezone', 'Asia/Riyadh'
        );
    END IF;
    
    -- Query business_settings from tenant schema
    EXECUTE format('
        SELECT jsonb_build_object(
            ''working_hours'', COALESCE(bs.working_hours, ''{}''::jsonb),
            ''holidays'', COALESCE(bs.holidays, ''[]''::jsonb),
            ''timezone'', COALESCE(bs.timezone, ''Asia/Riyadh'')
        )
        FROM %I.business_settings bs
        LIMIT 1
    ', v_schema_name)
    INTO v_result;

    -- Return empty defaults if no settings found
    IF v_result IS NULL THEN
        v_result := jsonb_build_object(
            'working_hours', '{}'::jsonb,
            'holidays', '[]'::jsonb,
            'timezone', 'Asia/Riyadh'
        );
    END IF;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_tenant_business_hours(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_tenant_business_hours(UUID) TO service_role;

COMMENT ON FUNCTION get_tenant_business_hours IS 
'Returns business hours, holidays, and timezone for a tenant from tenant schema.
Used by customer ticket creation page for dynamic support availability display.';

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'BUSINESS HOURS RPC FUNCTION CREATED';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New function:';
    RAISE NOTICE '  - get_tenant_business_hours(tenant_id)';
    RAISE NOTICE '=====================================================';
END $$;
