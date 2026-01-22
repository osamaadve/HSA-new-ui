[
  {
    "dependent_table": "audit_logs",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "audit_logs_tenant_id_fkey"
  },
  {
    "dependent_table": "landing_page_assets",
    "referenced_schema": "public",
    "referenced_table": "landing_page_configs",
    "constraint_name": "landing_page_assets_config_id_fkey"
  },
  {
    "dependent_table": "landing_page_assets",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "landing_page_assets_tenant_fkey"
  },
  {
    "dependent_table": "landing_page_configs",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "landing_page_configs_tenant_fkey"
  },
  {
    "dependent_table": "landing_page_sections",
    "referenced_schema": "public",
    "referenced_table": "landing_page_configs",
    "constraint_name": "landing_page_sections_config_id_fkey"
  },
  {
    "dependent_table": "persistent_sessions",
    "referenced_schema": "public",
    "referenced_table": "system_admins",
    "constraint_name": "persistent_sessions_admin_id_fkey"
  },
  {
    "dependent_table": "persistent_sessions",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "persistent_sessions_tenant_id_fkey"
  },
  {
    "dependent_table": "system_admin_activity",
    "referenced_schema": "public",
    "referenced_table": "system_admins",
    "constraint_name": "system_admin_activity_admin_id_fkey"
  },
  {
    "dependent_table": "tenant_chat_examples",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "tenant_chat_examples_tenant_id_fkey"
  },
  {
    "dependent_table": "tenant_domain_restrictions",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "tenant_domain_restrictions_tenant_id_fkey"
  },
  {
    "dependent_table": "tenant_invitations",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "tenant_invitations_tenant_id_fkey"
  },
  {
    "dependent_table": "tenants",
    "referenced_schema": "public",
    "referenced_table": "tenant_templates",
    "constraint_name": "tenants_template_id_fkey"
  },
  {
    "dependent_table": "user_tenant_mapping",
    "referenced_schema": "public",
    "referenced_table": "tenants",
    "constraint_name": "user_tenant_mapping_tenant_id_fkey"
  }
]