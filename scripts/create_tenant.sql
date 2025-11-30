-- =====================================================
-- STANDALONE TENANT CREATION SCRIPT
-- =====================================================
-- This script creates a new tenant with schema cloning
-- from the template schema.
--
-- Prerequisites:
-- - Template schema must exist (20241128000007_template_schema.sql)
-- - clone_schema() function must exist (20241128000008_clone_schema_function.sql)
-- - create_tenant_with_schema() function must exist (20241128000009_update_tenant_provisioning.sql)
--
-- Usage:
-- 1. Edit the variables in STEP 1 below
-- 2. Run this entire script
-- 3. Check the results in STEP 4
-- =====================================================

-- =====================================================
-- STEP 1: CONFIGURE TENANT PARAMETERS
-- =====================================================
-- Edit these variables for your new tenant

\set tenant_name 'Example Corp'
\set tenant_subdomain 'examplecorp'
\set owner_user_id '00000000-0000-0000-0000-000000000000'
\set owner_email 'admin@example.com'
\set owner_name 'Admin User'
\set subscription_tier 'professional'
\set company_size 'medium'
\set industry 'technology'

-- =====================================================
-- STEP 2: VALIDATE PREREQUISITES
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== VALIDATING PREREQUISITES ===';
    
    -- Check if template schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE EXCEPTION 'Template schema does not exist. Run migration 20241128000007_template_schema.sql first.';
    ELSE
        RAISE NOTICE '✓ Template schema exists';
    END IF;
    
    -- Check if clone_schema function exists
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'clone_schema') THEN
        RAISE EXCEPTION 'clone_schema function does not exist. Run migration 20241128000008_clone_schema_function.sql first.';
    ELSE
        RAISE NOTICE '✓ clone_schema function exists';
    END IF;
    
    -- Check if create_tenant_with_schema function exists
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'create_tenant_with_schema') THEN
        RAISE EXCEPTION 'create_tenant_with_schema function does not exist. Run migration 20241128000009_update_tenant_provisioning.sql first.';
    ELSE
        RAISE NOTICE '✓ create_tenant_with_schema function exists';
    END IF;
    
    -- Verify template schema has tables
    IF (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'template') < 7 THEN
        RAISE EXCEPTION 'Template schema does not have all required tables (expected 7)';
    ELSE
        RAISE NOTICE '✓ Template schema has % tables', (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'template');
    END IF;
    
    RAISE NOTICE '=== ALL PREREQUISITES SATISFIED ===';
END $$;

-- =====================================================
-- STEP 3: CREATE TENANT WITH SCHEMA CLONING
-- =====================================================

DO $$
DECLARE
    v_tenant_name TEXT := :'tenant_name';
    v_tenant_subdomain TEXT := :'tenant_subdomain';
    v_owner_user_id UUID := :'owner_user_id'::UUID;
    v_owner_email TEXT := :'owner_email';
    v_owner_name TEXT := :'owner_name';
    v_subscription_tier TEXT := :'subscription_tier';
    v_company_size TEXT := :'company_size';
    v_industry TEXT := :'industry';
    v_result JSON;
    v_success BOOLEAN;
    v_error TEXT;
BEGIN
    RAISE NOTICE '=== CREATING TENANT ===';
    RAISE NOTICE 'Tenant Name: %', v_tenant_name;
    RAISE NOTICE 'Subdomain: %', v_tenant_subdomain;
    RAISE NOTICE 'Subscription Tier: %', v_subscription_tier;
    RAISE NOTICE '';
    
    -- Call the tenant creation function
    SELECT create_tenant_with_schema(
        v_tenant_name,
        v_tenant_subdomain,
        v_owner_user_id,
        v_owner_email,
        v_owner_name,
        v_subscription_tier,
        v_company_size,
        v_industry
    ) INTO v_result;
    
    -- Extract success flag and error message
    v_success := (v_result->>'success')::BOOLEAN;
    v_error := v_result->>'error';
    
    -- Display results
    IF v_success THEN
        RAISE NOTICE '=== TENANT CREATION SUCCESSFUL ===';
        RAISE NOTICE 'Tenant ID: %', v_result->'tenant'->>'id';
        RAISE NOTICE 'Schema Name: %', v_result->'tenant'->>'schema_name';
        RAISE NOTICE 'Tables Cloned: %', v_result->'schema'->>'tables_cloned';
        RAISE NOTICE 'Provisioning Duration: % ms', v_result->'tenant'->>'provisioning_duration_ms';
        RAISE NOTICE 'Provisioning Status: %', v_result->'tenant'->>'provisioning_status';
        RAISE NOTICE '';
        RAISE NOTICE '✓ Tenant created successfully!';
        RAISE NOTICE '✓ Schema cloned from template';
        RAISE NOTICE '✓ Owner user mapping created';
        RAISE NOTICE '✓ Audit log created';
    ELSE
        RAISE EXCEPTION 'Tenant creation failed: %', v_error;
    END IF;
    
    -- Store result for queries below
    CREATE TEMP TABLE IF NOT EXISTS temp_tenant_result (result JSON);
    TRUNCATE temp_tenant_result;
    INSERT INTO temp_tenant_result VALUES (v_result);
