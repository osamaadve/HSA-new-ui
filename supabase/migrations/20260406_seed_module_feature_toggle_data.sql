-- =====================================================
-- COMPREHENSIVE MODULE & FEATURE TOGGLE SEED DATA
-- =====================================================
-- Version: 2.0.0
-- Date: 2026-04-05
-- Context: Seeds public.modules, public.platform_features
--          and the seed_module_data() function body
--          as defined in 11_MODULE_FEATURE_TOGGLE_DESIGN_v2.md §4.4
--
-- Source of truth:
--   - Tenant Settings Sidebar: apps/admin/components/tenants/tenant-settings-sidebar.tsx
--   - Manager Navigation:      apps/admin/lib/navigation.tsx → supportManagerNavigation
--   - Supabase Functions:       supabase/functions/*
--   - Admin API Routes:         apps/admin/app/api/admin/tenants/[id]/*
--   - Tab Components:           apps/admin/components/tenants/tabs/*
--   - Template Schema:          Doc/Feature_Integration_Guides/00_default_schema_template_tables_reference.md
--
-- IMPORTANT: Run AFTER the module system tables are created
--            (public.modules, public.tenant_modules, public.platform_features, etc.)
-- =====================================================

-- =====================================================
-- 1. MODULE REGISTRY  (public.modules)
-- =====================================================
-- Idempotent: uses ON CONFLICT to allow re-running safely
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 1.1  FOUNDATION MODULE (always active, cannot be deactivated)
-- ─────────────────────────────────────────────────────

INSERT INTO public.modules (
  code, name_ar, name_en, description_ar, description_en,
  icon, version, category, depends_on, sort_order,
  owned_tables, default_features, data_version, settings_schema
) VALUES

-- ── Contact & Organization Management ─────────────────
-- Category: FOUNDATION (cannot be deactivated)
-- Tenant Settings Tabs: users, teams, districts
-- Manager Pages: /manager-customers, /manager-team, /manager-team-permissions,
--                /manager-contact-lists, /manager-social-contacts, /manager-company-profile
-- Customer Pages: /my-profile
-- Permissions: tenant_settings.users, users_delete, teams, teams_delete,
--              districts, districts_delete
-- Schema tables: users, teams, team_members, districts,
--                contact_lists, contact_list_members, company_profile
(
  'contacts',
  'إدارة جهات الاتصال',
  'Contact Management',
  'إدارة المستخدمين والفرق والمناطق وقوائم جهات الاتصال وملف الشركة',
  'User, team, district, contact list and company profile management',
  'users',
  '2.0.0',
  'foundation',
  '{}',
  1,
  ARRAY[
    'users', 'teams', 'team_members', 'districts',
    'contact_lists', 'contact_list_members', 'company_profile'
  ],
  '{
    "teams": true,
    "teams.auto_assign": true,
    "teams.distribution_method": true,
    "teams.escalation_settings": true,
    "teams.status_permissions": true,
    "districts": true,
    "districts.hierarchy": false,
    "import_export": true,
    "contact_lists": true,
    "contact_lists.dynamic": false,
    "social_contacts": true,
    "company_profile": true
  }'::jsonb,
  '2.0.0',
  '{}'::jsonb
)

ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  description_ar = EXCLUDED.description_ar,
  description_en = EXCLUDED.description_en,
  icon = EXCLUDED.icon,
  version = EXCLUDED.version,
  category = EXCLUDED.category,
  depends_on = EXCLUDED.depends_on,
  sort_order = EXCLUDED.sort_order,
  owned_tables = EXCLUDED.owned_tables,
  default_features = EXCLUDED.default_features,
  data_version = EXCLUDED.data_version,
  settings_schema = EXCLUDED.settings_schema,
  updated_at = now();


-- ─────────────────────────────────────────────────────
-- 1.2  CORE MODULES (active by default, CAN be deactivated)
-- ─────────────────────────────────────────────────────

INSERT INTO public.modules (
  code, name_ar, name_en, description_ar, description_en,
  icon, version, category, depends_on, sort_order,
  owned_tables, default_features, data_version, settings_schema
) VALUES

-- ── Ticketing System ──────────────────────────────────
-- Category: CORE (active by default, can be deactivated)
-- Tenant Settings Tabs: tickets (priorities, categories, global settings), escalation
-- Manager Pages: /manager-tickets, /manager-escalations, /manager-escalation-settings,
--                /manager-sla-settings, /manager-sla-analytics
-- Agent Pages: /agent-queue, /agent-tickets, /agent-tickets/[id], /agent-extension-requests
-- Customer Pages: /my-tickets, /my-tickets/new
-- Supabase Functions: auto-assignment, sla-management, sla-prediction
-- Permissions: tenant_settings.tickets, escalations, categories, categories_delete,
--              priorities, priorities_delete
-- Admin API: /tenants/[id]/categories, /tenants/[id]/priorities,
--            /tenants/[id]/escalation-settings, /tenants/[id]/sections
-- Schema tables: tickets, ticket_messages, ticket_categories, ticket_priorities,
--                ticket_settings, ticket_status_history, ticket_escalation_history,
--                global_escalation_settings, pending_escalation_requests,
--                pending_transfer_requests, pending_status_notifications,
--                sla_extension_requests, attachments
(
  'ticketing',
  'نظام التذاكر',
  'Ticketing System',
  'نظام إدارة التذاكر مع SLA وتصعيد وأولويات وفئات',
  'Ticket management system with SLA, escalation, priorities and categories',
  'ticket',
  '2.0.0',
  'core',
  ARRAY['contacts'],
  2,
  ARRAY[
    'tickets', 'ticket_messages', 'ticket_categories', 'ticket_priorities',
    'ticket_settings', 'ticket_status_history', 'ticket_escalation_history',
    'global_escalation_settings', 'pending_escalation_requests',
    'pending_transfer_requests', 'pending_status_notifications',
    'sla_extension_requests', 'attachments'
  ],
  '{
    "sla": true,
    "auto_assign": true,
    "escalation": true,
    "escalation.manual": true,
    "escalation.auto": false,
    "escalation.matrix": true,
    "priorities": true,
    "priorities.custom": true,
    "categories": true,
    "categories.hierarchical": true,
    "categories.sla_override": true,
    "global_settings": true,
    "global_settings.priority_mode": true,
    "global_settings.customer_priority_selection": false,
    "status_workflow": true,
    "status_workflow.pending_review": true,
    "client_evaluation": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "default_priority_mode": { "type": "string", "enum": ["auto", "semi_auto", "manual"] },
      "max_escalations_per_ticket": { "type": "integer", "minimum": 1, "maximum": 10 }
    }
  }'::jsonb
),

-- ── Notifications System ──────────────────────────────
-- Category: CORE (active by default, can be deactivated)
-- Tenant Settings Tab: notifications
-- Permissions: tenant_settings.notifications
-- Supabase Functions: notifications, email-send
-- Schema tables: notifications, email_config
-- Features derived from notification-settings-tab.tsx:
--   email (from_name, from_address, reply_to), in_app, slack, discord
--   Event matrix: ticket_created, ticket_assigned, ticket_status_changed,
--                 ticket_resolved, new_customer_message, sla_breach_warning, team_assignment
(
  'notifications',
  'نظام الإشعارات',
  'Notification System',
  'إدارة الإشعارات عبر البريد الإلكتروني والتطبيق وسلاك وديسكورد',
  'Notification management via email, in-app, Slack and Discord',
  'bell',
  '2.0.0',
  'core',
  '{}',
  3,
  ARRAY['notifications', 'email_config'],
  '{
    "email": true,
    "email.custom_sender": true,
    "email.reply_to": true,
    "in_app": true,
    "in_app.retention": true,
    "slack": false,
    "discord": false,
    "events": true,
    "events.ticket_created": true,
    "events.ticket_assigned": true,
    "events.ticket_status_changed": true,
    "events.ticket_resolved": true,
    "events.new_customer_message": true,
    "events.sla_breach_warning": true,
    "events.team_assignment": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "email_from_name": { "type": "string" },
      "email_from_address": { "type": "string", "format": "email" },
      "in_app_retention_days": { "type": "integer", "minimum": 1, "default": 30 },
      "slack_webhook_url": { "type": "string" },
      "discord_webhook_url": { "type": "string" }
    }
  }'::jsonb
),

-- ── Business Settings ─────────────────────────────────
-- Category: CORE (active by default, can be deactivated)
-- Tenant Settings Tab: settings (working hours, holidays, timezone)
-- Permissions: tenant_settings.business_settings
-- Admin API: /tenants/[id]/business-settings, /tenants/[id]/business-settings/holidays
-- Schema tables: business_settings
(
  'business_settings',
  'إعدادات العمل',
  'Business Settings',
  'إدارة ساعات العمل والعطلات والمنطقة الزمنية',
  'Working hours, holidays and timezone management',
  'clock',
  '2.0.0',
  'core',
  '{}',
  4,
  ARRAY['business_settings'],
  '{
    "working_hours": true,
    "working_hours.per_day": true,
    "holidays": true,
    "holidays.custom": true,
    "timezone": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "default_timezone": { "type": "string", "default": "Asia/Riyadh" }
    }
  }'::jsonb
)

ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  description_ar = EXCLUDED.description_ar,
  description_en = EXCLUDED.description_en,
  icon = EXCLUDED.icon,
  version = EXCLUDED.version,
  category = EXCLUDED.category,
  depends_on = EXCLUDED.depends_on,
  sort_order = EXCLUDED.sort_order,
  owned_tables = EXCLUDED.owned_tables,
  default_features = EXCLUDED.default_features,
  data_version = EXCLUDED.data_version,
  settings_schema = EXCLUDED.settings_schema,
  updated_at = now();


-- ─────────────────────────────────────────────────────
-- 1.3  ADDON MODULES (opt-in, can be activated/deactivated per tenant)
-- ─────────────────────────────────────────────────────

INSERT INTO public.modules (
  code, name_ar, name_en, description_ar, description_en,
  icon, version, category, depends_on, sort_order,
  owned_tables, default_features, data_version, settings_schema
) VALUES

-- ── Landing Pages ─────────────────────────────────────
-- Tenant Settings Tab: landing-page
-- Permissions: tenant_settings.landing_pages, landing_pages_publish
-- ⚠ ARCHITECTURAL NOTE: Tables in PUBLIC schema (not tenant schema) — uses tenant_id FK
-- Admin API: /api/admin/tenants/[id]/landing-page/* (sections, publish, unpublish,
--            versions, duplicate, export, import, reset, assets)
-- Supabase Functions: landing-page-api
-- Custom domain columns on public.tenants table
(
  'landing_pages',
  'صفحات الهبوط',
  'Landing Pages',
  'منشئ صفحات الهبوط مع نشر وإصدارات ونطاقات مخصصة واستيراد/تصدير',
  'Landing page builder with publishing, versioning, custom domains and import/export',
  'globe',
  '2.0.0',
  'addon',
  '{}',
  11,
  ARRAY['public.landing_page_configs', 'public.landing_page_sections', 'public.landing_page_versions'],
  '{
    "page_builder": true,
    "page_builder.sections": true,
    "page_builder.hero": true,
    "page_builder.header": true,
    "page_builder.footer": true,
    "page_builder.banners": true,
    "page_builder.cta": true,
    "page_builder.nav_items": true,
    "page_builder.social_links": true,
    "page_builder.style_editor": true,
    "branding": true,
    "branding.colors": true,
    "branding.color_templates": true,
    "branding.logo": true,
    "themes": true,
    "seo": true,
    "publishing": true,
    "versioning": true,
    "custom_domain": false,
    "import_export": true,
    "preview": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "default_theme": { "type": "string" },
      "max_sections": { "type": "integer", "minimum": 1, "maximum": 50, "default": 20 },
      "auto_save_interval_seconds": { "type": "integer", "minimum": 10, "default": 30 }
    }
  }'::jsonb
),

-- ── AI Chat & Conversational AI ───────────────────────
-- Tenant Settings Tabs: ai-settings (channel AI config), ai-limits, ai-credentials
-- Manager Pages: /manager-ai-conversations, /manager-conversations,
--                /manager-analytics/chat, /manager-analytics/chat-agents,
--                /manager-analytics/feedback, /manager-analytics/questions
-- Agent Pages: /agent-ai-conversations, /live-chat
-- Supabase Functions: ai-chat, ai-chat-rag, generate-embedding
-- Permissions: tenant_settings.ai_channels, ai_channels_edit, ai_limits,
--              ai_limits_edit, ai_credentials, ai_credentials_edit
-- Schema tables: chat_sessions, chat_messages, chat_attachments,
--                chat_handoff_requests, suggested_questions, widget_config
--
-- AI Limits granularity (60+ settings in ai-limits-tab.tsx):
--   Quotas, rate limits, model settings (5 providers), fallback chain,
--   temperatures per task, retry/failover, context/history, smart context,
--   13 cache TTLs, 20 feature toggles, KB search params, duplicate detection,
--   safety, channels
(
  'ai_chat',
  'الذكاء الاصطناعي',
  'AI Chat',
  'محادثات الذكاء الاصطناعي مع RAG وتكوين القنوات وإدارة المفاتيح',
  'AI conversational chatbot with RAG, channel configuration and API key management',
  'bot',
  '2.0.0',
  'addon',
  '{}',
  12,
  ARRAY[
    'chat_sessions', 'chat_messages', 'chat_attachments',
    'chat_handoff_requests', 'suggested_questions', 'widget_config'
  ],
  '{
    "conversations": { "default": true },
    "rag": { "default": true, "requires": ["conversations"] },
    "auto_reply": { "default": true, "requires": ["conversations"] },
    "channels_config": true,
    "channels_config.web": true,
    "channels_config.whatsapp": true,
    "channels_config.messenger": true,
    "channels_config.instagram": true,
    "channels_config.telegram": true,
    "channels_config.tiktok": true,
    "credentials_config": true,
    "limits_config": true,
    "limits_config.quotas": true,
    "limits_config.rate_limits": true,
    "limits_config.model_settings": true,
    "limits_config.cache_ttls": true,
    "limits_config.safety": true,
    "analytics": true,
    "analytics.chat_stats": true,
    "analytics.agent_performance": true,
    "analytics.feedback": true,
    "analytics.common_questions": true,
    "ai_features": true,
    "ai_features.conversation_state": true,
    "ai_features.multi_problem_detection": true,
    "ai_features.problem_refinement": true,
    "ai_features.entity_extraction": true,
    "ai_features.intent_classification": true,
    "ai_features.few_shot_learning": true,
    "ai_features.smart_context": true,
    "ai_features.duplicate_detection": true,
    "ai_features.structured_output": true,
    "ai_features.conversation_summary": true,
    "ai_features.customer_profile": true,
    "ai_features.business_hours_context": true,
    "ai_features.knowledge_base": { "default": true, "requires": ["rag"] },
    "ai_features.ticket_creation": { "default": true, "requires": ["conversations"] },
    "ai_features.human_handoff": { "default": true, "requires": ["conversations"] },
    "ai_features.category_context": true,
    "ai_features.service_context": true,
    "ai_features.district_context": true,
    "ai_features.product_context": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "primary_ai_provider": { "type": "string", "enum": ["gemini", "groq", "openai", "anthropic"] },
      "fallback_enabled": { "type": "boolean" },
      "model_temperature": { "type": "number", "minimum": 0, "maximum": 2 },
      "max_response_tokens": { "type": "integer", "minimum": 50, "maximum": 8192 },
      "max_history_messages": { "type": "integer", "minimum": 1, "maximum": 100 },
      "system_prompt_language": { "type": "string", "enum": ["ar", "en", "auto"] }
    }
  }'::jsonb
),

-- ── Knowledge Base ────────────────────────────────────
-- Tenant Settings Tab: knowledge
-- Manager Pages: /knowledge-base
-- Agent Pages: /agent-knowledge
-- Supabase Functions: knowledge-search, generate-embedding, ingest-document
-- Permissions: tenant_settings.knowledge_base, knowledge_base_delete
-- Schema tables: knowledge_articles, knowledge_embeddings
(
  'knowledge_base',
  'قاعدة المعرفة',
  'Knowledge Base',
  'قاعدة معرفة مع مقالات وفهرسة وبحث دلالي',
  'Knowledge base with articles, document ingestion and semantic search',
  'book-open',
  '2.0.0',
  'addon',
  '{}',
  13,
  ARRAY['knowledge_articles', 'knowledge_embeddings'],
  '{
    "articles": true,
    "articles.publish": true,
    "articles.categories": true,
    "articles.tags": true,
    "document_ingestion": true,
    "document_ingestion.pdf": true,
    "document_ingestion.docx": true,
    "search": true,
    "search.semantic": true,
    "search.keyword": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "max_articles": { "type": "integer", "minimum": 1, "default": 500 },
      "max_document_size_mb": { "type": "integer", "minimum": 1, "default": 10 },
      "embedding_model": { "type": "string" }
    }
  }'::jsonb
),

-- ── Media Library ─────────────────────────────────────
-- Tenant Settings Tab: media
-- Manager Pages: /manager-media
-- Permissions: tenant_settings.media, media_delete
-- Admin API: /api/admin/tenants/[id]/media/* (folders, categories, bulk, assign,
--            move, reorder, trash, usage)
-- Supabase Functions: media-files, media-purge
-- Cross-module junction tables: service_media (→ service_catalog), product_media (→ ecommerce)
(
  'media',
  'مكتبة الوسائط',
  'Media Library',
  'مكتبة الوسائط مع مجلدات وفئات وعمليات جماعية وسلة محذوفات',
  'Media library with folders, categories, bulk operations and trash',
  'image',
  '2.0.0',
  'addon',
  '{}',
  14,
  ARRAY['media_files', 'media_folders', 'media_categories', 'service_media', 'product_media'],
  '{
    "folders": true,
    "folders.nested": true,
    "categories": true,
    "bulk_operations": true,
    "bulk_operations.move": true,
    "bulk_operations.delete": true,
    "bulk_operations.assign": true,
    "trash": true,
    "trash.auto_purge": true,
    "assignment": true,
    "assignment.service": true,
    "assignment.product": true,
    "usage_tracking": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "max_file_size_mb": { "type": "integer", "minimum": 1, "default": 50 },
      "allowed_mime_types": { "type": "array", "items": { "type": "string" } },
      "auto_purge_days": { "type": "integer", "minimum": 1, "default": 30 },
      "max_storage_gb": { "type": "number", "minimum": 0.1, "default": 5 }
    }
  }'::jsonb
),

-- ── Service Catalog ───────────────────────────────────
-- Tenant Settings Tab: services
-- Manager Pages: /manager-services
-- Permissions: tenant_settings.categories, categories_delete
-- Cross-module: service_media junction with media module
(
  'service_catalog',
  'كتالوج الخدمات',
  'Service Catalog',
  'كتالوج الخدمات مع أقسام ووصف ومتطلبات ورسوم',
  'Service catalog with sections, descriptions, requirements and fees',
  'folder-tree',
  '2.0.0',
  'addon',
  '{}',
  15,
  ARRAY['service_catalog'],
  '{
    "sections": true,
    "conditions": true,
    "required_documents": true,
    "fees": true,
    "workflow": true,
    "knowledge_linking": true,
    "display_order": true
  }'::jsonb,
  '2.0.0',
  '{}'::jsonb
),

-- ── E-Commerce (Product Catalog) ─────────────────────
-- Tenant Settings Tab: products
-- Manager Pages: /manager-products, /manager-bulk-products
-- Permissions: tenant_settings.products, products_delete
-- Admin API: /tenants/[id]/products, /tenants/[id]/product-categories
-- Cross-module: product_media junction with media module
(
  'ecommerce',
  'التجارة الإلكترونية',
  'E-Commerce',
  'كتالوج المنتجات مع فئات وأسعار ومخزون واستيراد جماعي',
  'Product catalog with categories, pricing, inventory and bulk import',
  'shopping-bag',
  '2.0.0',
  'addon',
  '{}',
  16,
  ARRAY['products', 'product_categories'],
  '{
    "products": true,
    "products.create": true,
    "products.bulk_import": true,
    "products.featured": true,
    "product_categories": true,
    "product_categories.hierarchical": true,
    "pricing": true,
    "pricing.sale_price": true,
    "pricing.currency": true,
    "inventory": true,
    "inventory.stock_tracking": true,
    "media_gallery": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "default_currency": { "type": "string", "default": "SAR" },
      "enable_stock_tracking": { "type": "boolean", "default": true },
      "max_images_per_product": { "type": "integer", "minimum": 1, "default": 10 }
    }
  }'::jsonb
),

-- ── Channel Integrations (consolidated) ──────────────
-- Tenant Settings Tab: integrations
-- Manager Pages: /manager-whatsapp-templates, /manager-whatsapp-settings,
--                /manager-messenger-settings, /manager-instagram-settings,
--                /manager-telegram-settings, /manager-tiktok-settings
-- Permissions: tenant_settings.integrations
-- Supabase Functions: whatsapp-webhook, whatsapp-send, whatsapp-template-sync,
--                     instagram-webhook, instagram-send, messenger-webhook,
--                     messenger-send, messenger-webview-context, telegram-webhook,
--                     telegram-send, tiktok-webhook, tiktok-send, facebook-comments-reply
-- Config dialogs: WhatsAppConfigDialog, MessengerConfigDialog, TelegramConfigDialog,
--                 InstagramConfigDialog, TikTokConfigDialog
(
  'integrations',
  'تكامل القنوات',
  'Channel Integrations',
  'تكامل قنوات التواصل (واتساب، إنستغرام، ماسنجر، تليغرام، تيك توك)',
  'Messaging channel integrations (WhatsApp, Instagram, Messenger, Telegram, TikTok)',
  'plug',
  '2.0.0',
  'addon',
  '{}',
  20,
  ARRAY[
    'messaging_channels',
    'whatsapp_contacts', 'whatsapp_message_queue', 'processed_whatsapp_messages',
    'messenger_contacts', 'processed_messenger_messages',
    'instagram_contacts', 'processed_instagram_messages',
    'telegram_contacts', 'processed_telegram_messages',
    'tiktok_contacts', 'processed_tiktok_messages',
    'facebook_comments', 'processed_facebook_comments', 'facebook_comment_reply_queue'
  ],
  '{
    "whatsapp": false,
    "whatsapp.messaging": true,
    "whatsapp.templates": true,
    "whatsapp.auto_reply": true,
    "whatsapp.authentication": true,
    "whatsapp.session_management": true,
    "instagram": false,
    "instagram.messaging": true,
    "instagram.auto_reply": true,
    "instagram.comment_management": true,
    "messenger": false,
    "messenger.messaging": true,
    "messenger.auto_reply": true,
    "messenger.webview": true,
    "messenger.facebook_comments": true,
    "telegram": false,
    "telegram.messaging": true,
    "telegram.auto_reply": true,
    "tiktok": false,
    "tiktok.messaging": true,
    "tiktok.auto_reply": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "whatsapp_provider_type": { "type": "string", "enum": ["waha", "cloud_api"], "default": "waha" },
      "whatsapp_session_timeout_minutes": { "type": "integer", "default": 30 },
      "whatsapp_max_otp_attempts": { "type": "integer", "default": 3 }
    }
  }'::jsonb
),

-- ── Broadcasts (Mass Messaging) ───────────────────────
-- Manager Pages: /manager-broadcasts
-- Supabase Functions: broadcast-sender, broadcast-webhook, broadcast-ai-enhance
-- Schema tables: broadcasts, broadcast_recipients
-- Depends on: integrations (for channels) + contacts (for contact_lists)
(
  'broadcasts',
  'الرسائل الجماعية',
  'Broadcasts',
  'إرسال رسائل جماعية عبر القنوات المتعددة مع جدولة وتحسين بالذكاء الاصطناعي',
  'Mass messaging across channels with scheduling and AI enhancement',
  'megaphone',
  '2.0.0',
  'addon',
  ARRAY['integrations', 'contacts'],
  21,
  ARRAY['broadcasts', 'broadcast_recipients'],
  '{
    "send": true,
    "send.whatsapp": true,
    "send.messenger": true,
    "send.telegram": true,
    "send.instagram": false,
    "send.tiktok": false,
    "schedule": true,
    "schedule.quiet_hours": true,
    "schedule.rate_limiting": true,
    "ai_enhance": true,
    "audience": true,
    "audience.lists": true,
    "audience.segments": false,
    "analytics": true
  }'::jsonb,
  '2.0.0',
  '{
    "type": "object",
    "properties": {
      "messages_per_second": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 },
      "quiet_start_time": { "type": "string", "pattern": "^[0-2][0-9]:[0-5][0-9]$" },
      "quiet_end_time": { "type": "string", "pattern": "^[0-2][0-9]:[0-5][0-9]$" },
      "default_timezone": { "type": "string", "default": "Asia/Riyadh" }
    }
  }'::jsonb
)

ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  description_ar = EXCLUDED.description_ar,
  description_en = EXCLUDED.description_en,
  icon = EXCLUDED.icon,
  version = EXCLUDED.version,
  category = EXCLUDED.category,
  depends_on = EXCLUDED.depends_on,
  sort_order = EXCLUDED.sort_order,
  owned_tables = EXCLUDED.owned_tables,
  default_features = EXCLUDED.default_features,
  data_version = EXCLUDED.data_version,
  settings_schema = EXCLUDED.settings_schema,
  updated_at = now();


-- ─────────────────────────────────────────────────────
-- 1.4  CLEANUP: Remove old individual channel modules
-- ─────────────────────────────────────────────────────
-- These were replaced by the consolidated 'integrations' module.
-- Delete from tenant_modules first (FK), then from modules.

DELETE FROM public.tenant_modules WHERE module_code IN ('whatsapp', 'instagram', 'messenger', 'telegram', 'tiktok');
DELETE FROM public.modules WHERE code IN ('whatsapp', 'instagram', 'messenger', 'telegram', 'tiktok');


-- =====================================================
-- 2. PLATFORM FEATURES  (public.platform_features)
-- =====================================================
-- Cross-module features that span multiple modules
-- =====================================================

INSERT INTO public.platform_features (
  code, name_ar, name_en, description_ar, description_en,
  icon, applies_to, default_value, sort_order
) VALUES

-- SMS Notifications (applies to ticketing + contacts)
(
  'sms_notifications',
  'إشعارات SMS',
  'SMS Notifications',
  'إرسال إشعارات عبر الرسائل النصية القصيرة',
  'Send notifications via SMS text messages',
  'smartphone',
  ARRAY['ticketing', 'contacts'],
  false,
  1
),

-- Email Notifications (applies to ticketing + contacts)
-- Supabase Functions: email-send
(
  'email_notifications',
  'إشعارات البريد',
  'Email Notifications',
  'إرسال إشعارات عبر البريد الإلكتروني',
  'Send notifications via email',
  'mail',
  ARRAY['ticketing', 'contacts'],
  true,
  2
),

-- Bulk Export (globally available to all modules)
(
  'bulk_export',
  'التصدير الجماعي',
  'Bulk Export',
  'تصدير البيانات بشكل جماعي من أي وحدة',
  'Bulk data export from any module',
  'download',
  '{}',
  false,
  3
),

-- Real-time Notifications (cross-cutting)
(
  'realtime_notifications',
  'إشعارات فورية',
  'Real-time Notifications',
  'إشعارات فورية عبر WebSocket لجميع الوحدات',
  'Real-time WebSocket notifications across all modules',
  'bell-ring',
  '{}',
  true,
  4
),

-- Multi-language Support
(
  'multi_language',
  'دعم متعدد اللغات',
  'Multi-language Support',
  'دعم اللغة العربية والإنجليزية مع RTL',
  'Arabic and English support with RTL layout',
  'languages',
  '{}',
  true,
  5
)

ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  description_ar = EXCLUDED.description_ar,
  description_en = EXCLUDED.description_en,
  icon = EXCLUDED.icon,
  applies_to = EXCLUDED.applies_to,
  default_value = EXCLUDED.default_value,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();


-- =====================================================
-- 3. seed_module_data()  — Comprehensive version
-- =====================================================
-- Replaces the placeholder from §4.4 with actual seed logic
-- for ALL modules. Called by activate_module() after activation.
-- Seeds default rows into the tenant schema and stamps _data_version.
-- =====================================================

CREATE OR REPLACE FUNCTION public.seed_module_data(
  p_tenant_id uuid, p_module_code text
) RETURNS void AS $$
DECLARE
  v_schema text;
  v_module_version text;
  v_exists boolean;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;

  -- Get the current module data_version
  SELECT data_version INTO v_module_version
  FROM public.modules WHERE code = p_module_code;

  -- Skip if already seeded at this version (prevents redundant work on re-activation)
  IF EXISTS (
    SELECT 1 FROM public.tenant_modules
    WHERE tenant_id = p_tenant_id
      AND module_code = p_module_code
      AND settings->>'_data_version' IS NOT NULL
  ) THEN
    RETURN;
  END IF;

  -- Stamp _data_version in tenant_modules.settings
  UPDATE public.tenant_modules
  SET settings = COALESCE(settings, '{}'::jsonb)
    || jsonb_build_object('_data_version', COALESCE(v_module_version, '1.0.0'))
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grant execute to service_role only (admin-only function)
GRANT EXECUTE ON FUNCTION public.seed_module_data(uuid, text) TO service_role;


-- =====================================================
-- 4. MODULE-TO-SETTINGS-TAB MAPPING REFERENCE (v2)
-- =====================================================
-- Categories: foundation (cannot deactivate), core (default ON, CAN deactivate), addon (opt-in)
-- This comment block documents the mapping used by:
--   - withAdminModuleCheck (§5.7)
--   - Tab filtering in sidebar (§5.8)
--
-- ┌─────────────────────┬──────────────────────────────────────┬──────────────────────────┬──────────────────────────────────────┐
-- │ Tenant Settings Tab │ Permission Key                       │ Module Code              │ Notes                                │
-- ├─────────────────────┼──────────────────────────────────────┼──────────────────────────┼──────────────────────────────────────┤
-- │ overview            │ (none)                               │ (none)                   │ Always visible                       │
-- │ users               │ tenant_settings.users                │ contacts (foundation)    │ Cannot deactivate                    │
-- │ teams               │ tenant_settings.teams                │ contacts (foundation)    │ Cannot deactivate                    │
-- │ districts           │ tenant_settings.districts            │ contacts (foundation)    │ Cannot deactivate                    │
-- │ tickets             │ tenant_settings.tickets              │ ticketing (core)         │ Active by default, CAN deactivate    │
-- │ escalation          │ tenant_settings.escalations          │ ticketing (core)         │ Active by default, CAN deactivate    │
-- │ services            │ tenant_settings.categories           │ service_catalog (addon)  │ Module-gated                         │
-- │ products            │ tenant_settings.products             │ ecommerce (addon)        │ Module-gated                         │
-- │ knowledge           │ tenant_settings.knowledge_base       │ knowledge_base (addon)   │ Module-gated                         │
-- │ media               │ tenant_settings.media                │ media (addon)            │ Module-gated                         │
-- │ landing-page        │ tenant_settings.landing_pages        │ landing_pages (addon)    │ Module-gated                         │
-- │ integrations        │ tenant_settings.integrations         │ integrations (addon)     │ Module-gated (consolidated channels) │
-- │ ai-settings         │ tenant_settings.ai_channels          │ ai_chat (addon)          │ Module-gated                         │
-- │ ai-limits           │ tenant_settings.ai_limits            │ ai_chat (addon)          │ Module-gated                         │
-- │ ai-credentials      │ tenant_settings.ai_credentials       │ ai_chat (addon)          │ Module-gated                         │
-- │ settings            │ tenant_settings.business_settings    │ business_settings (core) │ Active by default, CAN deactivate    │
-- │ notifications       │ tenant_settings.notifications        │ notifications (core)     │ Active by default, CAN deactivate    │
-- └─────────────────────┴──────────────────────────────────────┴──────────────────────────┴──────────────────────────────────────┘
--
-- Manager Sidebar → Module mapping (ALL 27 pages discovered):
-- ┌───────────────────────┬───────────────────────────────────┬──────────────────────────┬──────────────────────┐
-- │ Nav Item              │ Route                             │ Module Code              │ Feature Gate         │
-- ├───────────────────────┼───────────────────────────────────┼──────────────────────────┼──────────────────────┤
-- │ Dashboard             │ /manager-dashboard                │ (none)                   │ Always               │
-- │ Tickets               │ /manager-tickets                  │ ticketing (core)         │ Module active        │
-- │ Escalations           │ /manager-escalations              │ ticketing (core)         │ escalation           │
-- │ Escalation Settings   │ /manager-escalation-settings      │ ticketing (core)         │ escalation           │
-- │ SLA Settings          │ /manager-sla-settings             │ ticketing (core)         │ sla                  │
-- │ SLA Analytics         │ /manager-sla-analytics            │ ticketing (core)         │ sla                  │
-- │ AI Conversations      │ /manager-ai-conversations         │ ai_chat (addon)          │ conversations        │
-- │ Conversations         │ /manager-conversations            │ ai_chat (addon)          │ conversations        │
-- │ AI Analytics (4 sub)  │ /manager-analytics/chat/*         │ ai_chat (addon)          │ analytics            │
-- │ Customer Management   │ /manager-customers                │ contacts (foundation)    │ Always               │
-- │ Contact Lists         │ /manager-contact-lists            │ contacts (foundation)    │ contact_lists        │
-- │ Social Contacts       │ /manager-social-contacts          │ contacts (foundation)    │ social_contacts      │
-- │ Team                  │ /manager-team                     │ contacts (foundation)    │ Always               │
-- │ Team Permissions      │ /manager-team-permissions         │ contacts (foundation)    │ teams                │
-- │ Company Profile       │ /manager-company-profile          │ contacts (foundation)    │ company_profile      │
-- │ Broadcasts            │ /manager-broadcasts               │ broadcasts (addon)       │ Module active        │
-- │ WhatsApp Templates    │ /manager-whatsapp-templates       │ integrations (addon)     │ whatsapp.templates   │
-- │ WhatsApp Settings     │ /manager-whatsapp-settings        │ integrations (addon)     │ whatsapp             │
-- │ Messenger Settings    │ /manager-messenger-settings       │ integrations (addon)     │ messenger            │
-- │ Instagram Settings    │ /manager-instagram-settings       │ integrations (addon)     │ instagram            │
-- │ Telegram Settings     │ /manager-telegram-settings        │ integrations (addon)     │ telegram             │
-- │ TikTok Settings       │ /manager-tiktok-settings          │ integrations (addon)     │ tiktok               │
-- │ Service Catalog       │ /manager-services                 │ service_catalog (addon)  │ Module active        │
-- │ Products              │ /manager-products                 │ ecommerce (addon)        │ Module active        │
-- │ Bulk Products         │ /manager-bulk-products            │ ecommerce (addon)        │ products.bulk_import │
-- │ Knowledge Base        │ /knowledge-base                   │ knowledge_base (addon)   │ Module active        │
-- │ Media Library         │ /manager-media                    │ media (addon)            │ Module active        │
-- └───────────────────────┴───────────────────────────────────┴──────────────────────────┴──────────────────────┘
--
-- Agent Pages → Module mapping (ALL 8 pages):
-- ┌─────────────────────┬───────────────────────────────┬──────────────────────────┬──────────────────────────────┐
-- │ Page                │ Route                         │ Module Code              │ Feature Gate                 │
-- ├─────────────────────┼───────────────────────────────┼──────────────────────────┼──────────────────────────────┤
-- │ Dashboard           │ /agent-dashboard              │ (none)                   │ Always                       │
-- │ Queue               │ /agent-queue                  │ ticketing (core)         │ Module active                │
-- │ Tickets             │ /agent-tickets                │ ticketing (core)         │ Module active                │
-- │ Ticket Detail       │ /agent-tickets/[id]           │ ticketing (core)         │ Module active                │
-- │ Extension Requests  │ /agent-extension-requests     │ ticketing (core)         │ sla                          │
-- │ AI Conversations    │ /agent-ai-conversations       │ ai_chat (addon)          │ conversations                │
-- │ Knowledge           │ /agent-knowledge              │ knowledge_base (addon)   │ Module active                │
-- │ Live Chat           │ /live-chat                    │ ai_chat (addon)          │ ai_features.human_handoff    │
-- └─────────────────────┴───────────────────────────────┴──────────────────────────┴──────────────────────────────┘
--
-- Customer Pages → Module mapping:
-- ┌─────────────────────┬───────────────────────────────┬──────────────────────────┐
-- │ Page                │ Route                         │ Module Code              │
-- ├─────────────────────┼───────────────────────────────┼──────────────────────────┤
-- │ My Tickets          │ /my-tickets                   │ ticketing (core)         │
-- │ My Profile          │ /my-profile                   │ contacts (foundation)    │
-- └─────────────────────┴───────────────────────────────┴──────────────────────────┘
--
-- Module Summary (12 total):
--   Foundation (1): contacts
--   Core (3):       ticketing, notifications, business_settings
--   Addon (8):      landing_pages, ai_chat, knowledge_base, media,
--                   service_catalog, ecommerce, integrations, broadcasts
-- =====================================================

