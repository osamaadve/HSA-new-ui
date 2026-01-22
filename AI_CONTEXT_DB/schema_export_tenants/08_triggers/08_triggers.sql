-- =====================================================
-- Script: 08_triggers.sql
-- Purpose: Export all triggers with definitions
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    tg.tgname as trigger_name,
    t.relname as table_name,
    CASE tg.tgtype & 1 WHEN 1 THEN 'ROW' ELSE 'STATEMENT' END as trigger_level,
    CASE 
        WHEN tg.tgtype & 2 = 2 THEN 'BEFORE'
        WHEN tg.tgtype & 64 = 64 THEN 'INSTEAD OF'
        ELSE 'AFTER'
    END as trigger_timing,
    ARRAY_TO_STRING(ARRAY[
        CASE WHEN tg.tgtype & 4 = 4 THEN 'INSERT' END,
        CASE WHEN tg.tgtype & 8 = 8 THEN 'DELETE' END,
        CASE WHEN tg.tgtype & 16 = 16 THEN 'UPDATE' END,
        CASE WHEN tg.tgtype & 32 = 32 THEN 'TRUNCATE' END
    ]::text[], ' OR ') as trigger_events,
    p.proname as function_name,
    tg.tgenabled as enabled_status,
    pg_get_triggerdef(tg.oid, true) as full_definition
FROM pg_trigger tg
JOIN pg_class t ON tg.tgrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
JOIN pg_proc p ON tg.tgfoid = p.oid
WHERE n.nspname = 'tenant_nojomarwa'
    AND NOT tg.tgisinternal
ORDER BY t.relname, tg.tgname;
