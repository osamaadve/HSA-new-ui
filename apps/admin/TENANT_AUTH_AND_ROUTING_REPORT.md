# Tenant Landing Page Auth & Routing — Architecture Report

> Generated: 2026-04-07 | Scope: Tenant isolation — auth, routing, and branding consistency

---

## 1. VISION & EXECUTIVE SUMMARY

### 1.1 The Goal: Each Tenant as Its Own System

The platform hosts multiple tenants, and the goal is for **each tenant to feel like its own standalone system**:

- **Tenant landing page** is the entry point — the front door to the tenant's system
- **Manager, agent, and customer users** authenticate directly from the tenant's landing page (email or phone)
- After login, users are routed to **tenant-scoped pages** — either under `platform.com/{tenantSlug}/...` or `customdomain.com/...`
- The **manager/agent/customer UIs override platform branding** with the tenant landing page's color palette, so users experience **visual consistency** from the landing page through every authenticated page

This is distinct from the **platform landing page** (`/`) which is the marketing site for the platform itself (HSA). The platform has its own branding, its own components, and its own layout — it is NOT a tenant page.

### 1.2 Two Separate Worlds

|                     | Platform (HSA)                                                             | Tenant (e.g. AcmeCorp)                                                                                                                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Landing page**    | `app/page.tsx` — static platform marketing site                            | `app/landing/[tenantSlug]/page.tsx` — dynamic, configurable per tenant                                                                                                                                                                                              |
| **Components**      | `components/landing/landing-navbar.tsx`, `hero-section.tsx`, etc. (static) | `components/landing/sections/LandingHeader.tsx`, dynamic section system (configurable)                                                                                                                                                                              |
| **Branding source** | `platform_branding` DB table → `BrandingProvider` → `BrandingCssInjector`  | `landing_page_configs` table → `generateLandingCssVariables()` → `--lp-*` CSS vars                                                                                                                                                                                  |
| **Provider stack**  | Full: `AuthProvider`, `BrandingProvider`, `TenantProvider`, etc.           | **Inherited from root layout** — `AuthProvider`, `BrandingProvider`, `TenantProvider` are ALL available. `app/landing/layout.tsx` only adds CSS overrides (force light mode, hide admin banners). But landing page components **don't use** any of these providers. |
| **Auth**            | Platform admin login at `/login`                                           | ❌ **Does not exist yet** — tenant users have no landing-page auth flow                                                                                                                                                                                             |
| **URL pattern**     | `platform.com/`                                                            | `platform.com/{tenantSlug}` or `customdomain.com/`                                                                                                                                                                                                                  |

### 1.3 Requirements vs Current State

| #      | Requirement                                                                                                                                                                  | Current State                                                                                                                                                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R1** | Tenant landing page supports **login & signup by email or phone** — this is the entry point for all tenant users (manager, agent, customer)                                  | ❌ No login/signup on tenant landing page. Only a global `/login` page exists with email-only auth. Note: `AuthProvider` IS technically available on landing pages (inherited from root layout) but no landing page component uses it.     |
| **R2** | Tenant-scoped routing: `platform.com/{tenantSlug}/pages` (no custom domain) or `customdomain.com/pages` (custom domain) — each tenant's users stay within tenant-scoped URLs | ⚠️ Partial — Landing pages work at `/{tenantSlug}` and custom domains rewrite to `/landing/{slug}`. But authenticated pages (manager/agent/customer) are **NOT** tenant-scoped — they live at global paths like `/manager-dashboard`       |
| **R3** | Manager/agent/customer UIs inherit tenant **landing page color palette** (not platform branding) for visual consistency from landing page through all authenticated pages    | ❌ Not implemented. All admin UIs use `BrandingCssInjector` which reads **platform-level** branding only. The tenant's landing page palette (`color_primary`, `color_secondary`, `color_accent`) is never propagated to authenticated UIs. |

---

## 2. CURRENT ARCHITECTURE (AS-IS)

### 2.1 App Route Structure

```
app/
├── page.tsx                          ← Platform landing page (root /)
├── landing/
│   ├── layout.tsx                    ← Nested layout (CSS overrides only, providers inherited from root)
│   └── [tenantSlug]/page.tsx         ← Tenant landing page (public)
├── login/page.tsx                    ← Global login (email+password only)
├── register/page.tsx                 ← Invitation-based registration (email only)
├── (admin)/                          ← System admin group (global paths)
├── (manager)/                        ← Manager group (global paths: /manager-dashboard, etc.)
├── (agent)/                          ← Agent group (global paths: /agent-dashboard, etc.)
├── (customer)/                       ← Customer group (global paths: /my-tickets, etc.)
└── api/
    ├── auth/login/route.ts           ← Login API (email+password via Supabase)
    ├── auth/register/route.ts        ← Register API (invitation-based, email only)
    └── public/landing-page/[slug]/   ← Public landing page data API
```

### 2.2 Middleware Flow (`middleware.ts`)

```
Request → Static asset? → SKIP
       → API route? → SKIP
       → /landing/* → SKIP (public)
       → Custom domain?
           → resolve_custom_domain RPC → rewrite to /landing/{slug} (ROOT only)
           → Other paths on custom domain → FALL THROUGH (no tenant routing!)
       → Platform domain?
           → /{slug} single-segment → tenant DB lookup → rewrite to /landing/{slug}
           → Auth checks → role-based RBAC → tenant headers (x-tenant-id, etc.)
```

**Key gap**: Custom domain only rewrites `/` to the landing page. There is **no routing logic** for `customdomain.com/manager-dashboard` or `customdomain.com/login`. These fall through unhandled.

### 2.3 Authentication System

