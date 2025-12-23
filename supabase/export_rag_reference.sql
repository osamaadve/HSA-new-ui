-- =====================================================
-- RAG SYSTEM DATABASE REFERENCE EXPORT SCRIPT
-- Run this in Supabase SQL Editor to generate a complete
-- reference document for AI assistants
-- =====================================================

-- =====================================================
-- SECTION 1: ALL RAG/CHAT RPC FUNCTIONS
-- =====================================================

SELECT 
    '## ' || p.proname AS header,
    '```sql' || chr(10) || pg_get_functiondef(p.oid) || chr(10) || '```' AS definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND (
    p.proname LIKE '%knowledge%' 
    OR p.proname LIKE '%chat%'
    OR p.proname LIKE '%embedding%'
    OR p.proname LIKE '%search%'
    OR p.proname LIKE '%suggest%'
    OR p.proname LIKE '%session%'
    OR p.proname LIKE '%message%'
    OR p.proname LIKE '%rag%'
  )
ORDER BY p.proname;

-- =====================================================
-- SECTION 2: RAG TABLE STRUCTURES (from production tenant)
-- =====================================================

-- Knowledge Articles Table
SELECT 
    'knowledge_articles' AS table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'knowledge_articles'
ORDER BY ordinal_position;

-- Knowledge Embeddings Table
SELECT 
    'knowledge_embeddings' AS table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'knowledge_embeddings'
ORDER BY ordinal_position;

-- Chat Sessions Table
SELECT 
    'chat_sessions' AS table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'chat_sessions'
ORDER BY ordinal_position;

-- Chat Messages Table
SELECT 
    'chat_messages' AS table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'chat_messages'
ORDER BY ordinal_position;

-- Suggested Questions Table
SELECT 
    'suggested_questions' AS table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'suggested_questions'
ORDER BY ordinal_position;

-- =====================================================
-- SECTION 3: RAG-RELATED INDEXES
-- =====================================================

SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'
  AND (
    tablename LIKE '%knowledge%'
    OR tablename LIKE '%chat%'
    OR tablename LIKE '%suggest%'
  )
ORDER BY tablename, indexname;

-- =====================================================
-- SECTION 4: FOREIGN KEY CONSTRAINTS
-- =====================================================

SELECT
    tc.table_schema,
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'tenant_nojomarwa'
  AND (
    tc.table_name LIKE '%knowledge%'
    OR tc.table_name LIKE '%chat%'
    OR tc.table_name LIKE '%suggest%'
  );

-- =====================================================
-- SECTION 5: FUNCTION SIGNATURES SUMMARY
-- =====================================================

SELECT 
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS parameters,
    pg_get_function_result(p.oid) AS returns,
    CASE p.prosecdef WHEN true THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END as security
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND (
    p.proname LIKE '%knowledge%' 
    OR p.proname LIKE '%chat%'
    OR p.proname LIKE '%embedding%'
    OR p.proname LIKE '%search%'
    OR p.proname LIKE '%suggest%'
    OR p.proname LIKE '%session%'
    OR p.proname LIKE '%message%'
    OR p.proname LIKE '%rag%'
  )
ORDER BY p.proname;
