# Module & Feature Toggle System — Design Document v2

> **Date:** April 2026
> **Version:** 2.0 (consolidated from v1 + design review enhancements)
> **Status:** DB schema & seed data implemented
> **Context:** HSA multi-tenant platform — enables per-tenant module activation (landing_pages, ai_chat, media, integrations, ecommerce, etc.)

---

## 1. DESIGN PRINCIPLES

1. **All module tables always exist** in every tenant schema — empty tables cost nothing in PostgreSQL. `clone_schema` clones everything. No conditional migrations.
2. **Activation is data-level** — a row in `public.tenant_modules` controls whether a module is active. No schema changes needed to enable/disable.
3. **Middleware gating** — API routes check module activation before processing. Unauthorized module access returns `403 MODULE_NOT_ENABLED`. Module checks belong **exclusively in API middleware**, never in RLS policies.
4. **Module dependencies** — modules can depend on other modules (e.g., broadcasts requires integrations + contacts). Enforced at activation time. Circular dependencies are rejected. Foundation modules cannot be deactivated. Core modules are active by default but CAN be deactivated.
5. **Three-tier feature system:**
   - **Module features** — granular toggles within a single module (e.g., landing_pages → publishing, versioning, custom_domain). Support dot-notation for nested sub-features. Features can declare **intra-module dependencies** (e.g., `rag` requires `conversations` in ai_chat) — enforced at toggle time.
   - **Platform features** — cross-cutting features that span multiple modules (e.g., `sms_notifications` applies to ticketing + contacts).
   - **Feature deactivation hides, never deletes** — data is preserved; re-enabling restores visibility.
6. **Subscription-tier ready** — the schema is designed to accommodate subscription-based gating in the future, but no tier logic is implemented yet.
7. **Serverless-optimized caching** — short TTL (10s) + batch loading. No JWT bloat, no RLS overhead.
8. **Settings schema validation** — `modules.settings_schema` defines a JSON Schema for per-tenant module settings. The API layer validates `tenant_modules.settings` against it using `ajv` before writing.
9. **Module usage analytics** — lightweight tracking of module/feature usage per tenant via `public.module_usage_stats` (aggregated daily). Informs product decisions and subscription tier design.
10. **Seed data versioning** — module seed data is version-tracked via `_data_version` in `tenant_modules.settings`. An upgrade path (`upgrade_module_data`) ensures evolved seed data reaches existing tenants.

---

## 2. DATABASE SCHEMA (public schema)

> **✅ Implemented:** The complete database schema (6 tables, triggers, constraints, check functions, and RPCs) is defined in:
>
> - **Schema migration:** `supabase/migrations/20260405_create_module_feature_toggle_schema.sql`
> - **Seed data migration:** `supabase/migrations/20260406_seed_module_feature_toggle_data.sql`
>
> Both migrations have been created and run successfully. The SQL blocks below are replaced with structural summaries; refer to the migration files for exact DDL.

### 2.1 `public.modules` — Module Registry

Defines all available modules in the platform. System-managed, not tenant-editable.

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.1

**Key columns:**

| Column               | Type          | Purpose                                                             |
| -------------------- | ------------- | ------------------------------------------------------------------- |
| `code`               | `text UNIQUE` | Module identifier (`ticketing`, `landing_pages`, `ai_chat`, etc.)   |
| `category`           | `text`        | `foundation` / `core` / `addon`                                     |
| `depends_on`         | `text[]`      | Other module codes this module requires                             |
| `owned_tables`       | `text[]`      | Schema tables this module owns                                      |
| `default_features`   | `jsonb`       | Feature flags with defaults (simple or rich format with `requires`) |
| `data_version`       | `text`        | Current seed data version for upgrade path                          |
| `settings_schema`    | `jsonb`       | JSON Schema (draft-07) for per-tenant module settings               |
| `sort_order`         | `integer`     | Display ordering                                                    |
| `is_active`          | `boolean`     | Globally available or deprecated                                    |
| `grace_period_hours` | `integer`     | Hours after `expires_at` before blocking access                     |

### 2.2 `public.tenant_modules` — Per-Tenant Module Activation

Controls which modules are active for each tenant. This is the core toggle.

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.2

**Key columns:**

| Column        | Type          | Purpose                                                          |
| ------------- | ------------- | ---------------------------------------------------------------- |
| `tenant_id`   | `uuid FK`     | References `public.tenants(id)`                                  |
| `module_code` | `text`        | Denormalized from `modules.code` for fast lookups                |
| `is_active`   | `boolean`     | Activation toggle                                                |
| `features`    | `jsonb`       | Per-tenant feature overrides (NULL/missing = use module default) |
| `settings`    | `jsonb`       | Per-tenant module config (reserved key: `_data_version`)         |
| `expires_at`  | `timestamptz` | Time-based access control                                        |

**Indexes:** `idx_tm_tenant`, `idx_tm_module`, `idx_tm_active` (partial on `is_active = true`)

### 2.3 `public.platform_features` — Cross-Module Feature Registry

Features that span multiple modules (e.g., `sms_notifications` applies to both ticketing and contacts). These don't belong to any single module.

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.3

**Key columns:** `code` (unique), `applies_to` (text[] of module codes, empty = global), `default_value` (boolean).

### 2.4 `public.tenant_platform_features` — Per-Tenant Platform Feature Overrides

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.4

**Key columns:** `tenant_id` (FK), `feature_code` (FK to `platform_features.code`), `is_enabled`, `enabled_by`. Unique on `(tenant_id, feature_code)`.

### 2.5 `public.module_audit_log` — Change History

Tracks all module activation, deactivation, feature changes, settings changes, and platform feature changes for compliance and debugging.

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.5

**Actions:** `activate`, `deactivate`, `feature_change`, `settings_change`, `platform_feature_change`. Uses `module_code = '__platform__'` for platform feature changes.

### 2.6 `public.module_usage_stats` — Module Usage Analytics

Tracks daily aggregated usage of modules and features per tenant. Lightweight analytics for product decisions and subscription tier design. Populated by the API layer (see §5.13).

> **DDL:** See `20260405_create_module_feature_toggle_schema.sql` §1.6

**Key columns:** `module_code`, `feature_key` (NULL = module-level), `stat_date`, `api_hits`, `unique_users`, `error_count`. Uses `UNIQUE NULLS NOT DISTINCT` for ON CONFLICT support.

**Usage patterns:**

- **Module-level:** `feature_key = NULL` → counts all requests to any route gated by that module
- **Feature-level:** `feature_key = 'rag'` → counts requests to routes gated by that specific feature
- **Aggregation:** Upserted daily via `track_module_usage()` RPC (§4.12) or directly in middleware (§5.13)
- **Retention:** Old stats can be archived/pruned via a scheduled job (e.g., keep 90 days)

### 2.7 Database Triggers & Constraints

> **All triggers & constraints DDL:** See `20260405_create_module_feature_toggle_schema.sql` §2

**Triggers implemented:**

| Trigger                                   | Table                      | Purpose                                                        |
| ----------------------------------------- | -------------------------- | -------------------------------------------------------------- |
| `trg_modules_updated_at`                  | `modules`                  | Auto-update `updated_at`                                       |
| `trg_tenant_modules_updated_at`           | `tenant_modules`           | Auto-update `updated_at`                                       |
| `trg_platform_features_updated_at`        | `platform_features`        | Auto-update `updated_at`                                       |
| `trg_tenant_platform_features_updated_at` | `tenant_platform_features` | Auto-update `updated_at`                                       |
| `trg_module_usage_stats_updated_at`       | `module_usage_stats`       | Auto-update `updated_at`                                       |
| `trg_modules_immutable_code`              | `modules`                  | Prevents `code` changes (denormalized in `tenant_modules`)     |
| `trg_modules_no_circular_deps`            | `modules`                  | Validates dependency graph is a DAG                            |
| `trg_validate_feature_keys`               | `tenant_modules`           | Rejects unknown feature keys (typo protection)                 |
| `trg_validate_feature_deps`               | `tenant_modules`           | Enforces intra-module `requires` declarations                  |
| `trg_tenant_modules_audit`                | `tenant_modules`           | Logs all changes to `module_audit_log`                         |
| `trg_tenant_platform_features_audit`      | `tenant_platform_features` | Logs platform feature changes (`module_code = '__platform__'`) |

> **Source of truth:** This seed data is derived from the actual codebase as of the latest deep audit:
>
> - **Tenant Settings Sidebar:** `apps/admin/components/tenants/tenant-settings-sidebar.tsx`
> - **Manager Navigation:** `apps/admin/lib/navigation.tsx` → 27 manager pages, 8 agent pages, 2 customer pages
> - **HSA Supabase Functions:** `supabase/functions/` (33 edge functions mapped to modules)
> - **Admin API Routes:** `apps/admin/app/api/admin/tenants/[id]/`
> - **Analysis Document:** `Doc/Feature_Integration_Guides/13_MODULE_SYSTEM_TREE_ANALYSIS.md`
>
> **Note:** `es_ecommerce_client` (Flutter) and `es_ecommerce_server` are **separate projects**. The `ecommerce` module in HSA covers the product catalog (products, product_categories) discovered in the admin UI and API routes.
>
> **✅ Comprehensive seed migration:** `supabase/migrations/20260406_seed_module_feature_toggle_data.sql` (v2.0.0)
> Contains the full idempotent seed data for all 12 modules, platform features, and the `seed_module_data()` function.
> The registry below is a condensed reference; the migration file is the authoritative source.

#### Module Registry (12 modules — condensed reference)

> **Full details with `default_features`, `settings_schema`, owned tables, page/permission/edge-function mappings:** See `supabase/migrations/20260406_seed_module_feature_toggle_data.sql`

| Category   | Code                | Name                 | Depends On                 | Sort |
| ---------- | ------------------- | -------------------- | -------------------------- | ---- |
| Foundation | `contacts`          | Contact Management   | —                          | 1    |
| Core       | `ticketing`         | Ticketing System     | `contacts`                 | 2    |
| Core       | `notifications`     | Notification System  | —                          | 3    |
| Core       | `business_settings` | Business Settings    | —                          | 4    |
| Addon      | `landing_pages`     | Landing Pages        | —                          | 11   |
| Addon      | `ai_chat`           | AI Chat              | —                          | 12   |
| Addon      | `knowledge_base`    | Knowledge Base       | —                          | 13   |
| Addon      | `media`             | Media Library        | —                          | 14   |
| Addon      | `service_catalog`   | Service Catalog      | —                          | 15   |
| Addon      | `ecommerce`         | E-Commerce           | —                          | 16   |
| Addon      | `integrations`      | Channel Integrations | —                          | 20   |
| Addon      | `broadcasts`        | Broadcasts           | `integrations`, `contacts` | 21   |

#### Platform Features (5)

> **Full details:** See `supabase/migrations/20260406_seed_module_feature_toggle_data.sql` §2

| Code                     | Name                    | Applies To          | Default |
| ------------------------ | ----------------------- | ------------------- | ------- |
| `sms_notifications`      | SMS Notifications       | ticketing, contacts | `false` |
| `email_notifications`    | Email Notifications     | ticketing, contacts | `true`  |
| `bulk_export`            | Bulk Export             | _(global)_          | `false` |
| `realtime_notifications` | Real-time Notifications | _(global)_          | `true`  |
| `multi_language`         | Multi-language Support  | _(global)_          | `true`  |

#### Module-to-Tenant-Settings Mapping

This table shows which tenant settings tabs belong to which module (used by `withAdminModuleCheck` in §5.7 and tab filtering in §5.8):

| Tenant Settings Tab | Permission Key                      | Module Code                | Notes                                |
| ------------------- | ----------------------------------- | -------------------------- | ------------------------------------ |
| overview            | _(none)_                            | _(none)_                   | Always visible                       |
| users               | `tenant_settings.users`             | `contacts` (foundation)    | Cannot deactivate                    |
| teams               | `tenant_settings.teams`             | `contacts` (foundation)    | Cannot deactivate                    |
| districts           | `tenant_settings.districts`         | `contacts` (foundation)    | Cannot deactivate                    |
| tickets             | `tenant_settings.tickets`           | `ticketing` (core)         | Active by default, CAN deactivate    |
| escalation          | `tenant_settings.escalations`       | `ticketing` (core)         | Active by default, CAN deactivate    |
| services            | `tenant_settings.categories`        | `service_catalog` (addon)  | Module-gated                         |
| products            | `tenant_settings.products`          | `ecommerce` (addon)        | Module-gated                         |
| knowledge           | `tenant_settings.knowledge_base`    | `knowledge_base` (addon)   | Module-gated                         |
| media               | `tenant_settings.media`             | `media` (addon)            | Module-gated                         |
| landing-page        | `tenant_settings.landing_pages`     | `landing_pages` (addon)    | Module-gated                         |
| integrations        | `tenant_settings.integrations`      | `integrations` (addon)     | Module-gated (consolidated channels) |
| ai-settings         | `tenant_settings.ai_channels`       | `ai_chat` (addon)          | Module-gated                         |
| ai-limits           | `tenant_settings.ai_limits`         | `ai_chat` (addon)          | Module-gated                         |
| ai-credentials      | `tenant_settings.ai_credentials`    | `ai_chat` (addon)          | Module-gated                         |
| settings            | `tenant_settings.business_settings` | `business_settings` (core) | Active by default, CAN deactivate    |
| notifications       | `tenant_settings.notifications`     | `notifications` (core)     | Active by default, CAN deactivate    |

#### Module-to-Manager-Sidebar Mapping

This table shows which manager navigation items belong to which module (used by §6.4 navigation gating):

| Manager Nav Item    | Route                         | Module Code               | Notes                           |
| ------------------- | ----------------------------- | ------------------------- | ------------------------------- |
| Dashboard           | `/manager-dashboard`          | _(none)_                  | Always visible                  |
| Tickets             | `/manager-tickets`            | `ticketing` (core)        | Module-gated                    |
| AI Conversations    | `/manager-ai-conversations`   | `ai_chat` (addon)         | Module-gated                    |
| Customer Management | `/manager-customers`          | `contacts` (foundation)   | Always visible                  |
| Broadcasts          | `/manager-broadcasts`         | `broadcasts` (addon)      | Module-gated                    |
| WhatsApp Templates  | `/manager-whatsapp-templates` | `integrations` (addon)    | Feature: `whatsapp.templates`   |
| Team                | `/manager-team`               | `contacts` (foundation)   | Always visible                  |
| Service Catalog     | `/manager-services`           | `service_catalog` (addon) | Module-gated                    |
| Product Catalog     | `/manager-products`           | `ecommerce` (addon)       | Module-gated                    |
| Bulk Products       | `/manager-bulk-products`      | `ecommerce` (addon)       | Feature: `products.bulk_import` |
| Company Profile     | `/manager-company-profile`    | `contacts` (foundation)   | Feature: `company_profile`      |
| Media Library       | `/manager-media`              | `media` (addon)           | Module-gated                    |

