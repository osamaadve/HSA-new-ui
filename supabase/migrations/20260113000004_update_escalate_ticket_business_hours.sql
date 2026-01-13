-- ============================================================
-- Migration: 20260113000004_update_escalate_ticket_business_hours.sql
-- Purpose: Update escalate_ticket function to use business hours for SLA
-- ============================================================
-- Changes:
-- 1. Uses calculate_business_hours_deadline for response_due_at
-- 2. Uses calculate_business_hours_deadline for resolution_due_at
-- 3. CRITICAL: Maintains status = 'open' reset on escalation
-- 4. Maintains was_pending_extension_cancelled in history
-- ============================================================

-- ============================================================
-- PART 1: Create helper function to update escalate_ticket
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_business_hours_for_schema(schema_name TEXT)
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
            v_team_max_escalations := (v_source_team.escalation_settings->>'max_escalations_per_ticket')::integer;
            v_team_cooldown_minutes := (v_source_team.escalation_settings->>'escalation_cooldown_minutes')::integer;
            
            v_max_escalations := COALESCE(v_team_max_escalations, v_global_settings.max_escalations_per_ticket, 3);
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

            -- Get allowed targets from admin matrix (OLD format)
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

            -- Check if there are pending extensions to cancel
            SELECT EXISTS (
                SELECT 1 FROM %I.sla_extension_requests
                WHERE ticket_id = p_ticket_id AND status = 'pending'
            ) INTO v_had_pending_extension;

            -- Cancel any pending SLA extensions for this ticket
            UPDATE %I.sla_extension_requests
            SET 
                status = 'cancelled',
                reviewed_at = NOW(),
                review_notes = 'Cancelled due to ticket escalation'
            WHERE ticket_id = p_ticket_id
            AND status = 'pending';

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

            -- ============================================================
            -- UPDATE THE TICKET
            -- CRITICAL: Reset status to 'open' so ticket appears
            --           in the new team's queue!
            -- ============================================================
            UPDATE %I.tickets
            SET 
                -- CRITICAL: Reset status to 'open' for new team to see
                status = 'open',
                
                -- Assign to new team, clear assignee
                team_id = p_target_team_id,
                assignee_id = NULL,
                
                -- Track escalation metadata
                escalated_from_team_id = v_ticket.team_id,
                escalated_by_user_id = v_user_id,
                escalation_count = v_new_escalation_count,
                escalated_at = NOW(),
                is_escalated = true,
                escalation_reason = p_reason,
                
                -- Clear manager review flag
                needs_manager_review = false,
                
                -- Reset SLA deadlines using BUSINESS HOURS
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
                'escalation_number', v_new_escalation_count,
                'new_status', 'open'
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant permissions
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.escalate_ticket(UUID, UUID, TEXT) TO authenticated', schema_name);

    RAISE NOTICE 'Updated escalate_ticket with business hours for schema: %', schema_name;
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
            PERFORM update_escalate_ticket_business_hours_for_schema(tenant_record.schema_name);
            success_count := success_count + 1;
        EXCEPTION WHEN OTHERS THEN
            error_count := error_count + 1;
            RAISE WARNING 'Failed to update schema %: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Tenant schemas updated. Success: %, Errors: %', success_count, error_count;
END $$;

-- ============================================================
-- PART 3: Apply to template schemas
-- ============================================================

SELECT update_escalate_ticket_business_hours_for_schema('template_hotel');
SELECT update_escalate_ticket_business_hours_for_schema('template_hospital');
SELECT update_escalate_ticket_business_hours_for_schema('template_software');
SELECT update_escalate_ticket_business_hours_for_schema('template_education');
SELECT update_escalate_ticket_business_hours_for_schema('template_retail');
SELECT update_escalate_ticket_business_hours_for_schema('template_realestate');
SELECT update_escalate_ticket_business_hours_for_schema('template_manufacturing');
SELECT update_escalate_ticket_business_hours_for_schema('template_finance');

-- ============================================================
-- PART 4: Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS update_escalate_ticket_business_hours_for_schema(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'ESCALATE TICKET UPDATED WITH BUSINESS HOURS';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  - response_due_at uses calculate_business_hours_deadline';
    RAISE NOTICE '  - resolution_due_at uses calculate_business_hours_deadline';
    RAISE NOTICE '  - CRITICAL: status reset to open maintained';
    RAISE NOTICE '  - was_pending_extension_cancelled tracked in history';
    RAISE NOTICE '  - Respects working_hours, holidays, timezone';
    RAISE NOTICE '=====================================================';
END $$;
