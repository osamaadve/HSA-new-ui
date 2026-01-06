-- =====================================================
-- Cleanup: Remove escalation fields from business_settings
-- =====================================================
-- business_settings should only handle:
--   - Working hours / business days
--   - Timezone
--   - Holidays
-- 
-- global_escalation_settings handles ALL escalation config
-- =====================================================

-- =====================================================
-- 1. Add auto-escalation fields to global_escalation_settings
-- =====================================================
CREATE OR REPLACE FUNCTION add_auto_escalation_to_global_settings(target_schema TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists and has global_escalation_settings table
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema 
        AND table_name = 'global_escalation_settings'
    ) THEN
        RAISE NOTICE 'Schema % does not have global_escalation_settings table, skipping', target_schema;
        RETURN;
    END IF;

    -- Add auto_escalation_enabled
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'global_escalation_settings' 
        AND column_name = 'auto_escalation_enabled'
    ) THEN
        EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_enabled BOOLEAN NOT NULL DEFAULT false', target_schema);
        RAISE NOTICE 'Added auto_escalation_enabled to %.global_escalation_settings', target_schema;
    END IF;

    -- Add auto_escalation_thresholds (SLA warning/critical/auto percentages)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'global_escalation_settings' 
        AND column_name = 'auto_escalation_thresholds'
    ) THEN
        EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_thresholds JSONB NOT NULL DEFAULT ''{"response_threshold_hours": 24, "resolution_threshold_hours": 72, "warning_percent": 50, "critical_percent": 80}''::jsonb', target_schema);
        RAISE NOTICE 'Added auto_escalation_thresholds to %.global_escalation_settings', target_schema;
    END IF;

    -- Add notify_requester_on_escalation
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'global_escalation_settings' 
        AND column_name = 'notify_requester_on_escalation'
    ) THEN
        EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN notify_requester_on_escalation BOOLEAN NOT NULL DEFAULT false', target_schema);
        RAISE NOTICE 'Added notify_requester_on_escalation to %.global_escalation_settings', target_schema;
    END IF;

    RAISE NOTICE 'Completed global_escalation_settings updates for schema: %', target_schema;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 2. Remove escalation fields from business_settings
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_business_settings(target_schema TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists and has business_settings table
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings'
    ) THEN
        RAISE NOTICE 'Schema % does not have business_settings table, skipping', target_schema;
        RETURN;
    END IF;

    -- Remove escalation_thresholds (moved to global_escalation_settings)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings' 
        AND column_name = 'escalation_thresholds'
    ) THEN
        EXECUTE format('ALTER TABLE %I.business_settings DROP COLUMN escalation_thresholds', target_schema);
        RAISE NOTICE 'Removed escalation_thresholds from %.business_settings', target_schema;
    END IF;

    -- Remove auto_escalate_enabled (moved to global_escalation_settings)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings' 
        AND column_name = 'auto_escalate_enabled'
    ) THEN
        EXECUTE format('ALTER TABLE %I.business_settings DROP COLUMN auto_escalate_enabled', target_schema);
        RAISE NOTICE 'Removed auto_escalate_enabled from %.business_settings', target_schema;
    END IF;

    -- Remove escalate_to_manager (handled by escalation matrix)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings' 
        AND column_name = 'escalate_to_manager'
    ) THEN
        EXECUTE format('ALTER TABLE %I.business_settings DROP COLUMN escalate_to_manager', target_schema);
        RAISE NOTICE 'Removed escalate_to_manager from %.business_settings', target_schema;
    END IF;

    -- Remove escalate_notify_requester (moved to global_escalation_settings)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings' 
        AND column_name = 'escalate_notify_requester'
    ) THEN
        EXECUTE format('ALTER TABLE %I.business_settings DROP COLUMN escalate_notify_requester', target_schema);
        RAISE NOTICE 'Removed escalate_notify_requester from %.business_settings', target_schema;
    END IF;

    -- Remove auto_escalation JSONB (moved to global_escalation_settings)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = target_schema 
        AND table_name = 'business_settings' 
        AND column_name = 'auto_escalation'
    ) THEN
        EXECUTE format('ALTER TABLE %I.business_settings DROP COLUMN auto_escalation', target_schema);
        RAISE NOTICE 'Removed auto_escalation from %.business_settings', target_schema;
    END IF;

    RAISE NOTICE 'Completed business_settings cleanup for schema: %', target_schema;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Apply to industry templates