| Component               | File                                 | Mechanism                                                                                                        |
| ----------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| **Login page**          | `app/login/page.tsx`                 | Email + password only. Uses `useBranding()` (platform) + `useTenantBranding()` (tenant from JWT). No phone auth. |
| **Register page**       | `app/register/page.tsx`              | Invitation-based only (code + email). No self-signup. No phone.                                                  |
| **Auth provider**       | `app/providers.tsx` → `AuthProvider` | Calls `/api/auth/login` via fetch (which server-side calls `signInWithPassword()`). No OTP/phone provider.       |
| **Login API**           | `api/auth/login/route.ts`            | `supabase.auth.signInWithPassword({ email, password })`. No phone flow.                                          |
| **Register API**        | `api/auth/register/route.ts`         | Invitation code + email + password. No phone flow.                                                               |
| **Landing page header** | `LandingHeader.tsx`                  | CTA button links to `config.cta_url` — **not a login/signup button**. No auth integration.                       |

### 2.4 Branding/Theming System — Three Separate Layers (The Core Problem)

Currently there are **three independent branding layers** that don't talk to each other:

| Layer                              | Source Table                                                                                    | Injector                                   | CSS Vars                                                                | Scope                        | Used By                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------- |
| **1. Platform branding**           | `platform_branding`                                                                             | `BrandingProvider` → `BrandingCssInjector` | `--primary`, `--secondary`, `--accent`, `--background`, etc. on `:root` | Global — affects ALL pages   | Admin dashboard, manager shell, agent shell, customer shell, login page       |
| **2. Tenant settings branding**    | `tenants.settings.branding` (JSONB: `primaryColor`, `secondaryColor`)                           | `TenantProvider` → `useTenantBranding()`   | None — returned as raw hex values                                       | Per-tenant, but very limited | Login page button color only (`style={{ backgroundColor: primaryColor }}`)    |
| **3. Tenant landing page palette** | `landing_page_configs` (`color_primary`, `color_secondary`, `color_accent`, `color_background`) | `generateLandingCssVariables()`            | `--lp-primary`, `--lp-secondary`, `--lp-accent`, `--lp-bg`, etc.        | Landing page only            | Tenant landing page sections only (CSS overrides in `app/landing/layout.tsx`) |

**The goal (R3)** is to make Layer 3 (tenant landing page palette) override Layer 1 (platform branding) when a user is inside a tenant's authenticated pages. This creates visual continuity: the tenant's landing page colors carry through to the manager/agent/customer dashboards.

### 2.5 Component Tree Distinction — Platform vs Tenant

The **platform landing page** and **tenant landing pages** use different component trees and styling systems, but **share the same provider stack** from the root layout:

```
PLATFORM LANDING PAGE (app/page.tsx)
├── Inherits: app/layout.tsx (full Providers stack)
│   ├── BrandingProvider (platform_branding table)
│   ├── BrandingCssInjector (sets :root CSS vars from platform)
│   ├── AuthProvider (Supabase auth)
│   ├── TenantProvider
│   └── ThemeProvider (next-themes)
├── Components: components/landing/
│   ├── landing-navbar.tsx          (static platform nav)
│   ├── hero-section.tsx            (static platform hero)
│   ├── features-section.tsx        (static platform features)
│   ├── about-section.tsx
│   └── landing-footer.tsx
└── Branding: Platform colors via BrandingCssInjector

TENANT LANDING PAGE (app/landing/[tenantSlug]/page.tsx)
├── Inherits: app/layout.tsx → app/landing/layout.tsx (NESTED, not replaced)
│   ├── ✅ AuthProvider          — AVAILABLE (from root layout) but NOT USED
│   ├── ✅ BrandingProvider      — AVAILABLE (from root layout) but NOT USED
│   ├── ✅ BrandingCssInjector   — AVAILABLE (from root layout) but OVERRIDDEN by CSS
│   ├── ✅ TenantProvider        — AVAILABLE (from root layout) but NOT USED
│   └── landing/layout.tsx ONLY adds:
│       ├── CSS: Forces light mode (!important overrides)
│       ├── CSS: Hides admin banners (display: none)
│       └── CSS: Sets --lp-* font families
├── Components: components/landing/sections/
│   ├── LandingHeader.tsx           (dynamic, configurable per tenant)
│   ├── HeroSection.tsx             (dynamic content from DB)
│   ├── FeaturesSection.tsx         (dynamic)
│   ├── ContactSection.tsx          (dynamic)
│   ├── ... (11 section types, all dynamic)
│   └── LandingFooter.tsx
├── Branding: generateLandingCssVariables() → --lp-* CSS vars
│   Source: landing_page_configs (color_primary, color_secondary, etc.)
│   Note: BrandingCssInjector also runs but its :root vars are overridden
│         by the landing page's own --lp-* vars and !important CSS
└── Data: Fetched via /api/public/landing-page/[slug]
```

**Key insight**: Tenant landing pages DO have access to `AuthProvider`, `BrandingProvider`, and `TenantProvider` via the root layout. No landing page component currently uses them, but **no bridging is needed for R1** — we can directly use `useAuth()` in new landing page auth components.

### 2.6 Tenant Database Schema

```sql
-- tenants table (key fields for this feature)
tenants.id                            -- UUID
tenants.subdomain                     -- unique, e.g. 'acmecorp'
tenants.custom_domain                 -- nullable, e.g. 'support.acme.com'
tenants.custom_domain_verified        -- boolean
tenants.settings                      -- JSONB (branding.primaryColor, etc.)
tenants.features                      -- JSONB (custom_domain: boolean, etc.)

-- landing_page_configs (key color fields)
landing_page_configs.tenant_id
landing_page_configs.color_primary    -- '#7038BE'
landing_page_configs.color_secondary  -- '#42C4BE'
landing_page_configs.color_accent     -- '#4F5BD5'
landing_page_configs.color_background -- '#FAFAFA'
landing_page_configs.status           -- 'draft' | 'published'

-- tenant_schema.users (per-tenant)
{schema}.users.auth_user_id
{schema}.users.email
{schema}.users.role                   -- 'support_manager' | 'support_agent' | 'customer'

-- user_tenant_mapping (public schema)
user_tenant_mapping.user_id           -- auth.users.id
user_tenant_mapping.tenant_id
user_tenant_mapping.role
user_tenant_mapping.is_active
```

