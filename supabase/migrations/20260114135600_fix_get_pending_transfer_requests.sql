-- ============================================================
-- Migration: 20260114135600_fix_get_pending_transfer_requests.sql
-- Purpose: Fix ORDER BY placement in get_pending_transfer_requests()
-- Error: "column ptr.requested_at must appear in GROUP BY clause"
-- Fix: Move ORDER BY inside jsonb_agg() aggregate function
-- ============================================================

-- Helper function to update the RPC in each schema
CREATE OR REPLACE FUNCTION fix_get_pending_transfer_requests_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_pending_transfer_requests()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_result JSONB;
        BEGIN
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', ptr.id,
                    'ticket_id', ptr.ticket_id,
                    'ticket_number', 'TKT-' || LPAD(t.ticket_number::TEXT, 6, '0'),
                    'ticket_subject', t.subject,
                    'from_agent_id', ptr.from_agent_id,
                    'from_agent_name', fa.full_name,
                    'reason', ptr.reason,
                    'requested_at', ptr.requested_at
                )
                ORDER BY ptr.requested_at DESC
            )
            INTO v_result
            FROM %I.pending_transfer_requests ptr
            JOIN %I.tickets t ON t.id = ptr.ticket_id
            JOIN %I.users fa ON fa.id = ptr.from_agent_id
            WHERE ptr.to_agent_id = v_user_id AND ptr.status = 'pending';

            RETURN jsonb_build_object(
                'success', true,
                'requests', COALESCE(v_result, '[]'::jsonb),
                'count', COALESCE(jsonb_array_length(v_result), 0)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Fixed get_pending_transfer_requests() for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all active tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        PERFORM fix_get_pending_transfer_requests_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- Apply to template schemas
SELECT fix_get_pending_transfer_requests_for_schema('template_hotel');
SELECT fix_get_pending_transfer_requests_for_schema('template_hospital');
SELECT fix_get_pending_transfer_requests_for_schema('template_software');
SELECT fix_get_pending_transfer_requests_for_schema('template_education');
SELECT fix_get_pending_transfer_requests_for_schema('template_retail');
SELECT fix_get_pending_transfer_requests_for_schema('template_realestate');
SELECT fix_get_pending_transfer_requests_for_schema('template_manufacturing');
SELECT fix_get_pending_transfer_requests_for_schema('template_finance');

-- Cleanup helper function
DROP FUNCTION IF EXISTS fix_get_pending_transfer_requests_for_schema(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'FIX APPLIED: get_pending_transfer_requests()';
    RAISE NOTICE 'Moved ORDER BY inside jsonb_agg() to fix GROUP BY error';
    RAISE NOTICE '=====================================================';
END $$;
