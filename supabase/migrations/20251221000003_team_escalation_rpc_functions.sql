-- ============================================================
-- Migration: 20251221000003_team_escalation_rpc_functions.sql
-- Purpose: Create/update RPC functions for team management with escalation support
-- Task: 1.9
-- ============================================================

-- Drop existing functions to allow return type changes
DROP FUNCTION IF EXISTS admin_create_tenant_team(UUID, JSONB);
DROP FUNCTION IF EXISTS admin_update_tenant_team(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS admin_get_tenant_teams(UUID, INTEGER, INTEGER, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS admin_delete_tenant_team(UUID, UUID);

-- ============================================================
-- FUNCTION: admin_create_tenant_team
-- Creates a new team with manager_id and escalation_settings
-- ============================================================

CREATE OR REPLACE FUNCTION admin_create_tenant_team(
  tenant_id_param UUID,
  team_data JSONB
)
RETURNS JSONB AS $$
DECLARE
  v_schema_name TEXT;
  v_team_id UUID;
  v_name TEXT;
  v_description TEXT;
  v_manager_id UUID;
  v_settings JSONB;
  v_escalation_settings JSONB;
  v_is_active BOOLEAN;
  v_manager_role TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = tenant_id_param;

  IF v_schema_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Extract fields
  v_name := team_data->>'name';
  v_description := team_data->>'description';
  v_manager_id := (team_data->>'manager_id')::UUID;
  v_settings := COALESCE(team_data->'settings', '{
    "auto_assign": true,
    "distribution_method": "round_robin",
    "max_tickets_per_agent": 20
  }'::jsonb);
  v_escalation_settings := COALESCE(team_data->'escalation_settings', '{
    "allow_agent_escalation": false,
    "allowed_target_teams": [],
    "require_manager_approval": false,
    "auto_assign_on_receive": true,
    "notify_on_incoming_escalation": ["manager"]
  }'::jsonb);
  v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, true);

  -- Validate name
  IF v_name IS NULL OR length(trim(v_name)) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
  END IF;

  -- Validate manager_id is provided
  IF v_manager_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'manager_id is required');
  END IF;

  -- Validate manager exists and has correct role
  EXECUTE format(
    'SELECT role FROM %I.users WHERE id = $1',
    v_schema_name
  ) INTO v_manager_role USING v_manager_id;

  IF v_manager_role IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Manager not found');
  END IF;

  IF v_manager_role != 'support_manager' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Specified user is not a support_manager');
  END IF;

  -- Check for duplicate team name
  EXECUTE format(
    'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1))',
    v_schema_name
  ) INTO v_team_id USING v_name;
  
  IF v_team_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
  END IF;

  -- Insert team
  EXECUTE format($q$
    INSERT INTO %I.teams (name, description, manager_id, settings, escalation_settings, is_active)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id
  $q$, v_schema_name)
  INTO v_team_id
  USING v_name, v_description, v_manager_id, v_settings, v_escalation_settings, v_is_active;

  RETURN jsonb_build_object(
    'success', true,
    'team', jsonb_build_object(
      'id', v_team_id,
      'name', v_name,
      'manager_id', v_manager_id
    )
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: admin_update_tenant_team
-- Updates an existing team including manager_id and escalation_settings
-- ============================================================

CREATE OR REPLACE FUNCTION admin_update_tenant_team(
  tenant_id_param UUID,
  team_id_param UUID,
  team_data JSONB
)
RETURNS JSONB AS $$
DECLARE
  v_schema_name TEXT;
  v_current_team RECORD;
  v_name TEXT;
  v_description TEXT;
  v_manager_id UUID;
  v_settings JSONB;
  v_escalation_settings JSONB;
  v_is_active BOOLEAN;
  v_manager_role TEXT;
  v_update_parts TEXT[];
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = tenant_id_param;

  IF v_schema_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Check if team exists
  EXECUTE format(
    'SELECT id, name, description, manager_id, settings, escalation_settings, is_active FROM %I.teams WHERE id = $1',
    v_schema_name
  ) INTO v_current_team USING team_id_param;

  IF v_current_team IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team not found');
  END IF;

  -- Extract fields (use current values as defaults)
  v_name := COALESCE(team_data->>'name', v_current_team.name);
  v_description := COALESCE(team_data->>'description', v_current_team.description);
  v_settings := COALESCE(team_data->'settings', v_current_team.settings);
  v_escalation_settings := COALESCE(team_data->'escalation_settings', v_current_team.escalation_settings);
  v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, v_current_team.is_active);

  -- Handle manager_id update
  IF team_data ? 'manager_id' THEN
    v_manager_id := (team_data->>'manager_id')::UUID;
    
    -- Validate manager exists and has correct role
    EXECUTE format(
      'SELECT role FROM %I.users WHERE id = $1',
      v_schema_name
    ) INTO v_manager_role USING v_manager_id;

    IF v_manager_role IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Manager not found');
    END IF;

    IF v_manager_role != 'support_manager' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Specified user is not a support_manager');
    END IF;
  ELSE
    v_manager_id := v_current_team.manager_id;
  END IF;

  -- Validate name
  IF length(trim(v_name)) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
  END IF;

  -- Check for duplicate team name (excluding current team)
  EXECUTE format(
    'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1) AND id != $2)',
    v_schema_name
  ) INTO v_is_active USING v_name, team_id_param;
  
  IF v_is_active THEN
    -- Reset v_is_active to intended value and return error
    v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, v_current_team.is_active);
    RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
  END IF;
  v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, v_current_team.is_active);

  -- Update team
  EXECUTE format($q$
    UPDATE %I.teams
    SET name = $1,
        description = $2,
        manager_id = $3,
        settings = $4,
        escalation_settings = $5,
        is_active = $6,
        updated_at = now()
    WHERE id = $7
  $q$, v_schema_name)
  USING v_name, v_description, v_manager_id, v_settings, v_escalation_settings, v_is_active, team_id_param;

  RETURN jsonb_build_object(
    'success', true,
    'team', jsonb_build_object(
      'id', team_id_param,
      'name', v_name,
      'manager_id', v_manager_id
    )
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- FUNCTION: admin_get_tenant_teams
-- Retrieves teams with manager information and escalation settings
-- ============================================================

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

  -- Build query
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
        'agent_count', (
          SELECT COUNT(*) FROM %I.users u 
          WHERE u.team_id = t.id AND u.role = 'support_agent' AND u.is_active = true
        )
      ) ORDER BY t.name
    )
    FROM %I.teams t
    LEFT JOIN %I.users m ON t.manager_id = m.id
  $q$, v_schema_name, v_schema_name, v_schema_name);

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