---

## 3. GAP ANALYSIS

### 3.1 R1 — Login/Signup on Tenant Landing Page (Email or Phone)

| Gap                                        | Severity | Details                                                                                                                                                                                                      |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **No login/signup UI on landing page**     | HIGH     | Landing page header has a CTA button that links to an arbitrary URL. No login/signup modal, form, or page integration.                                                                                       |
| **No phone authentication**                | HIGH     | Supabase supports phone auth (OTP) but it's not wired anywhere. Login API, auth provider, and login page all use email+password exclusively.                                                                 |
| **No tenant-scoped login**                 | HIGH     | The global `/login` page doesn't know which tenant the user is logging into unless they already have a JWT with `tenant_id`. A user arriving from a tenant landing page has no tenant context.               |
| **No self-signup for customers**           | MEDIUM   | Registration is invitation-only. There's no public self-signup flow for customers to create accounts from a tenant's landing page.                                                                           |
| **Landing page components don't use auth** | LOW      | `AuthProvider` IS available on landing pages (inherited from root layout), but no landing page component currently calls `useAuth()`. New auth components can use it directly — no provider bridging needed. |

### 3.2 R2 — Tenant-Scoped Routing

| Gap                                                                 | Severity | Details                                                                                                                                                                                                    |
| ------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No path-based tenant scoping for authenticated pages**            | HIGH     | All manager/agent/customer routes are global: `/manager-dashboard`, `/agent-dashboard`, `/my-tickets`. The requirement asks for `/{tenantSlug}/manager-dashboard` or `customdomain.com/manager-dashboard`. |
| **Custom domain only handles root path**                            | HIGH     | `middleware.ts` line 216: condition checks `pathname === '/'` or `pathname === ''` or `pathname.startsWith('/landing')` — only landing page is rewritten. All other paths on custom domains are unhandled. |
| **No tenant context injection for custom domain non-landing paths** | HIGH     | When a user navigates to `customdomain.com/manager-dashboard`, middleware doesn't inject `x-tenant-id` headers because it falls through the custom domain block.                                           |
| **Route config has no tenant prefix support**                       | MEDIUM   | `route-config.ts` defines paths like `/manager-dashboard`. No support for `/{tenantSlug}/manager-dashboard`.                                                                                               |
| **Next.js route groups don't support dynamic tenant prefix**        | MEDIUM   | Route groups `(manager)`, `(agent)`, `(customer)` use parenthesized directory names (layout groups). Adding `[tenantSlug]` prefix requires restructuring.                                                  |

### 3.3 R3 — Tenant Palette Override for Admin UIs

| Gap                                                                  | Severity | Details                                                                                                                                                                                                     |
| -------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BrandingCssInjector reads platform branding, not tenant palette**  | HIGH     | `branding-css-injector.tsx` reads from `BrandingProvider` context (which fetches `/api/admin/branding` — platform table) and sets `:root` CSS vars. Tenant landing page colors are never consulted.         |
| **TenantProvider has limited branding**                              | MEDIUM   | `tenant-context.tsx` → `useTenantBranding()` only returns `primaryColor` and `secondaryColor` from `tenants.settings.branding`. The full landing page palette (accent, background, fonts) is not available. |
| **No bridge between landing_page_configs colors and admin CSS vars** | HIGH     | The 4-color palette (primary, secondary, accent, background) in `landing_page_configs` is not fetched or applied in manager/agent/customer layouts.                                                         |
| **Shell components use platform branding**                           | MEDIUM   | `manager-shell.tsx`, `agent-shell.tsx`, `customer-shell.tsx` all use `useBranding()` (platform). They don't read tenant-specific colors.                                                                    |

---

## 4. IMPLEMENTATION PLAN

### Phase 1: Tenant-Scoped Auth on Landing Page

#### 1.1 Add Auth Config to Landing Page

- **DB**: Add `auth_settings` JSONB column to `landing_page_configs`:
  ```sql
  ALTER TABLE landing_page_configs ADD COLUMN auth_settings JSONB DEFAULT '{
    "allow_login": true,
    "allow_signup": false,
    "login_methods": ["email"],
    "phone_country_codes": ["+966", "+967", "+971"],
    "signup_requires_approval": false,
    "redirect_after_login": "auto"
  }';
  ```
- **Types**: Update `LandingPageConfig` in `lib/types/landing-page.ts`
- **Admin editor**: Add auth settings section in tenant landing page editor

#### 1.2 Create Tenant Auth Components

- **New**: `components/landing/sections/LandingAuthModal.tsx` — Modal with login/signup tabs
- **New**: `components/landing/sections/PhoneOtpForm.tsx` — Phone number input + OTP verification
- **New**: `components/landing/sections/EmailLoginForm.tsx` — Email + password login form
- **New**: `components/landing/sections/EmailSignupForm.tsx` — Customer self-signup form
- **Modify**: `LandingHeader.tsx` — Add Login/Signup buttons that trigger the auth modal

#### 1.3 Create Tenant Auth API Routes

- **New**: `api/public/auth/tenant-login/route.ts` — Tenant-scoped login (email or phone)
- **New**: `api/public/auth/tenant-signup/route.ts` — Customer self-signup for a specific tenant
- **New**: `api/public/auth/phone-otp/route.ts` — Send OTP to phone number
- **New**: `api/public/auth/verify-otp/route.ts` — Verify phone OTP
- **Modify**: Supabase project settings — Enable phone auth provider

#### 1.4 Supabase Phone Auth Setup

