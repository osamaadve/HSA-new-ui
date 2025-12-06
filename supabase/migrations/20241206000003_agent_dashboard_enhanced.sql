-- =====================================================
-- AGENT DASHBOARD ENHANCED STATS
-- =====================================================
-- Migration: 20241206000003_agent_dashboard_enhanced.sql
-- Purpose: Add avg_response_time and resolved_this_week to agent dashboard
-- =====================================================

-- =====================================================
-- 1. ENHANCED get_agent_dashboard_stats
-- =====================================================
-- Adds: avg_response_time_minutes, resolved_this_week, pending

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
      'pending', 0,
      'resolved_today', 0,
      'resolved_this_week', 0,
      'sla_at_risk', 0,
      'sla_breached', 0,
      'avg_response_time_minutes', 0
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
  
  RETURN COALESCE(v_result, json_build_object(
    'assigned_tickets', 0,
    'in_progress', 0,
    'pending', 0,
    'resolved_today', 0,
    'resolved_this_week', 0,
    'sla_at_risk', 0,
    'sla_breached', 0,
    'avg_response_time_minutes', 0
  ));
END;
$$;

GRANT EXECUTE ON FUNCTION get_agent_dashboard_stats(UUID, UUID) TO authenticated;
COMMENT ON FUNCTION get_agent_dashboard_stats IS 'Returns enhanced dashboard KPIs for a specific agent including response time and weekly stats';
