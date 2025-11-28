-- =====================================================
-- ADD TEST DATA
-- =====================================================
-- Run this AFTER running MINIMAL_DATABASE_SETUP.sql
-- =====================================================

-- =====================================================
-- STEP 1: Check existing data
-- =====================================================

-- Show existing tenants
SELECT 
    id,
    name,
    subdomain,
    subscription_tier,
    status
FROM public.tenants
ORDER BY created_at DESC
LIMIT 5;

-- Show existing users
SELECT 
    id,
    email,
    email_confirmed_at,
    raw_user_meta_data
FROM auth.users
ORDER BY created_at DESC
LIMIT 5;

-- =====================================================
-- STEP 2: Create test tenant (if needed)
-- =====================================================

-- If you already have a tenant, skip this and use the ID from STEP 1
INSERT INTO public.tenants (name, subdomain, schema_name, subscription_tier, status)
VALUES (
    'Test Company',
    'testcompany',
    'tenant_testcompany',
    'professional',
    'active'
)
ON CONFLICT (subdomain) DO UPDATE
SET name = EXCLUDED.name
RETURNING id, name, subdomain;

-- =====================================================
-- STEP 3: Link admin user to tenant
-- =====================================================

-- ⚠️ IMPORTANT: Replace 'YOUR_TENANT_ID' with actual tenant ID from STEP 1 or 2!

-- Method A: If you know the tenant ID
INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
VALUES (
    (SELECT id FROM auth.users WHERE email = 'admin@test.com'),
    'YOUR_TENANT_ID',  -- ⚠️ REPLACE THIS!
    'system_admin',
    true
)
ON CONFLICT (user_id, tenant_id) DO UPDATE
SET role = 'system_admin', is_active = true;

-- Method B: If you want to use the latest tenant automatically
-- UNCOMMENT this and COMMENT OUT Method A above:
/*
INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
SELECT 
    u.id,
    t.id,
    'system_admin',
    true
FROM auth.users u
CROSS JOIN (SELECT id FROM public.tenants ORDER BY created_at DESC LIMIT 1) t
WHERE u.email = 'admin@test.com'
ON CONFLICT (user_id, tenant_id) DO UPDATE
SET role = 'system_admin', is_active = true;
*/

-- =====================================================
-- STEP 4: Verify the mapping
-- =====================================================

SELECT 
    u.email,
    u.id as user_id,
    t.name as tenant_name,
    t.subdomain,
    t.id as tenant_id,
    utm.role,
    utm.is_active,
    utm.created_at
FROM public.user_tenant_mapping utm
JOIN auth.users u ON u.id = utm.user_id
JOIN public.tenants t ON t.id = utm.tenant_id
WHERE u.email = 'admin@test.com';

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

DO $$
DECLARE
    mapping_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO mapping_count
    FROM public.user_tenant_mapping utm
    JOIN auth.users u ON u.id = utm.user_id
    WHERE u.email = 'admin@test.com';
    
    IF mapping_count > 0 THEN
        RAISE NOTICE '✅ SUCCESS! User admin@test.com is mapped to a tenant';
        RAISE NOTICE 'You can now login at http://localhost:3000/login';
        RAISE NOTICE 'Email: admin@test.com';
        RAISE NOTICE 'Password: [the one you set in Supabase Dashboard]';
    ELSE
        RAISE NOTICE '⚠️  WARNING: No mapping found for admin@test.com';
        RAISE NOTICE 'Please check STEP 3 and make sure you replaced YOUR_TENANT_ID';
    END IF;
END $$;
