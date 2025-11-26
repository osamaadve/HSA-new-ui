-- =====================================================
-- HSA MULTI-TENANT USER MANAGEMENT SYSTEM
-- =====================================================
-- Database functions for comprehensive user management
-- across tenants with role-based access control
-- =====================================================

-- =====================================================
-- 1. FUNCTION TO GET ALL USERS FOR A TENANT
-- =====================================================

CREATE OR REPLACE FUNCTION get_tenant_users(
    tenant_id_param UUID,
    requesting_user_id UUID DEFAULT NULL,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 20,
    search_param TEXT DEFAULT NULL,
    role_filter TEXT DEFAULT NULL,
    status_filter TEXT DEFAULT NULL
) RETURNS TABLE(
    user_id UUID,
    auth_user_id UUID,
    email TEXT,
    name TEXT,
    tenant_role TEXT,
    status TEXT,
    avatar_url TEXT,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    total_count BIGINT
) AS $$
DECLARE
    offset_val INTEGER;
    requesting_user_role TEXT;
BEGIN
    -- Calculate offset
    offset_val := (page_param - 1) * limit_param;
    
    -- Get requesting user role for authorization
    IF requesting_user_id IS NOT NULL THEN
        SELECT utm.tenant_role INTO requesting_user_role
        FROM public.user_tenant_mappings utm
        WHERE utm.auth_user_id = requesting_user_id
        AND utm.tenant_id = tenant_id_param
        AND utm.is_active = true;
        
        -- Only managers and admins can view all users
        IF requesting_user_role NOT IN ('system_admin', 'support_manager') THEN
            RAISE EXCEPTION 'Insufficient permissions to view tenant users';
        END IF;
    END IF;

    RETURN QUERY
    WITH filtered_users AS (
        SELECT 
            u.id as user_id,
            utm.auth_user_id,
            u.email,
            u.name,
            utm.tenant_role,
            u.status,
            u.avatar_url,
            u.last_login,
            utm.created_at,
            COUNT(*) OVER() as total_count
        FROM user_tenant_mappings utm
        JOIN auth.users au ON utm.auth_user_id = au.id
        LEFT JOIN users u ON utm.user_id = u.id
        WHERE utm.tenant_id = tenant_id_param
        AND utm.is_active = true
        AND (search_param IS NULL OR (
            u.email ILIKE '%' || search_param || '%' OR
            u.name ILIKE '%' || search_param || '%'
        ))
        AND (role_filter IS NULL OR utm.tenant_role = role_filter)
        AND (status_filter IS NULL OR u.status = status_filter)
        ORDER BY utm.created_at DESC
        LIMIT limit_param OFFSET offset_val
    )
    SELECT * FROM filtered_users;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. FUNCTION TO UPDATE USER ROLE IN TENANT
-- =====================================================