- Enable Phone provider in Supabase Dashboard → Authentication → Providers
- Configure SMS provider (Twilio/MessageBird/etc.)
- Add `phone` field to tenant schema users table:
  ```sql
  ALTER TABLE {schema}.users ADD COLUMN phone VARCHAR(20);
  CREATE INDEX idx_users_phone ON {schema}.users (phone);
  ```

### Phase 2: Tenant-Scoped URL Routing

#### 2.1 Strategy Choice

**Recommended approach**: **Hybrid path-prefix + custom domain rewriting in middleware**.

- **Platform domain**: `platform.com/{tenantSlug}/login`, `platform.com/{tenantSlug}/manager-dashboard`
- **Custom domain**: `customdomain.com/login`, `customdomain.com/manager-dashboard` (middleware resolves tenant from hostname)

This avoids restructuring Next.js route groups. Middleware rewrites `/{tenantSlug}/manager-dashboard` → `/manager-dashboard` and injects tenant context headers.

#### 2.2 Middleware Changes (`middleware.ts`)

```
BEFORE: /{tenantSlug} → rewrite to /landing/{tenantSlug}
AFTER:
  /{tenantSlug}          → rewrite to /landing/{tenantSlug}  (landing page)
  /{tenantSlug}/login    → rewrite to /login + inject x-tenant-slug header
  /{tenantSlug}/signup   → rewrite to /register + inject x-tenant-slug header
  /{tenantSlug}/*        → rewrite to /* + inject x-tenant-id/x-tenant-slug headers

  Custom domain:
    /                    → rewrite to /landing/{slug}   (existing)
    /login               → pass through + inject x-tenant-slug
    /manager-dashboard   → pass through + inject x-tenant-id headers
    /*                   → pass through + inject tenant context
```

Key changes:

- **New function**: `isTenantScopedPath(pathname)` — Detects `/{tenantSlug}/{subpath}` patterns
- **Custom domain block**: Extend to handle ALL paths, not just `/` and `/landing`
- **Tenant context injection**: For both path-based and custom domain requests

#### 2.3 New Files & Modifications

| File                       | Change                                                         |
| -------------------------- | -------------------------------------------------------------- |
| `middleware.ts`            | Major rewrite of routing logic (see §2.2)                      |
| `lib/auth/route-config.ts` | Add tenant-prefixed path variants; update `knownRoutePrefixes` |
| `app/login/page.tsx`       | Read tenant slug from URL/header; show tenant branding         |
| `app/register/page.tsx`    | Support tenant-scoped self-signup (not just invitation)        |
| All shell components       | Read tenant slug from URL and generate tenant-prefixed links   |
| `lib/navigation.tsx`       | Generate tenant-prefixed nav links                             |

### Phase 3: Tenant Palette Override for Admin UIs

#### 3.1 Fetch Tenant Landing Page Palette

- **New**: `lib/tenant-branding-override.tsx` — `TenantBrandingOverrideProvider` component
  - On mount, fetches tenant's landing page colors from API or cache
  - Overrides `:root` CSS vars (`--primary`, `--secondary`, `--accent`) with tenant palette
  - Falls back to platform branding if tenant has no landing page config
- **New**: `api/tenant/branding-palette/route.ts` — Returns the tenant's landing page color palette for authenticated users

#### 3.2 Integration Points

| File                                     | Change                                                         |
| ---------------------------------------- | -------------------------------------------------------------- |
| `app/layout.tsx`                         | Add `TenantBrandingOverrideProvider` after `BrandingProvider`  |
| `lib/branding/branding-css-injector.tsx` | Check for tenant override before applying platform colors      |
| `app/(manager)/manager-shell.tsx`        | Use tenant palette for sidebar accent, header badge color      |
| `app/(agent)/agent-shell.tsx`            | Same as manager                                                |
| `app/(customer)/customer-shell.tsx`      | Same as manager                                                |
| `lib/tenant-context.tsx`                 | Extend `TenantData.settings` to include `landing_page_palette` |

#### 3.3 CSS Variable Override Strategy

```
Priority (highest wins):
  1. Tenant landing page palette  (color_primary, color_secondary, color_accent, color_background)
  2. Tenant settings branding     (tenants.settings.branding.primaryColor)
  3. Platform branding             (platform_branding table)
```

The `TenantBrandingOverrideProvider` applies tenant colors by setting CSS custom properties on `:root` AFTER the platform `BrandingCssInjector` runs. This is a clean override approach.

---

## 5. FILES INVENTORY — ALL TOUCHED FILES

### New Files to Create

| File                                                  | Purpose                            |
| ----------------------------------------------------- | ---------------------------------- |
| `components/landing/sections/LandingAuthModal.tsx`    | Login/signup modal on landing page |
| `components/landing/sections/PhoneOtpForm.tsx`        | Phone number + OTP form            |
| `components/landing/sections/EmailLoginForm.tsx`      | Email login form for landing page  |
| `components/landing/sections/EmailSignupForm.tsx`     | Customer self-signup form          |
| `app/api/public/auth/tenant-login/route.ts`           | Tenant-scoped login API            |
| `app/api/public/auth/tenant-signup/route.ts`          | Tenant-scoped signup API           |
| `app/api/public/auth/phone-otp/route.ts`              | Send OTP                           |
| `app/api/public/auth/verify-otp/route.ts`             | Verify OTP                         |
| `app/api/tenant/branding-palette/route.ts`            | Tenant palette API for admin UIs   |
| `lib/tenant-branding-override.tsx`                    | Tenant color override provider     |
| `supabase/migrations/YYYYMMDD_add_auth_settings.sql`  | DB migration for auth_settings     |
| `supabase/migrations/YYYYMMDD_add_phone_to_users.sql` | DB migration for phone column      |

### Existing Files to Modify

