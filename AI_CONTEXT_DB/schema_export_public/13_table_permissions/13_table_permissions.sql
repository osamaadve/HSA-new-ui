-- =====================================================
-- Script: 13_table_permissions.sql
-- Purpose: Export all table-level permissions (grants)
-- Schema: public
-- =====================================================

SELECT 
    grantee,
    table_name,
    privilege_type,
    is_grantable
FROM information_schema.table_privileges
WHERE table_schema = 'public'
ORDER BY table_name, grantee, privilege_type;
