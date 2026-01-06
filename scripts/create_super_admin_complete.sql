-- =====================================================
-- COMPLETE SUPER ADMIN CREATION
-- =====================================================
-- This script creates BOTH the auth user AND system admin
-- Run in Supabase SQL Editor
-- 
-- ⚠️ IMPORTANT: Change the email and password below!
-- =====================================================

DO $$
DECLARE
    -- 🔧 CONFIGURE THESE VALUES
    v_email VARCHAR := 'admin@yourdomain.com';  -- ⚠️ CHANGE THIS
    v_password VARCHAR := 'ChangeThisPassword123!';  -- ⚠️ CHANGE THIS
    v_full_name VARCHAR := 'System Administrator';
    v_admin_level VARCHAR := 'super_admin';
    
    -- Internal variables
    v_auth_user_id UUID;
    v_admin_result RECORD;
    v_user_exists BOOLEAN;
BEGIN
    RAISE NOTICE '🚀 Starting super admin creation...';
    RAISE NOTICE '';
    
    -- Check if email already exists
    SELECT EXISTS (
        SELECT 1 FROM auth.users WHERE email = v_email
    ) INTO v_user_exists;
    
    IF v_user_exists THEN
        RAISE NOTICE '⚠️  Auth user already exists with email: %', v_email;
        
        -- Get existing user ID
        SELECT id INTO v_auth_user_id
        FROM auth.users
        WHERE email = v_email;
        
        RAISE NOTICE '📝 Using existing user ID: %', v_auth_user_id;
    ELSE
        RAISE NOTICE '📝 Creating new auth user...';
        
        -- Create auth user
        -- Note: This creates a basic auth user
        -- Password will need to be set via Supabase Dashboard or Auth Admin API
        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            email_confirmed_at,
            raw_user_meta_data,
            raw_app_meta_data,
            created_at,
            updated_at,
            confirmation_token,
            recovery_token
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            gen_random_uuid(),
            'authenticated',
            'authenticated',
            v_email,
            NOW(),  -- Auto-confirm email
            jsonb_build_object('name', v_full_name),
            '{}'::jsonb,
            NOW(),
            NOW(),
            '',
            ''
        )
        RETURNING id INTO v_auth_user_id;
        
        RAISE NOTICE '✅ Auth user created: %', v_auth_user_id;
        RAISE NOTICE '⚠️  IMPORTANT: Set password via Supabase Dashboard or Auth Admin API';
    END IF;
    
    RAISE NOTICE '';
    RAISE NOTICE '📝 Creating system admin record...';
    
    -- Create system admin record
    SELECT * INTO v_admin_result
    FROM public.create_system_admin(
        v_auth_user_id,
        v_full_name,
        v_email,
        v_admin_level,
        NULL
    );
    
    IF v_admin_result.success THEN
        RAISE NOTICE '';
        RAISE NOTICE '========================================';
        RAISE NOTICE '✅ SUCCESS! Super Admin Created';
        RAISE NOTICE '========================================';
        RAISE NOTICE '📧 Email:          %', v_email;
        RAISE NOTICE '🆔 User ID:        %', v_auth_user_id;
        RAISE NOTICE '🎫 Admin ID:       %', v_admin_result.admin_id;
        RAISE NOTICE '👤 Name:           %', v_full_name;
        RAISE NOTICE '⭐ Level:          %', v_admin_level;
        RAISE NOTICE '🔐 Role:           system_admin';
        RAISE NOTICE '========================================';
        RAISE NOTICE '';
        
        IF NOT v_user_exists THEN
            RAISE NOTICE '⚠️  NEXT STEP: Set password in Supabase Dashboard:';
            RAISE NOTICE '   1. Go to: Authentication > Users';
            RAISE NOTICE '   2. Find: %', v_email;
            RAISE NOTICE '   3. Click Actions > Reset Password';
            RAISE NOTICE '';
        END IF;
        
        RAISE NOTICE '✨ Login URL: http://localhost:3000/login';
        RAISE NOTICE '';
    ELSE
        RAISE EXCEPTION '❌ Failed to create system admin: %', v_admin_result.message;
    END IF;
    
END $$;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

RAISE NOTICE '📊 Verification Queries:';
RAISE NOTICE '';

-- Show system admin details
SELECT 
    '🎯 System Admin Record' as info,
    id,
    auth_user_id,
    full_name,
    email,
    admin_level,
    is_active,
    status,
    can_create_tenants,
    can_delete_tenants,
    can_manage_billing,
    login_count,
    created_at
FROM public.system_admins
WHERE email = 'admin@yourdomain.com'  -- ⚠️ CHANGE THIS
ORDER BY created_at DESC
LIMIT 1;

-- Show auth user metadata
SELECT 
    '🔐 Auth User Metadata' as info,
    id,
    email,
    email_confirmed_at,
    raw_user_meta_data->>'name' as name,
    raw_user_meta_data->>'role' as user_role,
    raw_user_meta_data->>'admin_level' as admin_level,
    raw_app_meta_data->>'is_system_admin' as is_system_admin,
    raw_app_meta_data->>'admin_id' as admin_id,
    created_at
FROM auth.users
WHERE email = 'admin@yourdomain.com'  -- ⚠️ CHANGE THIS
LIMIT 1;

-- Show permissions
SELECT 
    '🔑 Admin Permissions' as info,
    email,
    admin_level,
    permissions,
    can_create_tenants,
    can_delete_tenants,
    can_manage_billing,
    can_access_all_data
FROM public.system_admins
WHERE email = 'admin@yourdomain.com'  -- ⚠️ CHANGE THIS
ORDER BY created_at DESC
LIMIT 1;

-- =====================================================
-- CLEANUP (if needed)
-- =====================================================
-- Uncomment to delete the created admin:
/*
DO $$
DECLARE
    v_auth_user_id UUID;
BEGIN
    -- Get auth user ID
    SELECT auth_user_id INTO v_auth_user_id
    FROM public.system_admins
    WHERE email = 'admin@yourdomain.com';  -- ⚠️ CHANGE THIS
    
    -- Delete system admin record (soft delete)
    UPDATE public.system_admins
    SET deleted_at = NOW(), is_active = false
    WHERE email = 'admin@yourdomain.com';  -- ⚠️ CHANGE THIS
    
    -- Delete auth user (optional - be careful!)
    -- DELETE FROM auth.users WHERE id = v_auth_user_id;
    
    RAISE NOTICE '🗑️  System admin deleted';
END $$;
*/
