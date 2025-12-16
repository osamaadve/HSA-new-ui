-- =====================================================
-- FIX: get_queue_tickets uses wrong column name
-- =====================================================
-- Column is 'requester_id' not 'customer_id'
-- =====================================================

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
          tk.subject,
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
        LEFT JOIN %I.users u ON tk.requester_id = u.id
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
          tk.subject,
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
        LEFT JOIN %I.users u ON tk.requester_id = u.id
        WHERE tk.status = ''open''
        AND tk.assignee_id IS NULL
        ORDER BY p.level DESC NULLS LAST, tk.created_at ASC
        LIMIT $1
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_limit;
  END IF;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

-- Also fix get_queue_stats which may have the same issue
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
        ''total_unassigned'', COUNT(*),
        ''high_priority'', COUNT(*) FILTER (WHERE p.level >= 3),
        ''sla_at_risk'', COUNT(*) FILTER (
          WHERE t.sla_deadline IS NOT NULL 
          AND t.sla_deadline <= NOW() + INTERVAL ''1 hour''
          AND t.sla_deadline > NOW()
        ),
        ''sla_breached'', COUNT(*) FILTER (
          WHERE t.sla_deadline IS NOT NULL 
          AND t.sla_deadline < NOW()
        ),
        ''avg_wait_time_minutes'', COALESCE(
          AVG(EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60)::INTEGER,
          0
        ),
        ''oldest_ticket_minutes'', COALESCE(
          MAX(EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60)::INTEGER,
          0
        )
      )
      FROM %I.tickets t
      LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
      WHERE t.status = ''open''
      AND t.assignee_id IS NULL
      AND (t.team_id = $1 OR t.team_id IS NULL)
    ', v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id;
  ELSE
    EXECUTE format('
      SELECT json_build_object(
        ''total_unassigned'', COUNT(*),
        ''high_priority'', COUNT(*) FILTER (WHERE p.level >= 3),
        ''sla_at_risk'', COUNT(*) FILTER (
          WHERE t.sla_deadline IS NOT NULL 
          AND t.sla_deadline <= NOW() + INTERVAL ''1 hour''
          AND t.sla_deadline > NOW()
        ),
        ''sla_breached'', COUNT(*) FILTER (
          WHERE t.sla_deadline IS NOT NULL 
          AND t.sla_deadline < NOW()
        ),
        ''avg_wait_time_minutes'', COALESCE(
          AVG(EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60)::INTEGER,
          0
        ),
        ''oldest_ticket_minutes'', COALESCE(
          MAX(EXTRACT(EPOCH FROM (NOW() - t.created_at)) / 60)::INTEGER,
          0
        )
      )
      FROM %I.tickets t
      LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
      WHERE t.status = ''open''
      AND t.assignee_id IS NULL
    ', v_schema_name, v_schema_name)
    INTO v_result;
  END IF;
  
  RETURN COALESCE(v_result, json_build_object(
    'total_unassigned', 0,
    'high_priority', 0,
    'sla_at_risk', 0,
    'sla_breached', 0,
    'avg_wait_time_minutes', 0,
    'oldest_ticket_minutes', 0
  ));
END;
$$;

COMMENT ON FUNCTION get_queue_tickets IS 'Returns list of unassigned tickets for queue view (fixed column name)';
COMMENT ON FUNCTION get_queue_stats IS 'Returns queue statistics for unassigned tickets';
