-- =====================================================
-- PHASE 2: TENANT MANAGEMENT FUNCTIONS
-- =====================================================
-- This migration adds functions for tenant management operations:
-- 1. Get tenant by ID with full details
-- 2. Update tenant information
-- 3. Delete/deactivate tenant (soft delete)
-- =====================================================

-- =====================================================
-- STEP 1: ADD MISSING COLUMNS TO TENANTS TABLE
-- =====================================================

-- Add deleted_at column if it doesn't exist (for soft delete tracking)
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND column_name = 'deleted_at'
    ) THEN
        ALTER TABLE public.tenants ADD COLUMN deleted_at TIMESTAMPTZ;
        COMMENT ON COLUMN public.tenants.deleted_at IS 'Timestamp when tenant was soft deleted';
    END IF;
END $$;

-- =====================================================
-- STEP 2: CREATE TENANT MANAGEMENT FUNCTIONS
-- =====================================================

-- =====================================================
-- FUNCTION: Get Tenant By ID
-- =====================================================
-- Retrieves detailed information about a specific tenant including:
-- 1. Complete tenant details
-- 2. User count aggregation
-- 3. Settings and features
-- 4. Audit trail information

CREATE OR REPLACE FUNCTION get_tenant_by_id(
    tenant_id_param UUID,
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    tenant_record RECORD;
    user_count INTEGER;
    result JSON;
BEGIN
    -- Get tenant details
    SELECT 
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        settings,
        features,
        created_at,
        updated_at,
        deleted_at
    INTO tenant_record
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Get user count for this tenant
    SELECT COUNT(*)::INTEGER
    INTO user_count
    FROM public.user_tenant_mapping
    WHERE tenant_id = tenant_id_param
    AND is_active = true;
    
    -- Build response
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', tenant_record.id,
            'name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'schema_name', tenant_record.schema_name,
            'subscription_tier', tenant_record.subscription_tier,
            'status', tenant_record.status,
            'settings', tenant_record.settings,
            'features', tenant_record.features,
            'created_at', tenant_record.created_at,
            'updated_at', tenant_record.updated_at,
            'deleted_at', tenant_record.deleted_at,
            'user_count', COALESCE(user_count, 0)
        )
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to retrieve tenant: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_tenant_by_id IS 'Retrieves detailed information about a specific tenant by ID';

-- =====================================================
-- FUNCTION: Update Tenant
-- =====================================================
-- Updates tenant information with validation and audit logging
-- Supports partial updates - only provided fields are updated

CREATE OR REPLACE FUNCTION update_tenant(
    tenant_id_param UUID,
    name_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    subscription_tier_param TEXT DEFAULT NULL,
    settings_param JSONB DEFAULT NULL,
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    tenant_record RECORD;
    old_values JSONB;
    new_values JSONB := '{}'::jsonb;
    changes_made BOOLEAN := false;
BEGIN
    -- Check if tenant exists and get current values
    SELECT *
    INTO tenant_record
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Store old values for audit
    old_values := JSON_BUILD_OBJECT(
        'name', tenant_record.name,
        'status', tenant_record.status,
        'subscription_tier', tenant_record.subscription_tier,
        'settings', tenant_record.settings
    )::jsonb;
    
    -- Validate and update name if provided
    IF name_param IS NOT NULL THEN
        IF LENGTH(TRIM(name_param)) < 2 THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Tenant name must be at least 2 characters'
            );
        END IF;
        new_values := new_values || JSON_BUILD_OBJECT('name', TRIM(name_param))::jsonb;
        changes_made := true;
    END IF;
    
    -- Validate and update status if provided
    IF status_param IS NOT NULL THEN
        IF status_param NOT IN ('active', 'suspended', 'inactive', 'deleted') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Invalid status. Must be: active, suspended, inactive, or deleted'
            );
        END IF;
        new_values := new_values || JSON_BUILD_OBJECT('status', status_param)::jsonb;
        changes_made := true;
    END IF;
    
    -- Validate and update subscription tier if provided
    IF subscription_tier_param IS NOT NULL THEN
        IF subscription_tier_param NOT IN ('starter', 'professional', 'enterprise') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Invalid subscription tier. Must be: starter, professional, or enterprise'
            );
        END IF;
        new_values := new_values || JSON_BUILD_OBJECT('subscription_tier', subscription_tier_param)::jsonb;
        changes_made := true;
    END IF;
    
    -- Update settings if provided (merge with existing)
    IF settings_param IS NOT NULL THEN
        new_values := new_values || JSON_BUILD_OBJECT(
            'settings', 
            COALESCE(tenant_record.settings::jsonb, '{}'::jsonb) || settings_param
        )::jsonb;
        changes_made := true;
    END IF;
    
    -- If no changes, return early
    IF NOT changes_made THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'No changes provided'
        );
    END IF;
    
    -- Perform the update
    UPDATE public.tenants
    SET
        name = COALESCE((new_values->>'name')::text, name),
        status = COALESCE((new_values->>'status')::text, status),
        subscription_tier = COALESCE((new_values->>'subscription_tier')::text, subscription_tier),
        settings = COALESCE((new_values->'settings')::json, settings),
        updated_at = NOW()
    WHERE id = tenant_id_param;
    
    -- Log the update in audit_logs
    INSERT INTO public.audit_logs (
        user_id,
        tenant_id,
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        requesting_user_id,
        tenant_id_param,
        'tenant_updated',
        'tenants',
        tenant_id_param,
        JSON_BUILD_OBJECT(
            'old', old_values,
            'new', new_values,
            'updated_by', requesting_user_id,
            'updated_at', NOW()
        )::jsonb,
        NOW()
    );
    
    -- Get updated tenant data
    SELECT 
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        settings,
        created_at,
        updated_at
    INTO tenant_record
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', 'Tenant updated successfully',
        'tenant', JSON_BUILD_OBJECT(
            'id', tenant_record.id,
            'name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'schema_name', tenant_record.schema_name,
            'subscription_tier', tenant_record.subscription_tier,
            'status', tenant_record.status,
            'settings', tenant_record.settings,
            'created_at', tenant_record.created_at,
            'updated_at', tenant_record.updated_at
        )
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to update tenant: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION update_tenant IS 'Updates tenant information with validation and audit logging';

