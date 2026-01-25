-- =====================================================
-- Phase 4: Update Dashboard & Analytics Functions
-- Add district filtering and breakdown support
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services district analytics to dashboard functions
-- =====================================================

-- =====================================================
-- DROP existing functions (safe - uses IF EXISTS)
-- =====================================================
DROP FUNCTION IF EXISTS public.get_manager_dashboard_stats(UUID);
DROP FUNCTION IF EXISTS public.get_ticket_trends(UUID, TEXT, UUID);
DROP FUNCTION IF EXISTS public.get_ticket_stats_comparison(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID);
DROP FUNCTION IF EXISTS public.get_queue_stats(UUID, UUID);
DROP FUNCTION IF EXISTS public.get_enhanced_team_performance(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ);

-- =====================================================
-- 1. UPDATE get_manager_dashboard_stats
-- Add tickets_by_district breakdown
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_manager_dashboard_stats(
    p_tenant_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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

  -- Execute in tenant schema with district stats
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
        WHERE role = ''support_agent'' AND is_active = true
      ),
      ''total_customers'', (
        SELECT COUNT(*) FROM %I.users 
        WHERE role = ''customer'' AND is_active = true
      ),
      -- NEW: Tickets by district breakdown
      ''tickets_by_district'', (
        SELECT COALESCE(json_agg(json_build_object(
          ''district_id'', d.id,
          ''district_code'', d.code,
          ''district_name'', d.name_ar,
          ''open_count'', COALESCE(open_counts.cnt, 0),
          ''total_count'', COALESCE(total_counts.cnt, 0)
        ) ORDER BY COALESCE(total_counts.cnt, 0) DESC), ''[]''::json)
        FROM %I.districts d
        LEFT JOIN (
          SELECT district_id, COUNT(*) as cnt
          FROM %I.tickets
          WHERE status IN (''open'', ''in_progress'', ''pending'')
          AND district_id IS NOT NULL
          GROUP BY district_id
        ) open_counts ON open_counts.district_id = d.id
        LEFT JOIN (
          SELECT district_id, COUNT(*) as cnt
          FROM %I.tickets
          WHERE district_id IS NOT NULL
          AND created_at >= CURRENT_DATE - INTERVAL ''30 days''
          GROUP BY district_id
        ) total_counts ON total_counts.district_id = d.id
        WHERE d.is_active = true
      ),
      -- NEW: Tickets by service section breakdown
      ''tickets_by_section'', (
        SELECT COALESCE(json_agg(json_build_object(
          ''section_code'', c.section_code,
          ''category_name'', c.name,
          ''open_count'', COALESCE(open_counts.cnt, 0),
          ''total_count'', COALESCE(total_counts.cnt, 0)
        ) ORDER BY COALESCE(total_counts.cnt, 0) DESC), ''[]''::json)
        FROM %I.ticket_categories c
        LEFT JOIN (
          SELECT category_id, COUNT(*) as cnt
          FROM %I.tickets
          WHERE status IN (''open'', ''in_progress'', ''pending'')
          GROUP BY category_id
        ) open_counts ON open_counts.category_id = c.id
        LEFT JOIN (
          SELECT category_id, COUNT(*) as cnt
          FROM %I.tickets
          WHERE created_at >= CURRENT_DATE - INTERVAL ''30 days''
          GROUP BY category_id
        ) total_counts ON total_counts.category_id = c.id
        WHERE c.is_active = true AND c.parent_id IS NULL
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name)
  INTO v_result;
  
  RETURN COALESCE(v_result, json_build_object(
    'open_tickets', 0,
    'unassigned_tickets', 0,
    'resolved_today', 0,
    'resolved_this_week', 0,
    'sla_breached', 0,
    'sla_at_risk', 0,
    'escalated_tickets', 0,
    'avg_response_time_hours', 0,
    'sla_compliance_percentage', 100,
    'total_agents', 0,
    'total_customers', 0,
    'tickets_by_district', '[]'::json,
    'tickets_by_section', '[]'::json
  ));
END;
$$;

