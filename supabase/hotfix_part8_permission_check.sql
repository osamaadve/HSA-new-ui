-- =====================================================
-- HOTFIX: Part 8 - request_transfer permission check
-- Run this after the main migration if Part 8 failed
-- =====================================================

-- Create the helper function
CREATE OR REPLACE FUNCTION update_request_transfer_with_permission_check(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.request_transfer(
            p_ticket_id UUID,
            p_to_agent_id UUID,
            p_reason TEXT
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_team_id UUID;
            v_allow_transfer BOOLEAN;
            v_ticket RECORD;
            v_to_agent RECORD;
            v_request_id UUID;
        BEGIN
            -- Get current user
            SELECT id, team_id INTO v_user_id, v_user_team_id 
            FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Check if team allows transfers
            SELECT COALESCE((escalation_settings->>'allow_agent_transfer')::boolean, true)
            INTO v_allow_transfer
            FROM %I.teams WHERE id = v_user_team_id;

            IF NOT COALESCE(v_allow_transfer, true) THEN
                RETURN jsonb_build_object('success', false, 'error', 'التحويل غير مسموح في هذا الفريق');
            END IF;

            -- Validate reason
            IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
                RETURN jsonb_build_object('success', false, 'error', 'السبب مطلوب');
            END IF;

            -- Get ticket
            SELECT t.*, 'TKT-' || LPAD(t.ticket_number::TEXT, 6, '0') as formatted_number
            INTO v_ticket
            FROM %I.tickets t WHERE t.id = p_ticket_id;
            
            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Verify caller is assignee
            IF v_ticket.assignee_id IS NULL OR v_ticket.assignee_id != v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'التذكرة غير معينة لك');
            END IF;

            -- Check no pending request exists
            IF EXISTS (
                SELECT 1 FROM %I.pending_transfer_requests 
                WHERE ticket_id = p_ticket_id AND status = 'pending'
            ) THEN
                RETURN jsonb_build_object('success', false, 'error', 'يوجد طلب تحويل معلق بالفعل');
            END IF;

            -- Get target agent info
            SELECT id, full_name INTO v_to_agent 
            FROM %I.users WHERE id = p_to_agent_id AND role IN ('support_agent', 'support_manager') AND is_active = true;
            
            IF v_to_agent IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'الموظف المستهدف غير موجود');
            END IF;

            -- Cannot transfer to self
            IF p_to_agent_id = v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'لا يمكن التحويل لنفسك');
            END IF;

            -- Create pending request
            INSERT INTO %I.pending_transfer_requests (
                ticket_id, from_agent_id, to_agent_id, reason
            ) VALUES (
                p_ticket_id, v_user_id, p_to_agent_id, p_reason
            ) RETURNING id INTO v_request_id;

            -- Add internal note
            INSERT INTO %I.ticket_messages (ticket_id, sender_id, content, is_internal)
            VALUES (
                p_ticket_id,
                v_user_id,
                format('[تحويل] طلب تحويل إلى %%s - السبب: %%s', v_to_agent.full_name, p_reason),
                true
            );

            -- Notify target agent
            INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
            VALUES (
                p_to_agent_id,
                'transfer_request_received',
                'طلب تحويل تذكرة',
                format('طلب تحويل التذكرة %%s إليك', v_ticket.formatted_number),
                'high',
                jsonb_build_object(
                    'request_id', v_request_id,
                    'ticket_id', p_ticket_id,
                    'ticket_number', v_ticket.formatted_number,
                    'from_agent_id', v_user_id
                )
            );

            RETURN jsonb_build_object(
                'success', true,
                'request_id', v_request_id,
                'message', 'تم إرسال طلب التحويل'
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated request_transfer with permission check for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to tenant_nojomarwa
SELECT update_request_transfer_with_permission_check('tenant_nojomarwa');

-- Apply to template schemas (ignore if they don't exist)
DO $$
BEGIN
    PERFORM update_request_transfer_with_permission_check('template_hotel');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    PERFORM update_request_transfer_with_permission_check('template_hospital');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    PERFORM update_request_transfer_with_permission_check('template_software');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Cleanup
DROP FUNCTION IF EXISTS update_request_transfer_with_permission_check(TEXT);

DO $$
BEGIN
    RAISE NOTICE 'HOTFIX COMPLETE: request_transfer now checks allow_agent_transfer setting';
END $$;
