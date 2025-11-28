-- =====================================================
-- PHASE 2: LIST FUNCTIONS FOR CONSISTENCY
-- =====================================================
-- This migration adds list functions for tenant and invitation management
-- to ensure all API routes use database functions consistently
-- =====================================================

-- =====================================================
-- FUNCTION: List Tenants with Filtering and Pagination
-- =====================================================
-- Lists all tenants with optional filtering and pagination
-- Used by GET /api/admin/tenants

CREATE OR REPLACE FUNCTION list_tenants(
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 10,
    search_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    plan_param TEXT DEFAULT NULL,
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    offset_val INTEGER;
    total_count INTEGER;
    tenants_data JSON;
    result JSON;
BEGIN
    -- Calculate offset
    offset_val := (page_param - 1) * limit_param;
    
    -- Ensure limit is reasonable
    IF limit_param > 50 THEN
        limit_param := 50;
    END IF;
    
    -- Get total count with filters
    SELECT COUNT(*)::INTEGER INTO total_count
    FROM public.tenants t
    WHERE 
        (status_param IS NULL OR t.status = status_param)
        AND (plan_param IS NULL OR t.subscription_tier = plan_param)
        AND (search_param IS NULL OR search_param = '' OR 
             t.name ILIKE '%' || search_param || '%' OR 
             t.subdomain ILIKE '%' || search_param || '%');
    
    -- Get tenants with user counts
    SELECT JSON_AGG(tenant_row ORDER BY tenant_row.created_at DESC)
    INTO tenants_data
    FROM (
        SELECT 
            t.id,
            t.name,
            t.subdomain,
            t.subscription_tier,
            t.status,
            t.schema_name,
            t.created_at,
            t.updated_at,
            t.settings,
            t.features,
            t.deleted_at,
            COALESCE(
                (SELECT COUNT(*)::INTEGER 
                 FROM public.user_tenant_mapping utm 
                 WHERE utm.tenant_id = t.id AND utm.is_active = true),
                0
            ) as user_count
        FROM public.tenants t
        WHERE 
            (status_param IS NULL OR t.status = status_param)
            AND (plan_param IS NULL OR t.subscription_tier = plan_param)
            AND (search_param IS NULL OR search_param = '' OR 
                 t.name ILIKE '%' || search_param || '%' OR 
                 t.subdomain ILIKE '%' || search_param || '%')
        ORDER BY t.created_at DESC
        LIMIT limit_param
        OFFSET offset_val
    ) tenant_row;
    
    -- Build result
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenants', COALESCE(tenants_data, '[]'::json),
        'pagination', JSON_BUILD_OBJECT(
            'page', page_param,
            'limit', limit_param,
            'total', total_count,
            'totalPages', CEIL(total_count::FLOAT / limit_param)
        ),
        'filters', JSON_BUILD_OBJECT(
            'search', search_param,
            'status', status_param,
            'plan', plan_param
        )
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to list tenants: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION list_tenants IS 'Lists all tenants with filtering, pagination, and user counts';

-- =====================================================
-- FUNCTION: List Tenant Invitations
-- =====================================================
-- Lists invitations for a tenant with optional filtering
-- Used by GET /api/invitations

CREATE OR REPLACE FUNCTION list_tenant_invitations(
    tenant_id_param UUID,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 20,
    include_used BOOLEAN DEFAULT false,
    email_filter TEXT DEFAULT NULL,
    role_filter TEXT DEFAULT NULL,
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    offset_val INTEGER;
    total_count INTEGER;
    invitations_data JSON;
    result JSON;
BEGIN
    -- Calculate offset
    offset_val := (page_param - 1) * limit_param;
    
    -- Ensure limit is reasonable
    IF limit_param > 100 THEN
        limit_param := 100;
    END IF;
    
    -- Get total count with filters
    SELECT COUNT(*)::INTEGER INTO total_count
    FROM public.tenant_invitations ti
    WHERE 
        ti.tenant_id = tenant_id_param
        AND (include_used OR ti.used_at IS NULL)
        AND (email_filter IS NULL OR email_filter = '' OR ti.email ILIKE '%' || email_filter || '%')
        AND (role_filter IS NULL OR role_filter = '' OR ti.role = role_filter);
    
    -- Get invitations
    SELECT JSON_AGG(inv_row ORDER BY inv_row.created_at DESC)
    INTO invitations_data
    FROM (
        SELECT 
            ti.id,
            ti.email,
            ti.name,
            ti.role,
            ti.invitation_code,
            ti.expires_at,
            ti.used_at,
            ti.used_by,
            ti.invited_by,
            ti.message,
            ti.team_id,
            ti.created_at,
            ti.updated_at,
            CASE WHEN ti.used_at IS NOT NULL THEN true ELSE false END as is_used,
            CASE WHEN ti.expires_at < NOW() AND ti.used_at IS NULL THEN true ELSE false END as is_expired
        FROM public.tenant_invitations ti
        WHERE 
            ti.tenant_id = tenant_id_param
            AND (include_used OR ti.used_at IS NULL)
            AND (email_filter IS NULL OR email_filter = '' OR ti.email ILIKE '%' || email_filter || '%')
            AND (role_filter IS NULL OR role_filter = '' OR ti.role = role_filter)
        ORDER BY ti.created_at DESC
        LIMIT limit_param
        OFFSET offset_val
    ) inv_row;
    
    -- Build result
    result := JSON_BUILD_OBJECT(
        'success', true,
        'invitations', COALESCE(invitations_data, '[]'::json),
        'pagination', JSON_BUILD_OBJECT(
            'page', page_param,
            'limit', limit_param,
            'total', total_count,
            'totalPages', CEIL(total_count::FLOAT / limit_param),
            'hasMore', page_param < CEIL(total_count::FLOAT / limit_param)
        )
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to list invitations: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION list_tenant_invitations IS 'Lists tenant invitations with filtering and pagination';

-- =====================================================
-- FUNCTION: Cancel Invitations
-- =====================================================
-- Cancels (soft deletes) invitations by setting expires_at to now
-- Used by DELETE /api/invitations

CREATE OR REPLACE FUNCTION cancel_invitations(
    tenant_id_param UUID,
    invitation_ids UUID[],
    requesting_user_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    cancelled_count INTEGER := 0;
    cancelled_ids UUID[];
    inv_id UUID;
BEGIN
    -- Validate input
    IF invitation_ids IS NULL OR array_length(invitation_ids, 1) IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'No invitation IDs provided'
        );
    END IF;
    
    -- Cancel invitations (set expires_at to now for unused invitations)
    UPDATE public.tenant_invitations
    SET 
        expires_at = NOW(),
        updated_at = NOW()
    WHERE 
        tenant_id = tenant_id_param
        AND id = ANY(invitation_ids)
        AND used_at IS NULL
    RETURNING id INTO cancelled_ids;
    
    -- Get count of cancelled invitations
    SELECT COUNT(*)::INTEGER INTO cancelled_count
    FROM public.tenant_invitations
    WHERE 
        tenant_id = tenant_id_param
        AND id = ANY(invitation_ids)
        AND expires_at <= NOW()
        AND used_at IS NULL;
    
    -- Get the actual cancelled IDs
    SELECT ARRAY_AGG(id) INTO cancelled_ids
    FROM public.tenant_invitations
    WHERE 
        tenant_id = tenant_id_param
        AND id = ANY(invitation_ids)
        AND expires_at <= NOW()
        AND used_at IS NULL;
    
    -- Log the cancellation
    INSERT INTO public.audit_logs (
        user_id,
        tenant_id,
        action,
        table_name,
        changes,
        created_at
    ) VALUES (
        requesting_user_id,
        tenant_id_param,
        'invitations_cancelled',
        'tenant_invitations',
        JSON_BUILD_OBJECT(
            'cancelled_count', cancelled_count,
            'cancelled_ids', cancelled_ids,
            'requested_ids', invitation_ids,
            'cancelled_by', requesting_user_id,
            'cancelled_at', NOW()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', cancelled_count || ' invitation(s) cancelled successfully',
        'cancelledCount', cancelled_count,
        'cancelledIds', COALESCE(cancelled_ids, ARRAY[]::UUID[])
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to cancel invitations: ' || SQLERRM
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION cancel_invitations IS 'Cancels invitations by setting expires_at to now with audit logging';

-- =====================================================
-- FUNCTION: Get Pending Invitations Count
-- =====================================================
-- Gets count of pending invitations for a tenant
-- Used by GET /api/admin/tenants/[id] for pendingInvitations field

CREATE OR REPLACE FUNCTION get_pending_invitations_count(
    tenant_id_param UUID
) RETURNS INTEGER AS $$
DECLARE
    pending_count INTEGER;
BEGIN
    SELECT COUNT(*)::INTEGER INTO pending_count
    FROM public.tenant_invitations
    WHERE 
        tenant_id = tenant_id_param
        AND used_at IS NULL
        AND expires_at > NOW();
    
    RETURN COALESCE(pending_count, 0);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_pending_invitations_count IS 'Gets count of pending (unused, not expired) invitations for a tenant';

-- =====================================================
-- Grant Permissions
-- =====================================================

GRANT EXECUTE ON FUNCTION list_tenants TO authenticated;
GRANT EXECUTE ON FUNCTION list_tenant_invitations TO authenticated;
GRANT EXECUTE ON FUNCTION cancel_invitations TO authenticated;
GRANT EXECUTE ON FUNCTION get_pending_invitations_count TO authenticated;

-- =====================================================
-- Completion Notice
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '✅ List functions migration complete';
    RAISE NOTICE '   - list_tenants() for GET /api/admin/tenants';
    RAISE NOTICE '   - list_tenant_invitations() for GET /api/invitations';
    RAISE NOTICE '   - cancel_invitations() for DELETE /api/invitations';
    RAISE NOTICE '   - get_pending_invitations_count() for tenant details';
END $$;