> **Note:** 27 manager pages, 8 agent pages, and 2 customer pages are fully mapped in `13_MODULE_SYSTEM_TREE_ANALYSIS.md` §5. The table above shows only the primary navigation items.

---

## 3. CHECK FUNCTIONS

### 3.1 Module Active Check

Used in provisioning scripts, admin panel queries, and database-level RPCs. **Not for RLS policies** (see §11.1).

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §3.1

**Signature:** `is_module_active(p_tenant_id uuid, p_module_code text) RETURNS boolean`

**Logic:** Checks `tenant_modules.is_active = true` AND `modules.is_active = true` (globally deprecated check) AND grace period on `expires_at`. `STABLE SECURITY DEFINER`.

### 3.2 Module Feature Check (with dot-notation parent gating + intra-module dependencies)

Resolves feature value: tenant override → module default → `false`. For nested features (`channels_config.whatsapp`), the parent must also be enabled. For features with `requires` declarations (rich format), all required features must also be enabled.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §3.2

**Signature:** `is_feature_enabled(p_tenant_id uuid, p_module_code text, p_feature_key text) RETURNS boolean`

**Resolution order:** tenant override → module default (simple or rich format) → `false`. Also checks: parent key enabled (dot-notation), globally deprecated modules, grace period on expiry, and intra-module `requires` deps.

**Nested feature behavior matrix:**

| Parent `channels_config` | Child `channels_config.whatsapp` | Result                |
| ------------------------ | -------------------------------- | --------------------- |
| `true`                   | `true`                           | `true`                |
| `true`                   | `false`                          | `false`               |
| `false`                  | `true`                           | `false` — parent gate |
| `false`                  | `false`                          | `false`               |

**Intra-module dependency behavior matrix** (ai_chat example: `rag` requires `conversations`):

| `conversations` | `rag` (requires conversations) | Result                       |
| --------------- | ------------------------------ | ---------------------------- |
| `true`          | `true`                         | `true`                       |
| `true`          | `false`                        | `false`                      |
| `false`         | `true`                         | `false` — dependency not met |
| `false`         | `false`                        | `false`                      |

### 3.3 Platform Feature Check

For cross-module features that span multiple modules.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §3.3

**Signature:** `is_platform_feature_enabled(p_tenant_id uuid, p_feature_code text) RETURNS boolean`

**Logic:** Tenant override (`tenant_platform_features`) → platform default (`platform_features.default_value`) → `false`.

---

## 4. MODULE ACTIVATION / DEACTIVATION RPCs

### 4.1 `activate_module` (with advisory lock + dependency validation)

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.1

**Signature:** `activate_module(p_tenant_id uuid, p_module_code text, p_activated_by uuid) RETURNS jsonb`

**Behavior:** Advisory lock per tenant → validates module exists & is globally active → checks `depends_on` → upserts `tenant_modules` row with normalized defaults.

> **Note:** `normalize_default_features()` converts rich-format defaults (e.g., `{ "rag": { "default": true, "requires": ["conversations"] } }`) to simple booleans (`{ "rag": true }`) before storing in `tenant_modules.features`. The rich metadata (`requires`, etc.) is retained only in `modules.default_features` and used by `is_feature_enabled()` and `validate_feature_dependencies()` at check time.

### 4.2 `deactivate_module` (with core protection + cascade option)

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.2

**Signature:** `deactivate_module(p_tenant_id uuid, p_module_code text, p_cascade boolean DEFAULT false) RETURNS jsonb`

**Behavior:** Advisory lock → rejects foundation modules → checks reverse dependencies → optionally cascades deactivation → sets `is_active = false`.

### 4.3 `activate_modules_batch` (for tenant provisioning)

Activates multiple modules in a single transaction with one advisory lock, sorted by dependency order.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.3

**Signature:** `activate_modules_batch(p_tenant_id uuid, p_module_codes text[], p_activated_by uuid) RETURNS jsonb`

### 4.4 `seed_module_data` (version-aware module-specific seed data)

Seeds initial data for a module and stamps `_data_version` in `tenant_modules.settings` for the upgrade path (see §4.11 `upgrade_module_data`).

> **✅ Implementation:** See `supabase/migrations/20260406_seed_module_feature_toggle_data.sql`
>
> That migration file contains:
>
> - Complete `public.modules` registry (1 foundation + 3 core + 8 addon modules with all `default_features`)
> - Complete `public.platform_features` registry (5 cross-module features)
> - The full `seed_module_data()` function with seed logic for ALL 12 modules
> - Module-to-Tenant-Settings-Tab mapping reference (17 tabs)
> - Module-to-Manager-Sidebar mapping reference (27 pages)
> - Agent Pages mapping (8 pages) and Customer Pages mapping (2 pages)
> - Cleanup of old individual channel modules (whatsapp, messenger, instagram, telegram, tiktok)

**Signature:** `seed_module_data(p_tenant_id uuid, p_module_code text) RETURNS void`

**Modules covered by `seed_module_data` (12 total):**

| Module Code         | Seed Data                                                                         |
| ------------------- | --------------------------------------------------------------------------------- |
| `contacts`          | Default team (الدعم العام)                                                        |
| `ticketing`         | Default ticket_settings, 4 priorities (حرج/عالي/عادي/منخفض), escalation settings  |
| `notifications`     | Default email config (disabled)                                                   |
| `business_settings` | Default working hours (Sun–Thu 09:00–17:00), timezone Asia/Riyadh                 |
| `landing_pages`     | Default landing_page_configs row in **public** schema                             |
| `ai_chat`           | Widget config, 4 suggested questions, web messaging channel                       |
| `knowledge_base`    | _(none — articles are user-created)_                                              |
| `media`             | Default "General" media folder                                                    |
| `service_catalog`   | _(none — services are template/user-created)_                                     |
| `ecommerce`         | _(none — products are user-created)_                                              |
| `integrations`      | All 5 messaging channel configs (whatsapp with auth/rate limits, others disabled) |
| `broadcasts`        | _(none — broadcasts are user-created)_                                            |

### 4.5 `update_module_features` (toggle feature flags for a tenant)

Updates individual feature flags for a tenant's module. Validates keys against module defaults, respects dot-notation parent rules, and enforces intra-module feature dependencies (auto-disables dependents when a required feature is disabled).

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.5

**Signature:** `update_module_features(p_tenant_id uuid, p_module_code text, p_features jsonb, p_updated_by uuid) RETURNS jsonb`

**Behavior:** Verifies module is active → merges incoming features with existing → auto-disables children (dot-notation) and dependents (intra-module `requires`) when a feature is set to `false` → returns merged features + list of auto-disabled keys.

**Usage:**

```sql
-- Toggle a single feature
SELECT public.update_module_features(
  'tenant-uuid', 'landing_pages',
  '{"custom_domain": false}'::jsonb,
  'admin-uuid'
);

-- Toggle a feature for ai_chat
SELECT public.update_module_features(
  'tenant-uuid', 'ai_chat',
  '{"rag": false}'::jsonb,
  'admin-uuid'
);
-- Result: rag feature disabled for this tenant's ai_chat module
```

### 4.6 `update_module_settings` (update per-tenant module config)

Updates module-specific settings (e.g., theme, limits) for a tenant. Preserves the `_data_version` key used by the seed data upgrade path (§4.11). **Settings schema validation** is performed in the API layer before calling this RPC (see §5.12) — the RPC itself does not validate against `modules.settings_schema` to keep the DB layer simple.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.6

**Signature:** `update_module_settings(p_tenant_id uuid, p_module_code text, p_settings jsonb, p_updated_by uuid) RETURNS jsonb`

**Behavior:** Verifies module is active → rejects reserved `_data_version` key → merges incoming settings with existing (partial update) → returns merged settings.

**Usage:**

```sql
SELECT public.update_module_settings(
  'tenant-uuid', 'landing_pages',
  '{"default_theme": "modern", "max_sections": 20}'::jsonb,
  'admin-uuid'
);
```

### 4.7 `get_tenant_modules` (list modules with merged features)

Returns all modules for a tenant with resolved features (defaults merged with tenant overrides) and activation status. Used by the admin panel `GET /api/admin/tenants/[id]/modules` endpoint.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.7

**Signature:** `get_tenant_modules(p_tenant_id uuid, p_active_only boolean DEFAULT true) RETURNS jsonb`

**Usage:**

```sql
-- Active modules only (for tenant-facing views)
SELECT public.get_tenant_modules('tenant-uuid', true);

-- All modules with status (for admin panel)
SELECT public.get_tenant_modules('tenant-uuid', false);
```

### 4.8 `set_platform_feature` (enable/disable platform feature for tenant)

Upserts a platform feature override for a tenant.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.8

**Signature:** `set_platform_feature(p_tenant_id uuid, p_feature_code text, p_enabled boolean, p_enabled_by uuid) RETURNS jsonb`

**Usage:**

```sql
SELECT public.set_platform_feature('tenant-uuid', 'multi_currency', true, 'admin-uuid');
SELECT public.set_platform_feature('tenant-uuid', 'bulk_export', false);
```

### 4.9 `get_tenant_platform_features` (list resolved platform features)

Returns all platform features with resolved values (default + tenant override). Used by the admin panel `GET /api/admin/tenants/[id]/platform-features` endpoint.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.9

**Signature:** `get_tenant_platform_features(p_tenant_id uuid) RETURNS jsonb`

**Usage:**

```sql
SELECT public.get_tenant_platform_features('tenant-uuid');
-- Returns: { "success": true, "data": [
--   { "code": "multi_currency", "is_enabled": false, "has_override": false, ... },
--   { "code": "barcode_scanning", "is_enabled": true, "has_override": true, ... }
-- ]}
```

### 4.10 `reset_module_features` (reset tenant overrides to module defaults)

Clears all tenant-specific feature overrides for a module, reverting to module defaults.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.10

**Signature:** `reset_module_features(p_tenant_id uuid, p_module_code text, p_reset_by uuid) RETURNS jsonb`

**Behavior:** Verifies module is active → resets `tenant_modules.features` to `normalize_default_features(module.default_features)` → returns previous and reset-to features.

**Usage:**

```sql
SELECT public.reset_module_features('tenant-uuid', 'landing_pages', 'admin-uuid');
-- Returns: { "success": true, "module": "landing_pages",
--   "previous_features": { "custom_domain": true, ... },
--   "reset_to": { "custom_domain": false, ... }
-- }
```

### 4.11 `upgrade_module_data` (seed data upgrade path)

Upgrades module-specific seed data for existing tenants when the module's `data_version` evolves. Compares the tenant's `_data_version` in `settings` against the module's current `data_version` and applies incremental upgrades.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.11

**Signature:** `upgrade_module_data(p_tenant_id uuid, p_module_code text) RETURNS jsonb`

**Behavior:** Compares `tenant_modules.settings->>'_data_version'` against `modules.data_version` → applies version-specific `CASE` blocks → stamps new version. Safe to run repeatedly (skips already-current tenants).

**Usage:**

```sql
-- Upgrade a single tenant's module data
SELECT public.upgrade_module_data('tenant-uuid', 'landing_pages');

-- Upgrade all tenants for a module (run after deploying a new module version)
DO $$
DECLARE v_tenant RECORD;
BEGIN
  FOR v_tenant IN
    SELECT tenant_id FROM public.tenant_modules
    WHERE module_code = 'landing_pages' AND is_active = true
  LOOP
    PERFORM public.upgrade_module_data(v_tenant.tenant_id, 'landing_pages');
  END LOOP;
END $$;
```

### 4.12 `track_module_usage` (usage analytics upsert)

Upserts a usage stat row for the current day. Called from the API middleware (§5.13) after successful module-gated requests.

> **Implementation:** See `20260405_create_module_feature_toggle_schema.sql` §4.12

**Signature:** `track_module_usage(p_tenant_id uuid, p_module_code text, p_feature_key text, p_user_id uuid, p_is_error boolean) RETURNS void`

**Behavior:** Upserts into `module_usage_stats` using `ON CONFLICT ... DO UPDATE SET api_hits = api_hits + 1`. `unique_users` is approximate.

**Usage:**

```sql
-- Track a successful module hit
SELECT public.track_module_usage('tenant-uuid', 'landing_pages', NULL, 'user-uuid');

-- Track a feature-level hit
SELECT public.track_module_usage('tenant-uuid', 'ai_chat', 'rag', 'user-uuid');

-- Track an error
SELECT public.track_module_usage('tenant-uuid', 'media', NULL, 'user-uuid', true);
```

## 5. MIDDLEWARE INTEGRATION

### 5.1 Existing HSA Middleware Stack

HSA has two middleware systems for different audiences:

```
┌─────────────────────────────────────────────────────────────────────┐
│ SYSTEM ADMIN ROUTES (/api/admin/...)                                │
│                                                                     │
│ withPermissionCheck('tenants.view',     ← PERMISSION GATE           │
│   withSystemAdminContext(handler)       ← AUTH + ROLE (no tenant ctx)│
│ )                                                                   │
│                                                                     │
│ File: lib/auth/api-permission-guard.ts                              │
│ - Validates auth session                                            │
│ - Loads system_admins row + permissions JSONB                       │
│ - Checks granular permission keys (e.g., 'tenants.view')           │
│ - Super admin with can_access_all_data bypasses checks              │
│ - Enforces tenant assignment scoping (assigned_tenant_ids)          │
│ - Passes { admin, supabase, ...routeParams } to handler            │
├─────────────────────────────────────────────────────────────────────┤
│ TENANT-FACING ROUTES (/api/landing-page/..., /api/media/...)           │
│                                                                     │
│ withManagerContext(handler)             ← AUTH + ROLE + TENANT CTX   │
│ withAuthenticatedContext(handler)       ← Same but allows customers  │
│ withAgentContext(handler)               ← Allows agents too          │
│                                                                     │
│ File: lib/api/with-schema-context.ts                                │
│ - Resolves tenant from headers/JWT (x-tenant-id, x-tenant-schema)  │
│ - Sets PostgreSQL search_path via set_tenant_context_schema()       │
│ - Passes { tenantId, schemaName, userId, userRole } to handler     │
└─────────────────────────────────────────────────────────────────────┘
```

