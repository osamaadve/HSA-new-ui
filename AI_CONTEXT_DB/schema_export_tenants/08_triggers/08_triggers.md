[
  {
    "trigger_name": "tr_global_escalation_settings_updated_at",
    "table_name": "global_escalation_settings",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_global_escalation_settings_updated_at",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_global_escalation_settings_updated_at BEFORE UPDATE ON tenant_nojomarwa.global_escalation_settings FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.update_global_escalation_settings_updated_at()"
  },
  {
    "trigger_name": "trg_broadcast_notification",
    "table_name": "notifications",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "INSERT OR UPDATE",
    "function_name": "broadcast_notification_change",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trg_broadcast_notification AFTER INSERT OR UPDATE ON tenant_nojomarwa.notifications FOR EACH ROW EXECUTE FUNCTION broadcast_notification_change()"
  },
  {
    "trigger_name": "tr_sla_extension_requests_updated_at",
    "table_name": "sla_extension_requests",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_sla_extension_request_timestamp",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_sla_extension_requests_updated_at BEFORE UPDATE ON tenant_nojomarwa.sla_extension_requests FOR EACH ROW EXECUTE FUNCTION update_sla_extension_request_timestamp()"
  },
  {
    "trigger_name": "tr_validate_team_manager",
    "table_name": "teams",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "INSERT OR UPDATE",
    "function_name": "validate_team_manager",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_validate_team_manager BEFORE INSERT OR UPDATE OF manager_id ON tenant_nojomarwa.teams FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.validate_team_manager()"
  },
  {
    "trigger_name": "update_hotel_teams_updated_at",
    "table_name": "teams",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_hotel_teams_updated_at BEFORE UPDATE ON tenant_nojomarwa.teams FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "tr_auto_assign_escalated",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "auto_assign_escalated_ticket",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_auto_assign_escalated BEFORE UPDATE ON tenant_nojomarwa.tickets FOR EACH ROW WHEN (new.is_escalated = true) EXECUTE FUNCTION tenant_nojomarwa.auto_assign_escalated_ticket()"
  },
  {
    "trigger_name": "tr_notify_on_escalation",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "UPDATE",
    "function_name": "notify_on_escalation",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_notify_on_escalation AFTER UPDATE ON tenant_nojomarwa.tickets FOR EACH ROW WHEN (new.is_escalated = true) EXECUTE FUNCTION tenant_nojomarwa.notify_on_escalation()"
  },
  {
    "trigger_name": "tr_reset_sla_on_reassignment",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "reset_sla_on_reassignment",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_reset_sla_on_reassignment BEFORE UPDATE ON tenant_nojomarwa.tickets FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.reset_sla_on_reassignment()"
  },
  {
    "trigger_name": "tr_set_sla_deadline",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "INSERT",
    "function_name": "set_ticket_sla_deadline",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_set_sla_deadline BEFORE INSERT ON tenant_nojomarwa.tickets FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.set_ticket_sla_deadline()"
  },
  {
    "trigger_name": "tr_set_ticket_sla_deadline",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "INSERT",
    "function_name": "set_ticket_sla_deadline",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER tr_set_ticket_sla_deadline BEFORE INSERT ON tenant_nojomarwa.tickets FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.set_ticket_sla_deadline()"
  },
  {
    "trigger_name": "trigger_auto_cancel_transfer",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "AFTER",
    "trigger_events": "UPDATE",
    "function_name": "auto_cancel_pending_transfer",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER trigger_auto_cancel_transfer AFTER UPDATE OF assignee_id ON tenant_nojomarwa.tickets FOR EACH ROW EXECUTE FUNCTION tenant_nojomarwa.auto_cancel_pending_transfer()"
  },
  {
    "trigger_name": "update_hotel_tickets_updated_at",
    "table_name": "tickets",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_hotel_tickets_updated_at BEFORE UPDATE ON tenant_nojomarwa.tickets FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  },
  {
    "trigger_name": "prevent_duplicate_team_manager",
    "table_name": "users",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "INSERT OR UPDATE",
    "function_name": "check_single_team_manager",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER prevent_duplicate_team_manager BEFORE INSERT OR UPDATE ON tenant_nojomarwa.users FOR EACH ROW WHEN (new.role::text = 'support_manager'::text AND new.team_id IS NOT NULL) EXECUTE FUNCTION tenant_nojomarwa.check_single_team_manager()"
  },
  {
    "trigger_name": "update_hotel_users_updated_at",
    "table_name": "users",
    "trigger_level": "ROW",
    "trigger_timing": "BEFORE",
    "trigger_events": "UPDATE",
    "function_name": "update_updated_at_column",
    "enabled_status": "O",
    "full_definition": "CREATE TRIGGER update_hotel_users_updated_at BEFORE UPDATE ON tenant_nojomarwa.users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()"
  }
]