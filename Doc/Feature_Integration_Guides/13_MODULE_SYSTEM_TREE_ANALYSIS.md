# Module System Tree — Full Analysis & Categorization

> **Date:** April 2026 (v2 — Deep Audit)
> **Status:** Analysis document — proposed restructuring
> **Context:** Restructure the module/feature toggle system for a customizable, flexible module-based SaaS platform
> **Source of truth:** Admin tenant settings sidebar, manager/agent/customer navigation, supabase edge functions, seed migration, all DB migrations, all API routes, all tab components, all page directories

---

## 0. DEEP AUDIT FINDINGS (NEW)

The following discoveries were made during a full codebase audit that were **not captured** in the original analysis:

| #   | Finding                                                                                                                                                                                                                                 | Impact                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | **`company_profile` table** exists in tenant schema (singleton). Not in template reference doc. Used by `/manager-company-profile`.                                                                                                     | Needs module assignment — goes to `contacts` (foundation)                             |
| 2   | **Landing page tables in `public` schema** (`landing_page_configs`, `landing_page_sections`, `landing_page_versions`) — all with `tenant_id` FK. NOT in tenant schema.                                                                  | Architectural exception — `owned_tables` must note `public.*` prefix                  |
| 3   | **`ecommerce` module missing** — `products`, `product_categories`, `product_media` tables exist. Full CRUD in admin + manager. Products tab, bulk-products page, product-categories API all live.                                       | Must be added as a new `addon` module                                                 |
| 4   | **Facebook Comments** — `facebook_comments`, `processed_facebook_comments`, `facebook_comment_reply_queue` tables + `facebook-comments-reply` edge function.                                                                            | Sub-feature under `integrations.messenger.facebook_comments`                          |
| 5   | **27 manager pages exist** vs 12 in `navigation.tsx`. Hidden pages: escalation settings, SLA settings/analytics, per-channel settings, contact-lists, social-contacts, conversations, team-permissions, knowledge-base, bulk-products.  | All must be mapped and module-gated                                                   |
| 6   | **8 agent pages** exist: dashboard, queue, tickets, ai-conversations, extension-requests, knowledge, live-chat.                                                                                                                         | Extension-requests → `ticketing`; knowledge → `knowledge_base`; live-chat → `ai_chat` |
| 7   | **Customer pages**: `my-tickets`, `my-profile`.                                                                                                                                                                                         | Already mapped correctly                                                              |
| 8   | **Per-channel contact tables**: `whatsapp_contacts`, `messenger_contacts`, `instagram_contacts`, `telegram_contacts`, `tiktok_contacts` + dedup tables + queue tables per channel.                                                      | All owned by `integrations` module                                                    |
| 9   | **Media junction tables**: `service_media`, `product_media` — cross-module linking.                                                                                                                                                     | Owned by `media` but have FK deps on `service_catalog` and `ecommerce`                |
| 10  | **All permission keys discovered**: 30+ `tenant_settings.*` permissions across 6 migrations. AI has 6 perms, media has 2, etc.                                                                                                          | Must map permission→module in seed                                                    |
| 11  | **AI Limits tab** is extremely granular — **60+ configurable settings**: quotas, rate limits, model settings (5 providers), fallback chain, 20 AI feature toggles, cache TTLs, KB search params, duplicate detection, safety, channels. | `ai_chat.limits_config` sub-tree needs expansion                                      |
| 12  | **Platform branding** (`public.platform_branding`) — system-level singleton, NOT per-tenant.                                                                                                                                            | NOT a module — admin-only system config. Excluded from module tree.                   |
| 13  | **Custom domain** — columns on `public.tenants` table + `resolve_custom_domain` RPC.                                                                                                                                                    | Part of `landing_pages.custom_domain` feature                                         |
| 14  | **Analytics pages** under manager: `chat`, `chat-agents`, `feedback`, `questions`.                                                                                                                                                      | Sub-feature of `ai_chat`                                                              |

---

## 1. KEY CHANGES FROM CURRENT DESIGN

| Area                       | Current                                                               | Proposed                                                                               |
| -------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Module categories**      | `core` (can't deactivate), `addon`, `integration`                     | `foundation` (can't deactivate), `core` (default ON, CAN deactivate), `addon` (opt-in) |
| **Ticketing**              | `core` — cannot deactivate                                            | `core` — active by default, **can** be deactivated                                     |
| **Channel integrations**   | 5 separate modules (whatsapp, instagram, messenger, telegram, tiktok) | **1 module** `integrations` with per-channel sub-features                              |
| **Business settings**      | Was `addon`                                                           | Now `core` — fundamental to SLA/operations                                             |
| **Notifications**          | Was `addon`                                                           | Now `core` — fundamental to platform operations                                        |
| **Services**               | Was `addon` (`service_catalog`)                                       | Stays `addon` — its own module                                                         |
| **Contacts**               | Was `core`                                                            | Now `foundation` — the only truly non-deactivatable module                             |
| **`integration` category** | Used for channel modules                                              | **Removed** — `integrations` is a single `addon` module                                |
| **Broadcasts**             | Separate `addon` module                                               | Stays `addon` — depends on `integrations` + `contacts`                                 |
| **Products/E-commerce**    | No module defined (tables exist untracked)                            | **NEW** `ecommerce` addon module                                                       |
| **Company Profile**        | Untracked tenant table                                                | Assigned to `contacts` (foundation)                                                    |

### Category Semantics

| Category     | Behavior                                                 | Deactivatable? | Default State       |
| ------------ | -------------------------------------------------------- | -------------- | ------------------- |
| `foundation` | Identity & org layer. Everything depends on it.          | **No**         | Always active       |
| `core`       | Essential platform capabilities. Active on provisioning. | **Yes**        | Active by default   |
| `addon`      | Optional modules. Tenant opts in.                        | **Yes**        | Inactive by default |

> The `CHECK` constraint on `public.modules.category` changes from:
> `('core', 'addon', 'integration')` → `('foundation', 'core', 'addon')`

---

## 2. DEPENDENCY GRAPH (Layered)

