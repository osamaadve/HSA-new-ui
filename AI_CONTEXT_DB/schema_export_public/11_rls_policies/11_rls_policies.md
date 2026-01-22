[
  {
    "schemaname": "public",
    "tablename": "landing_page_assets",
    "policyname": "service_role_full_access_assets",
    "permissive": "PERMISSIVE",
    "roles": "{service_role}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_assets",
    "policyname": "system_admins_full_access_assets",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "ALL",
    "qual": "(EXISTS ( SELECT 1\n   FROM system_admins\n  WHERE ((system_admins.auth_user_id = auth.uid()) AND (system_admins.is_active = true))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_assets",
    "policyname": "tenant_users_manage_assets",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "ALL",
    "qual": "(tenant_id IN ( SELECT user_tenant_mapping.tenant_id\n   FROM user_tenant_mapping\n  WHERE ((user_tenant_mapping.user_id = auth.uid()) AND (user_tenant_mapping.is_active = true))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_configs",
    "policyname": "service_role_full_access_configs",
    "permissive": "PERMISSIVE",
    "roles": "{service_role}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_configs",
    "policyname": "system_admins_full_access_configs",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "ALL",
    "qual": "(EXISTS ( SELECT 1\n   FROM system_admins\n  WHERE ((system_admins.auth_user_id = auth.uid()) AND (system_admins.is_active = true) AND ((system_admins.status)::text = 'active'::text))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_configs",
    "policyname": "tenant_users_read_configs",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "SELECT",
    "qual": "(tenant_id IN ( SELECT user_tenant_mapping.tenant_id\n   FROM user_tenant_mapping\n  WHERE ((user_tenant_mapping.user_id = auth.uid()) AND (user_tenant_mapping.is_active = true))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_sections",
    "policyname": "service_role_full_access_sections",
    "permissive": "PERMISSIVE",
    "roles": "{service_role}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_sections",
    "policyname": "system_admins_full_access_sections",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "ALL",
    "qual": "(EXISTS ( SELECT 1\n   FROM system_admins\n  WHERE ((system_admins.auth_user_id = auth.uid()) AND (system_admins.is_active = true))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "landing_page_sections",
    "policyname": "tenant_users_read_sections",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "SELECT",
    "qual": "(config_id IN ( SELECT landing_page_configs.id\n   FROM landing_page_configs\n  WHERE (landing_page_configs.tenant_id IN ( SELECT user_tenant_mapping.tenant_id\n           FROM user_tenant_mapping\n          WHERE ((user_tenant_mapping.user_id = auth.uid()) AND (user_tenant_mapping.is_active = true))))))",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "tenant_chat_examples",
    "policyname": "tenant_chat_examples_read_policy",
    "permissive": "PERMISSIVE",
    "roles": "{authenticated}",
    "cmd": "SELECT",
    "qual": "true",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "tenant_chat_examples",
    "policyname": "tenant_chat_examples_service_policy",
    "permissive": "PERMISSIVE",
    "roles": "{service_role}",
    "cmd": "ALL",
    "qual": "true",
    "with_check": "true"
  },
  {
    "schemaname": "public",
    "tablename": "tenants",
    "policyname": "Tenants are manageable by service role",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "cmd": "ALL",
    "qual": "(auth.role() = 'service_role'::text)",
    "with_check": null
  },
  {
    "schemaname": "public",
    "tablename": "tenants",
    "policyname": "Tenants are viewable by authenticated users",
    "permissive": "PERMISSIVE",
    "roles": "{public}",
    "cmd": "SELECT",
    "qual": "(auth.role() = 'authenticated'::text)",
    "with_check": null
  }
]