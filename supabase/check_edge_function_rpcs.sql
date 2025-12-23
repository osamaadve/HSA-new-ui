-- Quick check for store_chat_message function which ai-chat-rag edge function uses
SELECT 
    expected_function,
    CASE WHEN EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = expected_function
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
FROM (VALUES 
    ('store_chat_message'),
    ('create_chat_session'),
    ('get_chat_history'),
    ('search_knowledge_base')
) AS expected(expected_function);

-- Get definition of store_chat_message if it exists
SELECT 
    p.proname AS function_name,
    pg_get_functiondef(p.oid) AS full_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'store_chat_message';

-- Get definition of create_chat_session  
SELECT 
    p.proname AS function_name,
    pg_get_functiondef(p.oid) AS full_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname = 'create_chat_session';
