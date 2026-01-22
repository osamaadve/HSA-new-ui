[
  {
    "tablename": "business_settings",
    "policyname": "business_settings_read_policy",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "business_settings",
    "policyname": "business_settings_write_policy",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "ALL",
    "using_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying])::text[])))))",
    "with_check_expression": null
  },
  {
    "tablename": "global_escalation_settings",
    "policyname": "Admins can manage global escalation settings",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "ALL",
    "using_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = 'system_admin'::text))))",
    "with_check_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = 'system_admin'::text))))"
  },
  {
    "tablename": "global_escalation_settings",
    "policyname": "Managers can view global escalation settings",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying])::text[])))))",
    "with_check_expression": null
  },
  {
    "tablename": "notifications",
    "policyname": "notifications_delete_own",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "command": "DELETE",
    "using_expression": "(user_id IN ( SELECT users.id\n   FROM tenant_nojomarwa.users\n  WHERE (users.auth_user_id = auth.uid())))",
    "with_check_expression": null
  },
  {
    "tablename": "notifications",
    "policyname": "notifications_insert_system",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "command": "INSERT",
    "using_expression": null,
    "with_check_expression": "true"
  },
  {
    "tablename": "notifications",
    "policyname": "notifications_select_own",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "command": "SELECT",
    "using_expression": "(user_id IN ( SELECT users.id\n   FROM tenant_nojomarwa.users\n  WHERE (users.auth_user_id = auth.uid())))",
    "with_check_expression": null
  },
  {
    "tablename": "notifications",
    "policyname": "notifications_update_own",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "command": "UPDATE",
    "using_expression": "(user_id IN ( SELECT users.id\n   FROM tenant_nojomarwa.users\n  WHERE (users.auth_user_id = auth.uid())))",
    "with_check_expression": null
  },
  {
    "tablename": "pending_escalation_requests",
    "policyname": "pending_escalation_requests_insert",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "INSERT",
    "using_expression": null,
    "with_check_expression": "true"
  },
  {
    "tablename": "pending_escalation_requests",
    "policyname": "pending_escalation_requests_select",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "pending_escalation_requests",
    "policyname": "pending_escalation_requests_update",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "UPDATE",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "pending_transfer_requests",
    "policyname": "transfer_requests_insert",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "INSERT",
    "using_expression": null,
    "with_check_expression": "true"
  },
  {
    "tablename": "pending_transfer_requests",
    "policyname": "transfer_requests_select",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "pending_transfer_requests",
    "policyname": "transfer_requests_update",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "UPDATE",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "ticket_escalation_history",
    "policyname": "Staff can view escalation history",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying, 'support_agent'::character varying])::text[])))))",
    "with_check_expression": null
  },
  {
    "tablename": "ticket_escalation_history",
    "policyname": "System can insert escalation history",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "INSERT",
    "using_expression": null,
    "with_check_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying, 'support_agent'::character varying])::text[])))))"
  },
  {
    "tablename": "ticket_settings",
    "policyname": "ticket_settings_read_policy",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "SELECT",
    "using_expression": "true",
    "with_check_expression": null
  },
  {
    "tablename": "ticket_settings",
    "policyname": "ticket_settings_write_policy",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "command": "ALL",
    "using_expression": "(EXISTS ( SELECT 1\n   FROM tenant_nojomarwa.users\n  WHERE ((users.auth_user_id = auth.uid()) AND ((users.role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying])::text[])))))",
    "with_check_expression": null
  }
]