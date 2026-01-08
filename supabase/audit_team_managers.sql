-- ============================================================
-- COMPREHENSIVE TEAM-MANAGER AUDIT
-- Run in Supabase SQL Editor
-- ============================================================

-- ============================================================
-- 1. All Teams with their Manager Assignment Status
-- ============================================================
SELECT 
    t.id as team_id,
    t.name as team_name,
    t.is_active as team_active,
    t.manager_id,
    m.full_name as assigned_manager_name,
    m.email as assigned_manager_email,
    m.is_active as manager_active,
    CASE 
        WHEN t.manager_id IS NULL THEN '❌ لا يوجد مدير معين'
        WHEN m.is_active = false THEN '⚠️ المدير غير نشط'
        ELSE '✅ صحيح'
    END as status
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users m ON m.id = t.manager_id
WHERE t.is_active = true
ORDER BY t.name;

-- ============================================================
-- 2. All Managers (support_manager role) - Where are they assigned?
-- ============================================================
SELECT 
    u.id as user_id,
    u.full_name,
    u.email,
    u.is_active,
    u.team_id,
    t.name as member_of_team,
    (SELECT name FROM tenant_nojomarwa.teams WHERE manager_id = u.id LIMIT 1) as manager_of_team,
    CASE 
        WHEN u.team_id IS NULL THEN '❌ لا ينتمي لفريق'
        WHEN NOT EXISTS (SELECT 1 FROM tenant_nojomarwa.teams WHERE manager_id = u.id) 
            THEN '⚠️ عضو فقط (ليس manager_id)'
        WHEN u.team_id != (SELECT id FROM tenant_nojomarwa.teams WHERE manager_id = u.id LIMIT 1)
            THEN '⚠️ تناقض: عضو في فريق ومدير لآخر'
        ELSE '✅ صحيح'
    END as status
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role = 'support_manager'
ORDER BY u.full_name;

-- ============================================================
-- 3. MISMATCHES: Managers who are team members but NOT set as manager_id
-- These need to be fixed
-- ============================================================
SELECT 
    u.id as user_id,
    u.full_name as manager_name,
    u.email,
    u.team_id,
    t.name as team_name,
    t.manager_id as current_team_manager_id,
    (SELECT full_name FROM tenant_nojomarwa.users WHERE id = t.manager_id) as current_team_manager_name,
    'يجب تعيين هذا المدير كـ manager_id للفريق أو نقله لفريق آخر' as action_needed
FROM tenant_nojomarwa.users u
JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role = 'support_manager'
  AND u.is_active = true
  AND (t.manager_id IS NULL OR t.manager_id != u.id)
ORDER BY t.name;

-- ============================================================
-- 4. DUPLICATES: Teams with multiple managers as members
-- (via users.team_id, regardless of teams.manager_id)
-- ============================================================
SELECT 
    t.id as team_id,
    t.name as team_name,
    COUNT(*) as manager_count,
    string_agg(u.full_name || ' (' || u.email || ')', ', ') as managers
FROM tenant_nojomarwa.users u
JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role = 'support_manager' AND u.is_active = true
GROUP BY t.id, t.name
HAVING COUNT(*) > 1
ORDER BY manager_count DESC;

-- ============================================================
-- 5. ORPHAN MANAGERS: No team_id AND not set as any team's manager_id
-- ============================================================
SELECT 
    u.id,
    u.full_name,
    u.email,
    u.is_active,
    'مدير بدون فريق' as status
FROM tenant_nojomarwa.users u
WHERE u.role = 'support_manager'
  AND u.team_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM tenant_nojomarwa.teams WHERE manager_id = u.id);
