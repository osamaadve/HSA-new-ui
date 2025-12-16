-- =====================================================
-- DASHBOARD STATISTICS FUNCTIONS
-- =====================================================
-- Functions for agent and manager dashboard stats
-- Created for Role-Based UI implementation
-- =====================================================

-- =====================================================
-- 1. AGENT DASHBOARD STATS
-- =====================================================
-- Returns KPIs for a specific agent

CREATE OR REPLACE FUNCTION get_agent_dashboard_stats(
  p_tenant_id UUID,
  p_agent_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT json_build_object(
      ''assigned_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status IN (''open'', ''in_progress'', ''pending'')
      ),
      ''in_progress'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status = ''in_progress''
      ),
      ''pending'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status = ''pending''
      ),
      ''resolved_today'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status = ''resolved''
        AND DATE(resolved_at) = CURRENT_DATE
      ),
      ''resolved_this_week'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status = ''resolved''
        AND resolved_at >= DATE_TRUNC(''week'', CURRENT_DATE)
      ),
      ''sla_at_risk'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status IN (''open'', ''in_progress'')
        AND sla_deadline IS NOT NULL
        AND sla_deadline <= NOW() + INTERVAL ''1 hour''
        AND sla_deadline > NOW()
      ),
      ''sla_breached'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status IN (''open'', ''in_progress'')
        AND sla_deadline IS NOT NULL
        AND sla_deadline < NOW()
      ),
      ''avg_response_time_minutes'', (
        SELECT COALESCE(
          AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 60),
          0
        )::INTEGER
        FROM %I.tickets 
        WHERE assignee_id = $1 
        AND first_response_at IS NOT NULL
        AND created_at >= CURRENT_DATE - INTERVAL ''7 days''
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, 
     v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_agent_id;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 2. MANAGER DASHBOARD STATS
-- =====================================================
-- Returns KPIs for manager overview

CREATE OR REPLACE FUNCTION get_manager_dashboard_stats(
  p_tenant_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_today_open INTEGER;
  v_yesterday_open INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT json_build_object(
      ''open_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status IN (''open'', ''in_progress'', ''pending'')
      ),
      ''unassigned_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status = ''open''
        AND assignee_id IS NULL
      ),
      ''resolved_today'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status = ''resolved''
        AND DATE(resolved_at) = CURRENT_DATE
      ),
      ''resolved_this_week'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status = ''resolved''
        AND resolved_at >= DATE_TRUNC(''week'', CURRENT_DATE)
      ),
      ''sla_breached'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status IN (''open'', ''in_progress'')
        AND sla_deadline IS NOT NULL
        AND sla_deadline < NOW()
      ),
      ''sla_at_risk'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE status IN (''open'', ''in_progress'')
        AND sla_deadline IS NOT NULL
        AND sla_deadline <= NOW() + INTERVAL ''1 hour''
        AND sla_deadline > NOW()
      ),
      ''escalated_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE is_escalated = true
        AND status IN (''open'', ''in_progress'')
      ),
      ''avg_response_time_hours'', (
        SELECT COALESCE(
          AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 3600),
          0
        )::NUMERIC(10,1)
        FROM %I.tickets 
        WHERE first_response_at IS NOT NULL
        AND created_at >= CURRENT_DATE - INTERVAL ''7 days''
      ),
      ''sla_compliance_percentage'', (
        SELECT CASE 
          WHEN COUNT(*) FILTER (WHERE sla_deadline IS NOT NULL) = 0 THEN 100
          ELSE ROUND(
            COUNT(*) FILTER (
              WHERE sla_deadline IS NOT NULL 
              AND (first_response_at IS NULL OR first_response_at <= sla_deadline)
            )::NUMERIC /
            NULLIF(COUNT(*) FILTER (WHERE sla_deadline IS NOT NULL), 0) * 100
          )
        END
        FROM %I.tickets
        WHERE created_at >= CURRENT_DATE - INTERVAL ''7 days''
      ),
      ''total_agents'', (
        SELECT COUNT(*) FROM %I.users 
        WHERE role = ''support_agent'' AND status = ''active''
      ),
      ''total_customers'', (
        SELECT COUNT(*) FROM %I.users 
        WHERE role = ''customer'' AND status = ''active''
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name)
  INTO v_result;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 3. QUEUE STATS (Unassigned Tickets)
-- =====================================================
-- Returns queue statistics for agents

