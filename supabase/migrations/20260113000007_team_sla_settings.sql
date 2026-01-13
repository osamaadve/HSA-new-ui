-- ============================================================
-- Migration: 20260113000007_team_sla_settings.sql
-- Purpose: Enable team-level SLA overrides with working hours and holidays
-- ============================================================
-- This migration:
-- 1. Ensures teams have holidays array in settings
-- 2. Adds use_team_sla_settings flag
-- 3. Modifies calculate_business_hours_deadline to support team overrides
-- 4. Uses MERGE approach: team holidays + tenant holidays combined
-- ============================================================

-- ============================================================
-- PART 1: Create helper function to get combined business settings
-- ============================================================

CREATE OR REPLACE FUNCTION get_effective_business_settings(
    p_schema_name TEXT,
    p_team_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_settings JSONB;
    v_team_settings JSONB;
    v_use_team_settings BOOLEAN := false;
    v_team_working_hours JSONB;
    v_team_holidays JSONB;
    v_tenant_holidays JSONB;
    v_merged_holidays JSONB;
    v_result JSONB;
BEGIN
    -- 1. Always get tenant settings as base
    BEGIN
        EXECUTE format('
            SELECT jsonb_build_object(
                ''working_hours'', COALESCE(working_hours, ''{}''::jsonb),
                ''holidays'', COALESCE(holidays, ''[]''::jsonb),
                ''timezone'', COALESCE(timezone, ''UTC'')
            )
            FROM %I.business_settings
            LIMIT 1
        ', p_schema_name)
        INTO v_tenant_settings;
    EXCEPTION WHEN OTHERS THEN
        v_tenant_settings := '{"working_hours": {}, "holidays": [], "timezone": "UTC"}'::jsonb;
    END;

    -- 2. If no team_id, return tenant settings
    IF p_team_id IS NULL THEN
        RETURN v_tenant_settings;
    END IF;

    -- 3. Check if team has custom SLA settings enabled
    BEGIN
        EXECUTE format('
            SELECT 
                COALESCE((settings->>''use_team_sla_settings'')::boolean, false),
                settings->''working_hours'',
                COALESCE(settings->''holidays'', ''[]''::jsonb)
            FROM %I.teams
            WHERE id = $1
        ', p_schema_name)
        INTO v_use_team_settings, v_team_working_hours, v_team_holidays
        USING p_team_id;
    EXCEPTION WHEN OTHERS THEN
        -- Team not found or error, use tenant settings
        RETURN v_tenant_settings;
    END;

    -- 4. If team override not enabled, return tenant settings
    IF NOT v_use_team_settings OR v_team_working_hours IS NULL THEN
        RETURN v_tenant_settings;
    END IF;

    -- 5. MERGE holidays: combine team holidays with tenant holidays
    v_tenant_holidays := COALESCE(v_tenant_settings->'holidays', '[]'::jsonb);
    
    -- Use subquery to merge and deduplicate by date
    SELECT jsonb_agg(DISTINCT h)
    INTO v_merged_holidays
    FROM (
        SELECT jsonb_array_elements(v_tenant_holidays) AS h
        UNION
        SELECT jsonb_array_elements(v_team_holidays) AS h
    ) combined;
    
    v_merged_holidays := COALESCE(v_merged_holidays, '[]'::jsonb);

    -- 6. Build result with team working_hours but merged holidays
    v_result := jsonb_build_object(
        'working_hours', v_team_working_hours,
        'holidays', v_merged_holidays,
        'timezone', COALESCE(v_tenant_settings->>'timezone', 'UTC'),
        'source', 'team'  -- Indicates team settings are being used
    );

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION get_effective_business_settings(TEXT, UUID) IS
'Returns effective business settings for SLA calculation.
If team_id provided and team has use_team_sla_settings=true, uses team working_hours
with MERGED holidays (team + tenant combined). Otherwise falls back to tenant settings.';

GRANT EXECUTE ON FUNCTION get_effective_business_settings(TEXT, UUID) TO authenticated;

-- ============================================================
-- PART 2: Update calculate_business_hours_deadline to use team settings
-- ============================================================

-- Drop and recreate with new signature
DROP FUNCTION IF EXISTS calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION calculate_business_hours_deadline(
    p_start_time TIMESTAMPTZ,
    p_hours_to_add INTEGER,
    p_schema_name TEXT,
    p_team_id UUID DEFAULT NULL
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_settings JSONB;
    v_working_hours JSONB;
    v_holidays JSONB;
    v_timezone TEXT;
    v_current_time TIMESTAMPTZ;
    v_local_time TIMESTAMP;
    v_remaining_minutes INTEGER;
    v_current_day INTEGER;
    v_day_name TEXT;
    v_day_config JSONB;
    v_day_enabled BOOLEAN;
    v_start_time TIME;
    v_end_time TIME;
    v_current_time_of_day TIME;
    v_current_date DATE;
    v_is_holiday BOOLEAN;
    v_minutes_available_today INTEGER;
    v_iteration_count INTEGER := 0;
    v_max_iterations INTEGER := 365;
BEGIN
    -- Default to simple calculation if no schema provided
    IF p_schema_name IS NULL OR p_schema_name = '' THEN
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END IF;

    -- Get effective settings (team or tenant)
    v_settings := get_effective_business_settings(p_schema_name, p_team_id);
    
    v_working_hours := v_settings->'working_hours';
    v_holidays := v_settings->'holidays';
    v_timezone := COALESCE(v_settings->>'timezone', 'UTC');

    -- If no working hours configured, use simple calculation
    IF v_working_hours IS NULL OR v_working_hours = '{}'::jsonb THEN
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END IF;

    -- Initialize
    v_current_time := p_start_time;
    v_remaining_minutes := p_hours_to_add * 60;

    -- Main loop: count business minutes
    WHILE v_remaining_minutes > 0 AND v_iteration_count < v_max_iterations LOOP
        v_iteration_count := v_iteration_count + 1;
        
        -- Convert to local timezone
        v_local_time := (v_current_time AT TIME ZONE v_timezone)::TIMESTAMP;
        v_current_date := v_local_time::DATE;
        v_current_time_of_day := v_local_time::TIME;
        v_current_day := EXTRACT(DOW FROM v_local_time)::INTEGER;
        v_day_name := get_day_name(v_current_day);
        
        -- Get day configuration from working_hours JSONB
        v_day_config := v_working_hours -> v_day_name;
        
        IF v_day_config IS NULL THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        v_day_enabled := COALESCE((v_day_config ->> 'enabled')::BOOLEAN, false);
        
        IF NOT v_day_enabled THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Check if current date is a holiday
        v_is_holiday := EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_holidays) AS h
            WHERE h ->> 'date' = v_current_date::TEXT
        );
        
        IF v_is_holiday THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Parse working hours for this day
        v_start_time := (v_day_config ->> 'start')::TIME;
        v_end_time := (v_day_config ->> 'end')::TIME;
        
        IF v_start_time IS NULL OR v_end_time IS NULL THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Check if we're before business hours
        IF v_current_time_of_day < v_start_time THEN
            v_current_time := (v_current_date + v_start_time)::TIMESTAMP AT TIME ZONE v_timezone;
            v_current_time_of_day := v_start_time;
        END IF;

        -- Check if we're after business hours
        IF v_current_time_of_day >= v_end_time THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Calculate minutes available for the rest of today
        v_minutes_available_today := EXTRACT(EPOCH FROM (v_end_time - v_current_time_of_day)) / 60;
        
        IF v_minutes_available_today <= 0 THEN
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        IF v_remaining_minutes <= v_minutes_available_today THEN
            v_current_time := v_current_time + (v_remaining_minutes || ' minutes')::INTERVAL;
            v_remaining_minutes := 0;
        ELSE
            v_remaining_minutes := v_remaining_minutes - v_minutes_available_today;
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
        END IF;
    END LOOP;

    IF v_iteration_count >= v_max_iterations THEN
        RAISE WARNING 'calculate_business_hours_deadline: Max iterations reached.';
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END IF;

    RETURN v_current_time;
END;
$$;

COMMENT ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT, UUID) IS 
'Calculates SLA deadline by counting only business hours.
Supports team-level overrides: if p_team_id provided and team has use_team_sla_settings=true,
uses team working_hours with MERGED holidays (team + tenant). Otherwise uses tenant settings.';

GRANT EXECUTE ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT, UUID) TO authenticated;

