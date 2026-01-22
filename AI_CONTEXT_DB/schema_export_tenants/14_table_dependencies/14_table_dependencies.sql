-- =====================================================
-- Script: 14_table_dependencies.sql
-- Purpose: Export table dependency graph (FK relationships)
-- Schema: tenant_nojomarwa
-- =====================================================

WITH fk_deps AS (
    SELECT DISTINCT
        tc.table_name as source_table,
        ccu.table_schema as target_schema,
        ccu.table_name as target_table
    FROM information_schema.table_constraints tc
    JOIN information_schema.constraint_column_usage ccu 
        ON ccu.constraint_name = tc.constraint_name
    WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'tenant_nojomarwa'
)
SELECT 
    source_table,
    target_schema,
    target_table,
    source_table || ' -> ' || 
    CASE WHEN target_schema != 'tenant_nojomarwa' 
        THEN target_schema || '.' 
        ELSE '' 
    END || target_table as dependency_notation
FROM fk_deps
ORDER BY source_table, target_table;
