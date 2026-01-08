-- Remove manager from تنزيل حوالات team
UPDATE tenant_nojomarwa.teams 
SET manager_id = NULL 
WHERE name = 'تنزيل حوالات';

-- Verify
SELECT id, name, manager_id FROM tenant_nojomarwa.teams 
WHERE name = 'تنزيل حوالات';
