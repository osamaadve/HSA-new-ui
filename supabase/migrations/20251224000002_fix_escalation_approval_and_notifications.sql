-- ============================================================
-- Migration: 20251224000002_fix_escalation_approval_and_notifications.sql
-- Purpose: Fix two issues in escalation flow:
--   1. Add public wrapper for request_escalation (manager approval)
--   2. Add public wrapper for process_escalation_request
--   3. Implement notify_on_incoming_escalation in escalate_ticket
-- ============================================================

-- ============================================================
-- PART 1: Public wrapper for request_escalation
-- ============================================================

CREATE OR REPLACE FUNCTION public.request_escalation(
    tenant_id_param UUID,
    p_ticket_id UUID,
    p_target_team_id UUID,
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
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    -- Call tenant-specific function
    EXECUTE format('SELECT %I.request_escalation($1, $2, $3)', v_schema_name)
    INTO v_result
    USING p_ticket_id, p_target_team_id, p_reason;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.request_escalation(UUID, UUID, UUID, TEXT) TO authenticated;

-- ============================================================
-- PART 2: Public wrapper for process_escalation_request
-- ============================================================

CREATE OR REPLACE FUNCTION public.process_escalation_request(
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
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    -- Call tenant-specific function
    EXECUTE format('SELECT %I.process_escalation_request($1, $2, $3)', v_schema_name)
    INTO v_result
    USING p_request_id, p_action, p_notes;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_escalation_request(UUID, UUID, VARCHAR, TEXT) TO authenticated;

-- ============================================================
-- PART 3: Public wrapper for get_pending_escalation_requests
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_pending_escalation_requests(
    tenant_id_param UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants WHERE id = tenant_id_param AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    -- Call tenant-specific function
    EXECUTE format('SELECT %I.get_pending_escalation_requests()', v_schema_name)
    INTO v_result;

    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pending_escalation_requests(UUID) TO authenticated;

-- ============================================================
-- PART 4: Update escalate_ticket to send notifications based on settings
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_with_notifications(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Update the escalate_ticket function to include notification logic
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.send_escalation_notifications(
            p_ticket_id UUID,
            p_target_team_id UUID,
            p_ticket_number TEXT,
            p_escalated_by UUID
        )
        RETURNS void
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_team_settings JSONB;
            v_notify_targets TEXT[];
            v_manager_id UUID;
            v_agent_record RECORD;
        BEGIN
            -- Get target team settings
            SELECT escalation_settings, manager_id INTO v_team_settings, v_manager_id
            FROM %I.teams WHERE id = p_target_team_id;

            -- Get notification preferences
            IF v_team_settings IS NOT NULL AND v_team_settings ? 'notify_on_incoming_escalation' THEN
                SELECT ARRAY(
                    SELECT jsonb_array_elements_text(v_team_settings->'notify_on_incoming_escalation')
                ) INTO v_notify_targets;
            ELSE
                v_notify_targets := ARRAY['manager']; -- Default to manager only
            END IF;

            -- Notify manager if specified
            IF 'manager' = ANY(v_notify_targets) AND v_manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_manager_id,
                    'escalation_received',
                    'تذكرة مصعدة جديدة',
                    format('تم تصعيد التذكرة #%%s إلى فريقك', p_ticket_number),
                    'high',
                    jsonb_build_object(
                        'ticket_id', p_ticket_id,
                        'ticket_number', p_ticket_number,
                        'escalated_by', p_escalated_by
                    )
                );
            END IF;

            -- Notify all agents if specified
            IF 'all_agents' = ANY(v_notify_targets) THEN
                FOR v_agent_record IN
                    SELECT id FROM %I.users
                    WHERE team_id = p_target_team_id
                      AND role = 'support_agent'
                      AND is_active = true
                      AND id != v_manager_id -- Don't double-notify manager
                LOOP
                    INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                    VALUES (
                        v_agent_record.id,
                        'escalation_received',
                        'تذكرة مصعدة جديدة',
                        format('تم تصعيد التذكرة #%%s إلى فريقك', p_ticket_number),
                        'normal',
                        jsonb_build_object(
                            'ticket_id', p_ticket_id,
                            'ticket_number', p_ticket_number,
                            'escalated_by', p_escalated_by
                        )
                    );
                END LOOP;
            END IF;
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute on the helper function
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.send_escalation_notifications(UUID, UUID, TEXT, UUID) TO authenticated', schema_name);

    RAISE NOTICE 'Created send_escalation_notifications function for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all active tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM update_escalate_ticket_with_notifications(tenant_record.schema_name);
    END LOOP;
END $$;

-- Apply to template schemas
SELECT update_escalate_ticket_with_notifications('template_hotel');
SELECT update_escalate_ticket_with_notifications('template_hospital');
SELECT update_escalate_ticket_with_notifications('template_software');
SELECT update_escalate_ticket_with_notifications('template_education');
SELECT update_escalate_ticket_with_notifications('template_retail');
SELECT update_escalate_ticket_with_notifications('template_realestate');
SELECT update_escalate_ticket_with_notifications('template_manufacturing');
SELECT update_escalate_ticket_with_notifications('template_finance');

-- ============================================================
-- PART 5: Update escalate_ticket to call notification function
-- ============================================================

CREATE OR REPLACE FUNCTION add_notification_call_to_escalate_ticket(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- We need to update the escalation RPC to call the notification function
    -- after successful escalation. This is done in the escalate_ticket function.
    -- Since modifying the complex escalate_ticket function is risky, we'll use a trigger instead.
    
    -- Create a trigger that fires after ticket escalation
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.notify_on_escalation()
        RETURNS TRIGGER AS $func$
        BEGIN
            -- Only trigger when ticket is newly escalated
            IF NEW.is_escalated = true AND 
               (OLD.is_escalated IS NULL OR OLD.is_escalated = false OR
                OLD.team_id IS DISTINCT FROM NEW.team_id) THEN
                
                -- Call the notification function
                PERFORM %I.send_escalation_notifications(
                    NEW.id,
                    NEW.team_id,
                    'TKT-' || LPAD(NEW.ticket_number::TEXT, 6, '0'),
                    COALESCE(NEW.escalated_by_user_id, NEW.updated_by)
                );
            END IF;
            
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql
    $inner$, schema_name, schema_name);

    -- Drop existing trigger if any
    EXECUTE format('DROP TRIGGER IF EXISTS tr_notify_on_escalation ON %I.tickets', schema_name);

    -- Create the trigger
    EXECUTE format($inner$
        CREATE TRIGGER tr_notify_on_escalation
            AFTER UPDATE ON %I.tickets
            FOR EACH ROW
            WHEN (NEW.is_escalated = true)
            EXECUTE FUNCTION %I.notify_on_escalation()
    $inner$, schema_name, schema_name);

    RAISE NOTICE 'Created notification trigger for escalation in schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all active tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM add_notification_call_to_escalate_ticket(tenant_record.schema_name);
    END LOOP;
END $$;

-- Apply to template schemas
SELECT add_notification_call_to_escalate_ticket('template_hotel');
SELECT add_notification_call_to_escalate_ticket('template_hospital');
SELECT add_notification_call_to_escalate_ticket('template_software');
SELECT add_notification_call_to_escalate_ticket('template_education');
SELECT add_notification_call_to_escalate_ticket('template_retail');
SELECT add_notification_call_to_escalate_ticket('template_realestate');
SELECT add_notification_call_to_escalate_ticket('template_manufacturing');
SELECT add_notification_call_to_escalate_ticket('template_finance');

-- ============================================================
-- Cleanup helper functions
-- ============================================================

DROP FUNCTION IF EXISTS update_escalate_ticket_with_notifications(TEXT);
DROP FUNCTION IF EXISTS add_notification_call_to_escalate_ticket(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'ESCALATION FIXES COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  1. public.request_escalation() wrapper - manager approval';
    RAISE NOTICE '  2. public.process_escalation_request() wrapper - approve/reject';
    RAISE NOTICE '  3. public.get_pending_escalation_requests() wrapper';
    RAISE NOTICE '  4. send_escalation_notifications() helper function';
    RAISE NOTICE '  5. tr_notify_on_escalation trigger on tickets';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Now respects:';
    RAISE NOTICE '  - require_manager_approval setting';
    RAISE NOTICE '  - notify_on_incoming_escalation setting';
    RAISE NOTICE '=====================================================';
END $$;
