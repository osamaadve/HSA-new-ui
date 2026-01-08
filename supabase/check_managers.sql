-- Check: Which teams have NULL manager_id?
SELECT id, name, manager_id, is_active 
FROM tenant_nojomarwa.teams 
WHERE name IN ('تنزيل حوالات', 'توصيل الطعام للغرف')
ORDER BY name;
