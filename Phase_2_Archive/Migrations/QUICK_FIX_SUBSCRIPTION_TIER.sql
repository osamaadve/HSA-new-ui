-- Quick fix for subscription_tier constraint issue
-- Run this to fix the allowed values

DROP FUNCTION IF EXISTS create_tenant_with_schema CASCADE;

CREATE OR REPLACE FUNCTION create_tenant_with_schema(
    tenant_name_param TEXT,
    tenant_subdomain_param TEXT,
    owner_user_id_param UUID,
    owner_email_param TEXT,
    owner_name_param TEXT,
    tenant_plan_param TEXT DEFAULT 'professional',  -- Changed default to 'professional'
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
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant name must be at least 2 characters');
    END IF;
    
    IF tenant_subdomain_param IS NULL OR LENGTH(TRIM(tenant_subdomain_param)) < 3 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Subdomain must be at least 3 characters');
    END IF;
    
    IF tenant_subdomain_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Invalid subdomain format');
    END IF;
    
    -- Fix: Use only values that exist in Phase 1 (professional, enterprise)
    IF tenant_plan_param NOT IN ('professional', 'enterprise') THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Invalid plan. Must be professional or enterprise');
    END IF;
    
    -- Check if subdomain already exists
    IF EXISTS(SELECT 1 FROM public.tenants WHERE subdomain = tenant_subdomain_param) THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Subdomain already exists');
    END IF;
    
    -- Generate schema name
    schema_name := 'tenant_' || tenant_subdomain_param;
    
    -- Create tenant record with CORRECT subscription_tier values
    INSERT INTO public.tenants (
        id, 
        name, 
        subdomain, 
        schema_name, 
        subscription_tier,  -- Use professional or enterprise only
        status, 
        settings, 
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        tenant_plan_param,  -- Should be 'professional' or 'enterprise'
        'active',
        '{"timezone": "UTC", "currency": "USD"}',
        '{"tickets": true, "teams": true, "reports": true}'
    ) RETURNING id INTO new_tenant_id;
    
    -- Create user mapping
    INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active, joined_at, created_at, updated_at) 
    VALUES (owner_user_id_param, new_tenant_id, 'support_manager', true, NOW(), NOW(), NOW());
    
    -- Log creation
    INSERT INTO public.audit_logs (user_id, tenant_id, action, table_name, record_id, changes, created_at) 
    VALUES (owner_user_id_param, new_tenant_id, 'tenant_created', 'tenants', new_tenant_id, 
            ('{"tenant_name": "' || tenant_name_param || '", "subdomain": "' || tenant_subdomain_param || '", "subscription_tier": "' || tenant_plan_param || '"}')::jsonb, NOW());
    
    provisioning_end := NOW();
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', tenant_plan_param,
            'status', 'active',
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'owner_mapping_created', true,
        'audit_logged', true
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant provisioning failed: ' || SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO authenticated;
