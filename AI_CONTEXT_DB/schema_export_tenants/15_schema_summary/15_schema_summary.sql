-- =====================================================
-- Script: 15_schema_summary.sql
-- Purpose: Export schema summary statistics
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 'Tables' as object_type, COUNT(*) as count
FROM information_schema.tables
WHERE table_schema = 'tenant_nojomarwa' AND table_type = 'BASE TABLE'

UNION ALL

SELECT 'Views', COUNT(*)
FROM information_schema.views
WHERE table_schema = 'tenant_nojomarwa'

UNION ALL

SELECT 'Functions', COUNT(*)
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'

UNION ALL

SELECT 'Triggers', COUNT(*)
FROM pg_trigger tg
JOIN pg_class t ON tg.tgrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa' AND NOT tg.tgisinternal

UNION ALL

SELECT 'Indexes', COUNT(*)
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'

UNION ALL

SELECT 'RLS Policies', COUNT(*)
FROM pg_policies
WHERE schemaname = 'tenant_nojomarwa'

UNION ALL

SELECT 'Sequences', COUNT(*)
FROM information_schema.sequences
WHERE sequence_schema = 'tenant_nojomarwa'

UNION ALL

SELECT 'Enum Types', COUNT(DISTINCT t.typname)
FROM pg_type t
JOIN pg_namespace n ON t.typnamespace = n.oid
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE n.nspname = 'tenant_nojomarwa'

UNION ALL

SELECT 'Foreign Keys', COUNT(*)
FROM information_schema.table_constraints
WHERE table_schema = 'tenant_nojomarwa' AND constraint_type = 'FOREIGN KEY'

UNION ALL

SELECT 'Unique Constraints', COUNT(*)
FROM information_schema.table_constraints
WHERE table_schema = 'tenant_nojomarwa' AND constraint_type = 'UNIQUE'

ORDER BY object_type;
