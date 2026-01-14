-- =====================================================
-- USER MANAGEMENT ENHANCEMENT MIGRATION
-- =====================================================
-- Purpose: Add RPC function and indexes for enhanced user management tab
-- Date: 2026-01-14
-- Related: User Management Tab Enhancement Plan
-- =====================================================

-- =====================================================
-- SECTION 1: Add Last Login Tracking (if not exists)
-- =====================================================

-- Add last_login_at column to users table if it doesn't exist
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'tenant_nojomarwa' 
    AND table_name = 'users' 
    AND column_name = 'last_login_at'
  ) THEN
    ALTER TABLE tenant_nojomarwa.users 
    ADD COLUMN last_login_at timestamptz;
    
    RAISE NOTICE 'Added last_login_at column to users table';
  ELSE
    RAISE NOTICE 'last_login_at column already exists';
  END IF;
END $$;

-- =====================================================
-- SECTION 2: Performance Indexes
-- =====================================================

-- Index for ticket queries by requester (for counting tickets created)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tickets_requester_id_status
ON tenant_nojomarwa.tickets(requester_id, status)
WHERE requester_id IS NOT NULL;

-- Index for ticket queries by assignee (for counting tickets assigned)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tickets_assignee_id_status
ON tenant_nojomarwa.tickets(assignee_id, status)
WHERE assignee_id IS NOT NULL;

-- Index for ticket creation time queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tickets_created_at
ON tenant_nojomarwa.tickets(created_at);

-- Index for ticket resolution time calculations
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tickets_resolved_at
ON tenant_nojomarwa.tickets(resolved_at)
WHERE resolved_at IS NOT NULL;

-- =====================================================
-- SECTION 3: Main RPC Function - Get Users With Details
-- =====================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_users_with_details()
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
  -- Get current user's role
  SELECT u.role INTO v_user_role
  FROM tenant_nojomarwa.users u
  WHERE u.auth_user_id = auth.uid();
  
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

-- Add function comment
COMMENT ON FUNCTION tenant_nojomarwa.get_users_with_details() IS 
'Returns all users with enhanced details including team info and ticket statistics. 
Requires system_admin or support_manager role.';

-- =====================================================
-- SECTION 4: Helper RPC - Get Single User Details
-- =====================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_user_details_by_id(p_user_id uuid)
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
  -- Get current user's role
  SELECT u.role INTO v_user_role
  FROM tenant_nojomarwa.users u
  WHERE u.auth_user_id = auth.uid();
  
  -- Only system_admin, support_manager, or the user themselves can access details
  IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
    -- Allow users to view their own details
    IF NOT EXISTS (
      SELECT 1 FROM tenant_nojomarwa.users 
      WHERE id = p_user_id AND auth_user_id = auth.uid()
    ) THEN
      RAISE EXCEPTION 'Permission denied';
    END IF;
  END IF;
  
  -- Return single user details
  RETURN QUERY
  SELECT * FROM tenant_nojomarwa.get_users_with_details()
  WHERE get_users_with_details.id = p_user_id;
END;
$$;

-- Add function comment
COMMENT ON FUNCTION tenant_nojomarwa.get_user_details_by_id(uuid) IS 
'Returns enhanced details for a specific user by ID. 
Users can view their own details. Admins/managers can view any user.';

-- =====================================================
-- SECTION 5: Public Schema Wrapper Functions
-- =====================================================

-- Wrapper for get_users_with_details
CREATE OR REPLACE FUNCTION public.get_users_with_details()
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
  v_tenant_schema TEXT;
BEGIN
  -- Get tenant schema from auth metadata
  SELECT COALESCE(
    (auth.jwt() -> 'user_metadata' ->> 'tenant_schema'),
    'tenant_nojomarwa'
  ) INTO v_tenant_schema;
  
  -- Call tenant-specific function
  RETURN QUERY EXECUTE format('SELECT * FROM %I.get_users_with_details()', v_tenant_schema);
END;
$$;

