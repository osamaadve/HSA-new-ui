-- ============================================================
-- Migration: 20251224000003_add_get_user_by_id_rpc.sql
-- Purpose: Add RPC function to get user by ID including team_id
-- Used by agent queue to filter tickets by agent's team
-- ============================================================

-- Public wrapper for get_user_by_id
CREATE OR REPLACE FUNCTION public.get_user_by_id(
    p_tenant_id UUID,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    -- Get user from tenant schema
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', u.id,
            ''email'', u.email,
            ''full_name'', u.full_name,
            ''role'', u.role,
            ''team_id'', u.team_id,
            ''team_name'', t.name,
            ''is_active'', u.is_active
        )
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        WHERE u.id = $1
    ', v_schema_name, v_schema_name)
    INTO v_result
    USING p_user_id;

    -- Return result or null if not found
    RETURN COALESCE(v_result, jsonb_build_object('success', false, 'error', 'User not found'));
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_by_id(UUID, UUID) TO authenticated;

COMMENT ON FUNCTION public.get_user_by_id(UUID, UUID) IS 
'Returns user info including team_id for a given user in a tenant schema. Used by agent queue for team filtering.';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'MIGRATION COMPLETE: get_user_by_id RPC added';
    RAISE NOTICE '=============================================';
    RAISE NOTICE 'This function returns user info including team_id';
    RAISE NOTICE 'Used by /api/agent/queue for team-based filtering';
    RAISE NOTICE '=============================================';
END $$;