| File                                            | Change Summary                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `middleware.ts`                                 | Extend custom domain + path-prefix tenant routing                                        |
| `lib/auth/route-config.ts`                      | Add tenant-prefixed path support                                                         |
| `lib/types/landing-page.ts`                     | Add `AuthSettings` type + update `LandingPageConfig`                                     |
| `lib/tenant-context.tsx`                        | Extend with landing page palette data                                                    |
| `lib/branding/branding-css-injector.tsx`        | Support tenant palette override                                                          |
| `components/landing/sections/LandingHeader.tsx` | Add login/signup buttons                                                                 |
| `components/landing/sections/types.ts`          | Update header props for auth                                                             |
| `app/landing/[tenantSlug]/page.tsx`             | Pass auth settings to header                                                             |
| `app/landing/layout.tsx`                        | No provider changes needed (already inherited). May need CSS adjustments for auth modal. |
| `app/layout.tsx`                                | Add `TenantBrandingOverrideProvider`                                                     |
| `app/login/page.tsx`                            | Tenant-aware login (read slug, show tenant brand)                                        |
| `app/register/page.tsx`                         | Support self-signup flow (not just invitation)                                           |
| `app/providers.tsx`                             | Add phone auth support to `signIn()`                                                     |
| `app/(manager)/manager-shell.tsx`               | Use tenant palette colors                                                                |
| `app/(agent)/agent-shell.tsx`                   | Use tenant palette colors                                                                |
| `app/(customer)/customer-shell.tsx`             | Use tenant palette colors                                                                |
| `app/api/auth/login/route.ts`                   | Add phone+OTP authentication path                                                        |
| `app/api/auth/register/route.ts`                | Add self-signup path (no invitation required)                                            |
| `app/api/public/landing-page/[slug]/route.ts`   | Include `auth_settings` in response                                                      |
| Tenant landing page editor components           | Add auth settings UI panel                                                               |

---

## 6. DATA FLOW DIAGRAMS

### 6.1 Tenant Login from Landing Page (Email)

```
User visits platform.com/acmecorp
  → middleware rewrites to /landing/acmecorp
  → Landing page loads → LandingHeader shows "Login" button
  → User clicks Login → LandingAuthModal opens
  → User enters email + password
  → POST /api/public/auth/tenant-login { email, password, tenantSlug: 'acmecorp' }
  → API resolves tenant_id from slug
  → supabase.auth.signInWithPassword()
  → Verify user belongs to tenant (user_tenant_mapping)
  → Set JWT app_metadata { tenant_id, schema_name, tenant_role }
  → Return session
  → Client sets session → redirect to /{tenantSlug}/manager-dashboard (based on role)
```

### 6.2 Tenant Login from Landing Page (Phone OTP)

```
User visits customdomain.com
  → middleware resolves custom domain → rewrite to /landing/acmecorp
  → Landing page loads → User clicks Login → selects "Phone" tab
  → User enters phone number (+966xxxxxxxx)
  → POST /api/public/auth/phone-otp { phone, tenantSlug: 'acmecorp' }
  → API verifies phone belongs to a user in this tenant
  → supabase.auth.signInWithOtp({ phone })
  → User receives SMS → enters OTP
  → POST /api/public/auth/verify-otp { phone, otp, tenantSlug: 'acmecorp' }
  → supabase.auth.verifyOtp({ phone, token, type: 'sms' })
  → Set JWT app_metadata
  → Return session → redirect to /manager-dashboard (custom domain, no slug prefix)
```

### 6.3 Tenant-Scoped Routing (Platform Domain)

```
Authenticated user on platform.com/acmecorp/manager-dashboard
  → middleware detects /{tenantSlug}/{subpath} pattern
  → DB lookup: tenants.subdomain = 'acmecorp' → gets tenant_id
  → Verify user's JWT tenant_id matches
  → Rewrite: /acmecorp/manager-dashboard → /manager-dashboard
  → Inject headers: x-tenant-id, x-tenant-slug, x-tenant-schema
  → Next.js renders (manager)/manager-dashboard with tenant context
```

### 6.4 Tenant-Scoped Routing (Custom Domain)

```
Authenticated user on customdomain.com/manager-dashboard
  → middleware detects custom domain (not platform domain)
  → resolve_custom_domain RPC → gets tenant_id, tenant_subdomain, tenant_name, domain_verified
  → (Middleware currently only reads tenant_subdomain for landing rewrite — tenant_id is available but unused for non-landing paths)
  → Inject headers: x-tenant-id, x-tenant-slug, x-custom-domain
  → Pass through to /manager-dashboard (no rewrite needed)
  → Next.js renders (manager)/manager-dashboard with tenant context
```

### 6.5 Tenant Palette Override

```
Manager logs in → navigates to /acmecorp/manager-dashboard
  → app/layout.tsx renders BrandingProvider (platform colors)
  → BrandingCssInjector sets :root CSS vars (platform primary, secondary, etc.)
  → TenantBrandingOverrideProvider detects tenant context
  → Fetches tenant landing page palette (color_primary, color_secondary, etc.)
  → Overrides :root CSS vars with tenant palette
  → All shadcn/Tailwind components automatically pick up tenant colors
  → Sidebar, buttons, badges, etc. now use tenant's chosen palette
```

---

## 7. ADDITIONAL CONTEXT FOR IMPLEMENTATION

### 7.1 Security Infrastructure (Required for New Auth APIs)

New tenant auth APIs must integrate with the existing security stack:

| Component             | File                              | What It Does                                                                                                          | Impact on New APIs                                                                                                                      |
| --------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **`withSecurity()`**  | `lib/security/api-helpers.ts`     | Combines rate limiting + CSRF into a single wrapper. All existing auth APIs use it.                                   | New tenant login/signup APIs should use `withSecurity()` with appropriate limits.                                                       |
| **`CSRFProvider`**    | `lib/security/csrf-provider.tsx`  | Fetches token from `/api/auth/csrf` on mount, provides via `useCSRF()` hook. `AuthProvider` reads it for login calls. | Available on landing pages (inherited from root layout via `Providers`). New landing page auth components can use `useCSRF()` directly. |
| **Account lockout**   | `lib/security/account-lockout.ts` | `checkAccountLockout()`, `recordLoginAttempt()`, `getRemainingAttempts()`. Login API checks before auth attempt.      | New tenant login API should also check lockout status per email.                                                                        |
| **`sanitizeInput()`** | `lib/security/api-helpers.ts`     | XSS prevention for user input.                                                                                        | Use for email/phone input in new APIs.                                                                                                  |

