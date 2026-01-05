-- ============================================================
-- Migration: 20260105000004_fix_escalate_ticket_assignee_column.sql
-- Purpose: Fix column name from 'assigned_to' to 'assignee_id' in escalate_ticket
-- ============================================================
-- 
-- ROOT CAUSE ANALYSIS:
-- The migrations 20260105000002 and 20260105000003 incorrectly used 'assigned_to'
-- instead of 'assignee_id' in the escalate_ticket function. The actual column
-- name in the tickets table is 'assignee_id' (verified in multiple migrations).
--
-- This causes the error:
-- "record v_ticket has no field assigned_to" (PostgreSQL error code 42703)
--
-- AFFECTED LOCATIONS (in the escalate_ticket function):
-- 1. Line checking if agent is assigned: v_ticket.assigned_to != v_user_id
--    SHOULD BE: v_ticket.assignee_id != v_user_id
-- 2. UPDATE statement: assigned_to = NULL
--    SHOULD BE: assignee_id = NULL
--
-- DEPENDENCIES:
-- - process_escalation_request RPC calls escalate_ticket (confirmed)
-- - Frontend calls process_escalation_request via /api/manager/pending-escalations/[id]
-- - This fix only corrects the column name, no functionality change
-- ============================================================

CREATE OR REPLACE FUNCTION fix_escalate_ticket_column_for_schema(schema_name TEXT)
RETURNS void AS $$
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
            -- FIXED: Use assignee_id instead of assigned_to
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
            v_team_max_escalations := (v_source_team.escalation_settings->>'max_escalations_per_ticket')::integer;
            v_team_cooldown_minutes := (v_source_team.escalation_settings->>'escalation_cooldown_minutes')::integer;
            
            v_max_escalations := COALESCE(v_team_max_escalations, v_global_settings.max_escalations_per_ticket, 3);
            -- Convert global hours to minutes if team doesn't have minutes set
            v_cooldown_minutes := COALESCE(v_team_cooldown_minutes, v_global_settings.escalation_cooldown_hours * 60, 60);

            -- Check max escalations limit
            IF COALESCE(v_ticket.escalation_count, 0) >= v_max_escalations THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', format('Maximum escalations (%%s) reached for this ticket', v_max_escalations)
                );
            END IF;

            -- Check cooldown period (now in minutes)
            IF v_ticket.escalated_at IS NOT NULL AND v_cooldown_minutes > 0 THEN
                v_minutes_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 60;
                
                IF v_minutes_since_last_escalation < v_cooldown_minutes THEN
                    RETURN jsonb_build_object(
                        'success', false,
                        'error', format('Escalation cooldown active. Please wait %%s more minutes.',
                            CEIL(v_cooldown_minutes - v_minutes_since_last_escalation)::INTEGER)
                    );
                END IF;
            END IF;

            -- Check if source team allows agent escalation
            IF v_user_role = 'support_agent' THEN
                v_escalation_allowed := COALESCE(
                    (v_source_team.escalation_settings->>'allow_agent_escalation')::boolean,
                    true
                );
                
                IF NOT v_escalation_allowed THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Agent escalation is not allowed for this team');
                END IF;
            END IF;

            -- Get allowed targets from admin matrix
            v_allowed_targets := ARRAY(
                SELECT jsonb_array_elements_text(
                    v_global_settings.allowed_escalation_matrix->v_source_team.id::text
                )::UUID
            );

            -- Get allowed targets from manager settings
            v_manager_targets := ARRAY(
                SELECT jsonb_array_elements_text(
                    COALESCE(v_source_team.escalation_settings->'allowed_target_teams', '[]'::jsonb)
                )::UUID
            );

            -- Target must be in both admin and manager allowed lists (intersection)
            IF NOT (p_target_team_id = ANY(v_allowed_targets) AND p_target_team_id = ANY(v_manager_targets)) THEN
                -- If manager hasn't set targets, use admin matrix only
                IF array_length(v_manager_targets, 1) IS NULL OR array_length(v_manager_targets, 1) = 0 THEN
                    IF NOT (p_target_team_id = ANY(v_allowed_targets)) THEN
                        RETURN jsonb_build_object('success', false, 'error', 'Target team is not allowed for escalation');
                    END IF;
                ELSE
                    RETURN jsonb_build_object('success', false, 'error', 'Target team is not allowed for escalation');
                END IF;
            END IF;

            -- Get target team details
            SELECT * INTO v_target_team
            FROM %I.teams
            WHERE id = p_target_team_id;

            IF v_target_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not found');
            END IF;

            -- Check if reason is required
            IF v_global_settings.require_escalation_reason AND (p_reason IS NULL OR TRIM(p_reason) = '') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Escalation reason is required');
            END IF;

            -- Cancel any pending SLA extensions
            UPDATE %I.sla_extension_requests
            SET status = 'cancelled',
                reviewed_by = v_user_id,
                reviewed_at = NOW(),
                rejection_reason = 'Cancelled due to ticket escalation'
            WHERE ticket_id = p_ticket_id
            AND status = 'pending';

            -- Calculate new escalation count
            v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- Update the ticket
            -- FIXED: Use assignee_id instead of assigned_to
            UPDATE %I.tickets
            SET 
                team_id = p_target_team_id,
                assignee_id = NULL,
                escalated_from_team_id = v_ticket.team_id,
                escalated_by_user_id = v_user_id,
                escalation_count = v_new_escalation_count,
                escalated_at = NOW(),
                needs_manager_review = false,
                sla_status = 'on_track',
                response_due_at = NOW() + (
                    SELECT COALESCE(p.first_response_time_hours, 24) * INTERVAL '1 hour'
                    FROM %I.ticket_priorities p
                    WHERE p.id = v_ticket.priority_id
                ),
                resolution_due_at = NOW() + (
                    SELECT COALESCE(p.resolution_time_hours, 72) * INTERVAL '1 hour'
                    FROM %I.ticket_priorities p
                    WHERE p.id = v_ticket.priority_id
                ),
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
                ticket_number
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
                v_ticket.ticket_number
            )
            RETURNING id INTO v_history_id;

            -- Create notification for target team manager
            IF v_target_team.manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (
                    user_id,
                    type,
                    title,
                    message,
                    related_ticket_id,
                    metadata
                )
                VALUES (
                    v_target_team.manager_id,
                    'escalation_received',
                    'تم تصعيد تذكرة إلى فريقك',
                    format('تم تصعيد التذكرة #%%s إلى فريق %%s', v_ticket.ticket_number, v_target_team.name),
                    p_ticket_id,
                    jsonb_build_object(
                        'from_team_id', v_ticket.team_id,
                        'from_team_name', v_source_team.name,
                        'escalation_number', v_new_escalation_count
                    )
                );
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'Ticket escalated successfully',
                'escalation_history_id', v_history_id,
                'new_team_id', p_target_team_id,
                'new_team_name', v_target_team.name,
                'escalation_number', v_new_escalation_count
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.escalate_ticket(UUID, UUID, TEXT) TO authenticated', schema_name);

    RAISE NOTICE 'Fixed escalate_ticket assignee_id column for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Apply to all active tenant schemas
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
            PERFORM fix_escalate_ticket_column_for_schema(tenant_record.schema_name);
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed for schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Migration complete. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- Apply to template schemas
-- ============================================================

DO $$
DECLARE
    template_schemas TEXT[] := ARRAY[
        'template_hotel', 'template_hospital', 'template_software',
        'template_education', 'template_retail', 'template_realestate',
        'template_manufacturing', 'template_finance'
    ];
    schema_name TEXT;
BEGIN
    FOREACH schema_name IN ARRAY template_schemas
    LOOP
        BEGIN
            PERFORM fix_escalate_ticket_column_for_schema(schema_name);
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Template schema % may not exist: %', schema_name, SQLERRM;
        END;
    END LOOP;
END $$;

-- ============================================================
-- Cleanup and documentation
-- ============================================================

COMMENT ON FUNCTION fix_escalate_ticket_column_for_schema(TEXT) IS 
'Fixes the escalate_ticket function to use correct column name assignee_id instead of assigned_to. 
This corrects an error introduced in migrations 20260105000002 and 20260105000003.';

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'MIGRATION COMPLETE: assignee_id column fixed';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'The escalate_ticket function now correctly uses:';
    RAISE NOTICE '  - v_ticket.assignee_id (was: v_ticket.assigned_to)';
    RAISE NOTICE '  - assignee_id = NULL (was: assigned_to = NULL)';
    RAISE NOTICE '============================================';
END $$;
