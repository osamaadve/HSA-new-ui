-- =====================================================
-- GET USER WITH TEAM FUNCTION
-- =====================================================
-- Migration: 20241207000005_get_user_with_team.sql
-- Purpose: Get user details including team name for agent dashboard
-- =====================================================

CREATE OR REPLACE FUNCTION get_user_with_team(
  p_tenant_id UUID,
  p_user_id UUID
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
    RETURN NULL;
  END IF;

  -- Get user with team info
  EXECUTE format('
    SELECT json_build_object(
      ''id'', u.id,
      ''auth_user_id'', u.auth_user_id,
      ''email'', u.email,
      ''full_name'', u.full_name,
      ''role'', u.role,
      ''avatar_url'', u.avatar_url,
      ''is_active'', u.is_active,
      ''team_id'', u.team_id,
      ''team_name'', t.name
    )
    FROM %I.users u
    LEFT JOIN %I.teams t ON u.team_id = t.id
    WHERE u.auth_user_id = $1
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_user_id;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_user_with_team(UUID, UUID) TO authenticated;
COMMENT ON FUNCTION get_user_with_team IS 'Get user details including team name';
