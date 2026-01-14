-- =====================================================
-- Migration: 20260114180000_fix_transfer_notification_priority.sql
-- Purpose: Fix notification priority constraint violation in process_transfer_request RPC
-- Issue: Function uses 'normal' priority but constraint only allows 'low', 'medium', 'high', 'urgent'
-- Fix: Change 'normal' to 'medium' for both approval and rejection notifications
-- =====================================================

-- =====================================================
-- PART 1: Helper function to update process_transfer_request
-- =====================================================

CREATE OR REPLACE FUNCTION fix_transfer_notification_priority(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.process_transfer_request(
            p_request_id UUID,
            p_action VARCHAR(10),
            p_notes TEXT DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_request RECORD;
            v_ticket RECORD;
            v_from_agent RECORD;
        BEGIN
            -- Validate action
            IF p_action NOT IN ('approve', 'reject') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Invalid action');
            END IF;

            -- Rejection requires notes
            IF p_action = 'reject' AND (p_notes IS NULL OR TRIM(p_notes) = '') THEN
                RETURN jsonb_build_object('success', false, 'error', 'سبب الرفض مطلوب');
            END IF;

            -- Get current user
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Get request
            SELECT * INTO v_request FROM %I.pending_transfer_requests WHERE id = p_request_id;
            IF v_request IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Request not found');
            END IF;

            -- Verify caller is target agent
            IF v_request.to_agent_id != v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'لست المستلم المقصود');
            END IF;

            IF v_request.status != 'pending' THEN
                RETURN jsonb_build_object('success', false, 'error', 'تم معالجة الطلب مسبقاً');
            END IF;

            -- Get ticket and from_agent info
            SELECT *, 'TKT-' || LPAD(ticket_number::TEXT, 6, '0') as formatted_number 
            INTO v_ticket FROM %I.tickets WHERE id = v_request.ticket_id;
            
            SELECT full_name INTO v_from_agent FROM %I.users WHERE id = v_request.from_agent_id;

            IF p_action = 'approve' THEN
                -- Update ticket assignee
                UPDATE %I.tickets 
                SET assignee_id = v_user_id, 
                    status = 'in_progress',
                    updated_at = NOW()
                WHERE id = v_request.ticket_id;

                -- Update request
                UPDATE %I.pending_transfer_requests
                SET status = 'approved',
                    review_notes = p_notes,
                    reviewed_at = NOW(),
                    updated_at = NOW()
                WHERE id = p_request_id;

                -- Add internal note
                INSERT INTO %I.ticket_messages (ticket_id, sender_id, content, is_internal)
                VALUES (
                    v_request.ticket_id,
                    v_user_id,
                    format('[تحويل] تم قبول التحويل من %%s%%s', 
                        v_from_agent.full_name,
                        CASE WHEN p_notes IS NOT NULL THEN ' - ' || p_notes ELSE '' END
                    ),
                    true
                );

                -- Notify original agent (FIXED: changed 'normal' to 'medium')
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.from_agent_id,
                    'transfer_approved',
                    'تم قبول طلب التحويل',
                    format('تم قبول تحويل التذكرة %%s', v_ticket.formatted_number),
                    'medium',
                    jsonb_build_object(
                        'request_id', p_request_id,
                        'ticket_id', v_request.ticket_id,
                        'ticket_number', v_ticket.formatted_number
                    )
                );

                RETURN jsonb_build_object(
                    'success', true,
                    'action', 'approved',
                    'message', 'تم قبول التحويل بنجاح'
                );
            ELSE
                -- Reject: Update request only
                UPDATE %I.pending_transfer_requests
                SET status = 'rejected',
                    review_notes = p_notes,
                    reviewed_at = NOW(),
                    updated_at = NOW()
                WHERE id = p_request_id;

                -- Add internal note
                INSERT INTO %I.ticket_messages (ticket_id, sender_id, content, is_internal)
                VALUES (
                    v_request.ticket_id,
                    v_user_id,
                    format('[تحويل] تم رفض طلب التحويل من %%s - السبب: %%s', v_from_agent.full_name, p_notes),
                    true
                );

                -- Notify original agent (FIXED: changed 'normal' to 'medium')
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.from_agent_id,
                    'transfer_rejected',
                    'تم رفض طلب التحويل',
                    format('تم رفض تحويل التذكرة %%s - السبب: %%s', v_ticket.formatted_number, p_notes),
                    'medium',
                    jsonb_build_object(
                        'request_id', p_request_id,
                        'ticket_id', v_request.ticket_id,
                        'ticket_number', v_ticket.formatted_number,
                        'reason', p_notes
                    )
                );

                RETURN jsonb_build_object(
                    'success', true,
                    'action', 'rejected',
                    'message', 'تم رفض طلب التحويل'
                );
            END IF;
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Fixed transfer notification priority for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 2: Apply to all active tenant schemas
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM fix_transfer_notification_priority(tenant_record.schema_name);
    END LOOP;
END $$;

-- =====================================================
-- PART 3: Apply to template schemas
-- =====================================================

SELECT fix_transfer_notification_priority('template_hotel');
SELECT fix_transfer_notification_priority('template_hospital');
SELECT fix_transfer_notification_priority('template_software');
SELECT fix_transfer_notification_priority('template_education');
SELECT fix_transfer_notification_priority('template_retail');
SELECT fix_transfer_notification_priority('template_realestate');
SELECT fix_transfer_notification_priority('template_manufacturing');
SELECT fix_transfer_notification_priority('template_finance');

-- =====================================================
-- PART 4: Cleanup helper function
-- =====================================================

DROP FUNCTION IF EXISTS fix_transfer_notification_priority(TEXT);

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '====================================================='';
    RAISE NOTICE 'MIGRATION COMPLETE: Transfer Notification Priority Fixed';
    RAISE NOTICE '====================================================='';
    RAISE NOTICE 'Changed priority from ''normal'' to ''medium'' in:';
    RAISE NOTICE '  - Transfer approval notification';
    RAISE NOTICE '  - Transfer rejection notification';
    RAISE NOTICE 'This fixes the constraint violation error:';
    RAISE NOTICE '  "notifications_priority_check"';
    RAISE NOTICE '====================================================='';
END $$;
