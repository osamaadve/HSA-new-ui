-- ============================================================
-- Migration: 20260108000005_fix_admin_update_team_null_manager.sql
-- Purpose: Allow setting manager_id to NULL in admin_update_tenant_team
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
  v_manager_id_changed BOOLEAN := false;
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

  -- Handle manager_id update (allow NULL to remove manager)
  IF team_data ? 'manager_id' THEN
    v_manager_id_changed := true;
    
    -- Check if manager_id is null or empty string
    IF team_data->>'manager_id' IS NULL OR trim(team_data->>'manager_id') = '' THEN
      -- Setting manager to NULL (removing manager)
      v_manager_id := NULL;
      RAISE NOTICE 'Removing manager from team %', team_id_param;
    ELSE
      -- Setting a new manager - validate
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
    END IF;
  ELSE
    v_manager_id := v_current_team.manager_id;
  END IF;

  -- Validate name
  IF length(trim(v_name)) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
  END IF;

  -- Check for duplicate team name (must re-fetch v_is_active because it may have been changed above)
  DECLARE v_duplicate_exists BOOLEAN;
  BEGIN
    EXECUTE format(
      'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1) AND id != $2)',
      v_schema_name
    ) INTO v_duplicate_exists USING v_name, team_id_param;
    
    IF v_duplicate_exists THEN
      RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
    END IF;
  END;

  -- Build and execute update
  EXECUTE format(
    'UPDATE %I.teams SET 
      name = $1,
      description = $2,
      settings = $3,
      escalation_settings = $4,
      is_active = $5,
      manager_id = $6,
      updated_at = NOW()
    WHERE id = $7',
    v_schema_name
  ) USING v_name, v_description, v_settings, v_escalation_settings, v_is_active, v_manager_id, team_id_param;

  -- Return updated team
  RETURN jsonb_build_object(
    'success', true,
    'team', jsonb_build_object(
      'id', team_id_param,
      'name', v_name,
      'description', v_description,
      'manager_id', v_manager_id,
      'settings', v_settings,
      'escalation_settings', v_escalation_settings,
      'is_active', v_is_active
    )
  );
  
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_update_tenant_team(UUID, UUID, JSONB) IS 
'Updates team with optional manager_id (can be set to NULL to remove manager)';
