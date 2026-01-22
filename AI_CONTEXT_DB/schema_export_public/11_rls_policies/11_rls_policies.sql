-- =====================================================
-- Script: 11_rls_policies.sql
-- Purpose: Export all Row Level Security policies
-- Schema: public
-- =====================================================

SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
