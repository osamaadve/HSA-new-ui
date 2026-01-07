-- =====================================================
-- FIXED DIAGNOSTIC: Functions that reference auto_escalation fields
-- Focus: tenant_nojomarwa only
-- =====================================================

-- =====================================================
-- SECTION 1: Functions in tenant_nojomarwa that contain auto_escalation terms
-- =====================================================
SELECT '=== SECTION 1: tenant_nojomarwa functions with auto_escalation terms ===' as section;

SELECT 
    p.proname as function_name,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%auto_escalation_enabled%' THEN 'YES'
        ELSE 'NO'
    END as has_auto_escalation_enabled,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%auto_escalation_thresholds%' THEN 'YES'
        ELSE 'NO'
    END as has_auto_escalation_thresholds,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%notify_requester_on_escalation%' THEN 'YES'
        ELSE 'NO'
    END as has_notify_requester
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname LIKE '%escalation%'
ORDER BY p.proname;

-- =====================================================
-- SECTION 2: Functions in PUBLIC schema that contain auto_escalation terms
-- =====================================================
SELECT '=== SECTION 2: public functions with auto_escalation terms ===' as section;

SELECT 
    p.proname as function_name,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%auto_escalation_enabled%' THEN 'YES'
        ELSE 'NO'
    END as has_auto_escalation_enabled,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%auto_escalation_thresholds%' THEN 'YES'
        ELSE 'NO'
    END as has_auto_escalation_thresholds,
    CASE 
        WHEN pg_get_functiondef(p.oid) ILIKE '%notify_requester_on_escalation%' THEN 'YES'
        ELSE 'NO'
    END as has_notify_requester
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND (p.proname LIKE '%escalation%' OR p.proname LIKE '%escalate%')
ORDER BY p.proname;

-- =====================================================
-- SECTION 3: Check get_global_escalation_settings specifically
-- =====================================================
SELECT '=== SECTION 3: Does get_global_escalation_settings return these fields? ===' as section;

SELECT 
    'tenant_nojomarwa.get_global_escalation_settings' as function_name,
    pg_get_functiondef(p.oid) ILIKE '%v_settings.auto_escalation_enabled%' as returns_auto_escalation_enabled,
    pg_get_functiondef(p.oid) ILIKE '%v_settings.auto_escalation_thresholds%' as returns_auto_escalation_thresholds,
    pg_get_functiondef(p.oid) ILIKE '%v_settings.notify_requester_on_escalation%' as returns_notify_requester
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname = 'get_global_escalation_settings';

-- =====================================================
-- SECTION 4: Check admin_get_tenant_escalation_settings
-- =====================================================
SELECT '=== SECTION 4: Does admin_get_tenant_escalation_settings return these fields? ===' as section;

SELECT 
    'public.admin_get_tenant_escalation_settings' as function_name,
    pg_get_functiondef(p.oid) ILIKE '%auto_escalation_enabled%' as returns_auto_escalation_enabled,
    pg_get_functiondef(p.oid) ILIKE '%auto_escalation_thresholds%' as returns_auto_escalation_thresholds,
    pg_get_functiondef(p.oid) ILIKE '%notify_requester_on_escalation%' as returns_notify_requester
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND p.proname = 'admin_get_tenant_escalation_settings';

-- =====================================================
-- SECTION 5: Test actual output of get_global_escalation_settings
-- Run this as an authenticated manager user to see actual return
-- =====================================================
SELECT '=== SECTION 5: Check if public wrapper exists for get_global_escalation_settings ===' as section;

SELECT 
    CASE 
        WHEN EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname = 'get_global_escalation_settings'
        ) THEN 'YES - Wrapper exists'
        ELSE 'NO - Wrapper MISSING'
    END as public_wrapper_status;

-- =====================================================
-- SECTION 6: Summary of the issue
-- =====================================================
SELECT '=== SECTION 6: SUMMARY ===' as section;

SELECT 'The 3 fields exist in the table but get_global_escalation_settings() does not return them' as issue_summary;

-- =====================================================
-- END
-- =====================================================
SELECT '=== DIAGNOSTIC COMPLETE ===' as section;
