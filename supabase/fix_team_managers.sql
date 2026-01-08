-- ============================================================
-- FIX SCRIPT: Resolve Team-Manager Inconsistencies (Updated)
-- Run each section after reviewing and confirming
-- ============================================================

-- NOTE: A manager CAN manage MULTIPLE teams (as manager_id)
-- But they have only ONE team_id (their "home" team membership)
-- The conflict flags are for cases where team_id doesn't match ANY managed team

-- ============================================================
-- FIX 1: Salem - manages 2 teams but has no team_id
-- Set team_id to one of his managed teams
-- ============================================================
UPDATE tenant_nojomarwa.users
SET team_id = '23b5c025-cd40-4bc5-b97b-d14c2f2f99d1' -- خدمات خارجية
WHERE email = 'salemnamser200@gmail.com';

-- ============================================================
-- FIX 2: Orphan managers - decide what to do
-- ============================================================

-- احمد (man1@gmail.com) - no team, not managing any team
-- Option A: Deactivate
UPDATE tenant_nojomarwa.users
SET is_active = false
WHERE email = 'man1@gmail.com';

-- Level 1 (manager_a@test.com) - test user, no team
-- Deactivate
UPDATE tenant_nojomarwa.users
SET is_active = false
WHERE email = 'manager_a@test.com';

-- ============================================================
-- FIX 3: ثابت - manages multiple teams (Team A + علاقات النزلاء)
-- His team_id is Team A, which is one of his managed teams
-- Need to check: Should he manage only one team?
-- ============================================================
-- If ثابت should only manage علاقات النزلاء, remove him from Team A:
-- UPDATE tenant_nojomarwa.teams SET manager_id = NULL WHERE name = 'Team A';
-- UPDATE tenant_nojomarwa.users SET team_id = 'd1000000-0000-0000-0000-000000000007' WHERE email = 'man4@gmail.com';

-- OR keep him managing both teams - that's allowed

-- ============================================================
-- FIX 4: تامر - manages الحجوزات + الصيانة
-- His team_id is الحجوزات, but also manages الصيانة
-- This is allowed - just ensure team_id matches ONE of managed teams
-- ============================================================
-- تامر's team_id is الحجوزات but audit says he manages الصيانة, not الحجوزات
-- Check which teams he actually manages:
SELECT t.name, t.manager_id 
FROM tenant_nojomarwa.teams t 
WHERE t.manager_id = '3fd45c59-3f7e-49f6-a24f-28e8faac467f';

-- If he manages both الحجوزات AND الصيانة, he's correctly set up
-- If not, fix accordingly

-- ============================================================
-- VERIFICATION: Re-run audit after fixes
-- ============================================================
SELECT 
    u.full_name,
    u.email,
    u.team_id,
    t.name as member_of_team,
    string_agg(tm.name, ', ') as manages_teams,
    u.is_active
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
LEFT JOIN tenant_nojomarwa.teams tm ON tm.manager_id = u.id
WHERE u.role = 'support_manager'
GROUP BY u.id, u.full_name, u.email, u.team_id, t.name, u.is_active
ORDER BY u.full_name;