-- =====================================================
SELECT add_auto_escalation_to_global_settings('template_hotel');
SELECT add_auto_escalation_to_global_settings('template_hospital');
SELECT add_auto_escalation_to_global_settings('template_software');
SELECT add_auto_escalation_to_global_settings('template_education');
SELECT add_auto_escalation_to_global_settings('template_retail');
SELECT add_auto_escalation_to_global_settings('template_realestate');
SELECT add_auto_escalation_to_global_settings('template_manufacturing');
SELECT add_auto_escalation_to_global_settings('template_finance');

SELECT cleanup_business_settings('template_hotel');
SELECT cleanup_business_settings('template_hospital');
SELECT cleanup_business_settings('template_software');
SELECT cleanup_business_settings('template_education');
SELECT cleanup_business_settings('template_retail');
SELECT cleanup_business_settings('template_realestate');
SELECT cleanup_business_settings('template_manufacturing');
SELECT cleanup_business_settings('template_finance');

-- =====================================================
-- Apply to all tenant schemas
-- =====================================================
DO $$
DECLARE
    tenant_rec RECORD;
BEGIN
    FOR tenant_rec IN 
        SELECT schema_name FROM public.tenants WHERE schema_name IS NOT NULL
    LOOP
        PERFORM add_auto_escalation_to_global_settings(tenant_rec.schema_name);
        PERFORM cleanup_business_settings(tenant_rec.schema_name);
    END LOOP;
END $$;

-- =====================================================
-- Clean up helper functions
-- =====================================================
DROP FUNCTION add_auto_escalation_to_global_settings(TEXT);
DROP FUNCTION cleanup_business_settings(TEXT);

