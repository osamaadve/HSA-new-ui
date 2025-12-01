-- =====================================================
-- ADDITIONAL TENANT MANAGEMENT FUNCTIONS
-- =====================================================
-- Adds supplementary functions to existing tenant management
-- Complements: 20241128000004_tenant_management_functions.sql
-- =====================================================

-- =====================================================
-- Function: get_pending_invitations_count
-- Description: Count pending user invitations for a tenant
-- Used by: Tenant details API, dashboard metrics
-- =====================================================
CREATE OR REPLACE FUNCTION get_pending_invitations_count(
  tenant_id_param UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  invitation_count INTEGER;
BEGIN
  -- Count pending invitations (inactive mappings from last 7 days)
  SELECT COUNT(*)::INTEGER
  INTO invitation_count
  FROM public.user_tenant_mapping
  WHERE tenant_id = tenant_id_param
    AND is_active = false
    AND created_at > NOW() - INTERVAL '7 days';

  RETURN COALESCE(invitation_count, 0);
  
EXCEPTION
  WHEN OTHERS THEN
    -- Return 0 on error rather than failing
    RETURN 0;
END;
$$;

GRANT EXECUTE ON FUNCTION get_pending_invitations_count(UUID) TO authenticated;
COMMENT ON FUNCTION get_pending_invitations_count IS 'Count pending user invitations for a tenant within the last 7 days';

-- =====================================================
-- Function: restore_tenant
-- Description: Restore a soft-deleted tenant
-- Used by: Admin operations, tenant recovery
-- =====================================================
CREATE OR REPLACE FUNCTION restore_tenant(
  tenant_id_param UUID,
  requesting_user_id UUID DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  tenant_record RECORD;
BEGIN
  -- Check if tenant exists
  SELECT 
    id,
    name,
    subdomain,
    schema_name,
    status,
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

  -- Check if tenant is actually deleted
  IF tenant_record.status != 'deleted' THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Tenant is not in deleted status',
      'current_status', tenant_record.status
    );
  END IF;

  -- Restore tenant to active status
  UPDATE public.tenants
  SET
    status = 'active',
    deleted_at = NULL,
    updated_at = NOW()
  WHERE id = tenant_id_param;

  -- Create audit log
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
    'tenant_restored',
    'tenants',
    tenant_id_param,
    JSON_BUILD_OBJECT(
      'tenant_id', tenant_record.id,
      'tenant_name', tenant_record.name,
      'subdomain', tenant_record.subdomain,
      'old_status', 'deleted',
      'new_status', 'active',
      'old_deleted_at', tenant_record.deleted_at,
      'new_deleted_at', NULL,
      'restored_by', requesting_user_id,
      'restored_at', NOW()
    )::jsonb,
    NOW()
  );

  RETURN JSON_BUILD_OBJECT(
    'success', true,
    'message', 'Tenant restored successfully',
    'tenant', JSON_BUILD_OBJECT(
      'id', tenant_record.id,
      'name', tenant_record.name,
      'subdomain', tenant_record.subdomain,
      'status', 'active'
    )
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Failed to restore tenant: ' || SQLERRM
    );
END;
$$;

GRANT EXECUTE ON FUNCTION restore_tenant TO authenticated;
COMMENT ON FUNCTION restore_tenant IS 'Restore a soft-deleted tenant to active status with audit logging';

-- =====================================================
-- Function: get_tenant_stats
-- Description: Get aggregated statistics for a tenant
-- Used by: Dashboard, analytics
-- =====================================================
CREATE OR REPLACE FUNCTION get_tenant_stats(
  tenant_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  active_users INTEGER;
  pending_invites INTEGER;
  total_users INTEGER;
  result JSON;
BEGIN
  -- Get active user count
  SELECT COUNT(*)::INTEGER
  INTO active_users
  FROM public.user_tenant_mapping
  WHERE tenant_id = tenant_id_param
    AND is_active = true;

  -- Get pending invitations
  SELECT get_pending_invitations_count(tenant_id_param)
  INTO pending_invites;

  -- Total users (active + pending)
  total_users := active_users + pending_invites;

  result := JSON_BUILD_OBJECT(
    'success', true,
    'stats', JSON_BUILD_OBJECT(
      'active_users', COALESCE(active_users, 0),
      'pending_invitations', COALESCE(pending_invites, 0),
      'total_users', COALESCE(total_users, 0)
    )
  );

  RETURN result;

EXCEPTION
  WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Failed to get tenant stats: ' || SQLERRM
    );
END;
$$;

GRANT EXECUTE ON FUNCTION get_tenant_stats(UUID) TO authenticated;
COMMENT ON FUNCTION get_tenant_stats IS 'Get aggregated statistics for a tenant including user counts';
