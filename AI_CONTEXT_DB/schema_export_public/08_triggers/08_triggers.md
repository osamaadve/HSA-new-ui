[
  {
    "trigger_name": "landing_page_configs_updated_at",
    "table_name": "landing_page_configs",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_landing_page_updated_at",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER landing_page_configs_updated_at BEFORE UPDATE ON landing_page_configs FOR EACH ROW EXECUTE FUNCTION update_landing_page_updated_at()"
  },
  {
    "trigger_name": "landing_page_sections_updated_at",
    "table_name": "landing_page_sections",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_landing_page_updated_at",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER landing_page_sections_updated_at BEFORE UPDATE ON landing_page_sections FOR EACH ROW EXECUTE FUNCTION update_landing_page_updated_at()"
  },
  {
    "trigger_name": "update_persistent_sessions_updated_at",
    "table_name": "persistent_sessions",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_persistent_sessions_updated_at BEFORE UPDATE ON persistent_sessions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "update_tenant_domain_restrictions_updated_at",
    "table_name": "tenant_domain_restrictions",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_tenant_domain_restrictions_updated_at BEFORE UPDATE ON tenant_domain_restrictions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "update_tenant_invitations_updated_at",
    "table_name": "tenant_invitations",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_tenant_invitations_updated_at BEFORE UPDATE ON tenant_invitations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "trigger_ensure_single_default_template",
    "table_name": "tenant_templates",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "INSERT OR UPDATE",
    "function_name": "ensure_single_default_template",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trigger_ensure_single_default_template BEFORE INSERT OR UPDATE OF is_default ON tenant_templates FOR EACH ROW WHEN (new.is_default = true) EXECUTE FUNCTION ensure_single_default_template()"
  },
  {
    "trigger_name": "update_tenant_templates_updated_at",
    "table_name": "tenant_templates",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_tenant_templates_updated_at BEFORE UPDATE ON tenant_templates FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "trg_add_notification_realtime",
    "table_name": "tenants",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "INSERT",
    "function_name": "add_notification_realtime_trigger",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trg_add_notification_realtime AFTER INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION add_notification_realtime_trigger()"
  },
  {
    "trigger_name": "trg_add_tenant_notifications_realtime",
    "table_name": "tenants",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "INSERT",
    "function_name": "add_tenant_notifications_to_realtime",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trg_add_tenant_notifications_realtime AFTER INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION add_tenant_notifications_to_realtime()"
  },
  {
    "trigger_name": "trg_set_notifications_replica_identity",
    "table_name": "tenants",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "INSERT",
    "function_name": "set_notifications_replica_identity",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trg_set_notifications_replica_identity AFTER INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION set_notifications_replica_identity()"
  },
  {
    "trigger_name": "update_tenants_updated_at",
    "table_name": "tenants",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_tenants_updated_at BEFORE UPDATE ON tenants FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "update_user_tenant_mapping_updated_at",
    "table_name": "user_tenant_mapping",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_user_tenant_mapping_updated_at BEFORE UPDATE ON user_tenant_mapping FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  }
]