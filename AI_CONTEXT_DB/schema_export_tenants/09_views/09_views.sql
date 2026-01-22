-- =====================================================
-- Script: 09_views.sql
-- Purpose: Export all views with definitions
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    v.table_name as view_name,
    v.is_updatable,
    v.is_insertable_into,
    v.view_definition
FROM information_schema.views v
WHERE v.table_schema = 'tenant_nojomarwa'
ORDER BY v.table_name;
