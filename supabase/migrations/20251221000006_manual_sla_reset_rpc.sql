-- ============================================================
-- Migration: 20251221000006_manual_sla_reset_rpc.sql
-- Purpose: RPC function for manual SLA reset by managers
-- Task: 2.4
-- ============================================================

-- ============================================================
-- PART 1: Helper function to create manual SLA reset RPC for a schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_manual_sla_reset_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the RPC function
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.reset_ticket_sla(
            p_ticket_id UUID,
            p_reset_response BOOLEAN DEFAULT true,
            p_reset_resolution BOOLEAN DEFAULT true,
            p_reason TEXT DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_ticket RECORD;
            v_user_id UUID;
            v_user_role VARCHAR;
            v_old_response_due TIMESTAMPTZ;
            v_old_resolution_due TIMESTAMPTZ;
            v_new_response_due TIMESTAMPTZ;
            v_new_resolution_due TIMESTAMPTZ;
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Get current user
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            -- Only managers can manually reset SLA
            IF v_user_role IS NULL OR v_user_role NOT IN ('system_admin', 'support_manager') THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', 'Only managers can reset SLA'
                );
            END IF;

            -- Get ticket with priority info
            SELECT 
                t.id,
                t.status,
                t.first_response_at,
                t.response_due_at,
                t.resolution_due_at,
                t.sla_deadline,
                COALESCE(p.response_time_hours, 4) as response_hours,
                COALESCE(p.resolution_time_hours, 24) as resolution_hours
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.ticket_priorities p ON p.id = t.priority_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Cannot reset closed/resolved tickets
            IF v_ticket.status IN ('resolved', 'closed') THEN
                RETURN jsonb_build_object(
                    'success', false, 
                    'error', 'Cannot reset SLA for resolved/closed tickets'
                );
            END IF;

            -- Store old values
            v_old_response_due := v_ticket.response_due_at;
            v_old_resolution_due := v_ticket.resolution_due_at;

            -- Calculate new values
            v_new_response_due := v_old_response_due; -- Default: keep existing
            v_new_resolution_due := v_old_resolution_due;

            IF p_reset_response AND v_ticket.first_response_at IS NULL THEN
                v_new_response_due := NOW() + (v_ticket.response_hours || ' hours')::INTERVAL;
            END IF;

            IF p_reset_resolution THEN
                v_new_resolution_due := NOW() + (v_ticket.resolution_hours || ' hours')::INTERVAL;
            END IF;

            -- Update ticket
            UPDATE %I.tickets
            SET
                response_due_at = v_new_response_due,
                resolution_due_at = v_new_resolution_due,
                sla_deadline = v_new_resolution_due,
                is_escalated = false,
                escalation_reason = NULL,
                escalated_at = NULL,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- Create notification/audit log entry
            INSERT INTO %I.notifications (
                user_id,
                type,
                title,
                content,
                priority,
                data
            )
            SELECT 
                t.assignee_id,
                'system',
                'SLA Reset',
                COALESCE(p_reason, 'SLA deadlines have been reset by a manager'),
                'medium',
                jsonb_build_object(
                    'ticket_id', p_ticket_id,
                    'reset_by', v_user_id,
                    'reason', p_reason,
                    'previous_response_due', v_old_response_due,
                    'previous_resolution_due', v_old_resolution_due,
                    'new_response_due', v_new_response_due,
                    'new_resolution_due', v_new_resolution_due
                )
            FROM %I.tickets t
            WHERE t.id = p_ticket_id
              AND t.assignee_id IS NOT NULL;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'SLA reset successfully',
                'previous', jsonb_build_object(
                    'response_due_at', v_old_response_due,
                    'resolution_due_at', v_old_resolution_due
                ),
                'current', jsonb_build_object(
                    'response_due_at', v_new_response_due,
                    'resolution_due_at', v_new_resolution_due
                ),
                'reset_by', v_user_id,
                'reason', p_reason
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute to authenticated users
    EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %I.reset_ticket_sla(UUID, BOOLEAN, BOOLEAN, TEXT) TO authenticated',
        schema_name
    );
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
-- ============================================================

SELECT create_manual_sla_reset_for_schema('template_hotel');
SELECT create_manual_sla_reset_for_schema('template_hospital');
SELECT create_manual_sla_reset_for_schema('template_software');
SELECT create_manual_sla_reset_for_schema('template_education');
SELECT create_manual_sla_reset_for_schema('template_retail');
SELECT create_manual_sla_reset_for_schema('template_realestate');
SELECT create_manual_sla_reset_for_schema('template_manufacturing');
SELECT create_manual_sla_reset_for_schema('template_finance');

-- ============================================================
-- PART 3: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM create_manual_sla_reset_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_manual_sla_reset_for_schema(TEXT) IS 
    'Creates reset_ticket_sla RPC function for manual SLA reset by managers';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASK 2.4 COMPLETE: Manual SLA reset RPC created';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Function: {schema}.reset_ticket_sla(ticket_id, reset_response, reset_resolution, reason)';
    RAISE NOTICE 'Access: Only system_admin and support_manager';
    RAISE NOTICE 'Features:';
    RAISE NOTICE '  - Selective reset (response, resolution, or both)';
    RAISE NOTICE '  - Clears escalation flags';
    RAISE NOTICE '  - Creates notification for assignee';
    RAISE NOTICE '  - Returns previous and new deadlines';
    RAISE NOTICE '=====================================================';
END $$;
