-- ============================================================
-- Migration: 20251224000004_fix_pending_escalation_requests_group_by.sql
-- Purpose: Fix GROUP BY SQL error in get_pending_escalation_requests RPC
-- Error: column "per.requested_at" must appear in the GROUP BY clause
-- ============================================================

-- ============================================================
-- PART 1: Fix the tenant-specific function
-- ============================================================

CREATE OR REPLACE FUNCTION fix_get_pending_escalation_requests(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Recreate the function with fixed ORDER BY (inside subquery)
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_pending_escalation_requests()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_result JSONB;
        BEGIN
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Access denied');
            END IF;

            -- Fixed: use subquery to handle ORDER BY properly with jsonb_agg
            SELECT jsonb_agg(request_data ORDER BY (request_data->>'requested_at') DESC)
            INTO v_result
            FROM (
                SELECT jsonb_build_object(
                    'id', per.id,
                    'ticket_id', per.ticket_id,
                    'ticket_number', t.ticket_number,
                    'ticket_subject', t.subject,
                    'from_team_id', per.from_team_id,
                    'from_team_name', ft.name,
                    'to_team_id', per.to_team_id,
                    'to_team_name', tt.name,
                    'requested_by', per.requested_by,
                    'requester_name', u.full_name,
                    'reason', per.reason,
                    'requested_at', per.requested_at
                ) AS request_data
                FROM %I.pending_escalation_requests per
                JOIN %I.tickets t ON t.id = per.ticket_id
                JOIN %I.teams ft ON ft.id = per.from_team_id
                JOIN %I.teams tt ON tt.id = per.to_team_id
                JOIN %I.users u ON u.id = per.requested_by
                WHERE per.status = 'pending'
                  AND (v_user_role = 'system_admin' OR ft.manager_id = v_user_id)
            ) sub;

            RETURN jsonb_build_object(
                'success', true,
                'requests', COALESCE(v_result, '[]'::jsonb),
                'count', COALESCE(jsonb_array_length(v_result), 0)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Fixed get_pending_escalation_requests for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM fix_get_pending_escalation_requests(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT fix_get_pending_escalation_requests('template_hotel');
SELECT fix_get_pending_escalation_requests('template_hospital');
SELECT fix_get_pending_escalation_requests('template_software');
SELECT fix_get_pending_escalation_requests('template_education');
SELECT fix_get_pending_escalation_requests('template_retail');
SELECT fix_get_pending_escalation_requests('template_realestate');
SELECT fix_get_pending_escalation_requests('template_manufacturing');
SELECT fix_get_pending_escalation_requests('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS fix_get_pending_escalation_requests(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'MIGRATION COMPLETE: Pending Escalation Requests Fixed';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Fixed SQL GROUP BY error in get_pending_escalation_requests';
    RAISE NOTICE 'ORDER BY now correctly inside subquery';
    RAISE NOTICE '=============================================';
END $$;
