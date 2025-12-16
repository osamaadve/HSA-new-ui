-- =====================================================
-- UPDATE TENANT PROVISIONING WITH SCHEMA CLONING
-- =====================================================
-- This migration updates the create_tenant_with_schema function
-- to actually create PostgreSQL schemas by calling clone_schema.
-- =====================================================

-- =====================================================
-- STEP 1: ADD PROVISIONING_STATUS COLUMN IF NOT EXISTS
-- =====================================================

DO $$
BEGIN
    -- Add provisioning_status column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'provisioning_status'
    ) THEN
        ALTER TABLE public.tenants 
        ADD COLUMN provisioning_status VARCHAR(50) DEFAULT 'pending'
        CHECK (provisioning_status IN ('pending', 'in_progress', 'completed', 'failed'));
        
        RAISE NOTICE 'Added provisioning_status column to tenants table';
    END IF;
    
    -- Add provisioning_error column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'provisioning_error'
    ) THEN
        ALTER TABLE public.tenants 
        ADD COLUMN provisioning_error TEXT;
        
        RAISE NOTICE 'Added provisioning_error column to tenants table';
    END IF;
END $$;

-- =====================================================
-- STEP 2: UPDATE CREATE_TENANT_WITH_SCHEMA FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION create_tenant_with_schema(
    tenant_name_param TEXT,
    tenant_subdomain_param TEXT,
    owner_user_id_param UUID,
    owner_email_param TEXT,
    owner_name_param TEXT,
    tenant_plan_param TEXT DEFAULT 'professional',
    company_size_param TEXT DEFAULT NULL,
    industry_param TEXT DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    new_tenant_id UUID;
    schema_name TEXT;
    provisioning_start TIMESTAMP;
    provisioning_end TIMESTAMP;
    clone_result JSONB;
    result JSON;
BEGIN
    provisioning_start := NOW();

    -- =========================================
    -- INPUT VALIDATION
    -- =========================================
    
    IF tenant_name_param IS NULL OR LENGTH(TRIM(tenant_name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant name must be at least 2 characters'
        );
    END IF;
    
    IF tenant_subdomain_param IS NULL OR LENGTH(TRIM(tenant_subdomain_param)) < 3 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain must be at least 3 characters'
        );
    END IF;
    
    IF tenant_subdomain_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain can only contain lowercase letters, numbers, and hyphens'
        );
    END IF;
    
    -- Validate subscription tier (now accepts starter, professional, enterprise)
    IF tenant_plan_param NOT IN ('starter', 'professional', 'enterprise') THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Invalid plan. Must be starter, professional, or enterprise'
        );
    END IF;
    
    -- Check if subdomain already exists
    IF EXISTS(SELECT 1 FROM public.tenants WHERE subdomain = tenant_subdomain_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain already exists'
        );
    END IF;
    
    -- Generate schema name
    schema_name := 'tenant_' || tenant_subdomain_param;
    
    -- Check if schema already exists (safety check)
    IF check_schema_exists(schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema already exists for this subdomain'
        );
    END IF;
    
    -- =========================================
    -- CREATE TENANT RECORD
    -- =========================================
    
    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        provisioning_status,
        settings,
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        tenant_plan_param,
        'active',
        'in_progress',
        JSON_BUILD_OBJECT(
            'company_size', company_size_param,
            'industry', industry_param,
            'provisioned_at', NOW(),
            'provisioned_by', owner_user_id_param,
            'timezone', 'UTC',
            'currency', 'USD'
        ),
        JSON_BUILD_OBJECT(
            'tickets', true,
            'teams', true,
            'reports', CASE WHEN tenant_plan_param IN ('professional', 'enterprise') THEN true ELSE false END,
            'api_access', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END,
            'ai_features', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END
        )
    ) RETURNING id INTO new_tenant_id;
    
    RAISE NOTICE 'Created tenant record: % with schema: %', new_tenant_id, schema_name;

    -- =========================================
    -- CLONE TEMPLATE SCHEMA TO TENANT SCHEMA
    -- =========================================
    
    BEGIN
        -- Call clone_schema to create the tenant's isolated schema
        clone_result := clone_schema('template', schema_name, true);
        
        IF NOT (clone_result->>'success')::boolean THEN
            -- Schema cloning failed - rollback tenant record
            DELETE FROM public.tenants WHERE id = new_tenant_id;
            
            -- Log the failure
            INSERT INTO public.audit_logs (
                user_id,
                action,
                table_name,
                changes,
                created_at
            ) VALUES (
                owner_user_id_param,
                'tenant_schema_creation_failed',
                'tenants',
                jsonb_build_object(
                    'tenant_name', tenant_name_param,
                    'subdomain', tenant_subdomain_param,
                    'schema_name', schema_name,
                    'error', clone_result->>'message'
                ),
                NOW()
            );
            
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to create tenant schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
        
        RAISE NOTICE 'Successfully cloned schema: % tables created', clone_result->>'tables_cloned';
        
    EXCEPTION WHEN OTHERS THEN
        -- Schema cloning threw an exception - rollback tenant record
        DELETE FROM public.tenants WHERE id = new_tenant_id;
        
        -- Update provisioning status to failed
        UPDATE public.tenants 
        SET provisioning_status = 'failed',
            provisioning_error = SQLERRM
        WHERE id = new_tenant_id;
        
        -- Log the failure
        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_schema_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'schema_name', schema_name,
                'error', SQLERRM
            ),
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create tenant schema: ' || SQLERRM
        );
    END;
    
    -- =========================================
    -- CREATE USER-TENANT MAPPING
    -- =========================================
    
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'support_manager',
        true,
        NOW(),
        NOW(),
        NOW()
    );
    
    -- =========================================
    -- UPDATE PROVISIONING STATUS TO COMPLETED
    -- =========================================
    
    UPDATE public.tenants 
    SET provisioning_status = 'completed'
    WHERE id = new_tenant_id;

    -- =========================================
    -- LOG SUCCESSFUL TENANT CREATION
    -- =========================================
    
    INSERT INTO public.audit_logs (
        user_id,
        tenant_id,
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'tenant_created',
        'tenants',
        new_tenant_id,
        jsonb_build_object(
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'subscription_tier', tenant_plan_param,
            'schema_name', schema_name,
            'owner_email', owner_email_param,
            'owner_name', owner_name_param,
            'company_size', company_size_param,
            'industry', industry_param,
            'tables_cloned', clone_result->>'tables_cloned',
            'schema_creation', 'success'
        ),
        NOW()
    );
    
    provisioning_end := NOW();
    
    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================
    
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', tenant_plan_param,
            'status', 'active',
            'provisioning_status', 'completed',
            'created_at', provisioning_start,
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'schema', JSON_BUILD_OBJECT(
            'name', schema_name,
            'tables_cloned', clone_result->>'tables_cloned',
            'seed_data_included', true
        ),
        'owner_mapping_created', true,
        'audit_logged', true
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        -- Cleanup on any unexpected error
        IF new_tenant_id IS NOT NULL THEN
            -- Try to clean up the tenant record
            DELETE FROM public.tenants WHERE id = new_tenant_id;
            
            -- Try to clean up the schema if it was created
            IF check_schema_exists(schema_name) THEN
                EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
            END IF;
        END IF;
        
        -- Log the error
        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_creation_failed',
            'tenants',
            jsonb_build_object(
                'error', SQLERRM,
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'owner_email', owner_email_param
            ),
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant provisioning failed: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION create_tenant_with_schema IS 'Creates a new tenant with complete provisioning including schema cloning, user mapping, and audit logging';

