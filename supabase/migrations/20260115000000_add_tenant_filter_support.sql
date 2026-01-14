-- =====================================================
-- ADD TENANT FILTER SUPPORT MIGRATION
-- =====================================================
-- Purpose: Enable global admins to query users from any tenant
-- Date: 2026-01-15
-- =====================================================

-- =====================================================
-- SECTION 1: Update Tenant RPC to allow role bypass
-- =====================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_users_with_details(p_bypass_role text DEFAULT NULL)
RETURNS TABLE (
  -- User Basic Info
  id uuid,
  auth_user_id uuid,
  email character varying,
  full_name character varying,
  role character varying,
  avatar_url text,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  last_login_at timestamptz,
  notification_preferences jsonb,
  
  -- Team Info
  team_id uuid,
  team_name character varying,
  team_description text,
  team_is_active boolean,
  manager_id uuid,
  manager_name character varying,
  
  -- Activity Metrics
  total_tickets_created bigint,
  total_tickets_assigned bigint,
  active_tickets_count bigint,
  resolved_tickets_count bigint,
  avg_resolution_time_hours numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = tenant_nojomarwa, public
AS $$
DECLARE
  v_user_role VARCHAR;
BEGIN
  -- Determine effective role
  IF p_bypass_role IS NOT NULL THEN
    v_user_role := p_bypass_role;
  ELSE
    -- Get current user's role from THIS tenant
    SELECT u.role INTO v_user_role
    FROM tenant_nojomarwa.users u
    WHERE u.auth_user_id = auth.uid();
  END IF;
  
  -- Only system_admin and support_manager can access user details
  IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
    RAISE EXCEPTION 'Permission denied. Only admins and managers can view user details.';
  END IF;
  
  -- Return users with all details
  RETURN QUERY
  SELECT 
    -- User Basic Info
    u.id,
    u.auth_user_id,
    u.email,
    u.full_name,
    u.role,
    u.avatar_url,
    u.is_active,
    u.created_at,
    u.updated_at,
    u.last_login_at,
    u.notification_preferences,
    
    -- Team Info
    u.team_id,
    t.name AS team_name,
    t.description AS team_description,
    t.is_active AS team_is_active,
    t.manager_id,
    m.full_name AS manager_name,
    
    -- Activity Metrics (as requester - customer tickets)
    COALESCE(tc.total_created, 0)::bigint AS total_tickets_created,
    
    -- Activity Metrics (as assignee - agent tickets)
    COALESCE(ta.total_assigned, 0)::bigint AS total_tickets_assigned,
    COALESCE(ta.active_count, 0)::bigint AS active_tickets_count,
    COALESCE(ta.resolved_count, 0)::bigint AS resolved_tickets_count,
    COALESCE(ta.avg_resolution_hours, 0)::numeric AS avg_resolution_time_hours
    
  FROM tenant_nojomarwa.users u
  
  -- Join with teams table
  LEFT JOIN tenant_nojomarwa.teams t ON u.team_id = t.id
  
  -- Join with manager (who is also a user)
  LEFT JOIN tenant_nojomarwa.users m ON t.manager_id = m.id
  
  -- Aggregate tickets created by user (as requester)
  LEFT JOIN LATERAL (
    SELECT 
      COUNT(*) AS total_created
    FROM tenant_nojomarwa.tickets tk
    WHERE tk.requester_id = u.id
  ) tc ON true
  
  -- Aggregate tickets assigned to user (as agent)
  LEFT JOIN LATERAL (
    SELECT 
      COUNT(*) AS total_assigned,
      COUNT(*) FILTER (WHERE tk.status IN ('open', 'in_progress', 'pending')) AS active_count,
      COUNT(*) FILTER (WHERE tk.status IN ('resolved', 'solved', 'closed')) AS resolved_count,
      AVG(
        CASE 
          WHEN tk.resolved_at IS NOT NULL AND tk.created_at IS NOT NULL 
          THEN EXTRACT(EPOCH FROM (tk.resolved_at - tk.created_at)) / 3600.0
          ELSE NULL
        END
      ) AS avg_resolution_hours
    FROM tenant_nojomarwa.tickets tk
    WHERE tk.assignee_id = u.id
  ) ta ON true
  
  ORDER BY u.created_at DESC;
END;
$$;

-- =====================================================
-- SECTION 2: Update Public Wrapper to support target schema
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_users_with_details(p_target_schema text DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  auth_user_id uuid,
  email character varying,
  full_name character varying,
  role character varying,
  avatar_url text,
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  last_login_at timestamptz,
  notification_preferences jsonb,
  team_id uuid,
  team_name character varying,
  team_description text,
  team_is_active boolean,
  manager_id uuid,
  manager_name character varying,
  total_tickets_created bigint,
  total_tickets_assigned bigint,
  active_tickets_count bigint,
  resolved_tickets_count bigint,
  avg_resolution_time_hours numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_home_schema TEXT;
  v_user_role VARCHAR;
  v_effective_schema TEXT;
  v_bypass_role TEXT := NULL;
BEGIN
  -- Get user's home schema
  SELECT COALESCE(
    (auth.jwt() -> 'user_metadata' ->> 'tenant_schema'),
    'tenant_nojomarwa'
  ) INTO v_home_schema;
  
  v_effective_schema := v_home_schema;

  -- Logic: 
  -- 1. If p_target_schema is provided and different from home, checks permissions.
  -- 2. To check permissions, we assume the user must be a System Admin in their HOME schema
  --    to be allowed to query other schemas.
  
  IF p_target_schema IS NOT NULL AND p_target_schema != v_home_schema THEN
    -- Verify user is admin in home schema
    -- We must use dynamic SQL to query the home schema tables because we don't know the name at compile time (mostly)
    -- But since we are inside PLPGSQL, we can just execute query.
    
    EXECUTE format('SELECT role FROM %I.users WHERE auth_user_id = $1', v_home_schema)
    INTO v_user_role
    USING auth.uid();
    
    IF v_user_role = 'system_admin' THEN
      v_effective_schema := p_target_schema;
      v_bypass_role := 'system_admin'; -- Trust this user for the target execution
    ELSE
      -- If not system admin, ignore target schema and use home (or error out)
      -- For security, let's ignore the request and default to home, or raise error. 
      -- Ignoring is safer to prevent enumeration, but erroring is clearer.
      RAISE EXCEPTION 'Permission denied: Global access requires System Admin role.';
    END IF;
  END IF;
  
  -- Call effective schema function
  -- We pass v_bypass_role which is NULL if effectively home (so it checks normally),
  -- or 'system_admin' if we are cross-querying.
  RETURN QUERY EXECUTE format('SELECT * FROM %I.get_users_with_details($1)', v_effective_schema)
  USING v_bypass_role;
END;
$$;

-- Grant permissions again just in case
GRANT EXECUTE ON FUNCTION public.get_users_with_details(text) TO authenticated;
