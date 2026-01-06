-- =====================================================
-- CREATE SUPER ADMIN - SQL SCRIPT
-- =====================================================
-- Run this script in Supabase SQL Editor
-- 
-- PREREQUISITES:
-- 1. Create the auth user first in Supabase Dashboard:
--    Authentication > Users > Add User
--    - Email: admin@yourdomain.com
--    - Password: [your secure password]
--    - Auto Confirm User: YES
--
-- 2. Copy the user ID from the dashboard
-- 3. Replace 'YOUR_AUTH_USER_ID_HERE' below with the actual ID
-- =====================================================

-- Step 1: Define your variables
DO $$
DECLARE
    v_auth_user_id UUID := 'YOUR_AUTH_USER_ID_HERE'; -- REPLACE THIS!
    v_full_name VARCHAR := 'System Administrator';
    v_email VARCHAR := 'admin@yourdomain.com'; -- REPLACE THIS!
    v_admin_level VARCHAR := 'super_admin';
    v_admin_id UUID;
    v_result RECORD;
BEGIN
    -- Verify auth user exists
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_auth_user_id) THEN
        RAISE EXCEPTION 'Auth user with ID % does not exist. Please create the auth user first.', v_auth_user_id;
    END IF;

    -- Create system admin using the function
    SELECT * INTO v_result
    FROM public.create_system_admin(
        v_auth_user_id,
        v_full_name,
        v_email,
        v_admin_level,
        NULL  -- created_by (NULL for first admin)
    );

    -- Check result
    IF v_result.success THEN
        RAISE NOTICE '✅ SUCCESS: Super admin created!';
        RAISE NOTICE '📧 Email: %', v_email;
        RAISE NOTICE '🆔 Auth User ID: %', v_auth_user_id;
        RAISE NOTICE '🎫 Admin ID: %', v_result.admin_id;
        RAISE NOTICE '👤 Name: %', v_full_name;
        RAISE NOTICE '⭐ Level: %', v_admin_level;
        RAISE NOTICE '🔐 Role: system_admin';
        RAISE NOTICE '';
        RAISE NOTICE '✨ You can now login at: http://localhost:3000/login';
    ELSE
        RAISE EXCEPTION 'Failed to create system admin: %', v_result.message;
    END IF;
END $$;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Check system admin record
SELECT 
    id,
    auth_user_id,
    full_name,
    email,
    admin_level,
    permissions,
    is_active,
    status,
    created_at
FROM public.system_admins
WHERE email = 'admin@yourdomain.com'; -- REPLACE THIS!

-- Check auth user metadata
SELECT 
    id,
    email,
    raw_user_meta_data->>'role' as role,
    raw_user_meta_data->>'admin_level' as admin_level,
    raw_app_meta_data->>'is_system_admin' as is_system_admin,
    raw_app_meta_data->>'admin_id' as admin_id,
    email_confirmed_at,
    created_at
FROM auth.users
WHERE email = 'admin@yourdomain.com'; -- REPLACE THIS!

-- =====================================================
-- NOTES
-- =====================================================
-- 
-- To create the auth user via SQL (advanced):
-- This requires the pgcrypto extension for password hashing
--
-- INSERT INTO auth.users (
--     instance_id,
--     id,
--     aud,
--     role,
--     email,
--     encrypted_password,
--     email_confirmed_at,
--     raw_user_meta_data,
--     raw_app_meta_data,
--     created_at,
--     updated_at
-- ) VALUES (
--     '00000000-0000-0000-0000-000000000000',
--     gen_random_uuid(),
--     'authenticated',
--     'authenticated',
--     'admin@yourdomain.com',
--     crypt('YourSecurePassword123!', gen_salt('bf')),
--     NOW(),
--     '{"name": "System Administrator"}'::jsonb,
--     '{}'::jsonb,
--     NOW(),
--     NOW()
-- );
-- =====================================================