```
Layer 0 ─ FOUNDATION (cannot deactivate)
  └─ contacts

Layer 1 ─ CORE (default ON, can deactivate)
  ├─ ticketing ──────────── depends_on: [contacts]
  ├─ business_settings ──── no deps
  └─ notifications ──────── no deps

Layer 2 ─ STANDALONE ADDONS (opt-in, no deps)
  ├─ service_catalog
  ├─ ecommerce  ←────────── NEW
  ├─ landing_pages
  ├─ media
  ├─ knowledge_base
  └─ ai_chat

Layer 3 ─ INTEGRATION ADDON (opt-in, no deps)
  └─ integrations ────────── (whatsapp, instagram, messenger, telegram, tiktok as sub-features)

Layer 4 ─ DEPENDENT ADDONS (opt-in, has deps)
  └─ broadcasts ──────────── depends_on: [integrations, contacts]
```

### Total: 12 modules (1 foundation + 3 core + 7 standalone addons + 1 dependent addon)

### Cross-Module Soft Dependencies (not hard `depends_on`, but feature-level interactions)

| If Module A active      | AND Module B feature                          | Then                                              |
| ----------------------- | --------------------------------------------- | ------------------------------------------------- |
| `knowledge_base`        | `ai_chat.rag` enabled                         | AI chat can search KB articles                    |
| `ticketing`             | `ai_chat.ai_features.ticket_creation` enabled | AI can create tickets                             |
| `service_catalog`       | `ai_chat.ai_features.service_context` enabled | AI uses service catalog context                   |
| `ecommerce`             | `ai_chat.ai_features.product_context` enabled | AI uses product catalog context                   |
| `business_settings`     | `ticketing.sla` enabled                       | SLA uses working hours for calculations           |
| `notifications`         | `ticketing` active                            | Ticket events trigger notifications               |
| `integrations.whatsapp` | `ai_chat.channels_config.whatsapp`            | AI auto-reply on WhatsApp                         |
| `media`                 | `service_catalog` or `ecommerce` active       | Cross-module media assignment via junction tables |

These are **runtime checks** (if both modules active → enhanced behavior), not activation-time blockers.

---

## 3. COMPLETE MODULE SYSTEM TREE

### 3.1 `contacts` — Contact & Organization Management

- **Category:** `foundation`
- **Depends on:** _(none)_
- **Can deactivate:** **No**
- **Admin tabs:** users, teams, districts
- **Manager pages:** `/manager-customers`, `/manager-team`, `/manager-team-permissions`, `/manager-contact-lists`, `/manager-social-contacts`, `/manager-company-profile`
- **Customer pages:** `/my-profile`
- **Permissions:** `tenant_settings.users`, `users_delete`, `teams`, `teams_delete`, `districts`, `districts_delete`
- **Owned tables (tenant schema):** `users`, `teams`, `team_members`, `districts`, `contact_lists`, `contact_list_members`, `company_profile`

```
contacts
├── teams ✅
│   ├── teams.auto_assign ✅
│   ├── teams.distribution_method ✅
│   ├── teams.escalation_settings ✅
│   └── teams.status_permissions ✅
├── districts ✅
│   └── districts.hierarchy ❌ (default off)
├── import_export ✅
├── contact_lists ✅
│   └── contact_lists.dynamic ❌ (default off)
├── social_contacts ✅
└── company_profile ✅
```

---

### 3.2 `ticketing` — Ticketing System

- **Category:** `core`
- **Depends on:** `[contacts]`
- **Can deactivate:** **Yes** (changed from current)
- **Admin tabs:** tickets, escalation
- **Manager pages:** `/manager-tickets`, `/manager-escalations`, `/manager-escalation-settings`, `/manager-sla-settings`, `/manager-sla-analytics`
- **Agent pages:** `/agent-queue`, `/agent-tickets`, `/agent-tickets/[id]`, `/agent-extension-requests`
- **Customer pages:** `/my-tickets`, `/my-tickets/new`
- **Supabase functions:** `auto-assignment`, `sla-management`, `sla-prediction`
- **Permissions:** `tenant_settings.tickets`, `escalations`, `categories`, `categories_delete`, `priorities`, `priorities_delete`
- **Owned tables (tenant schema):** `tickets`, `ticket_messages`, `ticket_categories`, `ticket_priorities`, `ticket_settings`, `ticket_status_history`, `ticket_escalation_history`, `global_escalation_settings`, `pending_escalation_requests`, `pending_transfer_requests`, `pending_status_notifications`, `sla_extension_requests`, `attachments`
- **Admin API routes:** `/tenants/[id]/categories`, `/tenants/[id]/priorities`, `/tenants/[id]/escalation-settings`, `/tenants/[id]/sections`

```
ticketing
├── sla ✅
├── auto_assign ✅
├── escalation ✅
│   ├── escalation.manual ✅
│   ├── escalation.auto ❌ (default off)
│   └── escalation.matrix ✅
├── priorities ✅
│   └── priorities.custom ✅
├── categories ✅
│   ├── categories.hierarchical ✅
│   └── categories.sla_override ✅
├── global_settings ✅
│   ├── global_settings.priority_mode ✅
│   └── global_settings.customer_priority_selection ❌ (default off)
├── status_workflow ✅
│   └── status_workflow.pending_review ✅
└── client_evaluation ✅
```

---

### 3.3 `business_settings` — Business Settings

- **Category:** `core`
- **Depends on:** _(none)_
- **Can deactivate:** **Yes**
- **Admin tabs:** settings (working hours & holidays)
- **Permissions:** `tenant_settings.business_settings`
- **Owned tables (tenant schema):** `business_settings`
- **Admin API routes:** `/tenants/[id]/business-settings`, `/tenants/[id]/business-settings/holidays`

```
business_settings
├── working_hours ✅
│   └── working_hours.per_day ✅
├── holidays ✅
│   └── holidays.custom ✅
└── timezone ✅
```

---

### 3.4 `notifications` — Notification System