CREATE OR REPLACE FUNCTION update_user_tenant_role(
    target_user_id UUID,
    tenant_id_param UUID,
    new_role TEXT,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    target_user_role TEXT;
    role_hierarchy INTEGER;
    target_role_hierarchy INTEGER;
    new_role_hierarchy INTEGER;
BEGIN
    -- Validate new role
    IF new_role NOT IN ('system_admin', 'support_manager', 'support_agent', 'customer') THEN
        RETURN QUERY SELECT false, 'Invalid role specified'::TEXT;
        RETURN;
    END IF;

    -- Get requesting user role
    SELECT utm.tenant_role INTO requesting_user_role
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = requesting_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Requesting user not found or not active in tenant'::TEXT;
        RETURN;
    END IF;

    -- Get target user current role
    SELECT utm.tenant_role INTO target_user_role
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = target_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Target user not found in tenant'::TEXT;
        RETURN;
    END IF;

    -- Role hierarchy validation
    SELECT CASE 
        WHEN requesting_user_role = 'system_admin' THEN 4
        WHEN requesting_user_role = 'support_manager' THEN 3
        WHEN requesting_user_role = 'support_agent' THEN 2
        WHEN requesting_user_role = 'customer' THEN 1
        ELSE 0
    END INTO role_hierarchy;

    SELECT CASE 
        WHEN target_user_role = 'system_admin' THEN 4
        WHEN target_user_role = 'support_manager' THEN 3
        WHEN target_user_role = 'support_agent' THEN 2
        WHEN target_user_role = 'customer' THEN 1
        ELSE 0
    END INTO target_role_hierarchy;

    SELECT CASE 
        WHEN new_role = 'system_admin' THEN 4
        WHEN new_role = 'support_manager' THEN 3
        WHEN new_role = 'support_agent' THEN 2
        WHEN new_role = 'customer' THEN 1
        ELSE 0
    END INTO new_role_hierarchy;

    -- Permission checks
    IF role_hierarchy <= target_role_hierarchy THEN
        RETURN QUERY SELECT false, 'Cannot modify user with equal or higher role'::TEXT;
        RETURN;
    END IF;

    IF role_hierarchy < new_role_hierarchy THEN
        RETURN QUERY SELECT false, 'Cannot assign role higher than your own'::TEXT;
        RETURN;
    END IF;

    -- Update the role
    UPDATE public.user_tenant_mappings 
    SET 
        tenant_role = new_role,
        updated_at = NOW()
    WHERE auth_user_id = target_user_id
    AND tenant_id = tenant_id_param
    AND is_active = true;

    -- Update JWT claims
    PERFORM set_user_tenant_mapping(target_user_id, tenant_id_param, new_role);

    -- Log the change
    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        changes
    ) VALUES (
        tenant_id_param,
        (SELECT schema_name FROM public.tenants WHERE id = tenant_id_param),
        'USER_ROLE_UPDATED',
        'user_tenant_mappings',
        requesting_user_id,
        jsonb_build_object(
            'target_user_id', target_user_id,
            'old_role', target_user_role,
            'new_role', new_role
        )
    );

    RETURN QUERY SELECT true, 'User role updated successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. FUNCTION TO DEACTIVATE USER IN TENANT
-- =====================================================

CREATE OR REPLACE FUNCTION deactivate_tenant_user(
    target_user_id UUID,
    tenant_id_param UUID,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    target_user_role TEXT;
BEGIN
    -- Get requesting user role
    SELECT utm.tenant_role INTO requesting_user_role
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = requesting_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    -- Only managers and admins can deactivate users
    IF requesting_user_role NOT IN ('system_admin', 'support_manager') THEN
        RETURN QUERY SELECT false, 'Insufficient permissions to deactivate users'::TEXT;
        RETURN;
    END IF;

    -- Get target user role
    SELECT utm.tenant_role INTO target_user_role
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = target_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Target user not found in tenant'::TEXT;
        RETURN;
    END IF;

    -- Cannot deactivate system admin unless requester is also system admin
    IF target_user_role = 'system_admin' AND requesting_user_role != 'system_admin' THEN
        RETURN QUERY SELECT false, 'Cannot deactivate system administrator'::TEXT;
        RETURN;
    END IF;

    -- Deactivate user in tenant
    UPDATE public.user_tenant_mappings 
    SET 
        is_active = false,
        updated_at = NOW()
    WHERE auth_user_id = target_user_id
    AND tenant_id = tenant_id_param;

    -- Invalidate user sessions for this tenant
    PERFORM invalidate_sessions(target_user_id, tenant_id_param);

    -- Log the change
    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        changes
    ) VALUES (
        tenant_id_param,
        (SELECT schema_name FROM public.tenants WHERE id = tenant_id_param),
        'USER_DEACTIVATED',
        'user_tenant_mappings',
        requesting_user_id,
        jsonb_build_object(
            'target_user_id', target_user_id,
            'user_role', target_user_role
        )
    );

    RETURN QUERY SELECT true, 'User deactivated successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. FUNCTION TO TRANSFER USER BETWEEN TENANTS
-- =====================================================

