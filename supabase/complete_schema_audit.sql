-- ============================================================
-- COMPREHENSIVE SCHEMA AUDIT FOR ESCALATION SYSTEM
-- This will check ALL tables and columns actually in the database
-- ============================================================

-- ============================================================
-- 1. TICKETS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'tickets'
ORDER BY ordinal_position;


-- ============================================================
-- 2. TEAMS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'teams'
ORDER BY ordinal_position;


-- ============================================================
-- 3. NOTIFICATIONS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'notifications'
ORDER BY ordinal_position;


-- ============================================================
-- 4. TICKET_ESCALATION_HISTORY TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'ticket_escalation_history'
ORDER BY ordinal_position;


-- ============================================================
-- 5. PENDING_ESCALATION_REQUESTS TABLE - Full Column List  
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'pending_escalation_requests'
ORDER BY ordinal_position;


-- ============================================================
-- 6. SLA_EXTENSION_REQUESTS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'sla_extension_requests'
ORDER BY ordinal_position;


-- ============================================================
-- 7. TICKET_PRIORITIES TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'ticket_priorities'
ORDER BY ordinal_position;


-- ============================================================
-- 8. GLOBAL_ESCALATION_SETTINGS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'global_escalation_settings'
ORDER BY ordinal_position;


-- ============================================================
-- 9. USERS TABLE - Full Column List
-- ============================================================
SELECT 
    column_name, 
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'users'
ORDER BY ordinal_position;


-- ============================================================
-- 10. LIST ALL FUNCTIONS IN tenant_nojomarwa schema
-- ============================================================
SELECT 
    routine_name,
    data_type as return_type,
    pg_get_function_arguments(p.oid) as arguments
FROM information_schema.routines r
JOIN pg_proc p ON r.routine_name = p.proname
WHERE routine_schema = 'tenant_nojomarwa'
  AND routine_type = 'FUNCTION'
  AND routine_name LIKE '%escalat%'
ORDER BY routine_name;