-- ============================================================
-- FUNCTION: admin_delete_tenant_team
-- Deletes a team if it has no assigned tickets or agents
-- ============================================================

CREATE OR REPLACE FUNCTION admin_delete_tenant_team(
  tenant_id_param UUID,
  team_id_param UUID
)
RETURNS JSONB AS $$
DECLARE
  v_schema_name TEXT;
  v_team_exists BOOLEAN;
  v_agent_count INTEGER;
  v_ticket_count INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = tenant_id_param;

  IF v_schema_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Check if team exists
  EXECUTE format(
    'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE id = $1)',
    v_schema_name
  ) INTO v_team_exists USING team_id_param;

  IF NOT v_team_exists THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team not found');
  END IF;

  -- Check for assigned agents
  EXECUTE format(
    'SELECT COUNT(*) FROM %I.users WHERE team_id = $1 AND is_active = true',
    v_schema_name
  ) INTO v_agent_count USING team_id_param;

  IF v_agent_count > 0 THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', format('Cannot delete team with %s active agents', v_agent_count)
    );
  END IF;

  -- Check for assigned tickets
  EXECUTE format(
    'SELECT COUNT(*) FROM %I.tickets WHERE team_id = $1 AND status NOT IN (''resolved'', ''closed'')',
    v_schema_name
  ) INTO v_ticket_count USING team_id_param;

  IF v_ticket_count > 0 THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', format('Cannot delete team with %s open tickets', v_ticket_count)
    );
  END IF;

  -- Delete team
  EXECUTE format(
    'DELETE FROM %I.teams WHERE id = $1',
    v_schema_name
  ) USING team_id_param;

  RETURN jsonb_build_object('success', true);

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION admin_create_tenant_team(UUID, JSONB) IS 
  'Creates a new team with required manager_id and optional escalation_settings';

COMMENT ON FUNCTION admin_update_tenant_team(UUID, UUID, JSONB) IS 
  'Updates team including manager_id and escalation_settings';

COMMENT ON FUNCTION admin_get_tenant_teams(UUID, INTEGER, INTEGER, TEXT, BOOLEAN) IS 
  'Retrieves teams with manager info, escalation settings, and agent counts';

COMMENT ON FUNCTION admin_delete_tenant_team(UUID, UUID) IS 
  'Deletes a team if it has no active agents or open tickets';