- **Category:** `core`
- **Depends on:** _(none)_
- **Can deactivate:** **Yes**
- **Admin tabs:** notifications
- **Supabase functions:** `notifications`, `email-send`
- **Permissions:** `tenant_settings.notifications`
- **Owned tables (tenant schema):** `notifications`, `email_config`

```
notifications
├── email ✅
│   ├── email.custom_sender ✅
│   └── email.reply_to ✅
├── in_app ✅
│   └── in_app.retention ✅
├── slack ❌ (default off)
├── discord ❌ (default off)
└── events ✅
    ├── events.ticket_created ✅
    ├── events.ticket_assigned ✅
    ├── events.ticket_status_changed ✅
    ├── events.ticket_resolved ✅
    ├── events.new_customer_message ✅
    ├── events.sla_breach_warning ✅
    └── events.team_assignment ✅
```

---

### 3.5 `service_catalog` — Service Catalog

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** services
- **Manager pages:** `/manager-services`
- **Permissions:** `tenant_settings.categories`, `categories_delete`
- **Owned tables (tenant schema):** `service_catalog`
- **Cross-module tables:** `service_media` (junction with `media`)

```
service_catalog
├── sections ✅
├── conditions ✅
├── required_documents ✅
├── fees ✅
├── workflow ✅
├── knowledge_linking ✅
└── display_order ✅
```

---

### 3.6 `ecommerce` — Product Catalog (**NEW — discovered in audit**)

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** products
- **Manager pages:** `/manager-products`, `/manager-bulk-products`
- **Permissions:** `tenant_settings.products`, `products_delete`
- **Owned tables (tenant schema):** `products`, `product_categories`
- **Cross-module tables:** `product_media` (junction with `media`)
- **Admin API routes:** `/tenants/[id]/products`, `/tenants/[id]/product-categories`

> **Note:** Tables exist and full CRUD is implemented (admin tab + manager pages + API routes) but no module row exists in the current seed. This module was previously untracked.

```
ecommerce
├── products ✅
│   ├── products.create ✅
│   ├── products.bulk_import ✅
│   └── products.featured ✅
├── product_categories ✅
│   └── product_categories.hierarchical ✅
├── pricing ✅
│   ├── pricing.sale_price ✅
│   └── pricing.currency ✅
├── inventory ✅
│   └── inventory.stock_tracking ✅
└── media_gallery ✅
```

---

### 3.7 `landing_pages` — Landing Pages

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** landing-page
- **Supabase functions:** `landing-page-api`
- **Permissions:** `tenant_settings.landing_pages`, `landing_pages_publish`
- **⚠ ARCHITECTURAL NOTE:** Tables are in **`public` schema** (not tenant schema) — uses `tenant_id` FK instead of schema isolation
- **Owned tables (public schema):** `landing_page_configs`, `landing_page_sections`, `landing_page_versions`
- **Custom domain columns on `public.tenants`:** `custom_domain`, `custom_domain_verified`, `custom_domain_verification_token`, `custom_domain_verified_at`, `custom_domain_ssl_status`, `custom_domain_dns_status`
- **Admin API routes:** `/tenants/[id]/landing-page/*` (sections, publish, unpublish, versions, export, import, reset, duplicate, assets)
- **Admin tab sub-components:** hero-settings, header-settings, footer-settings, banner-settings, section-builder, section-style-editor, cta-configuration, nav-items-editor, social-links-editor, branding-section, color-template-selector, theme-settings, seo-settings, version-history, custom-domain-settings, export-import, preview-panel

```
landing_pages
├── page_builder ✅
│   ├── page_builder.sections ✅
│   ├── page_builder.hero ✅
│   ├── page_builder.header ✅
│   ├── page_builder.footer ✅
│   ├── page_builder.banners ✅
│   ├── page_builder.cta ✅
│   ├── page_builder.nav_items ✅
│   ├── page_builder.social_links ✅
│   └── page_builder.style_editor ✅
├── branding ✅
│   ├── branding.colors ✅
│   ├── branding.color_templates ✅
│   └── branding.logo ✅
├── themes ✅
├── seo ✅
├── publishing ✅
├── versioning ✅
├── custom_domain ❌ (default off — premium)
├── import_export ✅
└── preview ✅
```

---

### 3.8 `ai_chat` — AI Chat & Conversational AI

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** ai-settings, ai-limits, ai-credentials
- **Manager pages:** `/manager-ai-conversations`, `/manager-conversations`, `/manager-analytics/chat`, `/manager-analytics/chat-agents`, `/manager-analytics/feedback`, `/manager-analytics/questions`
- **Agent pages:** `/agent-ai-conversations`, `/live-chat`
- **Supabase functions:** `ai-chat`, `ai-chat-rag`, `generate-embedding`
- **Permissions:** `tenant_settings.ai_channels`, `ai_channels_edit`, `ai_limits`, `ai_limits_edit`, `ai_credentials`, `ai_credentials_edit`
- **Owned tables (tenant schema):** `chat_sessions`, `chat_messages`, `chat_attachments`, `chat_handoff_requests`, `suggested_questions`, `widget_config`
- **Soft cross-module:** if `knowledge_base` active → AI can search KB; if `ticketing` active → AI can create tickets

**AI Limits granularity (60+ settings in ai-limits-tab.tsx):**

- Quotas: messagesPerDay, messagesPerMonth, aiTokensPerMonth
- Rate limits: messagesPerMinute/Hour, cooldown, contactMessagesPerDay
- Model settings: 5 providers (gemini, groq, openai, anthropic, embedding), fallback chain, temperatures per task
- Context: maxHistoryMessages, maxContextChars, maxMessagesPerSession, smartContext params
- Cache TTLs: 13 separate cache TTLs (summary, category, entity, state, profile, problem, intent, examples, businessHours, services, districts, products, multiProblem)
- Safety: contentFilterLevel, autoEscalateAfterTurns, escalateOnNegativeSentiment
- KB search: kbMatchCount, kbMatchThreshold
- Duplicate detection: duplicateCheckHoursBack, duplicateSimilarityThreshold, duplicateBlockThreshold

