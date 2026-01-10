-- ============================================================================
-- DIAGNOSTIC SCRIPT: Pre-Migration Check for Team Status Permissions
-- Run this BEFORE applying 20260110000004_team_status_permissions.sql
-- ============================================================================

-- ============================================================================
-- 1. CHECK: Does status_permissions column already exist in teams table?
-- ============================================================================
SELECT '=== 1. CHECKING status_permissions COLUMN ===' AS section;

SELECT 
    table_schema,
    table_name,
    column_name,
    data_type,
    column_default
FROM information_schema.columns 
WHERE column_name = 'status_permissions'
AND table_name = 'teams'
ORDER BY table_schema;

-- Count of schemas that already have this column
SELECT 
    COUNT(*) AS schemas_with_column,
    CASE 
        WHEN COUNT(*) > 0 THEN '⚠️ Column already exists in some schemas'
        ELSE '✅ Column does not exist - safe to add'
    END AS status
FROM information_schema.columns 
WHERE column_name = 'status_permissions'
AND table_name = 'teams';

-- ============================================================================
-- 2. CHECK: Does get_team_status_permissions function exist?
-- ============================================================================
SELECT '=== 2. CHECKING get_team_status_permissions FUNCTION ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments,
    pg_catalog.pg_get_function_result(p.oid) AS return_type
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'get_team_status_permissions'
ORDER BY schema_name;

SELECT 
    COUNT(*) AS function_count,
    CASE 
        WHEN COUNT(*) > 0 THEN '⚠️ Function already exists'
        ELSE '✅ Function does not exist - safe to create'
    END AS status
FROM pg_catalog.pg_proc p
WHERE p.proname = 'get_team_status_permissions';

-- ============================================================================
-- 3. CHECK: Does update_team_status_permissions function exist?
-- ============================================================================
SELECT '=== 3. CHECKING update_team_status_permissions FUNCTION ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments,
    pg_catalog.pg_get_function_result(p.oid) AS return_type
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'update_team_status_permissions'
ORDER BY schema_name;

SELECT 
    COUNT(*) AS function_count,
    CASE 
        WHEN COUNT(*) > 0 THEN '⚠️ Function already exists'
        ELSE '✅ Function does not exist - safe to create'
    END AS status
FROM pg_catalog.pg_proc p
WHERE p.proname = 'update_team_status_permissions';

-- ============================================================================
-- 4. CHECK: transition_ticket_status function - does it exist and signature
-- ============================================================================
SELECT '=== 4. CHECKING transition_ticket_status FUNCTION ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments,
    pg_catalog.pg_get_function_result(p.oid) AS return_type
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname = 'transition_ticket_status'
ORDER BY schema_name;

-- ============================================================================
-- 5. CHECK: List all tenant schemas
-- ============================================================================
SELECT '=== 5. TENANT SCHEMAS ===' AS section;

SELECT 
    schema_name,
    EXISTS(
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = t.schema_name AND table_name = 'teams'
    ) AS has_teams_table,
    EXISTS(
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = t.schema_name AND table_name = 'tickets'
    ) AS has_tickets_table
FROM public.tenants t
WHERE schema_name LIKE 'tenant_%'
ORDER BY schema_name;

-- ============================================================================
-- 6. CHECK: Similar/related functions that might conflict
-- ============================================================================
SELECT '=== 6. SIMILAR FUNCTIONS CHECK ===' AS section;

SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_arguments(p.oid) AS arguments
FROM pg_catalog.pg_proc p
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname ILIKE '%team%permission%'
   OR p.proname ILIKE '%status_permission%'
   OR p.proname ILIKE '%agent_permission%'
ORDER BY function_name, schema_name;

-- ============================================================================
-- 7. CHECK: teams table structure in first tenant
-- ============================================================================
SELECT '=== 7. TEAMS TABLE STRUCTURE (first tenant) ===' AS section;

DO $$
DECLARE
    v_schema TEXT;
    v_query TEXT;
BEGIN
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE schema_name LIKE 'tenant_%' 
    AND schema_name != 'tenant_nojomarwa'
    LIMIT 1;
    
    IF v_schema IS NOT NULL THEN
        v_query := format('
            SELECT column_name, data_type, column_default 
            FROM information_schema.columns 
            WHERE table_schema = %L AND table_name = ''teams''
            ORDER BY ordinal_position
        ', v_schema);
        
        RAISE NOTICE 'Schema: %', v_schema;
        -- Execute the query to show structure
    END IF;
END $$;

-- Direct query for teams table columns
SELECT 
    c.table_schema,
    c.column_name, 
    c.data_type, 
    c.column_default
FROM information_schema.columns c
JOIN public.tenants t ON c.table_schema = t.schema_name
WHERE c.table_name = 'teams'
AND t.schema_name LIKE 'tenant_%'
AND t.schema_name != 'tenant_nojomarwa'
ORDER BY c.table_schema, c.ordinal_position
LIMIT 30;

-- ============================================================================
-- 8. SUMMARY
-- ============================================================================
SELECT '=== 8. SUMMARY ===' AS section;

SELECT 
    (SELECT COUNT(*) FROM information_schema.columns 
     WHERE column_name = 'status_permissions' AND table_name = 'teams') AS existing_column_count,
    (SELECT COUNT(*) FROM pg_proc WHERE proname = 'get_team_status_permissions') AS get_func_count,
    (SELECT COUNT(*) FROM pg_proc WHERE proname = 'update_team_status_permissions') AS update_func_count,
    (SELECT COUNT(*) FROM pg_proc WHERE proname = 'transition_ticket_status') AS transition_func_count,
    (SELECT COUNT(*) FROM public.tenants WHERE schema_name LIKE 'tenant_%' AND schema_name != 'tenant_nojomarwa') AS tenant_count;

-- ============================================================================
-- RESULT INTERPRETATION:
-- ============================================================================
-- 
-- ✅ SAFE TO RUN MIGRATION IF:
-- - existing_column_count = 0 (column doesn't exist yet)
-- - get_func_count = 0 (function doesn't exist in public schema)
-- - update_func_count = 0 (function doesn't exist in public schema)
-- - transition_func_count > 0 (function should exist from previous migration)
--
-- ⚠️ REVIEW REQUIRED IF:
-- - existing_column_count > 0 (column already exists - check if values are set)
-- - get_func_count > 0 (function exists - migration uses CREATE OR REPLACE)
-- - update_func_count > 0 (function exists - migration uses CREATE OR REPLACE)
--
-- ============================================================================
