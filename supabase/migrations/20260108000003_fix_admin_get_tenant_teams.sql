-- ============================================================
-- Migration: 20260108000003_fix_admin_get_tenant_teams.sql
-- Purpose: Fix field names and add missing ticket count
-- ============================================================

-- Drop and recreate with fixed field names
DROP FUNCTION IF EXISTS admin_get_tenant_teams(UUID, INTEGER, INTEGER, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION admin_get_tenant_teams(
  tenant_id_param UUID,
  limit_param INTEGER DEFAULT 50,
  offset_param INTEGER DEFAULT 0,
  search_param TEXT DEFAULT NULL,
  status_filter BOOLEAN DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_schema_name TEXT;
  v_teams JSONB;
  v_total INTEGER;
  v_sql TEXT;
  v_where_clauses TEXT[];
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = tenant_id_param;

  IF v_schema_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Build WHERE clauses
  v_where_clauses := ARRAY[]::TEXT[];
  
  IF search_param IS NOT NULL AND trim(search_param) != '' THEN
    v_where_clauses := array_append(v_where_clauses, 
      format('(t.name ILIKE %L OR t.description ILIKE %L)', 
        '%' || search_param || '%', '%' || search_param || '%'));
  END IF;

  IF status_filter IS NOT NULL THEN
    v_where_clauses := array_append(v_where_clauses, 
      format('t.is_active = %L', status_filter));
  END IF;

  -- Build query with CORRECT field names matching UI expectations
  v_sql := format($q$
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'description', t.description,
        'manager_id', t.manager_id,
        'manager_name', m.full_name,
        'manager_email', m.email,
        'settings', t.settings,
        'escalation_settings', t.escalation_settings,
        'is_active', t.is_active,
        'created_at', t.created_at,
        'updated_at', t.updated_at,
        'member_count', (
          SELECT COUNT(*) FROM %I.users u 
          WHERE u.team_id = t.id AND u.is_active = true
        ),
        'active_tickets_count', (
          SELECT COUNT(*) FROM %I.tickets tk
          WHERE tk.team_id = t.id AND tk.status IN ('open', 'in_progress', 'pending')
        )
      ) ORDER BY t.name
    )
    FROM %I.teams t
    LEFT JOIN %I.users m ON t.manager_id = m.id
  $q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name);

  IF array_length(v_where_clauses, 1) > 0 THEN
    v_sql := v_sql || ' WHERE ' || array_to_string(v_where_clauses, ' AND ');
  END IF;

  -- Get count first
  EXECUTE format($q$
    SELECT COUNT(*) FROM %I.teams t
    %s
  $q$, v_schema_name,
    CASE WHEN array_length(v_where_clauses, 1) > 0 
      THEN ' WHERE ' || array_to_string(v_where_clauses, ' AND ')
      ELSE '' END
  ) INTO v_total;

  -- Add pagination
  v_sql := v_sql || format(' LIMIT %s OFFSET %s', limit_param, offset_param);

  -- Execute query
  EXECUTE v_sql INTO v_teams;

  RETURN jsonb_build_object(
    'success', true,
    'teams', COALESCE(v_teams, '[]'::jsonb),
    'total', v_total,
    'page', jsonb_build_object(
      'limit', limit_param,
      'offset', offset_param,
      'has_more', (offset_param + limit_param) < v_total
    )
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_get_tenant_teams(UUID, INTEGER, INTEGER, TEXT, BOOLEAN) IS 
'Retrieves teams with manager info, member count (member_count), and ticket count (active_tickets_count)';
