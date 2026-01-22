-- =====================================================
-- Script: 11_rls_policies.sql
-- Purpose: Export all Row Level Security policies
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    tablename,
    policyname,
    permissive,
    roles::text as roles,
    cmd as command,
    qual as using_expression,
    with_check as with_check_expression
FROM pg_policies
WHERE schemaname = 'tenant_nojomarwa'
ORDER BY tablename, policyname;