**Key decision for new APIs**: Existing login API uses `withSecurity({ rateLimit: { limit: 5, windowMs: 15*60*1000 }, csrf: true })` — 5 attempts per 15 min per IP. Tenant login APIs should match or be stricter.

### 7.2 Navigation System (Must Be Tenant-Aware for R2)

`lib/navigation.tsx` defines **hardcoded global paths** for sidebar navigation:

```
systemAdminNavigation:    /dashboard, /tenants, /global-users, /system-admins, /templates, /analytics, ...
supportManagerNavigation: /manager-dashboard, /manager-tickets, /manager-ai-conversations, /manager-customers, /manager-broadcasts, /manager-team, /manager-services, /manager-products, ...
supportAgentNavigation:   /agent-dashboard, /agent-queue, /agent-tickets, /agent-ai-conversations
customerNavigation:       /my-tickets, /my-tickets/new, /my-profile
```

**For R2**: All these paths need a tenant-aware wrapper. Two approaches:

1. **Middleware rewrite** (recommended): Keep paths as-is in `navigation.tsx`, but shell components prepend `/{tenantSlug}/` when generating `<Link>` hrefs. Middleware strips the prefix before Next.js routing.
2. **Dynamic navigation**: `getNavigationForRole(role)` becomes `getNavigationForRole(role, tenantSlug?)` and returns prefixed paths.

Shell components (`manager-shell.tsx`, `agent-shell.tsx`, `customer-shell.tsx`) use `AppSidebar` which reads from these navigation arrays. The `AppSidebar` component would need to prefix links with tenant slug.

### 7.3 Landing Page Editor (Where to Add Auth Settings UI)

The admin landing page editor lives in `components/tenants/tabs/landing-page/` with **18 editor components**:

| Editor                       | Purpose                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `header-settings.tsx`        | Header style, layout, CTA toggle, nav items, social links |
| `branding-section.tsx`       | Logo, color palette (primary/secondary/accent/background) |
| `theme-settings.tsx`         | Fonts, dark mode, spacing, border radius                  |
| `cta-configuration.tsx`      | CTA button text, URL, enabled toggle                      |
| `section-builder.tsx`        | Drag-and-drop section ordering                            |
| `footer-settings.tsx`        | Footer content and links                                  |
| `seo-settings.tsx`           | Title, description, OG tags                               |
| `custom-domain-settings.tsx` | Custom domain configuration                               |
| ...                          | 10 more editors for section content                       |

**Pattern**: All editors accept `form: UseFormReturn<Partial<LandingPageConfig>>` + `onUpdate: () => void`.

**For R1**: A new `auth-settings.tsx` editor should be created following the same pattern. It would configure `auth_settings` (login methods, signup toggle, phone country codes, etc.) within the landing page config form.

### 7.4 Supabase RPC Functions (Server-Side Logic)

The following RPC functions are called by the existing system and relevant for implementation:

| RPC Function                    | Called By                        | Purpose                                                                                                                  |
| ------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `resolve_custom_domain`         | `middleware.ts`                  | Maps hostname → tenant record. Returns `tenant_id`, `tenant_subdomain`, `tenant_name`, `domain_verified`.                |
| `get_published_landing_page`    | `api/public/landing-page/[slug]` | Returns published landing page config + sections for a tenant slug.                                                      |
| `create_persistent_session`     | `api/auth/login`                 | Creates server-side session record with expiry.                                                                          |
| `validate_invitation_code`      | `api/auth/register`              | Validates invitation code + email match.                                                                                 |
| `complete_invited_registration` | `api/auth/register`              | Creates tenant user from invitation, returns `success`, `tenant_id`, `tenant_user_id`, `role`, `schema_name`, `message`. |
| `create_tenant_user`            | `api/auth/register` (direct)     | Creates user in tenant schema with role.                                                                                 |
| `get_system_admin_by_auth_user` | `api/auth/login`                 | Fetches admin record for system admin login.                                                                             |
| `create_admin_session`          | `api/auth/login`                 | Creates admin-specific session.                                                                                          |

| function_name                 | ddl_to_run                                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| complete_invited_registration | CREATE OR REPLACE FUNCTION public.complete_invited_registration(invitation_code_param text, user_id_param uuid, email_param text, name_param text) |

RETURNS TABLE(success boolean, tenant_id uuid, tenant_user_id uuid, role text, schema_name text, message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
invitation_record RECORD;
validation_result RECORD;
new_mapping_id UUID;
BEGIN
-- Validate invitation first
SELECT \* INTO validation_result
FROM validate_invitation_code(invitation_code_param, email_param);

    IF NOT validation_result.is_valid THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, validation_result.message;
        RETURN;
    END IF;

    -- Get full invitation details
    SELECT * INTO invitation_record
    FROM public.tenant_invitations
    WHERE invitation_code = invitation_code_param;

    -- Create user-tenant mapping
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active
    ) VALUES (
        user_id_param,
        invitation_record.tenant_id,
        invitation_record.role,
        true
    )
    RETURNING id INTO new_mapping_id;

    -- Mark invitation as used
    UPDATE public.tenant_invitations
    SET
        used_at = NOW(),
        used_by = user_id_param
    WHERE invitation_code = invitation_code_param;

    -- Get schema name from tenant
    RETURN QUERY
    SELECT
        true,
        invitation_record.tenant_id,
        new_mapping_id,
        invitation_record.role,
        t.schema_name,
        'Registration completed successfully'::TEXT
    FROM public.tenants t
    WHERE t.id = invitation_record.tenant_id;

