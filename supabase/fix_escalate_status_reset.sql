-- ============================================================
-- FIX: Reset ticket status to 'open' on escalation
-- ============================================================
-- PROBLEM: After escalation, ticket stays in 'in_progress' but has
--          no assignee, so it doesn't appear in new team's queue.
-- 
-- SOLUTION: Reset status to 'open' when escalating so the ticket
--           appears in the new team's "open tickets" queue.
-- ============================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.escalate_ticket(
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

    -- Check if ticket is in a valid status for escalation
    IF v_ticket.status IN ('closed', 'resolved', 'cancelled') THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Cannot escalate tickets with status: ' || v_ticket.status
        );
    END IF;

    -- Get global settings
    SELECT * INTO v_global_settings
    FROM tenant_nojomarwa.global_escalation_settings
    LIMIT 1;

    IF v_global_settings IS NULL OR NOT v_global_settings.escalation_enabled THEN
        RETURN jsonb_build_object('success', false, 'error', 'Escalation is disabled');
    END IF;

    -- Get source team with settings
    SELECT * INTO v_source_team
    FROM tenant_nojomarwa.teams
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
            'error', format('Maximum escalations (%s) reached for this ticket', v_max_escalations)
        );
    END IF;

    -- Check cooldown period (in minutes)
    IF v_ticket.escalated_at IS NOT NULL AND v_cooldown_minutes > 0 THEN
        v_minutes_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 60;
        
        IF v_minutes_since_last_escalation < v_cooldown_minutes THEN
            RETURN jsonb_build_object(
                'success', false,
                'error', format('Escalation cooldown active. Please wait %s more minutes.',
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
    FROM tenant_nojomarwa.teams
    WHERE id = p_target_team_id AND is_active = true;

    IF v_target_team IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target team not found or inactive');
    END IF;

    -- Check if target team is the same as source
    IF p_target_team_id = v_ticket.team_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to the same team');
    END IF;

    -- Cancel any pending SLA extensions for this ticket
    UPDATE tenant_nojomarwa.sla_extension_requests
    SET 
        status = 'cancelled',
        reviewed_at = NOW(),
        review_notes = 'Cancelled due to ticket escalation'
    WHERE ticket_id = p_ticket_id
    AND status = 'pending';

    -- Calculate new escalation count
    v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

    -- ============================================================
    -- UPDATE THE TICKET
    -- CRITICAL FIX: Reset status to 'open' so ticket appears
    --               in the new team's queue!
    -- ============================================================
    UPDATE tenant_nojomarwa.tickets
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
        
        -- Reset SLA deadlines for new team
        response_due_at = NOW() + (
            SELECT COALESCE(p.response_time_hours, 24) * INTERVAL '1 hour'
            FROM tenant_nojomarwa.ticket_priorities p
            WHERE p.id = v_ticket.priority_id
        ),
        resolution_due_at = NOW() + (
            SELECT COALESCE(p.resolution_time_hours, 72) * INTERVAL '1 hour'
            FROM tenant_nojomarwa.ticket_priorities p
            WHERE p.id = v_ticket.priority_id
        ),
        updated_at = NOW()
    WHERE id = p_ticket_id;

    -- Record in escalation history
    INSERT INTO tenant_nojomarwa.ticket_escalation_history (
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
        (SELECT full_name FROM tenant_nojomarwa.users WHERE id = v_user_id),
        v_ticket.response_due_at,
        v_ticket.resolution_due_at,
        NOW() + (
            SELECT COALESCE(p.response_time_hours, 24) * INTERVAL '1 hour'
            FROM tenant_nojomarwa.ticket_priorities p
            WHERE p.id = v_ticket.priority_id
        ),
        NOW() + (
            SELECT COALESCE(p.resolution_time_hours, 72) * INTERVAL '1 hour'
            FROM tenant_nojomarwa.ticket_priorities p
            WHERE p.id = v_ticket.priority_id
        ),
        EXISTS (
            SELECT 1 FROM tenant_nojomarwa.sla_extension_requests
            WHERE ticket_id = p_ticket_id AND status = 'pending'
        )
    )
    RETURNING id INTO v_history_id;

    -- Create notification for target team manager
    IF v_target_team.manager_id IS NOT NULL THEN
        INSERT INTO tenant_nojomarwa.notifications (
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
            format('تم تصعيد التذكرة #%s إلى فريق %s', v_ticket.ticket_number, v_target_team.name),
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
$func$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION tenant_nojomarwa.escalate_ticket(UUID, UUID, TEXT) TO authenticated;

-- ============================================================
-- VERIFICATION
-- ============================================================
SELECT 'escalate_ticket function updated!' as status;
SELECT 'NEW FIX: status = ''open'' - ticket now appears in new team queue!' as critical_fix;
