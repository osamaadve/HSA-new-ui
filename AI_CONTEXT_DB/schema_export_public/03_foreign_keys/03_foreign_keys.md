[
  {
    "source_table": "audit_logs",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "audit_logs_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "landing_page_assets",
    "source_column": "config_id",
    "target_schema": "public",
    "target_table": "landing_page_configs",
    "target_column": "id",
    "constraint_name": "landing_page_assets_config_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "SET NULL"
  },
  {
    "source_table": "landing_page_assets",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "landing_page_assets_tenant_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "landing_page_configs",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "landing_page_configs_tenant_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "landing_page_sections",
    "source_column": "config_id",
    "target_schema": "public",
    "target_table": "landing_page_configs",
    "target_column": "id",
    "constraint_name": "landing_page_sections_config_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "persistent_sessions",
    "source_column": "admin_id",
    "target_schema": "public",
    "target_table": "system_admins",
    "target_column": "id",
    "constraint_name": "persistent_sessions_admin_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "NO ACTION"
  },
  {
    "source_table": "persistent_sessions",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "persistent_sessions_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "system_admin_activity",
    "source_column": "admin_id",
    "target_schema": "public",
    "target_table": "system_admins",
    "target_column": "id",
    "constraint_name": "system_admin_activity_admin_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "tenant_chat_examples",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "tenant_chat_examples_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "tenant_domain_restrictions",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "tenant_domain_restrictions_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "tenant_invitations",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "tenant_invitations_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  },
  {
    "source_table": "tenants",
    "source_column": "template_id",
    "target_schema": "public",
    "target_table": "tenant_templates",
    "target_column": "id",
    "constraint_name": "tenants_template_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "SET NULL"
  },
  {
    "source_table": "user_tenant_mapping",
    "source_column": "tenant_id",
    "target_schema": "public",
    "target_table": "tenants",
    "target_column": "id",
    "constraint_name": "user_tenant_mapping_tenant_id_fkey",
    "update_rule": "NO ACTION",
    "delete_rule": "CASCADE"
  }
]