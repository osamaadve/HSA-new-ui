-- =====================================================
-- Script: 15_schema_summary.sql
-- Purpose: Export schema summary statistics
-- Schema: public
-- =====================================================

SELECT 
    'tables' as object_type,
    COUNT(*) as count
FROM information_schema.tables 
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'

UNION ALL

SELECT 
    'views' as object_type,
    COUNT(*) as count
FROM pg_views 
WHERE schemaname = 'public'

UNION ALL

SELECT 
    'functions' as object_type,
    COUNT(*) as count
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'

UNION ALL

SELECT 
    'triggers' as object_type,
    COUNT(*) as count
FROM pg_trigger tg
JOIN pg_class t ON tg.tgrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public' AND NOT tg.tgisinternal

UNION ALL

SELECT 
    'indexes' as object_type,
    COUNT(*) as count
FROM pg_indexes
WHERE schemaname = 'public'

UNION ALL

SELECT 
    'sequences' as object_type,
    COUNT(*) as count
FROM pg_sequences
WHERE schemaname = 'public'

UNION ALL

SELECT 
    'rls_policies' as object_type,
    COUNT(*) as count
FROM pg_policies
WHERE schemaname = 'public'

UNION ALL

SELECT 
    'enum_types' as object_type,
    COUNT(DISTINCT t.typname) as count
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON t.typnamespace = n.oid
WHERE n.nspname = 'public'

ORDER BY object_type;
