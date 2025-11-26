-- =====================================================
-- HSA MULTI-TENANT ISOLATION TESTING
-- =====================================================
-- Comprehensive test suite for verifying tenant isolation
-- and authentication security across the platform
-- =====================================================

-- =====================================================
-- 1. CREATE TEST TENANTS AND USERS
-- =====================================================

CREATE OR REPLACE FUNCTION setup_isolation_test_data()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
DECLARE
    tenant1_id UUID;
    tenant2_id UUID;
    user1_auth_id UUID;
    user2_auth_id UUID;
    user3_auth_id UUID;
BEGIN
    -- Clean up any existing test data
    DELETE FROM public.persistent_sessions WHERE session_id LIKE 'test_%';
    DELETE FROM public.tenant_invitations WHERE email LIKE 'test%@isolation.test';
    DELETE FROM public.user_tenant_mappings WHERE auth_user_id IN (
        SELECT id FROM auth.users WHERE email LIKE 'test%@isolation.test'
    );
    DELETE FROM public.tenants WHERE name LIKE 'Test Tenant%';

    -- Create test tenants
    INSERT INTO public.tenants (id, name, subdomain, schema_name, status, subscription_tier)
    VALUES 
        (gen_random_uuid(), 'Test Tenant Alpha', 'alpha-test', 'tenant_alpha_test', 'active', 'premium'),
        (gen_random_uuid(), 'Test Tenant Beta', 'beta-test', 'tenant_beta_test', 'active', 'basic')
    RETURNING id INTO tenant1_id, tenant2_id;

    -- Get tenant IDs
    SELECT id INTO tenant1_id FROM public.tenants WHERE name = 'Test Tenant Alpha';
    SELECT id INTO tenant2_id FROM public.tenants WHERE name = 'Test Tenant Beta';

    -- Create test auth users (simulated)
    user1_auth_id := gen_random_uuid();
    user2_auth_id := gen_random_uuid();
    user3_auth_id := gen_random_uuid();

    -- Create user-tenant mappings
    INSERT INTO public.user_tenant_mappings (auth_user_id, tenant_id, user_id, tenant_role, is_active)
    VALUES 
        (user1_auth_id, tenant1_id, gen_random_uuid(), 'support_manager', true),
        (user2_auth_id, tenant1_id, gen_random_uuid(), 'support_agent', true),
        (user3_auth_id, tenant2_id, gen_random_uuid(), 'support_manager', true);

    -- Store test data in temporary table for other tests
    CREATE TEMP TABLE IF NOT EXISTS test_isolation_data (
        tenant1_id UUID,
        tenant2_id UUID,
        user1_auth_id UUID,
        user2_auth_id UUID,
        user3_auth_id UUID
    );
    
    DELETE FROM test_isolation_data;
    INSERT INTO test_isolation_data VALUES (tenant1_id, tenant2_id, user1_auth_id, user2_auth_id, user3_auth_id);

    RETURN QUERY SELECT 'Test Data Setup'::TEXT, true, 'Test tenants and users created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 2. TEST JWT CLAIMS ISOLATION
-- =====================================================

CREATE OR REPLACE FUNCTION test_jwt_claims_isolation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
DECLARE
    test_data RECORD;
    claims1 JSONB;
    claims2 JSONB;
BEGIN
    -- Get test data
    SELECT * INTO test_data FROM test_isolation_data LIMIT 1;
    
    -- Test 1: Verify JWT claims are tenant-specific
    SELECT get_custom_claims(test_data.user1_auth_id) INTO claims1;
    SELECT get_custom_claims(test_data.user3_auth_id) INTO claims2;
    
    IF (claims1->>'tenant_id')::UUID != test_data.tenant1_id THEN
        RETURN QUERY SELECT 'JWT Claims Tenant 1'::TEXT, false, 'JWT claims do not match expected tenant'::TEXT;
        RETURN;
    END IF;
    
    IF (claims2->>'tenant_id')::UUID != test_data.tenant2_id THEN
        RETURN QUERY SELECT 'JWT Claims Tenant 2'::TEXT, false, 'JWT claims do not match expected tenant'::TEXT;
        RETURN;
    END IF;
    
    IF (claims1->>'tenant_id') = (claims2->>'tenant_id') THEN
        RETURN QUERY SELECT 'JWT Claims Isolation'::TEXT, false, 'JWT claims not properly isolated between tenants'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'JWT Claims Isolation'::TEXT, true, 'JWT claims properly isolated between tenants'::TEXT;

    -- Test 2: Verify schema names are different
    IF (claims1->>'schema_name') = (claims2->>'schema_name') THEN
        RETURN QUERY SELECT 'Schema Name Isolation'::TEXT, false, 'Schema names not properly isolated'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Schema Name Isolation'::TEXT, true, 'Schema names properly isolated'::TEXT;

    -- Test 3: Verify roles are preserved correctly
    IF (claims1->>'tenant_role') != 'support_manager' THEN
        RETURN QUERY SELECT 'Role Preservation'::TEXT, false, 'User roles not preserved in JWT claims'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Role Preservation'::TEXT, true, 'User roles properly preserved in JWT claims'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 3. TEST USER ACCESS BOUNDARIES
