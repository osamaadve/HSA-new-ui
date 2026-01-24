-- =====================================================
-- SCHEMA COMPARISON: tenant_nojomarwa vs tenant_taiz
-- Generated: 2026-01-24
-- =====================================================
-- Run each query individually to see comparison results
-- =====================================================

-- =====================================================
-- 1. TABLE COUNT COMPARISON
-- =====================================================
SELECT 
    'TABLES' as object_type,
    (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_taiz')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 2. MISSING TABLES (in nojomarwa but not in taiz)
-- =====================================================
SELECT 'MISSING TABLE' as issue_type, tablename as object_name
FROM pg_tables 
WHERE schemaname = 'tenant_nojomarwa'
EXCEPT
SELECT 'MISSING TABLE', tablename 
FROM pg_tables 
WHERE schemaname = 'tenant_taiz'
ORDER BY 2;

-- =====================================================
-- 3. EXTRA TABLES (in taiz but not in nojomarwa)
-- =====================================================
SELECT 'EXTRA TABLE' as issue_type, tablename as object_name
FROM pg_tables 
WHERE schemaname = 'tenant_taiz'
EXCEPT
SELECT 'EXTRA TABLE', tablename 
FROM pg_tables 
WHERE schemaname = 'tenant_nojomarwa'
ORDER BY 2;

-- =====================================================
-- 4. FUNCTION COUNT COMPARISON
-- =====================================================
SELECT 
    'FUNCTIONS' as object_type,
    (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_taiz')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 5. MISSING FUNCTIONS
-- =====================================================
SELECT 'MISSING FUNCTION' as issue_type, p.proname as object_name
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
EXCEPT
SELECT 'MISSING FUNCTION', p.proname
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_taiz'
ORDER BY 2;

-- =====================================================
-- 6. TRIGGER COUNT COMPARISON
-- =====================================================
SELECT 
    'TRIGGERS' as object_type,
    (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND NOT t.tgisinternal) as source_count,
    (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal) as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND NOT t.tgisinternal) = 
             (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal)
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 7. MISSING TRIGGERS
-- =====================================================
SELECT 'MISSING TRIGGER' as issue_type, t.tgname || ' on ' || c.relname as object_name
FROM pg_trigger t
JOIN pg_class c ON t.tgrelid = c.oid
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa' AND NOT t.tgisinternal
EXCEPT
SELECT 'MISSING TRIGGER', t.tgname || ' on ' || c.relname
FROM pg_trigger t
JOIN pg_class c ON t.tgrelid = c.oid
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal
ORDER BY 2;

-- =====================================================
-- 8. RLS POLICY COUNT COMPARISON
-- =====================================================
SELECT 
    'RLS POLICIES' as object_type,
    (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 9. MISSING POLICIES
-- =====================================================
SELECT 'MISSING POLICY' as issue_type, p.polname || ' on ' || c.relname as object_name
FROM pg_policy p
JOIN pg_class c ON p.polrelid = c.oid
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
EXCEPT
SELECT 'MISSING POLICY', p.polname || ' on ' || c.relname
FROM pg_policy p
JOIN pg_class c ON p.polrelid = c.oid
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'tenant_taiz'
ORDER BY 2;

-- =====================================================
-- 10. INDEX COUNT COMPARISON
-- =====================================================
SELECT 
    'INDEXES' as object_type,
    (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_taiz')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 11. MISSING INDEXES
-- =====================================================
SELECT 'MISSING INDEX' as issue_type, indexname as object_name
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'
EXCEPT
SELECT 'MISSING INDEX', indexname
FROM pg_indexes
WHERE schemaname = 'tenant_taiz'
ORDER BY 2;

-- =====================================================
-- 12. FOREIGN KEY COUNT COMPARISON
-- =====================================================
SELECT 
    'FOREIGN KEYS' as object_type,
    (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND c.contype = 'f') as source_count,
    (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND c.contype = 'f') = 
             (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 13. COLUMN COUNT COMPARISON
-- =====================================================
SELECT 
    'COLUMNS' as object_type,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_taiz')
        THEN '✅ MATCH'
        ELSE '❌ DIFFER'
    END as status;

-- =====================================================
-- 14. FULL SUMMARY
-- =====================================================
SELECT 
    object_type,
    source_count,
    target_count,
    CASE WHEN source_count = target_count THEN '✅' ELSE '❌' END as status
FROM (
    SELECT 'Tables' as object_type,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_nojomarwa') as source_count,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_taiz') as target_count
    UNION ALL
    SELECT 'Columns',
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_taiz')
    UNION ALL
    SELECT 'Functions',
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_taiz')
    UNION ALL
    SELECT 'Triggers',
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND NOT t.tgisinternal),
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal)
    UNION ALL
    SELECT 'RLS Policies',
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz')
    UNION ALL
    SELECT 'Indexes',
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_taiz')
    UNION ALL
    SELECT 'Foreign Keys',
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND c.contype = 'f'),
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f')
) summary
ORDER BY object_type;