CREATE OR REPLACE FUNCTION transfer_user_between_tenants(
    target_user_id UUID,
    from_tenant_id UUID,
    to_tenant_id UUID,
    new_role TEXT,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    from_tenant_schema TEXT;
    to_tenant_schema TEXT;
BEGIN
    -- Only system admins can transfer users between tenants
    SELECT utm.tenant_role INTO requesting_user_role
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = requesting_user_id
    AND (utm.tenant_id = from_tenant_id OR utm.tenant_id = to_tenant_id)
    AND utm.is_active = true
    AND utm.tenant_role = 'system_admin'
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Only system administrators can transfer users between tenants'::TEXT;
        RETURN;
    END IF;

    -- Validate tenants exist
    SELECT schema_name INTO from_tenant_schema FROM public.tenants WHERE id = from_tenant_id AND status = 'active';
    SELECT schema_name INTO to_tenant_schema FROM public.tenants WHERE id = to_tenant_id AND status = 'active';

    IF from_tenant_schema IS NULL OR to_tenant_schema IS NULL THEN
        RETURN QUERY SELECT false, 'One or both tenants not found or inactive'::TEXT;
        RETURN;
    END IF;

    -- Deactivate user in source tenant
    UPDATE public.user_tenant_mappings 
    SET 
        is_active = false,
        updated_at = NOW()
    WHERE auth_user_id = target_user_id
    AND tenant_id = from_tenant_id;

    -- Create user mapping in destination tenant
    INSERT INTO public.user_tenant_mappings (
        auth_user_id,
        tenant_id,
        user_id,
        tenant_role,
        is_active
    ) VALUES (
        target_user_id,
        to_tenant_id,
        gen_random_uuid(),
        new_role,
        true
    ) ON CONFLICT (auth_user_id, tenant_id) DO UPDATE SET
        tenant_role = EXCLUDED.tenant_role,
        is_active = true,
        updated_at = NOW();

    -- Update JWT claims for new tenant
    PERFORM set_user_tenant_mapping(target_user_id, to_tenant_id, new_role);

    -- Invalidate all sessions for this user
    PERFORM invalidate_sessions(target_user_id);

    -- Log the transfer
    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        changes
    ) VALUES (
        from_tenant_id,
        from_tenant_schema,
        'USER_TRANSFERRED_OUT',
        'user_tenant_mappings',
        requesting_user_id,
        jsonb_build_object(
            'target_user_id', target_user_id,
            'to_tenant_id', to_tenant_id,
            'new_role', new_role
        )
    );

    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        changes
    ) VALUES (
        to_tenant_id,
        to_tenant_schema,
        'USER_TRANSFERRED_IN',
        'user_tenant_mappings',
        requesting_user_id,
        jsonb_build_object(
            'target_user_id', target_user_id,
            'from_tenant_id', from_tenant_id,
            'new_role', new_role
        )
    );

    RETURN QUERY SELECT true, 'User transferred successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. FUNCTION FOR BULK USER INVITATIONS
-- =====================================================

CREATE OR REPLACE FUNCTION create_bulk_tenant_invitations(
    tenant_id_param UUID,
    user_emails TEXT[],
    user_role TEXT,
    invited_by_param UUID,
    expires_in_hours INTEGER DEFAULT 168
) RETURNS TABLE(
    success BOOLEAN,
    created_count INTEGER,
    failed_count INTEGER,
    invitation_codes TEXT[],
    failed_emails TEXT[],
    message TEXT
) AS $$
DECLARE
    email_item TEXT;
    invitation_result RECORD;
    created_invitations INTEGER := 0;
    failed_invitations INTEGER := 0;
    codes_array TEXT[] := '{}';
    failed_array TEXT[] := '{}';
BEGIN
    -- Validate requesting user permissions
    IF NOT EXISTS (
        SELECT 1 FROM public.user_tenant_mappings utm
        WHERE utm.auth_user_id = invited_by_param
        AND utm.tenant_id = tenant_id_param
        AND utm.tenant_role IN ('system_admin', 'support_manager')
        AND utm.is_active = true
    ) THEN
        RETURN QUERY SELECT false, 0, array_length(user_emails, 1), '{}'::TEXT[], user_emails, 'Insufficient permissions to create invitations'::TEXT;
        RETURN;
    END IF;

    -- Process each email
    FOREACH email_item IN ARRAY user_emails
    LOOP
        BEGIN
            -- Try to create invitation for each email
            SELECT * INTO invitation_result
            FROM create_tenant_invitation(
                tenant_id_param,
                email_item,
                user_role,
                invited_by_param,
                expires_in_hours
            );

            IF invitation_result.success THEN
                created_invitations := created_invitations + 1;
                codes_array := array_append(codes_array, invitation_result.invitation_code);
            ELSE
                failed_invitations := failed_invitations + 1;
                failed_array := array_append(failed_array, email_item);
            END IF;

        EXCEPTION WHEN OTHERS THEN
            failed_invitations := failed_invitations + 1;
            failed_array := array_append(failed_array, email_item);
        END;
    END LOOP;

    RETURN QUERY SELECT 
        true,
        created_invitations,
        failed_invitations,
        codes_array,
        failed_array,
        format('Created %s invitations, %s failed', created_invitations, failed_invitations);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. FUNCTION TO GET USER MANAGEMENT STATISTICS
