-- =====================================================
-- NOTIFICATION RPC FUNCTIONS FOR API ROUTES
-- =====================================================
-- These functions are called from API routes to access
-- tenant-specific notifications tables using dynamic SQL
-- Run this in Supabase SQL Editor
-- Date: 2024-12-12
-- =====================================================

-- =====================================================
-- FUNCTION: get_user_notifications
-- Gets paginated notifications for a user
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_user_notifications(
    p_tenant_id UUID,
    p_user_id UUID,
    p_limit INT DEFAULT 50,
    p_offset INT DEFAULT 0,
    p_unread_only BOOLEAN DEFAULT false
)
RETURNS TABLE (
    id UUID,
    user_id UUID,
    type VARCHAR(50),
    title VARCHAR(255),
    content TEXT,
    priority VARCHAR(20),
    is_read BOOLEAN,
    data JSONB,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    query TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;
    
    -- Get the schema user ID (users table has id, not auth_user_id directly)
    query := format('
        SELECT n.id, n.user_id, n.type, n.title, n.content, n.priority, n.is_read, n.data, n.created_at
        FROM %I.notifications n
        JOIN %I.users u ON n.user_id = u.id
        WHERE u.auth_user_id = $1
        %s
        ORDER BY n.created_at DESC
        LIMIT $2 OFFSET $3
    ', schema_name, schema_name, 
       CASE WHEN p_unread_only THEN 'AND n.is_read = false' ELSE '' END);
    
    RETURN QUERY EXECUTE query USING p_user_id, p_limit, p_offset;
END;
$$;

-- =====================================================
-- FUNCTION: get_unread_notification_count_for_user
-- Gets count of unread notifications
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_unread_notification_count_for_user(
    p_tenant_id UUID,
    p_user_id UUID
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    result INT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN 0;
    END IF;
    
    EXECUTE format('
        SELECT COUNT(*)::INT
        FROM %I.notifications n
        JOIN %I.users u ON n.user_id = u.id
        WHERE u.auth_user_id = $1 AND n.is_read = false
    ', schema_name, schema_name) INTO result USING p_user_id;
    
    RETURN COALESCE(result, 0);
END;
$$;

-- =====================================================
-- FUNCTION: mark_notification_read_for_user
-- Marks a single notification as read
-- =====================================================
CREATE OR REPLACE FUNCTION public.mark_notification_read_for_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_notification_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    affected_rows INT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN false;
    END IF;
    
    EXECUTE format('
        UPDATE %I.notifications n
        SET is_read = true
        FROM %I.users u
        WHERE n.id = $1 
        AND n.user_id = u.id 
        AND u.auth_user_id = $2
    ', schema_name, schema_name) USING p_notification_id, p_user_id;
    
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    RETURN affected_rows > 0;
END;
$$;

-- =====================================================
-- FUNCTION: mark_all_notifications_read_for_user
-- Marks all notifications as read for a user
-- =====================================================
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read_for_user(
    p_tenant_id UUID,
    p_user_id UUID
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    affected_rows INT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN 0;
    END IF;
    
    EXECUTE format('
        UPDATE %I.notifications n
        SET is_read = true
        FROM %I.users u
        WHERE n.user_id = u.id 
        AND u.auth_user_id = $1
        AND n.is_read = false
    ', schema_name, schema_name) USING p_user_id;
    
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    RETURN affected_rows;
END;
$$;

-- =====================================================
-- FUNCTION: delete_notification_for_user
-- Deletes a notification if owned by user
-- =====================================================
CREATE OR REPLACE FUNCTION public.delete_notification_for_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_notification_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    affected_rows INT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN false;
    END IF;
    
    EXECUTE format('
        DELETE FROM %I.notifications n
        USING %I.users u
        WHERE n.id = $1 
        AND n.user_id = u.id 
        AND u.auth_user_id = $2
    ', schema_name, schema_name) USING p_notification_id, p_user_id;
    
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    RETURN affected_rows > 0;
END;
$$;

-- =====================================================
-- FUNCTION: create_notification_for_user
-- Creates a notification for a user (for testing)
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_notification_for_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_type VARCHAR(50),
    p_title VARCHAR(255),
    p_content TEXT,
    p_priority VARCHAR(20) DEFAULT 'medium',
    p_data JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    schema_user_id UUID;
    new_id UUID;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;
    
    -- Get schema user id
    EXECUTE format('SELECT id FROM %I.users WHERE auth_user_id = $1', schema_name)
    INTO schema_user_id USING p_user_id;
    
    IF schema_user_id IS NULL THEN
        RAISE EXCEPTION 'User not found in tenant';
    END IF;
    
    -- Create notification
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', schema_name) INTO new_id 
    USING schema_user_id, p_type, p_title, p_content, p_priority, p_data;
    
    RETURN new_id;
END;
$$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================
GRANT EXECUTE ON FUNCTION public.get_user_notifications(UUID, UUID, INT, INT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count_for_user(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notification_read_for_user(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read_for_user(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_notification_for_user(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification_for_user(UUID, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_notifications(UUID, UUID, INT, INT, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count_for_user(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_notification_read_for_user(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read_for_user(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_notification_for_user(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_notification_for_user(UUID, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, JSONB) TO service_role;

-- =====================================================
-- FUNCTION: create_notification_by_schema_user
-- Creates notification using schema user ID (not auth user ID)
-- Used by lib/notifications.ts helper
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_notification_by_schema_user(
    p_tenant_id UUID,
    p_schema_user_id UUID,  -- This is the user.id from tenant's users table
    p_type VARCHAR(50),
    p_title VARCHAR(255),
    p_content TEXT,
    p_priority VARCHAR(20) DEFAULT 'medium',
    p_data JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    new_id UUID;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;
    
    -- Create notification directly using schema user id
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', schema_name) INTO new_id 
    USING p_schema_user_id, p_type, p_title, p_content, p_priority, p_data;
    
    RETURN new_id;
END;
$$;

-- =====================================================
-- FUNCTION: get_team_members_for_notification
-- Gets team members' schema user IDs for sending notifications
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_team_members_for_notification(
    p_tenant_id UUID,
    p_team_id UUID
)
RETURNS TABLE (id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN;
    END IF;
    
    RETURN QUERY EXECUTE format('
        SELECT u.id
        FROM %I.users u
        WHERE u.team_id = $1 
        AND u.is_active = true
        AND u.role IN (''support_agent'', ''support_manager'')
    ', schema_name) USING p_team_id;
END;
$$;

-- Additional grants
GRANT EXECUTE ON FUNCTION public.create_notification_by_schema_user(UUID, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification_by_schema_user(UUID, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_team_members_for_notification(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_team_members_for_notification(UUID, UUID) TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Notification RPC functions created successfully';
    RAISE NOTICE '  - get_user_notifications';
    RAISE NOTICE '  - get_unread_notification_count_for_user';
    RAISE NOTICE '  - mark_notification_read_for_user';
    RAISE NOTICE '  - mark_all_notifications_read_for_user';
    RAISE NOTICE '  - delete_notification_for_user';
    RAISE NOTICE '  - create_notification_for_user';
    RAISE NOTICE '  - create_notification_by_schema_user';
    RAISE NOTICE '  - get_team_members_for_notification';
END $$;
