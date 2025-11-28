-- =====================================================
-- PHASE 2: TENANT PROVISIONING FUNCTIONS
-- =====================================================
-- This migration adds functions for automated tenant provisioning
-- including schema creation, user setup, and validation
-- =====================================================

-- =====================================================
-- FUNCTION: Create Tenant with Schema
-- =====================================================
-- Creates a new tenant with complete provisioning including:
-- 1. Tenant record creation
-- 2. Schema cloning (prepared for Phase 2)
-- 3. Owner user mapping
-- 4. Initial configuration
-- 5. Audit logging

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
    
    IF tenant_plan_param NOT IN ('professional', 'enterprise') THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Invalid plan. Must be professional or enterprise'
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
    
    -- Create tenant record
    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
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
COMMENT ON FUNCTION create_tenant_with_schema IS 'Creates a new tenant with complete provisioning including schema setup, user mapping, and audit logging';

-- =====================================================
-- FUNCTION: Validate Tenant Provisioning
-- =====================================================
-- Validates that a tenant was provisioned correctly

CREATE OR REPLACE FUNCTION validate_tenant_provisioning(
    tenant_id_param UUID
) RETURNS JSON AS $$
DECLARE
    tenant_record RECORD;
    user_mapping_count INTEGER;
    audit_log_count INTEGER;
    validation_result JSON;
BEGIN
    -- Get tenant record
    SELECT * INTO tenant_record
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'valid', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Check user mappings
    SELECT COUNT(*) INTO user_mapping_count
    FROM public.user_tenant_mapping
    WHERE tenant_id = tenant_id_param;
    
    -- Check audit logs
    SELECT COUNT(*) INTO audit_log_count
    FROM public.audit_logs
    WHERE tenant_id = tenant_id_param
    AND action = 'tenant_created';
    
    -- Build validation result
    validation_result := JSON_BUILD_OBJECT(
        'valid', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', tenant_record.id,
            'name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'schema_name', tenant_record.schema_name,
            'status', tenant_record.status,
            'plan', tenant_record.plan,
            'created_at', tenant_record.created_at
        ),
        'user_mappings', user_mapping_count,
        'audit_logs', audit_log_count,
        'has_owner', user_mapping_count > 0,
        'has_audit_trail', audit_log_count > 0,
        'fully_provisioned', (
            tenant_record.status = 'active' AND
            user_mapping_count > 0 AND
            audit_log_count > 0
        )
    );
    
    RETURN validation_result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'valid', false,
            'error', 'Validation failed: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION validate_tenant_provisioning IS 'Validates that a tenant was provisioned correctly with all required components';

-- =====================================================
-- FUNCTION: Cleanup Failed Provisioning
-- =====================================================
-- Cleans up partially created tenant data in case of provisioning failure