```
ai_chat
├── conversations ✅                          (base capability)
├── rag ✅                                    (requires: conversations)
├── auto_reply ✅                             (requires: conversations)
├── channels_config ✅
│   ├── channels_config.web ✅
│   ├── channels_config.whatsapp ✅
│   ├── channels_config.messenger ✅
│   ├── channels_config.instagram ✅
│   ├── channels_config.telegram ✅
│   └── channels_config.tiktok ✅
├── credentials_config ✅
├── limits_config ✅
│   ├── limits_config.quotas ✅
│   ├── limits_config.rate_limits ✅
│   ├── limits_config.model_settings ✅
│   ├── limits_config.cache_ttls ✅
│   └── limits_config.safety ✅
├── analytics ✅
│   ├── analytics.chat_stats ✅
│   ├── analytics.agent_performance ✅
│   ├── analytics.feedback ✅
│   └── analytics.common_questions ✅
└── ai_features ✅
    ├── ai_features.conversation_state ✅
    ├── ai_features.multi_problem_detection ✅
    ├── ai_features.problem_refinement ✅
    ├── ai_features.entity_extraction ✅
    ├── ai_features.intent_classification ✅
    ├── ai_features.few_shot_learning ✅
    ├── ai_features.smart_context ✅
    ├── ai_features.duplicate_detection ✅
    ├── ai_features.structured_output ✅
    ├── ai_features.conversation_summary ✅
    ├── ai_features.customer_profile ✅
    ├── ai_features.business_hours_context ✅
    ├── ai_features.knowledge_base ✅          (requires: rag)
    ├── ai_features.ticket_creation ✅         (requires: conversations)
    ├── ai_features.human_handoff ✅           (requires: conversations)
    ├── ai_features.category_context ✅
    ├── ai_features.service_context ✅
    ├── ai_features.district_context ✅
    └── ai_features.product_context ✅
```

---

### 3.9 `knowledge_base` — Knowledge Base

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** knowledge
- **Manager pages:** `/knowledge-base`
- **Agent pages:** `/agent-knowledge`
- **Supabase functions:** `knowledge-search`, `generate-embedding`, `ingest-document`
- **Permissions:** `tenant_settings.knowledge_base`, `knowledge_base_delete`
- **Owned tables (tenant schema):** `knowledge_articles`, `knowledge_embeddings`

```
knowledge_base
├── articles ✅
│   ├── articles.publish ✅
│   ├── articles.categories ✅
│   └── articles.tags ✅
├── document_ingestion ✅
│   ├── document_ingestion.pdf ✅
│   └── document_ingestion.docx ✅
└── search ✅
    ├── search.semantic ✅
    └── search.keyword ✅
```

---

### 3.10 `media` — Media Library

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** media
- **Manager pages:** `/manager-media`
- **Supabase functions:** `media-files`, `media-purge`
- **Permissions:** `tenant_settings.media`, `media_delete`
- **Owned tables (tenant schema):** `media_files`, `media_folders`, `media_categories`
- **Cross-module junction tables (tenant schema):** `service_media` (→ `service_catalog`), `product_media` (→ `ecommerce`)
- **Admin API routes:** `/tenants/[id]/media/*` (files, folders, categories, bulk, move, trash, assign, usage, reorder)

```
media
├── folders ✅
│   └── folders.nested ✅
├── categories ✅
├── bulk_operations ✅
│   ├── bulk_operations.move ✅
│   ├── bulk_operations.delete ✅
│   └── bulk_operations.assign ✅
├── trash ✅
│   └── trash.auto_purge ✅
├── assignment ✅
│   ├── assignment.service ✅
│   └── assignment.product ✅
└── usage_tracking ✅
```

---

### 3.11 `integrations` — Channel Integrations (**consolidated from 5 modules**)

- **Category:** `addon`
- **Depends on:** _(none)_
- **Admin tabs:** integrations
- **Manager pages:** `/manager-whatsapp-templates`, `/manager-whatsapp-settings`, `/manager-messenger-settings`, `/manager-instagram-settings`, `/manager-telegram-settings`, `/manager-tiktok-settings`
- **Supabase functions:** `whatsapp-webhook`, `whatsapp-send`, `whatsapp-template-sync`, `instagram-webhook`, `instagram-send`, `messenger-webhook`, `messenger-send`, `messenger-webview-context`, `telegram-webhook`, `telegram-send`, `tiktok-webhook`, `tiktok-send`, `facebook-comments-reply`
- **Permissions:** `tenant_settings.integrations`
- **Owned tables (tenant schema):**
  - **Shared:** `messaging_channels`
  - **WhatsApp:** `whatsapp_contacts`, `whatsapp_message_queue`, `processed_whatsapp_messages`
  - **Messenger:** `messenger_contacts`, `processed_messenger_messages`
  - **Instagram:** `instagram_contacts`, `processed_instagram_messages`
  - **Telegram:** `telegram_contacts`, `processed_telegram_messages`
  - **TikTok:** `tiktok_contacts`, `processed_tiktok_messages`
  - **Facebook Comments:** `facebook_comments`, `processed_facebook_comments`, `facebook_comment_reply_queue`
- **Config dialogs (UI):** `WhatsAppConfigDialog`, `MessengerConfigDialog`, `TelegramConfigDialog`, `InstagramConfigDialog`, `TikTokConfigDialog`

```
integrations
├── whatsapp ❌ (default off — enable per tenant need)
│   ├── whatsapp.messaging ✅ (auto-on when whatsapp enabled)
│   ├── whatsapp.templates ✅
│   ├── whatsapp.auto_reply ✅
│   ├── whatsapp.authentication ✅
│   └── whatsapp.session_management ✅
├── instagram ❌ (default off)
│   ├── instagram.messaging ✅
│   ├── instagram.auto_reply ✅
│   └── instagram.comment_management ✅
├── messenger ❌ (default off)
│   ├── messenger.messaging ✅
│   ├── messenger.auto_reply ✅
│   ├── messenger.webview ✅
│   └── messenger.facebook_comments ✅
├── telegram ❌ (default off)
│   ├── telegram.messaging ✅
│   └── telegram.auto_reply ✅
└── tiktok ❌ (default off)
    ├── tiktok.messaging ✅
    └── tiktok.auto_reply ✅
```

