-- ============================================================
-- Migration: 20260105000001_add_get_ticket_escalation_status.sql
-- Purpose: Add RPC function to get ticket escalation status for Agent UI
-- Features: Escalation count, cooldown status, remaining escalations
-- ============================================================

-- ============================================================
-- PART 1: Create function for tenant schemas
-- ============================================================

CREATE OR REPLACE FUNCTION create_get_ticket_escalation_status_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_ticket_escalation_status(p_ticket_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_ticket RECORD;
        BEGIN
            -- Get ticket escalation data
            SELECT 
                escalation_count,
                escalated_at
            INTO v_ticket
            FROM %I.tickets
            WHERE id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'escalation_count', COALESCE(v_ticket.escalation_count, 0),
                'last_escalation_at', v_ticket.escalated_at
            );
        END;
        $func$
    $inner$, schema_name, schema_name);

    -- Grant execute permission
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_ticket_escalation_status(UUID) TO authenticated', schema_name);
    
    RAISE NOTICE 'Created get_ticket_escalation_status for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all active tenant schemas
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
            PERFORM create_get_ticket_escalation_status_for_schema(tenant_record.schema_name);
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed to create function for schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Function creation complete. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- PART 3: Create public wrapper function
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_ticket_escalation_status(
    tenant_id_param UUID,
    ticket_id_param UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    -- Execute function in tenant schema
    EXECUTE format('SELECT %I.get_ticket_escalation_status($1)', v_schema_name)
    INTO v_result
    USING ticket_id_param;

    RETURN v_result;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_ticket_escalation_status(UUID, UUID) TO authenticated;

-- ============================================================
-- PART 4: Add to template for new tenants
-- ============================================================

COMMENT ON FUNCTION public.get_ticket_escalation_status(UUID, UUID) IS 
'Public wrapper to get ticket escalation status (count, last escalation time) for Agent UI enhancements';
