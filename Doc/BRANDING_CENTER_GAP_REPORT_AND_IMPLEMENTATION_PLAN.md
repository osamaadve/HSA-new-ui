# System Branding Center — Gap Report & Implementation Plan

> **Date:** 2026-03-09  
> **Scope:** Platform/system-level branding only (admin panel, login, sidebar, system landing page, emails)  
> **Goal:** Centralized, customizable branding configuration to control the **platform's own identity and organization** across all system surfaces.

---

## Scope Clarification: Two Separate Branding Systems

This platform has **two distinct branding scopes**. This document targets **System Branding only**.

### Tenant-Specific Landing Pages — OUT OF SCOPE (Already Complete)

Each tenant has their own customizable landing page at `/landing/[tenantSlug]`, managed through the tenant settings admin UI. This system is **already fully implemented** and includes:

- **DB-driven config** via `landing_page_configs` + `landing_page_sections` tables
- **Per-tenant colors** (primary, secondary, accent, background) with 8 color template presets
- **Per-tenant typography** (heading/body fonts, weights, sizes)
- **Per-tenant theme settings** (border radius, shadows, animations, dark mode)
- **Header/Footer customization** (layout, nav items, social links, CTAs)
- **Banner settings**, **Section builder**, **Live preview panel**
- **Admin editor** at `components/tenants/tabs/landing-page/*`

**These files require NO changes for this initiative.**

### System/Platform Branding — THIS DOCUMENT'S SCOPE

The **system landing page** (`app/page.tsx`) and all **platform-level surfaces** (admin sidebar, login, header, emails, PWA) represent the platform's **own identity and organization**. These are currently **entirely hardcoded** with no admin UI to manage them.

---

## Table of Contents

