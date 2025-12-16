-- =====================================================
-- AGENT DASHBOARD HELPER FUNCTIONS
-- =====================================================
-- Additional functions needed for agent dashboard
-- =====================================================

-- =====================================================
-- 1. GET AGENT URGENT TICKETS
-- =====================================================
-- Returns high priority/SLA-at-risk tickets for agent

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
    SELECT COALESCE(json_agg(t), ''[]''::json)
    FROM (
      SELECT 
        t.id,
        t.ticket_number,
        t.subject,
        json_build_object(
          ''name'', COALESCE(p.name, ''Normal''),
          ''level'', COALESCE(p.level, 2),
          ''color'', COALESCE(p.color, ''#6B7280'')
        ) as priority,
        t.sla_deadline,
        CASE WHEN t.sla_deadline < NOW() THEN true ELSE false END as is_breached
      FROM %I.tickets t
      LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
      WHERE t.assignee_id = $1
        AND t.status IN (''open'', ''in_progress'')
        AND (
          p.level >= 3  -- High priority or above
          OR (t.sla_deadline IS NOT NULL AND t.sla_deadline <= NOW() + INTERVAL ''2 hours'')
        )
      ORDER BY 
        CASE WHEN t.sla_deadline < NOW() THEN 0 ELSE 1 END,
        t.sla_deadline ASC NULLS LAST,
        p.level DESC
      LIMIT 10
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_agent_id;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

-- =====================================================
-- 2. GET AGENT TICKET DISTRIBUTION
-- =====================================================
-- Returns ticket count by status for agent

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
      ''resolved'', COUNT(*) FILTER (WHERE status = ''resolved'' AND DATE(resolved_at) >= CURRENT_DATE - INTERVAL ''7 days'')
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
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION get_agent_urgent_tickets(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_agent_ticket_distribution(UUID, UUID) TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON FUNCTION get_agent_urgent_tickets IS 'Returns urgent/high-priority tickets for an agent';
COMMENT ON FUNCTION get_agent_ticket_distribution IS 'Returns ticket count distribution by status for an agent';
