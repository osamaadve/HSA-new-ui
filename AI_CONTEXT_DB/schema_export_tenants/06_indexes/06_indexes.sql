-- =====================================================
-- Script: 06_indexes.sql
-- Purpose: Export all indexes
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'
ORDER BY tablename, indexname;
