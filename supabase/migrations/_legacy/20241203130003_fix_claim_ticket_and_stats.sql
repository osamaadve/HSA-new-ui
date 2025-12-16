-- =====================================================
-- FIX: claim_ticket uses non-existent 'assigned_at' column
-- FIX: Ensure stats functions work correctly
-- =====================================================

-- =====================================================
-- 1. FIX CLAIM_TICKET FUNCTION
-- =====================================================
-- Remove assigned_at (doesn't exist), use updated_at only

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
    SELECT assignee_id, ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0'')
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

  -- Claim the ticket (atomic update) - removed assigned_at
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      assignee_id = $1,
      status = ''in_progress'',
      updated_at = NOW()
    WHERE id = $2
    AND assignee_id IS NULL
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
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

  -- Return success with ticket data
  RETURN json_build_object(
    'success', true,
    'ticket', v_result
  );
END;
$$;

-- =====================================================
-- 2. FIX get_agent_dashboard_stats 
-- =====================================================
-- Ensure it returns all needed fields for dashboard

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
    RETURN json_build_object(
      'assigned_tickets', 0,
      'in_progress', 0,
      'resolved_today', 0,
      'sla_at_risk', 0
    );
  END IF;

  -- Get all stats in one query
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
      ''resolved_today'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status = ''resolved''
        AND DATE(resolved_at) = CURRENT_DATE
      ),
      ''sla_at_risk'', (
        SELECT COUNT(*) FROM %I.tickets 
        WHERE assignee_id = $1 
        AND status IN (''open'', ''in_progress'')
        AND sla_deadline IS NOT NULL
        AND sla_deadline <= NOW() + INTERVAL ''1 hour''
        AND sla_deadline > NOW()
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_agent_id;
  
  RETURN COALESCE(v_result, json_build_object(
    'assigned_tickets', 0,
    'in_progress', 0,
    'resolved_today', 0,
    'sla_at_risk', 0
  ));
END;
$$;

-- =====================================================
-- 3. FIX get_agent_urgent_tickets
-- =====================================================
-- Make sure it returns proper format

CREATE OR REPLACE FUNCTION get_agent_urgent_tickets(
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
    RETURN '[]'::JSON;
  END IF;

  -- Get urgent tickets (high priority or approaching SLA)
  EXECUTE format('
    SELECT COALESCE(json_agg(t ORDER BY breach_order, sla_order, priority_order), ''[]''::json)
    FROM (
      SELECT 
        tk.id,
        ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
        tk.subject,
        json_build_object(
          ''name'', COALESCE(p.name, ''Normal''),
          ''level'', COALESCE(p.level, 2),
          ''color'', COALESCE(p.color, ''#6B7280'')
        ) as priority,
        tk.sla_deadline,
        CASE WHEN tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW() THEN true ELSE false END as is_breached,
        -- For ordering
        CASE WHEN tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW() THEN 0 ELSE 1 END as breach_order,
        tk.sla_deadline as sla_order,
        COALESCE(p.level, 0) as priority_order
      FROM %I.tickets tk
      LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
      WHERE tk.assignee_id = $1
        AND tk.status IN (''open'', ''in_progress'')
        AND (
          COALESCE(p.level, 0) >= 3  -- High priority or above
          OR (tk.sla_deadline IS NOT NULL AND tk.sla_deadline <= NOW() + INTERVAL ''2 hours'')
        )
      LIMIT 10
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_agent_id;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

-- =====================================================
-- 4. FIX get_agent_ticket_distribution
-- =====================================================

CREATE OR REPLACE FUNCTION get_agent_ticket_distribution(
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
    RETURN json_build_object('open', 0, 'in_progress', 0, 'pending', 0, 'resolved', 0);
  END IF;

  -- Get distribution by status
  EXECUTE format('
    SELECT json_build_object(
      ''open'', COUNT(*) FILTER (WHERE status = ''open''),
      ''in_progress'', COUNT(*) FILTER (WHERE status = ''in_progress''),
      ''pending'', COUNT(*) FILTER (WHERE status = ''pending''),
      ''resolved'', COUNT(*) FILTER (WHERE status = ''resolved'' AND resolved_at >= CURRENT_DATE - INTERVAL ''7 days'')
    )
    FROM %I.tickets
    WHERE assignee_id = $1
  ', v_schema_name)
  INTO v_result
  USING p_agent_id;
  
  RETURN COALESCE(v_result, json_build_object('open', 0, 'in_progress', 0, 'pending', 0, 'resolved', 0));
END;
$$;

-- =====================================================
-- COMMENTS
-- =====================================================

-- =====================================================
-- 5. ADD list_agent_tickets FUNCTION
-- =====================================================
-- List tickets assigned to a specific agent

CREATE OR REPLACE FUNCTION list_agent_tickets(
  p_tenant_id UUID,
  p_agent_id UUID,
  p_status VARCHAR DEFAULT NULL,
  p_pagination JSONB DEFAULT '{"page": 1, "limit": 50}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::JSON;
  END IF;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
  v_offset := (v_page - 1) * v_limit;

  -- Get tickets assigned to agent
  IF p_status IS NOT NULL AND p_status != '' THEN
    EXECUTE format('
      SELECT COALESCE(json_agg(t ORDER BY t.updated_at DESC), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
          tk.subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.updated_at,
          tk.sla_deadline,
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
            ''full_name'', u.full_name,
            ''email'', u.email
          ) as requester
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.requester_id = u.id
        WHERE tk.assignee_id = $1
          AND tk.status = $2
        ORDER BY tk.updated_at DESC
        LIMIT $3 OFFSET $4
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_agent_id, p_status, v_limit, v_offset;
  ELSE
    EXECUTE format('
      SELECT COALESCE(json_agg(t ORDER BY t.updated_at DESC), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
          tk.subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.updated_at,
          tk.sla_deadline,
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
            ''full_name'', u.full_name,
            ''email'', u.email
          ) as requester
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.requester_id = u.id
        WHERE tk.assignee_id = $1
        ORDER BY tk.updated_at DESC
        LIMIT $2 OFFSET $3
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_agent_id, v_limit, v_offset;
  END IF;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

GRANT EXECUTE ON FUNCTION list_agent_tickets(UUID, UUID, VARCHAR, JSONB) TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON FUNCTION claim_ticket IS 'Atomically claims an unassigned ticket for an agent (fixed column reference)';
COMMENT ON FUNCTION get_agent_dashboard_stats IS 'Returns dashboard KPIs for a specific agent';
COMMENT ON FUNCTION get_agent_urgent_tickets IS 'Returns urgent/high-priority tickets for an agent';
COMMENT ON FUNCTION get_agent_ticket_distribution IS 'Returns ticket count distribution by status for an agent';
COMMENT ON FUNCTION list_agent_tickets IS 'Returns list of tickets assigned to a specific agent';
