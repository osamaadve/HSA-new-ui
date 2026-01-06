-- ============================================================
-- Migration: 20251221000005_sla_reset_on_reassignment.sql
-- Purpose: SLA reset trigger on assignee/team change
-- Tasks: 2.1, 2.3
-- ============================================================

-- ============================================================
-- PART 1: Helper function to create SLA reset trigger for a schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_sla_reset_trigger_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the reset function
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.reset_sla_on_reassignment()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
            v_has_extension_table BOOLEAN;
        BEGIN
            -- Only trigger on reassignment of active tickets
            IF NEW.status NOT IN ('resolved', 'closed') THEN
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

                    -- Reset Response SLA (only if not yet responded)
                    IF NEW.first_response_at IS NULL THEN
                        NEW.response_due_at := NOW() + (v_response_hours || ' hours')::INTERVAL;
                    END IF;

                    -- Always reset Resolution SLA
                    NEW.resolution_due_at := NOW() + (v_resolution_hours || ' hours')::INTERVAL;
                    NEW.sla_deadline := NEW.resolution_due_at;

                    -- Clear legacy escalation state (fresh start for new team/agent)
                    -- Note: We don't clear escalated_from_team_id as it tracks history
                    NEW.is_escalated := false;
                    NEW.escalation_reason := NULL;
                    NEW.escalated_at := NULL;

                    -- Clear manager review if team changed (Task 2.3 integrated)
                    IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
                        NEW.needs_manager_review := false;
                        NEW.manager_review_reason := NULL;
                        NEW.manager_review_requested_at := NULL;
                        NEW.manager_review_requested_by := NULL;
                        
                        -- Cancel pending SLA extension requests if table exists
                        -- Check if sla_extension_requests table exists
                        SELECT EXISTS (
                            SELECT 1 FROM information_schema.tables 
                            WHERE table_schema = %L 
                            AND table_name = 'sla_extension_requests'
                        ) INTO v_has_extension_table;
                        
                        IF v_has_extension_table THEN
                            UPDATE %I.sla_extension_requests
                            SET
                                status = 'cancelled',
                                review_notes = 'Automatically cancelled due to team escalation',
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
    $inner$, schema_name, schema_name, schema_name, schema_name);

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
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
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
-- PART 3: Apply to all active tenant schemas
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
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_sla_reset_trigger_for_schema(TEXT) IS 
    'Creates SLA reset trigger for a schema. Resets SLA on assignee/team change and cancels pending extensions.';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASKS 2.1, 2.3 COMPLETE: SLA reset trigger created';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Trigger: tr_reset_sla_on_reassignment';
    RAISE NOTICE 'Fires on: assignee_id or team_id change';
    RAISE NOTICE 'Actions:';
    RAISE NOTICE '  - Reset response_due_at (if first_response_at IS NULL)';
    RAISE NOTICE '  - Reset resolution_due_at and sla_deadline';
    RAISE NOTICE '  - Clear escalation flags';
    RAISE NOTICE '  - Clear manager review on team change';
    RAISE NOTICE '  - Cancel pending SLA extensions on team change';
    RAISE NOTICE '=====================================================';
END $$;
