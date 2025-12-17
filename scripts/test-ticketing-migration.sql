-- ============================================================================
-- Enterprise Ticketing System - Migration Validation Script
-- Task 7.1: Verify all Phase 1 schema changes are correctly applied
-- ============================================================================
-- Usage: Run in Supabase SQL Editor
-- Change the schema name in the CTE below to test different tenants
-- ============================================================================

-- ============================================================================
-- MAIN VALIDATION QUERY - Returns results as a table (works in Supabase SQL Editor)
-- ============================================================================
WITH config AS (
    -- ⚠️ CHANGE THIS to your tenant schema name (e.g., 'tenant_demo', 'tenant_nojomarwa')
    SELECT 'tenant_nojomarwa'::TEXT AS tenant_schema
),
tests AS (
    -- TEST 1: ticket_categories.default_priority_id
    SELECT 
        1 AS test_num,
        'ticket_categories.default_priority_id' AS test_name,
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_categories' 
            AND column_name = 'default_priority_id'
        ) AS passed
    
    UNION ALL
    
    -- TEST 2: ticket_categories.default_team_id
    SELECT 
        2,
        'ticket_categories.default_team_id',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_categories' 
            AND column_name = 'default_team_id'
        )
    
    UNION ALL
    
    -- TEST 3: ticket_priorities.resolution_time_hours
    SELECT 
        3,
        'ticket_priorities.resolution_time_hours',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_priorities' 
            AND column_name = 'resolution_time_hours'
        )
    
    UNION ALL
    
    -- TEST 4: business_settings table
    SELECT 
        4,
        'business_settings table exists',
        EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'business_settings'
        )
    
    UNION ALL
    
    -- TEST 5: ticket_settings table
    SELECT 
        5,
        'ticket_settings table exists',
        EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_settings'
        )
    
    UNION ALL
    
    -- TEST 6: business_settings.working_days column
    SELECT 
        6,
        'business_settings.working_days',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'business_settings' 
            AND column_name = 'working_days'
        )
    
    UNION ALL
    
    -- TEST 7: ticket_settings.priority_mode column
    SELECT 
        7,
        'ticket_settings.priority_mode',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_settings' 
            AND column_name = 'priority_mode'
        )
    
    UNION ALL
    
    -- TEST 8: business_settings.timezone column
    SELECT 
        8,
        'business_settings.timezone',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'business_settings' 
            AND column_name = 'timezone'
        )
    
    UNION ALL
    
    -- TEST 9: business_settings.holiday_dates column
    SELECT 
        9,
        'business_settings.holiday_dates',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'business_settings' 
            AND column_name = 'holiday_dates'
        )
    
    UNION ALL
    
    -- TEST 10: ticket_settings.auto_assign_on_create column
    SELECT 
        10,
        'ticket_settings.auto_assign_on_create',
        EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT tenant_schema FROM config)
            AND table_name = 'ticket_settings' 
            AND column_name = 'auto_assign_on_create'
        )
)
SELECT 
    test_num AS "#",
    test_name AS "Test",
    CASE WHEN passed THEN '✅ PASS' ELSE '❌ FAIL' END AS "Result"
FROM tests
ORDER BY test_num;

-- ============================================================================
-- SUMMARY QUERY - Run separately to see totals
-- ============================================================================
/*
WITH config AS (
    SELECT 'template_schema'::TEXT AS tenant_schema
),
tests AS (
    -- (same tests as above)
    SELECT EXISTS (SELECT 1 FROM information_schema.columns 
        WHERE table_schema = (SELECT tenant_schema FROM config)
        AND table_name = 'ticket_categories' AND column_name = 'default_priority_id') AS t1,
    EXISTS (SELECT 1 FROM information_schema.columns 
        WHERE table_schema = (SELECT tenant_schema FROM config)
        AND table_name = 'ticket_categories' AND column_name = 'default_team_id') AS t2,
    EXISTS (SELECT 1 FROM information_schema.columns 
        WHERE table_schema = (SELECT tenant_schema FROM config)
        AND table_name = 'ticket_priorities' AND column_name = 'resolution_time_hours') AS t3,
    EXISTS (SELECT 1 FROM information_schema.tables 
        WHERE table_schema = (SELECT tenant_schema FROM config)
        AND table_name = 'business_settings') AS t4,
    EXISTS (SELECT 1 FROM information_schema.tables 
        WHERE table_schema = (SELECT tenant_schema FROM config)
        AND table_name = 'ticket_settings') AS t5
)
SELECT 
    'Testing schema: ' || (SELECT tenant_schema FROM config) AS info,
    (t1::int + t2::int + t3::int + t4::int + t5::int) AS passed,
    5 AS total,
    CASE WHEN (t1 AND t2 AND t3 AND t4 AND t5) 
        THEN '✅ ALL TESTS PASSED' 
        ELSE '❌ SOME TESTS FAILED' 
    END AS status
FROM tests;
*/

-- ============================================================================
-- Additional validation queries (run manually if needed)
-- ============================================================================

-- Check all tenant schemas have the required columns:
/*
SELECT 
    nspname as schema_name,
    EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = nspname 
        AND table_name = 'ticket_settings'
    ) as has_ticket_settings,
    EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = nspname 
        AND table_name = 'business_settings'
    ) as has_business_settings
FROM pg_namespace 
WHERE nspname LIKE 'tenant_%'
ORDER BY nspname;
*/

-- Check RPC functions exist:
/*
SELECT 
    proname as function_name,
    pg_get_function_arguments(oid) as arguments
FROM pg_proc 
WHERE proname IN (
    'admin_get_tenant_categories',
    'admin_create_tenant_category',
    'admin_update_tenant_category',
    'list_ticket_categories'
)
ORDER BY proname;
*/