-- Wrapper for get_user_details_by_id
CREATE OR REPLACE FUNCTION public.get_user_details_by_id(p_user_id uuid)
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
  v_tenant_schema TEXT;
BEGIN
  -- Get tenant schema from auth metadata
  SELECT COALESCE(
    (auth.jwt() -> 'user_metadata' ->> 'tenant_schema'),
    'tenant_nojomarwa'
  ) INTO v_tenant_schema;
  
  -- Call tenant-specific function
  RETURN QUERY EXECUTE format('SELECT * FROM %I.get_user_details_by_id($1)', v_tenant_schema)
  USING p_user_id;
END;
$$;

-- =====================================================
-- SECTION 6: Update Notification Preferences Function
-- =====================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.update_user_notification_preferences(
  p_user_id uuid,
  p_preferences jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = tenant_nojomarwa, public
AS $$
DECLARE
  v_current_user_role VARCHAR;
  v_target_user_role VARCHAR;
  v_result jsonb;
BEGIN
  -- Get current user's role
  SELECT u.role INTO v_current_user_role
  FROM tenant_nojomarwa.users u
  WHERE u.auth_user_id = auth.uid();
  
  -- Get target user's role
  SELECT u.role INTO v_target_user_role
  FROM tenant_nojomarwa.users u
  WHERE u.id = p_user_id;
  
  -- Permission check: system_admin and support_manager can update anyone
  -- Users can update their own preferences
  IF v_current_user_role NOT IN ('system_admin', 'support_manager') THEN
    IF NOT EXISTS (
      SELECT 1 FROM tenant_nojomarwa.users 
      WHERE id = p_user_id AND auth_user_id = auth.uid()
    ) THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Permission denied'
      );
    END IF;
  END IF;
  
  -- Validate JSONB structure (basic validation)
  IF NOT (p_preferences ? 'sms' AND p_preferences ? 'push' AND 
          p_preferences ? 'email' AND p_preferences ? 'in_app') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid preferences structure. Must include sms, push, email, in_app fields'
    );
  END IF;
  
  -- Update notification preferences
  UPDATE tenant_nojomarwa.users
  SET 
    notification_preferences = p_preferences,
    updated_at = now()
  WHERE id = p_user_id
  RETURNING notification_preferences INTO v_result;
  
  RETURN jsonb_build_object(
    'success', true,
    'message', 'Notification preferences updated successfully',
    'preferences', v_result
  );
END;
$$;

-- Add function comment
COMMENT ON FUNCTION tenant_nojomarwa.update_user_notification_preferences(uuid, jsonb) IS 
'Updates notification preferences for a user. 
Users can update their own preferences. Admins/managers can update any user.';

-- Public wrapper
CREATE OR REPLACE FUNCTION public.update_user_notification_preferences(
  p_user_id uuid,
  p_preferences jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tenant_schema TEXT;
  v_result jsonb;
BEGIN
  -- Get tenant schema from auth metadata
  SELECT COALESCE(
    (auth.jwt() -> 'user_metadata' ->> 'tenant_schema'),
    'tenant_nojomarwa'
  ) INTO v_tenant_schema;
  
  -- Call tenant-specific function
  EXECUTE format('SELECT %I.update_user_notification_preferences($1, $2)', v_tenant_schema)
  INTO v_result
  USING p_user_id, p_preferences;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- SECTION 7: Grant Permissions
-- =====================================================

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION public.get_users_with_details() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_details_by_id(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_notification_preferences(uuid, jsonb) TO authenticated;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Summary:
-- ✅ Added last_login_at column (if not exists)
-- ✅ Created performance indexes for ticket queries
-- ✅ Created get_users_with_details() RPC function
-- ✅ Created get_user_details_by_id() RPC function
-- ✅ Created update_user_notification_preferences() RPC function
-- ✅ Added public schema wrappers for multi-tenant support
-- ✅ Granted necessary permissions
-- 
-- Next Steps:
-- 1. Test migration in development environment
-- 2. Create API endpoints to consume these RPC functions
-- 3. Update frontend components to display enhanced data
-- =====================================================
