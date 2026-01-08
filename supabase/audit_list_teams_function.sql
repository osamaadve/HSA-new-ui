-- ============================================================
-- AUDIT: Check actual list_teams function definition
-- ============================================================

-- 1. Does list_teams exist in the schema?
SELECT 
    routine_name, 
    routine_schema,
    routine_type
FROM information_schema.routines 
WHERE routine_name = 'list_teams'
ORDER BY routine_schema;

-- 2. What does the list_teams function return?
SELECT pg_get_functiondef(
    (SELECT oid FROM pg_proc WHERE proname = 'list_teams' AND pronamespace = 'tenant_nojomarwa'::regnamespace LIMIT 1)
);

-- 3. Test call it and see the output structure
SELECT * FROM tenant_nojomarwa.list_teams(
    '7c3ac40c-fef5-4c38-be8e-ac0e61a898cb',  -- Replace with actual tenant_id if needed
    '{"search": null, "is_active": null, "sortBy": "name", "sortOrder": "asc"}'::jsonb,
    '{"page": 1, "limit": 5}'::jsonb
) LIMIT 1;

-- 4. Check teams table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' AND table_name = 'teams'
ORDER BY ordinal_position;

-- 5. Check if there's a members subquery in any function
SELECT prosrc 
FROM pg_proc 
WHERE proname = 'list_teams' 
  AND pronamespace = 'tenant_nojomarwa'::regnamespace;
