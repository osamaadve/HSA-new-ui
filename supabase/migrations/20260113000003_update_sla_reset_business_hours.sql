-- ============================================================
-- Migration: 20260113000003_update_sla_reset_business_hours.sql
-- Purpose: Update SLA reset trigger to use business hours calculation
-- ============================================================
-- Changes:
-- 1. Updates reset_sla_on_reassignment trigger to use calculate_business_hours_deadline
-- 2. Updates reset_ticket_sla RPC to use business hours
-- ============================================================

-- ============================================================
-- PART 1: Update SLA reset trigger function for each schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_sla_reset_trigger_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the reset function with business hours support
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.reset_sla_on_reassignment()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
            v_has_extension_table BOOLEAN;
            v_response_due TIMESTAMPTZ;
            v_resolution_due TIMESTAMPTZ;
        BEGIN
            -- Only trigger on reassignment of active tickets
            IF NEW.status NOT IN ('resolved', 'solved', 'closed') THEN
                -- Check if assignee or team changed
                IF (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id)
                   OR (OLD.team_id IS DISTINCT FROM NEW.team_id) THEN

                    -- Get priority SLA hours
                    SELECT response_time_hours, resolution_time_hours
                    INTO v_response_hours, v_resolution_hours
                    FROM %I.ticket_priorities
                    WHERE id = NEW.priority_id;

                    -- Fallback to defaults if priority not found
                    v_response_hours := COALESCE(v_response_hours, 4);
                    v_resolution_hours := COALESCE(v_resolution_hours, 24);

                    -- Calculate new deadlines using BUSINESS HOURS
                    v_response_due := public.calculate_business_hours_deadline(NOW(), v_response_hours, %L);
                    v_resolution_due := public.calculate_business_hours_deadline(NOW(), v_resolution_hours, %L);

                    -- Reset Response SLA (only if not yet responded)
                    IF NEW.first_response_at IS NULL THEN
                        NEW.response_due_at := v_response_due;
                    END IF;

                    -- Always reset Resolution SLA
                    NEW.resolution_due_at := v_resolution_due;
                    NEW.sla_deadline := NEW.resolution_due_at;

                    -- Clear legacy escalation state (fresh start for new team/agent)
                    -- Note: We don't clear escalated_from_team_id as it tracks history
                    NEW.is_escalated := false;
                    NEW.escalation_reason := NULL;
                    NEW.escalated_at := NULL;

                    -- Clear manager review if team changed
                    IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
                        NEW.needs_manager_review := false;
                        NEW.manager_review_reason := NULL;
                        NEW.manager_review_requested_at := NULL;
                        NEW.manager_review_requested_by := NULL;
                        
                        -- Cancel pending SLA extension requests if table exists
                        SELECT EXISTS (
                            SELECT 1 FROM information_schema.tables 
                            WHERE table_schema = %L 
                            AND table_name = 'sla_extension_requests'
                        ) INTO v_has_extension_table;
                        
                        IF v_has_extension_table THEN
                            UPDATE %I.sla_extension_requests
                            SET
                                status = 'cancelled',
                                review_notes = 'Automatically cancelled due to team reassignment',
                                reviewed_at = NOW()
                            WHERE
                                ticket_id = NEW.id
                                AND status = 'pending';
                        END IF;
                    END IF;
                END IF;
            END IF;

            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Drop existing trigger if any
    EXECUTE format(
        'DROP TRIGGER IF EXISTS tr_reset_sla_on_reassignment ON %I.tickets',
        schema_name
    );

    -- Create the trigger with WHEN clause for efficiency
    EXECUTE format($inner$
        CREATE TRIGGER tr_reset_sla_on_reassignment
            BEFORE UPDATE ON %I.tickets
            FOR EACH ROW
            WHEN (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id
                  OR OLD.team_id IS DISTINCT FROM NEW.team_id)
            EXECUTE FUNCTION %I.reset_sla_on_reassignment()
    $inner$, schema_name, schema_name);
    
    RAISE NOTICE 'Updated SLA reset trigger for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Update reset_ticket_sla RPC to use business hours
-- ============================================================

