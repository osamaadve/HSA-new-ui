-- ============================================================
-- Migration: 20251221000013_optional_escalation_enhancements.sql
-- Purpose: Optional escalation enhancements
--   1. Manager approval workflow (pending_escalation_requests table)
--   2. Auto-assign on receive enforcement
-- ============================================================

-- ============================================================
-- Helper function to create optional escalation features
-- ============================================================

CREATE OR REPLACE FUNCTION create_optional_escalation_features_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- ========================================================
    -- 1. Pending Escalation Requests Table (Manager Approval)
    -- ========================================================
    EXECUTE format($inner$
        CREATE TABLE IF NOT EXISTS %I.pending_escalation_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
            from_team_id UUID NOT NULL REFERENCES %I.teams(id),
            to_team_id UUID NOT NULL REFERENCES %I.teams(id),
            requested_by UUID NOT NULL REFERENCES %I.users(id),
            reason TEXT NOT NULL,
            status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
            reviewed_by UUID REFERENCES %I.users(id),
            review_notes TEXT,
            requested_at TIMESTAMPTZ DEFAULT NOW(),
            reviewed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Index for quick lookups
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_ticket 
                    ON %I.pending_escalation_requests(ticket_id)', schema_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_status 
                    ON %I.pending_escalation_requests(status)', schema_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_from_team 
                    ON %I.pending_escalation_requests(from_team_id)', schema_name);

    -- RLS policies
    EXECUTE format('ALTER TABLE %I.pending_escalation_requests ENABLE ROW LEVEL SECURITY', schema_name);
    
    EXECUTE format($inner$
        DROP POLICY IF EXISTS pending_escalation_requests_select ON %I.pending_escalation_requests;
        CREATE POLICY pending_escalation_requests_select ON %I.pending_escalation_requests
            FOR SELECT TO authenticated
            USING (true)
    $inner$, schema_name, schema_name);

    EXECUTE format($inner$
        DROP POLICY IF EXISTS pending_escalation_requests_insert ON %I.pending_escalation_requests;
        CREATE POLICY pending_escalation_requests_insert ON %I.pending_escalation_requests
            FOR INSERT TO authenticated
            WITH CHECK (true)
    $inner$, schema_name, schema_name);

    EXECUTE format($inner$
        DROP POLICY IF EXISTS pending_escalation_requests_update ON %I.pending_escalation_requests;
        CREATE POLICY pending_escalation_requests_update ON %I.pending_escalation_requests
            FOR UPDATE TO authenticated
            USING (true)
    $inner$, schema_name, schema_name);

    RAISE NOTICE 'Created pending_escalation_requests table for schema %', schema_name;

    -- ========================================================
    -- 2. Request Escalation (creates pending request if approval required)
    -- ========================================================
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
            v_ticket RECORD;
            v_source_team RECORD;
            v_require_approval BOOLEAN;
            v_request_id UUID;
        BEGIN
            -- Get current user
            SELECT id INTO v_user_id FROM %I.users WHERE auth_user_id = auth.uid();
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Get ticket with team info
            SELECT t.*, tm.id as team_id, tm.escalation_settings
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON tm.id = t.team_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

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
                    p_ticket_id, v_ticket.team_id, p_target_team_id,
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
                FROM %I.teams tm WHERE tm.id = v_ticket.team_id;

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

    -- ========================================================
    -- 3. Approve/Reject Escalation Request (Manager)
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.process_escalation_request(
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
            v_user_role VARCHAR;
            v_request RECORD;
            v_escalation_result JSONB;
        BEGIN
            -- Validate action
            IF p_action NOT IN ('approve', 'reject') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Invalid action. Must be approve or reject');
            END IF;

            -- Get current user
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users WHERE auth_user_id = auth.uid();
            
            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Only managers can approve/reject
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

                -- Notify requester
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.requested_by,
                    'escalation_approved',
                    'تمت الموافقة على التصعيد',
                    format('تمت الموافقة على طلب تصعيد التذكرة #%%s', 
                        (SELECT ticket_number FROM %I.tickets WHERE id = v_request.ticket_id)),
                    'normal',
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

                -- Notify requester
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_request.requested_by,
                    'escalation_rejected',
                    'تم رفض طلب التصعيد',
                    format('تم رفض طلب تصعيد التذكرة #%%s', 
                        (SELECT ticket_number FROM %I.tickets WHERE id = v_request.ticket_id)),
                    'normal',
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

    -- ========================================================
    -- 4. Get Pending Escalation Requests (for Manager dashboard)
    -- ========================================================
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

            SELECT jsonb_agg(
                jsonb_build_object(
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
                )
            )
            INTO v_result
            FROM %I.pending_escalation_requests per
            JOIN %I.tickets t ON t.id = per.ticket_id
            JOIN %I.teams ft ON ft.id = per.from_team_id
            JOIN %I.teams tt ON tt.id = per.to_team_id
            JOIN %I.users u ON u.id = per.requested_by
            WHERE per.status = 'pending'
              AND (v_user_role = 'system_admin' OR ft.manager_id = v_user_id)
            ORDER BY per.requested_at DESC;

            RETURN jsonb_build_object(
                'success', true,
                'requests', COALESCE(v_result, '[]'::jsonb),
                'count', COALESCE(jsonb_array_length(v_result), 0)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 5. Auto-assign on Receive Trigger
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.auto_assign_escalated_ticket()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_team_settings JSONB;
            v_available_agent UUID;
        BEGIN
            -- Only trigger on escalation (team_id change with is_escalated = true)
            IF NEW.is_escalated = true AND 
               NEW.team_id IS DISTINCT FROM OLD.team_id AND
               NEW.assignee_id IS NULL THEN
                
                -- Get team settings
                SELECT escalation_settings INTO v_team_settings
                FROM %I.teams WHERE id = NEW.team_id;

                -- Check if auto-assign is enabled
                IF COALESCE((v_team_settings->>'auto_assign_on_receive')::BOOLEAN, false) THEN
                    -- Find available agent with least tickets
                    SELECT u.id INTO v_available_agent
                    FROM %I.users u
                    LEFT JOIN %I.tickets t ON t.assignee_id = u.id 
                        AND t.status NOT IN ('resolved', 'closed')
                    WHERE u.team_id = NEW.team_id
                      AND u.is_active = true
                      AND u.role = 'support_agent'
                    GROUP BY u.id
                    ORDER BY COUNT(t.id) ASC
                    LIMIT 1;

                    IF v_available_agent IS NOT NULL THEN
                        NEW.assignee_id := v_available_agent;
                        NEW.status := 'in_progress';
                        
                        -- Notify the assigned agent
                        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                        VALUES (
                            v_available_agent,
                            'ticket_auto_assigned',
                            'تذكرة مصعدة معينة لك',
                            format('تم تعيين التذكرة المصعدة #%%s لك تلقائياً', NEW.ticket_number),
                            'high',
                            jsonb_build_object(
                                'ticket_id', NEW.id,
                                'ticket_number', NEW.ticket_number,
                                'auto_assigned', true
                            )
                        );
                    END IF;
                END IF;
            END IF;

            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Drop existing trigger if any
    EXECUTE format(
        'DROP TRIGGER IF EXISTS tr_auto_assign_escalated ON %I.tickets',
        schema_name
    );

    -- Create trigger (fires AFTER the SLA reset trigger)
    EXECUTE format($inner$
        CREATE TRIGGER tr_auto_assign_escalated
            BEFORE UPDATE ON %I.tickets
            FOR EACH ROW
            WHEN (NEW.is_escalated = true)
            EXECUTE FUNCTION %I.auto_assign_escalated_ticket()
    $inner$, schema_name, schema_name);

    RAISE NOTICE 'Created auto-assign trigger for schema %', schema_name;

    -- ========================================================
    -- Grant execute permissions
    -- ========================================================
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.request_escalation(UUID, UUID, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.process_escalation_request(UUID, VARCHAR, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_pending_escalation_requests() TO authenticated', schema_name);

END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Apply to all tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Applying optional escalation features to: %', tenant_record.schema_name;
        PERFORM create_optional_escalation_features_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- Apply to templates
-- ============================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'tenant_template') THEN
        RAISE NOTICE 'Applying optional escalation features to tenant_template';
        PERFORM create_optional_escalation_features_for_schema('tenant_template');
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'test_tenant') THEN
        RAISE NOTICE 'Applying optional escalation features to test_tenant';
        PERFORM create_optional_escalation_features_for_schema('test_tenant');
    END IF;
END $$;

-- ============================================================
-- Add notification types to CHECK constraint
-- ============================================================

CREATE OR REPLACE FUNCTION update_notifications_type_check_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Drop the existing constraint
    EXECUTE format('ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check', schema_name);
    
    -- Add updated constraint with new types
    EXECUTE format($constraint$
        ALTER TABLE %I.notifications ADD CONSTRAINT notifications_type_check CHECK (
            type::text = ANY (ARRAY[
                'ticket_created'::character varying,
                'ticket_assigned'::character varying,
                'ticket_updated'::character varying,
                'ticket_status_changed'::character varying,
                'message_received'::character varying,
                'sla_breach'::character varying,
                'sla_warning'::character varying,
                'response_sla_breach'::character varying,
                'response_sla_warning'::character varying,
                'resolution_sla_breach'::character varying,
                'resolution_sla_warning'::character varying,
                'resolution_sla_critical'::character varying,
                'extension_requested'::character varying,
                'extension_approved'::character varying,
                'extension_rejected'::character varying,
                'team_assignment'::character varying,
                'priority_changed'::character varying,
                'ticket_escalated'::character varying,
                'escalation_received'::character varying,
                'manager_review_requested'::character varying,
                'escalation_cancelled'::character varying,
                'mention'::character varying,
                'escalation'::character varying,
                'system'::character varying,
                -- New types for manager approval workflow
                'escalation_approval_required'::character varying,
                'escalation_approved'::character varying,
                'escalation_rejected'::character varying,
                'ticket_auto_assigned'::character varying
            ]::text[])
        )
    $constraint$, schema_name);
    
    RAISE NOTICE 'Updated notifications type constraint for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        PERFORM update_notifications_type_check_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- Apply to templates
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'tenant_template') THEN
        PERFORM update_notifications_type_check_for_schema('tenant_template');
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'test_tenant') THEN
        PERFORM update_notifications_type_check_for_schema('test_tenant');
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_hotel') THEN
        PERFORM update_notifications_type_check_for_schema('template_hotel');
    END IF;
END $$;

-- ============================================================
-- Summary
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'OPTIONAL ESCALATION ENHANCEMENTS COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Features added:';
    RAISE NOTICE '  1. pending_escalation_requests table';
    RAISE NOTICE '  2. request_escalation() - creates pending request if approval required';
    RAISE NOTICE '  3. process_escalation_request() - approve/reject by manager';
    RAISE NOTICE '  4. get_pending_escalation_requests() - manager dashboard';
    RAISE NOTICE '  5. Auto-assign on receive trigger';
    RAISE NOTICE '=====================================================';
END $$;
