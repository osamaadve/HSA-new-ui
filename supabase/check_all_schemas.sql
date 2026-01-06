-- Check ticket_priorities table schema
SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'ticket_priorities'
ORDER BY ordinal_position;

-- Check sla_extension_requests table schema  
SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'sla_extension_requests'
ORDER BY ordinal_position;

-- Check pending_escalation_requests table schema
SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'pending_escalation_requests'
ORDER BY ordinal_position;
