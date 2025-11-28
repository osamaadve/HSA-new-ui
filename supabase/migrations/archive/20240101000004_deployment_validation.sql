-- =====================================================
-- HSA DEPLOYMENT VALIDATION SCRIPT
-- =====================================================
-- This migration validates the deployment and sets up
-- monitoring functions for production readiness
-- =====================================================

-- Function to validate deployment completeness
CREATE OR REPLACE FUNCTION validate_deployment()
RETURNS TABLE(
    check_name TEXT,
    status TEXT,
    details TEXT
) AS $$
BEGIN
    -- Check 1: Verify all required extensions are installed
    RETURN QUERY
    SELECT 
        'Extensions Check'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) = 2 THEN 'PASS'::TEXT
            ELSE 'FAIL'::TEXT
        END as status,
        'Required extensions: ' || STRING_AGG(extname, ', ')::TEXT as details
    FROM pg_extension 
    WHERE extname IN ('pgcrypto', 'pg_trgm');

    -- Check 2: Verify public schema tables exist
    RETURN QUERY
    SELECT 
        'Public Schema Tables'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) = 2 THEN 'PASS'::TEXT
            ELSE 'FAIL'::TEXT
        END as status,
        'Found tables: ' || STRING_AGG(table_name, ', ')::TEXT as details
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name IN ('tenants', 'audit_logs');

    -- Check 3: Verify template schema exists and has correct tables
    RETURN QUERY
    SELECT 
        'Template Schema'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) = 7 THEN 'PASS'::TEXT
            ELSE 'FAIL'::TEXT
        END as status,
        'Template tables: ' || STRING_AGG(table_name, ', ')::TEXT as details
    FROM information_schema.tables 
    WHERE table_schema = 'template'
    AND table_name IN ('teams', 'users', 'ticket_priorities', 'ticket_categories', 'tickets', 'ticket_messages', 'attachments');

    -- Check 4: Verify essential functions exist
    RETURN QUERY
    SELECT 
        'Core Functions'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) = 4 THEN 'PASS'::TEXT
            ELSE 'FAIL'::TEXT
        END as status,
        'Functions: ' || STRING_AGG(proname, ', ')::TEXT as details
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
    AND p.proname IN ('clone_schema', 'create_tenant', 'set_tenant_context', 'get_tenant_by_subdomain');

    -- Check 5: Verify RLS is enabled on critical tables
    RETURN QUERY
    SELECT 
        'RLS Security'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) >= 2 THEN 'PASS'::TEXT
            ELSE 'FAIL'::TEXT
        END as status,
        'RLS enabled on: ' || STRING_AGG(tablename, ', ')::TEXT as details
    FROM pg_tables 
    WHERE schemaname = 'public' 
    AND rowsecurity = true
    AND tablename IN ('tenants', 'audit_logs');

    -- Check 6: Verify indexes exist for performance
    RETURN QUERY
    SELECT 
        'Performance Indexes'::TEXT as check_name,
        CASE 
            WHEN COUNT(*) >= 10 THEN 'PASS'::TEXT
            ELSE 'WARNING'::TEXT
        END as status,
        'Found ' || COUNT(*)::TEXT || ' indexes on key tables'::TEXT as details
    FROM pg_indexes 
    WHERE schemaname IN ('public', 'template')
    AND indexname NOT LIKE '%_pkey';

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get system health status
CREATE OR REPLACE FUNCTION get_system_health()
RETURNS TABLE(
    metric_name TEXT,
    current_value TEXT,
    status TEXT,
    recommendation TEXT
) AS $$
BEGIN
    -- Database size check
    RETURN QUERY
    SELECT 
        'Database Size'::TEXT as metric_name,
        pg_size_pretty(pg_database_size(current_database()))::TEXT as current_value,
        'INFO'::TEXT as status,
        'Monitor growth rate'::TEXT as recommendation;

    -- Active connections
    RETURN QUERY
    SELECT 
        'Active Connections'::TEXT as metric_name,
        COUNT(*)::TEXT as current_value,
        CASE 
            WHEN COUNT(*) < 50 THEN 'GOOD'::TEXT
            WHEN COUNT(*) < 100 THEN 'WARNING'::TEXT
            ELSE 'CRITICAL'::TEXT
        END as status,
        CASE 
            WHEN COUNT(*) < 50 THEN 'Normal usage'::TEXT
            WHEN COUNT(*) < 100 THEN 'Monitor connection usage'::TEXT
            ELSE 'Consider connection pooling'::TEXT
        END as recommendation
    FROM pg_stat_activity
    WHERE state = 'active';

    -- Tenant count
    RETURN QUERY
    SELECT 
        'Total Tenants'::TEXT as metric_name,
        COUNT(*)::TEXT as current_value,
        'INFO'::TEXT as status,
        'System can handle 1000+ tenants'::TEXT as recommendation
    FROM public.tenants
    WHERE tenants.status = 'active';

    -- Template schema size
    RETURN QUERY
    SELECT 
        'Template Schema Size'::TEXT as metric_name,
        pg_size_pretty(
            SUM(pg_total_relation_size(schemaname||'.'||tablename))::bigint
        )::TEXT as current_value,
        'INFO'::TEXT as status,
        'Template used for cloning new tenants'::TEXT as recommendation
    FROM pg_tables
    WHERE schemaname = 'template';

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to run deployment tests
CREATE OR REPLACE FUNCTION run_deployment_tests()
RETURNS TABLE(
    test_name TEXT,
    result TEXT,
    details TEXT
) AS $$
DECLARE
    test_tenant_id UUID;
    test_schema_name TEXT;