> **Key design:** The `integrations` module itself is a container. Each channel (whatsapp, instagram, etc.) is a **top-level feature toggle** that acts as a gate for its sub-features. Admin enables the `integrations` module, then toggles individual channels per tenant need. The dot-notation parent gating (`whatsapp` → `whatsapp.messaging`) handles this naturally.

---

### 3.12 `broadcasts` — Mass Messaging

- **Category:** `addon`
- **Depends on:** `[integrations, contacts]`
- **Manager pages:** `/manager-broadcasts`
- **Supabase functions:** `broadcast-sender`, `broadcast-webhook`, `broadcast-ai-enhance`
- **Owned tables (tenant schema):** `broadcasts`, `broadcast_recipients`

```
broadcasts
├── send ✅
│   ├── send.whatsapp ✅
│   ├── send.messenger ✅
│   ├── send.telegram ✅
│   ├── send.instagram ❌ (default off)
│   └── send.tiktok ❌ (default off)
├── schedule ✅
│   ├── schedule.quiet_hours ✅
│   └── schedule.rate_limiting ✅
├── ai_enhance ✅
├── audience ✅
│   ├── audience.lists ✅
│   └── audience.segments ❌ (default off)
└── analytics ✅
```

---

## 4. ADMIN TENANT SETTINGS SIDEBAR → MODULE MAPPING

The sidebar is the **source of truth**. Each tab maps to a module; the UI hides tabs whose module is inactive.

| Sidebar Category                | Tab ID           | Tab Label            | Module              | Visibility Rule     |
| ------------------------------- | ---------------- | -------------------- | ------------------- | ------------------- |
| **نظرة عامة**                   | `overview`       | نظرة عامة            | _(none)_            | Always visible      |
| **الهيكل التنظيمي**             | `users`          | المستخدمون           | `contacts`          | Always (foundation) |
|                                 | `teams`          | الفرق                | `contacts`          | Always (foundation) |
|                                 | `districts`      | المناطق              | `contacts`          | Always (foundation) |
| **إدارة التذاكر**               | `tickets`        | إعدادات التذاكر      | `ticketing`         | Module-gated (core) |
|                                 | `escalation`     | التصعيد              | `ticketing`         | Module-gated (core) |
| **الكتالوج والمحتوى**           | `services`       | كتالوج الخدمات       | `service_catalog`   | Module-gated        |
|                                 | `products`       | المنتجات             | `ecommerce`         | Module-gated        |
|                                 | `knowledge`      | قاعدة المعرفة        | `knowledge_base`    | Module-gated        |
|                                 | `media`          | الوسائط              | `media`             | Module-gated        |
|                                 | `landing-page`   | الموقع الإلكتروني    | `landing_pages`     | Module-gated        |
| **الذكاء الاصطناعي والتكاملات** | `integrations`   | تكامل القنوات        | `integrations`      | Module-gated        |
|                                 | `ai-settings`    | إعدادات قنوات AI     | `ai_chat`           | Module-gated        |
|                                 | `ai-limits`      | حدود AI              | `ai_chat`           | Module-gated        |
|                                 | `ai-credentials` | مفاتيح API           | `ai_chat`           | Module-gated        |
| **إعدادات العمل**               | `settings`       | ساعات العمل والعطلات | `business_settings` | Module-gated (core) |
|                                 | `notifications`  | الإشعارات            | `notifications`     | Module-gated (core) |

---

## 5. ALL PAGES → MODULE MAPPING (Complete Audit)

### 5.1 Manager Pages (27 discovered, 12 in navigation.tsx)

| Page                     | Route                            | Module            | Feature Gate           | In Nav? |
| ------------------------ | -------------------------------- | ----------------- | ---------------------- | ------- |
| Dashboard                | `/manager-dashboard`             | _(none)_          | Always                 | ✅      |
| Tickets                  | `/manager-tickets`               | `ticketing`       | Module active          | ✅      |
| Escalations              | `/manager-escalations`           | `ticketing`       | `escalation`           | ❌      |
| Escalation Settings      | `/manager-escalation-settings`   | `ticketing`       | `escalation`           | ❌      |
| SLA Settings             | `/manager-sla-settings`          | `ticketing`       | `sla`                  | ❌      |
| SLA Analytics            | `/manager-sla-analytics`         | `ticketing`       | `sla`                  | ❌      |
| AI Conversations         | `/manager-ai-conversations`      | `ai_chat`         | `conversations`        | ✅      |
| Conversations            | `/manager-conversations`         | `ai_chat`         | `conversations`        | ❌      |
| AI Analytics — Chat      | `/manager-analytics/chat`        | `ai_chat`         | `analytics`            | ❌      |
| AI Analytics — Agents    | `/manager-analytics/chat-agents` | `ai_chat`         | `analytics`            | ❌      |
| AI Analytics — Feedback  | `/manager-analytics/feedback`    | `ai_chat`         | `analytics`            | ❌      |
| AI Analytics — Questions | `/manager-analytics/questions`   | `ai_chat`         | `analytics`            | ❌      |
| Customer Management      | `/manager-customers`             | `contacts`        | Always                 | ✅      |
| Contact Lists            | `/manager-contact-lists`         | `contacts`        | `contact_lists`        | ❌      |
| Social Contacts          | `/manager-social-contacts`       | `contacts`        | `social_contacts`      | ❌      |
| Team                     | `/manager-team`                  | `contacts`        | Always                 | ✅      |
| Team Permissions         | `/manager-team-permissions`      | `contacts`        | `teams`                | ❌      |
| Company Profile          | `/manager-company-profile`       | `contacts`        | `company_profile`      | ✅      |
| Broadcasts               | `/manager-broadcasts`            | `broadcasts`      | Module active          | ✅      |
| WhatsApp Templates       | `/manager-whatsapp-templates`    | `integrations`    | `whatsapp.templates`   | ✅      |
| WhatsApp Settings        | `/manager-whatsapp-settings`     | `integrations`    | `whatsapp`             | ❌      |
| Messenger Settings       | `/manager-messenger-settings`    | `integrations`    | `messenger`            | ❌      |
| Instagram Settings       | `/manager-instagram-settings`    | `integrations`    | `instagram`            | ❌      |
| Telegram Settings        | `/manager-telegram-settings`     | `integrations`    | `telegram`             | ❌      |
| TikTok Settings          | `/manager-tiktok-settings`       | `integrations`    | `tiktok`               | ❌      |
| Service Catalog          | `/manager-services`              | `service_catalog` | Module active          | ✅      |
| Products                 | `/manager-products`              | `ecommerce`       | Module active          | ✅      |
| Bulk Products            | `/manager-bulk-products`         | `ecommerce`       | `products.bulk_import` | ✅      |
| Knowledge Base           | `/knowledge-base`                | `knowledge_base`  | Module active          | ❌      |
| Media Library            | `/manager-media`                 | `media`           | Module active          | ✅      |

