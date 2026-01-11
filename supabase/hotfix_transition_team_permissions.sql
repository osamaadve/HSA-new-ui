-- ============================================================================
-- PRODUCTION HOTFIX: Update tenant_nojomarwa.transition_ticket_status
-- ============================================================================
-- Purpose: Add team permission checks (allow_agent_pending, allow_agent_close)
-- Date: 2026-01-11
-- Target: tenant_nojomarwa ONLY (other tenants already have this)
-- 
-- WHAT THIS FIXES:
-- - Agents can now be restricted from setting tickets to "pending" status
-- - Agents can now be restricted from setting tickets to "closed" status
-- - Manager-configured team permissions are now enforced at the database level
-- ============================================================================

-- Step 1: Replace the function with team permission logic
CREATE OR REPLACE FUNCTION tenant_nojomarwa.transition_ticket_status(
  p_ticket_id uuid,
  p_new_status character varying,
  p_reason text DEFAULT NULL,
  p_solution_summary text DEFAULT NULL,
  p_client_evaluation character varying DEFAULT NULL,
  p_client_evaluation_notes text DEFAULT NULL,
  p_client_evaluation_rating integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  v_ticket RECORD;
  v_user RECORD;
  v_can_transition boolean := false;
  v_old_status character varying;
  v_result jsonb;
  v_team_manager_id uuid;
  -- NEW: Team permission variables
  v_team_permissions JSONB;
  v_allow_agent_pending BOOLEAN;
  v_allow_agent_close BOOLEAN;
BEGIN
  -- Get current user info
  SELECT * INTO v_user FROM tenant_nojomarwa.users WHERE auth_user_id = auth.uid();
  
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'User not found or not authenticated';
  END IF;
  
  -- Get ticket with current status (with row lock)
  SELECT * INTO v_ticket FROM tenant_nojomarwa.tickets WHERE id = p_ticket_id FOR UPDATE;
  
  IF v_ticket IS NULL THEN
    RAISE EXCEPTION 'Ticket not found';
  END IF;
  
  v_old_status := v_ticket.status;
  
  -- ====================================
  -- NEW: Get team permissions
  -- ====================================
  IF v_ticket.team_id IS NOT NULL THEN
    SELECT COALESCE(status_permissions, '{"allow_agent_pending": true, "allow_agent_close": false}'::jsonb)
    INTO v_team_permissions
    FROM tenant_nojomarwa.teams WHERE id = v_ticket.team_id;
  ELSE
    v_team_permissions := '{"allow_agent_pending": true, "allow_agent_close": false}'::jsonb;
  END IF;
  
  v_allow_agent_pending := COALESCE((v_team_permissions->>'allow_agent_pending')::boolean, true);
  v_allow_agent_close := COALESCE((v_team_permissions->>'allow_agent_close')::boolean, false);
  
  -- ====================================
  -- STRICT BLOCK: Closed tickets are READ-ONLY for agents
  -- ====================================
  IF v_ticket.status = 'closed' AND v_user.role = 'support_agent' THEN
    RAISE EXCEPTION 'التذاكر المغلقة للقراءة فقط. لا يمكن تغيير حالتها.';
  END IF;
  
  -- ====================================
  -- STRICT BLOCK: Solved tickets are READ-ONLY for agents
  -- Only requester (client) or manager can change
  -- ====================================
  IF v_ticket.status IN ('solved', 'resolved') AND v_user.role = 'support_agent' THEN
    RAISE EXCEPTION 'لا يمكن للموظف تغيير حالة التذكرة المحلولة. يجب انتظار تقييم العميل.';
  END IF;
  
  -- Normalize: treat 'resolved' and 'solved' as equivalent
  IF v_old_status = 'resolved' THEN
    v_old_status := 'solved';
  END IF;
  IF p_new_status = 'resolved' THEN
    p_new_status := 'solved';
  END IF;
  
  -- Skip if status is already the target
  IF v_ticket.status = p_new_status THEN
    RETURN jsonb_build_object(
      'success', true,
      'message', 'Status already set to ' || p_new_status,
      'ticket_id', p_ticket_id,
      'status', p_new_status
    );
  END IF;
  
  -- ====================================
  -- VALIDATION: Check transition rules
  -- ====================================
  
  CASE
    -- open → in_progress
    WHEN v_old_status = 'open' AND p_new_status = 'in_progress' THEN
      v_can_transition := v_user.role IN ('support_agent', 'support_manager', 'system_admin');
      IF v_ticket.assignee_id IS NULL THEN
        RAISE EXCEPTION 'Ticket must have an assignee before moving to in_progress';
      END IF;
      
    -- in_progress → open (BLOCKED for agents - cannot go back)
    WHEN v_old_status = 'in_progress' AND p_new_status = 'open' THEN
      -- Only managers can revert to open
      v_can_transition := v_user.role IN ('support_manager', 'system_admin');
      IF v_user.role = 'support_agent' THEN
        RAISE EXCEPTION 'لا يمكن للموظف إعادة التذكرة إلى حالة مفتوحة';
      END IF;
      
    -- in_progress → pending
    WHEN v_old_status = 'in_progress' AND p_new_status = 'pending' THEN
      v_can_transition := v_user.role IN ('support_agent', 'support_manager', 'system_admin');
      
      -- ========== NEW: Check PENDING permission from team settings ==========
      IF v_user.role = 'support_agent' AND NOT v_allow_agent_pending THEN
        RAISE EXCEPTION 'لا يُسمح للموظفين في هذا الفريق بتعليق التذاكر. تواصل مع المدير.';
      END IF;
      
      IF p_reason IS NULL OR trim(p_reason) = '' THEN
        RAISE EXCEPTION 'Reason required when moving ticket to pending status';
      END IF;
      
      -- Log pending notification for manager (notify agent's team manager, not ticket's team manager)
      IF v_user.role = 'support_agent' THEN
        -- Get AGENT'S team manager (not ticket's team manager)
        SELECT manager_id INTO v_team_manager_id 
        FROM tenant_nojomarwa.teams WHERE id = v_user.team_id;
        
        -- Insert pending notification with agent's team info
        INSERT INTO tenant_nojomarwa.pending_status_notifications (
          ticket_id, agent_id, reason, team_id, manager_id
        ) VALUES (
          p_ticket_id, v_user.id, p_reason, v_user.team_id, v_team_manager_id
        );
      END IF;
      
    -- pending → in_progress (ticket resumed from pending)
    WHEN v_old_status = 'pending' AND p_new_status = 'in_progress' THEN
      v_can_transition := v_user.role IN ('support_agent', 'support_manager', 'system_admin');
      
      -- Close any pending notifications for this ticket (agent resumed work)
      UPDATE tenant_nojomarwa.pending_status_notifications
      SET action = 'auto_closed',
          action_at = NOW(),
          action_by = v_user.id,
          action_notes = COALESCE(p_reason, 'تم استئناف العمل على التذكرة')
      WHERE ticket_id = p_ticket_id 
        AND action IS NULL;
      
    -- pending → solved
    WHEN v_old_status = 'pending' AND p_new_status = 'solved' THEN
      v_can_transition := v_user.role IN ('support_agent', 'support_manager', 'system_admin');
      IF p_solution_summary IS NULL OR trim(p_solution_summary) = '' THEN
        RAISE EXCEPTION 'Solution summary required when marking ticket as solved';
      END IF;
      IF length(trim(p_solution_summary)) < 30 THEN
        RAISE EXCEPTION 'Solution summary must be at least 30 characters';
      END IF;
      
      -- Close any pending notifications for this ticket (ticket solved)
      UPDATE tenant_nojomarwa.pending_status_notifications
      SET action = 'auto_closed',
          action_at = NOW(),
          action_by = v_user.id,
          action_notes = 'تم حل التذكرة'
      WHERE ticket_id = p_ticket_id 
        AND action IS NULL;
      
    -- in_progress → solved
    WHEN v_old_status = 'in_progress' AND p_new_status = 'solved' THEN
      v_can_transition := v_user.role IN ('support_agent', 'support_manager', 'system_admin');
      IF p_solution_summary IS NULL OR trim(p_solution_summary) = '' THEN
        RAISE EXCEPTION 'Solution summary required when marking ticket as solved';
      END IF;
      IF length(trim(p_solution_summary)) < 30 THEN
        RAISE EXCEPTION 'Solution summary must be at least 30 characters';
      END IF;
      
    -- solved → closed (client accepts)
    WHEN v_old_status = 'solved' AND p_new_status = 'closed' THEN
      -- Only requester can accept solution
      IF v_user.id = v_ticket.requester_id THEN
        v_can_transition := true;
        IF p_client_evaluation IS NULL OR p_client_evaluation != 'accepted' THEN
          RAISE EXCEPTION 'Client evaluation must be set to accepted';
        END IF;
      -- Managers can force close with override
      ELSIF v_user.role IN ('support_manager', 'system_admin') AND p_reason IS NOT NULL THEN
        v_can_transition := true;
      ELSE
        RAISE EXCEPTION 'Only the ticket requester can mark a solved ticket as closed via evaluation';
      END IF;
      
    -- solved → in_progress (client rejects ONLY - NOT agent)
    WHEN v_old_status = 'solved' AND p_new_status = 'in_progress' THEN
      -- Only requester (client) can reject solution
      IF v_user.id = v_ticket.requester_id THEN
        v_can_transition := true;
        IF p_client_evaluation IS NULL OR p_client_evaluation != 'rejected' THEN
          RAISE EXCEPTION 'Client evaluation must be set to rejected';
        END IF;
        IF p_client_evaluation_notes IS NULL OR trim(p_client_evaluation_notes) = '' THEN
          RAISE EXCEPTION 'Rejection reason required';
        END IF;
        IF length(trim(p_client_evaluation_notes)) < 20 THEN
          RAISE EXCEPTION 'Rejection reason must be at least 20 characters';
        END IF;
      -- Managers can revert on behalf of client
      ELSIF v_user.role IN ('support_manager', 'system_admin') THEN
        v_can_transition := true;
      ELSE
        -- BLOCK: Agents cannot revert from solved
        RAISE EXCEPTION 'لا يمكن للموظف تغيير حالة التذكرة المحلولة';
      END IF;
      
    -- Force close (manager override) - NOT for agents unless team permits
    WHEN p_new_status = 'closed' THEN
      -- ========== NEW: Check CLOSE permission from team settings ==========
      IF v_user.role = 'support_agent' AND NOT v_allow_agent_close THEN
        RAISE EXCEPTION 'لا يُسمح للموظفين في هذا الفريق بإغلاق التذاكر. تواصل مع المدير.';
      END IF;
      
      -- Agents with permission OR managers can close
      IF v_user.role = 'support_agent' AND v_allow_agent_close THEN
        v_can_transition := true;
      ELSE
        v_can_transition := v_user.role IN ('support_manager', 'system_admin');
      END IF;
      
      IF v_old_status = 'solved' THEN
        RAISE EXCEPTION 'Cannot force close a ticket awaiting client evaluation. Resolve evaluation first or move back to in_progress.';
      END IF;
      IF p_reason IS NULL OR trim(p_reason) = '' THEN
        RAISE EXCEPTION 'Reason required when force closing a ticket';
      END IF;
      
    -- Reopen closed ticket (MANAGERS ONLY - NOT agents)
    WHEN v_ticket.status = 'closed' AND p_new_status IN ('open', 'in_progress') THEN
      -- CHANGED: Only managers can reopen, NOT anyone
      v_can_transition := v_user.role IN ('support_manager', 'system_admin');
      IF v_user.role = 'support_agent' THEN
        RAISE EXCEPTION 'لا يمكن للموظف إعادة فتح التذاكر المغلقة';
      END IF;
      IF p_reason IS NULL OR trim(p_reason) = '' THEN
        RAISE EXCEPTION 'Reason required when reopening a ticket';
      END IF;
      
    ELSE
      RAISE EXCEPTION 'Invalid status transition: % → %', v_ticket.status, p_new_status;
  END CASE;
  
  IF NOT v_can_transition THEN
    RAISE EXCEPTION 'Permission denied for transition: % → % (role: %)', v_ticket.status, p_new_status, v_user.role;
  END IF;
  
  -- ====================================
  -- UPDATE: Apply status change
  -- ====================================
  
  UPDATE tenant_nojomarwa.tickets
  SET 
    status = p_new_status,
    updated_at = now(),
    -- Set solved_at when moving to solved
    solved_at = CASE 
      WHEN p_new_status = 'solved' THEN now()
      WHEN p_new_status = 'in_progress' AND v_ticket.status IN ('solved', 'resolved') THEN NULL
      ELSE solved_at 
    END,
    -- Set resolved_at for backward compatibility
    resolved_at = CASE 
      WHEN p_new_status = 'solved' THEN now()
      WHEN p_new_status = 'in_progress' AND v_ticket.status IN ('solved', 'resolved') THEN NULL
      ELSE resolved_at 
    END,
    -- Set closed_at timestamp
    closed_at = CASE 
      WHEN p_new_status = 'closed' THEN now()
      WHEN p_new_status != 'closed' THEN NULL
      ELSE closed_at 
    END,
    -- Update client evaluation fields
    client_evaluation = COALESCE(p_client_evaluation, client_evaluation),
    client_evaluation_at = CASE 
      WHEN p_client_evaluation IS NOT NULL THEN now()
      ELSE client_evaluation_at 
    END,
    client_evaluation_notes = COALESCE(p_client_evaluation_notes, client_evaluation_notes),
    client_evaluation_rating = COALESCE(p_client_evaluation_rating, client_evaluation_rating)
  WHERE id = p_ticket_id;
  
  -- ====================================
  -- LOG: Record status transition
  -- ====================================
  
  INSERT INTO tenant_nojomarwa.ticket_status_history (
    ticket_id, 
    from_status, 
    to_status, 
    changed_by, 
    changed_by_role, 
    reason, 
    solution_summary,
    metadata
  ) VALUES (
    p_ticket_id, 
    v_ticket.status,
    p_new_status, 
    v_user.id, 
    v_user.role, 
    p_reason,
    p_solution_summary,
    jsonb_build_object(
      'client_evaluation', p_client_evaluation,
      'client_evaluation_notes', p_client_evaluation_notes,
      'client_evaluation_rating', p_client_evaluation_rating
    )
  );
  
  -- ====================================
  -- RETURN: Success response
  -- ====================================
  
  v_result := jsonb_build_object(
    'success', true,
    'ticket_id', p_ticket_id,
    'old_status', v_ticket.status,
    'new_status', p_new_status,
    'changed_by', v_user.id,
    'changed_by_name', v_user.full_name,
    'changed_at', now(),
    'requires_client_action', (p_new_status IN ('solved', 'resolved'))
  );
  
  RETURN v_result;
END;
$func$;

-- ============================================================================
-- VERIFICATION: Confirm the fix was applied (returns visible results)
-- ============================================================================

SELECT 
    CASE 
        WHEN pg_get_functiondef(p.oid) LIKE '%v_user.team_id%' 
         AND pg_get_functiondef(p.oid) LIKE '%allow_agent_pending%'
         AND pg_get_functiondef(p.oid) LIKE '%allow_agent_close%'
         AND pg_get_functiondef(p.oid) LIKE '%auto_closed%'
        THEN '✅ HOTFIX APPLIED SUCCESSFULLY'
        ELSE '❌ HOTFIX FAILED - Re-run the script'
    END as status,
    pg_get_functiondef(p.oid) LIKE '%v_user.team_id%' as uses_agent_team,
    pg_get_functiondef(p.oid) LIKE '%allow_agent_pending%' as has_pending_check,
    pg_get_functiondef(p.oid) LIKE '%allow_agent_close%' as has_close_check,
    pg_get_functiondef(p.oid) LIKE '%auto_closed%' as has_auto_close
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname = 'transition_ticket_status';

-- ============================================================================
-- END OF HOTFIX
-- ============================================================================
