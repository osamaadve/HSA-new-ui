-- ====================================================================
-- MULTI-TENANT SCHEMA AUDIT & SYNC TOOLKIT
-- ====================================================================
-- INSTRUCTIONS:
-- 1. Press Ctrl+H (or Cmd+H) in your editor.
-- 2. Replace 'SOURCE_SCHEMA' with your base schema (e.g., 'template').
-- 3. Replace 'TARGET_SCHEMA' with your destination schema (e.g., 'tenant_new').
-- 4. Run PART 1 to see the summary. If anything says '❌ DIFFER', highlight 
--    and run the specific query in PART 2 to generate the fix!
-- ====================================================================

-- ====================================================================
-- PART 1: THE MASTER AUDIT (Run this first)
-- ====================================================================

SELECT 
    object_type as "Object Type", 
    source_count as "Source Count", 
    target_count as "Target Count", 
    CASE WHEN source_count = target_count THEN '✅ MATCH' ELSE '❌ DIFFER' END as "Status",
    COALESCE(missing_objects, 'None (Fully Synced)') as "Missing Names in Target"
FROM (
    -- 1. TABLES
    SELECT 'Tables' as object_type,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'SOURCE_SCHEMA') as source_count,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'TARGET_SCHEMA') as target_count,
        (SELECT string_agg(tablename, ', ') FROM (
            SELECT tablename FROM pg_tables WHERE schemaname = 'SOURCE_SCHEMA' 
            EXCEPT 
            SELECT tablename FROM pg_tables WHERE schemaname = 'TARGET_SCHEMA'
        ) m) as missing_objects
    UNION ALL
    -- 2. COLUMNS
    SELECT 'Columns',
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'SOURCE_SCHEMA'),
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'TARGET_SCHEMA'),
        (SELECT string_agg(table_name || '.' || column_name, ', ') FROM (
            SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'SOURCE_SCHEMA' 
            EXCEPT 
            SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'TARGET_SCHEMA'
        ) m)
    UNION ALL
    -- 3. FUNCTIONS
    SELECT 'Functions',
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA'),
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA'),
        (SELECT string_agg(func_sig, ', ') FROM (
            SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as func_sig 
            FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' 
            EXCEPT 
            SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' 
            FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA'
        ) m)
    UNION ALL
    -- 4. TRIGGERS
    SELECT 'Triggers',
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' AND NOT t.tgisinternal),
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA' AND NOT t.tgisinternal),
        (SELECT string_agg(tgname || ' ON ' || relname, ', ') FROM (
            SELECT t.tgname, c.relname FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' AND NOT t.tgisinternal 
            EXCEPT 
            SELECT t.tgname, c.relname FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA' AND NOT t.tgisinternal
        ) m)
    UNION ALL
    -- 5. RLS POLICIES
    SELECT 'RLS Policies',
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA'),
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA'),
        (SELECT string_agg(polname || ' ON ' || relname, ', ') FROM (
            SELECT p.polname, c.relname FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' 
            EXCEPT 
            SELECT p.polname, c.relname FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA'
        ) m)
    UNION ALL
    -- 6. INDEXES
    SELECT 'Indexes',
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'SOURCE_SCHEMA'),
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'TARGET_SCHEMA'),
        (SELECT string_agg(indexname, ', ') FROM (
            SELECT indexname FROM pg_indexes WHERE schemaname = 'SOURCE_SCHEMA' 
            EXCEPT 
            SELECT indexname FROM pg_indexes WHERE schemaname = 'TARGET_SCHEMA'
        ) m)
    UNION ALL
    -- 7. FOREIGN KEYS
    SELECT 'Foreign Keys',
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' AND c.contype = 'f'),
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA' AND c.contype = 'f'),
        (SELECT string_agg(conname || ' ON ' || relname, ', ') FROM (
            SELECT c.conname, cl.relname FROM pg_constraint c JOIN pg_class cl ON c.conrelid = cl.oid JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'SOURCE_SCHEMA' AND c.contype = 'f' 
            EXCEPT 
            SELECT c.conname, cl.relname FROM pg_constraint c JOIN pg_class cl ON c.conrelid = cl.oid JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'TARGET_SCHEMA' AND c.contype = 'f'
        ) m)
    UNION ALL
    -- 8. PUBLICATIONS (Supabase Realtime)
    SELECT 'Publications (Realtime)',
        (SELECT COUNT(*) FROM pg_publication_rel pr JOIN pg_class c ON pr.prrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_publication p ON p.oid = pr.prpubid WHERE p.pubname = 'supabase_realtime' AND n.nspname = 'SOURCE_SCHEMA'),
        (SELECT COUNT(*) FROM pg_publication_rel pr JOIN pg_class c ON pr.prrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_publication p ON p.oid = pr.prpubid WHERE p.pubname = 'supabase_realtime' AND n.nspname = 'TARGET_SCHEMA'),
        (SELECT string_agg(relname, ', ') FROM (
            SELECT c.relname FROM pg_publication_rel pr JOIN pg_class c ON pr.prrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_publication p ON p.oid = pr.prpubid WHERE p.pubname = 'supabase_realtime' AND n.nspname = 'SOURCE_SCHEMA'
            EXCEPT
            SELECT c.relname FROM pg_publication_rel pr JOIN pg_class c ON pr.prrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_publication p ON p.oid = pr.prpubid WHERE p.pubname = 'supabase_realtime' AND n.nspname = 'TARGET_SCHEMA'
        ) m)
) combined_summary
ORDER BY object_type;


