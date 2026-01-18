-- ============================================================================
-- LANDING PAGE SYSTEM DIAGNOSTIC QUERY
-- Run this in Supabase SQL Editor to verify database state
-- ============================================================================

-- 1. Check if tables exist
SELECT '=== TABLE EXISTENCE CHECK ===' as section;
SELECT 
    tablename,
    CASE WHEN tablename IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END as status
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('landing_page_configs', 'landing_page_sections', 'landing_page_assets');

-- 2. Check RPC functions exist and their security settings
SELECT '=== RPC FUNCTIONS CHECK ===' as section;
SELECT 
    p.proname as function_name,
    CASE 
        WHEN p.prosecdef THEN '🔒 SECURITY DEFINER' 
        ELSE '🔓 SECURITY INVOKER' 
    END as security,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND p.proname IN (
    'get_landing_page_config',
    'get_published_landing_page', 
    'publish_landing_page',
    'reset_landing_page_to_default',
    'initialize_tenant_landing_page',
    'reorder_landing_page_sections'
)
ORDER BY p.proname;

-- 3. Check RLS status on tables
SELECT '=== RLS STATUS CHECK ===' as section;
SELECT 
    schemaname,
    tablename,
    CASE WHEN rowsecurity THEN '✅ RLS ENABLED' ELSE '❌ RLS DISABLED' END as rls_status
FROM pg_tables
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%';

-- 4. List all RLS policies on landing page tables
SELECT '=== RLS POLICIES CHECK ===' as section;
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd as operation
FROM pg_policies
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%'
ORDER BY tablename, policyname;

-- 5. Check if any landing page configs exist (for any tenant)
SELECT '=== LANDING PAGE DATA CHECK ===' as section;
SELECT 
    'landing_page_configs' as table_name,
    COUNT(*) as record_count
FROM public.landing_page_configs
UNION ALL
SELECT 
    'landing_page_sections',
    COUNT(*)
FROM public.landing_page_sections
UNION ALL
SELECT 
    'landing_page_assets',
    COUNT(*)
FROM public.landing_page_assets;

-- 6. Check specific tenant's landing page status
SELECT '=== TENANT LANDING PAGE STATUS ===' as section;
SELECT 
    t.id as tenant_id,
    t.name as tenant_name,
    CASE WHEN lpc.id IS NOT NULL THEN '✅ HAS CONFIG' ELSE '❌ NO CONFIG' END as config_status,
    lpc.status as publish_status,
    (SELECT COUNT(*) FROM public.landing_page_sections WHERE config_id = lpc.id) as section_count
FROM public.tenants t
LEFT JOIN public.landing_page_configs lpc ON lpc.tenant_id = t.id
WHERE t.status = 'active'
LIMIT 10;

-- 7. Check get_landing_page_config function definition (to verify hotfix applied)
SELECT '=== FUNCTION DEFINITION CHECK ===' as section;
SELECT 
    'get_landing_page_config' as function_name,
    CASE 
        WHEN pg_get_functiondef(p.oid) LIKE '%NO AUTHORIZATION CHECK%' THEN '✅ HOTFIX APPLIED'
        WHEN pg_get_functiondef(p.oid) LIKE '%Unauthorized access%' THEN '❌ ORIGINAL (NEEDS HOTFIX)'
        ELSE '⚠️ UNKNOWN STATE'
    END as hotfix_status
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public' AND p.proname = 'get_landing_page_config';

-- 8. Check if service_role policies exist (for admin client access)
SELECT '=== SERVICE ROLE POLICIES CHECK ===' as section;
SELECT 
    tablename,
    policyname,
    CASE 
        WHEN policyname LIKE '%service_role%' THEN '✅ SERVICE ROLE POLICY EXISTS'
        ELSE '⚠️ Regular policy'
    END as policy_type
FROM pg_policies
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%'
AND (roles::text LIKE '%service_role%' OR policyname LIKE '%service_role%');

-- 9. Check for potential issues
SELECT '=== POTENTIAL ISSUES SUMMARY ===' as section;
SELECT 
    'No service_role policies' as issue,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_policies 
              WHERE schemaname = 'public' 
              AND tablename LIKE 'landing_page%' 
              AND roles::text LIKE '%service_role%') = 0 
        THEN '⚠️ ISSUE: Admin client may be blocked by RLS'
        ELSE '✅ OK'
    END as status
UNION ALL
SELECT
    'Hotfix not applied',
    CASE 
        WHEN EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public' 
            AND p.proname = 'get_landing_page_config'
            AND pg_get_functiondef(p.oid) LIKE '%Unauthorized access%'
        ) THEN '⚠️ ISSUE: RPC authorization will fail with admin client'
        ELSE '✅ OK (or function missing)'
    END
UNION ALL
SELECT
    'Missing tenant configs',
    CASE 
        WHEN (SELECT COUNT(*) FROM public.tenants WHERE status = 'active') > 
             (SELECT COUNT(*) FROM public.landing_page_configs)
        THEN '⚠️ ISSUE: Some tenants have no landing page config'
        ELSE '✅ OK'
    END;