### 5.2 Agent Pages (8 discovered, 4 in navigation.tsx)

| Page               | Route                       | Module           | Feature Gate                | In Nav? |
| ------------------ | --------------------------- | ---------------- | --------------------------- | ------- |
| Dashboard          | `/agent-dashboard`          | _(none)_         | Always                      | ✅      |
| Queue              | `/agent-queue`              | `ticketing`      | Module active               | ✅      |
| Tickets            | `/agent-tickets`            | `ticketing`      | Module active               | ✅      |
| Ticket Detail      | `/agent-tickets/[id]`       | `ticketing`      | Module active               | —       |
| Extension Requests | `/agent-extension-requests` | `ticketing`      | `sla`                       | ❌      |
| AI Conversations   | `/agent-ai-conversations`   | `ai_chat`        | `conversations`             | ✅      |
| Knowledge          | `/agent-knowledge`          | `knowledge_base` | Module active               | ❌      |
| Live Chat          | `/live-chat`                | `ai_chat`        | `ai_features.human_handoff` | ❌      |

### 5.3 Customer Pages (2 pages)

| Page       | Route         | Module      | Feature Gate        |
| ---------- | ------------- | ----------- | ------------------- |
| My Tickets | `/my-tickets` | `ticketing` | Module active       |
| My Profile | `/my-profile` | `contacts`  | Always (foundation) |

---

## 6. COMPLETE PERMISSION → MODULE MAPPING

All `tenant_settings.*` permission keys discovered across migrations:

| Permission Key                          | Module              | Notes                    |
| --------------------------------------- | ------------------- | ------------------------ |
| `tenant_settings.users`                 | `contacts`          | User management tab      |
| `tenant_settings.users_delete`          | `contacts`          | Delete users             |
| `tenant_settings.teams`                 | `contacts`          | Team management tab      |
| `tenant_settings.teams_delete`          | `contacts`          | Delete teams             |
| `tenant_settings.districts`             | `contacts`          | District management tab  |
| `tenant_settings.districts_delete`      | `contacts`          | Delete districts         |
| `tenant_settings.tickets`               | `ticketing`         | Ticket settings tab      |
| `tenant_settings.escalations`           | `ticketing`         | Escalation settings tab  |
| `tenant_settings.categories`            | `service_catalog`   | Service categories tab   |
| `tenant_settings.categories_delete`     | `service_catalog`   | Delete categories        |
| `tenant_settings.products`              | `ecommerce`         | Products tab             |
| `tenant_settings.products_delete`       | `ecommerce`         | Delete products          |
| `tenant_settings.priorities`            | `ticketing`         | Priority management      |
| `tenant_settings.priorities_delete`     | `ticketing`         | Delete priorities        |
| `tenant_settings.knowledge_base`        | `knowledge_base`    | KB tab                   |
| `tenant_settings.knowledge_base_delete` | `knowledge_base`    | Delete KB articles       |
| `tenant_settings.integrations`          | `integrations`      | Integrations tab         |
| `tenant_settings.notifications`         | `notifications`     | Notifications tab        |
| `tenant_settings.landing_pages`         | `landing_pages`     | Landing page editor      |
| `tenant_settings.landing_pages_publish` | `landing_pages`     | Publish/unpublish        |
| `tenant_settings.business_settings`     | `business_settings` | Business settings tab    |
| `tenant_settings.ai_channels`           | `ai_chat`           | AI channel settings view |
| `tenant_settings.ai_channels_edit`      | `ai_chat`           | Edit channel AI behavior |
| `tenant_settings.ai_limits`             | `ai_chat`           | AI limits view           |
| `tenant_settings.ai_limits_edit`        | `ai_chat`           | Edit AI quotas           |
| `tenant_settings.ai_credentials`        | `ai_chat`           | API keys view            |
| `tenant_settings.ai_credentials_edit`   | `ai_chat`           | Manage API keys          |
| `tenant_settings.media`                 | `media`             | Media library view       |
| `tenant_settings.media_delete`          | `media`             | Delete media files       |

---

## 7. COMPLETE TABLE → MODULE MAPPING

### 7.1 Tenant Schema Tables (per-tenant, schema-isolated)

