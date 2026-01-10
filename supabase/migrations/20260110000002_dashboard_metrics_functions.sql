-- =====================================================
-- Dashboard Metrics RPC Functions
-- =====================================================
-- Migration: Add RPC functions for manager dashboard metrics
-- Date: January 10, 2026
-- =====================================================

-- =====================================================
-- PART 1: Create functions in all tenant schemas
-- =====================================================

DO $$
DECLARE
  schema_name text;
BEGIN
  FOR schema_name IN 
    SELECT nspname FROM pg_namespace 
    WHERE nspname LIKE 'tenant_%' OR nspname LIKE 'template_%'
  LOOP
    -- =====================================================
    -- FUNCTION: get_evaluation_metrics
    -- =====================================================
    EXECUTE format('
      CREATE OR REPLACE FUNCTION %I.get_evaluation_metrics()
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $func$
      DECLARE
        v_total integer;
        v_accepted integer;
        v_rejected integer;
        v_pending integer;
        v_avg_rating numeric;
      BEGIN
        -- Total evaluations
        SELECT COUNT(*) INTO v_total
        FROM %I.tickets
        WHERE client_evaluation IS NOT NULL;
        
        -- Accepted count
        SELECT COUNT(*) INTO v_accepted
        FROM %I.tickets
        WHERE client_evaluation = ''accepted'';
        
        -- Rejected count
        SELECT COUNT(*) INTO v_rejected
        FROM %I.tickets
        WHERE client_evaluation = ''rejected'';
        
        -- Pending evaluations (solved but not evaluated)
        SELECT COUNT(*) INTO v_pending
        FROM %I.tickets
        WHERE status IN (''solved'', ''resolved'')
          AND client_evaluation IS NULL;
        
        -- Average rating
        SELECT COALESCE(AVG(client_evaluation_rating), 0) INTO v_avg_rating
        FROM %I.tickets
        WHERE client_evaluation_rating IS NOT NULL;
        
        RETURN jsonb_build_object(
          ''total_evaluations'', COALESCE(v_total, 0),
          ''accepted_count'', COALESCE(v_accepted, 0),
          ''rejected_count'', COALESCE(v_rejected, 0),
          ''acceptance_rate'', CASE WHEN COALESCE(v_total, 0) > 0 
            THEN ROUND((COALESCE(v_accepted, 0)::numeric / v_total) * 100) 
            ELSE 0 END,
          ''average_rating'', ROUND(COALESCE(v_avg_rating, 0)::numeric, 1),
          ''pending_evaluations'', COALESCE(v_pending, 0)
        );
      END;
      $func$;
    ', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- =====================================================
    -- FUNCTION: get_ticket_trends
    -- =====================================================
    EXECUTE format('
      CREATE OR REPLACE FUNCTION %I.get_ticket_trends(p_days integer DEFAULT 7)
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      AS $func$
      DECLARE
        v_result jsonb := ''[]''::jsonb;
        v_date date;
        v_created integer;
        v_resolved integer;
        v_open integer;
      BEGIN
        FOR i IN REVERSE (p_days - 1)..0 LOOP
          v_date := CURRENT_DATE - i;
          
          -- Count tickets created on this day
          SELECT COUNT(*) INTO v_created
          FROM %I.tickets
          WHERE DATE(created_at) = v_date;
          
          -- Count tickets resolved on this day
          SELECT COUNT(*) INTO v_resolved
          FROM %I.tickets
          WHERE DATE(resolved_at) = v_date;
          
          -- Count open tickets as of this day (simplified)
          SELECT COUNT(*) INTO v_open
          FROM %I.tickets
          WHERE status IN (''open'', ''in_progress'')
            AND DATE(created_at) <= v_date;
          
          v_result := v_result || jsonb_build_object(
            ''date'', TO_CHAR(v_date, ''MM/DD''),
            ''created'', COALESCE(v_created, 0),
            ''resolved'', COALESCE(v_resolved, 0),
            ''open'', COALESCE(v_open, 0)
          );
        END LOOP;
        
        RETURN v_result;
      END;
      $func$;
    ', schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Created dashboard metric functions for schema: %', schema_name;
  END LOOP;
END $$;

-- =====================================================
-- PART 2: Create public wrapper functions
-- =====================================================

-- Public wrapper for get_evaluation_metrics
CREATE OR REPLACE FUNCTION public.get_evaluation_metrics(
  p_tenant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name text;
  v_result jsonb;
BEGIN
  -- Get schema name for tenant
  SELECT t.schema_name INTO v_schema_name 
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Call tenant-specific function
  EXECUTE format('SELECT %I.get_evaluation_metrics()', v_schema_name)
  INTO v_result;
  
  RETURN v_result;
END;
$$;

-- Public wrapper for get_ticket_trends
CREATE OR REPLACE FUNCTION public.get_ticket_trends(
  p_tenant_id uuid,
  p_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name text;
  v_result jsonb;
BEGIN
  -- Get schema name for tenant
  SELECT t.schema_name INTO v_schema_name 
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Call tenant-specific function
  EXECUTE format('SELECT %I.get_ticket_trends($1)', v_schema_name)
  INTO v_result
  USING p_days;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
DECLARE
  func_count integer;
BEGIN
  SELECT COUNT(*) INTO func_count
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE p.proname = 'get_evaluation_metrics'
    AND (n.nspname LIKE 'tenant_%' OR n.nspname = 'public');
  
  IF func_count > 0 THEN
    RAISE NOTICE '✓ get_evaluation_metrics function created in % schemas', func_count;
  ELSE
    RAISE WARNING '✗ get_evaluation_metrics function not found';
  END IF;

  SELECT COUNT(*) INTO func_count
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE p.proname = 'get_ticket_trends'
    AND (n.nspname LIKE 'tenant_%' OR n.nspname = 'public');
  
  IF func_count > 0 THEN
    RAISE NOTICE '✓ get_ticket_trends function created in % schemas', func_count;
  ELSE
    RAISE WARNING '✗ get_ticket_trends function not found';
  END IF;
END $$;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
-- 
-- This migration creates:
-- ✓ get_evaluation_metrics() - Returns dashboard evaluation stats
-- ✓ get_ticket_trends(p_days) - Returns daily ticket trends
-- 
-- Both functions are created in all tenant schemas with public wrappers.
-- =====================================================
