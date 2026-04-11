-- =====================================================
-- VERIFY TENANT REALTIME CONFIGURATION
-- =====================================================
-- This script compares a NEW tenant schema against tenant_taiz (reference)
-- to ensure realtime is properly configured.
--
-- Usage: Replace 'NEW_TENANT_SCHEMA' with your new tenant schema name
-- Example: tenant_demo, tenant_aden, etc.
-- =====================================================

WITH config AS (
    -- ================================================
    -- SET THE SCHEMAS TO COMPARE HERE:
    -- ================================================
    SELECT 
        'tenant_taiz'::text AS ref_schema, 
        'NEW_TENANT_SCHEMA'::text AS new_schema  -- <-- CHANGE THIS
    -- ================================================
),
metrics AS (
    SELECT
        -- Publication counts
        (SELECT count(*) FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = config.ref_schema) as ref_pub_count,
        (SELECT count(*) FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = config.new_schema) as new_pub_count,
        
        -- Replica identity counts
        (
            SELECT count(*) FROM pg_class c 
            JOIN pg_namespace n ON n.oid = c.relnamespace 
            WHERE n.nspname = config.ref_schema AND c.relkind = 'r' AND c.relreplident = 'f' 
              AND c.relname IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
        ) as ref_replica_count,
        (
            SELECT count(*) FROM pg_class c 
            JOIN pg_namespace n ON n.oid = c.relnamespace 
            WHERE n.nspname = config.new_schema AND c.relkind = 'r' AND c.relreplident = 'f' 
              AND c.relname IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
        ) as new_replica_count,
        
        -- Primary key counts
        (
            SELECT count(*) FROM information_schema.table_constraints tc 
            WHERE tc.table_schema = config.ref_schema AND tc.constraint_type = 'PRIMARY KEY' 
              AND tc.table_name IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
        ) as ref_pk_count,
        (
            SELECT count(*) FROM information_schema.table_constraints tc 
            WHERE tc.table_schema = config.new_schema AND tc.constraint_type = 'PRIMARY KEY' 
              AND tc.table_name IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
        ) as new_pk_count
    FROM config
)
SELECT 
    '1. Publication Membership' AS check_name,
    ref_pub_count::text AS reference_schema_count,
    new_pub_count::text AS new_schema_count,
    CASE WHEN ref_pub_count = new_pub_count THEN '✓ MATCH' ELSE '✗ MISMATCH' END AS status
FROM metrics
UNION ALL
SELECT 
    '2. Replica Identity (FULL)' AS check_name,
    ref_replica_count::text AS reference_schema_count,
    new_replica_count::text AS new_schema_count,
    CASE WHEN ref_replica_count = new_replica_count THEN '✓ MATCH' ELSE '✗ MISMATCH' END AS status
FROM metrics
UNION ALL
SELECT 
    '3. Primary Key Constraints' AS check_name,
    ref_pk_count::text AS reference_schema_count,
    new_pk_count::text AS new_schema_count,
    CASE WHEN ref_pk_count = new_pk_count THEN '✓ MATCH' ELSE '✗ MISMATCH' END AS status
FROM metrics
UNION ALL
SELECT 
    '===========================' AS check_name,
    '=======================' AS reference_schema_count,
    '====================' AS new_schema_count,
    '==========' AS status
UNION ALL
SELECT 
    'OVERALL RESULT (Is Realtime Configured?)' AS check_name,
    '' AS reference_schema_count,
    '' AS new_schema_count,
    CASE 
        WHEN ref_pub_count = new_pub_count 
         AND ref_replica_count = new_replica_count 
         AND ref_pk_count = new_pk_count 
        THEN '✓ ALL CHECKS PASSED' 
        ELSE '✗ ISSUES FOUND' 
    END AS status
FROM metrics;

-- =====================================================
-- DETAILED COMPARISON QUERIES (run separately if needed)
-- =====================================================

-- Uncomment and modify schema names to run detailed queries:

/*
-- Tables in publication for each schema:
SELECT schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime' 
  AND schemaname IN ('tenant_taiz', 'NEW_TENANT_SCHEMA')
ORDER BY schemaname, tablename;

-- Replica identity comparison:
SELECT 
    n.nspname as schema,
    c.relname as table_name,
    CASE c.relreplident
        WHEN 'd' THEN 'DEFAULT'
        WHEN 'n' THEN 'NOTHING'
        WHEN 'f' THEN 'FULL'
        WHEN 'i' THEN 'INDEX'
    END as replica_identity
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('tenant_taiz', 'NEW_TENANT_SCHEMA')
  AND c.relkind = 'r'
  AND c.relname IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
ORDER BY n.nspname, c.relname;

-- Primary keys comparison:
SELECT 
    tc.table_schema,
    tc.table_name,
    kcu.column_name as pk_column
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema IN ('tenant_taiz', 'NEW_TENANT_SCHEMA')
  AND tc.constraint_type = 'PRIMARY KEY'
  AND tc.table_name IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
ORDER BY tc.table_schema, tc.table_name;
*/