-- =====================================================
-- STEP 3: GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO authenticated;
GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO service_role;

-- =====================================================
-- STEP 4: CREATE INDEX FOR PROVISIONING STATUS
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_tenants_provisioning_status 
ON public.tenants(provisioning_status) 
WHERE provisioning_status IN ('pending', 'in_progress', 'failed');

-- =====================================================
-- STEP 5: VERIFICATION
-- =====================================================

DO $$
BEGIN
    -- Verify function exists
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'create_tenant_with_schema') THEN
        RAISE NOTICE '✓ create_tenant_with_schema function updated successfully';
    ELSE
        RAISE WARNING '✗ create_tenant_with_schema function not found';
    END IF;
    
    -- Verify provisioning_status column exists
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'provisioning_status'
    ) THEN
        RAISE NOTICE '✓ provisioning_status column exists';
    ELSE
        RAISE WARNING '✗ provisioning_status column not found';
    END IF;
    
    -- Verify clone_schema function exists (dependency)
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'clone_schema') THEN
        RAISE NOTICE '✓ clone_schema function exists (dependency satisfied)';
    ELSE
        RAISE WARNING '✗ clone_schema function not found - tenant provisioning will fail!';
    END IF;
    
    -- Verify template schema exists (dependency)
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE NOTICE '✓ template schema exists (dependency satisfied)';
    ELSE
        RAISE WARNING '✗ template schema not found - tenant provisioning will fail!';
    END IF;
    
    RAISE NOTICE '=== Tenant Provisioning Update Complete ===';
END $$;
