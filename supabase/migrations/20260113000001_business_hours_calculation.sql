-- =====================================================
-- Migration: 20260113000001_business_hours_calculation.sql
-- Purpose: Create reusable function for calculating SLA deadlines
--          that respect business hours, holidays, and timezone
-- =====================================================

-- =====================================================
-- HELPER FUNCTION: Get day name from day number (0=Sunday)
-- =====================================================
CREATE OR REPLACE FUNCTION get_day_name(day_num INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    RETURN CASE day_num
        WHEN 0 THEN 'sunday'
        WHEN 1 THEN 'monday'
        WHEN 2 THEN 'tuesday'
        WHEN 3 THEN 'wednesday'
        WHEN 4 THEN 'thursday'
        WHEN 5 THEN 'friday'
        WHEN 6 THEN 'saturday'
    END;
END;
$$;

-- =====================================================
-- MAIN FUNCTION: Calculate deadline with business hours
-- =====================================================
-- This function calculates SLA deadlines by counting only business hours,
-- skipping holidays and disabled days, respecting tenant timezone.
--
-- Parameters:
--   p_start_time: The starting timestamp (usually NOW())
--   p_hours_to_add: Number of business hours for the SLA
--   p_schema_name: Tenant schema to fetch business_settings from
--
-- Returns: TIMESTAMPTZ - The calculated deadline in UTC
-- =====================================================
CREATE OR REPLACE FUNCTION calculate_business_hours_deadline(
    p_start_time TIMESTAMPTZ,
    p_hours_to_add INTEGER,
    p_schema_name TEXT
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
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
    v_max_iterations INTEGER := 365; -- Prevent infinite loops
BEGIN
    -- Default to simple calculation if no schema provided
    IF p_schema_name IS NULL OR p_schema_name = '' THEN
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END IF;

    -- Fetch business settings from tenant schema
    BEGIN
        EXECUTE format('
            SELECT 
                COALESCE(working_hours, ''{}''::jsonb),
                COALESCE(holidays, ''[]''::jsonb),
                COALESCE(timezone, ''UTC'')
            FROM %I.business_settings
            LIMIT 1
        ', p_schema_name)
        INTO v_working_hours, v_holidays, v_timezone;
    EXCEPTION WHEN OTHERS THEN
        -- If table doesn't exist or error, use simple calculation
        RAISE NOTICE 'Could not fetch business_settings: %. Using simple calculation.', SQLERRM;
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END;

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
            -- Day not configured, skip to next day at midnight
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        v_day_enabled := COALESCE((v_day_config ->> 'enabled')::BOOLEAN, false);
        
        IF NOT v_day_enabled THEN
            -- Day is disabled, skip to next day at midnight
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Check if current date is a holiday
        v_is_holiday := EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_holidays) AS h
            WHERE h ->> 'date' = v_current_date::TEXT
        );
        
        IF v_is_holiday THEN
            -- Holiday, skip to next day at midnight
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Parse working hours for this day
        v_start_time := (v_day_config ->> 'start')::TIME;
        v_end_time := (v_day_config ->> 'end')::TIME;
        
        IF v_start_time IS NULL OR v_end_time IS NULL THEN
            -- Invalid configuration, skip to next day
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Check if we're before business hours
        IF v_current_time_of_day < v_start_time THEN
            -- Move to start of business hours
            v_current_time := (v_current_date + v_start_time)::TIMESTAMP AT TIME ZONE v_timezone;
            v_current_time_of_day := v_start_time;
        END IF;

        -- Check if we're after business hours
        IF v_current_time_of_day >= v_end_time THEN
            -- Move to next day at midnight
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        -- Calculate minutes available for the rest of today
        v_minutes_available_today := EXTRACT(EPOCH FROM (v_end_time - v_current_time_of_day)) / 60;
        
        IF v_minutes_available_today <= 0 THEN
            -- No time left today, move to next day
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
            CONTINUE;
        END IF;

        IF v_remaining_minutes <= v_minutes_available_today THEN
            -- Deadline is within today's business hours
            v_current_time := v_current_time + (v_remaining_minutes || ' minutes')::INTERVAL;
            v_remaining_minutes := 0;
        ELSE
            -- Use up today's remaining time and continue to next day
            v_remaining_minutes := v_remaining_minutes - v_minutes_available_today;
            v_current_time := (v_current_date + INTERVAL '1 day')::TIMESTAMP AT TIME ZONE v_timezone;
        END IF;
    END LOOP;

    IF v_iteration_count >= v_max_iterations THEN
        RAISE WARNING 'calculate_business_hours_deadline: Max iterations reached. Returning simple calculation.';
        RETURN p_start_time + (p_hours_to_add || ' hours')::INTERVAL;
    END IF;

    RETURN v_current_time;
END;
$$;

COMMENT ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT) IS 
'Calculates SLA deadline by counting only business hours.
Respects working_hours JSONB config, holidays, and tenant timezone.
Falls back to simple calculation if business_settings not available.';

