-- ============================================================
-- Migration: 20260106000001_fix_escalate_ticket_notification_columns.sql
-- Purpose: Fix notification column names in escalate_ticket function
-- 
-- VERIFIED AGAINST DATABASE:
-- ✅ notifications uses: content, data (NOT message, metadata)
-- ✅ tickets uses: assignee_id (NOT assigned_to)
-- ✅ Matrix uses OLD format: {"allowed_paths":[{"from":"uuid","to":[...]}]}
-- ✅ ticket_escalation_history does NOT have ticket_number column
-- ============================================================

-- ============================================================
-- PART 1: Create helper function to fix escalate_ticket
-- ============================================================

CREATE OR REPLACE FUNCTION fix_escalate_ticket_notification_columns_for_schema(schema_name TEXT)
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
            -- VERIFIED: Column is assignee_id (not assigned_to)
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

            -- Check cooldown period (in minutes)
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
            -- VERIFIED: Uses OLD format {"allowed_paths":[{"from":"uuid","to":[...]}]}
            v_allowed_targets := ARRAY(
                SELECT jsonb_array_elements_text(path->'to')::UUID
                FROM jsonb_array_elements(
                    COALESCE(v_global_settings.allowed_escalation_matrix->'allowed_paths', '[]'::jsonb)
                ) AS path
                WHERE (path->>'from')::UUID = v_source_team.id
            );

            -- Get allowed targets from manager settings
            v_manager_targets := ARRAY(
                SELECT jsonb_array_elements_text(
                    COALESCE(v_source_team.escalation_settings->'allowed_target_teams', '[]'::jsonb)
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

            -- Cancel any pending SLA extensions for this ticket
            -- VERIFIED: sla_extension_requests uses reviewed_at (not processed_at)
            -- and review_notes (not rejection_reason)
            UPDATE %I.sla_extension_requests
            SET 
                status = 'cancelled',
                reviewed_at = NOW(),
                review_notes = 'Cancelled due to ticket escalation'
            WHERE ticket_id = p_ticket_id
            AND status = 'pending';


            -- Calculate new escalation count
            v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- Update the ticket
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
            -- VERIFIED: Table does NOT have ticket_number column - removed from INSERT
            INSERT INTO %I.ticket_escalation_history (
                ticket_id,
                from_team_id,
                to_team_id,
                escalated_by,
                reason,
                escalation_number,
                from_team_name,
                to_team_name,
                escalated_by_name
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
                (SELECT full_name FROM %I.users WHERE id = v_user_id)
            )
            RETURNING id INTO v_history_id;

            -- Create notification for target team manager
            -- VERIFIED: notifications table uses content (not message), data (not metadata)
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
                    'escalation_received',
                    'تم تصعيد تذكرة إلى فريقك',
                    format('تم تصعيد التذكرة #%%s إلى فريق %%s', v_ticket.ticket_number, v_target_team.name),
                    'high',
                    jsonb_build_object(
                        'ticket_id', p_ticket_id,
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
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.escalate_ticket(UUID, UUID, TEXT) TO authenticated', schema_name);

    RAISE NOTICE 'Fixed escalate_ticket for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all active tenant schemas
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
            PERFORM fix_escalate_ticket_notification_columns_for_schema(tenant_record.schema_name);
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed to fix schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Tenant schemas fixed. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT fix_escalate_ticket_notification_columns_for_schema('template_hotel');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_hospital');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_software');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_education');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_retail');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_realestate');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_manufacturing');
SELECT fix_escalate_ticket_notification_columns_for_schema('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS fix_escalate_ticket_notification_columns_for_schema(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'ESCALATE TICKET FUNCTION FIXED';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'Verified and fixed:';
    RAISE NOTICE '  ✅ Notification columns: content, data (not message, metadata)';
    RAISE NOTICE '  ✅ Ticket column: assignee_id (not assigned_to)';
    RAISE NOTICE '  ✅ Matrix parsing: OLD format (allowed_paths array)';
    RAISE NOTICE '  ✅ History INSERT: removed non-existent ticket_number column';
    RAISE NOTICE '  ✅ Cooldown: uses minutes (converts global hours)';
    RAISE NOTICE '=============================================';
END $$;
