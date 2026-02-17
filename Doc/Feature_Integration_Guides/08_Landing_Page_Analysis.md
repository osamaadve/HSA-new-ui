# Landing Page System — Complete Analysis

**Generated:** 2026-02-17  
**Last Updated:** 2026-02-17 (post-implementation)  
**Status:** Implementation Complete ✅  
**Goal:** Each tenant has a dedicated landing page accessible via subdomain, customizable through tenant settings

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Database Schema](#3-database-schema)
4. [RPC Functions](#4-rpc-functions)
5. [API Routes](#5-api-routes)
6. [Admin Settings UI](#6-admin-settings-ui)
7. [Tenant-Facing Preview Page](#7-tenant-facing-preview-page)
8. [Static HSA Platform Landing](#8-static-hsa-platform-landing)
9. [Types & Validation](#9-types--validation)
10. [Asset Management](#10-asset-management)
11. [Data Flow Diagrams](#11-data-flow-diagrams)
12. [Gaps & Issues](#12-gaps--issues)
13. [Recommendations](#13-recommendations)
14. [File Reference](#14-file-reference)

---

## 1. Executive Summary

The Landing Page System provides **multi-tenant customizable landing pages** where each tenant can create, customize, and publish a branded landing page accessible via their subdomain (e.g., `tenant-slug.hsa-domain.com`).

The system is composed of **two entirely separate parts**:

1. **Static HSA Platform Landing** — 8 hardcoded components for the HSA marketing/login page at `/`
2. **Dynamic Tenant Landing Pages** — DB-driven per-tenant customizable landing pages with full CRUD, branding, SEO, and publish/draft workflow

### Current Implementation Status

| Component           | Status      | Notes                                                         |
| ------------------- | ----------- | ------------------------------------------------------------- |
| Database Tables     | ✅ Complete | 3 tables with proper constraints, indexes, triggers           |
| RPC Functions       | ✅ Complete | 7 functions for all operations                                |
| Admin API Routes    | ✅ Complete | 10 endpoints: full CRUD + assets + publish                    |
| Admin UI Components | ✅ Complete | 5 files (main tab + 4 sub-tabs)                               |
| Public API Route    | ✅ Complete | `/api/public/landing-page/[slug]` with caching headers        |
| Public Preview Page | ✅ Complete | All 9 section types rendered                                  |
| Subdomain Routing   | ✅ Complete | Middleware rewrites unauthenticated tenant subdomain visitors |
| Security (DELETE)   | ✅ Complete | Tenant ownership verified via JOIN before section deletion    |

### File Inventory

| Category                   | Files            | Approx. Lines  |
| -------------------------- | ---------------- | -------------- |
| Static landing components  | 8 files          | ~760           |
| Admin API routes           | 7 files          | ~573           |
| Public API route           | 1 file           | 72             |
| Admin settings UI          | 5 files          | ~1,235         |
| Tenant preview page        | 1 file           | 390            |
| Middleware (landing block) | 1 file (partial) | ~8 lines added |
| Types & validation         | 2 files          | 266            |
| DB tables                  | 3 tables         | —              |
| RPC functions              | 7 functions      | —              |
| **Total**                  | **28 assets**    | **~3,304**     |

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         ADMIN FLOW                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Admin UI (Tenant Detail → Landing Page Tab)                        │
│       │                                                             │
│       ▼                                                             │
│  ┌────────────────────────────────────────────────────────┐         │
│  │ Components:                                            │         │
│  │  - BrandingSection (logo upload, 4 colors, font)      │         │
│  │  - SectionBuilder (add/edit/delete/toggle/reorder)    │         │
│  │  - CtaConfiguration (text/url/style/size + preview)   │         │
│  │  - SeoSettings (title/desc/keywords + SERP preview)   │         │
│  └────────────────────────────────────────────────────────┘         │
│       │                                                             │
│       ▼                                                             │
│  Admin API Routes (/api/admin/tenants/[id]/landing-page/*)         │
│       │                                                             │
│       ▼                                                             │
│  Supabase Admin Client → RPC Functions / Direct Queries            │
│       │                                                             │
│       ▼                                                             │
│  Database Tables (landing_page_configs, sections, assets)          │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                         PUBLIC FLOW (INCOMPLETE)                    │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Subdomain Request (tenant-slug.hsa.com)                           │
│       │                                                             │
│       ▼                                                             │
│  ✅ Middleware (subdomain → landing page rewrite)                  │
│       │                                                             │
│       ▼                                                             │
│  /landing/[tenantSlug]/page.tsx (Preview Component)                │
│       │                                                             │
│       ▼                                                             │
│  ✅ /api/public/landing-page/[tenantSlug] (with caching)           │
│       │                                                             │
│       ▼                                                             │
│  get_published_landing_page(subdomain) RPC                         │
│       │                                                             │
│       ▼                                                             │
│  Render All 9 Section Types ✅                                     │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema

### 3.1 `landing_page_configs` — One Per Tenant

Main configuration table. Each tenant has exactly ONE config row (enforced by `unique_tenant_landing_page` constraint).

| Column             | Type         | Default             | Constraints                                 | Notes                                |
| ------------------ | ------------ | ------------------- | ------------------------------------------- | ------------------------------------ |
| `id`               | uuid         | `gen_random_uuid()` | PK                                          | —                                    |
| `tenant_id`        | uuid         | —                   | FK → tenants(id), UNIQUE, ON DELETE CASCADE | One config per tenant                |
| `logo_url`         | text         | NULL                | —                                           | URL to uploaded logo                 |
| `logo_position`    | varchar(20)  | `'header'`          | CHECK: header, hero, footer, none           | Where logo appears                   |
| `color_primary`    | varchar(7)   | `'#3B82F6'`         | Regex: `^#[0-9A-Fa-f]{6}$`                  | Primary brand color                  |
| `color_secondary`  | varchar(7)   | `'#1E40AF'`         | Regex validated                             | Secondary color                      |
| `color_accent`     | varchar(7)   | `'#F59E0B'`         | Regex validated                             | Accent color (⚠️ unused in renderer) |
| `color_background` | varchar(7)   | `'#FFFFFF'`         | Regex validated                             | Page background                      |
| `font_family`      | varchar(100) | `'Inter'`           | —                                           | CSS font family                      |
| `page_title`       | varchar(200) | NULL                | —                                           | SEO title                            |
| `meta_description` | text         | NULL                | —                                           | SEO description                      |
| `meta_keywords`    | text[]       | NULL                | —                                           | Array of keywords                    |
| `cta_enabled`      | boolean      | `true`              | —                                           | Show CTA button                      |
| `cta_text`         | varchar(100) | `'ابدأ الآن'`       | —                                           | Button text                          |
| `cta_url`          | text         | NULL                | —                                           | Button link                          |
| `cta_style`        | varchar(20)  | `'primary'`         | CHECK: primary, secondary, outline, ghost   | Button style variant                 |
| `cta_size`         | varchar(20)  | `'default'`         | CHECK: sm, default, lg                      | Button size                          |
| `status`           | varchar(20)  | `'draft'`           | CHECK: draft, published                     | Publish state                        |
| `published_at`     | timestamptz  | NULL                | —                                           | Last publish timestamp               |
| `created_at`       | timestamptz  | `now()`             | —                                           | —                                    |
| `updated_at`       | timestamptz  | `now()`             | —                                           | Auto-updated by trigger              |

---

### 3.2 `landing_page_sections` — Multiple Per Config

| Column            | Type         | Default             | Constraints                         | Notes                    |
| ----------------- | ------------ | ------------------- | ----------------------------------- | ------------------------ |
| `id`              | uuid         | `gen_random_uuid()` | PK                                  | —                        |
| `config_id`       | uuid         | —                   | FK → configs(id), ON DELETE CASCADE | Parent config            |
| `section_type`    | varchar(50)  | —                   | CHECK: 9 types (see below)          | Section template type    |
| `section_key`     | varchar(100) | —                   | UNIQUE(config_id, section_key)      | Identifier within config |
| `is_visible`      | boolean      | `true`              | —                                   | Show/hide toggle         |
| `display_order`   | integer      | —                   | CHECK: > 0                          | Rendering order          |
| `content`         | jsonb        | `'{}'`              | —                                   | Section-specific data    |
| `style_overrides` | jsonb        | `'{}'`              | —                                   | Custom CSS overrides     |
| `created_at`      | timestamptz  | `now()`             | —                                   | —                        |
| `updated_at`      | timestamptz  | `now()`             | —                                   | Auto-updated by trigger  |

**Section Types & Expected Content Schema:**

| Section Type   | Required `content` Fields | Optional `content` Fields                               | Renderable in Preview? |
| -------------- | ------------------------- | ------------------------------------------------------- | ---------------------- |
| `hero`         | `heading`                 | `subheading`, `background_image_url`, `cta_position`    | ✅ Yes                 |
| `features`     | `heading`, `items[]`      | `description`; items: `{icon, title, description}`      | ✅ Yes                 |
| `services`     | `heading`                 | (same structure as features)                            | ❌ No                  |
| `about`        | `heading`                 | `description`                                           | ❌ No                  |
| `statistics`   | `items[]`                 | `heading`; items: `{value, label, icon}`                | ❌ No                  |
| `testimonials` | `heading`, `items[]`      | items: `{name, role, avatar_url, content, rating}`      | ❌ No                  |
| `faq`          | `heading`, `items[]`      | items: `{question, answer}`                             | ❌ No                  |
| `contact`      | `heading`                 | `description`, `email`, `phone`, `address`, `show_form` | ✅ Yes                 |
| `custom`       | —                         | `heading`, `description`                                | ✅ Yes                 |

---

### 3.3 `landing_page_assets` — Multiple Per Tenant

| Column          | Type         | Default             | Constraints                                              | Notes                   |
| --------------- | ------------ | ------------------- | -------------------------------------------------------- | ----------------------- |
| `id`            | uuid         | `gen_random_uuid()` | PK                                                       | —                       |
| `tenant_id`     | uuid         | —                   | FK → tenants(id), ON DELETE CASCADE                      | Owning tenant           |
| `config_id`     | uuid         | NULL                | FK → configs(id), ON DELETE SET NULL                     | Optional link to config |
| `asset_type`    | varchar(50)  | —                   | CHECK: logo, hero_image, section_image, icon, background | Asset category          |
| `file_name`     | varchar(255) | —                   | —                                                        | Original file name      |
| `file_path`     | text         | —                   | UNIQUE                                                   | Storage path            |
| `file_size`     | bigint       | —                   | CHECK: > 0 AND ≤ 5,242,880 (5MB)                         | Size in bytes           |
| `mime_type`     | varchar(100) | —                   | CHECK: image/jpeg, image/png, image/webp, image/svg+xml  | Allowed types           |
| `usage_context` | varchar(100) | NULL                | —                                                        | Where the asset is used |
| `uploaded_at`   | timestamptz  | `now()`             | —                                                        | —                       |
| `uploaded_by`   | uuid         | NULL                | —                                                        | User who uploaded       |

---

### 3.4 Indexes

```sql
-- landing_page_configs
idx_landing_page_configs_tenant (tenant_id)
idx_landing_page_configs_status (status) WHERE status = 'published'  -- partial index

-- landing_page_sections
idx_sections_config_order (config_id, display_order)
idx_sections_visible (config_id, is_visible) WHERE is_visible = true  -- partial index

-- landing_page_assets
idx_assets_tenant (tenant_id)
idx_assets_config (config_id)
idx_assets_type (asset_type)
```

### 3.5 Triggers

- `landing_page_configs_updated_at` → BEFORE UPDATE → `update_landing_page_updated_at()`
- `landing_page_sections_updated_at` → BEFORE UPDATE → `update_landing_page_updated_at()`

### 3.6 Key Constraints Summary

- **One landing page per tenant** — `unique_tenant_landing_page` on `tenant_id`
- **Hex color validation** — regex check constraints on all 4 color columns
- **File size limit** — 5MB max per asset (DB + API enforced)
- **Allowed MIME types** — JPEG, PNG, WebP, SVG
- **Cascading deletes** — tenants → configs → sections
- **Positive display order** — `display_order > 0` check constraint
- **Unique section key per config** — `unique_section_key_per_config`

---

## 4. RPC Functions

### 4.1 `get_landing_page_config(p_tenant_id UUID)` → JSONB

**Purpose:** Fetch full landing page config with sections for admin editing.

**Logic:**

1. Query `landing_page_configs` by `tenant_id`
2. If no config → return `{config: null, sections: []}`
3. Query `landing_page_sections` by `config_id`, ordered by `display_order`
4. Return `{config: {...}, sections: [...]}`

**Auth:** None (handled by API route middleware `withSystemAdminContext`)  
**Called by:** `GET /api/admin/tenants/[id]/landing-page`

---

### 4.2 `get_published_landing_page(p_tenant_subdomain TEXT)` → JSONB

**Purpose:** Fetch published landing page for public display.

**Logic:**

1. Resolve `subdomain` → `tenant_id` from `tenants` table (WHERE `status = 'active'`)
2. If tenant not found → raise exception `'Tenant not found or inactive'`
3. Query `landing_page_configs` WHERE `status = 'published'`
4. If no published config → return `NULL`
5. Query `landing_page_sections` WHERE `is_visible = TRUE`, ordered by `display_order`
6. Return `{config: {...}, sections: [...]}`

**Key difference from `get_landing_page_config`:** Only returns **published** configs and **visible** sections. Resolves by **subdomain** instead of tenant ID.

**Called by:** `GET /api/public/landing-page/[slug]` (→ `app/landing/[tenantSlug]/page.tsx`)

---

### 4.3 `initialize_tenant_landing_page(p_tenant_id UUID)` → UUID

**Purpose:** Create a default landing page for a new tenant.

**Logic:**

1. Insert into `landing_page_configs` with status = `'draft'` (**uses DB column defaults** for colors)
2. Insert 3 default sections:
   - `hero` (key: `hero_main`, order: 1) — `{heading: "مرحباً بك", subheading: "نقدم لك أفضل الخدمات"}`
   - `features` (key: `features_main`, order: 2) — `{heading: "مميزاتنا", items: []}`
   - `contact` (key: `contact_main`, order: 3) — `{heading: "تواصل معنا"}`
3. Return new `config_id`

**Called by:** `POST /api/admin/tenants/[id]/landing-page` (only when no config exists)

---

### 4.4 `publish_landing_page(p_tenant_id UUID)` → JSONB

**Purpose:** Transition from `draft` to `published`.

**Logic:**

1. UPDATE `landing_page_configs` SET `status='published'`, `published_at=NOW()`
2. If no row found → raise exception
3. Return `{success: true, message: '...', published_at: NOW()}`

**Called by:** `POST /api/admin/tenants/[id]/landing-page/publish`

---

### 4.5 `reset_landing_page_to_default(p_tenant_id UUID)` → JSONB

**Purpose:** Delete existing config and recreate defaults.

**Logic:**

1. Find & DELETE existing config (CASCADE deletes all sections)
2. INSERT new config with **explicit default color values** (unlike `initialize` which uses DB defaults)
3. INSERT same 3 default sections as `initialize`
4. Return `{success: true, message: '...', config_id: new_id}`

**Called by:** `POST /api/admin/tenants/[id]/landing-page/reset`

> **Note:** `reset` explicitly sets color values (`#3B82F6`, `#1E40AF`, etc.) in the INSERT, while `initialize` relies on DB column defaults. The end result is identical, but the approaches differ.

---

### 4.6 `reorder_landing_page_sections(p_sections JSONB)` → void

**Purpose:** Atomically reorder all sections.

**Input:** JSON array: `[{id: UUID, display_order: INT}, ...]`

**Logic:** Loops through each element and UPDATEs `display_order` + `updated_at`.

**Called by:** `POST /api/admin/tenants/[id]/landing-page/sections/reorder`

---

### 4.7 `update_landing_page_updated_at()` — Trigger Function

**Purpose:** Auto-set `updated_at = NOW()` on row updates.

**Used by:** BEFORE UPDATE triggers on both `landing_page_configs` and `landing_page_sections`.

---

## 5. API Routes

All admin routes are protected by `withSystemAdminContext` middleware.

### 5.1 Route Summary

| Method   | Endpoint                                | Description             | Mechanism                                             |
| -------- | --------------------------------------- | ----------------------- | ----------------------------------------------------- |
| `GET`    | `/api/admin/tenants/[id]/landing-page`  | Get config + sections   | RPC: `get_landing_page_config`                        |
| `PUT`    | `/api/admin/tenants/[id]/landing-page`  | Update config fields    | Direct table update (not RPC)                         |
| `POST`   | `/api/admin/tenants/[id]/landing-page`  | Initialize landing page | RPC: `initialize_tenant_landing_page`                 |
| `POST`   | `.../landing-page/publish`              | Publish to live         | RPC: `publish_landing_page`                           |
| `POST`   | `.../landing-page/reset`                | Reset to defaults       | RPC: `reset_landing_page_to_default`                  |
| `POST`   | `.../landing-page/sections`             | Create section          | Direct insert                                         |
| `PATCH`  | `.../landing-page/sections/[sectionId]` | Update section          | Direct update                                         |
| `DELETE` | `.../landing-page/sections/[sectionId]` | Delete section          | Direct delete ✅ (tenant ownership verified via JOIN) |
| `POST`   | `.../landing-page/sections/reorder`     | Reorder sections        | RPC: `reorder_landing_page_sections`                  |
| `POST`   | `.../landing-page/assets/upload`        | Upload asset            | Storage + direct insert                               |

### 5.2 Route Details

#### Main Config Route — `landing-page/route.ts`

- **GET:** Calls `get_landing_page_config` RPC, returns `{config, sections}`
- **PUT:** Validates body with `landingPageConfigSchema`, directly updates `landing_page_configs` table
- **POST:** Checks if config exists (returns 409 if so), otherwise calls `initialize_tenant_landing_page` RPC

#### Publish — `landing-page/publish/route.ts`

- Calls `publish_landing_page` RPC
- Has TODO comment for cache invalidation

#### Reset — `landing-page/reset/route.ts`

- Calls `reset_landing_page_to_default` RPC
- Destroys all existing config/sections and recreates defaults

#### Sections — `landing-page/sections/route.ts`

- **POST:** Resolves `config_id` from tenant, validates with `landingPageSectionSchema`, inserts directly

#### Section Detail — `landing-page/sections/[sectionId]/route.ts`

- **PATCH:** Validates with `landingPageSectionSchema.partial()` for partial updates.
- **DELETE:** Verifies tenant ownership via JOIN to `landing_page_configs` before deletion. Returns 404 if not found, 403 if tenant mismatch.

#### Reorder — `landing-page/sections/reorder/route.ts`

- Validates with `sectionReorderSchema`, calls `reorder_landing_page_sections` RPC

#### Asset Upload — `landing-page/assets/upload/route.ts`

- See [Section 10: Asset Management](#10-asset-management)

### 5.3 Public Routes

| Method | Endpoint                          | Status             |
| ------ | --------------------------------- | ------------------ |
| `GET`  | `/api/public/landing-page/[slug]` | ✅ **Implemented** |

**File:** `apps/admin/app/api/public/landing-page/[slug]/route.ts` (72 lines)

- Uses service role Supabase client (no auth required)
- Calls `get_published_landing_page` RPC with slug as `p_tenant_subdomain`
- Error handling: 400 (no slug), 404 (tenant not found / not published), 500 (server error)
- Response caching: `Cache-Control: public, s-maxage=300, stale-while-revalidate=600`

---

## 6. Admin Settings UI

The admin manages tenant landing pages through the **"الصفحة المقصودة" (Landing Page) tab** in the tenant detail page at `/tenants/[id]`.

### 6.1 Entry Point — `tenants/[id]/page.tsx`

- Tab value: `landing-page` (line 175)
- Renders: `<LandingPageTab tenant={tenant} />`
- Tenant object provides: `{id, name, subdomain}`

### 6.2 Main Component — `landing-page-tab.tsx` (281 lines)

**State management:**

- `data` — full `LandingPageData` (config + sections)
- `hasChanges` — dirty flag for save button
- `form` — React Hook Form with Zod resolver (`landingPageConfigSchema`)

**Lifecycle:**

1. On mount → `fetchLandingPage()` via GET
2. If config is null → auto-calls `initializeLandingPage()` via POST
3. Config fields managed via form; sections managed by `SectionBuilder`

**Actions:**

| Button               | Action              | API Call                     | Condition                        |
| -------------------- | ------------------- | ---------------------------- | -------------------------------- |
| حفظ التغييرات (Save) | Save config changes | PUT `/landing-page`          | Enabled when `hasChanges = true` |
| نشر (Publish)        | Publish draft       | POST `/landing-page/publish` | Disabled when already published  |
| إعادة تعيين (Reset)  | Reset to defaults   | POST `/landing-page/reset`   | Confirms via `window.confirm`    |
| معاينة (Preview)     | Open preview page   | Opens new tab                | Disabled until published         |

**Preview URL logic:**

- Dev: `http://localhost:3000/landing/{subdomain}`
- Prod: `https://{subdomain}.yourdomain.com` ← ⚠️ **placeholder domain**
- Fallback: uses `tenant.id` if no subdomain

**Sub-tabs:**

| Tab                         | Component          | Purpose                    |
| --------------------------- | ------------------ | -------------------------- |
| العلامة التجارية (Branding) | `BrandingSection`  | Logo, colors, font         |
| الأقسام (Sections)          | `SectionBuilder`   | Section CRUD + reorder     |
| الدعوة لاتخاذ إجراء (CTA)   | `CtaConfiguration` | CTA button settings        |
| تحسين محركات البحث (SEO)    | `SeoSettings`      | Page title, meta, keywords |

---

### 6.3 BrandingSection — `branding-section.tsx` (325 lines)

Three cards:

**Card 1 — Logo:**

- URL text input + file upload button
- Upload calls POST `/landing-page/assets/upload` with `asset_type: 'logo'`, `usage_context: 'logo_header'`
- Preview: shows `<img>` if URL is set
- Clear button (X) to remove logo
- Position dropdown: header / hero / footer / none

**Card 2 — Colors (2×2 grid):**

- Each color has both `<input type="color">` picker and hex text input
  - `color_primary` (default: `#3B82F6`)
  - `color_secondary` (default: `#1E40AF`)
  - `color_accent` (default: `#F59E0B`)
  - `color_background` (default: `#FFFFFF`)

**Card 3 — Typography:**

- Font family dropdown:
  - Inter (default), Cairo (Arabic), Tajawal (Arabic), Almarai (Arabic), Roboto, Open Sans

---

### 6.4 SectionBuilder — `section-builder.tsx` (304 lines)

**Section list:**

- Sorted by `display_order`
- Each card shows: grip handle (GripVertical), type label (Arabic), section key, heading
- Per-section actions: toggle visibility (eye), edit (pencil), delete (trash)

**Add Section Dialog:**

- Section type dropdown (all 9 types with Arabic labels)
- Section key input (e.g., `hero_main`)
- Heading and optional description inputs
- Calls: POST `/landing-page/sections`

**Edit Section Dialog:**

- Only edits `heading` and `description` in `content` JSONB
- ⚠️ Section-type-specific fields (feature items, FAQ Q&A, testimonial entries, contact details, statistics values) are **NOT editable** from this UI
- Calls: PATCH `/landing-page/sections/[sectionId]`

**Delete:** Calls DELETE with `window.confirm` dialog.

**Visibility toggle:** Calls PATCH with `{is_visible: !current}`.

> ⚠️ **Gap:** The `GripVertical` icon suggests drag-and-drop reorder, but DnD functionality is **NOT implemented** (no drag handler or library like `@dnd-kit`). The reorder API endpoint exists but cannot be triggered from the UI.

---

### 6.5 CtaConfiguration — `cta-configuration.tsx` (167 lines)

Single card with:

- Toggle switch: `cta_enabled` — enable/disable CTA button
- Text input: `cta_text` — button text (max 100 chars, default: "ابدأ الآن")
- URL input: `cta_url` — button link target
- 2-column grid:
  - Style dropdown: primary, secondary, outline, ghost
  - Size dropdown: sm, default, lg
- **Live preview:** Renders a disabled button with current settings. Applies style classes dynamically based on `cta_style` and `cta_size` values.

---

### 6.6 SeoSettings — `seo-settings.tsx` (158 lines)

Single card with:

- **Page title** — input with 200 char max and live counter
- **Meta description** — textarea with 500 char max and live counter
- **Keywords** — text input + "إضافة" button, max 10 keywords, renders as badges with X to remove, supports Enter key
- **SERP preview** — simulated Google result showing title (blue), URL (green), description (gray)
  - ⚠️ URL shows hardcoded `https://yourdomain.com` — not the tenant's actual subdomain

---

## 7. Tenant-Facing Preview Page

**File:** `apps/admin/app/landing/[tenantSlug]/page.tsx` (218 lines)

**Type:** Client-side rendered (`'use client'`)

### Data Flow

1. Extract `tenantSlug` from URL params
2. Fetch from `/api/public/landing-page/{tenantSlug}` (⚠️ missing)
3. Render config + sections

### Page States

- **Loading:** Centered spinner
- **Error from API:** Error message display
- **No data / unpublished:** "لم يتم نشر الصفحة بعد" message

### Section Rendering

| Section Type   | Rendered? | What Gets Rendered                                                              |
| -------------- | --------- | ------------------------------------------------------------------------------- |
| `hero`         | ✅ Yes    | Heading (`color_primary`), subheading, CTA button, hero logo if configured      |
| `features`     | ✅ Yes    | Heading, description, items in 3-column grid with `color_secondary` title       |
| `services`     | ✅ Yes    | Heading, description, items in 3-column grid with hover shadow effects          |
| `about`        | ✅ Yes    | Heading, centered description with relaxed leading                              |
| `statistics`   | ✅ Yes    | Optional heading, 2×4 grid with `color_accent` icons and `color_primary` values |
| `testimonials` | ✅ Yes    | Heading, 3-column cards with avatar (or initial), role, content, star rating    |
| `faq`          | ✅ Yes    | Heading, accordion `<details>` elements with `color_secondary` questions        |
| `contact`      | ✅ Yes    | Heading, description, email/phone/address                                       |
| `custom`       | ✅ Yes    | Heading (uses `section_key` as fallback), description                           |

### Style Application

- **Font:** Applied via inline `fontFamily` on root container
- **Background:** Applied via inline `backgroundColor`
- **Header logo:** Shown if `logo_url` exists AND `logo_position === 'header'`
- **Hero logo:** ✅ Shown if `logo_url` exists AND `logo_position === 'hero'` (inside hero section)
- **Footer logo:** Shown if `logo_url` exists AND `logo_position === 'footer'`
- **Footer:** Uses `color_secondary` as background with white text
- **CTA:** Only in hero section, uses `color_primary` as button background
- **Style overrides:** `style_overrides` JSONB applied as inline styles on each `<section>`
- **`color_accent`:** ✅ Applied to statistics section icons
- **`color_secondary`:** Applied to feature/service item titles, testimonial avatar backgrounds, FAQ question text

---

## 8. Static HSA Platform Landing

**Entry point:** `app/page.tsx` → root route `/`

These components are **hardcoded** for the HSA platform's marketing page. They have **zero connection** to the tenant landing page system — no database, no customization, no API calls (except auth check in navbar). All text is in Arabic. All components use framer-motion for animations.

| Component                                            | File                      | Lines | Purpose                                                                   |
| ---------------------------------------------------- | ------------------------- | ----- | ------------------------------------------------------------------------- |
| `LandingNavbar`                                      | `landing-navbar.tsx`      | 167   | Fixed header, scroll effect, auth state check, mobile menu                |
| `HeroSection`                                        | `hero-section.tsx`        | 88    | Hero with animated blobs, login form, feature badges                      |
| `FeaturesSection`                                    | `features-section.tsx`    | 87    | 6 feature cards (AI RAG, priorities, SLA, routing, analytics, escalation) |
| `IntegrationSection`                                 | `integration-section.tsx` | 110   | Channel integration showcase (WhatsApp, Messenger, etc.)                  |
| `AboutSection`                                       | `about-section.tsx`       | 57    | About section with 3 value cards                                          |
| `LandingFooter`                                      | `landing-footer.tsx`      | 76    | Footer with link columns, social icons, copyright                         |
| `LandingLoginForm`                                   | `landing-login-form.tsx`  | 90    | Email/password login form using `signIn`                                  |
| Shared: `SectionContainer`, `FadeIn`, `GradientText` | `shared-ui.tsx`           | 85    | Reusable section wrapper, scroll animation, gradient text                 |

---

## 9. Types & Validation

### 9.1 TypeScript Types — `lib/types/landing-page.ts` (135 lines)

| Interface                    | Description                                               |
| ---------------------------- | --------------------------------------------------------- |
| `LandingPageConfig`          | Full config row (22 fields)                               |
| `LandingPageSection`         | Section row — `content` typed as `Record<string, any>`    |
| `LandingPageAsset`           | Asset metadata row                                        |
| `LandingPageData`            | Combined: `{config, sections[]}`                          |
| `HeroSectionContent`         | `heading, subheading, background_image_url, cta_position` |
| `FeatureItem`                | `icon, title, description`                                |
| `FeaturesSectionContent`     | `heading, description, items[]`                           |
| `StatisticItem`              | `value, label, icon`                                      |
| `StatisticsSectionContent`   | `heading, items[]`                                        |
| `TestimonialItem`            | `name, role, avatar_url, content, rating`                 |
| `TestimonialsSectionContent` | `heading, items[]`                                        |
| `FaqItem`                    | `question, answer`                                        |
| `FaqSectionContent`          | `heading, items[]`                                        |
| `ContactSectionContent`      | `heading, description, email, phone, address, show_form`  |

> ⚠️ The typed content interfaces exist but are **NOT enforced** — `LandingPageSection.content` is `Record<string, any>`.

### 9.2 Zod Validation Schemas — `lib/validations/landing-page.ts` (131 lines)

| Schema                             | Used By                        | Status                                                 |
| ---------------------------------- | ------------------------------ | ------------------------------------------------------ |
| `hexColorSchema`                   | Config schema                  | ✅ Active                                              |
| `landingPageConfigSchema`          | PUT route, admin form resolver | ✅ Active                                              |
| `landingPageSectionSchema`         | POST/PATCH section routes      | ✅ Active — but uses `z.record(z.any())` for `content` |
| `assetUploadSchema`                | Upload route                   | ✅ Active                                              |
| `sectionReorderSchema`             | Reorder route                  | ✅ Active                                              |
| `heroSectionContentSchema`         | —                              | ⚠️ **Dead code** — never imported/used                 |
| `featuresSectionContentSchema`     | —                              | ⚠️ **Dead code**                                       |
| `statisticsSectionContentSchema`   | —                              | ⚠️ **Dead code**                                       |
| `testimonialsSectionContentSchema` | —                              | ⚠️ **Dead code**                                       |
| `faqSectionContentSchema`          | —                              | ⚠️ **Dead code**                                       |
| `contactSectionContentSchema`      | —                              | ⚠️ **Dead code**                                       |

> **Key finding:** 6 content-specific Zod schemas are defined but never used. The actual section validation accepts **any JSON** via `z.record(z.any())`.

---

## 10. Asset Management

### 10.1 Storage Configuration

| Setting           | Value                                             |
| ----------------- | ------------------------------------------------- |
| **Bucket**        | `landing-page-assets`                             |
| **Path Pattern**  | `{tenant_id}/{asset_type}/{timestamp}-{filename}` |
| **Quota**         | 50 assets per tenant (API-enforced)               |
| **Max Size**      | 5MB per file (DB + API enforced)                  |
| **Allowed Types** | JPEG, PNG, WebP, SVG                              |

### 10.2 Upload Flow

```
Client sends FormData (file + asset_type + usage_context)
    │
    ▼
1. Validate file exists
2. Validate MIME type (jpeg, png, webp, svg+xml)
3. Validate file size ≤ 5MB
4. Validate asset_type via assetUploadSchema
5. Check quota: ≤ 50 assets for tenant
    │
    ▼
6. Upload to Supabase Storage bucket
7. Get public URL
8. Insert metadata into landing_page_assets table
    │
    ├── On DB error → rollback: delete from storage
    │
    ▼
9. Return {asset: {...}, publicUrl: string}
```

---

## 11. Data Flow Diagrams

### 11.1 Admin Edit Flow

```
Admin opens /tenants/[id] → "الصفحة المقصودة" tab
    │
    ▼
GET /api/admin/tenants/{id}/landing-page
    │ (calls get_landing_page_config RPC)
    ▼
Config is null? ──YES──→ POST (initialize via RPC) → re-fetch
    │ NO
    ▼
Config loaded → populate form + section list
    │
    ├── Admin edits Branding/CTA/SEO → form.onChange → hasChanges=true
    │       └── Save → PUT /api/admin/tenants/{id}/landing-page (direct table update)
    │
    ├── Admin manages Sections → SectionBuilder handles CRUD
    │       ├── Add → POST .../sections
    │       ├── Edit → PATCH .../sections/{id}
    │       ├── Delete → DELETE .../sections/{id}
    │       ├── Toggle visibility → PATCH .../sections/{id} {is_visible}
    │       └── Reorder → POST .../sections/reorder (RPC) [UI NOT WIRED]
    │
    ├── Publish → POST .../publish (RPC)
    │
    └── Preview → opens /landing/{subdomain} in new tab
```

### 11.2 Public View Flow

```
Customer visits {subdomain}.hsa-domain.com
    │
    ▼ (❌ subdomain routing not yet implemented)
    │ Falls back to: /landing/{tenantSlug}
    ▼
Page fetches: /api/public/landing-page/{slug}
    │ (❌ API endpoint not yet implemented)
    ▼ (would call get_published_landing_page RPC)
    │ Resolves subdomain → tenant, checks status=published, is_visible=true
    ▼
Renders: header logo → sections loop → CTA in hero → footer
```

---

## 12. Gaps & Issues

### ✅ Fixed Issues (6 resolved)

| #   | Issue                                 | Resolution                                                                                                                                                         |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | ~~Missing public API route~~          | ✅ Created `app/api/public/landing-page/[slug]/route.ts` — calls `get_published_landing_page` RPC, returns data with `Cache-Control: public, s-maxage=300` headers |
| 2   | ~~Subdomain routing~~                 | ✅ Added landing page block in `middleware.ts` (lines 336–343) — unauthenticated visitors on tenant subdomain root `/` are rewritten to `/landing/{subdomain}`     |
| 3   | ~~5 section types not renderable~~    | ✅ All 9 types now render: `services` (grid + hover), `about` (centered text), `statistics` (4-col grid), `testimonials` (avatar + rating), `faq` (accordion)      |
| 6   | ~~DELETE lacks tenant ownership~~     | ✅ DELETE now verifies via JOIN to `landing_page_configs` that section belongs to the tenant — returns 403 on mismatch                                             |
| 8   | ~~`color_accent` unused~~             | ✅ Now applied to statistics section icons                                                                                                                         |
| 12  | ~~Logo `hero` position not rendered~~ | ✅ Logo now renders inside the hero section when `logo_position === 'hero'`                                                                                        |

### 🟡 Remaining Medium Issues

| #   | Issue                              | Details                                                                                                                                                                      |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | **Drag-and-drop not implemented**  | `GripVertical` icon renders but no DnD library/handler. Reorder RPC exists but is unreachable from UI.                                                                       |
| 5   | **Section editor is generic-only** | Edit dialog only supports `heading` and `description`. Section-type-specific fields (feature items, FAQ Q&A, testimonials, contact details, statistics) cannot be edited.    |
| 7   | **Production domain placeholder**  | `yourdomain.com` appears hardcoded in 3 places: preview URL (`landing-page-tab.tsx`), SEO preview (`seo-settings.tsx`), tenant detail page header (`tenants/[id]/page.tsx`). |

### 🟢 Remaining Low Priority

| #   | Issue                              | Details                                                                                                                                 |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 10  | **6 dead validation schemas**      | Content-specific Zod schemas (`heroSectionContentSchema`, etc.) defined but never imported. Actual validation uses `z.record(z.any())`. |
| 11  | **Font not dynamically loaded**    | `font_family` is applied as CSS style but fonts aren't loaded via Google Fonts or `@font-face`. Non-system fonts won't render.          |
| 13  | **No unpublish action**            | Once published, cannot revert to `draft` without resetting (which deletes all content).                                                 |
| 14  | **Static components not reusable** | `components/landing/*` could serve as templates for tenant pages but are entirely separate with no shared code.                         |

---

## 13. Recommendations

### 13.1 Completed ✅

1. ~~Create Public API Route~~ — Done
2. ~~Add Subdomain Middleware~~ — Done
3. ~~Complete Missing Section Renderers~~ — Done (all 9 types)
4. ~~Fix DELETE tenant ownership~~ — Done
5. ~~Apply `color_accent`~~ — Done (statistics icons)
6. ~~Render logo at `hero` position~~ — Done

### 13.2 Future Enhancements

| Enhancement               | Description                                                                 | Priority |
| ------------------------- | --------------------------------------------------------------------------- | -------- |
| **Rich Section Editors**  | Type-specific editors for feature items, FAQ Q&A pairs, testimonial entries | High     |
| **Drag-and-Drop**         | Integrate `@dnd-kit` for section reordering (API exists, UI not wired)      | High     |
| **Production Domain**     | Replace `yourdomain.com` placeholder in 3 files                             | Medium   |
| **Dynamic Font Loading**  | Load Google Fonts dynamically based on `font_family` config                 | Medium   |
| **Unpublish Action**      | Allow reverting to draft without full reset                                 | Medium   |
| **Preview Mode**          | Allow previewing draft before publish; side-by-side comparison              | Low      |
| **Template System**       | Pre-built landing page templates; one-click application                     | Low      |
| **Analytics Integration** | Track landing page visits and CTA conversions                               | Low      |
| **A/B Testing**           | Multiple section versions with traffic splitting                            | Low      |

---

## 14. File Reference

### Database & RPC

- **Tables:** `landing_page_configs`, `landing_page_sections`, `landing_page_assets`
- **RPCs:** `get_landing_page_config`, `get_published_landing_page`, `initialize_tenant_landing_page`, `publish_landing_page`, `reset_landing_page_to_default`, `reorder_landing_page_sections`, `update_landing_page_updated_at`

### API Routes — Admin

- `apps/admin/app/api/admin/tenants/[id]/landing-page/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/publish/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/reset/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/sections/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/sections/[sectionId]/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/sections/reorder/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/landing-page/assets/upload/route.ts`

### API Routes — Public

- `apps/admin/app/api/public/landing-page/[slug]/route.ts` ✅ NEW

### Admin UI Components

- `apps/admin/components/tenants/tabs/landing-page-tab.tsx` (main orchestrator)
- `apps/admin/components/tenants/tabs/landing-page/branding-section.tsx`
- `apps/admin/components/tenants/tabs/landing-page/section-builder.tsx`
- `apps/admin/components/tenants/tabs/landing-page/cta-configuration.tsx`
- `apps/admin/components/tenants/tabs/landing-page/seo-settings.tsx`

### Middleware

- `apps/admin/middleware.ts` (landing page routing at lines 336–343) ✅ MODIFIED

### Public Preview

- `apps/admin/app/landing/[tenantSlug]/page.tsx` ✅ MODIFIED (all 9 section types)

### Static Platform Landing

- `apps/admin/components/landing/landing-navbar.tsx`
- `apps/admin/components/landing/hero-section.tsx`
- `apps/admin/components/landing/features-section.tsx`
- `apps/admin/components/landing/integration-section.tsx`
- `apps/admin/components/landing/about-section.tsx`
- `apps/admin/components/landing/landing-footer.tsx`
- `apps/admin/components/landing/landing-login-form.tsx`
- `apps/admin/components/landing/shared-ui.tsx`

### Types & Validation

- `apps/admin/lib/types/landing-page.ts`
- `apps/admin/lib/validations/landing-page.ts`

---

## 15. Conclusion

The landing page system is **fully functional** with:

- ✅ Well-designed database schema with proper constraints, indexes, and triggers
- ✅ Comprehensive RPC functions for all operations
- ✅ Complete admin API with 11 endpoints (10 admin + 1 public) covering full CRUD
- ✅ Rich admin UI with branding, sections, CTA, and SEO management
- ✅ Type-safe TypeScript interfaces and Zod validation
- ✅ Public API route with caching headers
- ✅ Subdomain routing via middleware for unauthenticated visitors
- ✅ All 9 section types rendered in the tenant preview page
- ✅ Tenant ownership verification on section deletion
- ✅ Full color system applied (`color_primary`, `color_secondary`, `color_accent`)

**The core goal is achieved:** Each tenant has a customizable landing page accessible via their subdomain, managed through the admin landing page settings tab.

**Remaining enhancements (non-blocking):**

1. Rich section-type-specific content editors
2. Drag-and-drop section reordering UI
3. Replace `yourdomain.com` placeholder with actual domain
4. Dynamic Google Fonts loading
5. Unpublish action without full reset
