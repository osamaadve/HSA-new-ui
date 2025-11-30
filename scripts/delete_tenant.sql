-- =====================================================
-- DELETE TENANT AND SCHEMA
-- =====================================================
-- DANGER: This script permanently deletes a tenant
-- and all its data including the entire schema!
--
-- Usage:
-- 1. Set the tenant_subdomain variable below
-- 2. Review the tenant details shown
-- 3. Uncomment the deletion blocks to proceed
-- =====================================================

-- =====================================================
-- STEP 1: CONFIGURE TENANT TO DELETE
-- =====================================================

\set tenant_subdomain 'examplecorp'

-- =====================================================
-- STEP 2: SHOW TENANT DETAILS (REVIEW BEFORE DELETE!)
-- =====================================================

\echo '=== TENANT TO BE DELETED ==='
\echo 'WARNING: Review this information carefully!'
\echo ''

SELECT 
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    created_at
FROM public.tenants 
WHERE subdomain = :'tenant_subdomain';

\echo ''
\echo '=== USERS IN THIS TENANT ==='
SELECT 
    utm.user_id,
    utm.role,
    utm.is_active,
    utm.joined_at
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON utm.tenant_id = t.id
WHERE t.subdomain = :'tenant_subdomain';

\echo ''
\echo '=== SCHEMA TABLES ==='
SELECT 
    table_name
FROM information_schema.tables 
WHERE table_schema = 'tenant_' || :'tenant_subdomain'
ORDER BY table_name;

-- =====================================================
-- STEP 3: DELETE TENANT (UNCOMMENT TO EXECUTE!)
-- =====================================================

/*
DO $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_tenant_subdomain TEXT := :'tenant_subdomain';
BEGIN
    RAISE NOTICE '=== DELETING TENANT ===';
    
    -- Get tenant details
    SELECT id, schema_name INTO v_tenant_id, v_schema_name
    FROM public.tenants
    WHERE subdomain = v_tenant_subdomain;
    
    IF v_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Tenant with subdomain "%" not found', v_tenant_subdomain;
    END IF;
    
    RAISE NOTICE 'Tenant ID: %', v_tenant_id;
    RAISE NOTICE 'Schema Name: %', v_schema_name;
    
    -- Delete user-tenant mappings
    DELETE FROM public.user_tenant_mapping
    WHERE tenant_id = v_tenant_id;
    RAISE NOTICE '✓ Deleted user-tenant mappings';
    
    -- Delete tenant invitations
    DELETE FROM public.invitations
    WHERE tenant_id = v_tenant_id;
    RAISE NOTICE '✓ Deleted invitations';
    
    -- Delete tenant record
    DELETE FROM public.tenants
    WHERE id = v_tenant_id;
    RAISE NOTICE '✓ Deleted tenant record';
    
    -- Drop tenant schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', v_schema_name);
        RAISE NOTICE '✓ Dropped schema: %', v_schema_name;
    ELSE
        RAISE NOTICE '! Schema % does not exist (already deleted?)', v_schema_name;
    END IF;
    
    -- Log deletion
    INSERT INTO public.audit_logs (
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        'tenant_deleted',
        'tenants',
        v_tenant_id,
        jsonb_build_object(
            'subdomain', v_tenant_subdomain,
            'schema_name', v_schema_name,
            'deleted_at', NOW()
        ),
        NOW()
    );
    RAISE NOTICE '✓ Logged deletion in audit_logs';
    
    RAISE NOTICE '=== TENANT DELETION COMPLETE ===';
    RAISE NOTICE 'Tenant "%" has been permanently deleted', v_tenant_subdomain;
END $$;
*/

\echo ''
\echo '=== DELETION INSTRUCTIONS ==='
\echo 'To delete this tenant:'
\echo '1. Review the tenant details above carefully'
\echo '2. Uncomment the DO $$ block in STEP 3'
\echo '3. Run this script again'
\echo ''
\echo 'WARNING: This action is IRREVERSIBLE!'