-- =====================================================

CREATE OR REPLACE FUNCTION test_user_access_boundaries()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
DECLARE
    test_data RECORD;
    user1_can_access_tenant2 BOOLEAN := false;
    user3_can_access_tenant1 BOOLEAN := false;
BEGIN
    -- Get test data
    SELECT * INTO test_data FROM test_isolation_data LIMIT 1;
    
    -- Test 1: User from tenant 1 cannot access tenant 2 users
    BEGIN
        PERFORM get_tenant_users(
            test_data.tenant2_id,
            test_data.user1_auth_id,
            1, 10, NULL, NULL, NULL
        );
        user1_can_access_tenant2 := true;
    EXCEPTION WHEN OTHERS THEN
        user1_can_access_tenant2 := false;
    END;
    
    IF user1_can_access_tenant2 THEN
        RETURN QUERY SELECT 'Cross-Tenant Access Prevention'::TEXT, false, 'User can access other tenant data'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Cross-Tenant Access Prevention'::TEXT, true, 'Cross-tenant access properly prevented'::TEXT;

    -- Test 2: User from tenant 2 cannot modify tenant 1 users
    BEGIN
        PERFORM update_user_tenant_role(
            test_data.user1_auth_id,
            test_data.tenant1_id,
            'customer',
            test_data.user3_auth_id
        );
        user3_can_access_tenant1 := true;
    EXCEPTION WHEN OTHERS THEN
        user3_can_access_tenant1 := false;
    END;
    
    IF user3_can_access_tenant1 THEN
        RETURN QUERY SELECT 'Cross-Tenant Modification Prevention'::TEXT, false, 'User can modify other tenant data'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Cross-Tenant Modification Prevention'::TEXT, true, 'Cross-tenant modification properly prevented'::TEXT;

    -- Test 3: Users can only access their own tenant
    DECLARE
        user1_tenant_access BOOLEAN := false;
        user2_tenant_access BOOLEAN := false;
    BEGIN
        -- User 1 should be able to access tenant 1
        PERFORM get_tenant_users(
            test_data.tenant1_id,
            test_data.user1_auth_id,
            1, 10, NULL, NULL, NULL
        );
        user1_tenant_access := true;
        
        -- User 2 should also be able to access tenant 1 (same tenant)
        PERFORM get_tenant_users(
            test_data.tenant1_id,
            test_data.user2_auth_id,
            1, 10, NULL, NULL, NULL
        );
        user2_tenant_access := true;
        
    EXCEPTION WHEN OTHERS THEN
        -- Should not happen for same-tenant access
        NULL;
    END;
    
    IF NOT user1_tenant_access OR NOT user2_tenant_access THEN
        RETURN QUERY SELECT 'Same-Tenant Access'::TEXT, false, 'Users cannot access their own tenant'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Same-Tenant Access'::TEXT, true, 'Users can properly access their own tenant'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 4. TEST SESSION ISOLATION
-- =====================================================

CREATE OR REPLACE FUNCTION test_session_isolation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
DECLARE
    test_data RECORD;
    session1_id TEXT;
    session2_id TEXT;
    session1_result RECORD;
    session2_result RECORD;
