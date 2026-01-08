-- Diagnostic: Check team membership structure
-- Run in Supabase SQL Editor

-- 1. Check if there's a team_members table
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name LIKE '%member%';

-- 2. Check users table - does it have team_id column?
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'users'
  AND column_name IN ('team_id', 'role', 'manager_id');

-- 3. Check if man4@gmail.com has a team_id set in users table
SELECT id, full_name, email, role, team_id
FROM tenant_nojomarwa.users
WHERE email = 'man4@gmail.com';

-- 4. Check الحفلات والفعاليات team details
SELECT t.id, t.name, t.manager_id, u.full_name as manager_name, u.email as manager_email
FROM tenant_nojomarwa.teams t
LEFT JOIN tenant_nojomarwa.users u ON u.id = t.manager_id
WHERE t.name = 'الحفلات والفعاليات';

-- 5. Check all users who are part of الحفلات والفعاليات team (via team_id)
SELECT u.id, u.full_name, u.email, u.role
FROM tenant_nojomarwa.users u
WHERE u.team_id = 'c0190893-37c7-43ff-9ab4-43ce05f9ac31';