**Key context wrappers (from `with-schema-context.ts`):**

| Wrapper                    | Allowed Roles                                      | Requires Tenant Context |
| -------------------------- | -------------------------------------------------- | ----------------------- |
| `withSystemAdminContext`   | `system_admin`                                     | No                      |
| `withManagerContext`       | `system_admin`, `support_manager`                  | Yes                     |
| `withAgentContext`         | `system_admin`, `support_manager`, `support_agent` | Yes                     |
| `withAuthenticatedContext` | All roles + `customer`                             | Yes                     |

### 5.2 Where Module Checks Fit — Three Scenarios

There are **three distinct scenarios** for module-awareness in API routes:

```
SCENARIO 1 — TENANT-FACING ROUTES (e.g., /api/landing-page/sections)
Manager accessing their own tenant's module features.

  withModuleCheck('landing_pages')           ← MODULE GATE (reads x-tenant-id from headers)
    → withManagerContext(handler)            ← AUTH + ROLE + TENANT GATE (sets search_path)
      → Handler                             ← Queries hit tenant schema
        → RLS                               ← USER GATE (own data)

SCENARIO 2 — SYSTEM ADMIN: MODULE MANAGEMENT (e.g., /api/admin/tenants/[id]/modules)
Admin activating/deactivating/configuring modules — no module check needed.

  withPermissionCheck('modules.activate')   ← PERMISSION GATE (system admin permissions)
    → withSystemAdminContext(handler)        ← AUTH + ROLE (no tenant context needed)
      → Handler calls RPCs directly         ← activate_module(), get_tenant_modules()

SCENARIO 3 — SYSTEM ADMIN: TENANT SETTINGS TABS (e.g., /api/admin/tenants/[id]/landing-page)
Admin managing tenant-specific features that belong to a module.
Needs BOTH permission AND module activation for the target tenant.

  withPermissionCheck('tenant_settings.landing_pages',   ← PERMISSION GATE
    withAdminModuleCheck('landing_pages',                 ← MODULE GATE (reads tenantId from URL)
      withSystemAdminContext(handler)                     ← AUTH + ROLE
    )
  )
```

**Key distinction:**

- **Scenario 2** routes _manage_ modules — they don't require the module to be active (you must be able to view/activate an inactive module)
- **Scenario 3** routes are _module-dependent features_ — they should only be accessible when the relevant module is active for that tenant (e.g., the "Landing Page" tab in tenant settings should 403 if landing_pages is not active)
- **Scenario 1** uses `withModuleCheck` which reads `x-tenant-id` from headers
- **Scenario 3** uses `withAdminModuleCheck` which reads tenant ID from the URL path (`/api/admin/tenants/[id]/...`)

### 5.3 `withModuleCheck` — Implementation

```typescript
// apps/admin/lib/api/with-module-check.ts
import { NextRequest, NextResponse } from "next/server";
import { isModuleActive, isFeatureEnabled } from "@/lib/cache/module-cache";

/**
 * Wraps a tenant-facing route handler with module activation check.
 * Reads x-tenant-id from request headers (set by Next.js middleware).
 *
 * Usage:
 *   withModuleCheck('landing_pages', withManagerContext(handler))
 *   withModuleCheck('ai_chat', withManagerContext(handler), { feature: 'rag' })
 */
export function withModuleCheck(
  moduleCode: string,
  handler: (request: NextRequest, ...args: any[]) => Promise<NextResponse>,
  options?: { feature?: string },
) {
  return async (request: NextRequest, ...args: any[]) => {
    const tenantId = request.headers.get("x-tenant-id");
    if (!tenantId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "MISSING_TENANT", message: "x-tenant-id required" },
        },
        { status: 400 },
      );
    }

    // Check module activation (cache-backed, 10s TTL)
    const moduleActive = await isModuleActive(tenantId, moduleCode);
    if (!moduleActive) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "MODULE_NOT_ENABLED",
            message: `Module '${moduleCode}' is not enabled for this tenant`,
          },
        },
        { status: 403 },
      );
    }

    // Optionally check specific feature within module (supports dot-notation)
    if (options?.feature) {
      const featureEnabled = await isFeatureEnabled(
        tenantId,
        moduleCode,
        options.feature,
      );
      if (!featureEnabled) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "FEATURE_NOT_ENABLED",
              message: `Feature '${options.feature}' is not enabled`,
            },
          },
          { status: 403 },
        );
      }
    }

    return handler(request, ...args);
  };
}
```

### 5.4 `withAdminModuleCheck` — System Admin Tenant Settings Routes

For system admin routes under `/api/admin/tenants/[id]/...`, tenant ID comes from the **URL path** (not headers). This variant extracts it using the same URL regex pattern that `withPermissionCheck` uses for `assertTenantAccess`.

```typescript
// apps/admin/lib/api/with-admin-module-check.ts
import { NextRequest, NextResponse } from "next/server";
import { isModuleActive, isFeatureEnabled } from "@/lib/cache/module-cache";

// Same regex used by withPermissionCheck for tenant-scoped routes
const TENANT_ROUTE_REGEX =
  /\/api\/admin\/tenants\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/**
 * Wraps a system admin route handler with module activation check.
 * Reads tenant ID from the URL path (/api/admin/tenants/[id]/...).
 *
 * Usage (always inside withPermissionCheck):
 *   withPermissionCheck('tenant_settings.landing_pages',
 *     withAdminModuleCheck('landing_pages',
 *       withSystemAdminContext(handler)
 *     )
 *   )
 */
export function withAdminModuleCheck(
  moduleCode: string,
  handler: (request: NextRequest, ...args: any[]) => Promise<NextResponse>,
  options?: { feature?: string },
) {
  return async (request: NextRequest, ...args: any[]) => {
    // Extract tenant ID from URL path
    const match = request.nextUrl.pathname.match(TENANT_ROUTE_REGEX);
    if (!match) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "MISSING_TENANT",
            message: "Cannot resolve tenant ID from URL path",
          },
        },
        { status: 400 },
      );
    }

    const tenantId = match[1];

    // Check module activation (cache-backed, 10s TTL)
    const moduleActive = await isModuleActive(tenantId, moduleCode);
    if (!moduleActive) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "MODULE_NOT_ENABLED",
            module: moduleCode,
            message: `Module '${moduleCode}' is not active for this tenant`,
          },
        },
        { status: 403 },
      );
    }

    // Optionally check specific feature within module
    if (options?.feature) {
      const featureEnabled = await isFeatureEnabled(
        tenantId,
        moduleCode,
        options.feature,
      );
      if (!featureEnabled) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "FEATURE_NOT_ENABLED",
              module: moduleCode,
              feature: options.feature,
              message: `Feature '${options.feature}' is not enabled`,
            },
          },
          { status: 403 },
        );
      }
    }

    return handler(request, ...args);
  };
}
```

### 5.5 Composing with Existing Middleware — Tenant-Facing Routes (Scenario 1)

```typescript
// ─── Landing page sections route (manager) ───
// apps/admin/app/api/landing-page/sections/route.ts
export const GET = withModuleCheck(
  "landing_pages",
  withManagerContext(async (req, context) => {
    const sections = await fetchSections(context.schemaName);
    return NextResponse.json({ success: true, data: sections });
  }),
);

// ─── Landing page with feature check (custom domain) ───
// apps/admin/app/api/landing-page/custom-domain/route.ts
export const POST = withModuleCheck(
  "landing_pages",
  withManagerContext(async (req, context) => {
    const result = await configureCustomDomain(context.schemaName, req);
    return NextResponse.json(result);
  }),
  { feature: "custom_domain" },
);

// ─── AI chat route with feature check (RAG) ───
// apps/admin/app/api/ai-chat/rag/route.ts
export const POST = withModuleCheck(
  "ai_chat",
  withManagerContext(async (req, context) => {
    const result = await queryRag(context.schemaName, req);
    return NextResponse.json(result);
  }),
  { feature: "rag" },
);

// ─── Platform feature check inside handler ───
// apps/admin/app/api/broadcasts/route.ts
export const POST = withModuleCheck(
  "broadcasts",
  withManagerContext(async (req, context) => {
    const smsEnabled = await isPlatformFeatureEnabled(
      context.tenantId,
      "sms_notifications",
    );
    if (smsEnabled) {
      return handleSmsBroadcast(req, context);
    }
    return handleChannelBroadcast(req, context);
  }),
);

// ─── Media library route ───
// apps/admin/app/api/media/files/route.ts
export const GET = withModuleCheck(
  "media",
  withManagerContext(async (req, context) => {
    const files = await fetchMediaFiles(context.schemaName, req);
    return NextResponse.json({ success: true, data: files });
  }),
);
```

### 5.6 System Admin: Module Management Routes (Scenario 2)

Routes for activating/deactivating/configuring modules themselves. **No module check needed** — these routes _manage_ modules, they don't _consume_ them. Uses `withPermissionCheck` + `withSystemAdminContext` only.

```typescript
// ─── List modules for a tenant ───
// apps/admin/app/api/admin/tenants/[id]/modules/route.ts
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";
import {
  withSystemAdminContext,
  getRouteId,
} from "@/lib/api/with-schema-context";
import { createSupabaseAdminClient } from "@/lib/supabase";

export const GET = withPermissionCheck(
  "modules.view",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("get_tenant_modules", {
      p_tenant_id: tenantId,
      p_active_only: false, // Admin sees all modules
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
  { logAccess: true },
);

// ─── Activate a module for a tenant ───
export const POST = withPermissionCheck(
  "modules.activate",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const { module_code } = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("activate_module", {
      p_tenant_id: tenantId,
      p_module_code: module_code,
      p_activated_by: context.userId,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
  { logAccess: true },
);

// ─── Update feature flags for a tenant's module ───
// apps/admin/app/api/admin/tenants/[id]/modules/[moduleCode]/features/route.ts
export const PATCH = withPermissionCheck(
  "modules.edit_features",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const { module_code, features } = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("update_module_features", {
      p_tenant_id: tenantId,
      p_module_code: module_code,
      p_features: features,
      p_updated_by: context.userId,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
  { logAccess: true },
);

// ─── Manage platform features for a tenant ───
// apps/admin/app/api/admin/tenants/[id]/platform-features/route.ts
export const GET = withPermissionCheck(
  "modules.view",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("get_tenant_platform_features", {
      p_tenant_id: tenantId,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
);

export const PATCH = withPermissionCheck(
  "modules.manage_platform_features",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const { feature_code, enabled } = await request.json();
    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("set_platform_feature", {
      p_tenant_id: tenantId,
      p_feature_code: feature_code,
      p_enabled: enabled,
      p_enabled_by: context.userId,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
  { logAccess: true },
);
```

### 5.7 System Admin: Module-Gated Tenant Settings Routes (Scenario 3)

Existing tenant settings routes (landing pages, media, AI settings, etc.) correspond to specific modules. When a system admin accesses a tenant's settings tab, the route should verify the relevant module is active for that tenant. Uses `withPermissionCheck` + `withAdminModuleCheck` + `withSystemAdminContext`.

**Module-to-tab mapping** — which existing tenant settings routes need module gating:

| Tenant Settings Tab | Tab ID           | Permission Key                      | Required Module            | Gate Needed?    |
| ------------------- | ---------------- | ----------------------------------- | -------------------------- | --------------- |
| Landing Page        | `landing-page`   | `tenant_settings.landing_pages`     | `landing_pages` (addon)    | Yes             |
| Media               | `media`          | `tenant_settings.media`             | `media` (addon)            | Yes             |
| Knowledge Base      | `knowledge`      | `tenant_settings.knowledge_base`    | `knowledge_base` (addon)   | Yes             |
| AI Settings         | `ai-settings`    | `tenant_settings.ai_channels`       | `ai_chat` (addon)          | Yes             |
| AI Limits           | `ai-limits`      | `tenant_settings.ai_limits`         | `ai_chat` (addon)          | Yes             |
| AI Credentials      | `ai-credentials` | `tenant_settings.ai_credentials`    | `ai_chat` (addon)          | Yes             |
| Service Catalog     | `services`       | `tenant_settings.categories`        | `service_catalog` (addon)  | Yes             |
| Products            | `products`       | `tenant_settings.products`          | `ecommerce` (addon)        | Yes             |
| Integrations        | `integrations`   | `tenant_settings.integrations`      | `integrations` (addon)     | Yes             |
| Tickets             | `tickets`        | `tenant_settings.tickets`           | `ticketing` (core)         | Yes (can deact) |
| Business Settings   | `settings`       | `tenant_settings.business_settings` | `business_settings` (core) | Yes (can deact) |
| Notifications       | `notifications`  | `tenant_settings.notifications`     | `notifications` (core)     | Yes (can deact) |
| Users               | `users`          | `tenant_settings.users`             | `contacts` (foundation)    | No — always on  |
| Teams               | `teams`          | `tenant_settings.teams`             | `contacts` (foundation)    | No — always on  |
| Districts           | `districts`      | `tenant_settings.districts`         | `contacts` (foundation)    | No — always on  |

> **Note:** Only `contacts` (foundation) tabs are ungated. Core modules (ticketing, notifications, business_settings) are active by default but CAN be deactivated, so their tabs need gating. All addon modules require gating.

```typescript
// ─── BEFORE (current — no module gate): ───
// apps/admin/app/api/admin/tenants/[id]/landing-page/route.ts
export const GET = withPermissionCheck(
  "tenant_settings.landing_pages",
  withSystemAdminContext(async (request, context, routeParams) => {
    // ...
  }),
);

// ─── AFTER (with module gate): ───
import { withAdminModuleCheck } from "@/lib/api/with-admin-module-check";

export const GET = withPermissionCheck(
  "tenant_settings.landing_pages",
  withAdminModuleCheck(
    "landing_pages",
    withSystemAdminContext(async (request, context, routeParams) => {
      const tenantId = getRouteId(routeParams);
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase.rpc("get_landing_page_sections", {
        p_tenant_id: tenantId,
      });
      if (error)
        return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data: data || [] });
    }),
  ),
  { logAccess: true },
);

// ─── AI settings route with module gate: ───
// apps/admin/app/api/admin/tenants/[id]/ai-settings/route.ts
export const GET = withPermissionCheck(
  "tenant_settings.ai_channels",
  withAdminModuleCheck(
    "ai_chat",
    withSystemAdminContext(async (request, context, routeParams) => {
      // ...
    }),
  ),
);
```