GRANT EXECUTE ON FUNCTION calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION get_day_name(INTEGER) TO authenticated;

-- =====================================================
-- Create schema-specific wrapper for tenant RPC calls
-- =====================================================
-- This allows calling from within tenant schemas like:
-- SELECT tenant_xxx.calculate_sla_deadline(NOW(), 4);
-- =====================================================
CREATE OR REPLACE FUNCTION create_tenant_sla_calculator(target_schema TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = target_schema
    ) THEN
        RAISE NOTICE 'Schema % does not exist, skipping', target_schema;
        RETURN;
    END IF;

    -- Create the tenant-specific function
    EXECUTE format('
        CREATE OR REPLACE FUNCTION %I.calculate_sla_deadline(
            p_start_time TIMESTAMPTZ,
            p_hours INTEGER
        )
        RETURNS TIMESTAMPTZ
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        BEGIN
            RETURN public.calculate_business_hours_deadline(p_start_time, p_hours, %L);
        END;
        $func$;
        
        COMMENT ON FUNCTION %I.calculate_sla_deadline(TIMESTAMPTZ, INTEGER) IS 
        ''Calculates SLA deadline using tenant business settings'';
        
        GRANT EXECUTE ON FUNCTION %I.calculate_sla_deadline(TIMESTAMPTZ, INTEGER) TO authenticated;
    ', target_schema, target_schema, target_schema, target_schema);

    RAISE NOTICE 'Created calculate_sla_deadline function in schema: %', target_schema;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Apply to all industry templates
-- =====================================================
SELECT create_tenant_sla_calculator('template_hotel');
SELECT create_tenant_sla_calculator('template_hospital');
SELECT create_tenant_sla_calculator('template_software');
SELECT create_tenant_sla_calculator('template_education');
SELECT create_tenant_sla_calculator('template_retail');
SELECT create_tenant_sla_calculator('template_realestate');
SELECT create_tenant_sla_calculator('template_manufacturing');
SELECT create_tenant_sla_calculator('template_finance');

-- =====================================================
-- Apply to all existing tenant schemas
-- =====================================================
DO $$
DECLARE
    tenant_rec RECORD;
BEGIN
    FOR tenant_rec IN 
        SELECT schema_name FROM public.tenants 
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        PERFORM create_tenant_sla_calculator(tenant_rec.schema_name);
    END LOOP;
END $$;

-- Keep the helper function for future tenant creation
COMMENT ON FUNCTION create_tenant_sla_calculator(TEXT) IS 
'Helper to create tenant-specific SLA deadline calculator. 
Called when creating new tenants.';

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'BUSINESS HOURS CALCULATION FUNCTIONS CREATED';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Created:';
    RAISE NOTICE '  - public.get_day_name(INTEGER) - Helper for day names';
    RAISE NOTICE '  - public.calculate_business_hours_deadline(TIMESTAMPTZ, INTEGER, TEXT)';
    RAISE NOTICE '  - {schema}.calculate_sla_deadline(TIMESTAMPTZ, INTEGER) for each tenant';
    RAISE NOTICE '';
    RAISE NOTICE 'Usage: SELECT {schema}.calculate_sla_deadline(NOW(), 4);';
    RAISE NOTICE '  Returns deadline 4 business hours from now';
    RAISE NOTICE '=====================================================';
END $$;
