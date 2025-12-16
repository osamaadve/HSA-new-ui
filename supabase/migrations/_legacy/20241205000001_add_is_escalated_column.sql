-- =====================================================
-- ADD IS_ESCALATED COLUMN TO TICKETS
-- =====================================================
-- This migration adds the is_escalated column which is
-- required by the manager dashboard stats function.
-- =====================================================

-- =====================================================
-- STEP 1: Add column to template schema
-- =====================================================

ALTER TABLE template.tickets 
ADD COLUMN IF NOT EXISTS is_escalated BOOLEAN DEFAULT false NOT NULL;

CREATE INDEX IF NOT EXISTS idx_template_tickets_is_escalated 
ON template.tickets(is_escalated) WHERE is_escalated = true;

COMMENT ON COLUMN template.tickets.is_escalated IS 'Whether the ticket has been escalated to a manager';

-- =====================================================
-- STEP 2: Add column to all existing tenant schemas
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
    schema_exists BOOLEAN;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name 
        FROM tenants 
        WHERE status = 'active' 
        AND schema_name IS NOT NULL
    LOOP
        -- Check if schema actually exists
        SELECT EXISTS (
            SELECT 1 FROM information_schema.schemata 
            WHERE schema_name = tenant_record.schema_name
        ) INTO schema_exists;
        
        IF NOT schema_exists THEN
            RAISE NOTICE 'Schema % does not exist, skipping...', tenant_record.schema_name;
            CONTINUE;
        END IF;
        
        -- Add column
        EXECUTE format('
            ALTER TABLE %I.tickets 
            ADD COLUMN IF NOT EXISTS is_escalated BOOLEAN DEFAULT false NOT NULL
        ', tenant_record.schema_name);
        
        -- Add index
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_%s_tickets_is_escalated 
            ON %I.tickets(is_escalated) WHERE is_escalated = true
        ', replace(tenant_record.schema_name, 'tenant_', ''), tenant_record.schema_name);
        
        RAISE NOTICE 'Added is_escalated column to %.tickets', tenant_record.schema_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 3: Add to all template_* schemas
-- =====================================================

DO $$
DECLARE
    schema_record RECORD;
    table_exists BOOLEAN;
BEGIN
    FOR schema_record IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
    LOOP
        -- Check if tickets table exists in this schema
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) INTO table_exists;
        
        IF NOT table_exists THEN
            RAISE NOTICE 'Table %.tickets does not exist, skipping...', schema_record.schema_name;
            CONTINUE;
        END IF;
        
        EXECUTE format('
            ALTER TABLE %I.tickets 
            ADD COLUMN IF NOT EXISTS is_escalated BOOLEAN DEFAULT false NOT NULL
        ', schema_record.schema_name);
        
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_%s_tickets_is_escalated 
            ON %I.tickets(is_escalated) WHERE is_escalated = true
        ', replace(schema_record.schema_name, 'template_', ''), schema_record.schema_name);
        
        RAISE NOTICE 'Added is_escalated column to %.tickets', schema_record.schema_name;
    END LOOP;
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
DECLARE
    col_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'tickets' 
        AND column_name = 'is_escalated'
    ) INTO col_exists;
    
    IF col_exists THEN
        RAISE NOTICE '✅ is_escalated column successfully added to template.tickets';
    ELSE
        RAISE EXCEPTION '❌ Failed to add is_escalated column to template.tickets';
    END IF;
END $$;

-- =====================================================
-- STEP 4: Fix get_manager_dashboard_stats function
-- =====================================================
-- Fix: users table uses 'is_active' not 'status = active'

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
        WHERE role = ''support_agent'' AND is_active = true
      ),
      ''total_customers'', (
        SELECT COUNT(*) FROM %I.users 
        WHERE role = ''customer'' AND is_active = true
      )
    )
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name,
     v_schema_name, v_schema_name, v_schema_name, v_schema_name,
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
    'total_customers', 0
  ));
END;
$$;

GRANT EXECUTE ON FUNCTION get_manager_dashboard_stats(UUID) TO authenticated;

COMMENT ON FUNCTION get_manager_dashboard_stats IS 'Returns dashboard KPIs for manager overview (fixed is_active and is_escalated columns)';

-- =====================================================
-- STEP 5: Fix get_team_performance function
-- =====================================================
-- Fix: users table uses 'is_active' not 'status = active'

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
      AND u.is_active = true
      GROUP BY u.id, u.full_name, u.avatar_url
      ORDER BY tickets_resolved DESC
    ) t
  ', v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_days_back;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

GRANT EXECUTE ON FUNCTION get_team_performance(UUID, INTEGER) TO authenticated;

COMMENT ON FUNCTION get_team_performance IS 'Returns performance metrics for all agents (fixed is_active column)';

-- =====================================================
-- VERIFICATION COMPLETE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Migration 20241205000001 completed successfully:';
    RAISE NOTICE '  ✅ Added is_escalated column to template.tickets';
    RAISE NOTICE '  ✅ Added is_escalated column to all tenant schemas';
    RAISE NOTICE '  ✅ Added is_escalated column to all template_* schemas';
    RAISE NOTICE '  ✅ Fixed get_manager_dashboard_stats (is_active for users)';
    RAISE NOTICE '  ✅ Fixed get_team_performance (is_active for users)';
    RAISE NOTICE '=====================================================';
END $$;