### 5.8 Tenant Settings UI: Module-Aware Tab Filtering

The tenant settings sidebar (`TenantSettingsSidebar`) currently filters tabs by **permissions only**. With modules, each tab definition needs an optional `moduleCode` field, and the sidebar must filter by BOTH permission AND module activation for the current tenant.

**Changes to `TenantSettingsTab` interface:**

```typescript
// components/tenants/tenant-settings-sidebar.tsx
export interface TenantSettingsTab {
  id: string;
  label: string;
  icon: LucideIcon;
  permission: PermissionKey | null;
  moduleCode?: string; // NEW — if set, tab is hidden when module is inactive
}
```

**Updated `TENANT_SETTINGS_CATEGORIES` (additions only):**

```typescript
// All non-foundation tabs need moduleCode. Foundation tabs (contacts) are always visible.
export const TENANT_SETTINGS_CATEGORIES: TenantSettingsCategory[] = [
  // ... overview (no module) ...
  // ... organization: users, teams, districts — contacts (foundation, always visible) ...
  {
    id: "tickets",
    label: "إدارة التذاكر",
    icon: Ticket,
    tabs: [
      {
        id: "tickets",
        label: "إعدادات التذاكر",
        icon: Settings,
        permission: "tenant_settings.tickets",
        moduleCode: "ticketing",
      },
      {
        id: "escalation",
        label: "التصعيد",
        icon: ArrowUpCircle,
        permission: "tenant_settings.escalations",
        moduleCode: "ticketing",
      },
    ],
  },
  {
    id: "catalog",
    label: "الكتالوج والمحتوى",
    icon: FolderTree,
    tabs: [
      {
        id: "services",
        label: "كتالوج الخدمات",
        icon: FolderTree,
        permission: "tenant_settings.categories",
        moduleCode: "service_catalog",
      },
      {
        id: "products",
        label: "المنتجات",
        icon: ShoppingBag,
        permission: "tenant_settings.products",
        moduleCode: "ecommerce",
      },
      {
        id: "knowledge",
        label: "قاعدة المعرفة",
        icon: BookOpen,
        permission: "tenant_settings.knowledge_base",
        moduleCode: "knowledge_base",
      },
      {
        id: "media",
        label: "الوسائط",
        icon: ImageIcon,
        permission: "tenant_settings.media",
        moduleCode: "media",
      },
      {
        id: "landing-page",
        label: "الموقع الإلكتروني",
        icon: Globe,
        permission: "tenant_settings.landing_pages",
        moduleCode: "landing_pages",
      },
    ],
  },
  {
    id: "ai-integrations",
    label: "الذكاء الاصطناعي والتكاملات",
    icon: Plug,
    tabs: [
      {
        id: "integrations",
        label: "تكامل القنوات",
        icon: Plug,
        permission: "tenant_settings.integrations",
        moduleCode: "integrations",
      },
      {
        id: "ai-settings",
        label: "إعدادات قنوات AI",
        icon: Bot,
        permission: "tenant_settings.ai_channels",
        moduleCode: "ai_chat",
      },
      {
        id: "ai-limits",
        label: "حدود AI",
        icon: Gauge,
        permission: "tenant_settings.ai_limits",
        moduleCode: "ai_chat",
      },
      {
        id: "ai-credentials",
        label: "مفاتيح API",
        icon: Key,
        permission: "tenant_settings.ai_credentials",
        moduleCode: "ai_chat",
      },
    ],
  },
  {
    id: "work-settings",
    label: "إعدادات العمل",
    icon: Clock,
    tabs: [
      {
        id: "settings",
        label: "ساعات العمل والعطلات",
        icon: Clock,
        permission: "tenant_settings.business_settings",
        moduleCode: "business_settings",
      },
      {
        id: "notifications",
        label: "الإشعارات",
        icon: Bell,
        permission: "tenant_settings.notifications",
        moduleCode: "notifications",
      },
    ],
  },
];
```

**Module-aware tab filtering (updated `getVisibleTabs`):**

```typescript
// Fetch tenant's active modules via API when loading tenant detail page
// GET /api/admin/tenants/[id]/modules → returns list with is_active flags

export function getVisibleTabs(
  hasPermission: (key: PermissionKey) => boolean,
  activeModules?: Set<string>, // module codes active for this tenant
): TenantSettingsTab[] {
  return TENANT_SETTINGS_CATEGORIES.flatMap((category) =>
    category.tabs.filter((tab) => {
      // Permission check (existing logic)
      if (tab.permission && !hasPermission(tab.permission)) return false;
      // Module check (NEW — if moduleCode is set, module must be active)
      if (tab.moduleCode && activeModules && !activeModules.has(tab.moduleCode))
        return false;
      return true;
    }),
  );
}
```

**Fetching active modules in tenant detail page:**

```typescript
// app/(admin)/tenants/[id]/page.tsx
const [activeModules, setActiveModules] = useState<Set<string>>(new Set());

useEffect(() => {
  if (!params.id) return;
  fetch(`/api/admin/tenants/${params.id}/modules`)
    .then((res) => (res.ok ? res.json() : { data: [] }))
    .then((result) => {
      const codes = (result.data || [])
        .filter((m: any) => m.is_active)
        .map((m: any) => m.code);
      setActiveModules(new Set(codes));
    })
    .catch(() => {});
}, [params.id]);

// Pass to sidebar:
const visibleTabs = getVisibleTabs(hasPermission, activeModules);
```

**Error handling in tab content** — if a user navigates directly to a module-gated tab URL and the module is inactive, the API returns `403 MODULE_NOT_ENABLED`. The tab component should handle this gracefully:

```typescript
// Show inline message instead of raw error
if (error?.code === "MODULE_NOT_ENABLED") {
  return (
    <div className="text-center py-8">
      <Package className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
      <p className="text-muted-foreground">
        هذه الميزة غير مفعلة لهذا المستأجر
      </p>
    </div>
  );
}
```

### 5.9 New Permissions for Module Management

Adding module management permissions requires updates across **7 locations** in the codebase. All changes are additive — no migrations needed since `system_admins.permissions` is a JSONB column that dynamically accepts new keys.

> **Super admin bypass:** `withPermissionCheck` already grants full access when `admin.admin_level === 'super_admin' && admin.can_access_all_data`. No change needed for this logic. However, all presets and defaults must still include the new keys explicitly.

---

#### 5.9.1 `AdminPermissions` Interface

**File:** `lib/types/system-admin.ts` → `AdminPermissions` interface
**Where:** After the `global_users` block (before legacy permissions)

```typescript
  // Global Users (Cross-Tenant - NOT tenant-specific)
  'global_users.view': boolean
  'global_users.manage': boolean
  // Module Management Permissions
  'modules.view': boolean                    // View module registry + tenant modules
  'modules.activate': boolean                // Activate/deactivate modules for tenants
  'modules.edit_features': boolean           // Toggle feature flags within modules
  'modules.edit_settings': boolean           // Edit module-specific settings
  'modules.manage_platform_features': boolean // Enable/disable cross-module platform features
  // Legacy permissions for backwards compatibility
  create_tenants?: boolean
```

#### 5.9.2 `PERMISSION_PRESETS` — All 4 Presets

**File:** `lib/types/system-admin.ts` → `PERMISSION_PRESETS`
**Where:** Add after `'global_users.manage'` line in each preset

```typescript
// ─── full_access preset: all true ───
'global_users.view': true, 'global_users.manage': true,
'modules.view': true, 'modules.activate': true, 'modules.edit_features': true, 'modules.edit_settings': true, 'modules.manage_platform_features': true,

// ─── standard preset: view + edit features, no activate/platform ───
'global_users.view': true, 'global_users.manage': false,
'modules.view': true, 'modules.activate': false, 'modules.edit_features': true, 'modules.edit_settings': true, 'modules.manage_platform_features': false,

// ─── support preset: view only ───
'global_users.view': true, 'global_users.manage': false,
'modules.view': true, 'modules.activate': false, 'modules.edit_features': false, 'modules.edit_settings': false, 'modules.manage_platform_features': false,

// ─── read_only preset: all false ───
'global_users.view': false, 'global_users.manage': false,
'modules.view': false, 'modules.activate': false, 'modules.edit_features': false, 'modules.edit_settings': false, 'modules.manage_platform_features': false,
```

#### 5.9.3 `PERMISSION_LABELS`

**File:** `lib/types/system-admin.ts` → `PERMISSION_LABELS`
**Where:** After the `global_users` section

```typescript
  // Module Management Permissions
  'modules.view': { en: 'View Modules', ar: 'عرض الوحدات', description: 'View module registry and tenant module status', category: 'modules' },
  'modules.activate': { en: 'Activate/Deactivate Modules', ar: 'تفعيل/تعطيل الوحدات', description: 'Activate or deactivate modules for tenants', category: 'modules' },
  'modules.edit_features': { en: 'Edit Module Features', ar: 'تعديل ميزات الوحدات', description: 'Toggle feature flags within modules for tenants', category: 'modules' },
  'modules.edit_settings': { en: 'Edit Module Settings', ar: 'تعديل إعدادات الوحدات', description: 'Edit module-specific settings (currency, tax, etc.)', category: 'modules' },
  'modules.manage_platform_features': { en: 'Manage Platform Features', ar: 'إدارة ميزات المنصة', description: 'Enable/disable cross-module platform features', category: 'modules' },
```

#### 5.9.4 `PERMISSION_CATEGORIES`

**File:** `lib/types/system-admin.ts` → `PERMISSION_CATEGORIES`
**Where:** After `global_users`

```typescript
  global_users: { en: 'Global Users', ar: 'المستخدمين العامين' },
  modules: { en: 'Modules', ar: 'الوحدات' },
```

#### 5.9.5 `PERMISSIONS_BY_CATEGORY`

**File:** `components/system-admins/admin-permissions-editor.tsx` → `PERMISSIONS_BY_CATEGORY`
**Where:** After `global_users` entry

```typescript
  global_users: ['global_users.view', 'global_users.manage'],
  modules: [
    'modules.view',
    'modules.activate',
    'modules.edit_features',
    'modules.edit_settings',
    'modules.manage_platform_features',
  ],
```

#### 5.9.6 `PERMISSION_KEYS` Array + `newPreset` Defaults

**File:** `components/system-admins/permission-presets-manager.tsx`

Add to `PERMISSION_KEYS` array:

```typescript
const PERMISSION_KEYS: (keyof AdminPermissions)[] = [
  // ... existing keys ...
  "tenant_settings.ai_credentials",
  "tenant_settings.ai_credentials_edit",
  // Add:
  "modules.view",
  "modules.activate",
  "modules.edit_features",
  "modules.edit_settings",
  "modules.manage_platform_features",
];
```

Add to `newPreset` default permissions object:

```typescript
const [newPreset, setNewPreset] = useState<Partial<PermissionPreset>>({
  // ... existing defaults ...
  "global_users.view": false,
  "global_users.manage": false,
  // Add:
  "modules.view": false,
  "modules.activate": false,
  "modules.edit_features": false,
  "modules.edit_settings": false,
  "modules.manage_platform_features": false,
});
```

#### 5.9.7 `ROUTE_PERMISSIONS`

**File:** `lib/hooks/use-admin-permissions.ts` → `ROUTE_PERMISSIONS`
**Where:** After existing route entries

```typescript
const ROUTE_PERMISSIONS: Record<string, PermissionKey | PermissionKey[]> = {
  // ... existing routes ...
  "/activity-logs": "activity_logs.view",
  "/tickets": "tickets.view",
  "/teams": "teams.view",
  // Add:
  "/modules": "modules.view",
};
```

#### 5.9.8 SQL Migration — Database-Level Permission Updates

A Supabase migration is required to update the DB-level permission system. This follows the exact same pattern as `supabase/migrations/20260401_add_media_permissions.sql`.

**Migration file:** `supabase/migrations/YYYYMMDD_add_module_permissions.sql`

```sql
-- Migration: Add Module Management Permissions
-- Description: Adds new permissions for module management
--   modules.view, modules.activate, modules.edit_features,
--   modules.edit_settings, modules.manage_platform_features

-- =====================================================
-- STEP 1: Update system_roles with new module permissions
-- =====================================================

-- Super Admin - full module management access
UPDATE public.system_roles
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": true,
    "modules.edit_features": true,
    "modules.edit_settings": true,
    "modules.manage_platform_features": true
}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

-- Admin - view + edit features/settings, no activate or platform features
UPDATE public.system_roles
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": false,
    "modules.edit_features": true,
    "modules.edit_settings": true,
    "modules.manage_platform_features": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

-- Support - view only
UPDATE public.system_roles
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": false,
    "modules.edit_features": false,
    "modules.edit_settings": false,
    "modules.manage_platform_features": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- =====================================================
-- STEP 2: Backfill existing super_admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": true,
    "modules.edit_features": true,
    "modules.edit_settings": true,
    "modules.manage_platform_features": true
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 3: Backfill existing admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": false,
    "modules.edit_features": true,
    "modules.edit_settings": true,
    "modules.manage_platform_features": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 4: Backfill existing support users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "modules.view": true,
    "modules.activate": false,
    "modules.edit_features": false,
    "modules.edit_settings": false,
    "modules.manage_platform_features": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;

-- =====================================================
-- STEP 5: Add permission_definitions rows for UI
-- =====================================================
-- Sort order: modules category uses 2001-2005
-- (after global_users 1901-1902, before legacy 9001+)

INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES
  ('modules.view', 'View Modules', 'عرض الوحدات', 'View module registry and tenant module status', 'عرض سجل الوحدات وحالة وحدات المستأجر', 'modules', 'الوحدات', 2001),
  ('modules.activate', 'Activate/Deactivate Modules', 'تفعيل/تعطيل الوحدات', 'Activate or deactivate modules for tenants', 'تفعيل أو تعطيل الوحدات للمستأجرين', 'modules', 'الوحدات', 2002),
  ('modules.edit_features', 'Edit Module Features', 'تعديل ميزات الوحدات', 'Toggle feature flags within modules for tenants', 'تبديل علامات الميزات داخل الوحدات للمستأجرين', 'modules', 'الوحدات', 2003),
  ('modules.edit_settings', 'Edit Module Settings', 'تعديل إعدادات الوحدات', 'Edit module-specific settings (currency, tax, etc.)', 'تعديل إعدادات الوحدة (العملة، الضريبة، إلخ)', 'modules', 'الوحدات', 2004),
  ('modules.manage_platform_features', 'Manage Platform Features', 'إدارة ميزات المنصة', 'Enable/disable cross-module platform features', 'تفعيل/تعطيل ميزات المنصة عبر الوحدات', 'modules', 'الوحدات', 2005)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  name_ar = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  description_ar = EXCLUDED.description_ar,
  category = EXCLUDED.category,
  category_ar = EXCLUDED.category_ar,
  sort_order = EXCLUDED.sort_order;

-- =====================================================
-- SUMMARY
-- =====================================================
-- New Permissions Added:
--
-- Module Management:
--   - modules.view: View module registry and tenant module status
--   - modules.activate: Activate/deactivate modules for tenants
--   - modules.edit_features: Toggle feature flags within modules
--   - modules.edit_settings: Edit module-specific settings
--   - modules.manage_platform_features: Enable/disable platform features
--
-- Permission Matrix:
-- +--------------------------------------+-------------+-------+---------+
-- | Permission                           | Super Admin | Admin | Support |
-- +--------------------------------------+-------------+-------+---------+
-- | modules.view                         |     true    | true  |  true   |
-- | modules.activate                     |     true    | false |  false  |
-- | modules.edit_features                |     true    | true  |  false  |
-- | modules.edit_settings                |     true    | true  |  false  |
-- | modules.manage_platform_features     |     true    | false |  false  |
-- +--------------------------------------+-------------+-------+---------+
```

