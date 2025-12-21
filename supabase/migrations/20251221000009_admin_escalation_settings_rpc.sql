-- =====================================================
-- RPC Functions for Admin Escalation Settings APIs
-- =====================================================
-- Purpose: Allow system admins to manage escalation settings for any tenant
-- =====================================================

-- =====================================================
-- 1. admin_get_tenant_escalation_settings
-- Get global escalation settings for a specific tenant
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
            'allowed_escalation_matrix', json_build_object('allowed_paths', json_build_array())
        );
    END IF;
    
    RETURN json_build_object('success', true, 'settings', v_result);
END;
$$;

-- =====================================================
-- 2. admin_update_tenant_escalation_settings
-- Update global escalation settings for a specific tenant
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

    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    IF v_exists THEN
        -- Update existing record (singleton table - use LIMIT 1 subquery for WHERE)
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
                updated_at
            ) VALUES (
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::BOOLEAN, true),
                COALESCE((%L)::INTEGER, 3),
                COALESCE((%L)::INTEGER, 1),
                COALESCE(%L::JSONB, ''{"allowed_paths": []}''),
                NOW()
            )
            RETURNING row_to_json(global_escalation_settings.*)
        ', v_schema_name,
           p_settings->>'escalation_enabled',
           p_settings->>'require_escalation_reason',
           p_settings->>'notify_source_manager_on_escalation',
           p_settings->>'max_escalations_per_ticket',
           p_settings->>'escalation_cooldown_hours',
           p_settings->'allowed_escalation_matrix'
        ) INTO v_result;
    END IF;
    
    RETURN json_build_object('success', true, 'message', 'Escalation settings updated successfully', 'settings', v_result);
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION admin_get_tenant_escalation_settings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_tenant_escalation_settings(UUID, JSONB) TO authenticated;
