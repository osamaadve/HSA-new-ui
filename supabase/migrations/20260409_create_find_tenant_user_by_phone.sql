-- =====================================================
-- RPC: find_tenant_user_by_phone
-- =====================================================
-- Searches the tenant's schema users table for a matching phone number,
-- joining with user_tenant_mapping to return role and active status.
-- Used by tenant-otp-verify to find existing users logging in via phone OTP.
-- =====================================================

CREATE OR REPLACE FUNCTION public.find_tenant_user_by_phone(
    p_tenant_id UUID,
    p_phone TEXT
)
RETURNS TABLE(auth_user_id UUID, user_role VARCHAR, is_active BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
BEGIN
    -- Get tenant schema name
    SELECT t.schema_name INTO schema_name_var
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

    IF schema_name_var IS NULL THEN
        RETURN;
    END IF;

    -- Search tenant schema users table by phone, join with mapping for role
    RETURN QUERY EXECUTE format(
        'SELECT u.auth_user_id::UUID, m.role::VARCHAR, m.is_active::BOOLEAN
         FROM %I.users u
         JOIN public.user_tenant_mapping m
           ON m.user_id = u.auth_user_id
           AND m.tenant_id = $1
         WHERE u.phone = $2
         LIMIT 1',
        schema_name_var
    ) USING p_tenant_id, p_phone;
END;
$$;

-- Grant execute to service_role (used by API routes via admin client)
GRANT EXECUTE ON FUNCTION public.find_tenant_user_by_phone(UUID, TEXT) TO service_role;
