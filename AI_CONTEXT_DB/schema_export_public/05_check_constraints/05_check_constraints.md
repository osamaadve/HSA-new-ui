[
  {
    "table_name": "landing_page_assets",
    "constraint_name": "landing_page_assets_asset_type_check",
    "check_clause": "((asset_type)::text = ANY ((ARRAY['logo'::character varying, 'hero_image'::character varying, 'section_image'::character varying, 'icon'::character varying, 'background'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_assets",
    "constraint_name": "landing_page_assets_file_size_check",
    "check_clause": "((file_size > 0) AND (file_size <= 5242880))"
  },
  {
    "table_name": "landing_page_assets",
    "constraint_name": "landing_page_assets_mime_type_check",
    "check_clause": "((mime_type)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying, 'image/webp'::character varying, 'image/svg+xml'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_color_accent_check",
    "check_clause": "((color_accent)::text ~ '^#[0-9A-Fa-f]{6}$'::text)"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_color_background_check",
    "check_clause": "((color_background)::text ~ '^#[0-9A-Fa-f]{6}$'::text)"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_color_primary_check",
    "check_clause": "((color_primary)::text ~ '^#[0-9A-Fa-f]{6}$'::text)"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_color_secondary_check",
    "check_clause": "((color_secondary)::text ~ '^#[0-9A-Fa-f]{6}$'::text)"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_cta_size_check",
    "check_clause": "((cta_size)::text = ANY ((ARRAY['sm'::character varying, 'default'::character varying, 'lg'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_cta_style_check",
    "check_clause": "((cta_style)::text = ANY ((ARRAY['primary'::character varying, 'secondary'::character varying, 'outline'::character varying, 'ghost'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_logo_position_check",
    "check_clause": "((logo_position)::text = ANY ((ARRAY['header'::character varying, 'hero'::character varying, 'footer'::character varying, 'none'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_configs",
    "constraint_name": "landing_page_configs_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['draft'::character varying, 'published'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_sections",
    "constraint_name": "landing_page_sections_section_type_check",
    "check_clause": "((section_type)::text = ANY ((ARRAY['hero'::character varying, 'features'::character varying, 'services'::character varying, 'about'::character varying, 'statistics'::character varying, 'testimonials'::character varying, 'faq'::character varying, 'contact'::character varying, 'custom'::character varying])::text[]))"
  },
  {
    "table_name": "landing_page_sections",
    "constraint_name": "positive_display_order",
    "check_clause": "(display_order > 0)"
  },
  {
    "table_name": "session_devices",
    "constraint_name": "session_devices_device_type_check",
    "check_clause": "((device_type)::text = ANY ((ARRAY['web'::character varying, 'mobile'::character varying, 'tablet'::character varying, 'desktop'::character varying])::text[]))"
  },
  {
    "table_name": "system_admins",
    "constraint_name": "system_admins_admin_level_check",
    "check_clause": "((admin_level)::text = ANY ((ARRAY['super_admin'::character varying, 'admin'::character varying, 'support'::character varying])::text[]))"
  },
  {
    "table_name": "system_admins",
    "constraint_name": "system_admins_email_check",
    "check_clause": "((email)::text ~ '^[^@]+@[^@]+\\.[^@]+$'::text)"
  },
  {
    "table_name": "system_admins",
    "constraint_name": "system_admins_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying, 'inactive'::character varying, 'pending'::character varying])::text[]))"
  },
  {
    "table_name": "tenant_chat_examples",
    "constraint_name": "tenant_chat_examples_language_check",
    "check_clause": "(language = ANY (ARRAY['ar'::text, 'en'::text]))"
  },
  {
    "table_name": "tenant_chat_examples",
    "constraint_name": "tenant_chat_examples_scenario_type_check",
    "check_clause": "(scenario_type = ANY (ARRAY['greeting'::text, 'problem_report'::text, 'confirmation'::text, 'escalation'::text, 'vague_query'::text, 'follow_up'::text, 'faq'::text]))"
  },
  {
    "table_name": "tenant_context_audit",
    "constraint_name": "tenant_context_audit_action_check",
    "check_clause": "(action = ANY (ARRAY['set_schema_context'::text, 'clear_context'::text, 'validate_context'::text]))"
  },
  {
    "table_name": "tenant_domain_restrictions",
    "constraint_name": "tenant_domain_restrictions_domain_check",
    "check_clause": "(length((domain)::text) >= 3)"
  },
  {
    "table_name": "tenant_domain_restrictions",
    "constraint_name": "tenant_domain_restrictions_restriction_type_check",
    "check_clause": "((restriction_type)::text = ANY ((ARRAY['allowed'::character varying, 'blocked'::character varying])::text[]))"
  },
  {
    "table_name": "tenant_invitations",
    "constraint_name": "tenant_invitations_email_check",
    "check_clause": "((email)::text ~ '^[^@]+@[^@]+\\.[^@]+$'::text)"
  },
  {
    "table_name": "tenant_invitations",
    "constraint_name": "tenant_invitations_role_check",
    "check_clause": "((role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying, 'support_agent'::character varying, 'customer'::character varying])::text[]))"
  },
  {
    "table_name": "tenant_templates",
    "constraint_name": "chk_schema_name_format",
    "check_clause": "(((schema_name)::text ~ '^template_[a-z0-9_]+$'::text) OR ((schema_name)::text = 'template'::text))"
  },
  {
    "table_name": "tenant_templates",
    "constraint_name": "chk_slug_format",
    "check_clause": "((slug)::text ~ '^[a-z0-9-]+$'::text)"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_mode_check",
    "check_clause": "((mode)::text = ANY ((ARRAY['single'::character varying, 'multi'::character varying])::text[]))"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_name_check",
    "check_clause": "(length((name)::text) >= 2)"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_provisioning_status_check",
    "check_clause": "((provisioning_status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'failed'::character varying])::text[]))"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_schema_name_check",
    "check_clause": "((schema_name)::text ~ '^tenant_[a-z0-9_]+$'::text)"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['active'::character varying, 'suspended'::character varying, 'archived'::character varying])::text[]))"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_subdomain_check",
    "check_clause": "((subdomain)::text ~ '^[a-z0-9]+([a-z0-9\\-]*[a-z0-9])?$'::text)"
  },
  {
    "table_name": "tenants",
    "constraint_name": "tenants_subscription_tier_check",
    "check_clause": "((subscription_tier)::text = ANY ((ARRAY['starter'::character varying, 'professional'::character varying, 'enterprise'::character varying])::text[]))"
  },
  {
    "table_name": "user_tenant_mapping",
    "constraint_name": "user_tenant_mapping_role_check",
    "check_clause": "((role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying, 'support_agent'::character varying, 'customer'::character varying])::text[]))"
  }
]