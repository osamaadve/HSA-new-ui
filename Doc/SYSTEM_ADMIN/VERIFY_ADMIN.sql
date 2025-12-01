-- Quick verification: Check if admin exists

-- 1. Check auth.users
SELECT 
  id,
  email,
  raw_app_meta_data->>'role' as role,
  created_at
FROM auth.users
ORDER BY created_at DESC
LIMIT 5;

-- 2. Check system_admins table
SELECT 
  id,
  auth_user_id,
  email,
  admin_level,
  is_active,
  status,
  permissions
FROM public.system_admins
ORDER BY created_at DESC
LIMIT 5;

-- 3. Check if they're linked correctly
SELECT 
  au.email as auth_email,
  au.raw_app_meta_data->>'role' as auth_role,
  sa.email as admin_email,
  sa.admin_level,
  sa.is_active,
  sa.status
FROM auth.users au
LEFT JOIN public.system_admins sa ON sa.auth_user_id = au.id
WHERE au.email = 'admin10@gmail.com'; -- ← CHANGE THIS

-- Expected: Both tables should have matching records with role='system_admin' and is_active=true
