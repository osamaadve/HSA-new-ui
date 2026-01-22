-- =====================================================
-- Script: 12_enum_types.sql
-- Purpose: Export all custom enum types
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    t.typname as enum_name,
    string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) as enum_values,
    COUNT(e.enumlabel) as value_count
FROM pg_type t
JOIN pg_namespace n ON t.typnamespace = n.oid
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE n.nspname = 'tenant_nojomarwa'
GROUP BY t.typname
ORDER BY t.typname;
