-- ============================================================
-- Migration: 20251221000007_escalation_rpc_functions.sql
-- Purpose: Escalation API RPC functions
-- Tasks: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6
-- ============================================================

-- ============================================================
-- PART 1: Helper function to create all escalation RPCs for a schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_escalation_rpcs_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- ========================================================
    -- 3.1: escalate_ticket - Core escalation function
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.escalate_ticket(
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
            v_user_role VARCHAR;
            v_user_team_id UUID;
            v_ticket RECORD;
            v_source_team RECORD;
            v_target_team RECORD;
            v_global_settings RECORD;
            v_admin_allowed_targets UUID[];
            v_manager_allowed_targets UUID[];
            v_effective_targets UUID[];
            v_last_escalation TIMESTAMPTZ;
            v_escalation_number INTEGER;
            v_old_response_due TIMESTAMPTZ;
            v_old_resolution_due TIMESTAMPTZ;
            v_pending_cancelled BOOLEAN := false;
        BEGIN
            -- 1. Get current user
            SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not found');
            END IF;

            -- 2. Get ticket with source team info
            SELECT t.*,
                   tm.id as source_team_id,
                   tm.name as source_team_name,
                   tm.escalation_settings as source_team_settings,
                   tm.manager_id as source_manager_id
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON tm.id = t.team_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- 3. Validate ticket status
            IF v_ticket.status IN ('resolved', 'closed') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate resolved/closed tickets');
            END IF;

            -- 4. Get global escalation settings
            SELECT * INTO v_global_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_global_settings IS NULL OR NOT v_global_settings.escalation_enabled THEN
                RETURN jsonb_build_object('success', false, 'error', 'Escalation is disabled globally');
            END IF;

            -- 5. Check if user can escalate
            IF v_user_role = 'support_agent' THEN
                -- Agent must be in the ticket's team
                IF v_user_team_id IS DISTINCT FROM v_ticket.source_team_id THEN
                    RETURN jsonb_build_object('success', false, 'error', 'You can only escalate tickets from your team');
                END IF;

                -- Team must allow agent escalation
                IF NOT COALESCE((v_ticket.source_team_settings->>'allow_agent_escalation')::boolean, false) THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Agent escalation not permitted for this team');
                END IF;
            ELSIF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
            END IF;

            -- 6. Validate reason is provided
            IF v_global_settings.require_escalation_reason AND (p_reason IS NULL OR trim(p_reason) = '') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Escalation reason is required');
            END IF;

            -- 7. Check max escalations limit
            IF COALESCE(v_ticket.escalation_count, 0) >= v_global_settings.max_escalations_per_ticket THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', format('Maximum escalations (%%s) reached for this ticket', v_global_settings.max_escalations_per_ticket)
                );
            END IF;

            -- 8. Check cooldown period
            SELECT MAX(created_at) INTO v_last_escalation
            FROM %I.ticket_escalation_history
            WHERE ticket_id = p_ticket_id;

            IF v_last_escalation IS NOT NULL AND
               v_last_escalation + (v_global_settings.escalation_cooldown_hours || ' hours')::INTERVAL > NOW() THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', format('Cooldown period: wait %%s hours between escalations', v_global_settings.escalation_cooldown_hours)
                );
            END IF;

            -- 9. Prevent escalation to same team
            IF p_target_team_id = v_ticket.source_team_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to current team');
            END IF;

            -- 10. Prevent escalation back to source team (circular)
            IF p_target_team_id = v_ticket.escalated_from_team_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate back to original team');
            END IF;

            -- 11. Validate target is in allowed list (admin matrix ∩ manager settings)
            -- Get admin-allowed targets for source team
            SELECT ARRAY(
                SELECT jsonb_array_elements_text(path->'to')::UUID
                FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
                WHERE (path->>'from')::UUID = v_ticket.source_team_id
            ) INTO v_admin_allowed_targets;

            -- Get manager-allowed targets
            IF v_ticket.source_team_settings IS NOT NULL AND v_ticket.source_team_settings ? 'allowed_target_teams' THEN
                v_manager_allowed_targets := ARRAY(
                    SELECT jsonb_array_elements_text(v_ticket.source_team_settings->'allowed_target_teams')::UUID
                );
            ELSE
                v_manager_allowed_targets := ARRAY[]::UUID[];
            END IF;

            -- Compute intersection
            SELECT ARRAY(
                SELECT unnest(v_admin_allowed_targets)
                INTERSECT
                SELECT unnest(v_manager_allowed_targets)
            ) INTO v_effective_targets;

            -- Check if target is in effective list (skip for system_admin)
            IF v_user_role != 'system_admin' AND NOT (p_target_team_id = ANY(v_effective_targets)) THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team is not in allowed escalation paths');
            END IF;

            -- 12. Get target team info
            SELECT * INTO v_target_team FROM %I.teams WHERE id = p_target_team_id;
            IF v_target_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not found');
            END IF;

            -- 13. Store old SLA values for history
            v_old_response_due := v_ticket.response_due_at;
            v_old_resolution_due := v_ticket.resolution_due_at;
            v_escalation_number := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- 14. Cancel pending SLA extensions (if table exists)
            BEGIN
                UPDATE %I.sla_extension_requests
                SET status = 'cancelled',
                    review_notes = 'Automatically cancelled due to team escalation',
                    reviewed_at = NOW(),
                    reviewed_by = v_user_id
                WHERE ticket_id = p_ticket_id AND status = 'pending';
                v_pending_cancelled := FOUND;
            EXCEPTION WHEN undefined_table THEN
                v_pending_cancelled := false;
            END;

            -- 15. Update ticket (SLA reset happens via trigger)
            UPDATE %I.tickets
            SET
                team_id = p_target_team_id,
                assignee_id = NULL,
                status = CASE WHEN status = 'pending' THEN 'open' ELSE status END,
                is_escalated = true,
                escalation_type = 'cross_team',
                escalation_reason = p_reason,
                escalated_at = NOW(),
                escalated_from_team_id = COALESCE(v_ticket.escalated_from_team_id, v_ticket.source_team_id),
                escalated_by_user_id = v_user_id,
                escalation_count = v_escalation_number,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- 16. Log to escalation history
            INSERT INTO %I.ticket_escalation_history (
                ticket_id, escalation_number,
                from_team_id, from_team_name,
                to_team_id, to_team_name,
                escalated_by, escalated_by_name,
                reason,
                previous_response_due_at, previous_resolution_due_at,
                new_response_due_at, new_resolution_due_at,
                was_pending_extension_cancelled
            )
            SELECT
                p_ticket_id, v_escalation_number,
                v_ticket.source_team_id, v_ticket.source_team_name,
                p_target_team_id, v_target_team.name,
                v_user_id, (SELECT full_name FROM %I.users WHERE id = v_user_id),
                p_reason,
                v_old_response_due, v_old_resolution_due,
                t.response_due_at, t.resolution_due_at,
                v_pending_cancelled
            FROM %I.tickets t WHERE t.id = p_ticket_id;

            -- 17. Create notification for source manager
            IF v_ticket.source_manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_ticket.source_manager_id,
                    'ticket_escalated',
                    'Ticket Escalated',
                    format('Ticket #%%s was escalated to %%s', v_ticket.ticket_number, v_target_team.name),
                    'high',
                    jsonb_build_object(
                        'ticket_id', p_ticket_id,
                        'ticket_number', v_ticket.ticket_number,
                        'from_team', v_ticket.source_team_name,
                        'to_team', v_target_team.name,
                        'escalated_by', v_user_id,
                        'reason', p_reason
                    )
                );
            END IF;

            -- 18. Create notification for target manager
            IF v_target_team.manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_target_team.manager_id,
                    'escalation_received',
                    'Escalation Received',
                    format('Ticket #%%s escalated from %%s', v_ticket.ticket_number, v_ticket.source_team_name),
                    'high',
                    jsonb_build_object(
                        'ticket_id', p_ticket_id,
                        'ticket_number', v_ticket.ticket_number,
                        'from_team', v_ticket.source_team_name,
                        'reason', p_reason
                    )
                );
            END IF;

            -- 19. Return success with new ticket state
            RETURN jsonb_build_object(
                'success', true,
                'message', format('Ticket escalated to %%s', v_target_team.name),
                'ticket_id', p_ticket_id,
                'escalation_number', v_escalation_number,
                'from_team', v_ticket.source_team_name,
                'to_team', v_target_team.name,
                'pending_extensions_cancelled', v_pending_cancelled
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.2: get_escalation_targets - Get allowed targets for UI
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_escalation_targets(p_source_team_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_user_team_id UUID;
            v_team_settings JSONB;
            v_global_settings RECORD;
            v_admin_allowed UUID[];
            v_manager_allowed UUID[];
            v_effective_targets UUID[];
            v_result JSONB;
        BEGIN
            -- Get current user
            SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
            FROM %I.users WHERE auth_user_id = auth.uid();

            -- Get global settings
            SELECT * INTO v_global_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_global_settings IS NULL OR NOT v_global_settings.escalation_enabled THEN
                RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Escalation disabled');
            END IF;

            -- Get source team escalation settings
            SELECT escalation_settings INTO v_team_settings
            FROM %I.teams WHERE id = p_source_team_id;

            -- Check if agent escalation is allowed
            IF v_user_role = 'support_agent' THEN
                IF NOT COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false) THEN
                    RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Agent escalation not permitted');
                END IF;
            END IF;

            -- Get admin-allowed targets from matrix
            SELECT ARRAY(
                SELECT jsonb_array_elements_text(path->'to')::UUID
                FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
                WHERE (path->>'from')::UUID = p_source_team_id
            ) INTO v_admin_allowed;

            -- Get manager-allowed targets
            IF v_team_settings IS NOT NULL AND v_team_settings ? 'allowed_target_teams' THEN
                v_manager_allowed := ARRAY(
                    SELECT jsonb_array_elements_text(v_team_settings->'allowed_target_teams')::UUID
                );
            ELSE
                v_manager_allowed := ARRAY[]::UUID[];
            END IF;

            -- Compute intersection (or all admin-allowed for system_admin)
            IF v_user_role = 'system_admin' THEN
                v_effective_targets := v_admin_allowed;
            ELSE
                SELECT ARRAY(
                    SELECT unnest(v_admin_allowed)
                    INTERSECT
                    SELECT unnest(v_manager_allowed)
                ) INTO v_effective_targets;
            END IF;

            -- Get team details for each target
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'name', t.name,
                    'description', t.description,
                    'manager_name', u.full_name,
                    'member_count', (
                        SELECT COUNT(*) FROM %I.users
                        WHERE team_id = t.id AND is_active = true
                    )
                )
            )
            INTO v_result
            FROM %I.teams t
            LEFT JOIN %I.users u ON u.id = t.manager_id
            WHERE t.id = ANY(v_effective_targets)
              AND t.is_active = true
            ORDER BY t.name;

            RETURN jsonb_build_object(
                'success', true,
                'targets', COALESCE(v_result, '[]'::jsonb),
                'can_escalate', (v_user_role IN ('support_manager', 'system_admin')
                                 OR COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false))
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.3a: get_global_escalation_settings
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_global_escalation_settings()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_role VARCHAR;
            v_settings RECORD;
        BEGIN
            SELECT role INTO v_user_role FROM %I.users WHERE auth_user_id = auth.uid();

            IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
            END IF;

            SELECT * INTO v_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_settings IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Global escalation settings not configured');
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'settings', jsonb_build_object(
                    'escalation_enabled', v_settings.escalation_enabled,
                    'allowed_escalation_matrix', v_settings.allowed_escalation_matrix,
                    'require_escalation_reason', v_settings.require_escalation_reason,
                    'notify_source_manager_on_escalation', v_settings.notify_source_manager_on_escalation,
                    'max_escalations_per_ticket', v_settings.max_escalations_per_ticket,
                    'escalation_cooldown_hours', v_settings.escalation_cooldown_hours
                )
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.3b: update_global_escalation_settings (admin only)
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.update_global_escalation_settings(p_settings JSONB)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_role VARCHAR;
        BEGIN
            SELECT role INTO v_user_role FROM %I.users WHERE auth_user_id = auth.uid();

            IF v_user_role != 'system_admin' THEN
                RETURN jsonb_build_object('success', false, 'error', 'Only system admins can update global settings');
            END IF;

            UPDATE %I.global_escalation_settings
            SET
                escalation_enabled = COALESCE((p_settings->>'escalation_enabled')::boolean, escalation_enabled),
                allowed_escalation_matrix = COALESCE(p_settings->'allowed_escalation_matrix', allowed_escalation_matrix),
                require_escalation_reason = COALESCE((p_settings->>'require_escalation_reason')::boolean, require_escalation_reason),
                notify_source_manager_on_escalation = COALESCE((p_settings->>'notify_source_manager_on_escalation')::boolean, notify_source_manager_on_escalation),
                max_escalations_per_ticket = COALESCE((p_settings->>'max_escalations_per_ticket')::integer, max_escalations_per_ticket),
                escalation_cooldown_hours = COALESCE((p_settings->>'escalation_cooldown_hours')::integer, escalation_cooldown_hours),
                updated_at = NOW();

            RETURN jsonb_build_object('success', true, 'message', 'Global escalation settings updated');
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.4a: get_team_escalation_settings
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_team_escalation_settings(p_team_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_team RECORD;
        BEGIN
            SELECT id, role INTO v_user_id, v_user_role FROM %I.users WHERE auth_user_id = auth.uid();

            SELECT * INTO v_team FROM %I.teams WHERE id = p_team_id;

            IF v_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Team not found');
            END IF;

            -- Managers can only view their own teams' settings
            IF v_user_role = 'support_manager' AND v_team.manager_id IS DISTINCT FROM v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only view settings for teams you manage');
            END IF;

            IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'team_id', v_team.id,
                'team_name', v_team.name,
                'manager_id', v_team.manager_id,
                'settings', COALESCE(v_team.escalation_settings, '{}'::jsonb)
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.4b: update_team_escalation_settings
    -- ========================================================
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
            v_team RECORD;
            v_global_settings RECORD;
            v_requested_targets UUID[];
            v_admin_allowed UUID[];
            v_valid_targets UUID[];
            v_targets_filtered BOOLEAN := false;
        BEGIN
            SELECT id, role INTO v_user_id, v_user_role FROM %I.users WHERE auth_user_id = auth.uid();
            SELECT * INTO v_team FROM %I.teams WHERE id = p_team_id;
            SELECT * INTO v_global_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Team not found');
            END IF;

            -- Only team's manager or admin can update
            IF v_user_role = 'support_manager' AND v_team.manager_id IS DISTINCT FROM v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only update settings for teams you manage');
            ELSIF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
            END IF;

            -- Validate allowed_target_teams is subset of admin matrix
            IF p_settings ? 'allowed_target_teams' THEN
                v_requested_targets := ARRAY(
                    SELECT jsonb_array_elements_text(p_settings->'allowed_target_teams')::UUID
                );

                -- Get admin-allowed targets
                IF v_global_settings IS NOT NULL AND v_global_settings.allowed_escalation_matrix IS NOT NULL THEN
                    SELECT ARRAY(
                        SELECT jsonb_array_elements_text(path->'to')::UUID
                        FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
                        WHERE (path->>'from')::UUID = p_team_id
                    ) INTO v_admin_allowed;
                ELSE
                    v_admin_allowed := ARRAY[]::UUID[];
                END IF;

                -- Filter to only admin-allowed targets
                SELECT ARRAY(
                    SELECT unnest(v_requested_targets)
                    INTERSECT
                    SELECT unnest(v_admin_allowed)
                ) INTO v_valid_targets;

                v_targets_filtered := (v_valid_targets IS DISTINCT FROM v_requested_targets);

                -- Update the settings with validated targets
                p_settings := p_settings || jsonb_build_object(
                    'allowed_target_teams', to_jsonb(v_valid_targets)
                );
            END IF;

            -- Merge with existing settings
            UPDATE %I.teams
            SET escalation_settings = COALESCE(escalation_settings, '{}'::jsonb) || p_settings,
                updated_at = NOW()
            WHERE id = p_team_id;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'Team escalation settings updated',
                'targets_filtered', v_targets_filtered
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.5: request_manager_review - Intra-team escalation
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.request_manager_review(
            p_ticket_id UUID,
            p_reason TEXT
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_team_id UUID;
            v_ticket RECORD;
        BEGIN
            SELECT id, team_id INTO v_user_id, v_user_team_id
            FROM %I.users WHERE auth_user_id = auth.uid();

            SELECT t.*, tm.manager_id, u.full_name as manager_name
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON tm.id = t.team_id
            LEFT JOIN %I.users u ON u.id = tm.manager_id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Agent must be in the ticket's team
            IF v_user_team_id IS DISTINCT FROM v_ticket.team_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only request review for tickets in your team');
            END IF;

            IF v_ticket.manager_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Team has no manager assigned');
            END IF;

            -- Update ticket
            UPDATE %I.tickets
            SET
                needs_manager_review = true,
                manager_review_reason = p_reason,
                manager_review_requested_at = NOW(),
                manager_review_requested_by = v_user_id,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- Create notification for manager
            INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
            VALUES (
                v_ticket.manager_id,
                'manager_review_requested',
                'Manager Review Requested',
                format('Agent requested your review for ticket #%%s', v_ticket.ticket_number),
                'medium',
                jsonb_build_object(
                    'ticket_id', p_ticket_id,
                    'ticket_number', v_ticket.ticket_number,
                    'requested_by', v_user_id,
                    'reason', p_reason
                )
            );

            RETURN jsonb_build_object(
                'success', true,
                'message', format('Manager review requested from %%s', COALESCE(v_ticket.manager_name, 'team manager'))
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- ========================================================
    -- 3.6: get_ticket_escalation_history
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_ticket_escalation_history(p_ticket_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_history JSONB;
            v_total INTEGER;
        BEGIN
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', h.id,
                    'escalation_number', h.escalation_number,
                    'from_team', h.from_team_name,
                    'to_team', h.to_team_name,
                    'escalated_by', h.escalated_by_name,
                    'reason', h.reason,
                    'previous_sla', jsonb_build_object(
                        'response_due_at', h.previous_response_due_at,
                        'resolution_due_at', h.previous_resolution_due_at,
                        'status', h.previous_sla_status
                    ),
                    'new_sla', jsonb_build_object(
                        'response_due_at', h.new_response_due_at,
                        'resolution_due_at', h.new_resolution_due_at
                    ),
                    'pending_extension_cancelled', h.was_pending_extension_cancelled,
                    'created_at', h.created_at
                ) ORDER BY h.escalation_number DESC
            )
            INTO v_history
            FROM %I.ticket_escalation_history h
            WHERE h.ticket_id = p_ticket_id;

            SELECT COUNT(*) INTO v_total
            FROM %I.ticket_escalation_history
            WHERE ticket_id = p_ticket_id;

            RETURN jsonb_build_object(
                'success', true,
                'history', COALESCE(v_history, '[]'::jsonb),
                'total_escalations', v_total
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name);

    -- ========================================================
    -- Grant execute permissions
    -- ========================================================
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.escalate_ticket(UUID, UUID, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_escalation_targets(UUID) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_global_escalation_settings() TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.update_global_escalation_settings(JSONB) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_team_escalation_settings(UUID) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.update_team_escalation_settings(UUID, JSONB) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.request_manager_review(UUID, TEXT) TO authenticated', schema_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_ticket_escalation_history(UUID) TO authenticated', schema_name);

END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
-- ============================================================

SELECT create_escalation_rpcs_for_schema('template_hotel');
SELECT create_escalation_rpcs_for_schema('template_hospital');
SELECT create_escalation_rpcs_for_schema('template_software');
SELECT create_escalation_rpcs_for_schema('template_education');
SELECT create_escalation_rpcs_for_schema('template_retail');
SELECT create_escalation_rpcs_for_schema('template_realestate');
SELECT create_escalation_rpcs_for_schema('template_manufacturing');
SELECT create_escalation_rpcs_for_schema('template_finance');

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
        PERFORM create_escalation_rpcs_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_escalation_rpcs_for_schema(TEXT) IS 
    'Creates all escalation RPC functions for a schema (Tasks 3.1-3.6)';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'PHASE 3 TASKS 3.1-3.6 COMPLETE: Escalation RPCs';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Functions created:';
    RAISE NOTICE '  - escalate_ticket(ticket_id, target_team_id, reason)';
    RAISE NOTICE '  - get_escalation_targets(source_team_id)';
    RAISE NOTICE '  - get_global_escalation_settings()';
    RAISE NOTICE '  - update_global_escalation_settings(settings)';
    RAISE NOTICE '  - get_team_escalation_settings(team_id)';
    RAISE NOTICE '  - update_team_escalation_settings(team_id, settings)';
    RAISE NOTICE '  - request_manager_review(ticket_id, reason)';
    RAISE NOTICE '  - get_ticket_escalation_history(ticket_id)';
    RAISE NOTICE '=====================================================';
END $$;
