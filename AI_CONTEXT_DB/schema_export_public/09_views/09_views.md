[
  {
    "viewname": "system_status",
    "viewowner": "postgres",
    "definition": " SELECT 'HSA System Status'::text AS system_name,\n    now() AS check_time,\n    ( SELECT count(*) AS count\n           FROM tenants\n          WHERE ((tenants.status)::text = 'active'::text)) AS active_tenants,\n    ( SELECT count(*) AS count\n           FROM information_schema.schemata\n          WHERE ((schemata.schema_name)::name ~~ 'tenant_%'::text)) AS tenant_schemas,\n    pg_size_pretty(pg_database_size(current_database())) AS database_size,\n    ( SELECT pg_settings.setting\n           FROM pg_settings\n          WHERE (pg_settings.name = 'max_connections'::text)) AS max_connections,\n    ( SELECT count(*) AS count\n           FROM pg_stat_activity\n          WHERE (pg_stat_activity.state = 'active'::text)) AS active_connections;"
  }
]