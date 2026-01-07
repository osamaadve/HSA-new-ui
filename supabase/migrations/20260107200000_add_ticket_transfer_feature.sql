-- ============================================================
-- Migration: 20260107200000_add_ticket_transfer_feature.sql
-- Purpose: Add agent-to-agent ticket transfer with approval workflow
-- ============================================================

-- ============================================================
-- PART 1: Helper function to create transfer features per schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_transfer_features_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- ========================================================
    -- 1. Pending Transfer Requests Table
    -- ========================================================
    EXECUTE format($inner$
        CREATE TABLE IF NOT EXISTS %I.pending_transfer_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
            from_agent_id UUID NOT NULL REFERENCES %I.users(id),
            to_agent_id UUID NOT NULL REFERENCES %I.users(id),
            reason TEXT NOT NULL,
            status VARCHAR(20) DEFAULT 'pending' 
                CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
            review_notes TEXT,
            requested_at TIMESTAMPTZ DEFAULT NOW(),
            reviewed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )
    $inner$, schema_name, schema_name, schema_name, schema_name);

    -- Indexes for performance
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_transfer_ticket ON %I.pending_transfer_requests(ticket_id)', schema_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_transfer_status ON %I.pending_transfer_requests(status)', schema_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_transfer_to_agent ON %I.pending_transfer_requests(to_agent_id)', schema_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_transfer_from_agent ON %I.pending_transfer_requests(from_agent_id)', schema_name);

    -- RLS policies
    EXECUTE format('ALTER TABLE %I.pending_transfer_requests ENABLE ROW LEVEL SECURITY', schema_name);
    
    EXECUTE format($inner$
        DROP POLICY IF EXISTS transfer_requests_select ON %I.pending_transfer_requests;
        CREATE POLICY transfer_requests_select ON %I.pending_transfer_requests
            FOR SELECT TO authenticated USING (true)
    $inner$, schema_name, schema_name);

    EXECUTE format($inner$
        DROP POLICY IF EXISTS transfer_requests_insert ON %I.pending_transfer_requests;
        CREATE POLICY transfer_requests_insert ON %I.pending_transfer_requests
            FOR INSERT TO authenticated WITH CHECK (true)
    $inner$, schema_name, schema_name);

    EXECUTE format($inner$
        DROP POLICY IF EXISTS transfer_requests_update ON %I.pending_transfer_requests;
        CREATE POLICY transfer_requests_update ON %I.pending_transfer_requests
            FOR UPDATE TO authenticated USING (true)
    $inner$, schema_name, schema_name);

    RAISE NOTICE 'Created pending_transfer_requests table for schema %', schema_name;

    -- ========================================================
    -- 2. Request Transfer RPC (Agent A creates request)
    -- ========================================================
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
            v_ticket RECORD;
            v_to_agent RECORD;
            v_request_id UUID;
            v_ticket_number TEXT;
        BEGIN
            -- Get current user
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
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
            FROM %I.users WHERE id = p_to_agent_id AND role = 'support_agent' AND is_active = true;
            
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
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3. Process Transfer Request RPC (Agent B approves/rejects)
    -- ========================================================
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

                -- Notify original agent
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.from_agent_id,
                    'transfer_approved',
                    'تم قبول طلب التحويل',
                    format('تم قبول تحويل التذكرة %%s', v_ticket.formatted_number),
                    'normal',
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

                -- Notify original agent
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.from_agent_id,
                    'transfer_rejected',
                    'تم رفض طلب التحويل',
                    format('تم رفض تحويل التذكرة %%s - السبب: %%s', v_ticket.formatted_number, p_notes),
                    'normal',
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

    -- ========================================================
    -- 4. Get Pending Transfer Requests RPC
    -- ========================================================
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
            )
            INTO v_result
            FROM %I.pending_transfer_requests ptr
            JOIN %I.tickets t ON t.id = ptr.ticket_id
            JOIN %I.users fa ON fa.id = ptr.from_agent_id
            WHERE ptr.to_agent_id = v_user_id AND ptr.status = 'pending'
            ORDER BY ptr.requested_at DESC;

            RETURN jsonb_build_object(
                'success', true,
                'requests', COALESCE(v_result, '[]'::jsonb),
                'count', COALESCE(jsonb_array_length(v_result), 0)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 5. Cancel Transfer Request RPC (Agent A cancels own)
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.cancel_transfer_request(p_request_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_request RECORD;
        BEGIN
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            SELECT * INTO v_request FROM %I.pending_transfer_requests WHERE id = p_request_id;
            IF v_request IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Request not found');
            END IF;

            IF v_request.from_agent_id != v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'لا يمكنك إلغاء هذا الطلب');
            END IF;

            IF v_request.status != 'pending' THEN
                RETURN jsonb_build_object('success', false, 'error', 'لا يمكن إلغاء طلب تمت معالجته');
            END IF;

            UPDATE %I.pending_transfer_requests
            SET status = 'cancelled', updated_at = NOW()
            WHERE id = p_request_id;

            -- Add internal note
            INSERT INTO %I.ticket_messages (ticket_id, sender_id, content, is_internal)
            VALUES (v_request.ticket_id, v_user_id, '[تحويل] تم إلغاء طلب التحويل', true);

            RETURN jsonb_build_object('success', true, 'message', 'تم إلغاء الطلب');
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 6. List Eligible Agents RPC
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.list_eligible_agents()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_result JSONB;
        BEGIN
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();

            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', u.id,
                    'full_name', u.full_name,
                    'email', u.email,
                    'team_id', u.team_id,
                    'team_name', t.name
                )
            )
            INTO v_result
            FROM %I.users u
            LEFT JOIN %I.teams t ON t.id = u.team_id
            WHERE u.role = 'support_agent' 
              AND u.is_active = true 
              AND u.id != v_user_id
            ORDER BY u.full_name;

            RETURN jsonb_build_object(
                'success', true,
                'agents', COALESCE(v_result, '[]'::jsonb)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.request_transfer(UUID, UUID, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.process_transfer_request(UUID, VARCHAR, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_pending_transfer_requests() TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.cancel_transfer_request(UUID) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.list_eligible_agents() TO authenticated', schema_name);

    RAISE NOTICE 'Created all transfer RPC functions for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Public Wrapper Functions (Multi-tenant support)
-- ============================================================

CREATE OR REPLACE FUNCTION public.request_transfer(
    tenant_id_param UUID,
    p_ticket_id UUID,
    p_to_agent_id UUID,
    p_reason TEXT
)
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

    EXECUTE format('SELECT %I.request_transfer($1, $2, $3)', v_schema_name)
    INTO v_result
    USING p_ticket_id, p_to_agent_id, p_reason;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.request_transfer(UUID, UUID, UUID, TEXT) TO authenticated;

-- Process transfer
CREATE OR REPLACE FUNCTION public.process_transfer_request(
    tenant_id_param UUID,
    p_request_id UUID,
    p_action VARCHAR(10),
    p_notes TEXT DEFAULT NULL
)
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

    EXECUTE format('SELECT %I.process_transfer_request($1, $2, $3)', v_schema_name)
    INTO v_result
    USING p_request_id, p_action, p_notes;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_transfer_request(UUID, UUID, VARCHAR, TEXT) TO authenticated;

-- Get pending transfers
CREATE OR REPLACE FUNCTION public.get_pending_transfer_requests(tenant_id_param UUID)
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

    EXECUTE format('SELECT %I.get_pending_transfer_requests()', v_schema_name)
    INTO v_result;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pending_transfer_requests(UUID) TO authenticated;

-- Cancel transfer
CREATE OR REPLACE FUNCTION public.cancel_transfer_request(
    tenant_id_param UUID,
    p_request_id UUID
)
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

    EXECUTE format('SELECT %I.cancel_transfer_request($1)', v_schema_name)
    INTO v_result
    USING p_request_id;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_transfer_request(UUID, UUID) TO authenticated;

-- List eligible agents
CREATE OR REPLACE FUNCTION public.list_eligible_agents(tenant_id_param UUID)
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

    EXECUTE format('SELECT %I.list_eligible_agents()', v_schema_name)
    INTO v_result;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_eligible_agents(UUID) TO authenticated;

-- ============================================================
-- PART 3: Update Notifications Type Constraint
-- ============================================================

CREATE OR REPLACE FUNCTION update_notifications_for_transfer(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format('ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check', schema_name);
    
    EXECUTE format($constraint$
        ALTER TABLE %I.notifications ADD CONSTRAINT notifications_type_check CHECK (
            type::text = ANY (ARRAY[
                'ticket_created', 'ticket_assigned', 'ticket_updated', 'ticket_status_changed',
                'message_received', 'sla_breach', 'sla_warning',
                'response_sla_breach', 'response_sla_warning',
                'resolution_sla_breach', 'resolution_sla_warning', 'resolution_sla_critical',
                'extension_requested', 'extension_approved', 'extension_rejected',
                'team_assignment', 'priority_changed',
                'ticket_escalated', 'escalation_received', 'manager_review_requested', 'escalation_cancelled',
                'mention', 'escalation', 'system',
                'escalation_approval_required', 'escalation_approved', 'escalation_rejected', 'ticket_auto_assigned',
                'transfer_request_received', 'transfer_approved', 'transfer_rejected'
            ]::text[])
        )
    $constraint$, schema_name);
    
    RAISE NOTICE 'Updated notifications constraint for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 4: Apply to all schemas
-- ============================================================

-- Active tenants
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Applying transfer features to: %', tenant_record.schema_name;
        PERFORM create_transfer_features_for_schema(tenant_record.schema_name);
        PERFORM update_notifications_for_transfer(tenant_record.schema_name);
    END LOOP;
END $$;

-- Template schemas
SELECT create_transfer_features_for_schema('tenant_nojomarwa');
SELECT create_transfer_features_for_schema('template_hotel');
SELECT create_transfer_features_for_schema('template_hospital');
SELECT create_transfer_features_for_schema('template_software');
SELECT create_transfer_features_for_schema('template_education');
SELECT create_transfer_features_for_schema('template_retail');
SELECT create_transfer_features_for_schema('template_realestate');
SELECT create_transfer_features_for_schema('template_manufacturing');
SELECT create_transfer_features_for_schema('template_finance');

SELECT update_notifications_for_transfer('template_hotel');
SELECT update_notifications_for_transfer('template_hospital');
SELECT update_notifications_for_transfer('template_software');
SELECT update_notifications_for_transfer('template_education');
SELECT update_notifications_for_transfer('template_retail');
SELECT update_notifications_for_transfer('template_realestate');
SELECT update_notifications_for_transfer('template_manufacturing');
SELECT update_notifications_for_transfer('template_finance');

-- ============================================================
-- PART 5: Cleanup
-- ============================================================

DROP FUNCTION IF EXISTS create_transfer_features_for_schema(TEXT);
DROP FUNCTION IF EXISTS update_notifications_for_transfer(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TICKET TRANSFER FEATURE COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Created:';
    RAISE NOTICE '  1. pending_transfer_requests table (all schemas)';
    RAISE NOTICE '  2. request_transfer() RPC';
    RAISE NOTICE '  3. process_transfer_request() RPC';
    RAISE NOTICE '  4. get_pending_transfer_requests() RPC';
    RAISE NOTICE '  5. cancel_transfer_request() RPC';
    RAISE NOTICE '  6. list_eligible_agents() RPC';
    RAISE NOTICE '  7. Public wrappers for multi-tenant';
    RAISE NOTICE '  8. Updated notifications constraint';
    RAISE NOTICE '=====================================================';
END $$;
