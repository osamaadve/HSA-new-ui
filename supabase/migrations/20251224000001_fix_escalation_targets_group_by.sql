-- ============================================================
-- Migration: 20251224000001_fix_escalation_targets_group_by.sql
-- Purpose: Fix GROUP BY error in get_escalation_targets function
-- Issue: ORDER BY t.name is outside jsonb_agg, causing SQL error
-- ============================================================

-- Helper function to fix all schemas
CREATE OR REPLACE FUNCTION fix_escalation_targets_group_by(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.get_escalation_targets(p_source_team_id UUID)
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_user_team_id UUID;
            v_team_settings JSONB;
            v_global_settings RECORD;
            v_admin_allowed UUID[];
            v_manager_allowed UUID[];
            v_effective_targets UUID[];
            v_result JSONB;
        BEGIN
            -- Get current user
            SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
            FROM %I.users WHERE auth_user_id = auth.uid();

            -- Get global settings
            SELECT * INTO v_global_settings FROM %I.global_escalation_settings LIMIT 1;

            IF v_global_settings IS NULL OR NOT v_global_settings.escalation_enabled THEN
                RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Escalation disabled');
            END IF;

            -- Get source team escalation settings
            SELECT escalation_settings INTO v_team_settings
            FROM %I.teams WHERE id = p_source_team_id;

            -- Check if agent escalation is allowed
            IF v_user_role = 'support_agent' THEN
                IF NOT COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false) THEN
                    RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Agent escalation not permitted');
                END IF;
            END IF;

            -- Get admin-allowed targets from matrix
            SELECT ARRAY(
                SELECT jsonb_array_elements_text(path->'to')::UUID
                FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
                WHERE (path->>'from')::UUID = p_source_team_id
            ) INTO v_admin_allowed;

            -- Get manager-allowed targets
            IF v_team_settings IS NOT NULL AND v_team_settings ? 'allowed_target_teams' THEN
                v_manager_allowed := ARRAY(
                    SELECT jsonb_array_elements_text(v_team_settings->'allowed_target_teams')::UUID
                );
            ELSE
                v_manager_allowed := ARRAY[]::UUID[];
            END IF;

            -- Compute intersection (or all admin-allowed for system_admin)
            IF v_user_role = 'system_admin' THEN
                v_effective_targets := v_admin_allowed;
            ELSE
                SELECT ARRAY(
                    SELECT unnest(v_admin_allowed)
                    INTERSECT
                    SELECT unnest(v_manager_allowed)
                ) INTO v_effective_targets;
            END IF;

            -- Get team details for each target
            -- FIX: Move ORDER BY inside jsonb_agg() to avoid GROUP BY error
            SELECT jsonb_agg(team_data ORDER BY team_data->>'name')
            INTO v_result
            FROM (
                SELECT jsonb_build_object(
                    'id', t.id,
                    'name', t.name,
                    'description', t.description,
                    'manager_name', u.full_name,
                    'member_count', (
                        SELECT COUNT(*) FROM %I.users
                        WHERE team_id = t.id AND is_active = true
                    )
                ) AS team_data
                FROM %I.teams t
                LEFT JOIN %I.users u ON u.id = t.manager_id
                WHERE t.id = ANY(v_effective_targets)
                  AND t.is_active = true
            ) sub;

            RETURN jsonb_build_object(
                'success', true,
                'targets', COALESCE(v_result, '[]'::jsonb),
                'can_escalate', (v_user_role IN ('support_manager', 'system_admin')
                                 OR COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false))
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;

-- Apply to all template schemas
SELECT fix_escalation_targets_group_by('template_hotel');
SELECT fix_escalation_targets_group_by('template_hospital');
SELECT fix_escalation_targets_group_by('template_software');
SELECT fix_escalation_targets_group_by('template_education');
SELECT fix_escalation_targets_group_by('template_retail');
SELECT fix_escalation_targets_group_by('template_realestate');
SELECT fix_escalation_targets_group_by('template_manufacturing');
SELECT fix_escalation_targets_group_by('template_finance');

-- Apply to all active tenant schemas
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM fix_escalation_targets_group_by(tenant_record.schema_name);
    END LOOP;
END $$;

-- Cleanup helper function
DROP FUNCTION IF EXISTS fix_escalation_targets_group_by(TEXT);

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'FIX COMPLETE: get_escalation_targets GROUP BY error';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  - Moved ORDER BY inside jsonb_agg()';
    RAISE NOTICE '  - Used subquery pattern to avoid GROUP BY issues';
    RAISE NOTICE '=====================================================';
END $$;