-- =====================================================
-- Update admin_update_tenant_escalation_settings to handle new fields
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_escalation_settings(
    tenant_id_param UUID,
    p_settings JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_exists BOOLEAN;
BEGIN
    -- Get the tenant's schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check if settings record exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.global_escalation_settings)', v_schema_name)
    INTO v_exists;
    
    -- Build SET clauses dynamically
    IF p_settings ? 'escalation_enabled' THEN
        v_set_clauses := array_append(v_set_clauses, format('escalation_enabled = %L', (p_settings->>'escalation_enabled')::BOOLEAN));
    END IF;
    IF p_settings ? 'require_escalation_reason' THEN
        v_set_clauses := array_append(v_set_clauses, format('require_escalation_reason = %L', (p_settings->>'require_escalation_reason')::BOOLEAN));
    END IF;
    IF p_settings ? 'notify_source_manager_on_escalation' THEN
        v_set_clauses := array_append(v_set_clauses, format('notify_source_manager_on_escalation = %L', (p_settings->>'notify_source_manager_on_escalation')::BOOLEAN));
    END IF;
    IF p_settings ? 'max_escalations_per_ticket' THEN
        v_set_clauses := array_append(v_set_clauses, format('max_escalations_per_ticket = %L', (p_settings->>'max_escalations_per_ticket')::INTEGER));
    END IF;
    IF p_settings ? 'escalation_cooldown_hours' THEN
        v_set_clauses := array_append(v_set_clauses, format('escalation_cooldown_hours = %L', (p_settings->>'escalation_cooldown_hours')::INTEGER));
    END IF;
    IF p_settings ? 'allowed_escalation_matrix' THEN
        v_set_clauses := array_append(v_set_clauses, format('allowed_escalation_matrix = %L::JSONB', p_settings->'allowed_escalation_matrix'));
    END IF;
    -- New fields for auto-escalation
    IF p_settings ? 'auto_escalation_enabled' THEN
        v_set_clauses := array_append(v_set_clauses, format('auto_escalation_enabled = %L', (p_settings->>'auto_escalation_enabled')::BOOLEAN));
    END IF;
    IF p_settings ? 'auto_escalation_thresholds' THEN
        v_set_clauses := array_append(v_set_clauses, format('auto_escalation_thresholds = %L::JSONB', p_settings->'auto_escalation_thresholds'));
    END IF;
    IF p_settings ? 'notify_requester_on_escalation' THEN
        v_set_clauses := array_append(v_set_clauses, format('notify_requester_on_escalation = %L', (p_settings->>'notify_requester_on_escalation')::BOOLEAN));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    IF v_exists THEN
        -- Update existing record
        EXECUTE format('
            UPDATE %I.global_escalation_settings SET %s
            WHERE id = (SELECT id FROM %I.global_escalation_settings LIMIT 1)
            RETURNING row_to_json(global_escalation_settings.*)
        ', v_schema_name, array_to_string(v_set_clauses, ', '), v_schema_name) INTO v_result;
    ELSE
        -- Insert new record with defaults + provided values
        EXECUTE format('
            INSERT INTO %I.global_escalation_settings (
                escalation_enabled,
                require_escalation_reason,
                notify_source_manager_on_escalation,
                max_escalations_per_ticket,
                escalation_cooldown_hours,
                allowed_escalation_matrix,
                auto_escalation_enabled,
                auto_escalation_thresholds,
                notify_requester_on_escalation,
                updated_at
            ) VALUES (
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::INTEGER, 3),
                COALESCE((%L)::INTEGER, 1),
                COALESCE(%L::JSONB, ''{"allowed_paths": []}''),
                COALESCE((%L)::BOOLEAN, false),
                COALESCE(%L::JSONB, ''{"response_threshold_hours": 24, "resolution_threshold_hours": 72, "warning_percent": 50, "critical_percent": 80}''),
                COALESCE((%L)::BOOLEAN, false),
                NOW()
            )
            RETURNING row_to_json(global_escalation_settings.*)
        ', v_schema_name,
           p_settings->>'escalation_enabled',
           p_settings->>'require_escalation_reason',
           p_settings->>'notify_source_manager_on_escalation',
           p_settings->>'max_escalations_per_ticket',
           p_settings->>'escalation_cooldown_hours',
           p_settings->'allowed_escalation_matrix',
           p_settings->>'auto_escalation_enabled',
           p_settings->'auto_escalation_thresholds',
           p_settings->>'notify_requester_on_escalation'
        ) INTO v_result;
    END IF;
    
    RETURN json_build_object('success', true, 'message', 'Escalation settings updated successfully', 'settings', v_result);
END;
$$;

