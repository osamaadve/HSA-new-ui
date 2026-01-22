-- =====================================================
-- Script: 13_table_permissions.sql
-- Purpose: Export all table grants/permissions
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    table_name,
    grantee,
    privilege_type,
    is_grantable
FROM information_schema.table_privileges
WHERE table_schema = 'tenant_nojomarwa'
ORDER BY table_name, grantee, privilege_type;