-- =====================================================
-- FUNCTION: Delete Tenant (Soft Delete)
-- =====================================================
-- Marks a tenant as deleted (soft delete) with safety checks
-- Does not actually drop the schema or remove data
-- Force delete allows deletion of active tenants

-- Drop old delete_tenant function if it exists (from archived migrations)
DROP FUNCTION IF EXISTS delete_tenant(UUID);

CREATE OR REPLACE FUNCTION delete_tenant(
    tenant_id_param UUID,
    force_delete BOOLEAN DEFAULT false,
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    tenant_record RECORD;
    user_count INTEGER;
BEGIN
    -- Check if tenant exists
    SELECT 
        id,
        name,
        subdomain,
        schema_name,
        status
    INTO tenant_record
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Check if already deleted
    IF tenant_record.status = 'deleted' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant is already deleted'
        );
    END IF;
    
    -- Safety check: prevent deletion of active tenants without force flag
    IF tenant_record.status = 'active' AND NOT force_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete active tenant. Suspend it first or use force_delete flag.',
            'tenant', JSON_BUILD_OBJECT(
                'id', tenant_record.id,
                'name', tenant_record.name,
                'status', tenant_record.status
            )
        );
    END IF;
    
    -- Get user count for logging
    SELECT COUNT(*)::INTEGER
    INTO user_count
    FROM public.user_tenant_mapping
    WHERE tenant_id = tenant_id_param
    AND is_active = true;
    
    -- Perform soft delete
    UPDATE public.tenants
    SET
        status = 'deleted',
        deleted_at = NOW(),
        updated_at = NOW()
    WHERE id = tenant_id_param;
    
    -- Log the deletion in audit_logs
    INSERT INTO public.audit_logs (
        user_id,
        tenant_id,
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        requesting_user_id,
        tenant_id_param,
        'tenant_deleted',
        'tenants',
        tenant_id_param,
        JSON_BUILD_OBJECT(
            'tenant_id', tenant_record.id,
            'tenant_name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'schema_name', tenant_record.schema_name,
            'old_status', tenant_record.status,
            'new_status', 'deleted',
            'user_count', COALESCE(user_count, 0),
            'force_delete', force_delete,
            'deleted_by', requesting_user_id,
            'deleted_at', NOW()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', 'Tenant deleted successfully',
        'details', JSON_BUILD_OBJECT(
            'tenant_id', tenant_record.id,
            'name', tenant_record.name,
            'subdomain', tenant_record.subdomain,
            'users_affected', COALESCE(user_count, 0)
        )
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to delete tenant: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION delete_tenant IS 'Soft deletes a tenant with safety checks and audit logging';

-- =====================================================
-- Grant Permissions
-- =====================================================

-- Grant execution permissions to authenticated users
-- Note: Application-level authorization should still be enforced
GRANT EXECUTE ON FUNCTION get_tenant_by_id TO authenticated;
GRANT EXECUTE ON FUNCTION update_tenant TO authenticated;
GRANT EXECUTE ON FUNCTION delete_tenant TO authenticated;

-- =====================================================
-- Add Additional Indexes for Performance
-- =====================================================

-- Index for deleted tenants (for cleanup jobs)
CREATE INDEX IF NOT EXISTS idx_tenants_deleted 
ON public.tenants(deleted_at) 
WHERE deleted_at IS NOT NULL;

-- Index for tenant status filtering
CREATE INDEX IF NOT EXISTS idx_tenants_status 
ON public.tenants(status) 
WHERE status IS NOT NULL;

-- Index for subscription tier filtering
CREATE INDEX IF NOT EXISTS idx_tenants_subscription_tier 
ON public.tenants(subscription_tier) 
WHERE subscription_tier IS NOT NULL;
