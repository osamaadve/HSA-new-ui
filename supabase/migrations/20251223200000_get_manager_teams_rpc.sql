-- ============================================================
-- Migration: 20251223200000_get_manager_teams_rpc.sql
-- Purpose: Create RPC function to get teams managed by current user
-- Uses auth.uid() internally to resolve tenant user ID
-- ============================================================

-- ============================================================
-- PART 1: Helper function to create RPC for a schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_get_my_managed_teams_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- ========================================================
    -- get_my_managed_teams: Get teams managed by current user
    -- ========================================================
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_my_managed_teams()
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_teams JSONB;
            v_total INTEGER;
        BEGIN
            -- Get current user from auth.uid()
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object(
                    'success', false, 
                    'error', 'User not found'
                );
            END IF;

            -- Only managers and admins can call this
            IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object(
                    'success', false, 
                    'error', 'Insufficient permissions'
                );
            END IF;

            -- Get teams where user is the manager
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'name', t.name,
                    'description', t.description,
                    'manager_id', t.manager_id,
                    'manager_name', u.full_name,
                    'settings', t.settings,
                    'escalation_settings', t.escalation_settings,
                    'is_active', t.is_active,
                    'created_at', t.created_at,
                    'updated_at', t.updated_at,
                    'agent_count', (
                        SELECT COUNT(*) FROM %I.users a 
                        WHERE a.team_id = t.id 
                          AND a.role = 'support_agent' 
                          AND a.is_active = true
                    )
                ) ORDER BY t.name
            )
            INTO v_teams
            FROM %I.teams t
            LEFT JOIN %I.users u ON t.manager_id = u.id
            WHERE t.manager_id = v_user_id
              AND t.is_active = true;

            -- Get count
            SELECT COUNT(*) INTO v_total
            FROM %I.teams
            WHERE manager_id = v_user_id
              AND is_active = true;

            RETURN jsonb_build_object(
                'success', true,
                'teams', COALESCE(v_teams, '[]'::jsonb),
                'total', v_total,
                'user_id', v_user_id
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute permission
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_my_managed_teams() TO authenticated', schema_name);

END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Create PUBLIC wrapper function (for PostgREST access)
-- This function routes to the correct tenant schema
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_my_managed_teams(tenant_id_param UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    -- Call the tenant-specific function
    EXECUTE format('SELECT %I.get_my_managed_teams()', v_schema_name)
    INTO v_result;

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Grant execute on public wrapper
GRANT EXECUTE ON FUNCTION public.get_my_managed_teams(UUID) TO authenticated;

-- ============================================================
-- PART 2b: Public wrapper for get_team_escalation_settings
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_team_escalation_settings(
    tenant_id_param UUID,
    p_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    EXECUTE format('SELECT %I.get_team_escalation_settings($1)', v_schema_name)
    INTO v_result
    USING p_team_id;

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_escalation_settings(UUID, UUID) TO authenticated;

-- ============================================================
-- PART 2c: Public wrapper for update_team_escalation_settings
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_team_escalation_settings(
    tenant_id_param UUID,
    p_team_id UUID,
    p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    EXECUTE format('SELECT %I.update_team_escalation_settings($1, $2)', v_schema_name)
    INTO v_result
    USING p_team_id, p_settings;

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_team_escalation_settings(UUID, UUID, JSONB) TO authenticated;

-- ============================================================
-- PART 2d: Public wrapper for get_escalation_targets (agent use)
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_escalation_targets(
    tenant_id_param UUID,
    p_source_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    EXECUTE format('SELECT %I.get_escalation_targets($1)', v_schema_name)
    INTO v_result
    USING p_source_team_id;

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_escalation_targets(UUID, UUID) TO authenticated;

-- ============================================================
-- PART 2e: Public wrapper for escalate_ticket (agent use)
-- ============================================================

CREATE OR REPLACE FUNCTION public.escalate_ticket(
    tenant_id_param UUID,
    p_ticket_id UUID,
    p_target_team_id UUID,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    EXECUTE format('SELECT %I.escalate_ticket($1, $2, $3)', v_schema_name)
    INTO v_result
    USING p_ticket_id, p_target_team_id, p_reason;

    RETURN v_result;
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.escalate_ticket(UUID, UUID, UUID, TEXT) TO authenticated;

-- ============================================================
-- PART 2f: Public helper to get ticket's team_id
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_ticket_team_id(
    tenant_id_param UUID,
    ticket_id_param UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_team_id UUID;
    v_ticket_exists BOOLEAN;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    -- Check ticket exists and get team_id
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.tickets WHERE id = $1)', v_schema_name)
    INTO v_ticket_exists
    USING ticket_id_param;

    IF NOT v_ticket_exists THEN
        RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
    END IF;

    EXECUTE format('SELECT team_id FROM %I.tickets WHERE id = $1', v_schema_name)
    INTO v_team_id
    USING ticket_id_param;

    RETURN jsonb_build_object(
        'success', true, 
        'team_id', v_team_id,
        'ticket_id', ticket_id_param
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_ticket_team_id(UUID, UUID) TO authenticated;

-- ============================================================
-- PART 3: Apply to all template schemas
-- ============================================================

SELECT create_get_my_managed_teams_for_schema('template_hotel');
SELECT create_get_my_managed_teams_for_schema('template_hospital');
SELECT create_get_my_managed_teams_for_schema('template_software');
SELECT create_get_my_managed_teams_for_schema('template_education');
SELECT create_get_my_managed_teams_for_schema('template_retail');
SELECT create_get_my_managed_teams_for_schema('template_realestate');
SELECT create_get_my_managed_teams_for_schema('template_manufacturing');
SELECT create_get_my_managed_teams_for_schema('template_finance');

-- ============================================================
-- PART 4: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM create_get_my_managed_teams_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_get_my_managed_teams_for_schema(TEXT) IS 
    'Creates get_my_managed_teams RPC for a schema - returns teams managed by current authenticated user';

COMMENT ON FUNCTION public.get_my_managed_teams(UUID) IS
    'Public wrapper that routes to tenant-specific get_my_managed_teams function';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MIGRATION COMPLETE: get_my_managed_teams RPC';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Functions created:';
    RAISE NOTICE '  - {schema}.get_my_managed_teams() - tenant-specific';
    RAISE NOTICE '  - public.get_my_managed_teams(tenant_id) - public wrapper';
    RAISE NOTICE 'Usage from API: supabase.rpc(''get_my_managed_teams'', { tenant_id_param: tenantId })';
    RAISE NOTICE '=====================================================';
END $$;