-- =====================================================
-- 2. UPDATE get_ticket_trends
-- Add optional district_id filter
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_ticket_trends(
    p_tenant_id UUID,
    p_days_back INTEGER DEFAULT 30,
    p_district_id UUID DEFAULT NULL  -- NEW: Optional district filter
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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

  -- Execute in tenant schema with optional district filter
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
      AND ($2::UUID IS NULL OR district_id = $2)
      GROUP BY DATE(created_at)
    ),
    resolved_counts AS (
      SELECT 
        DATE(resolved_at) as date,
        COUNT(*) as resolved
      FROM %I.tickets
      WHERE resolved_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
        AND resolved_at IS NOT NULL
        AND ($2::UUID IS NULL OR district_id = $2)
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
  USING p_days_back, p_district_id;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- =====================================================
-- 3. UPDATE get_ticket_stats_comparison
-- Add district breakdown
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_ticket_stats_comparison(
    p_tenant_id UUID,
    p_days_back INTEGER DEFAULT 7,
    p_district_id UUID DEFAULT NULL  -- NEW: Optional district filter
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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

  -- Execute in tenant schema with optional district filter
  EXECUTE format('
    WITH current_period AS (
      SELECT 
        COUNT(*) as total_created,
        COUNT(*) FILTER (WHERE status IN (''resolved'', ''closed'')) as total_resolved,
        COALESCE(AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 3600) 
          FILTER (WHERE first_response_at IS NOT NULL), 0)::NUMERIC(10,1) as avg_response_hours
      FROM %I.tickets
      WHERE created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
      AND ($2::UUID IS NULL OR district_id = $2)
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
        AND ($2::UUID IS NULL OR district_id = $2)
    ),
    -- NEW: District breakdown for current period
    district_breakdown AS (
      SELECT COALESCE(json_agg(json_build_object(
        ''district_id'', d.id,
        ''district_code'', d.code,
        ''district_name'', d.name_ar,
        ''created'', COALESCE(stats.created, 0),
        ''resolved'', COALESCE(stats.resolved, 0)
      ) ORDER BY COALESCE(stats.created, 0) DESC), ''[]''::json) as breakdown
      FROM %I.districts d
      LEFT JOIN (
        SELECT 
          district_id,
          COUNT(*) as created,
          COUNT(*) FILTER (WHERE status IN (''resolved'', ''closed'')) as resolved
        FROM %I.tickets
        WHERE created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
        AND district_id IS NOT NULL
        GROUP BY district_id
      ) stats ON stats.district_id = d.id
      WHERE d.is_active = true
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
        END,
      ''district_breakdown'', (SELECT breakdown FROM district_breakdown)
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back, p_district_id;
  
  RETURN COALESCE(v_result, '{}'::json);
END;
$$;

-- =====================================================
-- 4. UPDATE get_queue_stats
-- Add district filter parameter
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_queue_stats(
    p_tenant_id UUID,
    p_team_id UUID DEFAULT NULL,
    p_district_id UUID DEFAULT NULL  -- NEW: Optional district filter
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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

  -- Execute in tenant schema with team and district filters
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
      ),
      -- NEW: Breakdown by district
      ''by_district'', (
        SELECT COALESCE(json_agg(json_build_object(
          ''district_id'', d.id,
          ''district_code'', d.code,
          ''district_name'', d.name_ar,
          ''count'', COALESCE(counts.cnt, 0)
        ) ORDER BY COALESCE(counts.cnt, 0) DESC), ''[]''::json)
        FROM %I.districts d
        LEFT JOIN (
          SELECT district_id, COUNT(*) as cnt
          FROM %I.tickets
          WHERE status = ''open''
          AND assignee_id IS NULL
          AND ($1::UUID IS NULL OR team_id = $1 OR team_id IS NULL)
          AND district_id IS NOT NULL
          GROUP BY district_id
        ) counts ON counts.district_id = d.id
        WHERE d.is_active = true
      )
    )
    FROM %I.tickets t
    LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
    WHERE t.status = ''open''
    AND t.assignee_id IS NULL
    AND ($1::UUID IS NULL OR t.team_id = $1 OR t.team_id IS NULL)
    AND ($2::UUID IS NULL OR t.district_id = $2)
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_team_id, p_district_id;
  
  RETURN COALESCE(v_result, json_build_object(
    'total_unassigned', 0,
    'high_priority', 0,
    'sla_at_risk', 0,
    'sla_breached', 0,
    'avg_wait_time_minutes', 0,
    'oldest_ticket_minutes', 0,
    'by_district', '[]'::json
  ));
END;
$$;

-- =====================================================
-- 5. UPDATE get_enhanced_team_performance
-- Include district distribution per agent
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_enhanced_team_performance(
    p_tenant_id UUID,
    p_days_back INTEGER DEFAULT 7,
    p_district_id UUID DEFAULT NULL  -- NEW: Optional district filter
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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

  -- Execute in tenant schema with district support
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
        -- NEW: Agent district info
        u.district_id,
        d.name_ar as district_name,
        d.code as district_code,
        -- Current workload
        (
          SELECT COUNT(*) FROM %I.tickets 
          WHERE assignee_id = u.id 
          AND status IN (''open'', ''in_progress'', ''pending'')
          AND ($2::UUID IS NULL OR district_id = $2)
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
        -- NEW: District distribution for this agent
        (
          SELECT COALESCE(json_agg(json_build_object(
            ''district_id'', dist.id,
            ''district_name'', dist.name_ar,
            ''count'', COALESCE(dc.cnt, 0)
          )), ''[]''::json)
          FROM %I.districts dist
          LEFT JOIN (
            SELECT district_id, COUNT(*) as cnt
            FROM %I.tickets
            WHERE assignee_id = u.id
            AND created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
            AND district_id IS NOT NULL
            GROUP BY district_id
          ) dc ON dc.district_id = dist.id
          WHERE dist.is_active = true AND dc.cnt > 0
        ) as district_distribution,
        -- Default max capacity
        10 as max_capacity
      FROM %I.users u
      LEFT JOIN %I.teams tm ON u.team_id = tm.id
      LEFT JOIN %I.districts d ON u.district_id = d.id
      LEFT JOIN %I.tickets tk ON tk.assignee_id = u.id 
        AND tk.created_at >= CURRENT_DATE - ($1 || '' days'')::INTERVAL
        AND ($2::UUID IS NULL OR tk.district_id = $2)
      WHERE u.role IN (''support_agent'', ''support_manager'')
      AND u.is_active = true
      GROUP BY u.id, u.full_name, u.email, u.avatar_url, u.role, u.team_id, tm.name,
               u.district_id, d.name_ar, d.code
      ORDER BY tickets_resolved DESC
    ) t
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, 
     v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back, p_district_id;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 5 dashboard/analytics functions:';
    RAISE NOTICE '';
    RAISE NOTICE '   get_manager_dashboard_stats:';
    RAISE NOTICE '     - Added tickets_by_district breakdown';
    RAISE NOTICE '     - Added tickets_by_section breakdown';
    RAISE NOTICE '';
    RAISE NOTICE '   get_ticket_trends:';
    RAISE NOTICE '     - Added p_district_id optional filter parameter';
    RAISE NOTICE '';
    RAISE NOTICE '   get_ticket_stats_comparison:';
    RAISE NOTICE '     - Added p_district_id optional filter parameter';
    RAISE NOTICE '     - Added district_breakdown in response';
    RAISE NOTICE '';
    RAISE NOTICE '   get_queue_stats:';
    RAISE NOTICE '     - Added p_district_id optional filter parameter';
    RAISE NOTICE '     - Added by_district breakdown in response';
    RAISE NOTICE '';
    RAISE NOTICE '   get_enhanced_team_performance:';
    RAISE NOTICE '     - Added p_district_id optional filter parameter';
    RAISE NOTICE '     - Added agent district_id, district_name, district_code';
    RAISE NOTICE '     - Added district_distribution per agent';
END $$;