END;
$function$
; |
| create_admin_session | CREATE OR REPLACE FUNCTION public.create_admin_session(session_id_param character varying, user_id_param uuid, admin_id_param uuid, device_info_param jsonb DEFAULT '{}'::jsonb, ip_address_param inet DEFAULT NULL::inet, user_agent_param text DEFAULT NULL::text, expires_in_hours_param integer DEFAULT 24)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_expires_at TIMESTAMPTZ;
BEGIN
v_expires_at := NOW() + (expires_in_hours_param || ' hours')::INTERVAL;

    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        admin_id,
        is_admin_session,
        tenant_id,
        tenant_role,
        schema_name,
        device_info,
        ip_address,
        user_agent,
        expires_at,
        is_active
    ) VALUES (
        session_id_param,
        user_id_param,
        admin_id_param,
        true,
        NULL,  -- No tenant for admin sessions
        'system_admin',
        'public',
        device_info_param,
        ip_address_param,
        user_agent_param,
        v_expires_at,
        true
    )
    RETURNING id INTO v_session_id;

    RETURN v_session_id;

END;
$function$
; |
| create_persistent_session | CREATE OR REPLACE FUNCTION public.create_persistent_session(session_id_param text, user_id_param uuid, tenant_id_param uuid, device_info_param jsonb DEFAULT '{}'::jsonb, ip_address_param inet DEFAULT NULL::inet, expires_in_hours_param integer DEFAULT 24)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
new_session_id UUID;
user_mapping RECORD;
BEGIN
-- Get user's tenant mapping to populate role and schema_name
SELECT
utm.role,
t.schema_name
INTO user_mapping
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON t.id = utm.tenant_id
WHERE utm.user_id = user_id_param
AND utm.tenant_id = tenant_id_param
AND utm.is_active = true
LIMIT 1;

    -- Create session with full tenant context
    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        tenant_id,
        tenant_role,
        schema_name,
        device_info,
        ip_address,
        user_agent,
        last_activity,
        expires_at,
        is_active
    ) VALUES (
        session_id_param,
        user_id_param,
        tenant_id_param,
        COALESCE(user_mapping.role, 'customer'),
        COALESCE(user_mapping.schema_name, 'tenant_default'),
        device_info_param,
        ip_address_param,
        device_info_param->>'userAgent',
        NOW(),
        NOW() + (expires_in_hours_param || ' hours')::INTERVAL,
        true
    )
    RETURNING id INTO new_session_id;

    RETURN new_session_id;