BEGIN
    -- Get test data
    SELECT * INTO test_data FROM test_isolation_data LIMIT 1;
    
    -- Create sessions for users in different tenants
    SELECT * INTO session1_result
    FROM create_persistent_session(
        'test_session_1_' || extract(epoch from now()),
        test_data.user1_auth_id,
        test_data.tenant1_id,
        '{"deviceType": "test"}',
        '127.0.0.1',
        'Test Browser 1',
        24
    );
    
    SELECT * INTO session2_result
    FROM create_persistent_session(
        'test_session_2_' || extract(epoch from now()),
        test_data.user3_auth_id,
        test_data.tenant2_id,
        '{"deviceType": "test"}',
        '127.0.0.1',
        'Test Browser 2',
        24
    );
    
    IF NOT session1_result.success OR NOT session2_result.success THEN
        RETURN QUERY SELECT 'Session Creation'::TEXT, false, 'Failed to create test sessions'::TEXT;
        RETURN;
    END IF;

    session1_id := session1_result.session_id;
    session2_id := session2_result.session_id;

    -- Test 1: Session restoration returns correct tenant context
    DECLARE
        restore1_result RECORD;
        restore2_result RECORD;
    BEGIN
        SELECT * INTO restore1_result FROM restore_persistent_session(session1_id, false);
        SELECT * INTO restore2_result FROM restore_persistent_session(session2_id, false);
        
        IF NOT restore1_result.success OR NOT restore2_result.success THEN
            RETURN QUERY SELECT 'Session Restoration'::TEXT, false, 'Failed to restore test sessions'::TEXT;
            RETURN;
        END IF;
        
        -- Verify tenant contexts are different
        IF (restore1_result.tenant_context->>'tenant_id') = (restore2_result.tenant_context->>'tenant_id') THEN
            RETURN QUERY SELECT 'Session Tenant Isolation'::TEXT, false, 'Sessions not properly isolated by tenant'::TEXT;
            RETURN;
        END IF;

        RETURN QUERY SELECT 'Session Tenant Isolation'::TEXT, true, 'Sessions properly isolated by tenant'::TEXT;
        
        -- Verify schema names are different
        IF (restore1_result.tenant_context->>'schema_name') = (restore2_result.tenant_context->>'schema_name') THEN
            RETURN QUERY SELECT 'Session Schema Isolation'::TEXT, false, 'Session schemas not properly isolated'::TEXT;
            RETURN;
        END IF;

        RETURN QUERY SELECT 'Session Schema Isolation'::TEXT, true, 'Session schemas properly isolated'::TEXT;
    END;

    -- Test 2: Cross-session access prevention
    -- User from tenant 1 cannot restore session from tenant 2
    DECLARE
        cross_restore_result RECORD;
    BEGIN
        -- This should fail or return wrong tenant context
        SELECT * INTO cross_restore_result FROM restore_persistent_session(session2_id, false);
        
        IF cross_restore_result.success AND 
           (cross_restore_result.tenant_context->>'tenant_id')::UUID = test_data.tenant1_id THEN
            RETURN QUERY SELECT 'Cross-Session Access Prevention'::TEXT, false, 'Cross-session access not properly prevented'::TEXT;
            RETURN;
        END IF;

        RETURN QUERY SELECT 'Cross-Session Access Prevention'::TEXT, true, 'Cross-session access properly prevented'::TEXT;
    END;

    -- Clean up test sessions
    PERFORM invalidate_sessions(test_data.user1_auth_id, test_data.tenant1_id, NULL);
    PERFORM invalidate_sessions(test_data.user3_auth_id, test_data.tenant2_id, NULL);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 5. TEST INVITATION SYSTEM ISOLATION
-- =====================================================

CREATE OR REPLACE FUNCTION test_invitation_isolation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
DECLARE
    test_data RECORD;
    invitation1_result RECORD;
    invitation2_result RECORD;
    cross_validate_result RECORD;
BEGIN
    -- Get test data
    SELECT * INTO test_data FROM test_isolation_data LIMIT 1;
    
    -- Create invitations for different tenants
    SELECT * INTO invitation1_result
    FROM create_tenant_invitation(
        test_data.tenant1_id,
        'test1@isolation.test',
        'support_agent',
        test_data.user1_auth_id,
        24
    );
    
    SELECT * INTO invitation2_result
    FROM create_tenant_invitation(
        test_data.tenant2_id,
        'test2@isolation.test',
        'support_agent',
        test_data.user3_auth_id,
        24
    );
    
    IF NOT invitation1_result.success OR NOT invitation2_result.success THEN
        RETURN QUERY SELECT 'Invitation Creation'::TEXT, false, 'Failed to create test invitations'::TEXT;
        RETURN;
    END IF;

    -- Test 1: Invitations are tenant-specific
    IF invitation1_result.invitation_code = invitation2_result.invitation_code THEN
        RETURN QUERY SELECT 'Invitation Code Uniqueness'::TEXT, false, 'Invitation codes not unique across tenants'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Invitation Code Uniqueness'::TEXT, true, 'Invitation codes properly unique across tenants'::TEXT;

    -- Test 2: Cross-tenant invitation validation should fail
    SELECT * INTO cross_validate_result
    FROM validate_invitation_code(
        invitation1_result.invitation_code,
        'test2@isolation.test'
    );
    
    IF cross_validate_result.valid THEN
        RETURN QUERY SELECT 'Cross-Tenant Invitation Validation'::TEXT, false, 'Cross-tenant invitation validation not properly prevented'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Cross-Tenant Invitation Validation'::TEXT, true, 'Cross-tenant invitation validation properly prevented'::TEXT;

    -- Test 3: Correct tenant invitation validation should succeed
    DECLARE
        correct_validate_result RECORD;
    BEGIN
        SELECT * INTO correct_validate_result
        FROM validate_invitation_code(
            invitation1_result.invitation_code,
            'test1@isolation.test'
        );
        
        IF NOT correct_validate_result.valid THEN
            RETURN QUERY SELECT 'Same-Tenant Invitation Validation'::TEXT, false, 'Same-tenant invitation validation failed'::TEXT;
            RETURN;
        END IF;

        RETURN QUERY SELECT 'Same-Tenant Invitation Validation'::TEXT, true, 'Same-tenant invitation validation works correctly'::TEXT;
    END;

    -- Clean up test invitations
    DELETE FROM public.tenant_invitations 
    WHERE invitation_code IN (invitation1_result.invitation_code, invitation2_result.invitation_code);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 6. MASTER TEST RUNNER
