-- ============================================================================
-- CLEANUP SCRIPT: Remove old transition_ticket_status functions
-- This removes the old function signatures and keeps only the new one
-- ============================================================================

-- ============================================================================
-- 1. First, let's see what functions exist
-- ============================================================================
SELECT '=== BEFORE CLEANUP ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'transition_ticket_status'
ORDER BY schema_name, arguments;

-- ============================================================================
-- 2. Drop old function signature in tenant_binameen
-- The old signature: (p_ticket_id, p_new_status, p_reason, p_solution_summary, ...)
-- No p_actor_role parameter
-- ============================================================================

-- Drop old version for tenant_binameen
DROP FUNCTION IF EXISTS tenant_binameen.transition_ticket_status(
    p_ticket_id UUID,
    p_new_status VARCHAR,
    p_reason TEXT,
    p_solution_summary TEXT,
    p_client_evaluation VARCHAR,
    p_client_evaluation_notes TEXT,
    p_client_evaluation_rating INTEGER
);

-- ============================================================================
-- 3. Verify only new version remains
-- ============================================================================
SELECT '=== AFTER CLEANUP ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments,
    CASE 
        WHEN pg_catalog.pg_get_function_arguments(p.oid) LIKE '%p_actor_role%' 
        THEN '✅ NEW VERSION'
        ELSE '⚠️ OLD VERSION'
    END AS version_status
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'transition_ticket_status'
AND n.nspname LIKE 'tenant_%'
ORDER BY schema_name;

-- ============================================================================
-- 4. Summary
-- ============================================================================
SELECT '=== SUMMARY ===' AS section;

SELECT 
    (SELECT COUNT(*) FROM pg_catalog.pg_proc p
     JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE p.proname = 'transition_ticket_status'
     AND n.nspname = 'tenant_binameen'
     AND pg_catalog.pg_get_function_arguments(p.oid) LIKE '%p_actor_role%') AS new_version_count,
    (SELECT COUNT(*) FROM pg_catalog.pg_proc p
     JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE p.proname = 'transition_ticket_status'
     AND n.nspname = 'tenant_binameen'
     AND pg_catalog.pg_get_function_arguments(p.oid) NOT LIKE '%p_actor_role%') AS old_version_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_catalog.pg_proc p
              JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
              WHERE p.proname = 'transition_ticket_status'
              AND n.nspname = 'tenant_binameen'
              AND pg_catalog.pg_get_function_arguments(p.oid) NOT LIKE '%p_actor_role%') = 0
        THEN '✅ CLEANUP SUCCESSFUL - Only new version exists'
        ELSE '❌ OLD VERSION STILL EXISTS'
    END AS cleanup_status;

-- ============================================================================
-- NOTE: tenant_nojomarwa is intentionally excluded from migrations
-- If you want to update it too, run this:
-- ============================================================================
-- 
-- To update tenant_nojomarwa (OPTIONAL - only if needed):
-- You would need to run the full transition_ticket_status creation for that schema
-- 
-- ============================================================================
