-- =====================================================
-- PHASE 2: TENANT PROVISIONING FUNCTIONS (FIXED)
-- =====================================================
-- This replaces the previous migration that had incorrect column names
-- Run this to fix the tenant provisioning functions
-- =====================================================

-- Drop and recreate the function with correct column names
DROP FUNCTION IF EXISTS create_tenant_with_schema CASCADE;

CREATE OR REPLACE FUNCTION create_tenant_with_schema(
    tenant_name_param TEXT,
    tenant_subdomain_param TEXT,
    owner_user_id_param UUID,
    owner_email_param TEXT,
    owner_name_param TEXT,
    tenant_plan_param TEXT DEFAULT 'starter',
    company_size_param TEXT DEFAULT NULL,
    industry_param TEXT DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    new_tenant_id UUID;
    schema_name TEXT;
    provisioning_start TIMESTAMP;
    provisioning_end TIMESTAMP;
    result JSON;
BEGIN
    provisioning_start := NOW();
    
    -- Validate inputs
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
    
    -- Create tenant record (using correct Phase 1 column names)
    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,    -- NOT 'plan' - this is the correct Phase 1 column
        status,
        settings,
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        tenant_plan_param,
        'active',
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
            'api_access', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END
        )
    ) RETURNING id INTO new_tenant_id;
    
    -- Create user-tenant mapping for owner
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
    
    -- Log tenant creation in audit trail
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
        JSON_BUILD_OBJECT(
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'subscription_tier', tenant_plan_param,
            'schema_name', schema_name,
            'owner_email', owner_email_param,
            'owner_name', owner_name_param,
            'company_size', company_size_param,
            'industry', industry_param
        )::jsonb,
        NOW()
    );
    
    provisioning_end := NOW();
    
    -- Return success with tenant details
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', tenant_plan_param,
            'status', 'active',
            'created_at', provisioning_start,
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'owner_mapping_created', true,
        'audit_logged', true
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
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
            JSON_BUILD_OBJECT(
                'error', SQLERRM,
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'owner_email', owner_email_param
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant provisioning failed: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION create_tenant_with_schema IS 'Creates a new tenant with complete provisioning (fixed for Phase 1 compatibility)';

-- Grant permissions
GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO authenticated;