| Table                          | Module              | Notes                              |
| ------------------------------ | ------------------- | ---------------------------------- |
| `users`                        | `contacts`          | Core identity                      |
| `teams`                        | `contacts`          |                                    |
| `team_members`                 | `contacts`          | Junction: users ↔ teams            |
| `districts`                    | `contacts`          |                                    |
| `contact_lists`                | `contacts`          |                                    |
| `contact_list_members`         | `contacts`          |                                    |
| `company_profile`              | `contacts`          | Singleton per tenant               |
| `tickets`                      | `ticketing`         |                                    |
| `ticket_messages`              | `ticketing`         |                                    |
| `ticket_categories`            | `ticketing`         |                                    |
| `ticket_priorities`            | `ticketing`         |                                    |
| `ticket_settings`              | `ticketing`         | Singleton per tenant               |
| `ticket_status_history`        | `ticketing`         |                                    |
| `ticket_escalation_history`    | `ticketing`         |                                    |
| `global_escalation_settings`   | `ticketing`         | Singleton per tenant               |
| `pending_escalation_requests`  | `ticketing`         |                                    |
| `pending_transfer_requests`    | `ticketing`         |                                    |
| `pending_status_notifications` | `ticketing`         |                                    |
| `sla_extension_requests`       | `ticketing`         |                                    |
| `attachments`                  | `ticketing`         |                                    |
| `business_settings`            | `business_settings` | Singleton per tenant               |
| `notifications`                | `notifications`     |                                    |
| `email_config`                 | `notifications`     |                                    |
| `service_catalog`              | `service_catalog`   |                                    |
| `products`                     | `ecommerce`         |                                    |
| `product_categories`           | `ecommerce`         | **Implicit — not in template ref** |
| `chat_sessions`                | `ai_chat`           |                                    |
| `chat_messages`                | `ai_chat`           |                                    |
| `chat_attachments`             | `ai_chat`           |                                    |
| `chat_handoff_requests`        | `ai_chat`           |                                    |
| `suggested_questions`          | `ai_chat`           |                                    |
| `widget_config`                | `ai_chat`           | Singleton per tenant               |
| `knowledge_articles`           | `knowledge_base`    |                                    |
| `knowledge_embeddings`         | `knowledge_base`    |                                    |
| `media_files`                  | `media`             |                                    |
| `media_folders`                | `media`             |                                    |
| `media_categories`             | `media`             |                                    |
| `service_media`                | `media`             | Junction: service_catalog ↔ media  |
| `product_media`                | `media`             | Junction: ecommerce ↔ media        |
| `messaging_channels`           | `integrations`      | All channel configs                |
| `whatsapp_contacts`            | `integrations`      |                                    |
| `whatsapp_message_queue`       | `integrations`      |                                    |
| `processed_whatsapp_messages`  | `integrations`      | Dedup                              |
| `messenger_contacts`           | `integrations`      |                                    |
| `processed_messenger_messages` | `integrations`      | Dedup                              |
| `instagram_contacts`           | `integrations`      |                                    |
| `processed_instagram_messages` | `integrations`      | Dedup                              |
| `telegram_contacts`            | `integrations`      |                                    |
| `processed_telegram_messages`  | `integrations`      | Dedup                              |
| `tiktok_contacts`              | `integrations`      |                                    |
| `processed_tiktok_messages`    | `integrations`      | Dedup                              |
| `facebook_comments`            | `integrations`      | Messenger sub-feature              |
| `processed_facebook_comments`  | `integrations`      | Dedup                              |
| `facebook_comment_reply_queue` | `integrations`      |                                    |
| `broadcasts`                   | `broadcasts`        |                                    |
| `broadcast_recipients`         | `broadcasts`        |                                    |

### 7.2 Public Schema Tables (shared, tenant_id FK)

| Table                   | Module          | Notes                                 |
| ----------------------- | --------------- | ------------------------------------- |
| `landing_page_configs`  | `landing_pages` | ⚠ In public schema, not tenant schema |
| `landing_page_sections` | `landing_pages` | FK → landing_page_configs             |
| `landing_page_versions` | `landing_pages` | FK → landing_page_configs             |

### 7.3 Public Schema Tables (NOT module-owned — system-level)

| Table                      | Purpose                                          |
| -------------------------- | ------------------------------------------------ |
| `tenants`                  | Tenant registry (includes custom_domain columns) |
| `system_admins`            | Admin accounts                                   |
| `system_roles`             | Admin role definitions                           |
| `permission_definitions`   | Permission registry                              |
| `platform_branding`        | System-level branding (singleton)                |
| `modules`                  | Module registry                                  |
| `tenant_modules`           | Per-tenant module activation                     |
| `platform_features`        | Cross-module features                            |
| `tenant_platform_features` | Per-tenant platform feature overrides            |
| `module_audit_log`         | Module change history                            |
| `module_usage_stats`       | Module usage analytics                           |

---

## 8. SUPABASE EDGE FUNCTIONS → MODULE MAPPING

| Function                    | Module           | Notes                       |
| --------------------------- | ---------------- | --------------------------- |
| `provision-tenant`          | _(system)_       | Creates tenant schema       |
| `set-tenant-context`        | _(system)_       | Sets tenant context for RLS |
| `custom-access-token`       | _(system)_       | Auth token customization    |
| `convert-contact-to-user`   | `contacts`       | Contact → user conversion   |
| `auto-assignment`           | `ticketing`      | Auto-assign tickets         |
| `sla-management`            | `ticketing`      | SLA deadline management     |
| `sla-prediction`            | `ticketing`      | SLA breach prediction       |
| `notifications`             | `notifications`  | Notification dispatch       |
| `email-send`                | `notifications`  | Email delivery              |
| `ai-chat`                   | `ai_chat`        | Core AI conversation        |
| `ai-chat-rag`               | `ai_chat`        | RAG-enhanced AI chat        |
| `generate-embedding`        | `ai_chat`        | Vector embedding generation |
| `knowledge-search`          | `knowledge_base` | KB semantic search          |
| `ingest-document`           | `knowledge_base` | Document ingestion          |
| `media-files`               | `media`          | File upload/management      |
| `media-purge`               | `media`          | Trash auto-purge            |
| `landing-page-api`          | `landing_pages`  | Public landing page API     |
| `whatsapp-webhook`          | `integrations`   | WhatsApp incoming           |
| `whatsapp-send`             | `integrations`   | WhatsApp outgoing           |
| `whatsapp-template-sync`    | `integrations`   | Template sync               |
| `instagram-webhook`         | `integrations`   | Instagram incoming          |
| `instagram-send`            | `integrations`   | Instagram outgoing          |
| `messenger-webhook`         | `integrations`   | Messenger incoming          |
| `messenger-send`            | `integrations`   | Messenger outgoing          |
| `messenger-webview-context` | `integrations`   | Webview data                |
| `telegram-webhook`          | `integrations`   | Telegram incoming           |
| `telegram-send`             | `integrations`   | Telegram outgoing           |
| `tiktok-webhook`            | `integrations`   | TikTok incoming             |
| `tiktok-send`               | `integrations`   | TikTok outgoing             |
| `facebook-comments-reply`   | `integrations`   | FB comment replies          |
| `broadcast-sender`          | `broadcasts`     | Broadcast dispatch          |
| `broadcast-webhook`         | `broadcasts`     | Broadcast status webhooks   |
| `broadcast-ai-enhance`      | `broadcasts`     | AI message enhancement      |