#### 5.9.9 Summary — All Locations Requiring Changes

**TypeScript (Frontend):**

| #   | File                                                                                        | What to Add                                                                   |
| --- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | `lib/types/system-admin.ts` → `AdminPermissions`                                            | 5 new `modules.*` boolean keys                                                |
| 2   | `lib/types/system-admin.ts` → `PERMISSION_PRESETS`                                          | `modules.*` keys in all 4 presets (full_access, standard, support, read_only) |
| 3   | `lib/types/system-admin.ts` → `PERMISSION_LABELS`                                           | 5 label entries with en/ar/description                                        |
| 4   | `lib/types/system-admin.ts` → `PERMISSION_CATEGORIES`                                       | `modules` category entry                                                      |
| 5   | `components/system-admins/admin-permissions-editor.tsx` → `PERMISSIONS_BY_CATEGORY`         | `modules` group array                                                         |
| 6   | `components/system-admins/permission-presets-manager.tsx` → `PERMISSION_KEYS` + `newPreset` | 5 keys in array + 5 defaults                                                  |
| 7   | `lib/hooks/use-admin-permissions.ts` → `ROUTE_PERMISSIONS`                                  | `/modules` route mapping                                                      |

**SQL (Database Migration):**

| #   | Table                           | What to Add                                                    |
| --- | ------------------------------- | -------------------------------------------------------------- |
| 8   | `public.system_roles`           | JSONB merge `modules.*` per role (super_admin, admin, support) |
| 9   | `public.system_admins`          | Backfill existing users by `admin_level`                       |
| 10  | `public.permission_definitions` | 5 rows with sort_order 2001–2005                               |

### 5.10 Module Cache (Short TTL + Batch Load)

Optimized for serverless (Vercel). 10-second TTL, batch-loads all modules per tenant in a single query with merged defaults. Supports both simple (`true`/`false`) and rich (`{ "default": true, "requires": [...] }`) feature definitions. The `featureDeps` map stores intra-module dependency info for runtime checks.

```typescript
// apps/admin/lib/cache/module-cache.ts
import { createSupabaseAdminClient } from "@/lib/supabase";

const CACHE_TTL_MS = parseInt(process.env.MODULE_CACHE_TTL_MS || "10000"); // 10s default

interface ModuleCacheEntry {
  active: boolean;
  features: Record<string, boolean>; // merged: defaults + tenant overrides (booleans only)
  featureDeps: Record<string, string[]>; // intra-module deps: { "rag": ["conversations"] }
  expiresAt: number;
}

const moduleCache = new Map<string, ModuleCacheEntry>();

/**
 * Normalizes default_features from mixed format to flat booleans + dependency map.
 * Simple: { "publishing": true } → features["publishing"] = true
 * Rich:   { "rag": { "default": true, "requires": ["conversations"] } }
 *         → features["rag"] = true, featureDeps["rag"] = ["conversations"]
 */
function normalizeDefaults(defaults: Record<string, any>): {
  features: Record<string, boolean>;
  deps: Record<string, string[]>;
} {
  const features: Record<string, boolean> = {};
  const deps: Record<string, string[]> = {};
  for (const [key, val] of Object.entries(defaults)) {
    if (typeof val === "boolean") {
      features[key] = val;
    } else if (typeof val === "object" && val !== null && "default" in val) {
      features[key] = val.default ?? false;
      if (Array.isArray(val.requires) && val.requires.length > 0) {
        deps[key] = val.requires;
      }
    }
  }
  return { features, deps };
}

export async function isModuleActive(
  tenantId: string,
  moduleCode: string,
): Promise<boolean> {
  const key = `${tenantId}:${moduleCode}`;
  const cached = moduleCache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.active;
  }

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("tenant_modules")
    .select("is_active, features, expires_at, modules!inner(default_features)")
    .eq("tenant_id", tenantId)
    .eq("module_code", moduleCode)
    .single();

  const active =
    data?.is_active === true &&
    (!data?.expires_at || new Date(data.expires_at) > new Date());

  // Normalize defaults (handles both simple and rich format)
  const rawDefaults = (data?.modules as any)?.default_features || {};
  const { features: normalizedDefaults, deps } = normalizeDefaults(rawDefaults);

  // Merge: normalized defaults + tenant overrides (tenant wins)
  const merged = { ...normalizedDefaults, ...(data?.features || {}) };

  moduleCache.set(key, {
    active,
    features: merged,
    featureDeps: deps,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return active;
}

export async function isFeatureEnabled(
  tenantId: string,
  moduleCode: string,
  featureKey: string,
): Promise<boolean> {
  const key = `${tenantId}:${moduleCode}`;
  const cached = moduleCache.get(key);

  // Ensure module is loaded in cache
  if (!cached || cached.expiresAt <= Date.now()) {
    await isModuleActive(tenantId, moduleCode);
  }

  const entry = moduleCache.get(key);
  if (!entry?.active) return false;

  // Resolve feature value from merged features (defaults + overrides)
  const value = entry.features[featureKey] ?? false;
  if (!value) return false;

  // If child feature (dot-notation), check parent
  if (featureKey.includes(".")) {
    const parentKey = featureKey.split(".")[0];
    const parentValue = entry.features[parentKey] ?? false;
    if (!parentValue) return false;
  }

  // Check intra-module feature dependencies
  const requiredFeatures = entry.featureDeps[featureKey];
  if (requiredFeatures) {
    for (const req of requiredFeatures) {
      if (!(entry.features[req] ?? false)) return false;
    }
  }

  return true;
}

// Batch load all modules for a tenant (called once per request in middleware)
export async function loadTenantModules(
  tenantId: string,
): Promise<Map<string, ModuleCacheEntry>> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("tenant_modules")
    .select(
      "module_code, is_active, features, expires_at, modules!inner(default_features)",
    )
    .eq("tenant_id", tenantId)
    .eq("is_active", true);

  const modules = new Map<string, ModuleCacheEntry>();
  for (const row of data || []) {
    const active =
      row.is_active &&
      (!row.expires_at || new Date(row.expires_at) > new Date());

    // Normalize defaults (handles both simple and rich format)
    const rawDefaults = (row.modules as any)?.default_features || {};
    const { features: normalizedDefaults, deps } =
      normalizeDefaults(rawDefaults);

    // Merge: normalized defaults + tenant overrides (tenant wins)
    const merged = { ...normalizedDefaults, ...(row.features || {}) };

    const entry: ModuleCacheEntry = {
      active,
      features: merged,
      featureDeps: deps,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    moduleCache.set(`${tenantId}:${row.module_code}`, entry);
    modules.set(row.module_code, entry);
  }

  return modules;
}
```

`loadTenantModules()` batch-loads ALL active modules in a single query with a JOIN to `modules` for defaults. Called once per request, then individual `isModuleActive` / `isFeatureEnabled` checks are cache hits with zero DB queries.

### 5.11 Platform Feature Cache

```typescript
// apps/admin/lib/cache/platform-feature-cache.ts
import { createSupabaseAdminClient } from "@/lib/supabase";

const CACHE_TTL_MS = parseInt(process.env.MODULE_CACHE_TTL_MS || "10000");
const platformFeatureCache = new Map<
  string,
  { enabled: boolean; expiresAt: number }
>();

export async function isPlatformFeatureEnabled(
  tenantId: string,
  featureCode: string,
): Promise<boolean> {
  const key = `${tenantId}:platform:${featureCode}`;
  const cached = platformFeatureCache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.enabled;
  }

  const supabase = createSupabaseAdminClient();
  const { data } = await supabase.rpc("is_platform_feature_enabled", {
    p_tenant_id: tenantId,
    p_feature_code: featureCode,
  });

  const enabled = data === true;
  platformFeatureCache.set(key, {
    enabled,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return enabled;
}

// Batch load all platform features for a tenant
export async function loadTenantPlatformFeatures(
  tenantId: string,
): Promise<Record<string, boolean>> {
  const supabase = createSupabaseAdminClient();
  const { data: overrides } = await supabase
    .from("tenant_platform_features")
    .select("feature_code, is_enabled")
    .eq("tenant_id", tenantId);

  const { data: defaults } = await supabase
    .from("platform_features")
    .select("code, default_value")
    .eq("is_active", true);

  const result: Record<string, boolean> = {};

  for (const d of defaults || []) {
    result[d.code] = d.default_value;
    platformFeatureCache.set(`${tenantId}:platform:${d.code}`, {
      enabled: d.default_value,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  for (const o of overrides || []) {
    result[o.feature_code] = o.is_enabled;
    platformFeatureCache.set(`${tenantId}:platform:${o.feature_code}`, {
      enabled: o.is_enabled,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  return result;
}
```

### 5.12 Settings Schema Validation (API Layer)

Validates `tenant_modules.settings` against the module's `settings_schema` (JSON Schema draft-07) before writing. This runs in the API layer (TypeScript) using `ajv`, not in the database.

```typescript
// apps/admin/lib/api/validate-module-settings.ts
import Ajv from "ajv";
import { createSupabaseAdminClient } from "@/lib/supabase";

const ajv = new Ajv({ allErrors: true, strict: false });

/**
 * Validates settings against the module's settings_schema.
 * Returns { valid: true } or { valid: false, errors: string[] }.
 * If the module has no settings_schema (empty {}), all settings are accepted.
 */
export async function validateModuleSettings(
  moduleCode: string,
  settings: Record<string, unknown>,
): Promise<{ valid: boolean; errors?: string[] }> {
  const supabase = createSupabaseAdminClient();
  const { data: module } = await supabase
    .from("modules")
    .select("settings_schema")
    .eq("code", moduleCode)
    .single();

  const schema = module?.settings_schema;
  if (!schema || Object.keys(schema).length === 0) {
    return { valid: true }; // No schema defined — accept all
  }

  // Strip reserved keys before validation
  const { _data_version, ...settingsToValidate } = settings as any;

  const validate = ajv.compile(schema);
  const valid = validate(settingsToValidate);

  if (!valid) {
    const errors = (validate.errors || []).map(
      (e) => `${e.instancePath || "/"} ${e.message}`,
    );
    return { valid: false, errors };
  }

  return { valid: true };
}
```

**Usage in module settings API route:**

```typescript
// apps/admin/app/api/admin/tenants/[id]/modules/[moduleCode]/settings/route.ts
export const PATCH = withPermissionCheck(
  "modules.edit_settings",
  withSystemAdminContext(async (request, context, routeParams) => {
    const tenantId = getRouteId(routeParams);
    const { module_code, settings } = await request.json();

    // Validate settings against module's JSON Schema
    const validation = await validateModuleSettings(module_code, settings);
    if (!validation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_SETTINGS", errors: validation.errors },
        },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.rpc("update_module_settings", {
      p_tenant_id: tenantId,
      p_module_code: module_code,
      p_settings: settings,
      p_updated_by: context.userId,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }),
  { logAccess: true },
);
```

### 5.13 Usage Tracking Middleware

Lightweight fire-and-forget usage tracking that runs after successful module-gated requests. Uses `track_module_usage` RPC (§4.12) via a non-blocking call to avoid adding latency.

```typescript
// apps/admin/lib/api/track-usage.ts
import { createSupabaseAdminClient } from "@/lib/supabase";

/**
 * Fire-and-forget usage tracking. Does not block the response.
 * Call after the module check passes and the handler runs successfully.
 */
export function trackModuleUsage(
  tenantId: string,
  moduleCode: string,
  featureKey?: string,
  userId?: string,
  isError?: boolean,
): void {
  // Non-blocking — don't await
  const supabase = createSupabaseAdminClient();
  supabase
    .rpc("track_module_usage", {
      p_tenant_id: tenantId,
      p_module_code: moduleCode,
      p_feature_key: featureKey ?? null,
      p_user_id: userId ?? null,
      p_is_error: isError ?? false,
    })
    .then(() => {})
    .catch((err) => {
      // Silently fail — usage tracking should never break requests
      console.warn("[module-usage] tracking failed:", err.message);
    });
}
```

**Integration with `withModuleCheck` (updated from §5.3):**

```typescript
// In withModuleCheck, after the handler runs successfully:
return async (request: NextRequest, ...args: any[]) => {
  const tenantId = request.headers.get("x-tenant-id");
  // ... module check logic ...

  const response = await handler(request, ...args);

  // Track usage (fire-and-forget, after response is ready)
  if (response.status < 400) {
    trackModuleUsage(tenantId!, moduleCode, options?.feature);
  } else {
    trackModuleUsage(tenantId!, moduleCode, options?.feature, undefined, true);
  }

  return response;
};
```

---

## 6. ADMIN UI — MODULE MANAGEMENT

### 6.1 System Admin: Global Module Management

Route: `/admin/modules`

- View all registered modules
- Enable/disable modules globally (set `modules.is_active`)
- View module dependency graph
- Manage platform features

