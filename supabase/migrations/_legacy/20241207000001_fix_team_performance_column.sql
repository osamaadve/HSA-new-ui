-- =====================================================
-- FIX: get_enhanced_team_performance uses wrong column
-- =====================================================
-- Migration: 20241207000001_fix_team_performance_column.sql
-- Issue: Function uses u.status = 'active' but users table has is_active boolean
-- =====================================================

-- Drop and recreate with corrected column reference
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
      AND u.is_active = true  -- FIXED: Changed from u.status = ''active''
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
COMMENT ON FUNCTION get_enhanced_team_performance IS 'Returns enhanced team performance with team info and weekly stats (FIXED: is_active column)';
