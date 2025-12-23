-- Quick check for chat_messages table structure
SELECT 
    table_schema,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'chat_messages'
  AND table_schema = 'tenant_nojomarwa'
ORDER BY ordinal_position;

-- Check chat_sessions table structure
SELECT 
    table_schema,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'chat_sessions'
  AND table_schema = 'tenant_nojomarwa'
ORDER BY ordinal_position;