### 6.2 System Admin: Tenant Module Management

Route: `/admin/tenants/[id]/modules`

- View tenant's active modules
- Activate/deactivate modules (with dependency validation)
- Configure feature flags per tenant (tree view for nested features)
- View module-specific settings
- View audit log

### 6.3 Manager: Module Settings

Route: `/manager-settings/modules`

- View their tenant's active modules (read-only — can't activate/deactivate)
- Configure feature flags within allowed range
- Module-specific settings (e.g., landing page theme, AI usage limits)

### 6.4 Tenant-Facing Navigation Gating (Manager / Agent / Customer)

Navigation items for tenant-facing roles are dynamically filtered based on active modules. Each `NavigationItem` gains an optional `moduleCode` and `featureKey` used to determine visibility.

```typescript
// apps/admin/lib/navigation.tsx — updated NavigationItem interface
interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
  moduleCode?: string; // NEW — if set, item hidden when module inactive
  featureKey?: string; // NEW — if set, item hidden when feature disabled
}
```

**Manager sidebar — module-gated items:**

```typescript
// apps/admin/lib/navigation.tsx → supportManagerNavigation (updated)
const supportManagerNavigation: NavigationItem[] = [
  { label: "لوحة القيادة", href: "/manager-dashboard", icon: LayoutDashboard },
  {
    label: "التذاكر",
    href: "/manager-tickets",
    icon: Ticket,
    moduleCode: "ticketing",
  },
  {
    label: "محادثات AI",
    href: "/manager-ai-conversations",
    icon: Bot,
    moduleCode: "ai_chat",
    featureKey: "conversations",
  },
  { label: "العملاء", href: "/manager-customers", icon: Users }, // contacts (foundation) — always visible
  {
    label: "الرسائل الجماعية",
    href: "/manager-broadcasts",
    icon: Megaphone,
    moduleCode: "broadcasts",
  },
  {
    label: "قوالب واتساب",
    href: "/manager-whatsapp-templates",
    icon: MessageSquare,
    moduleCode: "integrations",
    featureKey: "whatsapp.templates",
  },
  { label: "الفريق", href: "/manager-team", icon: UserCog }, // contacts (foundation) — always visible
  {
    label: "كتالوج الخدمات",
    href: "/manager-services",
    icon: FolderTree,
    moduleCode: "service_catalog",
  },
  {
    label: "المنتجات",
    href: "/manager-products",
    icon: ShoppingBag,
    moduleCode: "ecommerce",
  },
  { label: "ملف الشركة", href: "/manager-company-profile", icon: Building2 }, // contacts (foundation) — always visible
  {
    label: "مكتبة الوسائط",
    href: "/manager-media",
    icon: Image,
    moduleCode: "media",
  },
];
```

**Agent sidebar — module-gated items:**

```typescript
const supportAgentNavigation: NavigationItem[] = [
  { label: "لوحة القيادة", href: "/agent-dashboard", icon: LayoutDashboard },
  {
    label: "قائمة الانتظار",
    href: "/agent-queue",
    icon: ListOrdered,
    moduleCode: "ticketing",
  },
  {
    label: "تذاكري",
    href: "/agent-tickets",
    icon: Ticket,
    moduleCode: "ticketing",
  },
  {
    label: "محادثات AI",
    href: "/agent-ai-conversations",
    icon: Bot,
    moduleCode: "ai_chat",
    featureKey: "conversations",
  },
  {
    label: "طلبات التمديد",
    href: "/agent-extension-requests",
    icon: Clock,
    moduleCode: "ticketing",
    featureKey: "sla",
  },
  {
    label: "قاعدة المعرفة",
    href: "/agent-knowledge",
    icon: BookOpen,
    moduleCode: "knowledge_base",
  },
  {
    label: "الدردشة المباشرة",
    href: "/live-chat",
    icon: MessageCircle,
    moduleCode: "ai_chat",
    featureKey: "ai_features.human_handoff",
  },
];
```

**Customer navigation — module-gated items:**

```typescript
const customerNavigation: NavigationItem[] = [
  {
    label: "تذاكري",
    href: "/my-tickets",
    icon: Ticket,
    moduleCode: "ticketing",
  },
  { label: "ملفي", href: "/my-profile", icon: User }, // contacts (foundation) — always visible
];
```

**Navigation filtering hook:**

```typescript
// apps/admin/lib/hooks/use-module-nav.ts
export function useModuleFilteredNav(
  items: NavigationItem[],
  activeModules: Map<string, ModuleCacheEntry>,
): NavigationItem[] {
  return items.filter((item) => {
    // No module gate → always visible (foundation modules, dashboard)
    if (!item.moduleCode) return true;

    // Check module activation
    const moduleEntry = activeModules.get(item.moduleCode);
    if (!moduleEntry?.active) return false;

    // Check feature gate if specified
    if (item.featureKey) {
      const featureEnabled = resolveFeature(moduleEntry, item.featureKey);
      if (!featureEnabled) return false;
    }

    return true;
  });
}
```

### 6.5 Feature Tree Rendering (with Dependency Info)

Dot-notation feature keys are parsed into a tree for admin UI display. Features with intra-module dependencies show their `requires` list, and the UI disables toggling a feature ON when its required features are OFF.

```typescript
// apps/admin/lib/utils/feature-tree.ts
interface FeatureNode {
  key: string; // full key: 'channels_config.whatsapp'
  label: string; // display: 'whatsapp'
  enabled: boolean;
  requires: string[]; // intra-module deps: ['conversations']
  children: FeatureNode[];
}

/**
 * Builds a tree from flat features + dependency map.
 * @param features - merged features (defaults + tenant overrides), flat booleans
 * @param featureDeps - from normalizeDefaults(): { "rag": ["conversations"] }
 */
export function buildFeatureTree(
  features: Record<string, boolean>,
  featureDeps?: Record<string, string[]>,
): FeatureNode[] {
  const roots: FeatureNode[] = [];
  const nodeMap = new Map<string, FeatureNode>();

  const keys = Object.keys(features).sort();

  for (const key of keys) {
    const node: FeatureNode = {
      key,
      label: key.includes(".") ? key.split(".").pop()! : key,
      enabled: features[key],
      requires: featureDeps?.[key] ?? [],
      children: [],
    };
    nodeMap.set(key, node);

    if (key.includes(".")) {
      const parentKey = key.split(".")[0];
      const parent = nodeMap.get(parentKey);
      if (parent) {
        parent.children.push(node);
      }
    } else {
      roots.push(node);
    }
  }

  return roots;
}

// Example for landing_pages module:
//   ☑ page_builder
//   ☑ publishing
//   ☑ versioning
//   ☐ custom_domain           ← disabled by default
//   ☑ import_export
//
// Example for ai_chat module (with intra-module deps):
//   ☑ conversations
//   ☑ rag                     ← requires: [conversations]
//   ☑ auto_reply
//   ☑ channels_config
//   ☑ credentials_config
```

**Admin UI rendering for features with dependencies:**

```typescript
// Show dependency badge and disable toggle when deps not met
{node.requires.length > 0 && (
  <span className="text-xs text-muted-foreground ml-2">
    requires: {node.requires.join(', ')}
  </span>
)}
// Disable toggle when required features are off
const depsNotMet = node.requires.some(dep => !features[dep]);
<Switch disabled={depsNotMet} checked={node.enabled} ... />
```

Admin UI pattern for feature-gated sections:

```typescript
{isFeatureEnabled('landing_pages', 'versioning') && <VersionHistorySection />}
{isFeatureEnabled('ai_chat', 'rag') && <RagConfigSection />}
```

### 6.6 System Admin: Tenant Settings — Module-Aware Tabs

The tenant detail page sidebar (`TenantSettingsSidebar`) filters tabs by both **permissions** and **module activation**. Tabs like Products and Landing Pages are hidden when the corresponding module is inactive for that tenant. See §5.8 for full implementation details including:

- `TenantSettingsTab.moduleCode` field
- Updated `getVisibleTabs()` with dual filtering
- Active module fetching on tenant detail page load
- Graceful 403 `MODULE_NOT_ENABLED` error handling in tab content

### 6.7 Module Usage Analytics Dashboard

Route: `/admin/modules/analytics`

Displays aggregated module/feature usage data from `public.module_usage_stats` (§2.6). Helps system admins understand which modules are popular, which features are unused, and informs subscription tier design.

**Dashboard components:**

- **Module usage heatmap** — daily API hits per module across all tenants (last 30 days)
- **Top modules by tenant** — which tenants use which modules most heavily
- **Feature usage breakdown** — within each module, which features are actually used
- **Error rate chart** — modules with high error counts may need attention
- **Unused modules** — tenants with activated but zero-usage modules (candidates for deactivation)

**API endpoint:**

```typescript
// apps/admin/app/api/admin/modules/analytics/route.ts
export const GET = withPermissionCheck(
  "modules.view",
  withSystemAdminContext(async (request) => {
    const supabase = createSupabaseAdminClient();
    const url = new URL(request.url);
    const days = parseInt(url.searchParams.get("days") || "30");
    const moduleCode = url.searchParams.get("module") || undefined;

    const query = supabase
      .from("module_usage_stats")
      .select("*")
      .gte("stat_date", new Date(Date.now() - days * 86400000).toISOString());

    if (moduleCode) query.eq("module_code", moduleCode);

    const { data, error } = await query.order("stat_date", {
      ascending: false,
    });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, data });
  }),
);
```

---

## 7. MOBILE CLIENT — MODULE AWARENESS (DEFERRED)

> **Status:** Deferred. The `es_ecommerce_server` repositories are **deprecated**. Mobile client module awareness will be designed when a new mobile client is built after `FINAL_MIGRATION_PLAN_v2.md` is fully implemented and es_ecommerce_client (flutter) migrated to use HSA API for Multi Tenants.

---

## 8. TENANT PROVISIONING — MODULE ACTIVATION

### 8.1 During Tenant Creation

When creating a new tenant via admin panel, use batch activation:

```sql
-- After clone_schema completes:
SELECT public.activate_modules_batch(
  v_tenant_id,
  ARRAY['contacts', 'ticketing', 'notifications', 'business_settings', 'landing_pages', 'integrations'],  -- foundation + core + selected addons
  v_admin_id
);

-- Seed module-specific data (stamps _data_version in settings)
SELECT public.seed_module_data(v_tenant_id, 'landing_pages');
SELECT public.seed_module_data(v_tenant_id, 'media');
```

### 8.2 Module Seed Data

Some modules need initial data when activated (see §4.4 `seed_module_data`). Seed functions use `ON CONFLICT DO NOTHING` for idempotency and stamp `_data_version` in `tenant_modules.settings` for the upgrade path.

### 8.3 Upgrading Existing Tenants

When a module's seed data evolves (e.g., new default sections added), use `upgrade_module_data` (§4.11) to bring existing tenants up to the current `data_version`:

```sql
-- After deploying a new module version, run for all active tenants:
DO $$
DECLARE v_tenant RECORD;
BEGIN
  FOR v_tenant IN
    SELECT tenant_id FROM public.tenant_modules
    WHERE module_code = 'landing_pages' AND is_active = true
  LOOP
    PERFORM public.upgrade_module_data(v_tenant.tenant_id, 'landing_pages');
  END LOOP;
END $$;
```

This is safe to run repeatedly — tenants already at the current version are skipped.

---

## 9. SYSTEM ADAPTATION ARCHITECTURE — HOW ALL LAYERS ADAPT

This section provides the **holistic view** of how the module system integrates with every layer of the HSA platform — from database to edge functions to API middleware to UI — and how each user role experiences the adaptation.

### 9.1 Four-Layer Guard Model

Every request passes through up to **four independent guard layers**. Each layer has a single responsibility and fails fast with a specific error code:

```
┌─────────────────────────────────────────────────────────────────────────┐
│  REQUEST FLOW — Four-Layer Guard Model                                  │
│                                                                         │
│  Layer 1: AUTHENTICATION (Who are you?)                                 │
│  ├─ Supabase Auth session validation                                    │
│  ├─ JWT verification + role extraction                                  │
│  └─ Fail: 401 UNAUTHORIZED                                             │
│                                                                         │
│  Layer 2: AUTHORIZATION (What can you do?)                              │
│  ├─ System Admin: withPermissionCheck('tenant_settings.landing_pages')  │
│  ├─ Manager/Agent: withManagerContext / withAgentContext (role check)    │
│  ├─ Customer: withAuthenticatedContext                                  │
│  └─ Fail: 403 FORBIDDEN                                                │
│                                                                         │
│  Layer 3: MODULE GATE (Is this feature available for this tenant?)      │
│  ├─ withModuleCheck('landing_pages') — tenant-facing routes             │
│  ├─ withAdminModuleCheck('landing_pages') — admin tenant settings       │
│  ├─ Cache-backed (10s TTL), single DB query per tenant per request      │
│  └─ Fail: 403 MODULE_NOT_ENABLED                                       │
│                                                                         │
│  Layer 4: FEATURE GATE (Is this specific feature enabled?)              │
│  ├─ withModuleCheck('integrations', { feature: 'whatsapp.templates' })  │
│  ├─ Dot-notation parent gating + intra-module dependency check          │
│  └─ Fail: 403 FEATURE_NOT_ENABLED                                      │
│                                                                         │
│  ─── REQUEST REACHES HANDLER ───                                        │
│                                                                         │
│  Layer 5: TENANT ISOLATION (Schema-based, not a guard)                  │
│  ├─ set_tenant_context_schema() sets search_path                        │
│  └─ All queries hit tenant_xxx schema automatically                     │
│                                                                         │
│  Layer 6: ROW-LEVEL SECURITY (User-level data access)                   │
│  ├─ RLS policies within tenant schemas for user-level access            │
│  └─ Fail: empty result set (no error, just no data)                     │
└─────────────────────────────────────────────────────────────────────────┘
```

**Key principle:** Module checks (Layer 3-4) are **independent** from permission checks (Layer 2) and auth checks (Layer 1). They answer different questions:

- **Auth:** "Is this a valid user?"
- **Permission:** "Does this admin have the right to access this area?"
- **Module:** "Has this tenant purchased/activated this capability?"
- **Feature:** "Is this specific sub-capability turned on?"

### 9.2 Guard Composition Per Route Type

