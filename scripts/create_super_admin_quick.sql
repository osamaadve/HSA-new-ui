-- =====================================================
-- QUICK CREATE SUPER ADMIN - SINGLE QUERY
-- =====================================================
-- Copy this entire block and paste into Supabase SQL Editor
-- Replace the variables at the top with your values
-- =====================================================

SELECT public.create_system_admin(
    'b62c2332-341c-44e4-ab95-c4b535a1a987'::UUID,        -- ⚠️ REPLACE: Get this from Supabase Auth > Users
    'System Administrator',                 -- Full Name
    'admin10@gmail.com',                -- ⚠️ REPLACE: Email address
    'super_admin',                         -- Admin Level (super_admin, admin, or support)
    NULL                                   -- Created By (NULL for first admin)
);

-- =====================================================
-- EXPECTED OUTPUT
-- =====================================================
-- If successful, you should see:
-- 
-- | success | admin_id                             | message                            |
-- |---------|--------------------------------------|------------------------------------|
-- | true    | xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx | System admin created successfully  |
-- 
-- =====================================================

-- =====================================================
-- VERIFICATION
-- =====================================================
-- Run these queries to verify the admin was created:

-- 1. Check system admin record
SELECT * FROM public.system_admins 
WHERE email = 'admin10@gmail.com' 
ORDER BY created_at DESC LIMIT 1;

-- 2. Check auth user metadata
SELECT 
    email,
    raw_user_meta_data->>'role' as user_role,
    raw_app_meta_data->>'is_system_admin' as is_admin
FROM auth.users 
WHERE email = 'admin10@gmail.com';

-- =====================================================
-- TROUBLESHOOTING
-- =====================================================
-- 
-- ERROR: "Auth user does not exist"
--   → Create the auth user first in Supabase Dashboard
--   → Go to: Authentication > Users > Add User
-- 
-- ERROR: "User is already a system admin"
--   → This email is already a system admin
--   → Use a different email or update the existing admin
-- 
-- ERROR: "Invalid admin level"
--   → Use: 'super_admin', 'admin', or 'support'
-- 
-- =====================================================
