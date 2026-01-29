-- =====================================================
-- تحديث دالة update_tenant
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_tenant(
    tenant_id_param UUID,
    name_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    subscription_tier_param TEXT DEFAULT NULL,
    settings_param JSONB DEFAULT NULL,
    requesting_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
        
        -- Only mark as changed if different
        IF tenant_record.name IS DISTINCT FROM TRIM(name_param) THEN
            new_values := new_values || JSON_BUILD_OBJECT('name', TRIM(name_param))::jsonb;
            changes_made := true;
        END IF;
    END IF;
    
    -- Validate and update status if provided
    IF status_param IS NOT NULL THEN
        IF status_param NOT IN ('active', 'suspended', 'archived') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Invalid status. Must be: active, suspended, or archived'
            );
        END IF;
        
        IF tenant_record.status IS DISTINCT FROM status_param THEN
            new_values := new_values || JSON_BUILD_OBJECT('status', status_param)::jsonb;
            changes_made := true;
        END IF;
    END IF;
    
    -- Validate and update subscription tier if provided
    IF subscription_tier_param IS NOT NULL THEN
        IF subscription_tier_param NOT IN ('starter', 'professional', 'enterprise') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Invalid subscription tier. Must be: starter, professional, or enterprise'
            );
        END IF;
        
        IF tenant_record.subscription_tier IS DISTINCT FROM subscription_tier_param THEN
            new_values := new_values || JSON_BUILD_OBJECT('subscription_tier', subscription_tier_param)::jsonb;
            changes_made := true;
        END IF;
    END IF;
    
    -- Update settings if provided (merge with existing)
    IF settings_param IS NOT NULL THEN
        -- Check if settings are actually different
        IF tenant_record.settings::jsonb IS DISTINCT FROM (COALESCE(tenant_record.settings::jsonb, '{}'::jsonb) || settings_param) THEN
            new_values := new_values || JSON_BUILD_OBJECT(
                'settings', 
                COALESCE(tenant_record.settings::jsonb, '{}'::jsonb) || settings_param
            )::jsonb;
            changes_made := true;
        END IF;
    END IF;
    
    -- If no changes, return success but with message
    IF NOT changes_made THEN
        RETURN JSON_BUILD_OBJECT(
            'success', true,
            'message', 'No changes detected',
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
    END IF;
    
    -- Perform the update
    UPDATE public.tenants
    SET
        name = COALESCE((new_values->>'name')::text, name),
        status = COALESCE((new_values->>'status')::text, status),
        subscription_tier = COALESCE((new_values->>'subscription_tier')::text, subscription_tier),
        settings = COALESCE((new_values->'settings')::jsonb, settings),
        updated_at = NOW()
    WHERE id = tenant_id_param;
    
    -- Log the update in audit_logs
    IF requesting_user_id IS NOT NULL THEN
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
    END IF;
    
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
$$;
