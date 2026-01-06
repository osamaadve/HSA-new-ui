-- Check sla_extension_requests table schema
SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'sla_extension_requests'
ORDER BY ordinal_position;
