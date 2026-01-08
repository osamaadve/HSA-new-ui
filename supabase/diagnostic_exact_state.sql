-- ============================================================
-- CLEAN DIAGNOSTIC: Exact current state of teams.manager_id
-- Run in Supabase SQL Editor
-- ============================================================

-- EXACT state of ALL teams with their manager_id
SELECT 
    t.id as team_id,
    t.name as team_name,
    t.is_active,
    t.manager_id,
    u.full_name as manager_name,
    u.email as manager_email
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users u ON u.id = t.manager_id
ORDER BY t.name;

-- How many teams does each manager manage?
SELECT 
    u.full_name,
    u.email,
    COUNT(t.id) as teams_managed,
    string_agg(t.name, ', ' ORDER BY t.name) as team_names
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON t.manager_id = u.id
WHERE u.role = 'support_manager' AND u.is_active = true
GROUP BY u.id, u.full_name, u.email
ORDER BY teams_managed DESC;

-- Specifically check تنزيل حوالات
SELECT * FROM tenant_nojomarwa.teams WHERE name = 'تنزيل حوالات';
