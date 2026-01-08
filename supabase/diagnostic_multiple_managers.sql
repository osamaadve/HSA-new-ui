-- Diagnostic: Find teams with multiple managers
-- Run in Supabase SQL Editor BEFORE applying migration

SELECT 
    t.id as team_id,
    t.name as team_name,
    COUNT(*) as manager_count,
    string_agg(u.full_name || ' (' || u.email || ')', ', ') as managers,
    string_agg(u.id::text, ', ') as manager_ids
FROM tenant_nojomarwa.users u
JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role = 'support_manager' AND u.is_active = true
GROUP BY t.id, t.name
HAVING COUNT(*) > 1
ORDER BY manager_count DESC;