---

## 9. DATABASE SCHEMA CHANGES REQUIRED

### 9.1 Category enum update

```sql
-- Old
CHECK (category IN ('core', 'addon', 'integration'))

-- New
CHECK (category IN ('foundation', 'core', 'addon'))
```

### 9.2 Deactivation guard update

Current `deactivate_module()` blocks all `core` modules. New behavior:

- **Block only `foundation`** modules from deactivation
- `core` modules can be deactivated (but warn the admin)

```sql
-- Old: blocks core
IF EXISTS (SELECT 1 FROM public.modules WHERE code = p_module_code AND category = 'core') THEN
  RAISE EXCEPTION 'Cannot deactivate core module';

-- New: blocks only foundation
IF EXISTS (SELECT 1 FROM public.modules WHERE code = p_module_code AND category = 'foundation') THEN
  RAISE EXCEPTION 'Cannot deactivate foundation module';
```

### 9.3 Channel modules → single `integrations` module

- **Remove** individual module rows: `whatsapp`, `instagram`, `messenger`, `telegram`, `tiktok`
- **Add** single `integrations` module with all channels as sub-features
- **Migrate** any existing `tenant_modules` rows for old channel codes → feature flags inside `integrations`

### 9.4 New `ecommerce` module

- **Add** new module row for `ecommerce` with default features
- **Add** `company_profile` to `contacts` owned_tables
- **Add** `product_categories` and `products` to ecommerce owned_tables

### 9.5 Landing pages schema note

- Landing page tables remain in `public` schema (architectural exception)
- `owned_tables` in module seed should note: `['public.landing_page_configs', 'public.landing_page_sections', 'public.landing_page_versions']`

### 9.6 `seed_module_data` update

The `CASE` branches for individual channels (`whatsapp`, `messenger`, etc.) merge into a single `integrations` branch that seeds all `messaging_channels` rows based on enabled sub-features.

---

## 10. PLATFORM FEATURES (Cross-Module)

These remain unchanged — they span multiple modules:

| Code                     | Applies To          | Default |
| ------------------------ | ------------------- | ------- |
| `sms_notifications`      | ticketing, contacts | off     |
| `email_notifications`    | ticketing, contacts | on      |
| `bulk_export`            | _(all)_             | off     |
| `realtime_notifications` | _(all)_             | on      |
| `multi_language`         | _(all)_             | on      |

---

## 11. SUBSCRIPTION TIER MAPPING (Future-Ready)

The module + feature tree maps naturally to subscription tiers:

| Tier             | Modules Included                                                      | Feature Restrictions                                               |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Free**         | contacts, ticketing (limited), business_settings                      | `escalation.auto` off, `priorities.custom` off, max 100 tickets/mo |
| **Starter**      | + notifications, service_catalog, knowledge_base                      | `slack`/`discord` off, `document_ingestion` off                    |
| **Professional** | + ai_chat, ecommerce, media, landing_pages, integrations (2 channels) | `custom_domain` off, `ai_features.few_shot_learning` off           |
| **Enterprise**   | All modules, all features                                             | Everything enabled, `custom_domain` on                             |

> This is illustrative — actual tier logic is not implemented yet but the module system supports it via `tenant_modules.features` overrides.

---

## 12. IMPLEMENTATION CHECKLIST

### Phase 1: Seed Data Restructure

1. [ ] Update `public.modules.category` CHECK constraint → `('foundation', 'core', 'addon')`
2. [ ] Change `contacts` category: `core` → `foundation`, add `company_profile` to owned_tables
3. [ ] Change `ticketing` to `depends_on: ['contacts']`, keep category `core`
4. [ ] Change `business_settings` category: `addon` → `core`
5. [ ] Change `notifications` category: `addon` → `core`
6. [ ] Create consolidated `integrations` module with channel sub-features and ALL channel tables in owned_tables
7. [ ] Remove individual channel module rows (whatsapp, instagram, messenger, telegram, tiktok)
8. [ ] Add new `ecommerce` module with `products`, `product_categories` in owned_tables
9. [ ] Add `facebook_comments`, `facebook_comment_reply_queue`, `processed_facebook_comments` to integrations owned_tables
10. [ ] Update `landing_pages` owned_tables to note `public.*` prefix
11. [ ] Update `deactivate_module()` — block `foundation` instead of `core`
12. [ ] Update `seed_module_data()` — merge channel branches into `integrations`, add `ecommerce` seed branch

### Phase 2: UI Module Gating

13. [ ] Update `tenant-settings-sidebar.tsx` — add `moduleCode` property to each tab/category
14. [ ] Update `navigation.tsx` — add `moduleCode` + `featureKey` to ALL nav items (manager, agent, customer)
15. [ ] Add module-gating wrapper/hook that checks `is_module_active` + `is_feature_enabled`
16. [ ] Gate all 27 manager pages with module checks
17. [ ] Gate all 8 agent pages with module checks
18. [ ] Gate customer pages with module checks

### Phase 3: Migration & Middleware

19. [ ] Write migration to convert existing `tenant_modules` channel rows → `integrations` feature flags
20. [ ] Update middleware to use new module codes for route gating
21. [ ] Ensure `company_profile_schema.sql` is part of template schema provisioning
22. [ ] Add `product_categories` table to template schema if not already present