-- =====================================================

CREATE OR REPLACE FUNCTION get_tenant_user_statistics(
    tenant_id_param UUID,
    requesting_user_id UUID DEFAULT NULL
) RETURNS TABLE(
    total_users BIGINT,
    active_users BIGINT,
    inactive_users BIGINT,
    users_by_role JSONB,
    recent_registrations BIGINT,
    pending_invitations BIGINT
) AS $$
BEGIN
    -- Authorization check
    IF requesting_user_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.user_tenant_mappings utm
            WHERE utm.auth_user_id = requesting_user_id
            AND utm.tenant_id = tenant_id_param
            AND utm.tenant_role IN ('system_admin', 'support_manager')
            AND utm.is_active = true
        ) THEN
            RAISE EXCEPTION 'Insufficient permissions to view user statistics';
        END IF;
    END IF;

    RETURN QUERY
    WITH user_stats AS (
        SELECT 
            COUNT(*) as total_count,
            COUNT(*) FILTER (WHERE utm.is_active = true) as active_count,
            COUNT(*) FILTER (WHERE utm.is_active = false) as inactive_count,
            COUNT(*) FILTER (WHERE utm.created_at >= NOW() - INTERVAL '7 days' AND utm.is_active = true) as recent_count
        FROM public.user_tenant_mappings utm
        WHERE utm.tenant_id = tenant_id_param
    ),
    role_stats AS (
        SELECT jsonb_object_agg(
            utm.tenant_role,
            COUNT(*)
        ) as roles_breakdown
        FROM public.user_tenant_mappings utm
        WHERE utm.tenant_id = tenant_id_param
        AND utm.is_active = true
        GROUP BY utm.tenant_role
    ),
    invitation_stats AS (
        SELECT COUNT(*) as pending_count
        FROM public.tenant_invitations ti
        WHERE ti.tenant_id = tenant_id_param
        AND ti.used_at IS NULL
        AND ti.expires_at > NOW()
    )
    SELECT 
        us.total_count,
        us.active_count,
        us.inactive_count,
        COALESCE(rs.roles_breakdown, '{}'::jsonb),
        us.recent_count,
        is_stats.pending_count
    FROM user_stats us
    CROSS JOIN role_stats rs
    CROSS JOIN invitation_stats is_stats;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- GRANTS AND PERMISSIONS
-- =====================================================

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION get_tenant_users(UUID, UUID, INTEGER, INTEGER, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION update_user_tenant_role(UUID, UUID, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION deactivate_tenant_user(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_tenant_user_statistics(UUID, UUID) TO authenticated;

-- Grant service role permissions for admin operations
GRANT EXECUTE ON FUNCTION transfer_user_between_tenants(UUID, UUID, UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION create_bulk_tenant_invitations(UUID, TEXT[], TEXT, UUID, INTEGER) TO service_role;

-- =====================================================
-- VALIDATION FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION test_user_management_implementation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
BEGIN
    -- Test 1: Verify functions exist
    RETURN QUERY SELECT 
        'Functions Created'::TEXT,
        (
            SELECT COUNT(*) = 6
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname IN (
                'get_tenant_users',
                'update_user_tenant_role',
                'deactivate_tenant_user',
                'transfer_user_between_tenants',
                'create_bulk_tenant_invitations',
                'get_tenant_user_statistics'
            )
        ),
        'All user management functions created successfully'::TEXT;

    -- Test 2: Verify permissions are set
    RETURN QUERY SELECT 
        'Permissions Set'::TEXT,
        (
            SELECT COUNT(*) >= 4
            FROM information_schema.routine_privileges 
            WHERE routine_schema = 'public'
            AND grantee IN ('authenticated', 'service_role')
            AND routine_name LIKE '%user%'
        ),
        'User management function permissions configured'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Run validation
SELECT * FROM test_user_management_implementation();