CREATE OR REPLACE FUNCTION reset_ticket_sla(
    p_schema_name TEXT,
    p_ticket_id UUID,
    p_reset_response BOOLEAN DEFAULT true,
    p_reset_resolution BOOLEAN DEFAULT true,
    p_reason TEXT DEFAULT 'Manual SLA reset'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ticket RECORD;
    v_old_response_due TIMESTAMPTZ;
    v_old_resolution_due TIMESTAMPTZ;
    v_new_response_due TIMESTAMPTZ;
    v_new_resolution_due TIMESTAMPTZ;
    v_response_hours INTEGER;
    v_resolution_hours INTEGER;
    v_caller_id UUID;
    v_caller_role TEXT;
BEGIN
    -- Get caller info
    v_caller_id := auth.uid();
    
    -- Get caller role from tenant users
    EXECUTE format('SELECT role FROM %I.users WHERE id = $1', p_schema_name)
    INTO v_caller_role USING v_caller_id;
    
    -- Only managers and admins can reset SLA
    IF v_caller_role NOT IN ('system_admin', 'support_manager') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only managers can reset SLA.');
    END IF;

    -- Get ticket with priority info
    EXECUTE format('
        SELECT t.id, t.status, t.first_response_at, 
               t.response_due_at, t.resolution_due_at,
               p.response_time_hours, p.resolution_time_hours
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        WHERE t.id = $1
    ', p_schema_name, p_schema_name)
    INTO v_ticket USING p_ticket_id;
    
    IF v_ticket IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
    END IF;
    
    IF v_ticket.status IN ('resolved', 'solved', 'closed') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot reset SLA on resolved/closed tickets');
    END IF;
    
    -- Store old values
    v_old_response_due := v_ticket.response_due_at;
    v_old_resolution_due := v_ticket.resolution_due_at;
    
    -- Get hours (with fallback)
    v_response_hours := COALESCE(v_ticket.response_time_hours, 4);
    v_resolution_hours := COALESCE(v_ticket.resolution_time_hours, 24);
    
    -- Calculate new deadlines using BUSINESS HOURS
    IF p_reset_response AND v_ticket.first_response_at IS NULL THEN
        v_new_response_due := public.calculate_business_hours_deadline(NOW(), v_response_hours, p_schema_name);
    ELSE
        v_new_response_due := v_old_response_due;
    END IF;
    
    IF p_reset_resolution THEN
        v_new_resolution_due := public.calculate_business_hours_deadline(NOW(), v_resolution_hours, p_schema_name);
    ELSE
        v_new_resolution_due := v_old_resolution_due;
    END IF;
    
    -- Update ticket
    EXECUTE format('
        UPDATE %I.tickets SET
            response_due_at = CASE WHEN $1 AND first_response_at IS NULL THEN $2 ELSE response_due_at END,
            resolution_due_at = CASE WHEN $3 THEN $4 ELSE resolution_due_at END,
            sla_deadline = CASE WHEN $3 THEN $4 ELSE sla_deadline END,
            is_escalated = false,
            escalation_reason = NULL,
            escalated_at = NULL,
            updated_at = NOW()
        WHERE id = $5
    ', p_schema_name)
    USING p_reset_response, v_new_response_due, p_reset_resolution, v_new_resolution_due, p_ticket_id;
    
    -- Log to audit
    INSERT INTO public.audit_logs (tenant_id, user_id, action, table_name, record_id, changes)
    SELECT 
        t.id,
        v_caller_id,
        'RESET_SLA',
        'tickets',
        p_ticket_id,
        jsonb_build_object(
            'reason', p_reason,
            'reset_response', p_reset_response,
            'reset_resolution', p_reset_resolution,
            'previous', jsonb_build_object(
                'response_due_at', v_old_response_due,
                'resolution_due_at', v_old_resolution_due
            ),
            'new', jsonb_build_object(
                'response_due_at', v_new_response_due,
                'resolution_due_at', v_new_resolution_due
            ),
            'business_hours_calculation', true
        )
    FROM public.tenants t
    WHERE t.schema_name = p_schema_name;
    
    RETURN jsonb_build_object(
        'success', true,
        'message', 'SLA reset successfully using business hours',
        'previous', jsonb_build_object(
            'response_due_at', v_old_response_due,
            'resolution_due_at', v_old_resolution_due
        ),
        'new', jsonb_build_object(
            'response_due_at', v_new_response_due,
            'resolution_due_at', v_new_resolution_due
        )
    );
END;
$$;

GRANT EXECUTE ON FUNCTION reset_ticket_sla(TEXT, UUID, BOOLEAN, BOOLEAN, TEXT) TO authenticated;

COMMENT ON FUNCTION reset_ticket_sla IS 
'Manually reset SLA deadlines for a ticket.
Uses business hours calculation from tenant business_settings.
Only system_admin and support_manager can call this function.';

-- ============================================================
-- PART 3: Apply updated trigger to all template schemas
-- ============================================================

SELECT create_sla_reset_trigger_for_schema('template_hotel');
SELECT create_sla_reset_trigger_for_schema('template_hospital');
SELECT create_sla_reset_trigger_for_schema('template_software');
SELECT create_sla_reset_trigger_for_schema('template_education');
SELECT create_sla_reset_trigger_for_schema('template_retail');
SELECT create_sla_reset_trigger_for_schema('template_realestate');
SELECT create_sla_reset_trigger_for_schema('template_manufacturing');
SELECT create_sla_reset_trigger_for_schema('template_finance');

-- ============================================================
-- PART 4: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM create_sla_reset_trigger_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA RESET UPDATED WITH BUSINESS HOURS';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated:';
    RAISE NOTICE '  - tr_reset_sla_on_reassignment trigger';
    RAISE NOTICE '  - reset_ticket_sla RPC function';
    RAISE NOTICE '';
    RAISE NOTICE 'Both now use calculate_business_hours_deadline()';
    RAISE NOTICE 'Respects working_hours, holidays, timezone';
    RAISE NOTICE '=====================================================';
END $$;
