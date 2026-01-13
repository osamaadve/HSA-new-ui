-- ============================================================
-- Migration: 20260113000006_enhance_business_settings_schema.sql
-- Purpose: Add enhanced working_hours and holidays JSONB columns
-- ============================================================
-- This migration:
-- 1. Adds working_hours JSONB column for per-day configuration
-- 2. Adds holidays JSONB column for named holidays
-- 3. Migrates existing legacy data to enhanced format
-- ============================================================

-- ============================================================
-- PART 1: Add working_hours JSONB column to template schemas
-- ============================================================

-- Add to template schemas
DO $$
DECLARE
    v_schema_name TEXT;
    template_schemas TEXT[] := ARRAY[
        'template_hotel', 'template_hospital', 'template_software',
        'template_education', 'template_retail', 'template_realestate',
        'template_manufacturing', 'template_finance'
    ];
BEGIN
    FOREACH v_schema_name IN ARRAY template_schemas
    LOOP
        -- Check if schema exists
        IF EXISTS (SELECT 1 FROM information_schema.schemata s WHERE s.schema_name = v_schema_name) THEN
            -- Add working_hours JSONB column if not exists
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = v_schema_name 
                AND table_name = 'business_settings' 
                AND column_name = 'working_hours'
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.business_settings 
                    ADD COLUMN working_hours JSONB DEFAULT NULL
                ', v_schema_name);
                RAISE NOTICE 'Added working_hours JSONB to %.business_settings', v_schema_name;
            END IF;

            -- Add holidays JSONB column if not exists
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = v_schema_name 
                AND table_name = 'business_settings' 
                AND column_name = 'holidays'
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.business_settings 
                    ADD COLUMN holidays JSONB DEFAULT ''[]''::jsonb
                ', v_schema_name);
                RAISE NOTICE 'Added holidays JSONB to %.business_settings', v_schema_name;
            END IF;
        END IF;
    END LOOP;
END $$;

-- ============================================================
-- PART 2: Add columns to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
    success_count INTEGER := 0;
    error_count INTEGER := 0;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        BEGIN
            -- Add working_hours JSONB column if not exists
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = tenant_record.schema_name 
                AND table_name = 'business_settings' 
                AND column_name = 'working_hours'
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.business_settings 
                    ADD COLUMN working_hours JSONB DEFAULT NULL
                ', tenant_record.schema_name);
            END IF;

            -- Add holidays JSONB column if not exists
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = tenant_record.schema_name 
                AND table_name = 'business_settings' 
                AND column_name = 'holidays'
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.business_settings 
                    ADD COLUMN holidays JSONB DEFAULT ''[]''::jsonb
                ', tenant_record.schema_name);
            END IF;

            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed to add columns to schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Added enhanced columns. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- PART 3: Migrate existing legacy data to enhanced format
-- ============================================================

-- Helper function to convert legacy format to enhanced
CREATE OR REPLACE FUNCTION convert_legacy_to_enhanced_working_hours(
    p_working_days INTEGER[],
    p_start_time TIME,
    p_end_time TIME
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_result JSONB := '{}'::jsonb;
    DAY_NAMES TEXT[] := ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    i INTEGER;
BEGIN
    -- Default times if not provided
    p_start_time := COALESCE(p_start_time, '08:00'::TIME);
    p_end_time := COALESCE(p_end_time, '17:00'::TIME);
    
    -- Build per-day configuration
    FOR i IN 0..6 LOOP
        v_result := v_result || jsonb_build_object(
            DAY_NAMES[i + 1],
            jsonb_build_object(
                'enabled', COALESCE(i = ANY(p_working_days), false),
                'start', to_char(p_start_time, 'HH24:MI'),
                'end', to_char(p_end_time, 'HH24:MI')
            )
        );
    END LOOP;
    
    RETURN v_result;
END;
$$;

-- Helper function to convert legacy holidays to enhanced format
CREATE OR REPLACE FUNCTION convert_legacy_to_enhanced_holidays(
    p_holiday_dates DATE[]
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_result JSONB := '[]'::jsonb;
    v_date DATE;
BEGIN
    IF p_holiday_dates IS NULL THEN
        RETURN v_result;
    END IF;
    
    FOREACH v_date IN ARRAY p_holiday_dates
    LOOP
        v_result := v_result || jsonb_build_object(
            'date', to_char(v_date, 'YYYY-MM-DD'),
            'name', 'Holiday'  -- Generic name for migrated holidays
        );
    END LOOP;
    
    RETURN v_result;
END;
$$;

-- ============================================================
-- PART 4: Migrate data in all tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
    settings_record RECORD;
    v_enhanced_hours JSONB;
    v_enhanced_holidays JSONB;
    migrated_count INTEGER := 0;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        BEGIN
            -- Get current settings
            EXECUTE format('
                SELECT 
                    id,
                    working_days,
                    working_hours_start,
                    working_hours_end,
                    holiday_dates,
                    working_hours,
                    holidays
                FROM %I.business_settings 
                LIMIT 1
            ', tenant_record.schema_name)
            INTO settings_record;
            
            -- Only migrate if working_hours is NULL (not yet migrated)
            IF settings_record.id IS NOT NULL AND settings_record.working_hours IS NULL THEN
                -- Convert legacy to enhanced
                v_enhanced_hours := convert_legacy_to_enhanced_working_hours(
                    settings_record.working_days,
                    settings_record.working_hours_start,
                    settings_record.working_hours_end
                );
                
                v_enhanced_holidays := convert_legacy_to_enhanced_holidays(
                    settings_record.holiday_dates
                );
                
                -- Update with enhanced format
                EXECUTE format('
                    UPDATE %I.business_settings
                    SET 
                        working_hours = $1,
                        holidays = COALESCE($2, ''[]''::jsonb)
                    WHERE id = $3
                ', tenant_record.schema_name)
                USING v_enhanced_hours, v_enhanced_holidays, settings_record.id;
                
                migrated_count := migrated_count + 1;
                RAISE NOTICE 'Migrated business_settings for schema: %', tenant_record.schema_name;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Failed to migrate schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Migration complete. Migrated % tenant(s).', migrated_count;
END $$;

-- ============================================================
-- PART 5: Update create_template_schema to include new columns
-- ============================================================

-- This ensures new tenants get the enhanced columns
-- (The function already creates business_settings, we just need to ensure
-- the columns are there in template schemas which we did in PART 1)

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'ENHANCED BUSINESS SETTINGS SCHEMA MIGRATION COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Added columns:';
    RAISE NOTICE '  - working_hours JSONB (per-day configuration)';
    RAISE NOTICE '  - holidays JSONB (array with date and name)';
    RAISE NOTICE '';
    RAISE NOTICE 'Migrated existing data from:';
    RAISE NOTICE '  - working_days INTEGER[] + working_hours_start/end TIME';
    RAISE NOTICE '  → working_hours JSONB';
    RAISE NOTICE '  - holiday_dates DATE[]';
    RAISE NOTICE '  → holidays JSONB';
    RAISE NOTICE '=====================================================';
END $$;
