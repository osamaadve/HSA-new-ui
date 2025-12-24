-- ============================================================
-- Migration: 20251224000005_fix_process_escalation_notification_priority.sql
-- Purpose: Fix notification priority value in process_escalation_request RPC
-- Error: 'normal' is not a valid priority, should be 'low', 'medium', or 'high'
-- ============================================================

-- ============================================================
-- PART 1: Fix the tenant-specific function
-- ============================================================

CREATE OR REPLACE FUNCTION fix_process_escalation_request(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Recreate the function with correct priority value ('low' instead of 'normal')
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.process_escalation_request(
            p_request_id UUID,
            p_action VARCHAR(10), -- 'approve' or 'reject'
            p_notes TEXT DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_request RECORD;
            v_escalation_result JSONB;
        BEGIN
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Only managers can approve escalation requests');
            END IF;

            -- Get request
            SELECT * INTO v_request FROM %I.pending_escalation_requests WHERE id = p_request_id;
            
            IF v_request IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Request not found');
            END IF;

            IF v_request.status != 'pending' THEN
                RETURN jsonb_build_object('success', false, 'error', 'Request already processed');
            END IF;

            -- Verify manager has authority over this team (if not system_admin)
            IF v_user_role = 'support_manager' THEN
                IF NOT EXISTS (
                    SELECT 1 FROM %I.teams WHERE id = v_request.from_team_id AND manager_id = v_user_id
                ) THEN
                    RETURN jsonb_build_object('success', false, 'error', 'You are not the manager of this team');
                END IF;
            END IF;

            IF p_action = 'approve' THEN
                -- Execute the escalation
                v_escalation_result := %I.escalate_ticket(
                    v_request.ticket_id,
                    v_request.to_team_id,
                    v_request.reason
                );

                -- Update request status
                UPDATE %I.pending_escalation_requests
                SET status = 'approved',
                    reviewed_by = v_user_id,
                    review_notes = p_notes,
                    reviewed_at = NOW(),
                    updated_at = NOW()
                WHERE id = p_request_id;

                -- Notify requester (using 'medium' priority instead of 'normal')
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.requested_by,
                    'escalation_approved',
                    'تمت الموافقة على التصعيد',
                    format('تمت الموافقة على طلب تصعيد التذكرة #%%s', 
                        (SELECT ticket_number FROM %I.tickets WHERE id = v_request.ticket_id)),
                    'medium',
                    jsonb_build_object(
                        'request_id', p_request_id,
                        'ticket_id', v_request.ticket_id,
                        'approved_by', v_user_id
                    )
                );

                RETURN jsonb_build_object(
                    'success', true,
                    'action', 'approved',
                    'escalation_result', v_escalation_result
                );
            ELSE
                -- Reject the request
                UPDATE %I.pending_escalation_requests
                SET status = 'rejected',
                    reviewed_by = v_user_id,
                    review_notes = p_notes,
                    reviewed_at = NOW(),
                    updated_at = NOW()
                WHERE id = p_request_id;

                -- Notify requester (using 'medium' priority instead of 'normal')
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.requested_by,
                    'escalation_rejected',
                    'تم رفض طلب التصعيد',
                    format('تم رفض طلب تصعيد التذكرة #%%s', 
                        (SELECT ticket_number FROM %I.tickets WHERE id = v_request.ticket_id)),
                    'medium',
                    jsonb_build_object(
                        'request_id', p_request_id,
                        'ticket_id', v_request.ticket_id,
                        'rejected_by', v_user_id,
                        'reason', p_notes
                    )
                );

                RETURN jsonb_build_object(
                    'success', true,
                    'action', 'rejected',
                    'message', 'تم رفض طلب التصعيد'
                );
            END IF;
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Fixed process_escalation_request notification priority for schema %', schema_name;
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
        PERFORM fix_process_escalation_request(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT fix_process_escalation_request('template_hotel');
SELECT fix_process_escalation_request('template_hospital');
SELECT fix_process_escalation_request('template_software');
SELECT fix_process_escalation_request('template_education');
SELECT fix_process_escalation_request('template_retail');
SELECT fix_process_escalation_request('template_realestate');
SELECT fix_process_escalation_request('template_manufacturing');
SELECT fix_process_escalation_request('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS fix_process_escalation_request(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'MIGRATION COMPLETE: Notification Priority Fixed';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Changed priority from ''normal'' to ''medium''';
    RAISE NOTICE 'Now works with notifications_priority_check constraint';
    RAISE NOTICE '=============================================';
END $$;
