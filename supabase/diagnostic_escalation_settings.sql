-- =====================================================
-- DIAGNOSTIC SCRIPT: Escalation Settings Verification
-- =====================================================
-- This script is READ-ONLY. It will NOT modify any data.
-- Run this in Supabase SQL Editor and share the results.
-- =====================================================

-- =====================================================
-- SECTION 1: Check global_escalation_settings table structure
-- =====================================================
SELECT '=== SECTION 1: global_escalation_settings table columns ===' as section;

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
AND table_name = 'global_escalation_settings'
ORDER BY ordinal_position;

-- =====================================================
-- SECTION 2: Check current global_escalation_settings data
-- =====================================================
SELECT '=== SECTION 2: Current global escalation settings data ===' as section;

SELECT * FROM tenant_nojomarwa.global_escalation_settings;

-- =====================================================
-- SECTION 3: Check teams table escalation_settings column
-- =====================================================
SELECT '=== SECTION 3: Teams with escalation_settings ===' as section;

SELECT 
    id,
    name,
    manager_id,
    escalation_settings,
    is_active
FROM tenant_nojomarwa.teams
ORDER BY name;

-- =====================================================
-- SECTION 4: List all escalation-related functions in tenant schema
-- =====================================================
SELECT '=== SECTION 4: Existing escalation RPC functions ===' as section;

SELECT 
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments,
    pg_get_function_result(p.oid) as return_type
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname LIKE '%escalation%'
ORDER BY p.proname;

-- =====================================================
-- SECTION 5: List public wrapper functions for escalation
-- =====================================================
SELECT '=== SECTION 5: Public escalation wrapper functions ===' as section;

SELECT 
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments,
    pg_get_function_result(p.oid) as return_type
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND (p.proname LIKE '%escalation%' OR p.proname LIKE '%escalate%')
ORDER BY p.proname;

-- =====================================================
-- SECTION 6: Check get_global_escalation_settings function definition
-- =====================================================
SELECT '=== SECTION 6: get_global_escalation_settings function body ===' as section;

SELECT 
    p.proname,
    pg_get_functiondef(p.oid) as function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname = 'get_global_escalation_settings';

-- =====================================================
-- SECTION 7: Check admin_get_tenant_escalation_settings function
-- =====================================================
SELECT '=== SECTION 7: admin_get_tenant_escalation_settings function body ===' as section;

SELECT 
    p.proname,
    pg_get_functiondef(p.oid) as function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND p.proname = 'admin_get_tenant_escalation_settings';

-- =====================================================
-- SECTION 8: Check if public.get_global_escalation_settings wrapper exists
-- =====================================================
SELECT '=== SECTION 8: Check for public wrapper get_global_escalation_settings ===' as section;

SELECT 
    CASE 
        WHEN EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname = 'get_global_escalation_settings'
        ) THEN 'YES - Public wrapper EXISTS'
        ELSE 'NO - Public wrapper MISSING (needs to be created)'
    END as wrapper_status;

-- =====================================================
-- SECTION 9: Check applied migrations (if migration table exists)
-- =====================================================
SELECT '=== SECTION 9: Recent migrations (last 20) ===' as section;

-- Try to get from supabase_migrations if it exists
SELECT name, executed_at
FROM supabase_migrations.schema_migrations
ORDER BY executed_at DESC
LIMIT 20;

-- =====================================================
-- SECTION 10: Verify manager user role access
-- =====================================================
SELECT '=== SECTION 10: Users with support_manager role ===' as section;

SELECT 
    id,
    full_name,
    email,
    role,
    team_id
FROM tenant_nojomarwa.users
WHERE role = 'support_manager'
AND is_active = true;

-- =====================================================
-- END OF DIAGNOSTIC SCRIPT
-- =====================================================
SELECT '=== DIAGNOSTIC COMPLETE - Share all results above ===' as section;
