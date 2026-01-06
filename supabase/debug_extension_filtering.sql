-- ============================================================
-- DEBUG: Test get_extension_requests filtering
-- Run these queries to debug why requests aren't showing
-- ============================================================

-- 1. Check what manager sees when logged in as osamaman@gmail.com
-- First get the manager's tenant user ID
SELECT id, full_name, email, role, team_id
FROM tenant_nojomarwa.users
WHERE email = 'osamaman@gmail.com';

-- 2. Get teams managed by this manager
SELECT t.id, t.name, t.manager_id
FROM tenant_nojomarwa.teams t
JOIN tenant_nojomarwa.users m ON t.manager_id = m.id
WHERE m.email = 'osamaman@gmail.com';

-- 3. Get all pending extension requests with full context
SELECT 
    er.id as extension_id,
    er.status,
    t.ticket_number,
    req.full_name as requester,
    req.email as requester_email,
    req.team_id as requester_team_id,
    req_team.name as requester_team_name,
    req_team.manager_id as team_manager_id,
    mgr.email as team_manager_email
FROM tenant_nojomarwa.sla_extension_requests er
JOIN tenant_nojomarwa.tickets t ON er.ticket_id = t.id
JOIN tenant_nojomarwa.users req ON er.requested_by = req.id
JOIN tenant_nojomarwa.teams req_team ON req.team_id = req_team.id
LEFT JOIN tenant_nojomarwa.users mgr ON req_team.manager_id = mgr.id
WHERE er.status = 'pending'
ORDER BY er.created_at DESC;

-- 4. Test the filtering logic manually
-- For manager: osamaman@gmail.com
WITH manager_user AS (
    SELECT id, team_id FROM tenant_nojomarwa.users WHERE email = 'osamaman@gmail.com'
),
managed_teams AS (
    SELECT id FROM tenant_nojomarwa.teams 
    WHERE manager_id = (SELECT id FROM manager_user)
)
SELECT 
    er.id,
    er.status,
    req.full_name,
    req.team_id,
    req_team.name as team_name,
    CASE 
        WHEN req.team_id IN (SELECT id FROM managed_teams) THEN 'SHOULD SEE'
        ELSE 'SHOULD NOT SEE'
    END as visibility
FROM tenant_nojomarwa.sla_extension_requests er
JOIN tenant_nojomarwa.users req ON er.requested_by = req.id
JOIN tenant_nojomarwa.teams req_team ON req.team_id = req_team.id
WHERE er.status = 'pending';