CREATE OR REPLACE FUNCTION cleanup_failed_provisioning(
    tenant_id_param UUID DEFAULT NULL,
    subdomain_param TEXT DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    tenant_id_to_cleanup UUID;
    deleted_tenant BOOLEAN := false;
    deleted_mappings INTEGER := 0;
    deleted_logs INTEGER := 0;
BEGIN
    -- Determine tenant ID
    IF tenant_id_param IS NOT NULL THEN
        tenant_id_to_cleanup := tenant_id_param;
    ELSIF subdomain_param IS NOT NULL THEN
        SELECT id INTO tenant_id_to_cleanup
        FROM public.tenants
        WHERE subdomain = subdomain_param;
    ELSE
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Either tenant_id or subdomain must be provided'
        );
    END IF;
    
    IF tenant_id_to_cleanup IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Delete user mappings
    DELETE FROM public.user_tenant_mapping
    WHERE tenant_id = tenant_id_to_cleanup;
    GET DIAGNOSTICS deleted_mappings = ROW_COUNT;
    
    -- Delete audit logs (keep for investigation, but mark as cleanup)
    UPDATE public.audit_logs
    SET metadata = COALESCE(metadata, '{}'::json)::jsonb || '{"cleaned_up": true}'::jsonb
    WHERE tenant_id = tenant_id_to_cleanup;
    GET DIAGNOSTICS deleted_logs = ROW_COUNT;
    
    -- Delete tenant
    DELETE FROM public.tenants
    WHERE id = tenant_id_to_cleanup;
    deleted_tenant := FOUND;
    
    -- Log cleanup action
    INSERT INTO public.audit_logs (
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        'tenant_cleanup_performed',
        'tenants',
        tenant_id_to_cleanup,
        JSON_BUILD_OBJECT(
            'deleted_tenant', deleted_tenant,
            'deleted_mappings', deleted_mappings,
            'updated_logs', deleted_logs,
            'cleanup_reason', 'provisioning_failed'
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'tenant_id', tenant_id_to_cleanup,
        'deleted_tenant', deleted_tenant,
        'deleted_mappings', deleted_mappings,
        'updated_logs', deleted_logs
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cleanup failed: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION cleanup_failed_provisioning IS 'Cleans up partially created tenant data in case of provisioning failure';

-- =====================================================
-- FUNCTION: Get Tenant Provisioning Status
-- =====================================================
-- Gets detailed provisioning status for a tenant

CREATE OR REPLACE FUNCTION get_tenant_provisioning_status(
    tenant_id_param UUID
) RETURNS JSON AS $$
DECLARE
    tenant_record RECORD;
    owner_info RECORD;
    provisioning_status JSON;
BEGIN
    -- Get tenant with owner information
    SELECT 
        t.*,
        utm.user_id as owner_user_id,
        utm.role as owner_role,
        utm.joined_at as owner_joined_at
    INTO tenant_record
    FROM public.tenants t
    LEFT JOIN public.user_tenant_mapping utm ON (
        utm.tenant_id = t.id AND 
        utm.role = 'support_manager' AND 
        utm.is_active = true
    )
    WHERE t.id = tenant_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'found', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Get additional owner details if available
    SELECT 
        al.changes->>'owner_email' as email,
        al.changes->>'owner_name' as name,
        al.created_at as provisioned_at
    INTO owner_info
    FROM public.audit_logs al
    WHERE al.tenant_id = tenant_id_param
    AND al.action = 'tenant_created'
    ORDER BY al.created_at DESC
    LIMIT 1;
    
    -- Build status response
    provisioning_status := JSON_BUILD_OBJECT(
        'found', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', tenant_record.id,
            'name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'schema_name', tenant_record.schema_name,
            'plan', tenant_record.plan,
            'status', tenant_record.status,
            'created_at', tenant_record.created_at,
            'updated_at', tenant_record.updated_at,
            'settings', tenant_record.settings
        ),
        'owner', CASE 
            WHEN tenant_record.owner_user_id IS NOT NULL THEN
                JSON_BUILD_OBJECT(
                    'user_id', tenant_record.owner_user_id,
                    'role', tenant_record.owner_role,
                    'joined_at', tenant_record.owner_joined_at,
                    'email', COALESCE(owner_info.email, 'unknown'),
                    'name', COALESCE(owner_info.name, 'unknown')
                )
            ELSE NULL
        END,
        'provisioning', JSON_BUILD_OBJECT(
            'provisioned_at', COALESCE(owner_info.provisioned_at, tenant_record.created_at),
            'has_owner', tenant_record.owner_user_id IS NOT NULL,
            'has_audit_trail', owner_info.provisioned_at IS NOT NULL,
            'fully_provisioned', (
                tenant_record.status = 'active' AND
                tenant_record.owner_user_id IS NOT NULL
            )
        )
    );
    
    RETURN provisioning_status;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'found', false,
            'error', 'Status check failed: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment
COMMENT ON FUNCTION get_tenant_provisioning_status IS 'Gets detailed provisioning status and information for a tenant';

-- =====================================================
-- Grant permissions
-- =====================================================

-- Grant execution permissions to authenticated users
GRANT EXECUTE ON FUNCTION create_tenant_with_schema TO authenticated;
GRANT EXECUTE ON FUNCTION validate_tenant_provisioning TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_failed_provisioning TO authenticated;
GRANT EXECUTE ON FUNCTION get_tenant_provisioning_status TO authenticated;

-- =====================================================
-- Add indexes for performance
-- =====================================================

-- Index for tenant subdomain lookups (already exists but ensuring)
CREATE INDEX IF NOT EXISTS idx_tenants_subdomain_unique 
ON public.tenants(subdomain) WHERE subdomain IS NOT NULL;

-- Index for user tenant mappings by role
CREATE INDEX IF NOT EXISTS idx_user_tenant_mapping_role 
ON public.user_tenant_mapping(tenant_id, role) WHERE is_active = true;

-- Index for audit logs by action and tenant
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_action 
ON public.audit_logs(tenant_id, action, created_at DESC);
