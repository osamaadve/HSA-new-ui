-- ============================================================
-- Migration: 20260113000010_fix_team_sla_rpc_functions.sql
-- Purpose: Fix team SLA RPC functions to work without public.teams
-- ============================================================
-- The previous functions assumed public.teams exists, but teams
-- are only in tenant schemas. We need to pass tenant_id directly.
-- ============================================================

-- Drop old functions
DROP FUNCTION IF EXISTS get_team_sla_settings(UUID);
DROP FUNCTION IF EXISTS update_team_sla_settings(UUID, JSONB);
DROP FUNCTION IF EXISTS get_tenant_business_settings_for_team(UUID);

-- ============================================================
-- PART 1: Get team SLA settings (requires tenant_id)
-- ============================================================

CREATE OR REPLACE FUNCTION get_team_sla_settings(
    p_team_id UUID,
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_team_settings JSONB;
BEGIN
    -- Get schema name from tenant_id
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get team settings from tenant schema
    EXECUTE format('
        SELECT jsonb_build_object(
            ''use_team_sla_settings'', COALESCE((settings->>''use_team_sla_settings'')::boolean, false),
            ''working_hours'', settings->''working_hours'',
            ''holidays'', COALESCE(settings->''holidays'', ''[]''::jsonb),
            ''timezone'', COALESCE(settings->>''timezone'', ''Asia/Riyadh'')
        )
        FROM %I.teams
        WHERE id = $1
    ', v_schema_name)
    INTO v_team_settings
    USING p_team_id;
    
    RETURN jsonb_build_object('success', true, 'data', v_team_settings);
END;
$$;

GRANT EXECUTE ON FUNCTION get_team_sla_settings(UUID, UUID) TO authenticated;

-- ============================================================
-- PART 2: Update team SLA settings (requires tenant_id)
-- ============================================================

CREATE OR REPLACE FUNCTION update_team_sla_settings(
    p_team_id UUID,
    p_tenant_id UUID,
    p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_current_settings JSONB;
BEGIN
    -- Get schema name from tenant_id
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get current settings and merge
    EXECUTE format('
        SELECT COALESCE(settings, ''{}''::jsonb)
        FROM %I.teams
        WHERE id = $1
    ', v_schema_name)
    INTO v_current_settings
    USING p_team_id;
    
    -- Merge new settings
    v_current_settings := v_current_settings || p_settings;
    
    -- Update team settings
    EXECUTE format('
        UPDATE %I.teams
        SET settings = $1, updated_at = NOW()
        WHERE id = $2
    ', v_schema_name)
    USING v_current_settings, p_team_id;
    
    RETURN jsonb_build_object('success', true, 'settings', v_current_settings);
END;
$$;

GRANT EXECUTE ON FUNCTION update_team_sla_settings(UUID, UUID, JSONB) TO authenticated;

-- ============================================================
-- PART 3: Get tenant business settings (requires tenant_id)
-- ============================================================

CREATE OR REPLACE FUNCTION get_tenant_business_settings_for_team(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_settings JSONB;
BEGIN
    -- Get schema name from tenant_id
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get tenant business settings
    EXECUTE format('
        SELECT jsonb_build_object(
            ''working_hours'', COALESCE(working_hours, ''{}''::jsonb),
            ''holidays'', COALESCE(holidays, ''[]''::jsonb),
            ''timezone'', COALESCE(timezone, ''Asia/Riyadh'')
        )
        FROM %I.business_settings
        LIMIT 1
    ', v_schema_name)
    INTO v_settings;
    
    RETURN jsonb_build_object('success', true, 'data', v_settings);
END;
$$;

GRANT EXECUTE ON FUNCTION get_tenant_business_settings_for_team(UUID) TO authenticated;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TEAM SLA RPC FUNCTIONS FIXED';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated functions to require tenant_id parameter:';
    RAISE NOTICE '  - get_team_sla_settings(team_id, tenant_id)';
    RAISE NOTICE '  - update_team_sla_settings(team_id, tenant_id, settings)';
    RAISE NOTICE '  - get_tenant_business_settings_for_team(tenant_id)';
    RAISE NOTICE '=====================================================';
END $$;

