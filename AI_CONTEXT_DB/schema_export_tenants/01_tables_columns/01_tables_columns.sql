-- =====================================================
-- Script: 01_tables_columns.sql
-- Purpose: Export all tables and columns for tenant schema
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    t.table_name,
    c.column_name,
    c.data_type,
    c.character_maximum_length,
    c.numeric_precision,
    c.numeric_scale,
    c.is_nullable,
    c.column_default,
    col_description(
        (quote_ident(t.table_schema) || '.' || quote_ident(t.table_name))::regclass::oid, 
        c.ordinal_position
    ) as column_comment
FROM information_schema.tables t
JOIN information_schema.columns c 
    ON t.table_schema = c.table_schema 
    AND t.table_name = c.table_name
WHERE t.table_schema = 'tenant_nojomarwa'
    AND t.table_type = 'BASE TABLE'
ORDER BY t.table_name, c.ordinal_position;
