-- =====================================================
-- Script: 09_views.sql
-- Purpose: Export all views with definitions
-- Schema: public
-- =====================================================

SELECT 
    viewname,
    viewowner,
    definition
FROM pg_views
WHERE schemaname = 'public'
ORDER BY viewname;
