-- =====================================================
-- DIAGNOSTIC: Check Existing Ticket Status Structures
-- =====================================================
-- Run this before implementing ticket status redesign
-- to verify what already exists in the database
-- =====================================================

-- Set the schema to check (replace with your tenant schema)
-- Example: SET search_path TO tenant_nojomarwa;
-- Or run each query with schema prefix: tenant_nojomarwa.table_name

\echo '=================================================='
\echo 'DIAGNOSTIC REPORT: Ticket Status System'
\echo 'Generated: 2026-01-08'
\echo '=================================================='
\echo ''

-- =====================================================
-- 1. Check Current Ticket Status Constraint
-- =====================================================
\echo '1. CURRENT TICKET STATUS VALUES'
\echo '-----------------------------------'

SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE t.relname = 'tickets'
  AND c.conname LIKE '%status%check%'
  AND n.nspname LIKE 'tenant_%'
LIMIT 1;

\echo ''

-- =====================================================
-- 2. Check for Existing Status-Related Columns
-- =====================================================
\echo '2. EXISTING STATUS-RELATED COLUMNS IN TICKETS TABLE'
\echo '-----------------------------------------------------'

SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema LIKE 'tenant_%'
  AND table_name = 'tickets'
  AND (
    column_name LIKE '%status%' OR
    column_name LIKE '%solved%' OR
    column_name LIKE '%resolved%' OR
    column_name LIKE '%closed%' OR
    column_name LIKE '%evaluation%'
  )
ORDER BY ordinal_position;

\echo ''

-- =====================================================
-- 3. Check for Ticket Status History Table
-- =====================================================
\echo '3. CHECK FOR TICKET_STATUS_HISTORY TABLE'
\echo '-------------------------------------------'

SELECT 
  n.nspname as schema_name,
  c.relname as table_name,
  pg_size_pretty(pg_total_relation_size(c.oid)) as size,
  (SELECT count(*) FROM pg_attribute WHERE attrelid = c.oid AND attnum > 0 AND NOT attisdropped) as column_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relname = 'ticket_status_history'
  AND n.nspname LIKE 'tenant_%'
  AND c.relkind = 'r';

-- If table exists, show its structure
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema LIKE 'tenant_%'
  AND table_name = 'ticket_status_history'
ORDER BY ordinal_position;

\echo ''

-- =====================================================
-- 4. Check for Status Transition Functions
-- =====================================================
\echo '4. CHECK FOR STATUS TRANSITION FUNCTIONS'
\echo '------------------------------------------'

SELECT 
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_functiondef(p.oid) as function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE (
  p.proname LIKE '%transition%status%' OR
  p.proname LIKE '%change%status%' OR
  p.proname LIKE '%update%ticket%status%' OR
  p.proname LIKE '%set%ticket%status%'
)
AND n.nspname LIKE 'tenant_%';

\echo ''

-- =====================================================
-- 5. Check Existing Ticket Statuses in Use
-- =====================================================
\echo '5. CURRENT TICKET STATUS DISTRIBUTION'
\echo '---------------------------------------'

-- For tenant_nojomarwa (adjust schema name as needed)
SELECT 
  status,
  COUNT(*) as ticket_count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM tenant_nojomarwa.tickets
GROUP BY status
ORDER BY ticket_count DESC;

\echo ''

-- =====================================================
-- 6. Check for Client Evaluation Related Columns
-- =====================================================
\echo '6. CHECK FOR EVALUATION-RELATED COLUMNS'
\echo '-----------------------------------------'

SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema LIKE 'tenant_%'
  AND table_name = 'tickets'
  AND (
    column_name LIKE '%evaluat%' OR
    column_name LIKE '%client%' OR
    column_name LIKE '%customer%feedback%' OR
    column_name LIKE '%rating%' OR
    column_name LIKE '%satisfaction%'
  )
ORDER BY column_name;

\echo ''

-- =====================================================
-- 7. Check for Existing Ticket Feedback/Review Tables
-- =====================================================
\echo '7. CHECK FOR FEEDBACK/REVIEW TABLES'
\echo '-------------------------------------'

SELECT 
  n.nspname as schema_name,
  c.relname as table_name,
  pg_size_pretty(pg_total_relation_size(c.oid)) as size
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE (
  c.relname LIKE '%feedback%' OR
  c.relname LIKE '%review%' OR
  c.relname LIKE '%evaluation%' OR
  c.relname LIKE '%rating%' OR
  c.relname LIKE '%satisfaction%'
)
AND n.nspname LIKE 'tenant_%'
AND c.relkind = 'r';

\echo ''

-- =====================================================
-- 8. Check Notification Types for Status Changes
-- =====================================================
\echo '8. CHECK NOTIFICATION TYPES (STATUS-RELATED)'
\echo '----------------------------------------------'

SELECT 
  pg_get_constraintdef(c.oid) as notification_type_constraint
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE t.relname = 'notifications'
  AND c.conname LIKE '%type%check%'
  AND n.nspname LIKE 'tenant_%'
LIMIT 1;

\echo ''

-- =====================================================
-- 9. Check for "Resolved" Status Tickets
-- =====================================================
\echo '9. TICKETS WITH "RESOLVED" STATUS'
\echo '-----------------------------------'

SELECT 
  COUNT(*) as resolved_ticket_count,
  MIN(created_at) as oldest_resolved,
  MAX(created_at) as newest_resolved
FROM tenant_nojomarwa.tickets
WHERE status = 'resolved';

-- Sample of resolved tickets
SELECT 
  id,
  ticket_number,
  subject,
  status,
  resolved_at,
  closed_at,
  created_at
FROM tenant_nojomarwa.tickets
WHERE status = 'resolved'
ORDER BY created_at DESC
LIMIT 5;

\echo ''

-- =====================================================
-- 10. Check Indexes on Status Column
-- =====================================================
\echo '10. INDEXES ON TICKETS.STATUS COLUMN'
\echo '--------------------------------------'

SELECT 
  n.nspname as schema_name,
  i.relname as index_name,
  am.amname as index_type,
  ARRAY_AGG(a.attname ORDER BY a.attnum) as columns
FROM pg_index ix
JOIN pg_class t ON t.oid = ix.indrelid
JOIN pg_class i ON i.oid = ix.indexrelid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_am am ON i.relam = am.oid
LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
WHERE t.relname = 'tickets'
  AND n.nspname LIKE 'tenant_%'
  AND a.attname = 'status'
GROUP BY n.nspname, i.relname, am.amname;

\echo ''
\echo '=================================================='
\echo 'END OF DIAGNOSTIC REPORT'
\echo '=================================================='
\echo ''
\echo 'NEXT STEPS:'
\echo '1. Review the constraint definition in section 1'
\echo '2. Check if ticket_status_history table exists (section 3)'
\echo '3. Verify no existing transition functions conflict (section 4)'
\echo '4. Decide migration strategy for "resolved" tickets (section 9)'
\echo '5. Ensure notification types support new statuses (section 8)'
\echo '=================================================='
