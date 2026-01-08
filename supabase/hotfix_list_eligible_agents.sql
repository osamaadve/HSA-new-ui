-- Hotfix: Create list_eligible_agents function for tenant_nojomarwa
-- Shows only agents from the SAME TEAM as the current user

CREATE OR REPLACE FUNCTION tenant_nojomarwa.list_eligible_agents()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user_id UUID;
    v_user_team_id UUID;
    v_result JSONB;
BEGIN
    -- Get current user and their team
    SELECT id, team_id INTO v_user_id, v_user_team_id 
    FROM tenant_nojomarwa.users 
    WHERE auth_user_id = auth.uid();

    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'User not found');
    END IF;

    -- Get agents from the SAME TEAM only (excluding self)
    SELECT jsonb_agg(agent_data)
    INTO v_result
    FROM (
        SELECT jsonb_build_object(
            'id', u.id,
            'full_name', u.full_name,
            'email', u.email,
            'team_id', u.team_id,
            'team_name', t.name
        ) as agent_data
        FROM tenant_nojomarwa.users u
        LEFT JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
        WHERE u.role IN ('support_agent', 'support_manager')
          AND u.is_active = true 
          AND u.id != v_user_id
          AND (u.team_id = v_user_team_id OR (v_user_team_id IS NULL AND u.team_id IS NULL))
        ORDER BY u.full_name
    ) sub;

    RETURN jsonb_build_object(
        'success', true,
        'agents', COALESCE(v_result, '[]'::jsonb)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION tenant_nojomarwa.list_eligible_agents() TO authenticated;

-- Test query (simulates what function does for a specific team)
SELECT u.id, u.full_name, u.team_id, t.name as team_name
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role IN ('support_agent', 'support_manager')
  AND u.is_active = true
ORDER BY t.name, u.full_name;
