-- Check if manager was actually removed from خدمة الغرف
SELECT id, name, manager_id, manager_name, manager_email 
FROM (
    SELECT (jsonb_array_elements(teams->>'teams'::jsonb))::jsonb AS team_data
    FROM admin_get_tenant_teams('4b7a0f14-9883-4ce3-8609-1570e02dd151', 50, 0, NULL, NULL) AS teams
) sub
WHERE team_data->>'name' = 'خدمة الغرف';

-- OR simpler direct query:
SELECT id, name, manager_id FROM tenant_nojomarwa.teams WHERE name = 'خدمة الغرف';
