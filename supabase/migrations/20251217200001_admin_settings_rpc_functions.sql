-- =====================================================
-- RPC Functions for Admin Settings APIs
-- =====================================================
-- Purpose: Fix direct schema-qualified queries that don't work with Supabase client
-- =====================================================

-- =====================================================
-- 1. get_tenant_ticket_settings (Admin)
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_ticket_settings(p_tenant_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT row_to_json(t) FROM (
            SELECT * FROM %I.ticket_settings LIMIT 1
        ) t
    ', v_schema_name) INTO v_result;
    
    RETURN json_build_object('success', true, 'data', v_result);
END;
$$;

-- =====================================================
-- 2. update_tenant_ticket_settings (Admin)
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_ticket_settings(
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
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build SET clause dynamically
    IF p_settings ? 'priority_mode' THEN
        v_set_clauses := array_append(v_set_clauses, format('priority_mode = %L', p_settings->>'priority_mode'));
    END IF;
    IF p_settings ? 'allow_priority_override_roles' THEN
        v_set_clauses := array_append(v_set_clauses, format('allow_priority_override_roles = %L::TEXT[]', p_settings->>'allow_priority_override_roles'));
    END IF;
    IF p_settings ? 'require_category_selection' THEN
        v_set_clauses := array_append(v_set_clauses, format('require_category_selection = %L', (p_settings->>'require_category_selection')::BOOLEAN));
    END IF;
    IF p_settings ? 'show_sla_preview' THEN
        v_set_clauses := array_append(v_set_clauses, format('show_sla_preview = %L', (p_settings->>'show_sla_preview')::BOOLEAN));
    END IF;
    IF p_settings ? 'show_priority_to_customer' THEN
        v_set_clauses := array_append(v_set_clauses, format('show_priority_to_customer = %L', (p_settings->>'show_priority_to_customer')::BOOLEAN));
    END IF;
    IF p_settings ? 'auto_assign_on_create' THEN
        v_set_clauses := array_append(v_set_clauses, format('auto_assign_on_create = %L', (p_settings->>'auto_assign_on_create')::BOOLEAN));
    END IF;
    IF p_settings ? 'allow_customer_priority_selection' THEN
        v_set_clauses := array_append(v_set_clauses, format('allow_customer_priority_selection = %L', (p_settings->>'allow_customer_priority_selection')::BOOLEAN));
    END IF;
    IF p_settings ? 'allow_customer_team_selection' THEN
        v_set_clauses := array_append(v_set_clauses, format('allow_customer_team_selection = %L', (p_settings->>'allow_customer_team_selection')::BOOLEAN));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    EXECUTE format('
        UPDATE %I.ticket_settings SET %s
        RETURNING row_to_json(ticket_settings.*)
    ', v_schema_name, array_to_string(v_set_clauses, ', ')) INTO v_result;
    
    RETURN json_build_object('success', true, 'data', v_result);
END;
$$;

-- =====================================================
-- 3. get_tenant_business_settings (Admin)
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_business_settings(p_tenant_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT row_to_json(t) FROM (
            SELECT * FROM %I.business_settings LIMIT 1
        ) t
    ', v_schema_name) INTO v_result;
    
    RETURN json_build_object('success', true, 'data', v_result);
END;
$$;

-- =====================================================
-- 4. update_tenant_business_settings (Admin)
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
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build SET clause dynamically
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
    IF p_settings ? 'escalation_thresholds' THEN
        v_set_clauses := array_append(v_set_clauses, format('escalation_thresholds = %L::JSONB', p_settings->'escalation_thresholds'));
    END IF;
    IF p_settings ? 'auto_escalate_enabled' THEN
        v_set_clauses := array_append(v_set_clauses, format('auto_escalate_enabled = %L', (p_settings->>'auto_escalate_enabled')::BOOLEAN));
    END IF;
    IF p_settings ? 'escalate_to_manager' THEN
        v_set_clauses := array_append(v_set_clauses, format('escalate_to_manager = %L', (p_settings->>'escalate_to_manager')::BOOLEAN));
    END IF;
    IF p_settings ? 'escalate_notify_requester' THEN
        v_set_clauses := array_append(v_set_clauses, format('escalate_notify_requester = %L', (p_settings->>'escalate_notify_requester')::BOOLEAN));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    EXECUTE format('
        UPDATE %I.business_settings SET %s
        RETURNING row_to_json(business_settings.*)
    ', v_schema_name, array_to_string(v_set_clauses, ', ')) INTO v_result;
    
    RETURN json_build_object('success', true, 'data', v_result);
END;
$$;

-- =====================================================
-- 5. get_priority_dependencies (Admin)
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_priority_dependencies(
    p_tenant_id UUID,
    p_priority_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_priority_name TEXT;
    v_categories JSON;
    v_category_count INTEGER;
    v_ticket_count INTEGER;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get priority name
    EXECUTE format('SELECT name FROM %I.ticket_priorities WHERE id = $1', v_schema_name)
    INTO v_priority_name USING p_priority_id;
    
    IF v_priority_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Priority not found');
    END IF;

    -- Get categories using this priority
    EXECUTE format('
        SELECT COALESCE(json_agg(json_build_object(
            ''id'', id,
            ''name'', name,
            ''parent_id'', parent_id
        )), ''[]''::json)
        FROM %I.ticket_categories 
        WHERE default_priority_id = $1
    ', v_schema_name) INTO v_categories USING p_priority_id;
    
    -- Get category count
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories WHERE default_priority_id = $1', v_schema_name)
    INTO v_category_count USING p_priority_id;
    
    -- Get active ticket count
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets 
        WHERE priority_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', v_schema_name) INTO v_ticket_count USING p_priority_id;
    
    RETURN json_build_object(
        'success', true,
        'priority_id', p_priority_id,
        'priority_name', v_priority_name,
        'category_count', v_category_count,
        'categories', v_categories,
        'active_ticket_count', COALESCE(v_ticket_count, 0)
    );
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION admin_get_tenant_ticket_settings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_tenant_ticket_settings(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_get_tenant_business_settings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_tenant_business_settings(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_get_priority_dependencies(UUID, UUID) TO authenticated;

-- Comments
COMMENT ON FUNCTION admin_get_tenant_ticket_settings IS 'Get ticket settings for admin panel';
COMMENT ON FUNCTION admin_update_tenant_ticket_settings IS 'Update ticket settings from admin panel';
COMMENT ON FUNCTION admin_get_tenant_business_settings IS 'Get business settings for admin panel';
COMMENT ON FUNCTION admin_update_tenant_business_settings IS 'Update business settings from admin panel';
COMMENT ON FUNCTION admin_get_priority_dependencies IS 'Get priority dependencies (categories, tickets) for admin panel';