-- =====================================================
-- Update admin_get_tenant_escalation_settings to return new fields
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_escalation_settings(tenant_id_param UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
BEGIN
    -- Get the tenant's schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get escalation settings from the tenant's schema
    EXECUTE format('
        SELECT row_to_json(t) FROM (
            SELECT 
                escalation_enabled,
                require_escalation_reason,
                notify_source_manager_on_escalation,
                max_escalations_per_ticket,
                escalation_cooldown_hours,
                allowed_escalation_matrix,
                COALESCE(auto_escalation_enabled, false) as auto_escalation_enabled,
                COALESCE(auto_escalation_thresholds, ''{"response_threshold_hours": 24, "resolution_threshold_hours": 72, "warning_percent": 50, "critical_percent": 80}''::jsonb) as auto_escalation_thresholds,
                COALESCE(notify_requester_on_escalation, false) as notify_requester_on_escalation,
                updated_at
            FROM %I.global_escalation_settings 
            LIMIT 1
        ) t
    ', v_schema_name) INTO v_result;
    
    -- If no settings exist, return defaults
    IF v_result IS NULL THEN
        v_result := json_build_object(
            'escalation_enabled', true,
            'require_escalation_reason', true,
            'notify_source_manager_on_escalation', true,
            'max_escalations_per_ticket', 3,
            'escalation_cooldown_hours', 1,
            'allowed_escalation_matrix', json_build_object('allowed_paths', json_build_array()),
            'auto_escalation_enabled', false,
            'auto_escalation_thresholds', json_build_object(
                'response_threshold_hours', 24,
                'resolution_threshold_hours', 72,
                'warning_percent', 50,
                'critical_percent', 80
            ),
            'notify_requester_on_escalation', false
        );
    END IF;
    
    RETURN json_build_object('success', true, 'settings', v_result);
END;
$$;

-- =====================================================
-- Update admin_update_tenant_business_settings (remove escalation fields)
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_business_settings(
    p_tenant_id UUID,
    p_settings JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_exists BOOLEAN;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check if settings record exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.business_settings)', v_schema_name)
    INTO v_exists;

    -- Build SET clause dynamically (business settings only - no escalation fields)
    IF p_settings ? 'working_days' THEN
        v_set_clauses := array_append(v_set_clauses, format('working_days = %L::INTEGER[]', p_settings->>'working_days'));
    END IF;
    IF p_settings ? 'working_hours_start' THEN
        v_set_clauses := array_append(v_set_clauses, format('working_hours_start = %L::TIME', p_settings->>'working_hours_start'));
    END IF;
    IF p_settings ? 'working_hours_end' THEN
        v_set_clauses := array_append(v_set_clauses, format('working_hours_end = %L::TIME', p_settings->>'working_hours_end'));
    END IF;
    IF p_settings ? 'timezone' THEN
        v_set_clauses := array_append(v_set_clauses, format('timezone = %L', p_settings->>'timezone'));
    END IF;
    IF p_settings ? 'working_hours' THEN
        v_set_clauses := array_append(v_set_clauses, format('working_hours = %L::JSONB', p_settings->'working_hours'));
    END IF;
    IF p_settings ? 'holidays' THEN
        v_set_clauses := array_append(v_set_clauses, format('holidays = %L::JSONB', p_settings->'holidays'));
    END IF;
    IF p_settings ? 'holiday_dates' THEN
        v_set_clauses := array_append(v_set_clauses, format('holiday_dates = %L::DATE[]', p_settings->>'holiday_dates'));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    IF v_exists THEN
        -- Update existing record
        EXECUTE format('
            UPDATE %I.business_settings SET %s
            WHERE id = (SELECT id FROM %I.business_settings LIMIT 1)
            RETURNING row_to_json(business_settings.*)
        ', v_schema_name, array_to_string(v_set_clauses, ', '), v_schema_name) INTO v_result;
    ELSE
        -- Insert new record with defaults
        EXECUTE format('
            INSERT INTO %I.business_settings (
                working_days,
                working_hours_start,
                working_hours_end,
                timezone,
                working_hours,
                holidays,
                updated_at
            ) VALUES (
                COALESCE(%L::INTEGER[], ARRAY[1,2,3,4,5]),
                COALESCE(%L::TIME, ''09:00''::TIME),
                COALESCE(%L::TIME, ''17:00''::TIME),
                COALESCE(%L, ''UTC''),
                COALESCE(%L::JSONB, ''{"monday":{"enabled":true,"start":"09:00","end":"17:00"},"tuesday":{"enabled":true,"start":"09:00","end":"17:00"},"wednesday":{"enabled":true,"start":"09:00","end":"17:00"},"thursday":{"enabled":true,"start":"09:00","end":"17:00"},"friday":{"enabled":true,"start":"09:00","end":"17:00"},"saturday":{"enabled":false,"start":"09:00","end":"17:00"},"sunday":{"enabled":false,"start":"09:00","end":"17:00"}}''::JSONB),
                COALESCE(%L::JSONB, ''[]''::JSONB),
                NOW()
            )
            RETURNING row_to_json(business_settings.*)
        ', v_schema_name,
           p_settings->>'working_days',
           p_settings->>'working_hours_start',
           p_settings->>'working_hours_end',
           p_settings->>'timezone',
           p_settings->'working_hours',
           p_settings->'holidays'
        ) INTO v_result;
    END IF;
    
    RETURN json_build_object('success', true, 'data', v_result);
END;
$$;

-- =====================================================
-- Completion notice
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MIGRATION COMPLETE: Settings tables cleaned up';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'business_settings: working hours, timezone, holidays';
    RAISE NOTICE 'global_escalation_settings: ALL escalation config';
    RAISE NOTICE '=====================================================';
END $$;