| Route Type                                                        | Auth                        | Permission                      | Module                                  | Feature  | Tenant Context            |
| ----------------------------------------------------------------- | --------------------------- | ------------------------------- | --------------------------------------- | -------- | ------------------------- |
| **Admin: Module Management** `/api/admin/tenants/[id]/modules`    | `withSystemAdminContext`    | `modules.activate`              | —                                       | —        | From URL path             |
| **Admin: Tenant Settings** `/api/admin/tenants/[id]/landing-page` | `withSystemAdminContext`    | `tenant_settings.landing_pages` | `withAdminModuleCheck('landing_pages')` | Optional | From URL path             |
| **Manager Route** `/api/landing-page/sections`                    | `withManagerContext`        | —                               | `withModuleCheck('landing_pages')`      | Optional | From `x-tenant-id` header |
| **Agent Route** `/api/agent/tickets`                              | `withAgentContext`          | —                               | `withModuleCheck('ticketing')`          | Optional | From `x-tenant-id` header |
| **Customer Route** `/api/customer/tickets`                        | `withAuthenticatedContext`  | —                               | `withModuleCheck('ticketing')`          | Optional | From `x-tenant-id` header |
| **Supabase Edge Function** `whatsapp-webhook`                     | API key / webhook signature | —                               | `is_module_active()` SQL                | —        | From request payload      |
| **Public Route** `landing-page-api`                               | —                           | —                               | `is_module_active()` SQL                | —        | From subdomain/domain     |

### 9.3 Supabase Edge Function Gating

Edge functions run outside the Next.js middleware stack. They must check module activation directly using the SQL `is_module_active()` function:

```typescript
// supabase/functions/whatsapp-webhook/index.ts
import { createClient } from "@supabase/supabase-js";

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1. Resolve tenant from webhook payload or URL params
  const tenantId = resolveTenantFromWebhook(req);

  // 2. MODULE GATE — check module activation at DB level
  const { data: moduleActive } = await supabase.rpc("is_module_active", {
    p_tenant_id: tenantId,
    p_module_code: "integrations",
  });

  if (!moduleActive) {
    return new Response(JSON.stringify({ error: "MODULE_NOT_ENABLED" }), {
      status: 403,
    });
  }

  // 3. FEATURE GATE — check specific channel feature
  const { data: featureEnabled } = await supabase.rpc("is_feature_enabled", {
    p_tenant_id: tenantId,
    p_module_code: "integrations",
    p_feature_key: "whatsapp",
  });

  if (!featureEnabled) {
    return new Response(JSON.stringify({ error: "FEATURE_NOT_ENABLED" }), {
      status: 403,
    });
  }

  // 4. Process webhook...
});
```

**Edge function module mapping (from 13_MODULE_SYSTEM_TREE_ANALYSIS.md §8):**

| Edge Function                  | Module Check     | Feature Check                 |
| ------------------------------ | ---------------- | ----------------------------- |
| `whatsapp-webhook/send`        | `integrations`   | `whatsapp`                    |
| `messenger-webhook/send`       | `integrations`   | `messenger`                   |
| `instagram-webhook/send`       | `integrations`   | `instagram`                   |
| `telegram-webhook/send`        | `integrations`   | `telegram`                    |
| `tiktok-webhook/send`          | `integrations`   | `tiktok`                      |
| `facebook-comments-reply`      | `integrations`   | `messenger.facebook_comments` |
| `ai-chat` / `ai-chat-rag`      | `ai_chat`        | `conversations` / `rag`       |
| `broadcast-sender`             | `broadcasts`     | —                             |
| `landing-page-api`             | `landing_pages`  | —                             |
| `notifications` / `email-send` | `notifications`  | —                             |
| `auto-assignment` / `sla-*`    | `ticketing`      | —                             |
| `knowledge-search`             | `knowledge_base` | —                             |
| `media-files` / `media-purge`  | `media`          | —                             |

### 9.4 Next.js Middleware (Page-Level Route Gating)

For page routes (not API routes), Next.js `middleware.ts` runs at the edge. It should redirect users away from module-gated pages when the module is inactive, rather than showing a blank page:

```typescript
// apps/admin/middleware.ts — module-aware additions
import { isModuleActive } from "@/lib/cache/module-cache";

// Route → module mapping for tenant-facing page routes
const PAGE_MODULE_GATES: Record<string, { module: string; feature?: string }> =
  {
    // Manager pages
    "/manager-tickets": { module: "ticketing" },
    "/manager-escalations": { module: "ticketing", feature: "escalation" },
    "/manager-sla-settings": { module: "ticketing", feature: "sla" },
    "/manager-ai-conversations": {
      module: "ai_chat",
      feature: "conversations",
    },
    "/manager-broadcasts": { module: "broadcasts" },
    "/manager-whatsapp-templates": {
      module: "integrations",
      feature: "whatsapp.templates",
    },
    "/manager-services": { module: "service_catalog" },
    "/manager-products": { module: "ecommerce" },
    "/manager-media": { module: "media" },
    "/knowledge-base": { module: "knowledge_base" },
    // Agent pages
    "/agent-queue": { module: "ticketing" },
    "/agent-tickets": { module: "ticketing" },
    "/agent-ai-conversations": { module: "ai_chat", feature: "conversations" },
    "/agent-knowledge": { module: "knowledge_base" },
    "/live-chat": { module: "ai_chat", feature: "ai_features.human_handoff" },
    // Customer pages
    "/my-tickets": { module: "ticketing" },
  };

// Inside middleware function, after auth check:
const gate = PAGE_MODULE_GATES[pathname];
if (gate && tenantId) {
  const active = await isModuleActive(tenantId, gate.module);
  if (!active) {
    // Redirect to dashboard with a toast message
    return NextResponse.redirect(
      new URL("/dashboard?module_disabled=true", request.url),
    );
  }
}
```

### 9.5 Per-Role Adaptation Matrix

How each user role experiences the module system:

| Aspect                                 | System Admin                            | Support Manager                   | Support Agent                     | Customer                          |
| -------------------------------------- | --------------------------------------- | --------------------------------- | --------------------------------- | --------------------------------- |
| **Can see modules panel?**             | Yes (manage all)                        | View-only                         | No                                | No                                |
| **Can activate modules?**              | Yes (with `modules.activate` perm)      | No                                | No                                | No                                |
| **Can toggle features?**               | Yes (with `modules.edit_features` perm) | Within allowed range              | No                                | No                                |
| **Navigation filtered?**               | Tenant settings sidebar                 | Manager sidebar + pages           | Agent sidebar + pages             | Customer nav                      |
| **What happens when module inactive?** | Tab hidden in tenant settings (§5.8)    | Nav item hidden + API returns 403 | Nav item hidden + API returns 403 | Nav item hidden + API returns 403 |
| **Direct URL to inactive module?**     | Graceful "not enabled" message (§5.8)   | Page redirect to dashboard        | Page redirect to dashboard        | Page redirect to dashboard        |
| **Tenant context source**              | URL path (`/tenants/[id]/...`)          | `x-tenant-id` header (JWT)        | `x-tenant-id` header (JWT)        | `x-tenant-id` header (JWT)        |

### 9.6 UI Adaptation Patterns (Best Practices)

**Pattern 1: Navigation Hiding** — The primary UX pattern. If a module is inactive, its nav items simply don't appear. Users never see features they can't use.

```typescript
// §6.4: useModuleFilteredNav() hook filters NavigationItem[] by activeModules
const visibleNav = useModuleFilteredNav(
  supportManagerNavigation,
  activeModules,
);
```

**Pattern 2: Tab Filtering** — Admin tenant settings sidebar hides tabs for inactive modules. Dual filter: permission AND module.

```typescript
// §5.8: getVisibleTabs() filters by hasPermission() AND activeModules.has(tab.moduleCode)
```

**Pattern 3: Graceful Degradation** — When a user reaches a module-gated page via direct URL or bookmark, show a friendly message instead of a raw error.

```typescript
if (error?.code === "MODULE_NOT_ENABLED") {
  return <ModuleDisabledMessage moduleCode={error.module} />;
}
```

**Pattern 4: Conditional Rendering** — Within a page that's always visible (e.g., dashboard), conditionally show widgets for active modules.

```typescript
// Dashboard might show AI chat stats widget only if ai_chat is active
{activeModules.has("ai_chat") && <AIChatStatsWidget />}
{activeModules.has("ticketing") && <TicketQueueWidget />}
```

**Pattern 5: Feature-Level Sections** — Within a module's page, show/hide sections based on features.

```typescript
// Inside the AI Settings page (ai_chat module is active):
{isFeatureEnabled("ai_chat", "analytics") && <AnalyticsSection />}
{isFeatureEnabled("ai_chat", "limits_config.safety") && <SafetyConfigSection />}
```

### 9.7 Permission × Module Interaction

Permissions and modules are **orthogonal** systems that stack:

```
┌──────────────────────────────────────────────────────────┐
│               WHAT DETERMINES ACCESS?                     │
│                                                          │
│  PERMISSIONS (system_admins.permissions JSONB)            │
│  → "Can this ADMIN ROLE perform this ACTION?"            │
│  → Granular per admin (29 tenant_settings.* keys)        │
│  → Managed by super_admin in system admin panel          │
│                                                          │
│  MODULES (tenant_modules.is_active)                      │
│  → "Has this TENANT enabled this CAPABILITY?"            │
│  → Per-tenant activation by system admin                 │
│  → Foundation always on, core default on, addon opt-in   │
│                                                          │
│  BOTH must pass for access:                              │
│  ✓ Admin has tenant_settings.landing_pages permission    │
│  ✓ Tenant has landing_pages module active                │
│  = Access granted to landing page settings tab           │
│                                                          │
│  Either fails:                                           │
│  ✓ Admin has permission BUT ✗ module inactive = 403      │
│  ✗ No permission BUT ✓ module active = 403               │
└──────────────────────────────────────────────────────────┘
```

**Tenant-facing roles** (manager, agent, customer) don't use the `system_admins.permissions` system — they use the `withManagerContext`/`withAgentContext`/`withAuthenticatedContext` role checks. Module gating applies equally to them via `withModuleCheck`.

### 9.8 Cache Strategy — Why It Works for Serverless

```
┌─────────────────────────────────────────────────────────┐
│  MODULE CACHE LIFECYCLE (per Vercel serverless instance) │
│                                                         │
│  1. Request arrives for tenant_123 + module ai_chat     │
│  2. Cache MISS → loadTenantModules('tenant_123')        │
│     → Single SQL query: SELECT * FROM tenant_modules    │
│       JOIN modules ON ... WHERE tenant_id = tenant_123  │
│     → Loads ALL modules for tenant in one query         │
│     → Cache populated with 10s TTL                      │
│  3. Same request checks is_feature_enabled('ai_chat','rag')│
│     → Cache HIT → zero DB queries                       │
│  4. Next request within 10s → all cache HITs            │
│  5. After 10s → cache expires → fresh query             │
│                                                         │
│  Admin activates module → change in DB                  │
│  → Within 10s, all serverless instances pick it up      │
│  → No pub/sub, no Redis, no WebSocket needed            │
└─────────────────────────────────────────────────────────┘
```

---

## 10. FEATURE DEACTIVATION CONTRACT

```
┌─────────────────────────────────────────────────────────┐
│ FEATURE DEACTIVATION CONTRACT                           │
│                                                         │
│ 1. Data is NEVER deleted when a feature is deactivated  │
│ 2. API endpoints return 403 FEATURE_NOT_ENABLED         │
│ 3. Admin UI hides the feature section                   │
│ 4. Existing data remains queryable via direct DB access  │
│ 5. Re-enabling the feature restores full visibility     │
│ 6. Module-level deactivation follows the same rule      │
└─────────────────────────────────────────────────────────┘
```

**API behavior when a feature is disabled:**

```typescript
// GET /landing-page/custom-domain → 403 FEATURE_NOT_ENABLED (custom_domain feature disabled)
// GET /ai-chat/rag → 403 FEATURE_NOT_ENABLED (rag feature disabled)
// POST /ai-chat/rag/query → 403 FEATURE_NOT_ENABLED
// But: GET /ai-chat/conversations still works (existing conversations remain visible)
```

**For landing_pages `versioning`:**

- When disabled: API hides version history UI. Existing versions remain in DB but are not queried.
- When re-enabled: All version data is immediately visible again.

---

## 11. ARCHITECTURAL DECISIONS

### 11.1 Module Checks — Middleware Only, NOT in RLS

HSA uses **schema-based tenant isolation**, not RLS-based:

```
HSA Architecture:
1. withSchemaContext middleware resolves tenant → schema_name
2. Calls set_tenant_context_schema(tenant_id, schema_name) RPC
3. This sets search_path TO tenant_xxx, public
4. ALL subsequent queries hit tenant_xxx.landing_page_sections (not a shared table)
5. RLS policies within tenant schemas are for USER-level access (user sees own data)
```

Module checks belong **exclusively in API middleware**. There are three scenarios (see §5.2 for full details):

```
SCENARIO 1 — TENANT-FACING ROUTES (e.g., /api/landing-page/sections)
Request → withModuleCheck('landing_pages') ← MODULE GATE (reads x-tenant-id header)
        → withManagerContext(handler)     ← TENANT GATE (sets search_path)
        → Handler                         ← Queries hit tenant schema
        → RLS                             ← USER GATE (own data)

SCENARIO 2 — SYSTEM ADMIN: MODULE MANAGEMENT (e.g., /api/admin/tenants/[id]/modules)
Request → withPermissionCheck(...)        ← PERMISSION GATE
        → withSystemAdminContext(handler)  ← AUTH + ROLE
        → Handler calls RPCs directly     ← No module check needed (managing modules)

SCENARIO 3 — SYSTEM ADMIN: TENANT SETTINGS TABS (e.g., /api/admin/tenants/[id]/landing-page)
Request → withPermissionCheck(...)                ← PERMISSION GATE
        → withAdminModuleCheck('landing_pages')   ← MODULE GATE (reads tenant ID from URL path)
        → withSystemAdminContext(handler)          ← AUTH + ROLE
        → Handler                                  ← Queries target tenant's data
```

**Key distinction:** Scenario 1 reads tenant ID from `x-tenant-id` header. Scenario 3 reads tenant ID from the URL path (`/api/admin/tenants/[id]/...`) using the same regex as `withPermissionCheck`'s `assertTenantAccess`.

The SQL functions (`is_module_active`, `is_feature_enabled`) remain useful for tenant provisioning scripts, admin panel queries, and database-level RPCs as a safety net — but should **never** be called from RLS policies on high-traffic tables.

