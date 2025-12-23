-- =====================================================
-- Check RAG/Chat RPC Functions Existence and Structure
-- Run this in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- 1. List ALL functions in the public schema related to RAG/Chat
-- =====================================================
SELECT 
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS arguments,
    pg_get_function_result(p.oid) AS return_type,
    CASE p.prosecdef WHEN true THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END as security,
    l.lanname AS language,
    p.provolatile AS volatility
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
JOIN pg_language l ON p.prolang = l.oid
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
-- 2. Check for specific expected functions
-- =====================================================
SELECT 
    expected_function,
    CASE WHEN EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = expected_function
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM (VALUES 
    ('get_suggested_questions'),
    ('create_knowledge_article'),
    ('update_knowledge_article'),
    ('delete_knowledge_article'),
    ('search_knowledge_base'),
    ('create_chat_session'),
    ('add_chat_message'),
    ('get_chat_history'),
    ('end_chat_session'),
    ('get_session_messages')
) AS expected(expected_function);

-- =====================================================
-- 3. Get full function definition for a specific function
-- (Change the function name as needed)
-- =====================================================
SELECT 
    p.proname AS function_name,
    pg_get_functiondef(p.oid) AS full_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'get_suggested_questions';

-- =====================================================
-- 4. Check suggested_questions table structure
-- =====================================================
SELECT 
    t.schemaname,
    t.tablename,
    c.column_name,
    c.data_type,
    c.is_nullable,
    c.column_default
FROM pg_tables t
JOIN information_schema.columns c 
    ON c.table_schema = t.schemaname 
    AND c.table_name = t.tablename
WHERE t.tablename = 'suggested_questions'
ORDER BY t.schemaname, c.ordinal_position;

-- =====================================================
-- 5. Check all RAG-related tables
-- =====================================================
SELECT 
    table_schema,
    table_name
FROM information_schema.tables
WHERE table_name IN (
    'knowledge_articles',
    'knowledge_embeddings', 
    'chat_sessions',
    'chat_messages',
    'suggested_questions'
)
ORDER BY table_schema, table_name;

-- =====================================================
-- 6. Check if suggested_questions has data
-- =====================================================
DO $$
DECLARE
    r RECORD;
    cnt INTEGER;
BEGIN
    FOR r IN 
        SELECT table_schema 
        FROM information_schema.tables 
        WHERE table_name = 'suggested_questions'
    LOOP
        EXECUTE format('SELECT COUNT(*) FROM %I.suggested_questions', r.table_schema) INTO cnt;
        RAISE NOTICE 'Schema %: % suggested questions', r.table_schema, cnt;
    END LOOP;
END $$;
