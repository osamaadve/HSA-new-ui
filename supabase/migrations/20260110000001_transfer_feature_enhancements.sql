-- =====================================================
-- Migration: 20260110000001_transfer_feature_enhancements.sql
-- Purpose: Add missing RPCs and auto-cancel trigger for transfer feature
-- =====================================================

-- =====================================================
-- PART 1: get_my_transfer_requests RPC (Agent A tracks own requests)
-- =====================================================

CREATE OR REPLACE FUNCTION create_get_my_transfer_requests_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_my_transfer_requests()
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

            SELECT jsonb_agg(request_data)
            INTO v_result
            FROM (
                SELECT jsonb_build_object(
                    'id', ptr.id,
                    'ticket_id', ptr.ticket_id,
                    'ticket_number', 'TKT-' || LPAD(t.ticket_number::TEXT, 6, '0'),
                    'ticket_subject', t.subject,
                    'to_agent_id', ptr.to_agent_id,
                    'to_agent_name', ta.full_name,
                    'status', ptr.status,
                    'reason', ptr.reason,
                    'review_notes', ptr.review_notes,
                    'requested_at', ptr.requested_at,
                    'reviewed_at', ptr.reviewed_at
                ) as request_data
                FROM %I.pending_transfer_requests ptr
                JOIN %I.tickets t ON t.id = ptr.ticket_id
                JOIN %I.users ta ON ta.id = ptr.to_agent_id
                WHERE ptr.from_agent_id = v_user_id
                ORDER BY ptr.requested_at DESC
            ) sub;

            RETURN jsonb_build_object(
                'success', true,
                'requests', COALESCE(v_result, '[]'::jsonb),
                'count', COALESCE(jsonb_array_length(v_result), 0)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_my_transfer_requests() TO authenticated', schema_name);
    
    RAISE NOTICE 'Created get_my_transfer_requests for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 2: Auto-cancel pending transfers on ticket reassignment
-- =====================================================

CREATE OR REPLACE FUNCTION create_auto_cancel_transfer_trigger_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the trigger function
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.auto_cancel_pending_transfer()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_cancelled_count INT := 0;
            v_request RECORD;
        BEGIN
            -- Only proceed if assignee_id changed
            IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN
                -- Cancel any pending transfers for this ticket
                FOR v_request IN 
                    SELECT id, from_agent_id 
                    FROM %I.pending_transfer_requests 
                    WHERE ticket_id = NEW.id AND status = 'pending'
                LOOP
                    -- Update status to cancelled
                    UPDATE %I.pending_transfer_requests
                    SET status = 'cancelled',
                        review_notes = 'تم الإلغاء تلقائياً - تغيير الموظف المُسند إليه',
                        reviewed_at = NOW(),
                        updated_at = NOW()
                    WHERE id = v_request.id;
                    
                    -- Add internal note
                    INSERT INTO %I.ticket_messages (ticket_id, sender_id, content, is_internal)
                    VALUES (
                        NEW.id,
                        NEW.assignee_id,
                        '[تحويل] تم إلغاء طلب التحويل تلقائياً - تم تغيير الموظف المُسند إليه',
                        true
                    );
                    
                    v_cancelled_count := v_cancelled_count + 1;
                END LOOP;
                
                IF v_cancelled_count > 0 THEN
                    RAISE NOTICE 'Auto-cancelled %% pending transfer(s) for ticket %%', v_cancelled_count, NEW.id;
                END IF;
            END IF;
            
            RETURN NEW;
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name);

    -- Create the trigger
    EXECUTE format($inner$
        DROP TRIGGER IF EXISTS trigger_auto_cancel_transfer ON %I.tickets;
        CREATE TRIGGER trigger_auto_cancel_transfer
            AFTER UPDATE OF assignee_id ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.auto_cancel_pending_transfer()
    $inner$, schema_name, schema_name, schema_name);
    
    RAISE NOTICE 'Created auto-cancel transfer trigger for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 3: Update list_eligible_agents to match hotfix (same-team filter)
-- =====================================================

