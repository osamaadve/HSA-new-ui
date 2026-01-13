-- ============================================================
-- Migration: 20260113000005_update_sla_triggers_business_hours.sql
-- Purpose: Update remaining SLA trigger functions to use business hours
-- ============================================================
-- This migration updates:
-- 1. set_ticket_sla_deadline trigger (INSERT trigger)
-- 2. create_sla_trigger_for_schema helper function
-- 3. calculate_sla_deadline legacy function  
-- 4. create_manual_sla_reset_for_schema helper function
-- ============================================================

-- ============================================================
-- PART 1: Update public.calculate_sla_deadline to use business hours
-- ============================================================

-- Drop old overloaded version with different argument order
DROP FUNCTION IF EXISTS calculate_sla_deadline(UUID, TEXT);

-- Create/replace with consistent argument order (schema first)
CREATE OR REPLACE FUNCTION calculate_sla_deadline(
    p_schema_name TEXT,
    p_priority_id UUID
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_response_hours INTEGER;
    v_deadline TIMESTAMPTZ;
BEGIN
    -- Fetch response_time_hours from priority
    EXECUTE format(
        'SELECT response_time_hours FROM %I.ticket_priorities WHERE id = $1',
        p_schema_name
    ) INTO v_response_hours USING p_priority_id;

    -- If no response time defined, return NULL (no SLA)
    IF v_response_hours IS NULL THEN
        RETURN NULL;
    END IF;

    -- Calculate deadline using BUSINESS HOURS
    v_deadline := public.calculate_business_hours_deadline(NOW(), v_response_hours, p_schema_name);

    RETURN v_deadline;
END;
$$;

COMMENT ON FUNCTION calculate_sla_deadline(TEXT, UUID) IS 
'Legacy SLA deadline calculator - now uses business hours from tenant business_settings.';


-- ============================================================
-- PART 2: Update create_sla_trigger_for_schema to use business hours
-- ============================================================

CREATE OR REPLACE FUNCTION create_sla_trigger_for_schema(schema_name TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    -- Create the trigger function for this schema with DUAL SLA + BUSINESS HOURS support
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
        RETURNS TRIGGER AS $trigger$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Only calculate if priority_id is set
            IF NEW.priority_id IS NOT NULL THEN
                -- Get BOTH response and resolution hours from priority
                SELECT response_time_hours, resolution_time_hours 
                INTO v_response_hours, v_resolution_hours
                FROM %I.ticket_priorities
                WHERE id = NEW.priority_id;

                -- Set Response SLA deadline using BUSINESS HOURS (only if not yet set)
                IF v_response_hours IS NOT NULL AND NEW.response_due_at IS NULL THEN
                    NEW.response_due_at := public.calculate_business_hours_deadline(NOW(), v_response_hours, %L);
                END IF;
                
                -- Set Resolution SLA deadline using BUSINESS HOURS (only if not yet set)
                IF v_resolution_hours IS NOT NULL AND NEW.resolution_due_at IS NULL THEN
                    NEW.resolution_due_at := public.calculate_business_hours_deadline(NOW(), v_resolution_hours, %L);
                END IF;
                
                -- sla_deadline defaults to resolution deadline for backward compatibility
                IF NEW.sla_deadline IS NULL THEN
                    NEW.sla_deadline := COALESCE(NEW.resolution_due_at, NEW.response_due_at);
                END IF;
            END IF;

            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql;
    $func$, schema_name, schema_name, schema_name, schema_name);

    -- Recreate the trigger
    EXECUTE format($trg$
        DROP TRIGGER IF EXISTS tr_set_sla_deadline ON %I.tickets;
        CREATE TRIGGER tr_set_sla_deadline
            BEFORE INSERT ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    $trg$, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated SLA trigger for schema: % (now uses business hours)', schema_name;
END;
$$;

-- ============================================================
-- PART 3: Update create_manual_sla_reset_for_schema to use business hours
-- ============================================================

CREATE OR REPLACE FUNCTION create_manual_sla_reset_for_schema(schema_name TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    -- Create the RPC function with BUSINESS HOURS support
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.reset_ticket_sla(
            p_ticket_id UUID,
            p_reset_response BOOLEAN DEFAULT true,
            p_reset_resolution BOOLEAN DEFAULT true,
            p_reason TEXT DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_ticket RECORD;
            v_user_id UUID;
            v_user_role VARCHAR;
            v_old_response_due TIMESTAMPTZ;
            v_old_resolution_due TIMESTAMPTZ;
            v_new_response_due TIMESTAMPTZ;
            v_new_resolution_due TIMESTAMPTZ;
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Get current user
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            -- Only managers can manually reset SLA
            IF v_user_role IS NULL OR v_user_role NOT IN ('system_admin', 'support_manager') THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', 'Only managers can reset SLA'
                );
            END IF;

            -- Get ticket with priority info
            SELECT 
                t.id,
                t.status,
                t.first_response_at,
                t.response_due_at,
                t.resolution_due_at,
                t.sla_deadline,
                COALESCE(p.response_time_hours, 4) as response_hours,
                COALESCE(p.resolution_time_hours, 24) as resolution_hours
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.ticket_priorities p ON p.id = t.priority_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Cannot reset closed/resolved tickets
            IF v_ticket.status IN ('resolved', 'closed') THEN
                RETURN jsonb_build_object(
                    'success', false, 
                    'error', 'Cannot reset SLA for resolved/closed tickets'
                );
            END IF;

            -- Store old values
            v_old_response_due := v_ticket.response_due_at;
            v_old_resolution_due := v_ticket.resolution_due_at;

            -- Calculate new values using BUSINESS HOURS
            v_new_response_due := v_old_response_due; -- Default: keep existing
            v_new_resolution_due := v_old_resolution_due;

            IF p_reset_response AND v_ticket.first_response_at IS NULL THEN
                v_new_response_due := public.calculate_business_hours_deadline(NOW(), v_ticket.response_hours, %L);
            END IF;

            IF p_reset_resolution THEN
                v_new_resolution_due := public.calculate_business_hours_deadline(NOW(), v_ticket.resolution_hours, %L);
            END IF;

            -- Update ticket
            UPDATE %I.tickets
            SET
                response_due_at = v_new_response_due,
                resolution_due_at = v_new_resolution_due,
                sla_deadline = v_new_resolution_due,
                is_escalated = false,
                escalation_reason = NULL,
                escalated_at = NULL,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- Create notification/audit log entry
            INSERT INTO %I.notifications (
                user_id,
                type,
                title,
                content,
                priority,
                data
            )
            SELECT 
                t.assignee_id,
                'system',
                'SLA Reset',
                COALESCE(p_reason, 'SLA deadlines have been reset by a manager'),
                'medium',
                jsonb_build_object(
                    'ticket_id', p_ticket_id,
                    'reset_by', v_user_id,
                    'reason', p_reason,
                    'previous_response_due', v_old_response_due,
                    'previous_resolution_due', v_old_resolution_due,
                    'new_response_due', v_new_response_due,
                    'new_resolution_due', v_new_resolution_due,
                    'business_hours_calculation', true
                )
            FROM %I.tickets t
            WHERE t.id = p_ticket_id
              AND t.assignee_id IS NOT NULL;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'SLA reset successfully using business hours',
                'previous', jsonb_build_object(
                    'response_due_at', v_old_response_due,
                    'resolution_due_at', v_old_resolution_due
                ),
                'current', jsonb_build_object(
                    'response_due_at', v_new_response_due,
                    'resolution_due_at', v_new_resolution_due
                ),
                'reset_by', v_user_id,
                'reason', p_reason
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute to authenticated users
    EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %I.reset_ticket_sla(UUID, BOOLEAN, BOOLEAN, TEXT) TO authenticated',
        schema_name
    );
    
    RAISE NOTICE 'Updated manual SLA reset for schema: % (now uses business hours)', schema_name;
END;
$$;

-- ============================================================
-- PART 4: Update update_escalate_ticket_cooldown_minutes_for_schema
-- This helper function creates escalate_ticket for new tenants
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_cooldown_minutes_for_schema(schema_name TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.escalate_ticket(
            p_ticket_id UUID,
            p_target_team_id UUID,
            p_reason TEXT DEFAULT NULL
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
            v_target_team RECORD;
            v_global_settings RECORD;
            v_escalation_allowed BOOLEAN;
            v_allowed_targets UUID[];
            v_manager_targets UUID[];
            v_cooldown_minutes INTEGER;
            v_minutes_since_last_escalation NUMERIC;
            v_new_escalation_count INTEGER;
            v_history_id UUID;
            v_max_escalations INTEGER;
            v_team_max_escalations INTEGER;
            v_team_cooldown_minutes INTEGER;
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
            v_new_response_due TIMESTAMPTZ;
            v_new_resolution_due TIMESTAMPTZ;
            v_had_pending_extension BOOLEAN;
        BEGIN
            -- Get current user info
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not authenticated');
            END IF;

            -- Only agents and managers can escalate
            IF v_user_role NOT IN ('support_agent', 'support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions to escalate');
            END IF;

            -- Get ticket details
            SELECT t.*, tm.name as team_name
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON t.team_id = tm.id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Agent can only escalate their own assigned tickets
            IF v_user_role = 'support_agent' AND v_ticket.assignee_id != v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only escalate tickets assigned to you');
            END IF;

            -- Check if ticket is in a valid status for escalation
            IF v_ticket.status IN ('closed', 'resolved', 'cancelled') THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', 'Cannot escalate tickets with status: ' || v_ticket.status
                );
            END IF;

            -- Get global settings
            SELECT * INTO v_global_settings
            FROM %I.global_escalation_settings
            LIMIT 1;

            IF v_global_settings IS NULL OR NOT v_global_settings.escalation_enabled THEN
                RETURN jsonb_build_object('success', false, 'error', 'Escalation is disabled');
            END IF;

            -- Get source team with settings
            SELECT * INTO v_source_team
            FROM %I.teams
            WHERE id = v_ticket.team_id;

            IF v_source_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Source team not found');
            END IF;

            -- Get team-level settings or fall back to global
            v_team_max_escalations := (v_source_team.escalation_settings->>''max_escalations_per_ticket'')::integer;
            v_team_cooldown_minutes := (v_source_team.escalation_settings->>''escalation_cooldown_minutes'')::integer;
            
            v_max_escalations := COALESCE(v_team_max_escalations, v_global_settings.max_escalations_per_ticket, 3);
            v_cooldown_minutes := COALESCE(v_team_cooldown_minutes, v_global_settings.escalation_cooldown_hours * 60, 60);

            -- Check max escalations limit
            IF COALESCE(v_ticket.escalation_count, 0) >= v_max_escalations THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', format('Maximum escalations (%%%%s) reached for this ticket', v_max_escalations)
                );
            END IF;

            -- Check cooldown period (in minutes)
            IF v_ticket.escalated_at IS NOT NULL AND v_cooldown_minutes > 0 THEN
                v_minutes_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 60;
                
                IF v_minutes_since_last_escalation < v_cooldown_minutes THEN
                    RETURN jsonb_build_object(
                        'success', false,
                        'error', format('Escalation cooldown active. Please wait %%%%s more minutes.',
                            CEIL(v_cooldown_minutes - v_minutes_since_last_escalation)::INTEGER)
                    );
                END IF;
            END IF;

            -- Check if source team allows agent escalation
            IF v_user_role = 'support_agent' THEN
                v_escalation_allowed := COALESCE(
                    (v_source_team.escalation_settings->>''allow_agent_escalation'')::boolean,
                    true
                );
                
                IF NOT v_escalation_allowed THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Agent escalation is not allowed for this team');
                END IF;
            END IF;

            -- Get allowed targets from admin matrix
            v_allowed_targets := ARRAY(
                SELECT jsonb_array_elements_text(path->''to'')::UUID
                FROM jsonb_array_elements(
                    COALESCE(v_global_settings.allowed_escalation_matrix->''allowed_paths'', ''[]''::jsonb)
                ) AS path
                WHERE (path->>''from'')::UUID = v_source_team.id
            );

            -- Get allowed targets from manager settings
            v_manager_targets := ARRAY(
                SELECT jsonb_array_elements_text(
                    COALESCE(v_source_team.escalation_settings->''allowed_target_teams'', ''[]''::jsonb)
                )::UUID
            );

            -- Check target is in both lists (unless arrays are empty which means "all")
            IF array_length(v_allowed_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_allowed_targets) THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not in admin-allowed list');
            END IF;

            IF array_length(v_manager_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_manager_targets) THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not in manager-allowed list');
            END IF;

            -- Get target team
            SELECT * INTO v_target_team
            FROM %I.teams
            WHERE id = p_target_team_id AND is_active = true;

            IF v_target_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not found or inactive');
            END IF;

            -- Check if target team is the same as source
            IF p_target_team_id = v_ticket.team_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to the same team');
            END IF;

            -- Check if there are pending extensions to cancel
            SELECT EXISTS (
                SELECT 1 FROM %I.sla_extension_requests
                WHERE ticket_id = p_ticket_id AND status = ''pending''
            ) INTO v_had_pending_extension;

            -- Cancel any pending SLA extensions for this ticket
            UPDATE %I.sla_extension_requests
            SET 
                status = ''cancelled'',
                reviewed_at = NOW(),
                review_notes = ''Cancelled due to ticket escalation''
            WHERE ticket_id = p_ticket_id
            AND status = ''pending'';

            -- Get priority hours for SLA calculation
            SELECT response_time_hours, COALESCE(resolution_time_hours, 72)
            INTO v_response_hours, v_resolution_hours
            FROM %I.ticket_priorities
            WHERE id = v_ticket.priority_id;
            
            v_response_hours := COALESCE(v_response_hours, 24);
            v_resolution_hours := COALESCE(v_resolution_hours, 72);

            -- Calculate new SLA deadlines using BUSINESS HOURS
            v_new_response_due := public.calculate_business_hours_deadline(NOW(), v_response_hours, %L);
            v_new_resolution_due := public.calculate_business_hours_deadline(NOW(), v_resolution_hours, %L);

            -- Calculate new escalation count
            v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- Update the ticket with BUSINESS HOURS deadlines
            UPDATE %I.tickets
            SET 
                status = ''open'',
                team_id = p_target_team_id,
                assignee_id = NULL,
                escalated_from_team_id = v_ticket.team_id,
                escalated_by_user_id = v_user_id,
                escalation_count = v_new_escalation_count,
                escalated_at = NOW(),
                is_escalated = true,
                escalation_reason = p_reason,
                needs_manager_review = false,
                response_due_at = v_new_response_due,
                resolution_due_at = v_new_resolution_due,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- Record in escalation history
            INSERT INTO %I.ticket_escalation_history (
                ticket_id,
                from_team_id,
                to_team_id,
                escalated_by,
                reason,
                escalation_number,
                from_team_name,
                to_team_name,
                escalated_by_name,
                previous_response_due_at,
                previous_resolution_due_at,
                new_response_due_at,
                new_resolution_due_at,
                was_pending_extension_cancelled
            )
            VALUES (
                p_ticket_id,
                v_ticket.team_id,
                p_target_team_id,
                v_user_id,
                p_reason,
                v_new_escalation_count,
                v_source_team.name,
                v_target_team.name,
                (SELECT full_name FROM %I.users WHERE id = v_user_id),
                v_ticket.response_due_at,
                v_ticket.resolution_due_at,
                v_new_response_due,
                v_new_resolution_due,
                v_had_pending_extension
            )
            RETURNING id INTO v_history_id;

            -- Create notification for target team manager
            IF v_target_team.manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (
                    user_id,
                    type,
                    title,
                    content,
                    priority,
                    data
                )
                VALUES (
                    v_target_team.manager_id,
                    ''escalation_received'',
                    ''تم تصعيد تذكرة إلى فريقك'',
                    format(''تم تصعيد التذكرة #%%%%s إلى فريق %%%%s'', v_ticket.ticket_number, v_target_team.name),
                    ''high'',
                    jsonb_build_object(
                        ''ticket_id'', p_ticket_id,
                        ''from_team_id'', v_ticket.team_id,
                        ''from_team_name'', v_source_team.name,
                        ''escalation_number'', v_new_escalation_count
                    )
                );
            END IF;

            RETURN jsonb_build_object(
                ''success'', true,
                ''message'', ''Ticket escalated successfully'',
                ''escalation_history_id'', v_history_id,
                ''new_team_id'', p_target_team_id,
                ''new_team_name'', v_target_team.name,
                ''escalation_number'', v_new_escalation_count,
                ''new_status'', ''open''
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.escalate_ticket(UUID, UUID, TEXT) TO authenticated', schema_name);

    RAISE NOTICE 'Updated escalate_ticket with business hours for schema: %', schema_name;
END;
$$;

COMMENT ON FUNCTION update_escalate_ticket_cooldown_minutes_for_schema IS
'Creates/updates escalate_ticket function for a tenant schema with business hours SLA support.';

-- ============================================================
-- PART 5: Apply updated trigger to all template schemas
-- ============================================================


SELECT create_sla_trigger_for_schema('template_hotel');
SELECT create_sla_trigger_for_schema('template_hospital');
SELECT create_sla_trigger_for_schema('template_software');
SELECT create_sla_trigger_for_schema('template_education');
SELECT create_sla_trigger_for_schema('template_retail');
SELECT create_sla_trigger_for_schema('template_realestate');
SELECT create_sla_trigger_for_schema('template_manufacturing');
SELECT create_sla_trigger_for_schema('template_finance');

-- ============================================================
-- PART 6: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
    success_count INTEGER := 0;
    error_count INTEGER := 0;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        BEGIN
            -- Update set_ticket_sla_deadline trigger
            PERFORM create_sla_trigger_for_schema(tenant_record.schema_name);
            
            -- Update reset_ticket_sla function
            PERFORM create_manual_sla_reset_for_schema(tenant_record.schema_name);
            
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed to update schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'SLA triggers updated. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA TRIGGERS UPDATED WITH BUSINESS HOURS';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated functions:';
    RAISE NOTICE '  - calculate_sla_deadline (public)';
    RAISE NOTICE '  - create_sla_trigger_for_schema (public)';
    RAISE NOTICE '  - create_manual_sla_reset_for_schema (public)';
    RAISE NOTICE '  - update_escalate_ticket_cooldown_minutes_for_schema (public)';
    RAISE NOTICE '  - set_ticket_sla_deadline (tenant trigger)';
    RAISE NOTICE '  - reset_ticket_sla (tenant RPC)';
    RAISE NOTICE '';
    RAISE NOTICE 'All SLA calculations now respect:';
    RAISE NOTICE '  - working_hours (per-day configuration)';
    RAISE NOTICE '  - holidays (date array with names)';
    RAISE NOTICE '  - timezone (tenant-specific)';
    RAISE NOTICE '=====================================================';
END $$;
