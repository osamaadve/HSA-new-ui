-- ============================================================
-- Migration: 20260105000002_add_team_escalation_limits.sql
-- Purpose: Add team-level escalation limits (max_escalations, cooldown)
-- Allows managers to customize escalation settings per team
-- ============================================================

-- ============================================================
-- PART 1: Update team escalation settings RPC to handle new fields
-- ============================================================

-- Update the update_team_escalation_settings function to support new fields
CREATE OR REPLACE FUNCTION create_team_escalation_limits_functions_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Update update_team_escalation_settings to handle new fields
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.update_team_escalation_settings(
            p_team_id UUID,
            p_settings JSONB
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_team_manager_id UUID;
            v_current_settings JSONB;
            v_new_settings JSONB;
        BEGIN
            -- Get user info
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- Get team manager
            SELECT manager_id INTO v_team_manager_id
            FROM %I.teams
            WHERE id = p_team_id;

            IF v_team_manager_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Team not found');
            END IF;

            -- Check permissions: must be manager of the team or system_admin
            IF v_user_role != 'system_admin' AND v_user_id != v_team_manager_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only update settings for teams you manage');
            END IF;

            -- Get current settings
            SELECT COALESCE(escalation_settings, '{}'::jsonb) INTO v_current_settings
            FROM %I.teams
            WHERE id = p_team_id;

            -- Build new settings
            v_new_settings := v_current_settings;

            -- Update allowed fields
            IF p_settings ? 'allow_agent_escalation' THEN
                v_new_settings := v_new_settings || jsonb_build_object('allow_agent_escalation', (p_settings->>'allow_agent_escalation')::boolean);
            END IF;

            IF p_settings ? 'allowed_target_teams' THEN
                v_new_settings := v_new_settings || jsonb_build_object('allowed_target_teams', p_settings->'allowed_target_teams');
            END IF;

            IF p_settings ? 'require_manager_approval' THEN
                v_new_settings := v_new_settings || jsonb_build_object('require_manager_approval', (p_settings->>'require_manager_approval')::boolean);
            END IF;

            IF p_settings ? 'auto_assign_on_receive' THEN
                v_new_settings := v_new_settings || jsonb_build_object('auto_assign_on_receive', (p_settings->>'auto_assign_on_receive')::boolean);
            END IF;

            IF p_settings ? 'notify_on_incoming_escalation' THEN
                v_new_settings := v_new_settings || jsonb_build_object('notify_on_incoming_escalation', p_settings->'notify_on_incoming_escalation');
            END IF;

            -- NEW: Handle max_escalations_per_ticket
            IF p_settings ? 'max_escalations_per_ticket' THEN
                IF p_settings->>'max_escalations_per_ticket' IS NULL OR p_settings->>'max_escalations_per_ticket' = '' THEN
                    v_new_settings := v_new_settings || jsonb_build_object('max_escalations_per_ticket', null);
                ELSE
                    v_new_settings := v_new_settings || jsonb_build_object('max_escalations_per_ticket', (p_settings->>'max_escalations_per_ticket')::integer);
                END IF;
            END IF;

            -- NEW: Handle escalation_cooldown_hours
            IF p_settings ? 'escalation_cooldown_hours' THEN
                IF p_settings->>'escalation_cooldown_hours' IS NULL OR p_settings->>'escalation_cooldown_hours' = '' THEN
                    v_new_settings := v_new_settings || jsonb_build_object('escalation_cooldown_hours', null);
                ELSE
                    v_new_settings := v_new_settings || jsonb_build_object('escalation_cooldown_hours', (p_settings->>'escalation_cooldown_hours')::integer);
                END IF;
            END IF;

            -- Update the team
            UPDATE %I.teams
            SET escalation_settings = v_new_settings,
                updated_at = NOW()
            WHERE id = p_team_id;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'Team escalation settings updated',
                'settings', v_new_settings
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.update_team_escalation_settings(UUID, JSONB) TO authenticated', schema_name);

    RAISE NOTICE 'Updated update_team_escalation_settings for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Update escalate_ticket to use team-level settings
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_with_team_limits_for_schema(schema_name TEXT)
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
            v_cooldown_hours INTEGER;
            v_hours_since_last_escalation NUMERIC;
            v_new_escalation_count INTEGER;
            v_history_id UUID;
            v_max_escalations INTEGER;
            v_team_max_escalations INTEGER;
            v_team_cooldown_hours INTEGER;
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
            IF v_user_role = 'support_agent' AND v_ticket.assigned_to != v_user_id THEN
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
            v_team_cooldown_hours := (v_source_team.escalation_settings->>'escalation_cooldown_hours')::integer;
            
            v_max_escalations := COALESCE(v_team_max_escalations, v_global_settings.max_escalations_per_ticket, 3);
            v_cooldown_hours := COALESCE(v_team_cooldown_hours, v_global_settings.escalation_cooldown_hours, 1);

            -- Check max escalations limit
            IF COALESCE(v_ticket.escalation_count, 0) >= v_max_escalations THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', format('Maximum escalations (%%s) reached for this ticket', v_max_escalations)
                );
            END IF;

            -- Check cooldown period
            IF v_ticket.escalated_at IS NOT NULL AND v_cooldown_hours > 0 THEN
                v_hours_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 3600;
                
                IF v_hours_since_last_escalation < v_cooldown_hours THEN
                    RETURN jsonb_build_object(
                        'success', false,
                        'error', format('Escalation cooldown active. Please wait %%s more minutes.',
                            CEIL((v_cooldown_hours - v_hours_since_last_escalation) * 60)::INTEGER)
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
            UPDATE %I.tickets
            SET 
                team_id = p_target_team_id,
                assigned_to = NULL,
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

    RAISE NOTICE 'Updated escalate_ticket with team limits for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 3: Apply to all active tenant schemas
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
            -- Update team escalation settings function
            PERFORM create_team_escalation_limits_functions_for_schema(tenant_record.schema_name);
            
            -- Update escalate_ticket function
            PERFORM update_escalate_ticket_with_team_limits_for_schema(tenant_record.schema_name);
            
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed for schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Migration complete. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- PART 4: Update public wrapper functions
-- ============================================================

-- update_team_escalation_settings is already a public wrapper
-- escalate_ticket public wrapper already exists

COMMENT ON FUNCTION create_team_escalation_limits_functions_for_schema(TEXT) IS 
'Creates/updates team escalation settings functions with support for max_escalations and cooldown_hours';

COMMENT ON FUNCTION update_escalate_ticket_with_team_limits_for_schema(TEXT) IS 
'Updates escalate_ticket to use team-level escalation limits before falling back to global settings';