CREATE OR REPLACE FUNCTION get_queue_stats(
  p_tenant_id UUID,
  p_team_id UUID DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  IF p_team_id IS NOT NULL THEN
    EXECUTE format('
      SELECT json_build_object(
        ''total_unassigned'', (
          SELECT COUNT(*) FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
          AND (team_id = $1 OR team_id IS NULL)
        ),
        ''urgent_count'', (
          SELECT COUNT(*) FROM %I.tickets t
          JOIN %I.ticket_priorities p ON t.priority_id = p.id
          WHERE t.status = ''open''
          AND t.assignee_id IS NULL
          AND (t.team_id = $1 OR t.team_id IS NULL)
          AND p.level >= 3
        ),
        ''avg_wait_time_minutes'', (
          SELECT COALESCE(
            AVG(EXTRACT(EPOCH FROM (NOW() - created_at)) / 60),
            0
          )::INTEGER
          FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
          AND (team_id = $1 OR team_id IS NULL)
        ),
        ''oldest_ticket_minutes'', (
          SELECT COALESCE(
            MAX(EXTRACT(EPOCH FROM (NOW() - created_at)) / 60),
            0
          )::INTEGER
          FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
          AND (team_id = $1 OR team_id IS NULL)
        )
      )
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id;
  ELSE
    EXECUTE format('
      SELECT json_build_object(
        ''total_unassigned'', (
          SELECT COUNT(*) FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
        ),
        ''urgent_count'', (
          SELECT COUNT(*) FROM %I.tickets t
          JOIN %I.ticket_priorities p ON t.priority_id = p.id
          WHERE t.status = ''open''
          AND t.assignee_id IS NULL
          AND p.level >= 3
        ),
        ''avg_wait_time_minutes'', (
          SELECT COALESCE(
            AVG(EXTRACT(EPOCH FROM (NOW() - created_at)) / 60),
            0
          )::INTEGER
          FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
        ),
        ''oldest_ticket_minutes'', (
          SELECT COALESCE(
            MAX(EXTRACT(EPOCH FROM (NOW() - created_at)) / 60),
            0
          )::INTEGER
          FROM %I.tickets 
          WHERE status = ''open''
          AND assignee_id IS NULL
        )
      )
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result;
  END IF;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 4. GET QUEUE TICKETS (For Agent Queue View)
-- =====================================================
-- Returns unassigned tickets for the queue

CREATE OR REPLACE FUNCTION get_queue_tickets(
  p_tenant_id UUID,
  p_team_id UUID DEFAULT NULL,
  p_limit INTEGER DEFAULT 50
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  IF p_team_id IS NOT NULL THEN
    EXECUTE format('
      SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          tk.ticket_number,
          tk.title as subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.sla_deadline,
          EXTRACT(EPOCH FROM (NOW() - tk.created_at)) / 60 as wait_time_minutes,
          json_build_object(
            ''id'', p.id,
            ''name'', p.name,
            ''level'', p.level,
            ''color'', p.color
          ) as priority,
          json_build_object(
            ''id'', c.id,
            ''name'', c.name
          ) as category,
          json_build_object(
            ''id'', u.id,
            ''name'', u.full_name,
            ''email'', u.email
          ) as customer
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.customer_id = u.id
        WHERE tk.status = ''open''
        AND tk.assignee_id IS NULL
        AND (tk.team_id = $1 OR tk.team_id IS NULL)
        ORDER BY p.level DESC NULLS LAST, tk.created_at ASC
        LIMIT $2
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id, p_limit;
  ELSE
    EXECUTE format('
      SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          tk.ticket_number,
          tk.title as subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.sla_deadline,
          EXTRACT(EPOCH FROM (NOW() - tk.created_at)) / 60 as wait_time_minutes,
          json_build_object(
            ''id'', p.id,
            ''name'', p.name,
            ''level'', p.level,
            ''color'', p.color
          ) as priority,
          json_build_object(
            ''id'', c.id,
            ''name'', c.name
          ) as category,
          json_build_object(
            ''id'', u.id,
            ''name'', u.full_name,
            ''email'', u.email
          ) as customer
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.customer_id = u.id
        WHERE tk.status = ''open''
        AND tk.assignee_id IS NULL
        ORDER BY p.level DESC NULLS LAST, tk.created_at ASC
        LIMIT $1
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_limit;
  END IF;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 5. CLAIM TICKET (For Agent Queue)
-- =====================================================
-- Atomically claims an unassigned ticket

CREATE OR REPLACE FUNCTION claim_ticket(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_agent_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_ticket_number TEXT;
  v_current_assignee UUID;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or inactive tenant');
  END IF;

  -- Check if ticket is already assigned
  EXECUTE format('
    SELECT assignee_id, ticket_number 
    FROM %I.tickets 
    WHERE id = $1
  ', v_schema_name)
  INTO v_current_assignee, v_ticket_number
  USING p_ticket_id;
  
  IF v_ticket_number IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Ticket not found');
  END IF;
  
  IF v_current_assignee IS NOT NULL THEN
    RETURN json_build_object('success', false, 'error', 'التذكرة مسندة بالفعل لوكيل آخر');
  END IF;

  -- Claim the ticket (atomic update)
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      assignee_id = $1,
      status = ''in_progress'',
      assigned_at = NOW(),
      updated_at = NOW()
    WHERE id = $2
    AND assignee_id IS NULL
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ticket_number,
      ''status'', status,
      ''assignee_id'', assignee_id
    )
  ', v_schema_name)
  INTO v_result
  USING p_agent_id, p_ticket_id;
  
  IF v_result IS NULL THEN
    -- Race condition: someone else claimed it
    RETURN json_build_object('success', false, 'error', 'التذكرة مسندة بالفعل لوكيل آخر');
  END IF;

  -- Log to audit
  EXECUTE format('
    INSERT INTO %I.audit_logs (action, resource_type, resource_id, user_id, details)
    VALUES (''ticket_claimed'', ''ticket'', $1, $2, $3)
  ', v_schema_name)
  USING p_ticket_id, p_agent_id, json_build_object('ticket_number', v_ticket_number);
  
  RETURN json_build_object('success', true, 'data', v_result, 'message', 'تم استلام التذكرة بنجاح');
END;
$$;

-- =====================================================
-- 6. TEAM PERFORMANCE (For Manager Dashboard)
-- =====================================================

CREATE OR REPLACE FUNCTION get_team_performance(
  p_tenant_id UUID,
  p_days_back INTEGER DEFAULT 7
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        u.id as agent_id,
        u.full_name as agent_name,
        u.avatar_url,
        COUNT(DISTINCT tk.id) as tickets_handled,
        COUNT(DISTINCT tk.id) FILTER (WHERE tk.status IN (''resolved'', ''closed'')) as tickets_resolved,
        COALESCE(
          AVG(EXTRACT(EPOCH FROM (tk.first_response_at - tk.created_at)) / 60) 
          FILTER (WHERE tk.first_response_at IS NOT NULL),
          0
        )::INTEGER as avg_response_minutes,
        (
          SELECT COUNT(*) FROM %I.tickets 
          WHERE assignee_id = u.id 
          AND status IN (''open'', ''in_progress'', ''pending'')
        ) as current_workload
      FROM %I.users u
      LEFT JOIN %I.tickets tk ON tk.assignee_id = u.id 
        AND tk.created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
      WHERE u.role IN (''support_agent'', ''support_manager'')
      AND u.status = ''active''
      GROUP BY u.id, u.full_name, u.avatar_url
      ORDER BY tickets_resolved DESC
    ) t
  ', v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 7. CUSTOMER TICKET STATS
-- =====================================================

CREATE OR REPLACE FUNCTION get_customer_ticket_stats(
  p_tenant_id UUID,
  p_customer_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT json_build_object(
      ''total_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE customer_id = $1
      ),
      ''open_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE customer_id = $1 
        AND status IN (''open'', ''in_progress'', ''pending'')
      ),
      ''resolved_tickets'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE customer_id = $1 
        AND status IN (''resolved'', ''closed'')
      ),
      ''pending_response'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE customer_id = $1 
        AND status = ''pending''
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_customer_id;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION get_agent_dashboard_stats(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_manager_dashboard_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_queue_stats(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_queue_tickets(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION claim_ticket(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_team_performance(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_customer_ticket_stats(UUID, UUID) TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON FUNCTION get_agent_dashboard_stats IS 'Returns dashboard KPIs for a specific agent';
COMMENT ON FUNCTION get_manager_dashboard_stats IS 'Returns dashboard KPIs for manager overview';
COMMENT ON FUNCTION get_queue_stats IS 'Returns queue statistics for unassigned tickets';
COMMENT ON FUNCTION get_queue_tickets IS 'Returns list of unassigned tickets for queue view';
COMMENT ON FUNCTION claim_ticket IS 'Atomically claims an unassigned ticket for an agent';
COMMENT ON FUNCTION get_team_performance IS 'Returns performance metrics for all agents';
COMMENT ON FUNCTION get_customer_ticket_stats IS 'Returns ticket statistics for a customer';
