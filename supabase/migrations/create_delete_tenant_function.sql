-- =====================================================
-- تحديث دالة delete_tenant
-- =====================================================

CREATE OR REPLACE FUNCTION public.delete_tenant(
    tenant_id_param UUID,
    force_delete BOOLEAN DEFAULT false,
    requesting_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
    
    -- Check if already deleted (archived)
    IF tenant_record.status = 'archived' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant is already deleted/archived'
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
    
    -- Perform soft delete (set to archived)
    UPDATE public.tenants
    SET
        status = 'archived',
        deleted_at = NOW(),
        updated_at = NOW()
    WHERE id = tenant_id_param;
    
    -- Log the deletion in audit_logs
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
            'tenant_deleted',
            'tenants',
            tenant_id_param,
            JSON_BUILD_OBJECT(
                'tenant_id', tenant_record.id,
                'tenant_name', tenant_record.name,
                'subdomain', tenant_record.subdomain,
                'schema_name', tenant_record.schema_name,
                'old_status', tenant_record.status,
                'new_status', 'archived',
                'user_count', COALESCE(user_count, 0),
                'force_delete', force_delete,
                'deleted_by', requesting_user_id,
                'deleted_at', NOW()
            )::jsonb,
            NOW()
        );
    END IF;
    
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
$$;
