-- Hotfix: Set man4@gmail.com as manager_id for علاقات النزلاء
-- Run in Supabase SQL Editor

-- Step 1: View current state
SELECT 
    t.id as team_id,
    t.name as team_name,
    t.manager_id as current_manager_id,
    (SELECT full_name FROM tenant_nojomarwa.users WHERE id = t.manager_id) as current_manager_name
FROM tenant_nojomarwa.teams t
WHERE t.name = 'علاقات النزلاء';

-- Step 2: Get man4@gmail.com's user ID
SELECT id, full_name, email, team_id
FROM tenant_nojomarwa.users
WHERE email = 'man4@gmail.com';

-- Step 3: Update team manager_id to man4@gmail.com
-- IMPORTANT: This will replace the current manager. Run only if intended.
UPDATE tenant_nojomarwa.teams
SET manager_id = '2b4da005-0141-4d74-a580-6360d2a8e37f'  -- man4's user ID
WHERE name = 'علاقات النزلاء';

-- Step 4: Verify the change
SELECT 
    t.id as team_id,
    t.name as team_name,
    t.manager_id,
    u.full_name as manager_name,
    u.email as manager_email
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users u ON u.id = t.manager_id
WHERE t.name = 'علاقات النزلاء';
