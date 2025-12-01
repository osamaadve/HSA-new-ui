-- ============================================================================
-- CREATE SYSTEM ADMIN USER
-- ============================================================================
-- This script creates a complete system admin user with both:
-- 1. Auth user in auth.users with system_admin role
-- 2. Admin profile in public.system_admins table
--
-- INSTRUCTIONS:
-- 1. First, sign up through the login page (http://localhost:3000/login)
-- 2. Then run this script, replacing the email with yours
-- 3. Log out and log back in
-- ============================================================================

-- ============================================================================
-- CONFIGURATION - CHANGE THESE VALUES
-- ============================================================================
\set admin_email 'admin@hsa-system.com'          -- ← CHANGE THIS TO YOUR EMAIL
\set admin_name 'System Administrator'            -- ← CHANGE THIS TO YOUR NAME
\set admin_phone '+1234567890'                    -- ← OPTIONAL: Your phone
\set admin_level 'super_admin'                    -- Options: super_admin, admin, support

-- ============================================================================
-- STEP 1: Update auth.users role to system_admin
-- ============================================================================
DO $$
DECLARE
  v_user_id uuid;
  v_user_email text := :'admin_email';
BEGIN
  -- Get the user ID
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = v_user_email;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User with email % not found. Please sign up first through the login page.', v_user_email;
  END IF;

  -- Update the user's role in metadata
  UPDATE auth.users 
  SET raw_app_meta_data = jsonb_set(
    COALESCE(raw_app_meta_data, '{}'::jsonb),
    '{role}',
    '"system_admin"'
  )
  WHERE id = v_user_id;

  RAISE NOTICE 'Updated auth.users role to system_admin for user: %', v_user_id;
END $$;

-- ============================================================================
-- STEP 2: Create or Update system_admins profile
-- ============================================================================
DO $$
DECLARE
  v_user_id uuid;
  v_user_email text := :'admin_email';
  v_admin_name text := :'admin_name';
  v_admin_phone text := :'admin_phone';
  v_admin_level text := :'admin_level';
BEGIN
  -- Get the user ID
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = v_user_email;

  -- Insert or update the system_admins record
  INSERT INTO public.system_admins (
    auth_user_id,
    full_name,
    email,
    phone,
    admin_level,
    permissions,
    can_create_tenants,
    can_delete_tenants,
    can_manage_billing,
    can_access_all_data,
    is_active,
    status,
    created_by,
    updated_by
  ) VALUES (
    v_user_id,
    v_admin_name,
    v_user_email,
    v_admin_phone,
    v_admin_level,
    CASE v_admin_level
      WHEN 'super_admin' THEN '{"manage_users": true, "create_tenants": true, "delete_tenants": true, "manage_billing": true, "access_all_data": true, "manage_system_settings": true}'::jsonb
      WHEN 'admin' THEN '{"manage_users": true, "create_tenants": true, "delete_tenants": false, "manage_billing": false, "access_all_data": false, "manage_system_settings": true}'::jsonb
      ELSE '{"manage_users": false, "create_tenants": false, "delete_tenants": false, "manage_billing": false, "access_all_data": false, "manage_system_settings": false}'::jsonb
    END,
    CASE v_admin_level WHEN 'super_admin' THEN true ELSE true END,
    CASE v_admin_level WHEN 'super_admin' THEN true ELSE false END,
    CASE v_admin_level WHEN 'super_admin' THEN true ELSE false END,
    CASE v_admin_level WHEN 'super_admin' THEN true ELSE false END,
    true,
    'active',
    v_user_id,  -- created_by self
    v_user_id   -- updated_by self
  )
  ON CONFLICT (auth_user_id) 
  DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    admin_level = EXCLUDED.admin_level,
    permissions = EXCLUDED.permissions,
    can_create_tenants = EXCLUDED.can_create_tenants,
    can_delete_tenants = EXCLUDED.can_delete_tenants,
    can_manage_billing = EXCLUDED.can_manage_billing,
    can_access_all_data = EXCLUDED.can_access_all_data,
    is_active = true,
    status = 'active',
    updated_by = v_user_id,
    updated_at = now();

  RAISE NOTICE 'Created/Updated system_admins profile for: % (%)', v_admin_name, v_user_email;
END $$;

-- ============================================================================
-- STEP 3: Verify the setup
-- ============================================================================
SELECT 
  sa.id as admin_id,
  sa.auth_user_id,
  sa.full_name,
  sa.email,
  sa.admin_level,
  sa.is_active,
  sa.status,
  au.raw_app_meta_data->>'role' as auth_role,
  sa.permissions,
  sa.can_create_tenants,
  sa.can_delete_tenants,
  sa.can_manage_billing,
  sa.can_access_all_data,
  sa.created_at
FROM public.system_admins sa
JOIN auth.users au ON au.id = sa.auth_user_id
WHERE sa.email = :'admin_email';

-- ============================================================================
-- Expected Output:
-- ============================================================================
-- You should see:
-- - admin_id: UUID of the admin record
-- - auth_user_id: UUID from auth.users
-- - full_name: Your name
-- - email: Your email
-- - admin_level: super_admin (or admin/support)
-- - is_active: true
-- - status: active
-- - auth_role: system_admin
-- - permissions: JSON with all permissions
-- - can_* flags: based on admin_level
-- ============================================================================

-- ============================================================================
-- TROUBLESHOOTING
-- ============================================================================

-- If you see "User not found" error:
-- 1. Sign up first at http://localhost:3000/login
-- 2. Then run this script

-- To see all existing auth users:
-- SELECT id, email, created_at, raw_app_meta_data->>'role' as role
-- FROM auth.users 
-- ORDER BY created_at DESC;

-- To see all system admins:
-- SELECT id, email, admin_level, status, is_active 
-- FROM public.system_admins
-- ORDER BY created_at DESC;

-- ============================================================================
