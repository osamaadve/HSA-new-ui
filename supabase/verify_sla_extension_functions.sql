-- =====================================================
-- SLA EXTENSION FUNCTIONS VERIFICATION QUERIES
-- Run each query individually in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- 1. CHECK RPC FUNCTIONS EXIST
-- =====================================================

-- Check agent_request_sla_extension
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'agent_request_sla_extension';

-- Check manager_approve_extension
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'manager_approve_extension';

-- Check manager_reject_extension
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'manager_reject_extension';

-- Check agent_cancel_extension
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'agent_cancel_extension';

-- Check get_extension_requests
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'get_extension_requests';

-- Check get_pending_extension_count
SELECT 
    p.proname AS function_name,
    CASE WHEN p.proname IS NOT NULL THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM pg_proc p 
JOIN pg_namespace n ON p.pronamespace = n.oid 
WHERE n.nspname = 'public' AND p.proname = 'get_pending_extension_count';


-- =====================================================
-- 2. LIST ALL EXTENSION-RELATED FUNCTIONS
-- =====================================================

SELECT 
    n.nspname AS schema,
    p.proname AS function_name,
    pg_get_function_arguments(p.oid) AS arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname LIKE '%extension%'
ORDER BY p.proname;


-- =====================================================
-- 3. CHECK sla_extension_requests TABLE EXISTS
-- =====================================================

-- Check in template_schema
SELECT 
    table_schema,
    table_name,
    '✅ EXISTS' AS status
FROM information_schema.tables 
WHERE table_schema = 'template_schema' 
AND table_name = 'sla_extension_requests';

-- Check in tenant_nojomarwa (adjust schema name as needed)
SELECT 
    table_schema,
    table_name,
    '✅ EXISTS' AS status
FROM information_schema.tables 
WHERE table_schema = 'tenant_nojomarwa' 
AND table_name = 'sla_extension_requests';

-- List ALL schemas with sla_extension_requests table
SELECT 
    table_schema,
    table_name
FROM information_schema.tables
WHERE table_name = 'sla_extension_requests'
ORDER BY table_schema;


-- =====================================================
-- 4. CHECK TABLE COLUMNS
-- =====================================================

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
AND table_name = 'sla_extension_requests'
ORDER BY ordinal_position;


-- =====================================================
-- 5. CHECK INDEXES
-- =====================================================

SELECT 
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'tenant_nojomarwa' 
AND tablename = 'sla_extension_requests';


-- =====================================================
-- 6. CHECK TRIGGERS
-- =====================================================

SELECT 
    trigger_name,
    event_manipulation,
    action_timing
FROM information_schema.triggers 
WHERE event_object_schema = 'tenant_nojomarwa' 
AND event_object_table = 'sla_extension_requests';


-- =====================================================
-- 7. CHECK EXTENSION REQUEST DATA (Sample)
-- =====================================================

SELECT 
    status,
    COUNT(*) AS count
FROM tenant_nojomarwa.sla_extension_requests
GROUP BY status;


-- =====================================================
-- 8. CHECK TABLE CONSTRAINTS
-- =====================================================

SELECT 
    constraint_name,
    constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'tenant_nojomarwa'
AND table_name = 'sla_extension_requests';
