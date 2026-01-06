-- ============================================================
-- DIAGNOSTIC QUERIES FOR MANAGER ESCALATION SETTINGS PAGE
-- Run these to understand why teams/pending escalations aren't showing
-- ============================================================

-- ============================================================
-- QUERY 1: Check who is the current logged-in user (via RPC)
-- ============================================================

SELECT 
    id,
    auth_user_id,
    email,
    full_name,
    role,
    team_id,
    is_active
FROM tenant_nojomarwa.users
WHERE auth_user_id = auth.uid();


-- ============================================================
-- QUERY 2: Check all teams and their managers
-- ============================================================

SELECT 
    t.id as team_id,
    t.name as team_name,
    t.manager_id,
    m.full_name as manager_name,
    t.is_active
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users m ON m.id = t.manager_id
ORDER BY t.name;


-- ============================================================
-- QUERY 3: Check pending_escalation_requests table contents
-- ============================================================

SELECT 
    per.id,
    per.ticket_id,
    per.from_team_id,
    per.to_team_id,
    per.status,
    per.requested_by,
    per.requested_at,
    t.ticket_number,
    ft.name as from_team_name,
    tt.name as to_team_name
FROM tenant_nojomarwa.pending_escalation_requests per
LEFT JOIN tenant_nojomarwa.tickets t ON t.id = per.ticket_id
LEFT JOIN tenant_nojomarwa.teams ft ON ft.id = per.from_team_id
LEFT JOIN tenant_nojomarwa.teams tt ON tt.id = per.to_team_id
ORDER BY per.requested_at DESC;


-- ============================================================
-- QUERY 4: Check pending escalations with PENDING status
-- ============================================================

SELECT COUNT(*) as pending_count
FROM tenant_nojomarwa.pending_escalation_requests
WHERE status = 'pending';


-- ============================================================
-- QUERY 5: Find the user that was used in the screenshot
-- (The one who manages الحجوزات and الصيانة)
-- ============================================================

SELECT 
    u.id,
    u.full_name,
    u.email,
    u.role,
    t.name as managed_team,
    t.id as team_id
FROM tenant_nojomarwa.users u
JOIN tenant_nojomarwa.teams t ON t.manager_id = u.id
WHERE t.name IN ('الحجوزات', 'الصيانة')
ORDER BY u.full_name;


-- ============================================================
-- QUERY 6: Check the difference between users
-- Compare who is logged in vs who manages the teams in screenshot
-- ============================================================

SELECT 
    'Current User' as type,
    u.id,
    u.full_name,
    u.email,
    u.role,
    (SELECT string_agg(t.name, ', ') 
     FROM tenant_nojomarwa.teams t 
     WHERE t.manager_id = u.id) as managed_teams
FROM tenant_nojomarwa.users u
WHERE u.auth_user_id = auth.uid()
UNION ALL
SELECT 
    'Expected Manager' as type,
    u.id,
    u.full_name,
    u.email,
    u.role,
    (SELECT string_agg(t.name, ', ') 
     FROM tenant_nojomarwa.teams t 
     WHERE t.manager_id = u.id) as managed_teams
FROM tenant_nojomarwa.users u
WHERE u.id IN (
    SELECT t.manager_id 
    FROM tenant_nojomarwa.teams t 
    WHERE t.name IN ('الحجوزات', 'الصيانة')
);


-- ============================================================
-- QUERY 7: Test the RPC directly
-- ============================================================

SELECT tenant_nojomarwa.get_my_managed_teams() as teams_result;

SELECT tenant_nojomarwa.get_pending_escalation_requests() as pending_result;
