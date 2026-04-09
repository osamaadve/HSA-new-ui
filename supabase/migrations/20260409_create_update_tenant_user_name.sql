-- ============================================================
-- Migration: Create update_tenant_user_name RPC
-- ============================================================
-- Updates a user's full_name in the tenant schema users table.
-- Called after phone OTP signup when the user provides their name.
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_tenant_user_name(
    p_user_id uuid,
    p_tenant_id uuid,
    p_full_name text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var text;
BEGIN
    -- Security: if called by authenticated user, must be updating own name
    IF auth.uid() IS NOT NULL AND auth.uid() != p_user_id THEN
        RAISE EXCEPTION 'Cannot update another user''s name';
    END IF;

    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = p_tenant_id;

    IF schema_name_var IS NULL THEN
        RAISE EXCEPTION 'Tenant not found';
    END IF;

    -- Update tenant schema users table
    EXECUTE FORMAT(
        'UPDATE %I.users SET full_name = $1 WHERE id = $2',
        schema_name_var
    ) USING p_full_name, p_user_id;
END;
$$;

-- Grant to service_role and authenticated
GRANT EXECUTE ON FUNCTION public.update_tenant_user_name(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_tenant_user_name(uuid, uuid, text) TO authenticated;
