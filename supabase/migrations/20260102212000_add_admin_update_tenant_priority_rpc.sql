-- =====================================================
-- MIGRATION: Add admin_update_tenant_priority RPC
-- =====================================================
-- Creates the update function for priority management
-- with support for all fields including resolution_time_hours
-- =====================================================

-- Drop existing function if exists (handle overloads)
DROP FUNCTION IF EXISTS public.admin_update_tenant_priority(UUID, UUID, JSON);
DROP FUNCTION IF EXISTS public.admin_update_tenant_priority(UUID, UUID, JSONB);

CREATE OR REPLACE FUNCTION public.admin_update_tenant_priority(
    tenant_id_param UUID,
    priority_id_param UUID,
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
    old_priority JSON;
    new_is_default BOOLEAN;
    current_default_id UUID;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Check if priority exists and get current data
    EXECUTE format('
        SELECT row_to_json(p.*) FROM %I.ticket_priorities p WHERE id = $1
    ', schema_name_var) INTO old_priority USING priority_id_param;
    
    IF old_priority IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority not found');
    END IF;
    
    -- Handle is_default flag - if setting this as default, clear existing default
    new_is_default := COALESCE((priority_data->>'is_default')::BOOLEAN, (old_priority->>'is_default')::BOOLEAN);
    
    IF new_is_default AND NOT (old_priority->>'is_default')::BOOLEAN THEN
        -- Clear existing default first
        EXECUTE format('
            UPDATE %I.ticket_priorities SET is_default = false WHERE is_default = true AND id != $1
        ', schema_name_var) USING priority_id_param;
    END IF;
    
    -- Update the priority
    EXECUTE format('
        UPDATE %I.ticket_priorities SET
            name = COALESCE($2, name),
            level = COALESCE($3, level),
            color = COALESCE($4, color),
            response_time_hours = COALESCE($5, response_time_hours),
            resolution_time_hours = COALESCE($6, resolution_time_hours),
            is_default = $7
        WHERE id = $1
        RETURNING row_to_json(ticket_priorities.*)
    ', schema_name_var)
    INTO result
    USING 
        priority_id_param,
        priority_data->>'name',
        (priority_data->>'level')::INTEGER,
        priority_data->>'color',
        (priority_data->>'response_time_hours')::INTEGER,
        (priority_data->>'resolution_time_hours')::INTEGER,
        new_is_default;
    
    -- Audit log
    BEGIN
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_update_tenant_priority',
            schema_name_var || '.ticket_priorities', priority_id_param,
            JSON_BUILD_OBJECT(
                'old', old_priority,
                'new', result,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'Audit log failed: %', SQLERRM;
    END;
    
    RETURN JSON_BUILD_OBJECT('success', true, 'priority', result);
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority name or level already exists');
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update priority: ' || SQLERRM);
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.admin_update_tenant_priority(UUID, UUID, JSON) TO authenticated;

-- Add comment
COMMENT ON FUNCTION public.admin_update_tenant_priority IS 
'Updates a priority in tenant schema. Supports all fields including resolution_time_hours. Handles default priority switching.';
