-- ============================================================
-- FINAL Hotfix: Fix escalate_ticket function
-- Based on comprehensive schema analysis
-- 
-- Fixes:
-- 1. Table: escalation_history → ticket_escalation_history
-- 2. Column: escalated_by_user_id → escalated_by  
-- 3. Column: v_ticket.sla_status → NULL (column doesn't exist in tickets)
-- 4. Column: escalation_cooldown_minutes → escalation_cooldown_hours * 60
--
-- Date: 2026-01-15
-- ============================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.escalate_ticket(
    p_ticket_id UUID,
    p_target_team_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_user_id UUID;
    v_user_role VARCHAR;
    v_user_name VARCHAR;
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
    -- Get current user info (including name for history)
    SELECT id, role, full_name INTO v_user_id, v_user_role, v_user_name
    FROM tenant_nojomarwa.users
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
    FROM tenant_nojomarwa.tickets t
    LEFT JOIN tenant_nojomarwa.teams tm ON t.team_id = tm.id
    WHERE t.id = p_ticket_id;

    IF v_ticket IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
    END IF;

    -- Agent can only escalate their own assigned tickets
    IF v_user_role = 'support_agent' AND v_ticket.assignee_id != v_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'You can only escalate tickets assigned to you');
    END IF;

    -- Check if ticket is closed
    IF v_ticket.status IN ('resolved', 'solved', 'closed') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate closed tickets');
    END IF;

    -- Get source team settings
    SELECT * INTO v_source_team
    FROM tenant_nojomarwa.teams
    WHERE id = v_ticket.team_id;

    -- Get global escalation settings
    SELECT * INTO v_global_settings
    FROM tenant_nojomarwa.global_escalation_settings LIMIT 1;

    v_max_escalations := COALESCE(v_global_settings.max_escalations_per_ticket, 3);
    -- FIX #4: Use escalation_cooldown_hours * 60 (correct column name)
    v_cooldown_minutes := COALESCE(v_global_settings.escalation_cooldown_hours * 60, 60);

    IF v_source_team IS NOT NULL THEN
        v_team_max_escalations := (v_source_team.escalation_settings->>'max_escalations_per_ticket')::INTEGER;
        v_team_cooldown_minutes := (v_source_team.escalation_settings->>'escalation_cooldown_minutes')::INTEGER;
        v_max_escalations := COALESCE(v_team_max_escalations, v_max_escalations);
        v_cooldown_minutes := COALESCE(v_team_cooldown_minutes, v_cooldown_minutes);
    END IF;

    -- Check max escalations
    IF COALESCE(v_ticket.escalation_count, 0) >= v_max_escalations THEN
        RETURN jsonb_build_object('success', false, 'error', format('Maximum escalations (%s) reached', v_max_escalations));
    END IF;

    -- Check cooldown
    IF v_ticket.escalated_at IS NOT NULL THEN
        v_minutes_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 60;
        IF v_minutes_since_last_escalation < v_cooldown_minutes THEN
            RETURN jsonb_build_object('success', false, 'error', 
                format('Must wait %s more minutes before escalating', 
                    CEIL(v_cooldown_minutes - v_minutes_since_last_escalation)));
        END IF;
    END IF;

    -- Get allowed targets from global matrix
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

    -- Check target is allowed
    IF array_length(v_allowed_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_allowed_targets) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target team not in admin-allowed list');
    END IF;

    IF array_length(v_manager_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_manager_targets) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target team not in manager-allowed list');
    END IF;

    -- Get target team
    SELECT * INTO v_target_team
    FROM tenant_nojomarwa.teams
    WHERE id = p_target_team_id AND is_active = true;

    IF v_target_team IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target team not found or inactive');
    END IF;

    IF p_target_team_id = v_ticket.team_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to the same team');
    END IF;

    -- Check for pending extensions
    SELECT EXISTS (
        SELECT 1 FROM tenant_nojomarwa.sla_extension_requests
        WHERE ticket_id = p_ticket_id AND status = 'pending'
    ) INTO v_had_pending_extension;

    -- Cancel pending extensions
    UPDATE tenant_nojomarwa.sla_extension_requests
    SET 
        status = 'cancelled',
        reviewed_at = NOW(),
        review_notes = 'Cancelled due to ticket escalation'
    WHERE ticket_id = p_ticket_id
    AND status = 'pending';

    -- Get priority hours
    SELECT response_time_hours, COALESCE(resolution_time_hours, 72)
    INTO v_response_hours, v_resolution_hours
    FROM tenant_nojomarwa.ticket_priorities
    WHERE id = v_ticket.priority_id;
    
    v_response_hours := COALESCE(v_response_hours, 24);
    v_resolution_hours := COALESCE(v_resolution_hours, 72);

    -- Calculate SLA using TARGET TEAM's business hours
    v_new_response_due := public.calculate_business_hours_deadline(
        NOW(), 
        v_response_hours, 
        'tenant_nojomarwa',
        p_target_team_id
    );
    v_new_resolution_due := public.calculate_business_hours_deadline(
        NOW(), 
        v_resolution_hours, 
        'tenant_nojomarwa',
        p_target_team_id
    );

    v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

    -- Update the ticket
    UPDATE tenant_nojomarwa.tickets
    SET 
        status = 'open',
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

    -- ============================================================
    -- Record in escalation history
    -- FIX #1: ticket_escalation_history (not escalation_history)
    -- FIX #2: escalated_by (not escalated_by_user_id)
    -- FIX #3: NULL for previous_sla_status (tickets table has no sla_status column)
    -- ============================================================
    v_history_id := gen_random_uuid();
    INSERT INTO tenant_nojomarwa.ticket_escalation_history (
        id,
        ticket_id,
        escalation_number,
        from_team_id,
        from_team_name,
        to_team_id,
        to_team_name,
        escalated_by,
        escalated_by_name,
        escalated_by_role,
        reason,
        previous_response_due_at,
        previous_resolution_due_at,
        previous_sla_status,
        new_response_due_at,
        new_resolution_due_at,
        was_pending_extension_cancelled,
        created_at
    ) VALUES (
        v_history_id,
        p_ticket_id,
        v_new_escalation_count,
        v_ticket.team_id,
        v_source_team.name,
        p_target_team_id,
        v_target_team.name,
        v_user_id,
        v_user_name,
        v_user_role,
        COALESCE(p_reason, 'No reason provided'),
        v_ticket.response_due_at,
        v_ticket.resolution_due_at,
        NULL,  -- FIX #3: tickets table has no sla_status column
        v_new_response_due,
        v_new_resolution_due,
        v_had_pending_extension,
        NOW()
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Ticket escalated successfully',
        'history_id', v_history_id
    );
END;
$function$;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE '✅ FINAL HOTFIX APPLIED: escalate_ticket';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'Fixed issues:';
    RAISE NOTICE '  1. Table: escalation_history → ticket_escalation_history';
    RAISE NOTICE '  2. Column: escalated_by_user_id → escalated_by';
    RAISE NOTICE '  3. Column: v_ticket.sla_status → NULL (does not exist)';
    RAISE NOTICE '  4. Column: escalation_cooldown_minutes → escalation_cooldown_hours * 60';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'Schema: tenant_nojomarwa';
    RAISE NOTICE 'Status: Ready to test escalation approval';
    RAISE NOTICE '============================================';
END $$;
