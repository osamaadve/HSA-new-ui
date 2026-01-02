-- Migration: Update admin_create_tenant_priority to include resolution_time_hours
-- This migration updates the RPC function to insert resolution_time_hours when creating priorities

-- Drop existing function (handle multiple overloads)
DROP FUNCTION IF EXISTS public.admin_create_tenant_priority(UUID, JSON);
DROP FUNCTION IF EXISTS public.admin_create_tenant_priority(UUID, JSONB);

CREATE OR REPLACE FUNCTION public.admin_create_tenant_priority(
    tenant_id_param UUID,
    priority_data JSON
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_priority_id UUID;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF priority_data->>'name' IS NULL OR priority_data->>'name' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Name is required');
    END IF;
    
    IF priority_data->>'level' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Level is required');
    END IF;
    
    IF priority_data->>'response_time_hours' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Response time hours is required');
    END IF;
    
    IF priority_data->>'resolution_time_hours' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Resolution time hours is required');
    END IF;
    
    new_priority_id := gen_random_uuid();
    
    query := FORMAT('
        INSERT INTO %I.ticket_priorities (
            id, name, level, color, response_time_hours, resolution_time_hours, is_default
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_priorities.*)',
        schema_name_var,
        new_priority_id,
        priority_data->>'name',
        (priority_data->>'level')::INTEGER,
        COALESCE(priority_data->>'color', '#808080'),
        (priority_data->>'response_time_hours')::INTEGER,
        (priority_data->>'resolution_time_hours')::INTEGER,
        COALESCE((priority_data->>'is_default')::BOOLEAN, false)
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_create_tenant_priority',
        schema_name_var || '.ticket_priorities', new_priority_id,
        JSON_BUILD_OBJECT('created_priority', result, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'priority', result);
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority name or level already exists');
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create priority: ' || SQLERRM);
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.admin_create_tenant_priority(UUID, JSON) TO authenticated;

-- Add comment
COMMENT ON FUNCTION public.admin_create_tenant_priority IS 'Creates a new priority in tenant schema with dual SLA support (response_time_hours + resolution_time_hours)';