1. [Current State Analysis](#1-current-state-analysis)
2. [Gap Report](#2-gap-report)
3. [Enhancement and Implementation Plan](#3-enhancement-and-implementation-plan)
4. [Database Schema Changes](#4-database-schema-changes)
5. [File Impact Map](#5-file-impact-map)
6. [Phased Rollout](#6-phased-rollout)

---

## 1. Current State Analysis

### 1.1 System Landing Page (app/page.tsx)

The platform's own landing page is a **statically coded** marketing page composed of hardcoded React components:

```
app/page.tsx (root route "/")
  ├── LandingNavbar       → components/landing/landing-navbar.tsx
  ├── HeroSection         → components/landing/hero-section.tsx
  ├── FeaturesSection     → components/landing/features-section.tsx
  ├── IntegrationSection  → components/landing/integration-section.tsx
  ├── AboutSection        → components/landing/about-section.tsx
  └── LandingFooter       → components/landing/landing-footer.tsx
```

Supporting files:

- `components/landing/shared-ui.tsx` — SectionContainer, FadeIn, GradientText
- `components/landing/landing-login-form.tsx` — Login form embedded in hero
- `components/landing/index.ts` — Barrel exports

**All content is hardcoded:**

| Element                 | Value                                                     | File                            |
| ----------------------- | --------------------------------------------------------- | ------------------------------- |
| Navbar logo             | `/branding/logo-gradient-d.svg` + `w.svg`                 | `landing-navbar.tsx:62-70`      |
| Navbar name             | `"منصة اينوفا"`                                           | `landing-navbar.tsx:72`         |
| Nav links               | `['الرئيسية', 'المميزات', 'الربط والتكامل', 'عن المنصة']` | `landing-navbar.tsx:38-43`      |
| Hero badge              | `"مدعوم بتقنية RAG والذكاء الاصطناعي"`                    | `hero-section.tsx:31`           |
| Hero heading            | `"حول عمليات الدعم الفني"`                                | `hero-section.tsx:37`           |
| Hero subheading         | `"اختبر مستقبل إدارة اتفاقيات..."`                        | `hero-section.tsx:44`           |
| Hero trust badges       | `['ذكاء اصطناعي 100%', 'تحليلات لحظية', 'جاهزية 99.9%']`  | `hero-section.tsx:65`           |
| Features heading        | `"صُمم لتحقيق التميز التشغيلي"`                           | `features-section.tsx:58`       |
| Feature items (6)       | Title + description + icon for each                       | `features-section.tsx:13-49`    |
| Integration heading     | `"تواصل عبر واتساب بشكل فوري"`                            | `integration-section.tsx:19`    |
| Integration bullets (4) | Hardcoded list items                                      | `integration-section.tsx:29-34` |
| About heading           | `"أكثر من مجرد تذاكر"`                                    | `about-section.tsx:15`          |
| About paragraphs        | 2 paragraphs of platform description                      | `about-section.tsx:22-29`       |
| About cards (3)         | Title + description + icon                                | `about-section.tsx:34-49`       |
| Footer logo             | Same SVG paths                                            | `landing-footer.tsx:17-25`      |
| Footer name             | `"منصة اينوفا"`                                           | `landing-footer.tsx:27`         |
| Footer description      | `"تمكين فرق الدعم..."`                                    | `landing-footer.tsx:31-33`      |
| Footer columns          | `"المنتج"` + `"الشركة"` with items                        | `landing-footer.tsx:46-65`      |
| Footer copyright        | `"نظام ES. جميع الحقوق محفوظة."`                          | `landing-footer.tsx:74`         |
| Footer social icons     | Twitter, Facebook, Instagram, LinkedIn (all `href="#"`)   | `landing-footer.tsx:36-41`      |
| Gradient text           | `from-primary via-purple-500 to-pink-500`                 | `shared-ui.tsx:83`              |

**Technical notes:**

- Uses `framer-motion` for animations (different from tenant landing pages which use CSS animations)
- No DB connection — everything is compiled into the bundle
- No admin interface to edit any content

### 1.2 Platform Name and Identity (Admin Surfaces)

| Surface              | Current Value                                                | File Location            | Dynamic? |
| -------------------- | ------------------------------------------------------------ | ------------------------ | -------- |
| Sidebar (desktop)    | `"منصـــــــة اينوفا"` / `"الادارة الذكيــة"`                | `sidebar.tsx:106-110`    | No       |
| Sidebar (mobile)     | `"منصـة اينوفا"` / `"الادارة الذكيــــــــة"`                | `sidebar.tsx:231-235`    | No       |
| Sidebar-new          | `"نظام ES للتذاكر"` / `"لوحة إدارة متعددة المستأجرين"`       | `sidebar-new.tsx:48-52`  | No       |
| Mobile header        | `"نظام إدارة التذاكر ES"` / `"منصة عربية متعددة المستأجرين"` | `app-shell.tsx:42-43`    | No       |
| Login page header    | `"منصـة اينوفا"` / `"الادارة الذكيــــــــة"`                | `login/page.tsx:186-189` | No       |
| Login page footer    | `"مُشغل بواسطة نظام ES - منصة دعم متعددة المستأجرين"`        | `login/page.tsx:342`     | No       |
| Tenant fallback name | `"ES System"`                                                | `tenant-context.tsx:212` | No       |
| PWA theme-color      | `#3b82f6`                                                    | `layout.tsx:182`         | No       |

**4 different name variants** used inconsistently: `"منصة اينوفا"`, `"نظام ES"`, `"نظام ES للتذاكر"`, `"ES System"`

### 1.3 Logo Assets

| Asset           | Path                            | Format | Used In                                        |
| --------------- | ------------------------------- | ------ | ---------------------------------------------- |
| Light mode logo | `/branding/logo-gradient-d.svg` | SVG    | Sidebar, login, system landing navbar + footer |
| Dark mode logo  | `/branding/logo-gradient-w.svg` | SVG    | Sidebar, login, system landing navbar + footer |

- Sidebar uses `next/image`; login + system landing use raw `<img>` tags
- Alt text inconsistent: `"Enova Logo"` in sidebar, `"Madad Logo"` in system landing
- No icon/compact variant for collapsed sidebar (shows full logo scaled down)
- No admin UI to upload or change logos

### 1.4 Color System (Admin Panel)

**CSS Variables in `globals.css`:**

```css
:root {
  --primary: 222.2 47.4% 11.2%; /* Dark navy blue */
  --primary-foreground: 210 40% 98%;
  --secondary: 210 40% 96.1%;
  --accent: 210 40% 96.1%;
  --destructive: 0 84.2% 60.2%;
}
```

- All admin UI colors driven by HSL CSS variables (shadcn/ui convention)
- **Not dynamically overridable** — hardcoded in `globals.css`

**Tailwind Config (`tailwind.config.js`):**

- Primary palette hardcoded: `#3b82f6` (blue-500) through `#1e3a8a` (blue-900)
- Success/warning/error semantic colors hardcoded
- No runtime swap mechanism

**Hardcoded color references:**

- `#667eea` / `#764ba2` — ES gradient in `globals.css` (`.ES-gradient`, `.ES-gradient-text`)
- `#3b82f6` — Scattered across ~38 files as fallback/default
- `from-primary via-purple-500 to-pink-500` — System landing gradient text

**Design Tokens (`lib/design-tokens/customer.ts`):**

- Hardcoded primary palette `#3B82F6` (blue)
- Hardcoded semantic, status, priority colors
- No dynamic override mechanism

### 1.5 Typography

- Primary font: `Readex Pro` (loaded via `next/font/google` in layout)
- 9 font families loaded in layout: Readex Pro, Cairo, Tajawal, Almarai, Noto Sans Arabic, Inter, Poppins, Open Sans, Roboto
- System landing page uses `font-sans` class everywhere (resolves to Readex Pro)
- Admin panel font: hardcoded to `var(--font-readex)` — **not configurable**

### 1.6 Existing Branding Infrastructure

The `TenantData.settings.branding` interface already supports:

```typescript
branding?: {
  logo?: string
  favicon?: string
  primaryColor?: string
  secondaryColor?: string
  companyName?: string
}
```

- Consumed via `useTenantBranding()` hook
- **Only applied** to login button color + favicon — not sidebar, header, or admin theme
- Default fallback: `primaryColor: '#3b82f6'`, `companyName: 'ES System'`

---

## 2. Gap Report

### 2.1 Critical Gaps

| #   | Gap                                                                                                                                                               | Severity | Impact                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------- |
| G1  | **System landing page is entirely hardcoded** — No DB backing, no admin UI. All content (name, descriptions, features, nav, footer) is inline in React components | Critical | Changing any marketing content requires code deployment |
| G2  | **No centralized branding configuration** — Name, logo, tagline, colors scattered across 12+ hardcoded locations                                                  | Critical | Rebranding requires touching many files                 |
| G3  | **Platform name inconsistency** — 4 different names used across surfaces                                                                                          | High     | Confusing identity; no single source of truth           |
| G4  | **Logo not centrally managed** — Logo paths hardcoded; no admin UI to change platform logo                                                                        | High     | Logo change requires code deployment                    |
| G5  | **Admin panel colors not dynamically themeable** — CSS variables in `globals.css` are static                                                                      | High     | Cannot change platform brand color without code         |
| G6  | **System landing page content not editable** — Hero text, features list, about text, footer links all hardcoded                                                   | High     | Marketing team cannot update landing without developer  |
| G7  | **No branding settings page in admin panel**                                                                                                                      | Medium   | No self-service branding management                     |
| G8  | **Email templates use hardcoded colors** — `#3b82f6` in `email-transcript/route.ts`                                                                               | Medium   | Emails don't match brand if colors change               |
| G9  | **System landing footer says "نظام ES" while navbar says "منصة اينوفا"**                                                                                          | Medium   | Inconsistent identity on same page                      |
| G10 | **PWA theme-color hardcoded** — `<meta name="theme-color" content="#3b82f6" />`                                                                                   | Low      | Browser chrome doesn't match branding                   |
| G11 | **Two sidebar components with divergent branding** — `sidebar.tsx` vs `sidebar-new.tsx`                                                                           | Low      | Maintenance burden                                      |

### 2.2 Inconsistencies on System Landing Page

| Location                     | Issue                                    |
| ---------------------------- | ---------------------------------------- |
| `landing-navbar.tsx:72`      | Name: `"منصة اينوفا"`                    |
| `landing-footer.tsx:27`      | Name: `"منصة اينوفا"`                    |
| `landing-footer.tsx:74`      | Copyright: `"نظام ES"` (different name!) |
| `landing-navbar.tsx:63`      | Alt: `"Madad Logo"`                      |
| `sidebar.tsx:87`             | Alt: `"Enova Logo"` (different spelling) |
| `hero-section.tsx`           | Uses `framer-motion` directly            |
| `integration-section.tsx`    | Uses `framer-motion` directly            |
| `shared-ui.tsx`              | Uses `MotionDiv` lazy component          |
| Footer social links          | All `href="#"` — non-functional          |
| Footer product/company links | All `href="#"` — non-functional          |

### 2.3 What Already Works Well

- **CSS variable architecture** in place (just needs dynamic override)
- **Dark/light mode** infrastructure works
- **`useTenantBranding()` hook** provides a clean API pattern to extend
- **Color template presets** pattern from tenant system is reusable
- **Logo SVG assets** exist in `/public/branding/`
- **Font loading** infrastructure handles multiple fonts

---

## 3. Enhancement and Implementation Plan

### 3.1 Architecture

```
┌──────────────────────────────────────────────────────────┐
│                  platform_branding (DB)                    │
│  Single-row table storing system identity + configuration │
│                                                           │
│  Identity:  platform_name, tagline, description           │
│  Logo:      logo_light_url, logo_dark_url, favicon        │
│  Colors:    primary, secondary, accent                    │
│  Fonts:     font_heading, font_body                       │
│  Landing:   hero content, features, about, footer links   │
│  Email:     email_logo, email_footer_text                 │
│  PWA:       theme_color, meta_title_suffix                │
└────────────────────────┬─────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────┐
│              BrandingProvider (React Context)              │
│  Fetches platform_branding on app init                    │
│  Exposes useBranding() hook                               │
│  Injects CSS variables at :root                           │
│                                                           │
│  Consumed by:                                             │
│    ├── System Landing Page (name, hero, features, footer) │
│    ├── Sidebar (name, logo, tagline)                      │
│    ├── Login page (name, logo, colors)                    │
│    ├── Admin mobile header (name)                         │
│    ├── Email templates (logo, colors, footer)             │
│    └── PWA manifest (theme color, name)                   │
└──────────────────────────────────────────────────────────┘

NOTE: Tenant landing pages at /landing/[tenantSlug] are SEPARATE.
      They continue to use their own landing_page_configs tables.
```

### 3.2 Platform Branding Configuration Interface

```typescript
interface PlatformBranding {
  // === Identity ===
  platform_name: string; // "منصة اينوفا"
  platform_name_en: string; // "Enova Platform"
  tagline: string; // "الادارة الذكية"
  tagline_en: string; // "Smart Management"
  platform_description: string; // Used in about section + meta

  // === Logo ===
  logo_light_url: string; // Logo for light backgrounds
  logo_dark_url: string; // Logo for dark backgrounds
  logo_icon_url: string | null; // Compact icon (collapsed sidebar)
  favicon_url: string | null; // Browser favicon

  // === Colors ===
  color_primary: string; // Primary brand color (hex)
  color_primary_foreground: string; // Text on primary background
  color_secondary: string; // Secondary brand color
  color_accent: string; // Accent/highlight color
  color_gradient_from: string; // Gradient start
  color_gradient_to: string; // Gradient end

  // === Typography ===
  font_heading: string; // Heading font family
  font_body: string; // Body font family

  // === System Landing Page Content ===
  landing_hero_badge: string | null; // Badge text above hero heading
  landing_hero_heading: string; // Main hero heading
  landing_hero_subheading: string; // Hero subheading/description
  landing_hero_cta_text: string; // Primary CTA button text
  landing_hero_cta_url: string; // Primary CTA URL
  landing_features: JSON; // Array of {icon, title, description}
  landing_integrations: JSON | null; // Integration section content
  landing_about_heading: string; // About section heading
  landing_about_content: string; // About section paragraphs
  landing_about_cards: JSON; // Array of {icon, title, desc}
  landing_nav_links: JSON; // Array of {name, href}
  landing_footer_columns: JSON; // Array of {title, links[]}
  landing_social_links: JSON; // Array of {platform, url}
  landing_trust_badges: JSON; // Array of strings

  // === Footer / Legal ===
  copyright_text: string; // "© 2026 منصة اينوفا. جميع الحقوق محفوظة."
  privacy_policy_url: string | null;
  terms_of_service_url: string | null;

  // === Email ===
  email_logo_url: string | null;
  email_footer_text: string;

  // === PWA / Meta ===
  pwa_theme_color: string;
  meta_title_suffix: string; // " | منصة اينوفا"

  // === Flags ===
  show_powered_by: boolean;
  custom_css: string | null; // Enterprise only
}
```

---

## 4. Database Schema Changes

### 4.1 New Table: platform_branding

```sql
CREATE TABLE IF NOT EXISTS public.platform_branding (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identity
  platform_name TEXT NOT NULL DEFAULT 'منصة اينوفا',
  platform_name_en TEXT NOT NULL DEFAULT 'Enova Platform',
  tagline TEXT NOT NULL DEFAULT 'الادارة الذكية',
  tagline_en TEXT NOT NULL DEFAULT 'Smart Management',
  platform_description TEXT DEFAULT '',

  -- Logo
  logo_light_url TEXT DEFAULT '/branding/logo-gradient-d.svg',
  logo_dark_url TEXT DEFAULT '/branding/logo-gradient-w.svg',
  logo_icon_url TEXT,
  favicon_url TEXT,

  -- Colors
  color_primary TEXT NOT NULL DEFAULT '#3B82F6',
  color_primary_foreground TEXT NOT NULL DEFAULT '#FFFFFF',
  color_secondary TEXT NOT NULL DEFAULT '#1E40AF',
  color_accent TEXT NOT NULL DEFAULT '#F59E0B',
  color_gradient_from TEXT DEFAULT '#667eea',
  color_gradient_to TEXT DEFAULT '#764ba2',

  -- Typography
  font_heading TEXT NOT NULL DEFAULT 'Readex Pro',
  font_body TEXT NOT NULL DEFAULT 'Readex Pro',

  -- System Landing Page Content
  landing_hero_badge TEXT DEFAULT 'مدعوم بتقنية RAG والذكاء الاصطناعي',
  landing_hero_heading TEXT DEFAULT 'حول عمليات الدعم الفني',
  landing_hero_subheading TEXT DEFAULT 'اختبر مستقبل إدارة اتفاقيات مستوى الخدمة وتوجيه التذاكر.',
  landing_hero_cta_text TEXT DEFAULT 'استكشف المميزات',
  landing_hero_cta_url TEXT DEFAULT '#features',
  landing_features JSONB DEFAULT '[]'::jsonb,
  landing_about_heading TEXT DEFAULT 'أكثر من مجرد تذاكر',
  landing_about_content TEXT DEFAULT '',
  landing_about_cards JSONB DEFAULT '[]'::jsonb,
  landing_nav_links JSONB DEFAULT '[]'::jsonb,
  landing_footer_columns JSONB DEFAULT '[]'::jsonb,
  landing_social_links JSONB DEFAULT '[]'::jsonb,
  landing_trust_badges JSONB DEFAULT '[]'::jsonb,

  -- Footer / Legal
  copyright_text TEXT DEFAULT '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',
  privacy_policy_url TEXT,
  terms_of_service_url TEXT,

  -- Email
  email_logo_url TEXT,
  email_footer_text TEXT DEFAULT '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',

  -- PWA / Meta
  pwa_theme_color TEXT NOT NULL DEFAULT '#3B82F6',
  meta_title_suffix TEXT NOT NULL DEFAULT '| منصة اينوفا',

  -- Flags
  show_powered_by BOOLEAN DEFAULT true,
  custom_css TEXT,

  -- Audit
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Singleton: only one row allowed
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_branding_singleton
ON public.platform_branding ((true));

-- Seed default row
INSERT INTO public.platform_branding (id) VALUES (gen_random_uuid())
ON CONFLICT DO NOTHING;
```

---

## 5. Complete File Impact Map (Verified via Full Codebase Audit)

### 5.1 New Files to Create

| #   | File                                                 | Purpose                                           |
| --- | ---------------------------------------------------- | ------------------------------------------------- |
| N1  | `lib/branding/branding-types.ts`                     | TypeScript interfaces for PlatformBranding        |
| N2  | `lib/branding/branding-context.tsx`                  | React context + BrandingProvider                  |
| N3  | `lib/branding/use-branding.ts`                       | `useBranding()` hook                              |
| N4  | `lib/branding/branding-css-injector.tsx`             | Client component injecting CSS vars from branding |
| N5  | `app/api/admin/branding/route.ts`                    | GET/PUT API for platform_branding                 |
| N6  | `app/(admin)/settings/branding/page.tsx`             | Branding settings admin page                      |
| N7  | `components/settings/branding-editor.tsx`            | Branding editor form                              |
| N8  | `components/settings/branding-preview.tsx`           | Live preview component                            |
| N9  | `components/settings/logo-uploader.tsx`              | Logo upload with light/dark variants              |
| N10 | `components/settings/color-palette-editor.tsx`       | Color palette editor (reusable)                   |
| N11 | `components/settings/landing-content-editor.tsx`     | System landing page content editor                |
| N12 | `supabase/migrations/YYYYMMDD_platform_branding.sql` | DB migration                                      |

### 5.2 Files to Modify — System Landing Page (8 files)

| #   | File                                         | Hardcoded Values                                                                                                                                   | Changes                                                   |
| --- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| L1  | `app/page.tsx`                               | Hardcoded component composition                                                                                                                    | Read branding from context; conditionally render sections |
| L2  | `components/landing/landing-navbar.tsx`      | Logo paths (L62-69), name `"منصة اينوفا"` (L72), nav links array (L38-43)                                                                          | Read all from `useBranding()`                             |
| L3  | `components/landing/hero-section.tsx`        | Badge text (L31), heading (L37), subheading (L44), trust badges (L65), CTA text (L53-58)                                                           | Read all from `useBranding()`                             |
| L4  | `components/landing/features-section.tsx`    | Heading (L58), description (L61), 6 feature items with icons/titles/descriptions (L13-49)                                                          | Read features array from `useBranding()`                  |
| L5  | `components/landing/integration-section.tsx` | Heading (L19), description (L23), `"منصة اينوفا"` name (L23), 4 bullet items (L29-34)                                                              | Read from `useBranding()`                                 |
| L6  | `components/landing/about-section.tsx`       | Heading (L15), 2 paragraphs (L22-29), 3 about cards (L34-49)                                                                                       | Read from `useBranding()`                                 |
| L7  | `components/landing/landing-footer.tsx`      | Logo paths (L17-24), name `"منصة اينوفا"` (L27), description (L31-33), footer columns (L46-65), copyright `"نظام ES"` (L74), social links (L36-41) | Read all from `useBranding()`                             |
| L8  | `components/landing/shared-ui.tsx`           | Gradient `from-primary via-purple-500 to-pink-500` (L83)                                                                                           | Read gradient colors from `useBranding()`                 |

### 5.3 Files to Modify — Auth Pages (6 files)

| #   | File                           | Hardcoded Values                                                                                                                                                                                                          | Changes                                       |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| A1  | `app/login/page.tsx`           | Logo paths (L181-182), name `"منصـة اينوفا"` (L186), tagline `"الادارة الذكيــة"` (L189), footer `"مُشغل بواسطة نظام ES"` (L342)                                                                                          | Read from `useBranding()`                     |
| A2  | `app/forgot-password/page.tsx` | Logo paths (L78-79), name `"منصـة اينوفا"` (L83), tagline (L86), footer `"مُشغل بواسطة نظام ES"` (L164), English footer `"Powered by ES System"` (L289) — **2 separate views (email-sent + form)**                        | Read from `useBranding()`                     |
| A3  | `app/reset-password/page.tsx`  | Logo paths (L158-159, L225-226, L287-288), name `"منصـــــــة اينوفا"` (L163, L230, L292), tagline (L166, L233, L295), footer `"مُشغل بواسطة نظام ES"` (L204, L392) — **3 separate views (loading, success/error, form)** | Read from `useBranding()`                     |
| A4  | `app/register/page.tsx`        | Logo paths (L184-185, L249-250), name `"منصـة اينوفا"` (L189, L254), tagline (L192, L257), footer `"Powered by ES System"` (L413) — **2 separate views (invite-only + form)**                                             | Read from `useBranding()`                     |
| A5  | `app/verify-email/page.tsx`    | Footer `"مُشغل بواسطة نظام ES"` (L244, L346) — **2 views (verifying + result)**                                                                                                                                           | Read from `useBranding()`                     |
| A6  | `app/login/page-old.tsx`       | Footer `"Powered by ES System"` (L269) — legacy page                                                                                                                                                                      | Read from `useBranding()` or remove if unused |

### 5.4 Files to Modify — Admin Layout and Shells (7 files)

| #   | File                                | Hardcoded Values                                                                                                                                                                     | Changes                                 |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| S1  | `components/layout/sidebar.tsx`     | Logo paths (L86, L94, L211, L219), alt `"Enova Logo"` (L87, L95, L212, L220), name `"منصـــــــة اينوفا"` (L106), `"منصـة اينوفا"` (L231), tagline `"الادارة الذكيــة"` (L109, L234) | Read from `useBranding()`               |
| S2  | `components/layout/app-shell.tsx`   | `"نظام إدارة التذاكر ES"` (L42), `"منصة عربية متعددة المستأجرين"` (L43)                                                                                                              | Read from `useBranding()`               |
| S3  | `app/(admin)/admin-shell.tsx`       | `"نظام إدارة التذاكر ES"` (L124), `"منصة عربية متعددة المستأجرين"` (L125)                                                                                                            | Read from `useBranding()`               |
| S4  | `app/(agent)/agent-shell.tsx`       | `"نظام إدارة التذاكر ES"` (L36), `"منصة عربية متعددة المستأجرين"` (L37)                                                                                                              | Read from `useBranding()`               |
| S5  | `app/(manager)/manager-shell.tsx`   | `"نظام إدارة التذاكر ES"` (L58), `"منصة عربية متعددة المستأجرين"` (L59)                                                                                                              | Read from `useBranding()`               |
| S6  | `app/(customer)/customer-shell.tsx` | `"نظام إدارة التذاكر ES"` (L33), `"منصة عربية متعددة المستأجرين"` (L34)                                                                                                              | Read from `useBranding()`               |
| S7  | `components/auth/user-menu.tsx`     | `"ES System v1.0.0"` (L197)                                                                                                                                                          | Read from `useBranding()` + env version |

### 5.5 Files to Modify — Core/Config (7 files)

| #   | File                                     | Hardcoded Values                                           | Changes                                           |
| --- | ---------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| C1  | `app/layout.tsx`                         | `<meta name="theme-color" content="#3b82f6" />` (L182)     | Dynamic from branding; wrap with BrandingProvider |
| C2  | `app/globals.css`                        | `.ES-gradient` with `#667eea`/`#764ba2` (L122-131)         | Replace with CSS variable references              |
| C3  | `lib/tenant-context.tsx`                 | Fallback `'ES System'` (L212), `'#3b82f6'` (L210)          | Read defaults from branding context               |
| C4  | `lib/design-tokens/customer.ts`          | Primary `#3B82F6` (L18), all hardcoded palettes            | Read primary from branding when available         |
| C5  | `app/api/chat/email-transcript/route.ts` | Hardcoded `#3b82f6` in email HTML                          | Use branding colors/logo                          |
| C6  | `app/api/users/route.ts`                 | `process.env.NEXT_PUBLIC_APP_NAME \|\| 'ES System'` (L212) | Read from branding or keep env fallback           |
| C7  | `app/design-system/page.tsx`             | `"ES Gradient Text"` (L299), `.ES-gradient-text`           | Update to use branding gradient                   |

### 5.6 Files to Modify — Environment Config (3 files)

| #   | File                      | Hardcoded Values                            | Changes                                           |
| --- | ------------------------- | ------------------------------------------- | ------------------------------------------------- |
| E1  | `.env.local`              | `NEXT_PUBLIC_APP_NAME="ES Admin Dashboard"` | Update default; will be overridden by DB branding |
| E2  | `.env.local.example`      | `NEXT_PUBLIC_APP_NAME="ES Admin Dashboard"` | Update example                                    |
| E3  | `.env.production.example` | `NEXT_PUBLIC_APP_NAME="ES Admin Dashboard"` | Update example                                    |

### 5.7 Files to Deprecate/Consolidate

| #   | File                                | Action                             | Reason                                                              |
| --- | ----------------------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| D1  | `components/layout/sidebar-new.tsx` | Remove or merge into `sidebar.tsx` | Uses outdated "نظام ES" name + text-based "AI" icon instead of logo |
| D2  | `app/login/page-old.tsx`            | Remove if unused                   | Legacy login page with hardcoded English "Powered by ES System"     |

---

## 6. Phased Rollout

### Phase 1: Foundation (3-4 days)

1. Create `platform_branding` Supabase migration + seed default row (N12)
2. Create `lib/branding/branding-types.ts` — TypeScript interfaces (N1)
3. Create `BrandingProvider` context — fetches from DB, exposes `useBranding()` (N2, N3)
4. Create CSS variable injector component — dynamic `--primary`, `--brand-gradient-from`, etc. (N4)
5. Create GET/PUT API route for `platform_branding` (N5)
6. Wire BrandingProvider into `app/layout.tsx` (C1)

### Phase 2: Admin Panel + Auth Pages (4-5 days)

**Sidebar and shells (7 files):**

1. Replace hardcoded values in `sidebar.tsx` — name, logo, tagline (S1)
2. Replace hardcoded values in `app-shell.tsx` mobile header (S2)
3. Replace hardcoded values in `admin-shell.tsx` mobile header (S3)
4. Replace hardcoded values in `agent-shell.tsx` mobile header (S4)
5. Replace hardcoded values in `manager-shell.tsx` mobile header (S5)
6. Replace hardcoded values in `customer-shell.tsx` mobile header (S6)
7. Replace hardcoded version string in `user-menu.tsx` (S7)

**Auth pages (6 files):** 8. Replace hardcoded values in `login/page.tsx` — logo, name, tagline, footer (A1) 9. Replace hardcoded values in `forgot-password/page.tsx` — 2 views (A2) 10. Replace hardcoded values in `reset-password/page.tsx` — 3 views (A3) 11. Replace hardcoded values in `register/page.tsx` — 2 views (A4) 12. Replace hardcoded values in `verify-email/page.tsx` — 2 views (A5) 13. Evaluate `login/page-old.tsx` for removal (A6/D2)

**Core config:** 14. Update `globals.css` — replace `.ES-gradient` with CSS variable refs (C2) 15. Update PWA `<meta>` tag to dynamic theme-color (C1) 16. Update `tenant-context.tsx` fallback defaults (C3) 17. Remove or consolidate `sidebar-new.tsx` (D1)

### Phase 3: System Landing Page (3-4 days)

1. Update `landing-navbar.tsx` — name, logo, nav links from branding (L2)
2. Update `hero-section.tsx` — badge, heading, subheading, CTA, trust badges (L3)
3. Update `features-section.tsx` — features array from branding (L4)
4. Update `integration-section.tsx` — heading, description, bullets (L5)
5. Update `about-section.tsx` — heading, content, cards (L6)
6. Update `landing-footer.tsx` — columns, copyright, social links, description (L7)
7. Update `shared-ui.tsx` — gradient colors (L8)
8. Update `app/page.tsx` — wire components to branding context (L1)

### Phase 4: Branding Settings Page (3-4 days)

1. Create branding settings page at `/settings/branding` (N6)
2. Build branding editor form (N7) with sections:
   - Identity editor (name, tagline, AR + EN)
   - Logo management — light/dark upload + preview (N9)
   - Color palette editor with presets (N10)
   - Typography selector (heading + body font)
3. Build system landing page content editor (N11):
   - Hero content (badge, heading, subheading, CTA)
   - Features array editor
   - About content editor
   - Footer columns/links editor
   - Social links editor
   - Nav links editor
4. Build live preview component — sidebar + login + landing mocks (N8)
5. Build footer/legal settings (copyright, privacy URL, terms URL)
6. Add navigation link in admin sidebar under Settings

### Phase 5: Extended Surfaces + Cleanup (2-3 days)

1. Email templates — brand colors/logo in email header/footer (C5)
2. API routes — update user welcome email subject (C6)
3. Design tokens — resolve from branding context (C4)
4. Design system page — update gradient text reference (C7)
5. Environment files — update default APP_NAME values (E1, E2, E3)
6. Fix all remaining hardcoded `#3b82f6` references (~38 files, mostly chart/analytics defaults)
7. Fix inconsistent alt texts across all logo usages

---

## Complete File Inventory Summary

### Totals by Category

| Category                  | Count  | Files  |
| ------------------------- | ------ | ------ |
| **New files to create**   | 12     | N1-N12 |
| **System landing page**   | 8      | L1-L8  |
| **Auth pages**            | 6      | A1-A6  |
| **Admin shells + layout** | 7      | S1-S7  |
| **Core/config**           | 7      | C1-C7  |
| **Environment files**     | 3      | E1-E3  |
| **Deprecate/remove**      | 2      | D1-D2  |
| **TOTAL files affected**  | **45** |        |

### Hardcoded Value Inventory

| Value Type                             | Occurrences | Locations                                                                                                      |
| -------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------- |
| Platform name `"منصة اينوفا"` variants | 12          | Sidebar(2), Login, Forgot-pwd, Reset-pwd(3), Register(2), Landing-navbar, Landing-footer, Integration-section  |
| Tagline `"الادارة الذكية"` variants    | 10          | Sidebar(2), Login, Forgot-pwd, Reset-pwd(3), Register(2)                                                       |
| Footer `"نظام ES"` / `"ES System"`     | 12          | Login, Forgot-pwd(2), Reset-pwd(2), Register, Verify-email(2), Login-old, Landing-footer, User-menu, API-users |
| Logo SVG paths                         | 22          | Sidebar(4), Login(2), Forgot-pwd(2), Reset-pwd(6), Register(4), Landing-navbar(2), Landing-footer(2)           |
| `#3b82f6` hardcoded color              | 38+         | globals.css, tenant-context, design-tokens, email-transcript, layout.tsx, + ~34 chart/analytics files          |
| `#667eea`/`#764ba2` gradient           | 2           | globals.css (.ES-gradient, .ES-gradient-text)                                                                  |
| `NEXT_PUBLIC_APP_NAME`                 | 3           | .env.local, .env.local.example, .env.production.example                                                        |

### Estimated Effort

| Phase                       | Days           | Files                   | Description                             |
| --------------------------- | -------------- | ----------------------- | --------------------------------------- |
| **Phase 1: Foundation**     | 3-4            | 6 new + 1 modify        | DB + context + API + layout wiring      |
| **Phase 2: Admin + Auth**   | 4-5            | 15 modify + 2 deprecate | All shells, all auth pages, core config |
| **Phase 3: System Landing** | 3-4            | 8 modify                | All system landing components           |
| **Phase 4: Settings UI**    | 3-4            | 6 new                   | Branding admin page + editors + preview |
| **Phase 5: Cleanup**        | 2-3            | 7 modify                | Emails, tokens, env, residual refs      |
| **TOTAL**                   | **15-20 days** | **45 files**            | Complete system branding center         |

**Phase 1+2** is the critical path (7-9 days) — establishes the branding center and eliminates all hardcoded references across admin panel and auth pages. **Phase 3** makes the system landing page fully dynamic. **Phase 4** provides the admin UI for self-service management. This resolves 100% of identified gaps.
