-- ============================================================
-- Migration: 20251224000006_restrict_escalation_to_assigned_agent.sql
-- Purpose: Implement industry standard - only assigned agent or manager can escalate
-- Current: Any agent from the team can escalate
-- New: Agent must be assigned to the ticket, OR be a manager/admin
-- ============================================================

-- ============================================================
-- PART 1: Update escalate_ticket to check assignee
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_assignee_check(schema_name TEXT)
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
            v_user_team_id UUID;
            v_ticket RECORD;
            v_global_settings RECORD;
            v_last_escalation TIMESTAMPTZ;
            v_target_team RECORD;
            v_next_escalation_level INT;
            v_history_id UUID;
            v_auto_assign_agent UUID;
        BEGIN
            -- 1. Get current user
            SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
            FROM %I.users WHERE auth_user_id = auth.uid();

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

            -- 5. Check if user can escalate (NEW: Must be assignee or manager)
            IF v_user_role = 'support_agent' THEN
                -- Agent must be the ASSIGNEE of the ticket (not just in the same team)
                IF v_ticket.assignee_id IS NULL THEN
                    RETURN jsonb_build_object(
                        'success', false, 
                        'error', 'يجب المطالبة بالتذكرة أولاً قبل التصعيد',
                        'error_code', 'TICKET_NOT_CLAIMED'
                    );
                END IF;

                IF v_ticket.assignee_id != v_user_id THEN
                    RETURN jsonb_build_object(
                        'success', false, 
                        'error', 'يمكنك فقط تصعيد التذاكر المعينة لك',
                        'error_code', 'NOT_TICKET_ASSIGNEE'
                    );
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

            -- 11. Validate target team exists and is active
            SELECT * INTO v_target_team FROM %I.teams WHERE id = p_target_team_id AND is_active = true;
            IF v_target_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not found or inactive');
            END IF;

            -- 12. Calculate new escalation level
            v_next_escalation_level := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- 13. Create escalation history record
            INSERT INTO %I.ticket_escalation_history (
                ticket_id, from_team_id, to_team_id, escalated_by_user_id,
                escalation_level, reason
            ) VALUES (
                p_ticket_id, v_ticket.source_team_id, p_target_team_id, v_user_id,
                v_next_escalation_level, p_reason
            ) RETURNING id INTO v_history_id;

            -- 14. Update the ticket
            UPDATE %I.tickets SET
                team_id = p_target_team_id,
                assignee_id = NULL,
                status = 'open',
                is_escalated = true,
                escalation_count = v_next_escalation_level,
                escalated_at = NOW(),
                escalated_by_user_id = v_user_id,
                escalated_from_team_id = COALESCE(v_ticket.escalated_from_team_id, v_ticket.source_team_id),
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- 15. Notify target team manager
            IF v_target_team.manager_id IS NOT NULL THEN
                INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                VALUES (
                    v_target_team.manager_id,
                    'ticket_escalated',
                    'تذكرة مصعدة جديدة',
                    format('تم تصعيد التذكرة #%%s إلى فريق %%s', v_ticket.ticket_number, v_target_team.name),
                    'high',
                    jsonb_build_object(
                        'ticket_id', p_ticket_id,
                        'from_team', v_ticket.source_team_name,
                        'to_team', v_target_team.name,
                        'escalated_by', v_user_id
                    )
                );
            END IF;

            RETURN jsonb_build_object(
                'success', true,
                'message', 'Ticket escalated successfully',
                'escalation', jsonb_build_object(
                    'history_id', v_history_id,
                    'from_team', v_ticket.source_team_name,
                    'to_team', v_target_team.name,
                    'level', v_next_escalation_level
                )
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated escalate_ticket with assignee check for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Update get_escalation_targets to check assignee
-- ============================================================

CREATE OR REPLACE FUNCTION update_get_escalation_targets_assignee_check(schema_name TEXT)
RETURNS void AS $$
BEGIN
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

            -- Build result with team details using subquery for proper ORDER BY
            SELECT jsonb_agg(team_data ORDER BY team_data->>'name')
            INTO v_result
            FROM (
                SELECT jsonb_build_object(
                    'id', t.id,
                    'name', t.name,
                    'description', t.description,
                    'manager_name', u.full_name,
                    'requires_approval', COALESCE((v_team_settings->>'require_manager_approval')::boolean, false)
                ) AS team_data
                FROM %I.teams t
                LEFT JOIN %I.users u ON t.manager_id = u.id
                WHERE t.id = ANY(v_effective_targets)
                  AND t.is_active = true
            ) sub;

            RETURN jsonb_build_object(
                'success', true,
                'targets', COALESCE(v_result, '[]'::jsonb),
                'can_escalate', COALESCE(jsonb_array_length(v_result), 0) > 0
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated get_escalation_targets with assignee awareness for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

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
        PERFORM update_escalate_ticket_assignee_check(tenant_record.schema_name);
        PERFORM update_get_escalation_targets_assignee_check(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 4: Apply to template schemas
-- ============================================================

SELECT update_escalate_ticket_assignee_check('template_hotel');
SELECT update_escalate_ticket_assignee_check('template_hospital');
SELECT update_escalate_ticket_assignee_check('template_software');
SELECT update_escalate_ticket_assignee_check('template_education');
SELECT update_escalate_ticket_assignee_check('template_retail');
SELECT update_escalate_ticket_assignee_check('template_realestate');
SELECT update_escalate_ticket_assignee_check('template_manufacturing');
SELECT update_escalate_ticket_assignee_check('template_finance');

SELECT update_get_escalation_targets_assignee_check('template_hotel');
SELECT update_get_escalation_targets_assignee_check('template_hospital');
SELECT update_get_escalation_targets_assignee_check('template_software');
SELECT update_get_escalation_targets_assignee_check('template_education');
SELECT update_get_escalation_targets_assignee_check('template_retail');
SELECT update_get_escalation_targets_assignee_check('template_realestate');
SELECT update_get_escalation_targets_assignee_check('template_manufacturing');
SELECT update_get_escalation_targets_assignee_check('template_finance');

-- ============================================================
-- PART 5: Cleanup helper functions
-- ============================================================

DROP FUNCTION IF EXISTS update_escalate_ticket_assignee_check(TEXT);
DROP FUNCTION IF EXISTS update_get_escalation_targets_assignee_check(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'ESCALATION ACCESS CONTROL UPDATED';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Now only assigned agents can escalate tickets';
    RAISE NOTICE 'Managers and admins can escalate any ticket';
    RAISE NOTICE '';
    RAISE NOTICE 'Agent gets error if:';
    RAISE NOTICE '  - Ticket not claimed -> "يجب المطالبة بالتذكرة أولاً قبل التصعيد"';
    RAISE NOTICE '  - Not assignee -> "يمكنك فقط تصعيد التذاكر المعينة لك"';
    RAISE NOTICE '=============================================';
END $$;
