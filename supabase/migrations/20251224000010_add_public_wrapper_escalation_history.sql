-- ============================================================
-- Migration: 20251224000010_add_public_wrapper_escalation_history.sql
-- Purpose: Add public wrapper for get_ticket_escalation_history RPC
-- Error: Could not find the function public.get_ticket_escalation_history
-- ============================================================

-- ============================================================
-- PART 1: Create public wrapper for get_ticket_escalation_history
-- ============================================================

-- Drop the incorrect version first
DROP FUNCTION IF EXISTS public.get_ticket_escalation_history(UUID);

CREATE OR REPLACE FUNCTION public.get_ticket_escalation_history(
    tenant_id_param UUID,
    p_ticket_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get the tenant schema from the tenant ID
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Could not determine tenant schema');
    END IF;

    -- Call the tenant-specific function
    EXECUTE format(
        'SELECT %I.get_ticket_escalation_history($1)',
        v_schema_name
    )
    INTO v_result
    USING p_ticket_id;

    RETURN v_result;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_ticket_escalation_history(UUID, UUID) TO authenticated;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'PUBLIC WRAPPER CREATED';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Function: public.get_ticket_escalation_history';
    RAISE NOTICE 'Now accepts tenant_id_param like other wrappers';
    RAISE NOTICE '=============================================';
END $$;

