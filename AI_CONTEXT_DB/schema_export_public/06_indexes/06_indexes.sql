-- =====================================================
-- Script: 06_indexes.sql
-- Purpose: Export all indexes
-- Schema: public
-- =====================================================

SELECT 
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
