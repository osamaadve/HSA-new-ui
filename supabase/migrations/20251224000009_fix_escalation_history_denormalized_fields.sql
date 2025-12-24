-- ============================================================
-- Migration: 20251224000009_fix_escalation_history_denormalized_fields.sql
-- Purpose: Fix escalate_ticket to populate denormalized name fields
-- The INSERT was missing from_team_name, to_team_name, escalated_by_name, escalated_by_role
-- ============================================================

-- ============================================================
-- PART 1: Fix escalate_ticket to include denormalized fields
-- ============================================================

CREATE OR REPLACE FUNCTION fix_escalate_ticket_denormalized_fields(schema_name TEXT)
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
            v_user_name VARCHAR;
            v_user_team_id UUID;
            v_ticket RECORD;
            v_global_settings RECORD;
            v_last_escalation TIMESTAMPTZ;
            v_target_team RECORD;
            v_next_escalation_level INT;
            v_history_id UUID;
        BEGIN
            -- 1. Get current user with name
            SELECT id, role, team_id, full_name INTO v_user_id, v_user_role, v_user_team_id, v_user_name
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

            -- 5. Check if user can escalate (Must be assignee or manager)
            IF v_user_role = 'support_agent' THEN
                -- Agent must be the ASSIGNEE of the ticket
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

            -- 13. Create escalation history record (NOW WITH DENORMALIZED FIELDS)
            INSERT INTO %I.ticket_escalation_history (
                ticket_id, 
                from_team_id, from_team_name,
                to_team_id, to_team_name,
                escalated_by, escalated_by_name, escalated_by_role,
                escalation_number, reason,
                -- SLA snapshots
                previous_response_due_at, previous_resolution_due_at,
                previous_sla_status
            ) VALUES (
                p_ticket_id, 
                v_ticket.source_team_id, v_ticket.source_team_name,
                p_target_team_id, v_target_team.name,
                v_user_id, v_user_name, v_user_role,
                v_next_escalation_level, p_reason,
                -- Capture current SLA deadlines
                v_ticket.response_due_at, v_ticket.resolution_due_at,
                v_ticket.response_sla_status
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

    RAISE NOTICE 'Fixed escalate_ticket with denormalized fields for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM fix_escalate_ticket_denormalized_fields(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT fix_escalate_ticket_denormalized_fields('template_hotel');
SELECT fix_escalate_ticket_denormalized_fields('template_hospital');
SELECT fix_escalate_ticket_denormalized_fields('template_software');
SELECT fix_escalate_ticket_denormalized_fields('template_education');
SELECT fix_escalate_ticket_denormalized_fields('template_retail');
SELECT fix_escalate_ticket_denormalized_fields('template_realestate');
SELECT fix_escalate_ticket_denormalized_fields('template_manufacturing');
SELECT fix_escalate_ticket_denormalized_fields('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS fix_escalate_ticket_denormalized_fields(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'ESCALATE TICKET DENORMALIZED FIELDS FIXED';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Now populates:';
    RAISE NOTICE '  - from_team_name';
    RAISE NOTICE '  - to_team_name';
    RAISE NOTICE '  - escalated_by_name';
    RAISE NOTICE '  - escalated_by_role';
    RAISE NOTICE '  - SLA snapshots (previous_response/resolution_due_at)';
    RAISE NOTICE '=============================================';
END $$;
