-- =====================================================
-- MANAGER DASHBOARD ENHANCED FUNCTIONS
-- =====================================================
-- Migration: 20241206000002_manager_dashboard_enhanced.sql
-- Purpose: Add functions for ticket trends and enhanced team performance
-- =====================================================

-- =====================================================
-- 1. GET TICKET TRENDS (For Dashboard Chart)
-- =====================================================
-- Returns daily ticket counts for the specified period

CREATE OR REPLACE FUNCTION get_ticket_trends(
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
    WITH date_series AS (
      SELECT generate_series(
        CURRENT_DATE - ($1 || '' days'')::INTERVAL,
        CURRENT_DATE,
        ''1 day''::INTERVAL
      )::DATE as date
    ),
    ticket_counts AS (
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as created
      FROM %I.tickets
      WHERE created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
      GROUP BY DATE(created_at)
    ),
    resolved_counts AS (
      SELECT 
        DATE(resolved_at) as date,
        COUNT(*) as resolved
      FROM %I.tickets
      WHERE resolved_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
        AND resolved_at IS NOT NULL
      GROUP BY DATE(resolved_at)
    )
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.date), ''[]''::json)
    FROM (
      SELECT 
        ds.date::TEXT,
        COALESCE(tc.created, 0) as count,
        COALESCE(tc.created, 0) as opened,
        COALESCE(rc.resolved, 0) as resolved
      FROM date_series ds
      LEFT JOIN ticket_counts tc ON tc.date = ds.date
      LEFT JOIN resolved_counts rc ON rc.date = ds.date
      ORDER BY ds.date ASC
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION get_ticket_trends(UUID, INTEGER) TO authenticated;
COMMENT ON FUNCTION get_ticket_trends IS 'Returns daily ticket trends for dashboard charts';


-- =====================================================
-- 2. GET ENHANCED TEAM PERFORMANCE
-- =====================================================
-- Returns team performance with additional fields

CREATE OR REPLACE FUNCTION get_enhanced_team_performance(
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
        u.email,
        u.avatar_url,
        u.role,
        u.team_id,
        tm.name as team_name,
        -- Current workload
        (
          SELECT COUNT(*) FROM %I.tickets 
          WHERE assignee_id = u.id 
          AND status IN (''open'', ''in_progress'', ''pending'')
        ) as current_workload,
        -- Tickets handled in period
        COUNT(DISTINCT tk.id) as tickets_handled,
        -- Tickets resolved in period
        COUNT(DISTINCT tk.id) FILTER (WHERE tk.status IN (''resolved'', ''closed'')) as tickets_resolved,
        -- Tickets resolved today
        COUNT(DISTINCT tk.id) FILTER (
          WHERE tk.status IN (''resolved'', ''closed'') 
          AND DATE(tk.resolved_at) = CURRENT_DATE
        ) as resolved_today,
        -- Tickets resolved this week
        COUNT(DISTINCT tk.id) FILTER (
          WHERE tk.status IN (''resolved'', ''closed'') 
          AND tk.resolved_at >= DATE_TRUNC(''week'', CURRENT_DATE)
        ) as resolved_this_week,
        -- Average response time in minutes
        COALESCE(
          AVG(EXTRACT(EPOCH FROM (tk.first_response_at - tk.created_at)) / 60) 
          FILTER (WHERE tk.first_response_at IS NOT NULL),
          0
        )::INTEGER as avg_response_minutes,
        -- Average resolution time in hours
        COALESCE(
          AVG(EXTRACT(EPOCH FROM (tk.resolved_at - tk.created_at)) / 3600) 
          FILTER (WHERE tk.resolved_at IS NOT NULL),
          0
        )::NUMERIC(10,1) as avg_resolution_hours,
        -- Default max capacity
        10 as max_capacity
      FROM %I.users u
      LEFT JOIN %I.teams tm ON u.team_id = tm.id
      LEFT JOIN %I.tickets tk ON tk.assignee_id = u.id 
        AND tk.created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
      WHERE u.role IN (''support_agent'', ''support_manager'')
      AND u.status = ''active''
      GROUP BY u.id, u.full_name, u.email, u.avatar_url, u.role, u.team_id, tm.name
      ORDER BY tickets_resolved DESC
    ) t
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION get_enhanced_team_performance(UUID, INTEGER) TO authenticated;
COMMENT ON FUNCTION get_enhanced_team_performance IS 'Returns enhanced team performance with team info and weekly stats';


-- =====================================================
-- 3. GET TICKET STATS COMPARISON (For Trends)
-- =====================================================
-- Compares current period with previous period for trend calculation

CREATE OR REPLACE FUNCTION get_ticket_stats_comparison(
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
    WITH current_period AS (
      SELECT 
        COUNT(*) as total_created,
        COUNT(*) FILTER (WHERE status IN (''resolved'', ''closed'')) as total_resolved,
        COALESCE(AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 3600) 
          FILTER (WHERE first_response_at IS NOT NULL), 0)::NUMERIC(10,1) as avg_response_hours
      FROM %I.tickets
      WHERE created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
    ),
    previous_period AS (
      SELECT 
        COUNT(*) as total_created,
        COUNT(*) FILTER (WHERE status IN (''resolved'', ''closed'')) as total_resolved,
        COALESCE(AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 3600) 
          FILTER (WHERE first_response_at IS NOT NULL), 0)::NUMERIC(10,1) as avg_response_hours
      FROM %I.tickets
      WHERE created_at >= CURRENT_DATE - ($1 * 2 || '' days'')::INTERVAL
        AND created_at < CURRENT_DATE - ($1 || '' days'')::INTERVAL
    )
    SELECT json_build_object(
      ''current'', (SELECT row_to_json(current_period) FROM current_period),
      ''previous'', (SELECT row_to_json(previous_period) FROM previous_period),
      ''created_change_pct'', 
        CASE 
          WHEN (SELECT total_created FROM previous_period) = 0 THEN 0
          ELSE ROUND(
            ((SELECT total_created FROM current_period) - (SELECT total_created FROM previous_period))::NUMERIC /
            NULLIF((SELECT total_created FROM previous_period), 0) * 100
          )
        END,
      ''resolved_change_pct'', 
        CASE 
          WHEN (SELECT total_resolved FROM previous_period) = 0 THEN 0
          ELSE ROUND(
            ((SELECT total_resolved FROM current_period) - (SELECT total_resolved FROM previous_period))::NUMERIC /
            NULLIF((SELECT total_resolved FROM previous_period), 0) * 100
          )
        END,
      ''response_time_change_pct'', 
        CASE 
          WHEN (SELECT avg_response_hours FROM previous_period) = 0 THEN 0
          ELSE ROUND(
            ((SELECT avg_response_hours FROM current_period) - (SELECT avg_response_hours FROM previous_period))::NUMERIC /
            NULLIF((SELECT avg_response_hours FROM previous_period), 0) * 100
          )
        END
    )
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back;
  
  RETURN COALESCE(v_result, '{}'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION get_ticket_stats_comparison(UUID, INTEGER) TO authenticated;
COMMENT ON FUNCTION get_ticket_stats_comparison IS 'Returns ticket stats comparison between current and previous periods';


-- =====================================================
-- VERIFICATION
-- =====================================================
-- SELECT proname FROM pg_proc WHERE proname IN (
--   'get_ticket_trends',
--   'get_enhanced_team_performance',
--   'get_ticket_stats_comparison'
-- );