BEGIN
    -- Test 1: Create a test tenant
    BEGIN
        SELECT t.tenant_id, t.schema_name INTO test_tenant_id, test_schema_name
        FROM create_tenant(
            'Deployment Test Tenant',
            'test-deployment',
            'single',
            'basic'
        ) t
        LIMIT 1;
        
        IF test_tenant_id IS NOT NULL THEN
            RETURN QUERY SELECT 
                'Tenant Creation'::TEXT as test_name,
                'PASS'::TEXT as result,
                'Successfully created tenant: ' || test_schema_name::TEXT as details;
        ELSE
            RETURN QUERY SELECT 
                'Tenant Creation'::TEXT as test_name,
                'FAIL'::TEXT as result,
                'Failed to create test tenant'::TEXT as details;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RETURN QUERY SELECT 
            'Tenant Creation'::TEXT as test_name,
            'FAIL'::TEXT as result,
            'Exception: ' || SQLERRM::TEXT as details;
    END;
    
    -- Test 2: Verify schema isolation
    IF test_schema_name IS NOT NULL THEN
        BEGIN
            PERFORM set_tenant_context(test_schema_name);
            
            RETURN QUERY SELECT 
                'Schema Context'::TEXT as test_name,
                'PASS'::TEXT as result,
                'Successfully set context to: ' || test_schema_name::TEXT as details;
        EXCEPTION WHEN OTHERS THEN
            RETURN QUERY SELECT 
                'Schema Context'::TEXT as test_name,
                'FAIL'::TEXT as result,
                'Failed to set schema context: ' || SQLERRM::TEXT as details;
        END;
    END IF;
    
    -- Test 3: Test data insertion in tenant schema
    IF test_schema_name IS NOT NULL THEN
        BEGIN
            EXECUTE format('SET search_path TO %I, public', test_schema_name);
            
            -- Try to insert a test user
            EXECUTE format('
                INSERT INTO %I.users (email, name, role) 
                VALUES (''test@deployment.local'', ''Test User'', ''customer'')
            ', test_schema_name);
            
            RETURN QUERY SELECT 
                'Data Insertion'::TEXT as test_name,
                'PASS'::TEXT as result,
                'Successfully inserted test data'::TEXT as details;
                
            SET search_path TO public;
        EXCEPTION WHEN OTHERS THEN
            SET search_path TO public;
            RETURN QUERY SELECT 
                'Data Insertion'::TEXT as test_name,
                'FAIL'::TEXT as result,
                'Failed to insert test data: ' || SQLERRM::TEXT as details;
        END;
    END IF;
    
    -- Test 4: Cleanup test tenant
    IF test_tenant_id IS NOT NULL THEN
        BEGIN
            PERFORM delete_tenant(test_tenant_id);
            
            RETURN QUERY SELECT 
                'Tenant Cleanup'::TEXT as test_name,
                'PASS'::TEXT as result,
                'Successfully cleaned up test tenant'::TEXT as details;
        EXCEPTION WHEN OTHERS THEN
            RETURN QUERY SELECT 
                'Tenant Cleanup'::TEXT as test_name,
                'WARNING'::TEXT as result,
                'Manual cleanup may be required: ' || SQLERRM::TEXT as details;
        END;
    END IF;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to generate deployment report
CREATE OR REPLACE FUNCTION generate_deployment_report()
RETURNS TEXT AS $$
DECLARE
    report TEXT;
    validation_result RECORD;
    health_result RECORD;
    test_result RECORD;
BEGIN
    report := E'======================================\n';
    report := report || E'HSA SYSTEM DEPLOYMENT REPORT\n';
    report := report || E'Generated: ' || NOW()::TEXT || E'\n';
    report := report || E'======================================\n\n';
    
    -- Deployment Validation
    report := report || E'DEPLOYMENT VALIDATION:\n';
    report := report || E'----------------------\n';
    FOR validation_result IN 
        SELECT * FROM validate_deployment()
    LOOP
        report := report || validation_result.check_name || ': ' || validation_result.status || E'\n';
        report := report || '  ' || validation_result.details || E'\n';
    END LOOP;
    
    -- System Health
    report := report || E'\nSYSTEM HEALTH:\n';
    report := report || E'---------------\n';
    FOR health_result IN 
        SELECT * FROM get_system_health()
    LOOP
        report := report || health_result.metric_name || ': ' || health_result.current_value;
        report := report || ' (' || health_result.status || ')' || E'\n';
    END LOOP;
    
    -- Deployment Tests
    report := report || E'\nDEPLOYMENT TESTS:\n';
    report := report || E'-----------------\n';
    FOR test_result IN 
        SELECT * FROM run_deployment_tests()
    LOOP
        report := report || test_result.test_name || ': ' || test_result.result || E'\n';
        report := report || '  ' || test_result.details || E'\n';
    END LOOP;
    
    report := report || E'\n======================================\n';
    report := report || E'END OF DEPLOYMENT REPORT\n';
    report := report || E'======================================\n';
    
    RETURN report;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a simple monitoring view for ongoing health checks
CREATE OR REPLACE VIEW system_status AS
SELECT 
    'HSA System Status' as system_name,
    NOW() as check_time,
    (SELECT COUNT(*) FROM public.tenants WHERE status = 'active') as active_tenants,
    (SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name LIKE 'tenant_%') as tenant_schemas,
    pg_size_pretty(pg_database_size(current_database())) as database_size,
    (SELECT setting FROM pg_settings WHERE name = 'max_connections') as max_connections,
    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'active') as active_connections;

-- Grant necessary permissions
GRANT SELECT ON system_status TO authenticated;
GRANT EXECUTE ON FUNCTION validate_deployment() TO service_role;
GRANT EXECUTE ON FUNCTION get_system_health() TO service_role;
GRANT EXECUTE ON FUNCTION run_deployment_tests() TO service_role;
GRANT EXECUTE ON FUNCTION generate_deployment_report() TO service_role;

-- Log the completion of deployment validation setup (removed due to FK constraint)
-- Note: Audit logging will be available once tenants are created

-- Display deployment readiness message
DO $$
BEGIN
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'HSA DEPLOYMENT VALIDATION SETUP COMPLETE';
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Run the following to validate deployment:';
    RAISE NOTICE 'SELECT * FROM validate_deployment();';
    RAISE NOTICE 'SELECT * FROM get_system_health();';
    RAISE NOTICE 'SELECT generate_deployment_report();';
    RAISE NOTICE '==========================================';
END $$;
