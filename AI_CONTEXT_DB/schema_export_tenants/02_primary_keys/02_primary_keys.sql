-- =====================================================
-- Script: 02_primary_keys.sql
-- Purpose: Export all primary key constraints
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    tc.table_name,
    tc.constraint_name,
    string_agg(kcu.column_name, ', ' ORDER BY kcu.ordinal_position) as key_columns
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
WHERE tc.constraint_type = 'PRIMARY KEY'
    AND tc.table_schema = 'tenant_nojomarwa'
GROUP BY tc.table_name, tc.constraint_name
ORDER BY tc.table_name;