END;
$function$
; |
| create_tenant_user | CREATE OR REPLACE FUNCTION public.create_tenant_user(p_tenant_id uuid, p_user_data jsonb, p_creator_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_user_id UUID;
v_email VARCHAR;
v_name VARCHAR;
v_role VARCHAR;
v_team_id UUID;
v_result JSONB;
BEGIN
-- Get schema name for tenant
SELECT schema_name INTO v_schema_name
FROM public.tenants
WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Extract and validate data
    v_email := TRIM(LOWER(p_user_data->>'email'));
    v_name := TRIM(p_user_data->>'name');
    v_role := COALESCE(p_user_data->>'role', 'customer');
    v_team_id := (p_user_data->>'team_id')::UUID;

    -- Validate email
    IF v_email IS NULL OR v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$' THEN
        RAISE EXCEPTION 'Invalid email address: %', v_email;
    END IF;

    -- Validate name
    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Name must be at least 2 characters long';
    END IF;

    -- Validate role
    IF v_role NOT IN ('customer', 'support_agent', 'support_manager', 'system_admin') THEN
        RAISE EXCEPTION 'Invalid role: %', v_role;
    END IF;

    -- Check for duplicate email
    EXECUTE format('
        SELECT id FROM %I.users WHERE LOWER(email) = LOWER($1)
    ', v_schema_name) INTO v_user_id USING v_email;

    IF v_user_id IS NOT NULL THEN
        RAISE EXCEPTION 'Email already exists: %', v_email;
    END IF;

    -- Insert user
    EXECUTE format('
        INSERT INTO %I.users (
            email, name, role, team_id, status,
            avatar_url, phone, settings,
            created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, ''active'', $5, $6, $7, NOW(), NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''email'', email,
            ''name'', name,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''avatar_url'', avatar_url,
            ''phone'', phone,
            ''created_at'', created_at
        )
    ', v_schema_name)
    INTO v_result
    USING
        v_email,
        v_name,
        v_role,
        v_team_id,
        p_user_data->>'avatar_url',
        p_user_data->>'phone',
        COALESCE(p_user_data->'settings', '{}'::JSONB);

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_creator_id,
        'CREATE_USER',
        'users',
        (v_result->>'id')::UUID,
        jsonb_build_object(
            'email', v_email,
            'name', v_name,
            'role', v_role
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

END;
$function$
; |
| get_published_landing_page | CREATE OR REPLACE FUNCTION public.get_published_landing_page(p_tenant_subdomain text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_tenant RECORD;
v_config JSONB;
v_sections JSONB;
v_config_id UUID;
BEGIN
-- Step 1: Resolve subdomain → tenant
SELECT id, name, subdomain, custom_domain INTO v_tenant
FROM public.tenants
WHERE subdomain = p_tenant_subdomain
AND status = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;

    -- Step 2: Get published config ID
    SELECT id INTO v_config_id
    FROM public.landing_page_configs
    WHERE tenant_id = v_tenant.id
      AND status = 'published';

    -- No published config → return NULL
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Step 3: Get config with ALL columns via to_jsonb() + tenant info + custom domain
    SELECT to_jsonb(c) || jsonb_build_object(
        'tenant_name', v_tenant.name,
        'tenant_subdomain', v_tenant.subdomain,
        'tenant_custom_domain', v_tenant.custom_domain
    ) INTO v_config
    FROM public.landing_page_configs c
    WHERE c.id = v_config_id;

    -- Step 4: Get visible sections only
    SELECT COALESCE(jsonb_agg(
        to_jsonb(s) ORDER BY s.display_order
    ), '[]'::jsonb) INTO v_sections
    FROM public.landing_page_sections s
    WHERE s.config_id = v_config_id
      AND s.is_visible = TRUE;

    -- Return combined result
    RETURN jsonb_build_object(
        'config', v_config,
        'sections', v_sections
    );

END;
$function$
; |
| get_system_admin_by_auth_user | CREATE OR REPLACE FUNCTION public.get_system_admin_by_auth_user(auth_user_id_param uuid)
RETURNS TABLE(id uuid, auth_user_id uuid, full_name character varying, email character varying, admin_level character varying, permissions jsonb, is_active boolean, status character varying, last_login timestamp with time zone, login_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
RETURN QUERY
SELECT
sa.id,
sa.auth_user_id,
sa.full_name,
sa.email,
sa.admin_level,
sa.permissions,
sa.is_active,
sa.status,
sa.last_login,
sa.login_count
FROM public.system_admins sa
WHERE sa.auth_user_id = auth_user_id_param
AND sa.deleted_at IS NULL
AND sa.is_active = true;
END;
$function$
; |
| resolve_custom_domain | CREATE OR REPLACE FUNCTION public.resolve_custom_domain(p_domain text)
RETURNS TABLE(tenant_id uuid, tenant_subdomain text, tenant_name text, domain_verified boolean)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
RETURN QUERY
SELECT
t.id,
t.subdomain,
t.name,
t.custom_domain_verified
FROM public.tenants t
WHERE t.custom_domain = p_domain
AND t.status = 'active'
AND t.custom_domain_verified = TRUE
LIMIT 1;
END;
$function$
; |
| validate_invitation_code | CREATE OR REPLACE FUNCTION public.validate_invitation_code(invitation_code_param text, email_param text)
RETURNS TABLE(is_valid boolean, tenant_id uuid, tenant_name text, role text, expires_at timestamp with time zone, message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
invitation_record RECORD;
BEGIN
SELECT
ti.id,
ti.tenant_id,
t.name as tenant_name,
ti.role,
ti.email,
ti.expires_at,
ti.used_at
INTO invitation_record
FROM public.tenant_invitations ti
JOIN public.tenants t ON t.id = ti.tenant_id
WHERE ti.invitation_code = invitation_code_param;

    -- Check if invitation exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, 'Invalid invitation code'::TEXT;
        RETURN;
    END IF;

    -- Check if already used
    IF invitation_record.used_at IS NOT NULL THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation has already been used'::TEXT;
        RETURN;
    END IF;

    -- Check if expired
    IF invitation_record.expires_at < NOW() THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation has expired'::TEXT;
        RETURN;
    END IF;

    -- Check if email matches
    IF LOWER(invitation_record.email) != LOWER(email_param) THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Email does not match invitation'::TEXT;
        RETURN;
    END IF;

    -- All checks passed
    RETURN QUERY SELECT true, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation is valid'::TEXT;

END;
$function$
; |

**New RPCs likely needed**:

- `get_tenant_auth_settings(p_tenant_subdomain)` — Returns auth config for a tenant's landing page (login methods, signup enabled, etc.)
- `create_customer_self_signup(p_tenant_subdomain, p_email, p_name, p_phone?)` — Customer self-registration without invitation
- `get_tenant_palette_for_user(p_tenant_id)` — Returns landing page color palette for branding override (R3)

### 7.5 Post-Login Redirect Logic (Must Become Tenant-Aware)

Current redirect flow after successful login:

1. `AuthProvider.signIn()` in `providers.tsx` calls `/api/auth/login`, gets back `{ user: { role } }`
2. `login/page.tsx` calls `getDefaultPathForRole(role)` from `route-config.ts`:
   - `system_admin` → `/dashboard`
   - `support_manager` → `/manager-dashboard`
   - `support_agent` → `/agent-dashboard`
   - `customer` → `/my-tickets`
3. `router.push(redirectPath)` navigates to the global path

**For R2**: After tenant-scoped login, redirect must include tenant slug:

- Platform domain: `router.push(`/${tenantSlug}${getDefaultPathForRole(role)}`)`
- Custom domain: `router.push(getDefaultPathForRole(role))` (no prefix needed)

The login page/auth modal needs to know:

- Which tenant the user logged into (from `tenantSlug` prop or URL)
- Whether they're on a custom domain (from `x-custom-domain` header or URL check)

---

## 8. RISK ASSESSMENT

| Risk                                               | Impact | Mitigation                                                          |
| -------------------------------------------------- | ------ | ------------------------------------------------------------------- |
| Phone auth requires SMS provider (cost)            | Medium | Configure per-tenant SMS limits; fallback to email                  |
| URL restructuring may break existing bookmarks     | Medium | Keep old global paths working as redirects for backwards compat     |
| Middleware complexity increase                     | High   | Add comprehensive tests; use feature flags for gradual rollout      |
| CSS variable conflicts between platform and tenant | Low    | Tenant override runs AFTER platform injection; clear priority chain |
| Customer self-signup abuse                         | Medium | Rate limiting, CAPTCHA, optional admin approval                     |
| Multi-tenant session conflicts in same browser     | Medium | Include tenant_id in session key; validate on every request         |

---

## 9. RECOMMENDED IMPLEMENTATION ORDER

1. **Phase 2 first** (Routing) — Foundation for everything else
2. **Phase 3 second** (Palette override) — Quick win, low risk
3. **Phase 1 last** (Auth on landing page) — Most complex, depends on routing being solid

Within Phase 1, implement email login first, then phone OTP, then self-signup.

---

_End of report_
