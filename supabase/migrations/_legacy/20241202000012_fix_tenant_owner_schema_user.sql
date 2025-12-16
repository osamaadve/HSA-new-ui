-- =====================================================
-- FIX: Create Tenant Owner in Schema Users Table
-- =====================================================
-- Migration: 20241202000012_fix_tenant_owner_schema_user.sql
-- Purpose: Fix create_tenant_with_schema to also create the owner
--          user in the tenant's isolated schema users table
-- Issue: Owner was created in auth.users and public.user_tenant_mapping
--        but NOT in tenant_xyz.users table
-- =====================================================

-- Drop existing function
DROP FUNCTION IF EXISTS create_tenant_with_schema(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID);

-- =====================================================
-- RECREATE FUNCTION WITH OWNER USER CREATION
-- =====================================================

CREATE OR REPLACE FUNCTION create_tenant_with_schema(
    tenant_name_param TEXT,
    tenant_subdomain_param TEXT,
    owner_user_id_param UUID,
    owner_email_param TEXT,
    owner_name_param TEXT,
    tenant_plan_param TEXT DEFAULT 'professional',
    company_size_param TEXT DEFAULT NULL,
    industry_param TEXT DEFAULT NULL,
    template_id_param UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    new_tenant_id UUID;
    schema_name TEXT;
    provisioning_start TIMESTAMP;
    provisioning_end TIMESTAMP;
    clone_result JSONB;
    result JSON;
    template_record RECORD;
    effective_template_id UUID;
    owner_schema_user_id UUID;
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
    
    -- Validate subscription tier (accepts starter, professional, enterprise)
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
    
    -- =========================================
    -- RESOLVE TEMPLATE
    -- =========================================
    
    -- If template_id provided, use it; otherwise get default template
    IF template_id_param IS NOT NULL THEN
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE id = template_id_param AND is_active = true;
        
        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Template not found or inactive'
            );
        END IF;
        
        effective_template_id := template_id_param;
    ELSE
        -- Get default template
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE is_default = true AND is_active = true;
        
        IF NOT FOUND THEN
            -- Fallback to 'template' schema if no default configured
            SELECT * INTO template_record
            FROM public.tenant_templates
            WHERE schema_name = 'template' AND is_active = true;
            
            IF NOT FOUND THEN
                RETURN JSON_BUILD_OBJECT(
                    'success', false,
                    'error', 'No default template configured'
                );
            END IF;
        END IF;
        
        effective_template_id := template_record.id;
    END IF;
    
    -- Verify template schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Template schema "%s" does not exist', template_record.schema_name)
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
        template_id,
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
        effective_template_id,
        JSON_BUILD_OBJECT(
            'company_size', company_size_param,
            'industry', COALESCE(industry_param, template_record.industry),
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
    
    RAISE NOTICE 'Created tenant record: % with schema: % using template: %', 
        new_tenant_id, schema_name, template_record.name;

    -- =========================================
    -- CLONE TEMPLATE SCHEMA TO TENANT SCHEMA
    -- =========================================
    
    BEGIN
        -- Call clone_schema with template's schema and data tables
        clone_result := clone_schema(
            template_record.schema_name, 
            schema_name, 
            true,
            template_record.seed_data_tables
        );
        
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
                    'template_id', effective_template_id,
                    'template_name', template_record.name,
                    'error', clone_result->>'message'
                ),
                NOW()
            );
            
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to create tenant schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
        
        RAISE NOTICE 'Successfully cloned schema: % tables created, % data tables copied', 
            clone_result->>'tables_cloned', clone_result->>'data_tables_copied';
        
    EXCEPTION WHEN OTHERS THEN
        -- Schema cloning threw an exception - rollback tenant record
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
                'template_id', effective_template_id,
                'template_name', template_record.name,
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
    -- CREATE OWNER USER IN TENANT SCHEMA
    -- =========================================
    -- This is the FIX: Create the owner user record in the tenant's
    -- isolated schema users table (tenant_xyz.users)
    
    owner_schema_user_id := gen_random_uuid();
    
    BEGIN
        EXECUTE format('
            INSERT INTO %I.users (
                id,
                auth_user_id,
                email,
                full_name,
                role,
                is_active,
                created_at,
                updated_at
            ) VALUES (
                %L,
                %L,
                %L,
                %L,
                %L,
                true,
                NOW(),
                NOW()
            )',
            schema_name,
            owner_schema_user_id,
            owner_user_id_param,
            owner_email_param,
            COALESCE(owner_name_param, ''),
            'support_manager'
        );
        
        RAISE NOTICE 'Created owner user in schema %.users: id=%, email=%', 
            schema_name, owner_schema_user_id, owner_email_param;
            
    EXCEPTION WHEN OTHERS THEN
        -- Owner user creation failed - cleanup and return error
        DELETE FROM public.tenants WHERE id = new_tenant_id;
        
        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;
        
        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_owner_user_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'schema_name', schema_name,
                'owner_email', owner_email_param,
                'error', SQLERRM
            ),
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create owner user in tenant schema: ' || SQLERRM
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
            'template_id', effective_template_id,
            'template_name', template_record.name,
            'template_industry', template_record.industry,
            'owner_email', owner_email_param,
            'owner_name', owner_name_param,
            'owner_schema_user_id', owner_schema_user_id,
            'company_size', company_size_param,
            'industry', industry_param,
            'tables_cloned', clone_result->>'tables_cloned',
            'data_tables_copied', clone_result->>'data_tables_copied',
            'copied_tables', clone_result->'copied_tables',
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
        'template', JSON_BUILD_OBJECT(
            'id', effective_template_id,
            'name', template_record.name,
            'industry', template_record.industry
        ),
        'schema', JSON_BUILD_OBJECT(
            'name', schema_name,
            'tables_cloned', clone_result->>'tables_cloned',
            'data_tables_copied', clone_result->>'data_tables_copied',
            'copied_tables', clone_result->'copied_tables',
            'seed_data_included', true
        ),
        'owner', JSON_BUILD_OBJECT(
            'auth_user_id', owner_user_id_param,
            'schema_user_id', owner_schema_user_id,
            'email', owner_email_param,
            'name', owner_name_param,
            'role', 'support_manager'
        ),
        'owner_mapping_created', true,
        'owner_schema_user_created', true,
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
                'template_id', template_id_param,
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
COMMENT ON FUNCTION create_tenant_with_schema IS 'Creates a new tenant with complete provisioning including template-based schema cloning, owner user in schema, user mapping, and audit logging';

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO authenticated;
GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
BEGIN
    -- Verify function exists with new signature
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE p.proname = 'create_tenant_with_schema'
        AND n.nspname = 'public'
        AND p.pronargs = 9
    ) THEN
        RAISE NOTICE '✓ create_tenant_with_schema updated with owner schema user creation';
    ELSE
        RAISE WARNING '✗ create_tenant_with_schema update failed';
    END IF;
    
    RAISE NOTICE '=== Tenant Owner Schema User Fix Complete ===';
    RAISE NOTICE 'Tenant creation now creates owner in:';
    RAISE NOTICE '  1. Supabase Auth (auth.users)';
    RAISE NOTICE '  2. Tenant schema users table (tenant_xyz.users)';
    RAISE NOTICE '  3. User-tenant mapping (public.user_tenant_mapping)';
END $$;