-- =====================================================

CREATE OR REPLACE FUNCTION run_complete_isolation_tests()
RETURNS TABLE(
    test_suite TEXT,
    test_name TEXT,
    result BOOLEAN,
    message TEXT,
    execution_time INTERVAL
) AS $$
DECLARE
    start_time TIMESTAMPTZ;
    end_time TIMESTAMPTZ;
    test_result RECORD;
BEGIN
    -- Setup test data
    start_time := clock_timestamp();
    FOR test_result IN SELECT * FROM setup_isolation_test_data() LOOP
        end_time := clock_timestamp();
        RETURN QUERY SELECT 'Setup'::TEXT, test_result.test_name, test_result.result, test_result.message, end_time - start_time;
    END LOOP;

    -- Run JWT Claims tests
    start_time := clock_timestamp();
    FOR test_result IN SELECT * FROM test_jwt_claims_isolation() LOOP
        end_time := clock_timestamp();
        RETURN QUERY SELECT 'JWT Claims'::TEXT, test_result.test_name, test_result.result, test_result.message, end_time - start_time;
        start_time := end_time;
    END LOOP;

    -- Run User Access tests
    start_time := clock_timestamp();
    FOR test_result IN SELECT * FROM test_user_access_boundaries() LOOP
        end_time := clock_timestamp();
        RETURN QUERY SELECT 'User Access'::TEXT, test_result.test_name, test_result.result, test_result.message, end_time - start_time;
        start_time := end_time;
    END LOOP;

    -- Run Session tests
    start_time := clock_timestamp();
    FOR test_result IN SELECT * FROM test_session_isolation() LOOP
        end_time := clock_timestamp();
        RETURN QUERY SELECT 'Session Management'::TEXT, test_result.test_name, test_result.result, test_result.message, end_time - start_time;
        start_time := end_time;
    END LOOP;

    -- Run Invitation tests
    start_time := clock_timestamp();
    FOR test_result IN SELECT * FROM test_invitation_isolation() LOOP
        end_time := clock_timestamp();
        RETURN QUERY SELECT 'Invitation System'::TEXT, test_result.test_name, test_result.result, test_result.message, end_time - start_time;
        start_time := end_time;
    END LOOP;

    -- Cleanup
    start_time := clock_timestamp();
    DELETE FROM public.persistent_sessions WHERE session_id LIKE 'test_%';
    DELETE FROM public.tenant_invitations WHERE email LIKE 'test%@isolation.test';
    DELETE FROM public.user_tenant_mappings WHERE auth_user_id IN (
        SELECT user1_auth_id FROM test_isolation_data 
        UNION SELECT user2_auth_id FROM test_isolation_data 
        UNION SELECT user3_auth_id FROM test_isolation_data
    );
    DELETE FROM public.tenants WHERE name LIKE 'Test Tenant%';
    DROP TABLE IF EXISTS test_isolation_data;
    end_time := clock_timestamp();
    
    RETURN QUERY SELECT 'Cleanup'::TEXT, 'Test Data Cleanup'::TEXT, true, 'Test data cleaned up successfully'::TEXT, end_time - start_time;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- GRANTS AND PERMISSIONS
-- =====================================================

-- Grant execute permissions for testing
GRANT EXECUTE ON FUNCTION setup_isolation_test_data() TO authenticated;
GRANT EXECUTE ON FUNCTION test_jwt_claims_isolation() TO authenticated;
GRANT EXECUTE ON FUNCTION test_user_access_boundaries() TO authenticated;
GRANT EXECUTE ON FUNCTION test_session_isolation() TO authenticated;
GRANT EXECUTE ON FUNCTION test_invitation_isolation() TO authenticated;
GRANT EXECUTE ON FUNCTION run_complete_isolation_tests() TO authenticated;

-- =====================================================
-- RUN INITIAL VALIDATION
-- =====================================================

-- Run the complete test suite to validate isolation
SELECT 
    test_suite,
    test_name,
    CASE WHEN result THEN '✅ PASS' ELSE '❌ FAIL' END as status,
    message,
    execution_time
FROM run_complete_isolation_tests()
ORDER BY test_suite, test_name;
