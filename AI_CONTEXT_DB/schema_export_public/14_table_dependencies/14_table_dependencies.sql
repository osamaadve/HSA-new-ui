-- =====================================================
-- Script: 14_table_dependencies.sql
-- Purpose: Export all table dependencies (foreign key relationships)
-- Schema: public
-- =====================================================

SELECT DISTINCT
    tc.table_name as dependent_table,
    ccu.table_schema as referenced_schema,
    ccu.table_name as referenced_table,
    tc.constraint_name
FROM information_schema.table_constraints tc
JOIN information_schema.constraint_column_usage ccu 
    ON tc.constraint_name = ccu.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_schema = 'public'
ORDER BY tc.table_name, ccu.table_name;
