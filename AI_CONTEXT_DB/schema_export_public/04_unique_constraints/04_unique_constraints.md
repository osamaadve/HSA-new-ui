[
  {
    "table_name": "landing_page_assets",
    "constraint_name": "unique_file_path",
    "unique_columns": "file_path"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "unique_tenant_landing_page",
    "unique_columns": "tenant_id"
  },
  {
    "table_name": "landing_page_sections",
    "constraint_name": "unique_section_key_per_config",
    "unique_columns": "config_id, section_key"
  },
  {
    "table_name": "persistent_sessions",
    "constraint_name": "persistent_sessions_session_id_key",
    "unique_columns": "session_id"
  },
  {
    "table_name": "session_devices",
    "constraint_name": "session_devices_device_fingerprint_key",
    "unique_columns": "device_fingerprint"
  },
  {
    "table_name": "system_admins",
    "constraint_name": "system_admins_auth_user_id_key",
    "unique_columns": "auth_user_id"
  },
  {
    "table_name": "system_admins",
    "constraint_name": "system_admins_email_key",
    "unique_columns": "email"
  },
  {
    "table_name": "tenant_invitations",
    "constraint_name": "tenant_invitations_invitation_code_key",
    "unique_columns": "invitation_code"
  },
  {
    "table_name": "tenant_templates",
    "constraint_name": "tenant_templates_schema_name_key",
    "unique_columns": "schema_name"
  },
  {
    "table_name": "tenant_templates",
    "constraint_name": "tenant_templates_slug_key",
    "unique_columns": "slug"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_schema_name_key",
    "unique_columns": "schema_name"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_subdomain_key",
    "unique_columns": "subdomain"
  },
  {
    "table_name": "user_tenant_mapping",
    "constraint_name": "user_tenant_mapping_user_id_tenant_id_key",
    "unique_columns": "user_id, tenant_id"
  }
]