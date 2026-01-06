-- ============================================================
-- VERIFICATION QUERIES FOR SLA EXTENSION TEAM FILTERING
-- Run these after applying the migration to verify correctness
-- ============================================================

-- ============================================================
-- QUERY 1: Verify agent-team-manager relationships
-- ============================================================
SELECT 
    u.full_name as agent_name,
    u.email as agent_email,
    u.role as agent_role,
    t.name as team_name,
    m.full_name as manager_name,
    m.email as manager_email
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON u.team_id = t.id
LEFT JOIN tenant_nojomarwa.users m ON t.manager_id = m.id
WHERE u.role = 'support_agent'
ORDER BY t.name, u.full_name;


-- ============================================================
-- QUERY 2: View all extension requests with team context
-- ============================================================
SELECT 
    er.id as extension_id,
    er.status,
    er.extension_type,
    er.extension_hours,
    t.ticket_number,
    req.full_name as requester_name,
    req.email as requester_email,
    req_team.name as requester_team,
    mgr.full_name as should_see_manager,
    mgr.email as manager_email,
    rev.full_name as reviewed_by,
    er.created_at,
    er.reviewed_at
FROM tenant_nojomarwa.sla_extension_requests er
JOIN tenant_nojomarwa.tickets t ON er.ticket_id = t.id
JOIN tenant_nojomarwa.users req ON er.requested_by = req.id
JOIN tenant_nojomarwa.teams req_team ON req.team_id = req_team.id
LEFT JOIN tenant_nojomarwa.users mgr ON req_team.manager_id = mgr.id
LEFT JOIN tenant_nojomarwa.users rev ON er.reviewed_by = rev.id
ORDER BY er.created_at DESC
LIMIT 20;


-- ============================================================
-- QUERY 3: Check pending extension counts per manager
-- ============================================================
WITH manager_teams AS (
    SELECT 
        m.id as manager_id,
        m.full_name as manager_name,
        m.email as manager_email,
        t.id as team_id,
        t.name as team_name
    FROM tenant_nojomarwa.users m
    JOIN tenant_nojomarwa.teams t ON t.manager_id = m.id
    WHERE m.role = 'support_manager'
)
SELECT 
    mt.manager_name,
    mt.manager_email,
    mt.team_name,
    COUNT(er.id) as pending_extensions
FROM manager_teams mt
LEFT JOIN tenant_nojomarwa.users agents ON agents.team_id = mt.team_id
LEFT JOIN tenant_nojomarwa.sla_extension_requests er ON (
    er.requested_by = agents.id 
    AND er.status = 'pending'
)
GROUP BY mt.manager_id, mt.manager_name, mt.manager_email, mt.team_name
ORDER BY pending_extensions DESC, mt.manager_name;


-- ============================================================
-- QUERY 4: Find orphaned agents (no team or no manager)
-- ============================================================
SELECT 
    u.full_name as agent_name,
    u.email as agent_email,
    u.team_id,
    t.name as team_name,
    t.manager_id,
    CASE 
        WHEN u.team_id IS NULL THEN 'No team assigned'
        WHEN t.manager_id IS NULL THEN 'Team has no manager'
        ELSE 'OK'
    END as issue
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON u.team_id = t.id
WHERE u.role = 'support_agent'
  AND (u.team_id IS NULL OR t.manager_id IS NULL)
ORDER BY issue, u.full_name;


-- ============================================================
-- QUERY 5: Test RPC function - get_extension_requests
-- Run this as different managers to verify filtering
-- ============================================================
SELECT public.get_pending_extension_count();

SELECT public.get_extension_requests(
    p_ticket_id := NULL,
    p_status := 'pending',
    p_limit := 50,
    p_offset := 0
);


-- ============================================================
-- QUERY 6: Check notifications sent for extension requests
-- ============================================================
SELECT 
    n.created_at,
    n.type,
    n.title,
    n.content,
    recipient.full_name as recipient_name,
    recipient.email as recipient_email,
    recipient.role as recipient_role,
    n.data->>'extension_id' as extension_id,
    n.data->>'team_name' as team_name
FROM tenant_nojomarwa.notifications n
JOIN tenant_nojomarwa.users recipient ON n.user_id = recipient.id
WHERE n.type = 'extension_requested'
ORDER BY n.created_at DESC
LIMIT 20;


-- ============================================================
-- EXPECTED RESULTS AFTER FIX:
-- ============================================================
-- ✅ Each agent belongs to exactly one team
-- ✅ Each team has exactly one manager
-- ✅ Extension requests show correct "should_see_manager"
-- ✅ Managers only see pending extension counts from their teams
-- ✅ Notifications only sent to team manager (+ system admins)
-- ✅ No orphaned agents without teams or managers