END $$;

-- =====================================================
-- STEP 4: VERIFICATION QUERIES
-- =====================================================

\echo ''
\echo '=== TENANT RECORD ==='
SELECT 
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    provisioning_status,
    created_at
FROM public.tenants 
WHERE subdomain = :'tenant_subdomain';

\echo ''
\echo '=== SCHEMA VERIFICATION ==='
SELECT 
    schema_name,
    schema_owner
FROM information_schema.schemata 
WHERE schema_name = 'tenant_' || :'tenant_subdomain';

\echo ''
\echo '=== CLONED TABLES ==='
SELECT 
    table_name,
    table_type
FROM information_schema.tables 
WHERE table_schema = 'tenant_' || :'tenant_subdomain'
ORDER BY table_name;

\echo ''
\echo '=== TABLE ROW COUNTS ==='
DO $$
DECLARE
    v_schema_name TEXT := 'tenant_' || :'tenant_subdomain';
    v_table_name TEXT;
    v_row_count BIGINT;
BEGIN
    RAISE NOTICE '=== Row Counts in Schema: % ===', v_schema_name;
    
    FOR v_table_name IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = v_schema_name
        ORDER BY table_name
    LOOP
        EXECUTE format('SELECT COUNT(*) FROM %I.%I', v_schema_name, v_table_name) INTO v_row_count;
        RAISE NOTICE 'Table %.%: % rows', v_schema_name, v_table_name, v_row_count;
    END LOOP;
END $$;

\echo ''
\echo '=== USER-TENANT MAPPING ==='
SELECT 
    utm.id,
    utm.user_id,
    utm.tenant_id,
    utm.role,
    utm.is_active,
    t.name as tenant_name,
    t.subdomain
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON utm.tenant_id = t.id
WHERE t.subdomain = :'tenant_subdomain';

\echo ''
\echo '=== AUDIT LOG ENTRY ==='
SELECT 
    id,
    user_id,
    tenant_id,
    action,
    table_name,
    changes,
    created_at
FROM public.audit_logs
WHERE action IN ('tenant_created', 'tenant_creation_failed')
    AND (changes->>'subdomain')::TEXT = :'tenant_subdomain'
ORDER BY created_at DESC
LIMIT 5;

\echo ''
\echo '=== SEED DATA VERIFICATION ==='
\echo 'Ticket Priorities in tenant schema:'
SELECT * FROM LATERAL (
    SELECT 
        id,
        name,
        level,
        color,
        response_time_hours,
        is_default
    FROM information_schema.schemata s
    CROSS JOIN LATERAL (
        SELECT * FROM to_regclass(('tenant_' || :'tenant_subdomain' || '.ticket_priorities')::TEXT) AS table_exists
    ) te
    WHERE s.schema_name = 'tenant_' || :'tenant_subdomain'
        AND te.table_exists IS NOT NULL
) sub;

\echo ''
\echo 'Ticket Categories in tenant schema:'
SELECT * FROM LATERAL (
    SELECT 
        id,
        name,
        description,
        parent_id,
        is_active
    FROM information_schema.schemata s
    CROSS JOIN LATERAL (
        SELECT * FROM to_regclass(('tenant_' || :'tenant_subdomain' || '.ticket_categories')::TEXT) AS table_exists
    ) te
    WHERE s.schema_name = 'tenant_' || :'tenant_subdomain'
        AND te.table_exists IS NOT NULL
) sub;

\echo ''
\echo '=== TENANT CREATION COMPLETE ==='
