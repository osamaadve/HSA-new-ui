-- =====================================================
-- VERIFY TENANT SCHEMA INTEGRITY
-- =====================================================
-- Checks if a tenant's schema is properly set up
-- and matches the template structure
-- =====================================================

\set tenant_subdomain 'examplecorp'

-- =====================================================
-- STEP 1: BASIC VERIFICATION
-- =====================================================

\echo '=== TENANT BASIC INFO ==='
SELECT 
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    provisioning_status,
    created_at
FROM public.tenants 
WHERE subdomain = :'tenant_subdomain';

-- =====================================================
-- STEP 2: SCHEMA EXISTENCE CHECK
-- =====================================================

\echo ''
\echo '=== SCHEMA EXISTENCE ==='
SELECT 
    schema_name,
    schema_owner,
    CASE 
        WHEN schema_name IS NOT NULL THEN '✓ EXISTS'
        ELSE '✗ MISSING'
    END as status
FROM information_schema.schemata 
WHERE schema_name = 'tenant_' || :'tenant_subdomain'
UNION ALL
SELECT 
    'tenant_' || :'tenant_subdomain',
    NULL,
    '✗ MISSING'
WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.schemata 
    WHERE schema_name = 'tenant_' || :'tenant_subdomain'
);

-- =====================================================
-- STEP 3: TABLE STRUCTURE COMPARISON
-- =====================================================

\echo ''
\echo '=== TABLE STRUCTURE COMPARISON ==='
\echo 'Comparing tenant schema with template schema...'

WITH template_tables AS (
    SELECT table_name, COUNT(*) as column_count
    FROM information_schema.columns
    WHERE table_schema = 'template'
    GROUP BY table_name
),
tenant_tables AS (
    SELECT table_name, COUNT(*) as column_count
    FROM information_schema.columns
    WHERE table_schema = 'tenant_' || :'tenant_subdomain'
    GROUP BY table_name
)
SELECT 
    COALESCE(tt.table_name, tnt.table_name) as table_name,
    tt.column_count as template_columns,
    tnt.column_count as tenant_columns,
    CASE 
        WHEN tt.table_name IS NULL THEN '✗ EXTRA TABLE'
        WHEN tnt.table_name IS NULL THEN '✗ MISSING TABLE'
        WHEN tt.column_count = tnt.column_count THEN '✓ MATCH'
        ELSE '⚠ COLUMN MISMATCH'
    END as status
FROM template_tables tt
FULL OUTER JOIN tenant_tables tnt ON tt.table_name = tnt.table_name
ORDER BY table_name;

-- =====================================================
-- STEP 4: INDEX VERIFICATION
-- =====================================================

\echo ''
\echo '=== INDEX COUNT COMPARISON ==='

WITH template_indexes AS (
    SELECT schemaname, tablename, COUNT(*) as index_count
    FROM pg_indexes
    WHERE schemaname = 'template'
    GROUP BY schemaname, tablename
),
tenant_indexes AS (
    SELECT schemaname, tablename, COUNT(*) as index_count
    FROM pg_indexes
    WHERE schemaname = 'tenant_' || :'tenant_subdomain'
    GROUP BY schemaname, tablename
)
SELECT 
    COALESCE(ti.tablename, tni.tablename) as table_name,
    ti.index_count as template_indexes,
    tni.index_count as tenant_indexes,
    CASE 
        WHEN ti.index_count = tni.index_count THEN '✓ MATCH'
        WHEN ti.index_count IS NULL THEN '✗ EXTRA TABLE'
        WHEN tni.index_count IS NULL THEN '✗ MISSING TABLE'
        ELSE '⚠ INDEX MISMATCH'
    END as status
FROM template_indexes ti
FULL OUTER JOIN tenant_indexes tni ON ti.tablename = tni.tablename
ORDER BY table_name;

-- =====================================================
-- STEP 5: SEED DATA VERIFICATION
-- =====================================================

\echo ''
\echo '=== SEED DATA VERIFICATION ==='

DO $$
DECLARE
    v_schema TEXT := 'tenant_' || :'tenant_subdomain';
    v_priorities_count INT;
    v_categories_count INT;
BEGIN
    -- Check ticket_priorities
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema) INTO v_priorities_count;
    RAISE NOTICE 'Ticket Priorities: % (expected 4)', v_priorities_count;
    
    IF v_priorities_count = 4 THEN
        RAISE NOTICE '✓ Correct number of priorities';
    ELSE
        RAISE NOTICE '⚠ Expected 4 priorities, found %', v_priorities_count;
    END IF;
    
    -- Check ticket_categories
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema) INTO v_categories_count;
    RAISE NOTICE 'Ticket Categories: % (expected 3)', v_categories_count;
    
    IF v_categories_count = 3 THEN
        RAISE NOTICE '✓ Correct number of categories';
    ELSE
        RAISE NOTICE '⚠ Expected 3 categories, found %', v_categories_count;
    END IF;
END $$;

-- =====================================================
-- STEP 6: FOREIGN KEY VERIFICATION
-- =====================================================

\echo ''
\echo '=== FOREIGN KEY CONSTRAINTS ==='

SELECT 
    tc.table_name,
    tc.constraint_name,
    tc.constraint_type,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
LEFT JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY' 
    AND tc.table_schema = 'tenant_' || :'tenant_subdomain'
ORDER BY tc.table_name, tc.constraint_name;

-- =====================================================
-- STEP 7: PERMISSIONS VERIFICATION
-- =====================================================

\echo ''
\echo '=== SCHEMA PERMISSIONS ==='

SELECT 
    nspname as schema_name,
    nspowner::regrole as owner,
    array_agg(DISTINCT privilege_type) as privileges
FROM information_schema.schemata s
JOIN pg_namespace n ON s.schema_name = n.nspname
LEFT JOIN information_schema.schema_privileges sp ON s.schema_name = sp.schema_name
WHERE s.schema_name = 'tenant_' || :'tenant_subdomain'
GROUP BY nspname, nspowner;

-- =====================================================
-- STEP 8: SUMMARY
-- =====================================================

\echo ''
\echo '=== VERIFICATION SUMMARY ==='

DO $$
DECLARE
    v_schema TEXT := 'tenant_' || :'tenant_subdomain';
    v_table_count INT;
    v_expected_tables INT := 7;
    v_schema_exists BOOLEAN;
BEGIN
    -- Check if schema exists
    SELECT EXISTS (
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = v_schema
    ) INTO v_schema_exists;
    
    IF NOT v_schema_exists THEN
        RAISE NOTICE '✗ Schema does not exist: %', v_schema;
        RETURN;
    END IF;
    
    -- Count tables
    SELECT COUNT(*) INTO v_table_count
    FROM information_schema.tables
    WHERE table_schema = v_schema;
    
    RAISE NOTICE '=== VERIFICATION RESULTS ===';
    RAISE NOTICE 'Schema: %', v_schema;
    RAISE NOTICE 'Tables: % (expected %)', v_table_count, v_expected_tables;
    
    IF v_table_count = v_expected_tables THEN
        RAISE NOTICE '✓ Schema structure appears correct';
    ELSE
        RAISE NOTICE '⚠ Schema may have structural issues';
    END IF;
END $$;