-- ====================================================================
-- PART 2: THE FIX GENERATORS 
-- Highlight and run the specific block you need if Part 1 shows a mismatch.
-- Copy the "ddl_to_run" output and execute it to sync the schemas.
-- Note: Entirely missing tables are best synced via pg_dump or migrations.
-- ====================================================================

/*
-- A. MISSING COLUMNS DDL GENERATOR
SELECT 'ALTER TABLE TARGET_SCHEMA.' || c1.table_name || 
       ' ADD COLUMN ' || c1.column_name || ' ' || c1.data_type || 
       COALESCE(' DEFAULT ' || c1.column_default, '') || ';' AS ddl_to_run
FROM information_schema.columns c1
WHERE c1.table_schema = 'SOURCE_SCHEMA'
AND (c1.table_name, c1.column_name) NOT IN (
    SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'TARGET_SCHEMA'
);
*/

/*
-- B. MISSING FUNCTIONS DDL GENERATOR
SELECT REPLACE(pg_get_functiondef(p.oid), 'SOURCE_SCHEMA.', 'TARGET_SCHEMA.') || ';' AS ddl_to_run
FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'SOURCE_SCHEMA'
AND p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' NOT IN (
    SELECT p2.proname || '(' || pg_get_function_identity_arguments(p2.oid) || ')' 
    FROM pg_proc p2 JOIN pg_namespace n2 ON p2.pronamespace = n2.oid 
    WHERE n2.nspname = 'TARGET_SCHEMA'
);
*/

/*
-- C. MISSING TRIGGERS DDL GENERATOR
SELECT REPLACE(pg_get_triggerdef(t.oid), 'ON SOURCE_SCHEMA.', 'ON TARGET_SCHEMA.') || ';' AS ddl_to_run
FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'SOURCE_SCHEMA' AND NOT t.tgisinternal
AND t.tgname NOT IN (
    SELECT t2.tgname FROM pg_trigger t2 JOIN pg_class c2 ON t2.tgrelid = c2.oid JOIN pg_namespace n2 ON c2.relnamespace = n2.oid 
    WHERE n2.nspname = 'TARGET_SCHEMA' AND NOT t2.tgisinternal
);
*/

/*
-- D. MISSING RLS POLICIES DDL GENERATOR
SELECT 'CREATE POLICY ' || policyname || ' ON TARGET_SCHEMA.' || tablename || 
       ' FOR ' || cmd || 
       COALESCE(' TO ' || array_to_string(roles, ', '), '') || 
       COALESCE(' USING (' || qual || ')', '') || 
       COALESCE(' WITH CHECK (' || with_check || ')', '') || ';' AS ddl_to_run
FROM pg_policies WHERE schemaname = 'SOURCE_SCHEMA'
AND policyname NOT IN (SELECT policyname FROM pg_policies WHERE schemaname = 'TARGET_SCHEMA');
*/

/*
-- E. MISSING FOREIGN KEYS DDL GENERATOR
SELECT 'ALTER TABLE TARGET_SCHEMA.' || c.relname || 
       ' ADD CONSTRAINT ' || con.conname || ' ' || pg_get_constraintdef(con.oid) || ';' AS ddl_to_run
FROM pg_constraint con JOIN pg_class c ON con.conrelid = c.oid JOIN pg_namespace n ON con.connamespace = n.oid
WHERE n.nspname = 'SOURCE_SCHEMA' AND con.contype = 'f'
AND con.conname NOT IN (
    SELECT con2.conname FROM pg_constraint con2 JOIN pg_namespace n2 ON con2.connamespace = n2.oid 
    WHERE n2.nspname = 'TARGET_SCHEMA' AND con2.contype = 'f'
);
*/

/*
-- F. MISSING INDEXES DDL GENERATOR
SELECT REPLACE(indexdef, 'SOURCE_SCHEMA.', 'TARGET_SCHEMA.') || ';' AS ddl_to_run
FROM pg_indexes WHERE schemaname = 'SOURCE_SCHEMA'
AND indexname NOT IN (SELECT indexname FROM pg_indexes WHERE schemaname = 'TARGET_SCHEMA');
*/

/*
-- G. MISSING PUBLICATIONS (SUPABASE REALTIME) DDL GENERATOR
SELECT 'ALTER PUBLICATION supabase_realtime ADD TABLE TARGET_SCHEMA.' || c.relname || ';' AS ddl_to_run
FROM pg_publication_rel pr JOIN pg_class c ON pr.prrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid JOIN pg_publication p ON p.oid = pr.prpubid 
WHERE p.pubname = 'supabase_realtime' AND n.nspname = 'SOURCE_SCHEMA'
AND c.relname NOT IN (
    SELECT c2.relname FROM pg_publication_rel pr2 JOIN pg_class c2 ON pr2.prrelid = c2.oid JOIN pg_namespace n2 ON c2.relnamespace = n2.oid JOIN pg_publication p2 ON p2.oid = pr2.prpubid 
    WHERE p2.pubname = 'supabase_realtime' AND n2.nspname = 'TARGET_SCHEMA'
);
*/