### 11.2 JWT Custom Claims — NOT Used for Module Gating

| Factor                | JWT Claims                                                     | Middleware Cache                                    |
| --------------------- | -------------------------------------------------------------- | --------------------------------------------------- |
| **Propagation delay** | Requires token refresh or re-login                             | 10-second TTL — near-instant                        |
| **Token size**        | ~200 bytes per module. 10 modules = 2KB per request            | Zero impact on token size                           |
| **Update mechanism**  | `supabase.auth.admin.updateUserById()` + session refresh       | Just update `tenant_modules` — cache auto-expires   |
| **Where checks run**  | Could be used in RLS (but we don't want that)                  | API middleware — the correct layer                  |
| **Current pattern**   | JWT stores: `tenant_id`, `schema_name`, `tenant_role` (static) | Dynamic per-tenant config stays in middleware cache |

**The right tool for each layer:**

- **JWT `app_metadata`**: User identity (tenant_id, role, schema_name) — changes rarely
- **`public.tenant_modules`**: Module activation — changes per-tenant, not per-user
- **Middleware cache**: Module check results — short-lived, server-side only

### 11.3 Feature Ownership Rules

```
┌────────────────────────────────────────────────────────────┐
│ FEATURE OWNERSHIP RULES                                    │
│                                                            │
│ Module features (§2.1, §3.2):                              │
│   - Owned by ONE module                                    │
│   - Stored in modules.default_features                     │
│   - Overridden in tenant_modules.features                  │
│   - Checked via: isFeatureEnabled(tenant, module, feature) │
│   - Supports dot-notation for nesting (parent.child)       │
│   - Examples: publishing, versioning, rag, auto_reply      │
│                                                            │
│ Platform features (§2.3, §3.3):                            │
│   - NOT owned by any module — they span modules            │
│   - Stored in platform_features table                      │
│   - Overridden in tenant_platform_features                 │
│   - Checked via: isPlatformFeatureEnabled(tenant, feature) │
│   - Examples: sms_notifications, email_notifications       │
│                                                            │
│ Decision guide: If a feature makes sense only within ONE   │
│ module context → module feature. If it affects behavior     │
│ across 2+ modules → platform feature.                      │
└────────────────────────────────────────────────────────────┘
```

### 11.4 Nested Features & Intra-Module Dependencies

Features within a module can form a hierarchy using `.` as separator and can declare dependencies on other features using the `requires` field in the rich `default_features` format.

**Dot-notation rules:**

1. Parent key (e.g., `channels_config`) controls the group — if `false`, all children are `false` regardless
2. Child keys (e.g., `channels_config.whatsapp`) are independently toggleable only when parent is `true`
3. Nesting is max 2 levels deep (`parent.child`). Deeper nesting is not supported

**Intra-module dependency rules:**

4. Features can declare `requires` in the rich format: `{ "rag": { "default": true, "requires": ["conversations"] } }`
5. A feature with `requires` cannot be enabled unless all its required features are also enabled
6. Disabling a feature auto-disables all features that require it (cascade in `update_module_features` §4.5)
7. The trigger `validate_feature_dependencies` (§2.7) enforces this at the DB level as a safety net
8. The cache layer (§5.10) also checks deps at runtime via `featureDeps` map

---

## 12. RELATIONSHIP TO LEGACY FEATURE FLAGS (DEFERRED)

> **Status:** Deferred. The `ecom_settings.is_ecommerce_enabled` flag and other legacy per-module booleans will be migrated to the module system when the ecommerce module is implemented as part of `FINAL_MIGRATION_PLAN_v2.md`.
>
> **Principle:** Module activation via `tenant_modules` will be the **single source of truth**. Any legacy `is_*_enabled` booleans in tenant schemas will become redundant and should be removed during migration.

---

## 13. MIGRATION PLAN IMPACT

This module system is **additive** — it doesn't change any existing tables or break the current migration plan. Integration points:

1. **Phase 1 (DB — Core Tables):** Add `public.modules`, `public.tenant_modules`, `public.platform_features`, `public.tenant_platform_features`, `public.module_audit_log`, `public.module_usage_stats` tables + seed data + triggers (including `validate_feature_dependencies` for intra-module deps)
2. **Phase 1b (DB — Permissions):** Run permission migration (§5.9.8) — update `system_roles`, backfill `system_admins`, add `permission_definitions` rows for `modules.*` keys
3. **Phase 2 (Auth):** No change
4. **Phase 3 (API — Tenant-Facing):** Add `withModuleCheck` middleware (§5.3) with usage tracking (§5.13), wrap tenant-facing module routes (landing_pages, ai_chat, media, broadcasts — Scenario 1)
5. **Phase 3b (API — Admin):** Add `withAdminModuleCheck` middleware (§5.4), wrap existing tenant settings routes that are module-dependent (§5.7, Scenario 3)
6. **Phase 3c (API — Settings Validation):** Add `validateModuleSettings` helper (§5.12) using `ajv` for JSON Schema validation of `tenant_modules.settings` against `modules.settings_schema`
7. **Phase 4 (Admin UI — Permissions):** Add `modules.*` permission keys to `AdminPermissions`, presets, labels, categories, editor (§5.9.1–§5.9.7)
8. **Phase 5 (Admin UI — Module Pages):** Add module management pages (§6.1, §6.2) with intra-module dependency display in feature tree (§6.5)
9. **Phase 5b (Admin UI — Tenant Settings):** Add `moduleCode` to `TenantSettingsTab`, fetch active modules in tenant detail page, filter tabs by module activation (§5.8)
10. **Phase 5c (Admin UI — Analytics):** Add module usage analytics dashboard (§6.7) consuming `module_usage_stats`
11. **Phase 6 (Seed Data Versioning):** Deploy version-aware `seed_module_data` (§4.4) + `upgrade_module_data` (§4.11); run upgrade scripts for existing tenants (§8.3)
12. **Phase 7 (Mobile Client):** Deferred — will be implemented when a new mobile client is built after `FINAL_MIGRATION_PLAN_v2.md` completion (see §7)

### Schema Addition Summary

| Table                      | Schema | Purpose                               |
| -------------------------- | ------ | ------------------------------------- |
| `modules`                  | public | Module registry (with `data_version`) |
| `tenant_modules`           | public | Per-tenant module activation          |
| `platform_features`        | public | Cross-module feature registry         |
| `tenant_platform_features` | public | Per-tenant platform feature config    |
| `module_audit_log`         | public | Change history                        |
| `module_usage_stats`       | public | Daily aggregated usage analytics      |

6 new tables in public schema. No changes to tenant schemas.

### New Dependencies

| Package | Purpose                                    | Phase    |
| ------- | ------------------------------------------ | -------- |
| `ajv`   | JSON Schema validation for module settings | Phase 3c |

---

## 14. MODULE REGISTRY & FUTURE MODULES

### 14.1 Currently Implemented Modules

These modules have working code across the stack (see §2.7 for full seed data):

| Category   | Module            | Code                | Depends On                 | Key Tables                           |
| ---------- | ----------------- | ------------------- | -------------------------- | ------------------------------------ |
| Foundation | Contacts          | `contacts`          | —                          | users, teams, company_profile        |
| Core       | Ticketing         | `ticketing`         | `contacts`                 | tickets, ticket_settings             |
| Core       | Notifications     | `notifications`     | —                          | notifications, email_config          |
| Core       | Business Settings | `business_settings` | —                          | business_settings                    |
| Addon      | Landing Pages     | `landing_pages`     | —                          | public.landing_page_configs/sections |
| Addon      | AI Chat           | `ai_chat`           | —                          | chat_sessions, widget_config         |
| Addon      | Knowledge Base    | `knowledge_base`    | —                          | knowledge_articles, embeddings       |
| Addon      | Media Library     | `media`             | —                          | media_files, service/product_media   |
| Addon      | Service Catalog   | `service_catalog`   | —                          | service_catalog                      |
| Addon      | E-Commerce        | `ecommerce`         | —                          | products, product_categories         |
| Addon      | Integrations      | `integrations`      | —                          | messaging_channels, \*\_contacts     |
| Addon      | Broadcasts        | `broadcasts`        | `integrations`, `contacts` | broadcasts, broadcast_recipients     |

### 14.2 Future Modules (Not Yet Implemented)

These modules can be added without architectural changes:

| Module     | Code         | Depends On  | Tables (prefix) | Notes |
| ---------- | ------------ | ----------- | --------------- | ----- |
| Inventory  | `inventory`  | —           | `inv_*`         |       |
| POS        | `pos`        | `inventory` | `pos_*`         |       |
| Accounting | `accounting` | —           | `acc_*`         |       |
| HR         | `hr`         | —           | `hr_*`          |       |

### 14.3 Adding a New Module

Each new module follows the same pattern:

1. Add to `public.modules` seed data
2. Create `template.{prefix}_*` tables in a migration
3. Wrap tenant-facing routes with `withModuleCheck('{code}')` and admin tenant settings routes with `withAdminModuleCheck('{code}')` — no per-module middleware needed
4. Add admin UI pages + add `moduleCode` to relevant tenant settings tabs
5. `clone_schema` automatically includes new tables for all tenants

---

## 15. ENHANCEMENTS (INTEGRATED)

The following items were identified during the initial design review and have been **fully integrated** into this document:

| Enhancement                       | Status         | Integrated In                                                                                                                                                                          |
| --------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intra-Module Feature Dependencies | **Integrated** | §1 (principle 5), §2.1 (rich `default_features`), §2.7 (trigger), §3.2 (check fn), §4.5 (auto-disable), §5.10 (cache), §6.5 (UI), §11.4 (rules)                                        |
| Module Usage Analytics            | **Integrated** | §1 (principle 9), §2.6 (`module_usage_stats` table), §4.12 (`track_module_usage` RPC), §5.13 (middleware), §6.7 (dashboard), §13 (Phase 5c)                                            |
| Settings Schema Validation        | **Integrated** | §1 (principle 8), §2.1 (`settings_schema` docs), §4.6 (RPC note), §5.12 (`validateModuleSettings` + `ajv`), §13 (Phase 3c)                                                             |
| Seed Data Upgrade Path            | **Integrated** | §1 (principle 10), §2.1 (`data_version`), §2.2 (`_data_version` in settings), §4.4 (version-aware seed), §4.11 (`upgrade_module_data`), §8.3 (upgrade existing tenants), §13 (Phase 6) |

---

## 16. DESIGN DECISIONS SUMMARY

| Decision                          | Choice                                                 | Rationale                                                                                                |
| --------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Module check layer                | API middleware only                                    | Schema isolation handles tenant gating; RLS handles user gating; modules are business logic              |
| Cache strategy                    | Short TTL (10s) + batch load + merged defaults         | Serverless-compatible; no shared state; module changes are rare admin actions                            |
| JWT for modules                   | No                                                     | JWT is for identity (static); modules are dynamic per-tenant config                                      |
| RLS for modules                   | No                                                     | `SELECT EXISTS` per row too expensive; schema isolation prevents cross-tenant access                     |
| Feature deactivation              | Hide, never delete                                     | Data preservation; re-activation restores everything                                                     |
| Race conditions                   | Advisory locks                                         | Serializes per-tenant module ops; zero impact on normal traffic                                          |
| Legacy `is_*_enabled` flags       | Replace with `tenant_modules` (deferred)               | Single source of truth; legacy flags removed when ecommerce module is implemented                        |
| Foundation module protection      | Category check in `deactivate_module`                  | Prevents deactivation of `contacts` (foundation); core modules CAN be deactivated                        |
| `module_code` immutability        | Trigger rejects code changes                           | Prevents denormalization drift with `tenant_modules.module_code`                                         |
| Circular dependencies             | DAG validation trigger on `modules`                    | Prevents unsatisfiable dependency chains                                                                 |
| Cascade deactivation              | Optional `p_cascade` parameter                         | Flexibility: block by default, allow cascade when intentional                                            |
| Batch activation                  | `activate_modules_batch` RPC                           | Single transaction + single lock for tenant provisioning                                                 |
| Shared features                   | `platform_features` table                              | Cross-module features (sms_notifications, bulk_export) need a single toggle, not per-module duplication  |
| Nested features                   | Dot-notation flat keys                                 | Simple storage, parent-gate logic, admin tree rendering; max 2 levels                                    |
| Feature key validation            | Trigger on `tenant_modules.features`                   | Typo protection; rejects unknown keys and orphan children                                                |
| Audit trail                       | `module_audit_log` + trigger                           | Compliance; tracks activate/deactivate/feature_change/settings_change                                    |
| `updated_at` maintenance          | `set_updated_at()` triggers on all tables              | Ensures timestamps are accurate                                                                          |
| Mobile client support             | Deferred (§7)                                          | `es_ecommerce_client` deprecated; mobile module awareness designed with new client                       |
| Expiry grace period               | `grace_period_hours` on `modules`                      | Prevents mid-request failures when module expires during long operations                                 |
| Middleware scenarios              | Three distinct patterns (§5.2)                         | Tenant-facing, admin module management, and admin tenant settings each have different needs              |
| Admin module checks               | `withAdminModuleCheck` (§5.4)                          | Reads tenant ID from URL path (not headers) for system admin routes accessing tenant features            |
| Module-aware tenant settings tabs | `moduleCode` on `TenantSettingsTab` (§5.8)             | Sidebar filters by both permission AND module activation; hides tabs for inactive modules                |
| Permission storage                | JSONB in `system_admins` + `system_roles`              | No schema migration needed for new keys; additive JSONB merge via `\|\|` operator                        |
| Permission UI metadata            | `permission_definitions` table (§5.9.8)                | Decouples UI labels/categories from code; supports dynamic permission discovery                          |
| Intra-module feature deps         | `requires` array in rich `default_features`            | Enforced at DB trigger + cache + RPC levels; auto-disable cascade in `update_module_features`            |
| Module usage analytics            | `module_usage_stats` table + fire-and-forget           | Lightweight daily aggregation; non-blocking tracking; informs product and subscription tier decisions    |
| Settings schema validation        | `ajv` in API layer, not in DB                          | DB stays simple; TypeScript validation gives rich error messages; `settings_schema` stored in `modules`  |
| Seed data versioning              | `_data_version` in settings + `data_version` on module | Incremental upgrades via `upgrade_module_data`; safe to re-run; `ON CONFLICT DO NOTHING` for idempotency |
