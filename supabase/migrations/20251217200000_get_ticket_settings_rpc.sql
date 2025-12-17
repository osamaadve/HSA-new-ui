-- =====================================================
-- RPC Function: get_ticket_settings
-- =====================================================
-- Purpose: Fetch ticket_settings from tenant schema
-- Used by: Customer portal ticket creation form
-- =====================================================

CREATE OR REPLACE FUNCTION get_ticket_settings(p_tenant_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        -- Return defaults if tenant not found
        RETURN json_build_object(
            'priority_mode', 'auto',
            'allow_customer_priority_selection', false,
            'show_sla_preview', true
        );
    END IF;

    -- Fetch settings from tenant schema
    EXECUTE format('
        SELECT row_to_json(t) FROM (
            SELECT 
                priority_mode,
                allow_customer_priority_selection,
                show_sla_preview,
                auto_assign_on_create,
                require_category_selection
            FROM %I.ticket_settings
            LIMIT 1
        ) t
    ', v_schema_name) INTO v_result;
    
    -- Return defaults if no settings found
    IF v_result IS NULL THEN
        RETURN json_build_object(
            'priority_mode', 'auto',
            'allow_customer_priority_selection', false,
            'show_sla_preview', true
        );
    END IF;
    
    RETURN v_result;
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION get_ticket_settings(UUID) TO authenticated;

COMMENT ON FUNCTION get_ticket_settings IS 'Fetch ticket settings for customer portal - respects tenant isolation';
