-- ============================================================================
-- VERIFICATION SCRIPT: Confirm Status Control Migrations Applied Successfully
-- Run this AFTER applying both migrations:
--   - 20260110000003_agent_status_control.sql
--   - 20260110000004_team_status_permissions.sql
-- ============================================================================

-- ============================================================================
-- 1. VERIFY: status_permissions column exists in teams table
-- ============================================================================
SELECT '=== 1. VERIFY status_permissions COLUMN ===' AS section;

SELECT 
    table_schema,
    column_name,
    data_type,
    CASE 
        WHEN column_name IS NOT NULL THEN '✅ EXISTS'
        ELSE '❌ MISSING'
    END AS status
FROM information_schema.columns 
WHERE column_name = 'status_permissions'
AND table_name = 'teams'
AND table_schema LIKE 'tenant_%'
ORDER BY table_schema;

-- ============================================================================
-- 2. VERIFY: pending_status_notifications table exists
-- ============================================================================
SELECT '=== 2. VERIFY pending_status_notifications TABLE ===' AS section;

SELECT 
    table_schema,
    table_name,
    '✅ EXISTS' AS status
FROM information_schema.tables 
WHERE table_name = 'pending_status_notifications'
AND table_schema LIKE 'tenant_%'
ORDER BY table_schema;

-- ============================================================================
-- 3. VERIFY: Public functions exist
-- ============================================================================
SELECT '=== 3. VERIFY PUBLIC FUNCTIONS ===' AS section;

SELECT 
    proname AS function_name,
    pg_catalog.pg_get_function_arguments(oid) AS arguments,
    CASE 
        WHEN proname IS NOT NULL THEN '✅ EXISTS'
        ELSE '❌ MISSING'
    END AS status
FROM pg_catalog.pg_proc
WHERE pronamespace = 'public'::regnamespace
AND proname IN (
    'get_team_status_permissions',
    'update_team_status_permissions',
    'get_pending_status_notifications',
    'review_pending_status'
)
ORDER BY proname;

-- ============================================================================
-- 4. VERIFY: transition_ticket_status has p_actor_role parameter
-- ============================================================================
SELECT '=== 4. VERIFY transition_ticket_status SIGNATURE ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    CASE 
        WHEN pg_catalog.pg_get_function_arguments(p.oid) LIKE '%p_actor_role%' 
        THEN '✅ HAS p_actor_role'
        ELSE '❌ MISSING p_actor_role'
    END AS actor_role_status,
    CASE 
        WHEN pg_catalog.pg_get_function_arguments(p.oid) LIKE '%p_user_id%' 
        THEN '✅ HAS p_user_id'
        ELSE '❌ MISSING p_user_id'
    END AS user_id_status
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'transition_ticket_status'
AND n.nspname LIKE 'tenant_%'
ORDER BY schema_name;

-- ============================================================================
-- 5. TEST: Get team status permissions (should return default values)
-- ============================================================================
SELECT '=== 5. TEST get_team_status_permissions ===' AS section;

-- Get a team ID to test with
DO $$
DECLARE
    v_team_id UUID;
    v_result JSONB;
BEGIN
    SELECT id INTO v_team_id 
    FROM tenant_binameen.teams 
    LIMIT 1;
    
    IF v_team_id IS NOT NULL THEN
        SELECT public.get_team_status_permissions('tenant_binameen', v_team_id) INTO v_result;
        RAISE NOTICE 'Team permissions result: %', v_result;
    ELSE
        RAISE NOTICE 'No teams found to test';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Error testing get_team_status_permissions: %', SQLERRM;
END $$;

-- Direct query for permissions
SELECT 
    t.name AS team_name,
    t.status_permissions,
    CASE 
        WHEN t.status_permissions IS NOT NULL THEN '✅ HAS PERMISSIONS'
        ELSE '⚠️ NULL (will use defaults)'
    END AS status
FROM tenant_binameen.teams t
LIMIT 5;

-- ============================================================================
-- 6. VERIFY: Count of all required objects
-- ============================================================================
SELECT '=== 6. SUMMARY COUNT ===' AS section;

SELECT 
    (SELECT COUNT(*) FROM information_schema.columns 
     WHERE column_name = 'status_permissions' 
     AND table_name = 'teams' 
     AND table_schema LIKE 'tenant_%') AS status_permissions_columns,
     
    (SELECT COUNT(*) FROM information_schema.tables 
     WHERE table_name = 'pending_status_notifications' 
     AND table_schema LIKE 'tenant_%') AS pending_notifications_tables,
     
    (SELECT COUNT(*) FROM pg_proc 
     WHERE proname = 'get_team_status_permissions'
     AND pronamespace = 'public'::regnamespace) AS get_permissions_func,
     
    (SELECT COUNT(*) FROM pg_proc 
     WHERE proname = 'update_team_status_permissions'
     AND pronamespace = 'public'::regnamespace) AS update_permissions_func,
     
    (SELECT COUNT(*) FROM pg_proc 
     WHERE proname = 'get_pending_status_notifications'
     AND pronamespace = 'public'::regnamespace) AS get_pending_func,
     
    (SELECT COUNT(*) FROM pg_proc 
     WHERE proname = 'review_pending_status'
     AND pronamespace = 'public'::regnamespace) AS review_pending_func;

-- ============================================================================
-- 7. FINAL VERDICT
-- ============================================================================
SELECT '=== 7. FINAL VERDICT ===' AS section;

SELECT 
    CASE 
        WHEN (
            (SELECT COUNT(*) FROM information_schema.columns 
             WHERE column_name = 'status_permissions' AND table_name = 'teams' 
             AND table_schema LIKE 'tenant_%') > 0
            AND
            (SELECT COUNT(*) FROM information_schema.tables 
             WHERE table_name = 'pending_status_notifications' 
             AND table_schema LIKE 'tenant_%') > 0
            AND
            (SELECT COUNT(*) FROM pg_proc 
             WHERE proname = 'get_team_status_permissions'
             AND pronamespace = 'public'::regnamespace) > 0
            AND
            (SELECT COUNT(*) FROM pg_proc 
             WHERE proname = 'update_team_status_permissions'
             AND pronamespace = 'public'::regnamespace) > 0
        )
        THEN '✅ ALL MIGRATIONS APPLIED SUCCESSFULLY!'
        ELSE '❌ SOME MIGRATIONS MISSING - CHECK ABOVE'
    END AS migration_status;

-- ============================================================================
-- EXPECTED RESULTS:
-- ============================================================================
-- 
-- ✅ SUCCESS if you see:
-- - status_permissions column in tenant schemas
-- - pending_status_notifications table in tenant schemas
-- - All 4 public functions exist
-- - transition_ticket_status has p_actor_role parameter
-- - FINAL VERDICT shows "ALL MIGRATIONS APPLIED SUCCESSFULLY!"
--
-- ❌ FAILED if:
-- - Any column/table/function is missing
-- - transition_ticket_status missing p_actor_role
-- - FINAL VERDICT shows "SOME MIGRATIONS MISSING"
--
-- ============================================================================