CREATE OR REPLACE FUNCTION update_list_eligible_agents_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.list_eligible_agents()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_team_id UUID;
            v_result JSONB;
        BEGIN
            -- Get current user and their team
            SELECT id, team_id INTO v_user_id, v_user_team_id 
            FROM %I.users 
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Get agents from the SAME TEAM only (excluding self)
            SELECT jsonb_agg(agent_data)
            INTO v_result
            FROM (
                SELECT jsonb_build_object(
                    'id', u.id,
                    'full_name', u.full_name,
                    'email', u.email,
                    'team_id', u.team_id,
                    'team_name', t.name
                ) as agent_data
                FROM %I.users u
                LEFT JOIN %I.teams t ON t.id = u.team_id
                WHERE u.role IN ('support_agent', 'support_manager')
                  AND u.is_active = true 
                  AND u.id != v_user_id
                  AND (u.team_id = v_user_team_id OR (v_user_team_id IS NULL AND u.team_id IS NULL))
                ORDER BY u.full_name
            ) sub;

            RETURN jsonb_build_object(
                'success', true,
                'agents', COALESCE(v_result, '[]'::jsonb)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated list_eligible_agents for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 4: Public wrapper for get_my_transfer_requests
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_my_transfer_requests(tenant_id_param UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    EXECUTE format('SELECT %I.get_my_transfer_requests()', v_schema_name)
    INTO v_result;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_transfer_requests(UUID) TO authenticated;

-- =====================================================
-- PART 5: Apply to all active tenant schemas
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Applying transfer enhancements to: %', tenant_record.schema_name;
        PERFORM create_get_my_transfer_requests_for_schema(tenant_record.schema_name);
        PERFORM create_auto_cancel_transfer_trigger_for_schema(tenant_record.schema_name);
        PERFORM update_list_eligible_agents_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- =====================================================
-- PART 6: Apply to template schemas
-- =====================================================

SELECT create_get_my_transfer_requests_for_schema('tenant_nojomarwa');
SELECT create_get_my_transfer_requests_for_schema('template_hospital');
SELECT create_get_my_transfer_requests_for_schema('template_software');
SELECT create_get_my_transfer_requests_for_schema('template_education');
SELECT create_get_my_transfer_requests_for_schema('template_retail');
SELECT create_get_my_transfer_requests_for_schema('template_realestate');
SELECT create_get_my_transfer_requests_for_schema('template_manufacturing');
SELECT create_get_my_transfer_requests_for_schema('template_finance');


SELECT create_auto_cancel_transfer_trigger_for_schema('tenant_nojomarwa');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_hotel');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_hospital');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_software');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_education');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_retail');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_realestate');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_manufacturing');
SELECT create_auto_cancel_transfer_trigger_for_schema('template_finance');

SELECT update_list_eligible_agents_for_schema('tenant_nojomarwa');
SELECT update_list_eligible_agents_for_schema('template_hospital');
SELECT update_list_eligible_agents_for_schema('template_software');
SELECT update_list_eligible_agents_for_schema('template_education');
SELECT update_list_eligible_agents_for_schema('template_retail');
SELECT update_list_eligible_agents_for_schema('template_realestate');
SELECT update_list_eligible_agents_for_schema('template_manufacturing');
SELECT update_list_eligible_agents_for_schema('template_finance');

-- =====================================================
-- PART 7: Cleanup helper functions
-- =====================================================

-- (Helper functions cleanup moved to end after Part 8)

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TRANSFER FEATURE ENHANCEMENTS COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Added:';
    RAISE NOTICE '  1. get_my_transfer_requests() - Agent A tracks own requests';
    RAISE NOTICE '  2. auto_cancel_pending_transfer() trigger - Auto-cancel on reassign';
    RAISE NOTICE '  3. Updated list_eligible_agents() - Same-team filter';
    RAISE NOTICE '  4. Public wrapper for get_my_transfer_requests';
    RAISE NOTICE '=====================================================';
END $$;

-- =====================================================
-- PART 8: Update request_transfer to check allow_agent_transfer setting
-- =====================================================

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

-- Apply to all active tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        PERFORM update_request_transfer_with_permission_check(tenant_record.schema_name);
    END LOOP;
END $$;

-- Apply to template schemas

SELECT update_request_transfer_with_permission_check('tenant_nojomarwa');
SELECT update_request_transfer_with_permission_check('template_hotel');
SELECT update_request_transfer_with_permission_check('template_hospital');
SELECT update_request_transfer_with_permission_check('template_software');
SELECT update_request_transfer_with_permission_check('template_education');
SELECT update_request_transfer_with_permission_check('template_retail');
SELECT update_request_transfer_with_permission_check('template_realestate');
SELECT update_request_transfer_with_permission_check('template_manufacturing');
SELECT update_request_transfer_with_permission_check('template_finance');

-- Cleanup all helper functions
DROP FUNCTION IF EXISTS update_request_transfer_with_permission_check(TEXT);
DROP FUNCTION IF EXISTS create_get_my_transfer_requests_for_schema(TEXT);
DROP FUNCTION IF EXISTS create_auto_cancel_transfer_trigger_for_schema(TEXT);
DROP FUNCTION IF EXISTS update_list_eligible_agents_for_schema(TEXT);

DO $$
BEGIN
    RAISE NOTICE 'PHASE 4 COMPLETE: request_transfer now checks allow_agent_transfer setting';
END $$;