-- ============================================================
-- PART 3: Create backward-compatible overload
-- ============================================================

CREATE OR REPLACE FUNCTION calculate_business_hours_deadline(
    p_start_time TIMESTAMPTZ,
    p_hours_to_add INTEGER,
    p_schema_name TEXT
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Call the full version with NULL team_id for backward compatibility
    RETURN calculate_business_hours_deadline(p_start_time, p_hours_to_add, p_schema_name, NULL);
END;
$$;

COMMENT ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT) IS 
'Backward-compatible overload. Calls full version with team_id = NULL.';

GRANT EXECUTE ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT) TO authenticated;

-- ============================================================
-- PART 4: RPC functions for team SLA settings management
-- ============================================================

-- Get team SLA settings
CREATE OR REPLACE FUNCTION get_team_sla_settings(
    p_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_team_settings JSONB;
    v_tenant_id UUID;
BEGIN
    -- Get tenant_id from team
    SELECT tenant_id INTO v_tenant_id
    FROM public.teams
    WHERE id = p_team_id;
    
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team not found');
    END IF;
    
    -- Get schema name
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = v_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get team settings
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

GRANT EXECUTE ON FUNCTION get_team_sla_settings(UUID) TO authenticated;

-- Update team SLA settings
CREATE OR REPLACE FUNCTION update_team_sla_settings(
    p_team_id UUID,
    p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_tenant_id UUID;
    v_current_settings JSONB;
BEGIN
    -- Get tenant_id from team
    SELECT tenant_id INTO v_tenant_id
    FROM public.teams
    WHERE id = p_team_id;
    
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team not found');
    END IF;
    
    -- Get schema name
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = v_tenant_id;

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

GRANT EXECUTE ON FUNCTION update_team_sla_settings(UUID, JSONB) TO authenticated;

-- Get tenant business settings (for "Copy from tenant" feature)
CREATE OR REPLACE FUNCTION get_tenant_business_settings_for_team(
    p_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_tenant_id UUID;
    v_settings JSONB;
BEGIN
    -- Get tenant_id from team
    SELECT tenant_id INTO v_tenant_id
    FROM public.teams
    WHERE id = p_team_id;
    
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Team not found');
    END IF;
    
    -- Get schema name
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = v_tenant_id;
    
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
    RAISE NOTICE 'TEAM-LEVEL SLA SETTINGS MIGRATION COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Created:';
    RAISE NOTICE '  - get_effective_business_settings(TEXT, UUID)';
    RAISE NOTICE '  - calculate_business_hours_deadline with team_id support';
    RAISE NOTICE '  - get_team_sla_settings(UUID)';
    RAISE NOTICE '  - update_team_sla_settings(UUID, JSONB)';
    RAISE NOTICE '  - get_tenant_business_settings_for_team(UUID)';
    RAISE NOTICE '';
    RAISE NOTICE 'Teams can now have custom SLA settings by setting:';
    RAISE NOTICE '  settings.use_team_sla_settings = true';
    RAISE NOTICE '  settings.working_hours = {...}';
    RAISE NOTICE '  settings.holidays = [...]';
    RAISE NOTICE '';
    RAISE NOTICE 'Holidays are MERGED: team holidays + tenant holidays';
    RAISE NOTICE '=====================================================';
END $$;
