-- Hotfix: Fix get_my_managed_teams to include teams where user is member with manager role
-- Run in Supabase SQL Editor

-- The issue: Current function only returns teams where user.id = teams.manager_id
-- But managers can also be MEMBERS of teams (via users.team_id) with role = 'support_manager'

CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_my_managed_teams()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID;
    v_user_role VARCHAR;
    v_user_team_id UUID;
    v_teams JSONB;
    v_total INTEGER;
BEGIN
    -- Get current user from auth.uid()
    SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
    FROM tenant_nojomarwa.users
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

    -- Get teams where:
    -- 1. User is the primary manager (teams.manager_id = user.id), OR
    -- 2. User is a member with manager role (users.team_id = teams.id AND users.role = 'support_manager')
    SELECT jsonb_agg(team_data ORDER BY team_name)
    INTO v_teams
    FROM (
        -- Teams where user is primary manager
        SELECT DISTINCT
            t.id,
            t.name as team_name,
            t.description,
            t.manager_id,
            u.full_name as manager_name,
            t.settings,
            t.escalation_settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            (
                SELECT COUNT(*) FROM tenant_nojomarwa.users a 
                WHERE a.team_id = t.id 
                  AND a.role = 'support_agent' 
                  AND a.is_active = true
            ) as agent_count
        FROM tenant_nojomarwa.teams t
        LEFT JOIN tenant_nojomarwa.users u ON t.manager_id = u.id
        WHERE t.manager_id = v_user_id
          AND t.is_active = true
        
        UNION
        
        -- Teams where user is a member with manager role
        SELECT DISTINCT
            t.id,
            t.name as team_name,
            t.description,
            t.manager_id,
            u.full_name as manager_name,
            t.settings,
            t.escalation_settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            (
                SELECT COUNT(*) FROM tenant_nojomarwa.users a 
                WHERE a.team_id = t.id 
                  AND a.role = 'support_agent' 
                  AND a.is_active = true
            ) as agent_count
        FROM tenant_nojomarwa.teams t
        LEFT JOIN tenant_nojomarwa.users u ON t.manager_id = u.id
        WHERE t.id = v_user_team_id
          AND t.is_active = true
    ) sub
    CROSS JOIN LATERAL (
        SELECT jsonb_build_object(
            'id', sub.id,
            'name', sub.team_name,
            'description', sub.description,
            'manager_id', sub.manager_id,
            'manager_name', sub.manager_name,
            'settings', sub.settings,
            'escalation_settings', sub.escalation_settings,
            'is_active', sub.is_active,
            'created_at', sub.created_at,
            'updated_at', sub.updated_at,
            'agent_count', sub.agent_count
        ) as team_data
    ) lat;

    -- Get count
    SELECT COUNT(DISTINCT t.id) INTO v_total
    FROM tenant_nojomarwa.teams t
    WHERE t.is_active = true
      AND (t.manager_id = v_user_id OR t.id = v_user_team_id);

    RETURN jsonb_build_object(
        'success', true,
        'teams', COALESCE(v_teams, '[]'::jsonb),
        'total', v_total,
        'user_id', v_user_id
    );
END;
$$;

-- Verify it works
SELECT tenant_nojomarwa.get_my_managed_teams();
