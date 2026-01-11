-- ============================================================================
-- DIAGNOSTIC: Check pending status notifications flow
-- ============================================================================
-- Run this in Supabase SQL Editor to diagnose the issue
-- ============================================================================

-- 1. Check if there are any pending notifications at all
SELECT 
    'All Pending Notifications' as check_type,
    COUNT(*) as count
FROM tenant_nojomarwa.pending_status_notifications
WHERE action IS NULL;

-- 2. Show all pending notifications with details
SELECT 
    n.id as notification_id,
    n.ticket_id,
    t.ticket_number,
    t.subject as ticket_subject,
    n.agent_id,
    agent.full_name as agent_name,
    n.team_id,
    team.name as team_name,
    n.manager_id as notification_manager_id,
    team.manager_id as actual_team_manager_id,
    manager.full_name as manager_name,
    n.reason,
    n.action,
    n.created_at
FROM tenant_nojomarwa.pending_status_notifications n
LEFT JOIN tenant_nojomarwa.tickets t ON n.ticket_id = t.id
LEFT JOIN tenant_nojomarwa.users agent ON n.agent_id = agent.id
LEFT JOIN tenant_nojomarwa.teams team ON n.team_id = team.id
LEFT JOIN tenant_nojomarwa.users manager ON team.manager_id = manager.id
ORDER BY n.created_at DESC
LIMIT 10;

-- 3. Check teams and their managers
SELECT 
    t.id as team_id,
    t.name as team_name,
    t.manager_id,
    m.full_name as manager_name,
    m.auth_user_id as manager_auth_id,
    m.role as manager_role
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users m ON t.manager_id = m.id
ORDER BY t.name;

-- 4. Check if the logged-in manager can see their teams
-- Replace 'c2b4562f-479c-4563-bc2b-83dd83a446ff' with the actual AUTH user ID from terminal logs
SELECT 
    u.id as user_id,
    u.full_name,
    u.role,
    u.auth_user_id,
    ARRAY(
        SELECT t.id FROM tenant_nojomarwa.teams t WHERE t.manager_id = u.id
    ) as managed_team_ids,
    ARRAY(
        SELECT t.name FROM tenant_nojomarwa.teams t WHERE t.manager_id = u.id
    ) as managed_team_names
FROM tenant_nojomarwa.users u
WHERE u.auth_user_id = 'c2b4562f-479c-4563-bc2b-83dd83a446ff';

-- 5. Cross-check: Are notifications for teams this manager manages?
WITH manager_teams AS (
    SELECT t.id 
    FROM tenant_nojomarwa.teams t
    JOIN tenant_nojomarwa.users u ON t.manager_id = u.id
    WHERE u.auth_user_id = 'c2b4562f-479c-4563-bc2b-83dd83a446ff' -- Manager's auth ID
)
SELECT 
    n.id,
    n.ticket_id,
    n.team_id,
    n.team_id IN (SELECT id FROM manager_teams) as manager_should_see,
    t.name as team_name
FROM tenant_nojomarwa.pending_status_notifications n
LEFT JOIN tenant_nojomarwa.teams t ON n.team_id = t.id
WHERE n.action IS NULL;
