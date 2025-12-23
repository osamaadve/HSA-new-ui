-- =====================================================
-- Migration: 20251223000002_fix_team_creation_bug.sql
-- Purpose: Fix variable type mismatch in admin_create_tenant_team RPC
-- =====================================================
-- Bug: Line 88 does `SELECT EXISTS(...) INTO v_team_id` but v_team_id is UUID type
-- This causes the boolean 'f' (false) to corrupt the variable
-- Fix: Use a separate boolean variable for the EXISTS check
-- =====================================================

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
  v_team_name_exists BOOLEAN;  -- FIX: Separate boolean variable for EXISTS check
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

  -- FIX: Check for duplicate team name using correct boolean variable
  EXECUTE format(
    'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1))',
    v_schema_name
  ) INTO v_team_name_exists USING v_name;
  
  IF v_team_name_exists THEN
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

COMMENT ON FUNCTION admin_create_tenant_team(UUID, JSONB) IS 
  'Creates a new team with required manager_id and optional escalation_settings (fixed type mismatch bug)';

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'ADMIN_CREATE_TENANT_TEAM FUNCTION FIXED';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Fixed: SELECT EXISTS(...) was incorrectly stored in UUID variable';
    RAISE NOTICE 'Now uses separate v_team_name_exists BOOLEAN variable';
    RAISE NOTICE '=====================================================';
END $$;
