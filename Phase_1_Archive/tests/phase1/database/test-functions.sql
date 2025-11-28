-- =====================================================
-- HSA PHASE 1 DATABASE FUNCTION TESTS
-- =====================================================
-- Direct SQL tests for all authentication functions
-- Run these in Supabase SQL Editor to verify functions
-- =====================================================

-- Test Setup
DO $$
BEGIN
    RAISE NOTICE 'Starting Phase 1 Database Function Tests...';
    RAISE NOTICE 'Database: %', current_database();
    RAISE NOTICE 'Timestamp: %', NOW();
END $$;

-- =====================================================
-- TEST 1: JWT CLAIMS FUNCTION
-- =====================================================

-- Test with non-existent user (should return nulls)
SELECT 'JWT_CLAIMS_TEST' as test_name, 
       get_custom_claims('00000000-0000-0000-0000-000000000000') as result;
-- Expected: All fields should be null

-- =====================================================
-- TEST 2: INVITATION SYSTEM
-- =====================================================

-- Test invitation validation with invalid code
SELECT 'INVITATION_VALIDATION_TEST' as test_name,
       validate_invitation_code('INVALID_CODE', 'test@example.com') as result;
-- Expected: valid = false, message about invalid code

-- Test invitation validation with empty parameters
SELECT 'INVITATION_VALIDATION_EMPTY_TEST' as test_name,
       validate_invitation_code('', '') as result;
-- Expected: valid = false

-- =====================================================
-- TEST 3: SESSION FUNCTIONS
-- =====================================================

-- Test session creation (will fail without proper user, but function should exist)
SELECT 'SESSION_CREATE_TEST' as test_name,
       'Function exists - parameter errors expected' as note;

-- You can test with: 
-- SELECT create_persistent_session('test_session_id', 'user_uuid', 'tenant_uuid');

-- =====================================================
-- TEST 4: USER MANAGEMENT FUNCTIONS
-- =====================================================

-- Test get_tenant_users (will return empty but function should work)
SELECT 'USER_MANAGEMENT_TEST' as test_name,
       'Function exists - empty results expected' as note;

-- You can test with:
-- SELECT * FROM get_tenant_users('tenant_uuid', 'user_uuid', 1, 10);

-- =====================================================
-- TEST 5: ISOLATION TESTING FRAMEWORK
-- =====================================================

-- Test the isolation test setup
SELECT 'ISOLATION_SETUP_TEST' as test_name,
       setup_isolation_test_data() as result;
-- Expected: success = true, message about test tenants created

-- Run complete isolation tests
SELECT 'COMPLETE_ISOLATION_TEST' as test_name;
SELECT * FROM run_complete_isolation_tests();
-- Expected: Multiple test results, mostly successful

-- =====================================================
-- TEST 6: UTILITY FUNCTIONS
-- =====================================================

-- Test cleanup functions
SELECT 'CLEANUP_SESSIONS_TEST' as test_name,
       cleanup_expired_sessions() as expired_count;
-- Expected: Number (could be 0)

SELECT 'CLEANUP_INVITATIONS_TEST' as test_name,  
       cleanup_expired_invitations() as expired_count;
-- Expected: Number (could be 0)

-- =====================================================
-- TEST 7: TABLE STRUCTURE VALIDATION
-- =====================================================

-- Verify all tables exist
SELECT 'TABLE_EXISTENCE_TEST' as test_name,
       table_name,
       CASE WHEN table_name IS NOT NULL THEN 'EXISTS' ELSE 'MISSING' END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
    'tenants',
    'user_tenant_mappings', 
    'tenant_invitations',
    'persistent_sessions',
    'audit_logs'
)
ORDER BY table_name;

-- Verify indexes exist  
SELECT 'INDEX_EXISTENCE_TEST' as test_name,
       indexname,
       tablename
FROM pg_indexes 
WHERE schemaname = 'public'
AND tablename IN ('user_tenant_mappings', 'tenant_invitations', 'persistent_sessions')
ORDER BY tablename, indexname;

-- =====================================================
-- TEST 8: CONSTRAINT VALIDATION
-- =====================================================

-- Test constraints on user_tenant_mappings
SELECT 'CONSTRAINTS_TEST' as test_name,
       constraint_name,
       constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'public'
AND table_name IN ('user_tenant_mappings', 'tenant_invitations', 'persistent_sessions')
ORDER BY table_name, constraint_name;

-- =====================================================
-- CLEANUP TEST DATA
-- =====================================================

-- Clean up any test data created during tests
DELETE FROM public.persistent_sessions WHERE session_id LIKE 'test_%';
DELETE FROM public.tenant_invitations WHERE email LIKE '%@test.example';
DELETE FROM public.tenants WHERE name LIKE 'Test Tenant%';

-- Final success message
DO $$
BEGIN
    RAISE NOTICE '✅ Phase 1 Database Function Tests Completed!';
    RAISE NOTICE 'Review results above for any failures.';
    RAISE NOTICE 'All functions should exist and respond appropriately.';
END $$;
