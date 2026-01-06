-- ============================================================
-- Migration: 20251224000007_fix_request_escalation_assignee_check.sql
-- Purpose: Add assignee check to request_escalation RPC as well
-- The previous migration only added check to escalate_ticket,
-- but request_escalation bypasses it when approval is required
-- ============================================================

-- ============================================================
-- PART 1: Update request_escalation to check assignee
-- ============================================================

CREATE OR REPLACE FUNCTION update_request_escalation_assignee_check(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.request_escalation(
            p_ticket_id UUID,
            p_target_team_id UUID,
            p_reason TEXT
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_ticket RECORD;
            v_source_team RECORD;
            v_require_approval BOOLEAN;
            v_request_id UUID;
        BEGIN
            -- Get current user with role
            SELECT id, role INTO v_user_id, v_user_role 
            FROM %I.users WHERE auth_user_id = auth.uid();
            
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Get ticket with team info
            SELECT t.*, tm.id as source_team_id, tm.escalation_settings
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON tm.id = t.team_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- =====================================================
            -- NEW: Assignee check for agents
            -- =====================================================
            IF v_user_role = 'support_agent' THEN
                -- Agent must be the ASSIGNEE of the ticket
                IF v_ticket.assignee_id IS NULL THEN
                    RETURN jsonb_build_object(
                        'success', false, 
                        'error', 'يجب المطالبة بالتذكرة أولاً قبل التصعيد',
                        'error_code', 'TICKET_NOT_CLAIMED'
                    );
                END IF;

                IF v_ticket.assignee_id != v_user_id THEN
                    RETURN jsonb_build_object(
                        'success', false, 
                        'error', 'يمكنك فقط تصعيد التذاكر المعينة لك',
                        'error_code', 'NOT_TICKET_ASSIGNEE'
                    );
                END IF;
            END IF;
            -- =====================================================

            -- Check if manager approval is required
            v_require_approval := COALESCE(
                (v_ticket.escalation_settings->>'require_manager_approval')::BOOLEAN,
                false
            );

            IF v_require_approval THEN
                -- Check if there's already a pending request
                IF EXISTS (
                    SELECT 1 FROM %I.pending_escalation_requests
                    WHERE ticket_id = p_ticket_id AND status = 'pending'
                ) THEN
                    RETURN jsonb_build_object(
                        'success', false,
                        'error', 'There is already a pending escalation request for this ticket'
                    );
                END IF;

                -- Create pending request
                INSERT INTO %I.pending_escalation_requests (
                    ticket_id, from_team_id, to_team_id,
                    requested_by, reason
                ) VALUES (
                    p_ticket_id, v_ticket.source_team_id, p_target_team_id,
                    v_user_id, p_reason
                )
                RETURNING id INTO v_request_id;

                -- Notify team manager
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                SELECT
                    tm.manager_id,
                    'escalation_approval_required',
                    'طلب موافقة على تصعيد',
                    format('طلب تصعيد تذكرة #%%s يحتاج موافقتك', v_ticket.ticket_number),
                    'high',
                    jsonb_build_object(
                        'request_id', v_request_id,
                        'ticket_id', p_ticket_id,
                        'ticket_number', v_ticket.ticket_number,
                        'from_team', tm.name,
                        'to_team', (SELECT name FROM %I.teams WHERE id = p_target_team_id),
                        'reason', p_reason
                    )
                FROM %I.teams tm WHERE tm.id = v_ticket.source_team_id;

                RETURN jsonb_build_object(
                    'success', true,
                    'requires_approval', true,
                    'request_id', v_request_id,
                    'message', 'تم إرسال طلب التصعيد للمدير للموافقة'
                );
            ELSE
                -- No approval required, escalate directly
                RETURN %I.escalate_ticket(p_ticket_id, p_target_team_id, p_reason);
            END IF;
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated request_escalation with assignee check for schema %', schema_name;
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
        PERFORM update_request_escalation_assignee_check(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT update_request_escalation_assignee_check('template_hotel');
SELECT update_request_escalation_assignee_check('template_hospital');
SELECT update_request_escalation_assignee_check('template_software');
SELECT update_request_escalation_assignee_check('template_education');
SELECT update_request_escalation_assignee_check('template_retail');
SELECT update_request_escalation_assignee_check('template_realestate');
SELECT update_request_escalation_assignee_check('template_manufacturing');
SELECT update_request_escalation_assignee_check('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS update_request_escalation_assignee_check(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'REQUEST ESCALATION ASSIGNEE CHECK ADDED';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Both escalate_ticket AND request_escalation';
    RAISE NOTICE 'now check that agent is the ticket assignee';
    RAISE NOTICE '=============================================';
END $$;
