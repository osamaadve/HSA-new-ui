[
  {
    "tablename": "audit_logs",
    "indexname": "audit_logs_pkey",
    "indexdef": "CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_action",
    "indexdef": "CREATE INDEX idx_audit_logs_action ON public.audit_logs USING btree (action)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_admin_actions",
    "indexdef": "CREATE INDEX idx_audit_logs_admin_actions ON public.audit_logs USING btree (action) WHERE ((action)::text ~~ 'SYSTEM_ADMIN_%'::text)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_created_at",
    "indexdef": "CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_table_name",
    "indexdef": "CREATE INDEX idx_audit_logs_table_name ON public.audit_logs USING btree (table_name)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_tenant_action",
    "indexdef": "CREATE INDEX idx_audit_logs_tenant_action ON public.audit_logs USING btree (tenant_id, action, created_at DESC)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_tenant_id",
    "indexdef": "CREATE INDEX idx_audit_logs_tenant_id ON public.audit_logs USING btree (tenant_id)"
  },
  {
    "tablename": "audit_logs",
    "indexname": "idx_audit_logs_user_id",
    "indexdef": "CREATE INDEX idx_audit_logs_user_id ON public.audit_logs USING btree (user_id)"
  },
  {
    "tablename": "landing_page_assets",
    "indexname": "idx_assets_config",
    "indexdef": "CREATE INDEX idx_assets_config ON public.landing_page_assets USING btree (config_id)"
  },
  {
    "tablename": "landing_page_assets",
    "indexname": "idx_assets_tenant",
    "indexdef": "CREATE INDEX idx_assets_tenant ON public.landing_page_assets USING btree (tenant_id)"
  },
  {
    "tablename": "landing_page_assets",
    "indexname": "idx_assets_type",
    "indexdef": "CREATE INDEX idx_assets_type ON public.landing_page_assets USING btree (asset_type)"
  },
  {
    "tablename": "landing_page_assets",
    "indexname": "landing_page_assets_pkey",
    "indexdef": "CREATE UNIQUE INDEX landing_page_assets_pkey ON public.landing_page_assets USING btree (id)"
  },
  {
    "tablename": "landing_page_assets",
    "indexname": "unique_file_path",
    "indexdef": "CREATE UNIQUE INDEX unique_file_path ON public.landing_page_assets USING btree (file_path)"
  },
  {
    "tablename": "landing_page_configs",
    "indexname": "idx_landing_page_configs_status",
    "indexdef": "CREATE INDEX idx_landing_page_configs_status ON public.landing_page_configs USING btree (status) WHERE ((status)::text = 'published'::text)"
  },
  {
    "tablename": "landing_page_configs",
    "indexname": "idx_landing_page_configs_tenant",
    "indexdef": "CREATE INDEX idx_landing_page_configs_tenant ON public.landing_page_configs USING btree (tenant_id)"
  },
  {
    "tablename": "landing_page_configs",
    "indexname": "landing_page_configs_pkey",
    "indexdef": "CREATE UNIQUE INDEX landing_page_configs_pkey ON public.landing_page_configs USING btree (id)"
  },
  {
    "tablename": "landing_page_configs",
    "indexname": "unique_tenant_landing_page",
    "indexdef": "CREATE UNIQUE INDEX unique_tenant_landing_page ON public.landing_page_configs USING btree (tenant_id)"
  },
  {
    "tablename": "landing_page_sections",
    "indexname": "idx_sections_config_order",
    "indexdef": "CREATE INDEX idx_sections_config_order ON public.landing_page_sections USING btree (config_id, display_order)"
  },
  {
    "tablename": "landing_page_sections",
    "indexname": "idx_sections_visible",
    "indexdef": "CREATE INDEX idx_sections_visible ON public.landing_page_sections USING btree (config_id, is_visible) WHERE (is_visible = true)"
  },
  {
    "tablename": "landing_page_sections",
    "indexname": "landing_page_sections_pkey",
    "indexdef": "CREATE UNIQUE INDEX landing_page_sections_pkey ON public.landing_page_sections USING btree (id)"
  },
  {
    "tablename": "landing_page_sections",
    "indexname": "unique_section_key_per_config",
    "indexdef": "CREATE UNIQUE INDEX unique_section_key_per_config ON public.landing_page_sections USING btree (config_id, section_key)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_active",
    "indexdef": "CREATE INDEX idx_persistent_sessions_active ON public.persistent_sessions USING btree (user_id, is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_admin",
    "indexdef": "CREATE INDEX idx_persistent_sessions_admin ON public.persistent_sessions USING btree (admin_id) WHERE (is_admin_session = true)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_expires_at",
    "indexdef": "CREATE INDEX idx_persistent_sessions_expires_at ON public.persistent_sessions USING btree (expires_at)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_last_activity",
    "indexdef": "CREATE INDEX idx_persistent_sessions_last_activity ON public.persistent_sessions USING btree (last_activity DESC)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_session_id",
    "indexdef": "CREATE INDEX idx_persistent_sessions_session_id ON public.persistent_sessions USING btree (session_id)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_tenant_id",
    "indexdef": "CREATE INDEX idx_persistent_sessions_tenant_id ON public.persistent_sessions USING btree (tenant_id)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "idx_persistent_sessions_user_id",
    "indexdef": "CREATE INDEX idx_persistent_sessions_user_id ON public.persistent_sessions USING btree (user_id)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "persistent_sessions_pkey",
    "indexdef": "CREATE UNIQUE INDEX persistent_sessions_pkey ON public.persistent_sessions USING btree (id)"
  },
  {
    "tablename": "persistent_sessions",
    "indexname": "persistent_sessions_session_id_key",
    "indexdef": "CREATE UNIQUE INDEX persistent_sessions_session_id_key ON public.persistent_sessions USING btree (session_id)"
  },
  {
    "tablename": "session_devices",
    "indexname": "idx_session_devices_fingerprint",
    "indexdef": "CREATE INDEX idx_session_devices_fingerprint ON public.session_devices USING btree (device_fingerprint)"
  },
  {
    "tablename": "session_devices",
    "indexname": "idx_session_devices_last_seen",
    "indexdef": "CREATE INDEX idx_session_devices_last_seen ON public.session_devices USING btree (last_seen DESC)"
  },
  {
    "tablename": "session_devices",
    "indexname": "idx_session_devices_trusted",
    "indexdef": "CREATE INDEX idx_session_devices_trusted ON public.session_devices USING btree (is_trusted) WHERE (is_trusted = true)"
  },
  {
    "tablename": "session_devices",
    "indexname": "idx_session_devices_user_id",
    "indexdef": "CREATE INDEX idx_session_devices_user_id ON public.session_devices USING btree (user_id)"
  },
  {
    "tablename": "session_devices",
    "indexname": "session_devices_device_fingerprint_key",
    "indexdef": "CREATE UNIQUE INDEX session_devices_device_fingerprint_key ON public.session_devices USING btree (device_fingerprint)"
  },
  {
    "tablename": "session_devices",
    "indexname": "session_devices_pkey",
    "indexdef": "CREATE UNIQUE INDEX session_devices_pkey ON public.session_devices USING btree (id)"
  },
  {
    "tablename": "system_admin_activity",
    "indexname": "idx_admin_activity_action",
    "indexdef": "CREATE INDEX idx_admin_activity_action ON public.system_admin_activity USING btree (action)"
  },
  {
    "tablename": "system_admin_activity",
    "indexname": "idx_admin_activity_admin",
    "indexdef": "CREATE INDEX idx_admin_activity_admin ON public.system_admin_activity USING btree (admin_id)"
  },
  {
    "tablename": "system_admin_activity",
    "indexname": "idx_admin_activity_created",
    "indexdef": "CREATE INDEX idx_admin_activity_created ON public.system_admin_activity USING btree (created_at DESC)"
  },
  {
    "tablename": "system_admin_activity",
    "indexname": "idx_admin_activity_resource",
    "indexdef": "CREATE INDEX idx_admin_activity_resource ON public.system_admin_activity USING btree (resource_type, resource_id)"
  },
  {
    "tablename": "system_admin_activity",
    "indexname": "system_admin_activity_pkey",
    "indexdef": "CREATE UNIQUE INDEX system_admin_activity_pkey ON public.system_admin_activity USING btree (id)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_active",
    "indexdef": "CREATE INDEX idx_system_admins_active ON public.system_admins USING btree (is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_auth_user",
    "indexdef": "CREATE INDEX idx_system_admins_auth_user ON public.system_admins USING btree (auth_user_id)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_created_at",
    "indexdef": "CREATE INDEX idx_system_admins_created_at ON public.system_admins USING btree (created_at DESC)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_email",
    "indexdef": "CREATE INDEX idx_system_admins_email ON public.system_admins USING btree (email)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_last_login",
    "indexdef": "CREATE INDEX idx_system_admins_last_login ON public.system_admins USING btree (last_login DESC)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_level",
    "indexdef": "CREATE INDEX idx_system_admins_level ON public.system_admins USING btree (admin_level)"
  },
  {
    "tablename": "system_admins",
    "indexname": "idx_system_admins_status",
    "indexdef": "CREATE INDEX idx_system_admins_status ON public.system_admins USING btree (status) WHERE (deleted_at IS NULL)"
  },
  {
    "tablename": "system_admins",
    "indexname": "system_admins_auth_user_id_key",
    "indexdef": "CREATE UNIQUE INDEX system_admins_auth_user_id_key ON public.system_admins USING btree (auth_user_id)"
  },
  {
    "tablename": "system_admins",
    "indexname": "system_admins_email_key",
    "indexdef": "CREATE UNIQUE INDEX system_admins_email_key ON public.system_admins USING btree (email)"
  },
  {
    "tablename": "system_admins",
    "indexname": "system_admins_pkey",
    "indexdef": "CREATE UNIQUE INDEX system_admins_pkey ON public.system_admins USING btree (id)"
  },
  {
    "tablename": "tenant_chat_examples",
    "indexname": "idx_chat_examples_tenant",
    "indexdef": "CREATE INDEX idx_chat_examples_tenant ON public.tenant_chat_examples USING btree (tenant_id, is_active)"
  },
  {
    "tablename": "tenant_chat_examples",
    "indexname": "tenant_chat_examples_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenant_chat_examples_pkey ON public.tenant_chat_examples USING btree (id)"
  },
  {
    "tablename": "tenant_context_audit",
    "indexname": "idx_tenant_context_audit_action",
    "indexdef": "CREATE INDEX idx_tenant_context_audit_action ON public.tenant_context_audit USING btree (action)"
  },
  {
    "tablename": "tenant_context_audit",
    "indexname": "idx_tenant_context_audit_created_at",
    "indexdef": "CREATE INDEX idx_tenant_context_audit_created_at ON public.tenant_context_audit USING btree (created_at DESC)"
  },
  {
    "tablename": "tenant_context_audit",
    "indexname": "idx_tenant_context_audit_tenant_id",
    "indexdef": "CREATE INDEX idx_tenant_context_audit_tenant_id ON public.tenant_context_audit USING btree (tenant_id)"
  },
  {
    "tablename": "tenant_context_audit",
    "indexname": "idx_tenant_context_audit_user_id",
    "indexdef": "CREATE INDEX idx_tenant_context_audit_user_id ON public.tenant_context_audit USING btree (user_id)"
  },
  {
    "tablename": "tenant_context_audit",
    "indexname": "tenant_context_audit_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenant_context_audit_pkey ON public.tenant_context_audit USING btree (id)"
  },
  {
    "tablename": "tenant_domain_restrictions",
    "indexname": "idx_tenant_domain_restrictions_active",
    "indexdef": "CREATE INDEX idx_tenant_domain_restrictions_active ON public.tenant_domain_restrictions USING btree (is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "tenant_domain_restrictions",
    "indexname": "idx_tenant_domain_restrictions_domain",
    "indexdef": "CREATE INDEX idx_tenant_domain_restrictions_domain ON public.tenant_domain_restrictions USING btree (domain)"
  },
  {
    "tablename": "tenant_domain_restrictions",
    "indexname": "idx_tenant_domain_restrictions_tenant",
    "indexdef": "CREATE INDEX idx_tenant_domain_restrictions_tenant ON public.tenant_domain_restrictions USING btree (tenant_id)"
  },
  {
    "tablename": "tenant_domain_restrictions",
    "indexname": "idx_unique_tenant_domain",
    "indexdef": "CREATE UNIQUE INDEX idx_unique_tenant_domain ON public.tenant_domain_restrictions USING btree (tenant_id, domain, restriction_type) WHERE (is_active = true)"
  },
  {
    "tablename": "tenant_domain_restrictions",
    "indexname": "tenant_domain_restrictions_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenant_domain_restrictions_pkey ON public.tenant_domain_restrictions USING btree (id)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_tenant_invitations_code",
    "indexdef": "CREATE INDEX idx_tenant_invitations_code ON public.tenant_invitations USING btree (invitation_code)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_tenant_invitations_email",
    "indexdef": "CREATE INDEX idx_tenant_invitations_email ON public.tenant_invitations USING btree (email)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_tenant_invitations_expires_at",
    "indexdef": "CREATE INDEX idx_tenant_invitations_expires_at ON public.tenant_invitations USING btree (expires_at)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_tenant_invitations_tenant_id",
    "indexdef": "CREATE INDEX idx_tenant_invitations_tenant_id ON public.tenant_invitations USING btree (tenant_id)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_tenant_invitations_used_at",
    "indexdef": "CREATE INDEX idx_tenant_invitations_used_at ON public.tenant_invitations USING btree (used_at)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "idx_unique_active_invitation",
    "indexdef": "CREATE UNIQUE INDEX idx_unique_active_invitation ON public.tenant_invitations USING btree (tenant_id, email) WHERE (used_at IS NULL)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "tenant_invitations_invitation_code_key",
    "indexdef": "CREATE UNIQUE INDEX tenant_invitations_invitation_code_key ON public.tenant_invitations USING btree (invitation_code)"
  },
  {
    "tablename": "tenant_invitations",
    "indexname": "tenant_invitations_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenant_invitations_pkey ON public.tenant_invitations USING btree (id)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "idx_tenant_templates_industry",
    "indexdef": "CREATE INDEX idx_tenant_templates_industry ON public.tenant_templates USING btree (industry)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "idx_tenant_templates_is_active",
    "indexdef": "CREATE INDEX idx_tenant_templates_is_active ON public.tenant_templates USING btree (is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "idx_tenant_templates_is_default",
    "indexdef": "CREATE INDEX idx_tenant_templates_is_default ON public.tenant_templates USING btree (is_default) WHERE (is_default = true)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "idx_tenant_templates_slug",
    "indexdef": "CREATE INDEX idx_tenant_templates_slug ON public.tenant_templates USING btree (slug)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "tenant_templates_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenant_templates_pkey ON public.tenant_templates USING btree (id)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "tenant_templates_schema_name_key",
    "indexdef": "CREATE UNIQUE INDEX tenant_templates_schema_name_key ON public.tenant_templates USING btree (schema_name)"
  },
  {
    "tablename": "tenant_templates",
    "indexname": "tenant_templates_slug_key",
    "indexdef": "CREATE UNIQUE INDEX tenant_templates_slug_key ON public.tenant_templates USING btree (slug)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_deleted",
    "indexdef": "CREATE INDEX idx_tenants_deleted ON public.tenants USING btree (deleted_at) WHERE (deleted_at IS NOT NULL)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_provisioning_status",
    "indexdef": "CREATE INDEX idx_tenants_provisioning_status ON public.tenants USING btree (provisioning_status) WHERE ((provisioning_status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'failed'::character varying])::text[]))"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_schema_name",
    "indexdef": "CREATE INDEX idx_tenants_schema_name ON public.tenants USING btree (schema_name)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_status",
    "indexdef": "CREATE INDEX idx_tenants_status ON public.tenants USING btree (status)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_subdomain",
    "indexdef": "CREATE INDEX idx_tenants_subdomain ON public.tenants USING btree (subdomain)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_subdomain_unique",
    "indexdef": "CREATE INDEX idx_tenants_subdomain_unique ON public.tenants USING btree (subdomain) WHERE (subdomain IS NOT NULL)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_subscription_tier",
    "indexdef": "CREATE INDEX idx_tenants_subscription_tier ON public.tenants USING btree (subscription_tier) WHERE (subscription_tier IS NOT NULL)"
  },
  {
    "tablename": "tenants",
    "indexname": "idx_tenants_template_id",
    "indexdef": "CREATE INDEX idx_tenants_template_id ON public.tenants USING btree (template_id)"
  },
  {
    "tablename": "tenants",
    "indexname": "tenants_pkey",
    "indexdef": "CREATE UNIQUE INDEX tenants_pkey ON public.tenants USING btree (id)"
  },
  {
    "tablename": "tenants",
    "indexname": "tenants_schema_name_key",
    "indexdef": "CREATE UNIQUE INDEX tenants_schema_name_key ON public.tenants USING btree (schema_name)"
  },
  {
    "tablename": "tenants",
    "indexname": "tenants_subdomain_key",
    "indexdef": "CREATE UNIQUE INDEX tenants_subdomain_key ON public.tenants USING btree (subdomain)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "idx_user_tenant_mapping_active",
    "indexdef": "CREATE INDEX idx_user_tenant_mapping_active ON public.user_tenant_mapping USING btree (is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "idx_user_tenant_mapping_role",
    "indexdef": "CREATE INDEX idx_user_tenant_mapping_role ON public.user_tenant_mapping USING btree (tenant_id, role) WHERE (is_active = true)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "idx_user_tenant_mapping_tenant_id",
    "indexdef": "CREATE INDEX idx_user_tenant_mapping_tenant_id ON public.user_tenant_mapping USING btree (tenant_id)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "idx_user_tenant_mapping_user_id",
    "indexdef": "CREATE INDEX idx_user_tenant_mapping_user_id ON public.user_tenant_mapping USING btree (user_id)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "user_tenant_mapping_pkey",
    "indexdef": "CREATE UNIQUE INDEX user_tenant_mapping_pkey ON public.user_tenant_mapping USING btree (id)"
  },
  {
    "tablename": "user_tenant_mapping",
    "indexname": "user_tenant_mapping_user_id_tenant_id_key",
    "indexdef": "CREATE UNIQUE INDEX user_tenant_mapping_user_id_tenant_id_key ON public.user_tenant_mapping USING btree (user_id, tenant_id)"
  }
]