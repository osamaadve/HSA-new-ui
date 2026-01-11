-- ============================================================
-- Migration: 20260110000003_agent_status_control.sql
-- Purpose: Implement agent ticket status control restrictions
-- ============================================================
-- Changes:
-- 1. Modify transition_ticket_status: Block agents from reopening closed
-- 2. Modify transition_ticket_status: Block agents from changing solved
-- 3. Add pending_status_notifications table for manager review
-- 4. Add notify_manager_on_pending to ticket status workflow
-- ============================================================

-- ============================================================
-- PART 1: Create pending_status_notifications table
-- ============================================================

-- Template function to create table in any schema
CREATE OR REPLACE FUNCTION create_pending_status_notifications_table(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I.pending_status_notifications (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
            agent_id UUID NOT NULL REFERENCES %I.users(id),
            reason TEXT NOT NULL,
            team_id UUID REFERENCES %I.teams(id),
            manager_id UUID REFERENCES %I.users(id),
            
            -- Manager action
            action VARCHAR(20) DEFAULT NULL, -- NULL (pending review), ''rejected'', ''reassigned''
            action_by UUID REFERENCES %I.users(id),
            action_notes TEXT,
            new_assignee_id UUID REFERENCES %I.users(id),
            
            -- Timestamps
            created_at TIMESTAMPTZ DEFAULT NOW(),
            reviewed_at TIMESTAMPTZ
        );

        -- Index for quick lookup
        CREATE INDEX IF NOT EXISTS idx_pending_status_notifications_ticket 
            ON %I.pending_status_notifications(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_pending_status_notifications_manager 
            ON %I.pending_status_notifications(manager_id) WHERE action IS NULL;
        CREATE INDEX IF NOT EXISTS idx_pending_status_notifications_team 
            ON %I.pending_status_notifications(team_id) WHERE action IS NULL;
    ', 
    schema_name, schema_name, schema_name, schema_name, schema_name, 
    schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Created pending_status_notifications table for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Create for tenant_nojomarwa
SELECT create_pending_status_notifications_table('tenant_nojomarwa');

-- Create for other tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM public.tenants WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF tenant_record.schema_name != 'tenant_nojomarwa' THEN
            PERFORM create_pending_status_notifications_table(tenant_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- ============================================================
-- PART 2: Update transition_ticket_status function
-- Block agents from: reopening closed, changing from solved
-- ============================================================

CREATE OR REPLACE FUNCTION update_transition_ticket_status_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    CREATE OR REPLACE FUNCTION %I.transition_ticket_status(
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
    BEGIN
      -- Get current user info
      SELECT * INTO v_user FROM %I.users WHERE auth_user_id = auth.uid();
      
      IF v_user IS NULL THEN
        RAISE EXCEPTION ''User not found or not authenticated'';
      END IF;
      
      -- Get ticket with current status (with row lock)
      SELECT * INTO v_ticket FROM %I.tickets WHERE id = p_ticket_id FOR UPDATE;
      
      IF v_ticket IS NULL THEN
        RAISE EXCEPTION ''Ticket not found'';
      END IF;
      
      v_old_status := v_ticket.status;
      
      -- ====================================
      -- STRICT BLOCK: Closed tickets are READ-ONLY for agents
      -- ====================================
      IF v_ticket.status = ''closed'' AND v_user.role = ''support_agent'' THEN
        RAISE EXCEPTION ''التذاكر المغلقة للقراءة فقط. لا يمكن تغيير حالتها.'';
      END IF;
      
      -- ====================================
      -- STRICT BLOCK: Solved tickets are READ-ONLY for agents
      -- Only requester (client) or manager can change
      -- ====================================
      IF v_ticket.status IN (''solved'', ''resolved'') AND v_user.role = ''support_agent'' THEN
        RAISE EXCEPTION ''لا يمكن للموظف تغيير حالة التذكرة المحلولة. يجب انتظار تقييم العميل.'';
      END IF;
      
      -- Normalize: treat ''resolved'' and ''solved'' as equivalent
      IF v_old_status = ''resolved'' THEN
        v_old_status := ''solved'';
      END IF;
      IF p_new_status = ''resolved'' THEN
        p_new_status := ''solved'';
      END IF;
      
      -- Skip if status is already the target
      IF v_ticket.status = p_new_status THEN
        RETURN jsonb_build_object(
          ''success'', true,
          ''message'', ''Status already set to '' || p_new_status,
          ''ticket_id'', p_ticket_id,
          ''status'', p_new_status
        );
      END IF;
      
      -- ====================================
      -- VALIDATION: Check transition rules
      -- ====================================
      
      CASE
        -- open → in_progress
        WHEN v_old_status = ''open'' AND p_new_status = ''in_progress'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF v_ticket.assignee_id IS NULL THEN
            RAISE EXCEPTION ''Ticket must have an assignee before moving to in_progress'';
          END IF;
          
        -- in_progress → open (BLOCKED for agents - cannot go back)
        WHEN v_old_status = ''in_progress'' AND p_new_status = ''open'' THEN
          -- Only managers can revert to open
          v_can_transition := v_user.role IN (''support_manager'', ''system_admin'');
          IF v_user.role = ''support_agent'' THEN
            RAISE EXCEPTION ''لا يمكن للموظف إعادة التذكرة إلى حالة مفتوحة'';
          END IF;
          
        -- in_progress → pending
        WHEN v_old_status = ''in_progress'' AND p_new_status = ''pending'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when moving ticket to pending status'';
          END IF;
          
          -- Log pending notification for manager
          IF v_user.role = ''support_agent'' THEN
            -- Get team manager
            SELECT manager_id INTO v_team_manager_id 
            FROM %I.teams WHERE id = v_ticket.team_id;
            
            -- Insert pending notification
            INSERT INTO %I.pending_status_notifications (
              ticket_id, agent_id, reason, team_id, manager_id
            ) VALUES (
              p_ticket_id, v_user.id, p_reason, v_ticket.team_id, v_team_manager_id
            );
          END IF;
          
        -- pending → in_progress
        WHEN v_old_status = ''pending'' AND p_new_status = ''in_progress'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          
        -- pending → solved
        WHEN v_old_status = ''pending'' AND p_new_status = ''solved'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF p_solution_summary IS NULL OR trim(p_solution_summary) = '''' THEN
            RAISE EXCEPTION ''Solution summary required when marking ticket as solved'';
          END IF;
          IF length(trim(p_solution_summary)) < 30 THEN
            RAISE EXCEPTION ''Solution summary must be at least 30 characters'';
          END IF;
          
        -- in_progress → solved
        WHEN v_old_status = ''in_progress'' AND p_new_status = ''solved'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF p_solution_summary IS NULL OR trim(p_solution_summary) = '''' THEN
            RAISE EXCEPTION ''Solution summary required when marking ticket as solved'';
          END IF;
          IF length(trim(p_solution_summary)) < 30 THEN
            RAISE EXCEPTION ''Solution summary must be at least 30 characters'';
          END IF;
          
        -- solved → closed (client accepts)
        WHEN v_old_status = ''solved'' AND p_new_status = ''closed'' THEN
          -- Only requester can accept solution
          IF v_user.id = v_ticket.requester_id THEN
            v_can_transition := true;
            IF p_client_evaluation IS NULL OR p_client_evaluation != ''accepted'' THEN
              RAISE EXCEPTION ''Client evaluation must be set to accepted'';
            END IF;
          -- Managers can force close with override
          ELSIF v_user.role IN (''support_manager'', ''system_admin'') AND p_reason IS NOT NULL THEN
            v_can_transition := true;
          ELSE
            RAISE EXCEPTION ''Only the ticket requester can mark a solved ticket as closed via evaluation'';
          END IF;
          
        -- solved → in_progress (client rejects ONLY - NOT agent)
        WHEN v_old_status = ''solved'' AND p_new_status = ''in_progress'' THEN
          -- Only requester (client) can reject solution
          IF v_user.id = v_ticket.requester_id THEN
            v_can_transition := true;
            IF p_client_evaluation IS NULL OR p_client_evaluation != ''rejected'' THEN
              RAISE EXCEPTION ''Client evaluation must be set to rejected'';
            END IF;
            IF p_client_evaluation_notes IS NULL OR trim(p_client_evaluation_notes) = '''' THEN
              RAISE EXCEPTION ''Rejection reason required'';
            END IF;
            IF length(trim(p_client_evaluation_notes)) < 20 THEN
              RAISE EXCEPTION ''Rejection reason must be at least 20 characters'';
            END IF;
          -- Managers can revert on behalf of client
          ELSIF v_user.role IN (''support_manager'', ''system_admin'') THEN
            v_can_transition := true;
          ELSE
            -- BLOCK: Agents cannot revert from solved
            RAISE EXCEPTION ''لا يمكن للموظف تغيير حالة التذكرة المحلولة'';
          END IF;
          
        -- Force close (manager override)
        WHEN p_new_status = ''closed'' THEN
          v_can_transition := v_user.role IN (''support_manager'', ''system_admin'');
          IF v_old_status = ''solved'' THEN
            RAISE EXCEPTION ''Cannot force close a ticket awaiting client evaluation. Resolve evaluation first or move back to in_progress.'';
          END IF;
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when force closing a ticket'';
          END IF;
          
        -- Reopen closed ticket (MANAGERS ONLY - NOT agents)
        WHEN v_ticket.status = ''closed'' AND p_new_status IN (''open'', ''in_progress'') THEN
          -- CHANGED: Only managers can reopen, NOT anyone
          v_can_transition := v_user.role IN (''support_manager'', ''system_admin'');
          IF v_user.role = ''support_agent'' THEN
            RAISE EXCEPTION ''لا يمكن للموظف إعادة فتح التذاكر المغلقة'';
          END IF;
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when reopening a ticket'';
          END IF;
          
        ELSE
          RAISE EXCEPTION ''Invalid status transition: %% → %%'', v_ticket.status, p_new_status;
      END CASE;
      
      IF NOT v_can_transition THEN
        RAISE EXCEPTION ''Permission denied for transition: %% → %% (role: %%)'', v_ticket.status, p_new_status, v_user.role;
      END IF;
      
      -- ====================================
      -- UPDATE: Apply status change
      -- ====================================
      
      UPDATE %I.tickets
      SET 
        status = p_new_status,
        updated_at = now(),
        -- Set solved_at when moving to solved
        solved_at = CASE 
          WHEN p_new_status = ''solved'' THEN now()
          WHEN p_new_status = ''in_progress'' AND v_ticket.status IN (''solved'', ''resolved'') THEN NULL
          ELSE solved_at 
        END,
        -- Set resolved_at for backward compatibility
        resolved_at = CASE 
          WHEN p_new_status = ''solved'' THEN now()
          WHEN p_new_status = ''in_progress'' AND v_ticket.status IN (''solved'', ''resolved'') THEN NULL
          ELSE resolved_at 
        END,
        -- Set closed_at timestamp
        closed_at = CASE 
          WHEN p_new_status = ''closed'' THEN now()
          WHEN p_new_status != ''closed'' THEN NULL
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
      
      INSERT INTO %I.ticket_status_history (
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
          ''client_evaluation'', p_client_evaluation,
          ''client_evaluation_notes'', p_client_evaluation_notes,
          ''client_evaluation_rating'', p_client_evaluation_rating
        )
      );
      
      -- ====================================
      -- RETURN: Success response
      -- ====================================
      
      v_result := jsonb_build_object(
        ''success'', true,
        ''ticket_id'', p_ticket_id,
        ''old_status'', v_ticket.status,
        ''new_status'', p_new_status,
        ''changed_by'', v_user.id,
        ''changed_by_name'', v_user.full_name,
        ''changed_at'', now(),
        ''requires_client_action'', (p_new_status IN (''solved'', ''resolved''))
      );
      
      RETURN v_result;
    END;
    $func$;
  ', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

  RAISE NOTICE 'Updated transition_ticket_status for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to tenant_nojomarwa
SELECT update_transition_ticket_status_for_schema('tenant_nojomarwa');

-- Apply to other schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM public.tenants WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF tenant_record.schema_name != 'tenant_nojomarwa' THEN
            PERFORM update_transition_ticket_status_for_schema(tenant_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- Apply to templates
SELECT update_transition_ticket_status_for_schema('tenant_nojomarwa');
SELECT update_transition_ticket_status_for_schema('template_hotel');
SELECT update_transition_ticket_status_for_schema('template_hospital');
SELECT update_transition_ticket_status_for_schema('template_software');
SELECT update_transition_ticket_status_for_schema('template_education');
SELECT update_transition_ticket_status_for_schema('template_retail');
SELECT update_transition_ticket_status_for_schema('template_realestate');
SELECT update_transition_ticket_status_for_schema('template_manufacturing');
SELECT update_transition_ticket_status_for_schema('template_finance');

-- ============================================================
-- PART 3: Create function to get pending tickets for manager
-- ============================================================

CREATE OR REPLACE FUNCTION create_get_pending_status_notifications_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    CREATE OR REPLACE FUNCTION %I.get_pending_status_notifications(
      p_manager_id UUID DEFAULT NULL
    )
    RETURNS JSONB
    LANGUAGE plpgsql
    SECURITY DEFINER
    AS $func$
    DECLARE
      v_user RECORD;
      v_managed_teams UUID[];
      v_result JSONB;
    BEGIN
      -- Get current user
      SELECT * INTO v_user FROM %I.users WHERE auth_user_id = auth.uid();
      
      IF v_user IS NULL THEN
        RAISE EXCEPTION ''User not found'';
      END IF;
      
      -- Check role
      IF v_user.role NOT IN (''support_manager'', ''system_admin'') THEN
        RAISE EXCEPTION ''Permission denied'';
      END IF;
      
      -- Get teams managed by this manager
      SELECT ARRAY_AGG(id) INTO v_managed_teams
      FROM %I.teams 
      WHERE manager_id = v_user.id;
      
      -- Get pending notifications for managed teams
      SELECT jsonb_agg(
        jsonb_build_object(
          ''id'', n.id,
          ''ticket_id'', n.ticket_id,
          ''ticket_number'', t.ticket_number,
          ''ticket_subject'', t.subject,
          ''agent_id'', n.agent_id,
          ''agent_name'', u.full_name,
          ''reason'', n.reason,
          ''team_name'', tm.name,
          ''created_at'', n.created_at
        ) ORDER BY n.created_at DESC
      ) INTO v_result
      FROM %I.pending_status_notifications n
      JOIN %I.tickets t ON n.ticket_id = t.id
      JOIN %I.users u ON n.agent_id = u.id
      LEFT JOIN %I.teams tm ON n.team_id = tm.id
      WHERE n.action IS NULL
        AND n.team_id = ANY(v_managed_teams);
      
      RETURN COALESCE(v_result, ''[]''::jsonb);
    END;
    $func$;
  ', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

  RAISE NOTICE 'Created get_pending_status_notifications for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to schemas
SELECT create_get_pending_status_notifications_for_schema('tenant_nojomarwa');

-- ============================================================
-- PART 4: Create function for manager to reject/reassign pending
-- ============================================================

CREATE OR REPLACE FUNCTION create_review_pending_status_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    CREATE OR REPLACE FUNCTION %I.review_pending_status(
      p_notification_id UUID,
      p_action VARCHAR(20), -- ''reject'' or ''reassign''
      p_notes TEXT DEFAULT NULL,
      p_new_assignee_id UUID DEFAULT NULL
    )
    RETURNS JSONB
    LANGUAGE plpgsql
    SECURITY DEFINER
    AS $func$
    DECLARE
      v_user RECORD;
      v_notification RECORD;
      v_ticket RECORD;
      v_managed_teams UUID[];
    BEGIN
      -- Get current user
      SELECT * INTO v_user FROM %I.users WHERE auth_user_id = auth.uid();
      
      IF v_user IS NULL THEN
        RAISE EXCEPTION ''User not found'';
      END IF;
      
      -- Check role
      IF v_user.role NOT IN (''support_manager'', ''system_admin'') THEN
        RAISE EXCEPTION ''Permission denied'';
      END IF;
      
      -- Get notification
      SELECT * INTO v_notification 
      FROM %I.pending_status_notifications 
      WHERE id = p_notification_id;
      
      IF v_notification IS NULL THEN
        RAISE EXCEPTION ''Notification not found'';
      END IF;
      
      IF v_notification.action IS NOT NULL THEN
        RAISE EXCEPTION ''Already reviewed'';
      END IF;
      
      -- Verify manager has access to this team
      SELECT ARRAY_AGG(id) INTO v_managed_teams
      FROM %I.teams WHERE manager_id = v_user.id;
      
      IF NOT v_notification.team_id = ANY(v_managed_teams) THEN
        RAISE EXCEPTION ''Permission denied for this team'';
      END IF;
      
      -- Handle action
      IF p_action = ''reject'' THEN
        -- Revert ticket to in_progress
        UPDATE %I.tickets 
        SET status = ''in_progress'', updated_at = now()
        WHERE id = v_notification.ticket_id;
        
        -- Update notification
        UPDATE %I.pending_status_notifications
        SET action = ''rejected'', 
            action_by = v_user.id, 
            action_notes = p_notes,
            reviewed_at = now()
        WHERE id = p_notification_id;
        
        -- Notify agent
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES (
          v_notification.agent_id,
          ''pending_rejected'',
          ''تم رفض تعليق التذكرة'',
          COALESCE(p_notes, ''تم رفض طلب تعليق التذكرة من قبل المدير''),
          ''high'',
          jsonb_build_object(''ticket_id'', v_notification.ticket_id)
        );
        
      ELSIF p_action = ''reassign'' THEN
        IF p_new_assignee_id IS NULL THEN
          RAISE EXCEPTION ''New assignee required for reassignment'';
        END IF;
        
        -- Reassign ticket
        UPDATE %I.tickets 
        SET assignee_id = p_new_assignee_id, 
            status = ''in_progress'',
            updated_at = now()
        WHERE id = v_notification.ticket_id;
        
        -- Update notification
        UPDATE %I.pending_status_notifications
        SET action = ''reassigned'', 
            action_by = v_user.id, 
            action_notes = p_notes,
            new_assignee_id = p_new_assignee_id,
            reviewed_at = now()
        WHERE id = p_notification_id;
        
        -- Notify original agent
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES (
          v_notification.agent_id,
          ''ticket_reassigned'',
          ''تم إعادة إسناد التذكرة'',
          ''تم إعادة إسناد التذكرة لموظف آخر'',
          ''medium'',
          jsonb_build_object(''ticket_id'', v_notification.ticket_id)
        );
        
        -- Notify new assignee
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES (
          p_new_assignee_id,
          ''ticket_assigned'',
          ''تم إسناد تذكرة جديدة إليك'',
          ''تم إسناد تذكرة كانت معلقة إليك'',
          ''high'',
          jsonb_build_object(''ticket_id'', v_notification.ticket_id)
        );
        
      ELSE
        RAISE EXCEPTION ''Invalid action. Use reject or reassign'';
      END IF;
      
      RETURN jsonb_build_object(
        ''success'', true,
        ''action'', p_action,
        ''ticket_id'', v_notification.ticket_id
      );
    END;
    $func$;
  ', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, 
     schema_name, schema_name, schema_name, schema_name, schema_name);

  RAISE NOTICE 'Created review_pending_status for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to schemas
SELECT create_review_pending_status_for_schema('tenant_nojomarwa');

-- ============================================================
-- PART 5: Public wrapper functions
-- ============================================================

-- Wrapper for get_pending_status_notifications
CREATE OR REPLACE FUNCTION public.get_pending_status_notifications(
  p_tenant_id UUID,
  p_manager_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSONB;
BEGIN
  SELECT schema_name INTO v_schema_name FROM public.tenants WHERE id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  EXECUTE format('SELECT %I.get_pending_status_notifications($1)', v_schema_name)
  INTO v_result
  USING p_manager_id;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pending_status_notifications(UUID, UUID) TO authenticated;

-- Wrapper for review_pending_status
CREATE OR REPLACE FUNCTION public.review_pending_status(
  p_tenant_id UUID,
  p_notification_id UUID,
  p_action VARCHAR(20),
  p_notes TEXT DEFAULT NULL,
  p_new_assignee_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSONB;
BEGIN
  SELECT schema_name INTO v_schema_name FROM public.tenants WHERE id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  EXECUTE format('SELECT %I.review_pending_status($1, $2, $3, $4)', v_schema_name)
  INTO v_result
  USING p_notification_id, p_action, p_notes, p_new_assignee_id;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.review_pending_status(UUID, UUID, VARCHAR, TEXT, UUID) TO authenticated;

-- ============================================================
-- VERIFICATION
-- ============================================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '============================================';
  RAISE NOTICE 'MIGRATION COMPLETED: Agent Status Control';
  RAISE NOTICE '============================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Changes Applied:';
  RAISE NOTICE '  ✅ Agents CANNOT reopen closed tickets';
  RAISE NOTICE '  ✅ Agents CANNOT change status after marking solved';
  RAISE NOTICE '  ✅ Agents CANNOT go from in_progress back to open';
  RAISE NOTICE '  ✅ pending_status_notifications table created';
  RAISE NOTICE '  ✅ Manager notification on pending status';
  RAISE NOTICE '  ✅ Manager can reject or reassign pending tickets';
  RAISE NOTICE '';
END $$;
