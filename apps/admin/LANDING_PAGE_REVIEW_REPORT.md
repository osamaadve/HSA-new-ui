# Tenant Landing Page — Consistency Review Report (Final)

**Date:** 2026-04-05  
**Scope:** Tenant landing page feature vs. updated platform design system  
**Reference:** `docs/3-layer-ui-system.md` — the single source of truth for platform UI/UX  
**Artifacts created:** `supabase/migrations/20260405_align_landing_page_defaults.sql`

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Findings — Frontend Inconsistencies](#3-findings--inconsistencies) (§3.1–3.11)
4. [Admin Editor — Detailed Consistency Review](#4-admin-editor-settings--detailed-consistency-review) (§4.1–4.10)
5. [3-Layer Design System Alignment — Additional Findings](#5-3-layer-design-system-alignment--additional-findings) (§5.1–5.17)
6. [Recommendations](#6-recommendations-aligned-to-3-layer-design-system) (P0–P9)
7. [Files Requiring Changes — Complete List](#7-files-requiring-changes-complete-list) (26 files)
8. [Conclusion](#8-conclusion)

**Total findings: 38** across frontend (11), admin editor (9), design system alignment (17), DB (1)  
**Files affected: 26** | **Effort estimate: ~6–9 days** | **DB migration: created ✓**

---

## 1. Executive Summary

The tenant landing page system operates as a **fully isolated styling island** — it generates its own CSS variables (`--lp-*`), injects `<style>` blocks at runtime, and does **not inherit or reference** the platform's updated global design tokens (`--primary`, `--secondary`, `--border`, `--radius`, etc.) defined in the `3-layer-ui-system.md` design guide.

The platform design system is built on a rigorous pipeline: `Supabase DB → BrandingCssInjector → :root CSS vars → Tailwind utilities → Components`. Landing pages **bypass this entire pipeline**, creating a parallel styling world with different defaults, different dark mode, different shadows, and different typography.

**Goal:** Bring landing pages into alignment with the platform design system while preserving tenant-specific customization via the admin editor. The landing pages should follow the same structure, design patterns, and UI/UX enhancements, while admin controls allow per-tenant overrides.

---

## 2. Architecture Overview

| Layer             | Platform (Admin UI)                                                                                              | Landing Page (Tenant)                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Color System**  | HSL CSS variables via `globals.css` (`--primary: 267 55% 48%`) consumed through Tailwind (`hsl(var(--primary))`) | Hex CSS variables via `styles.ts` (`--lp-primary: #3B82F6`) injected via `<style>` blocks      |
| **Typography**    | `--brand-font-body` / `--brand-font-heading` (Readex Pro / Inter defaults) via Tailwind `fontFamily`             | `--lp-heading-font` / `--lp-body-font` (Cairo default) via `generateThemeStyles()`             |
| **Dark Mode**     | `.dark` class toggle with HSL variable overrides via `BrandingCssInjector`                                       | `.lp-dark` class with hardcoded hex overrides in `landingStyles`                               |
| **Border Radius** | `--radius: 0.5rem` with Tailwind `rounded-lg/md/sm` mapping                                                      | `--lp-border-radius` from theme settings with own map (`none/sm/md/lg/full`)                   |
| **Shadows**       | `shadow-card-soft`, `shadow-elevated` (primary-tinted, multi-layer) in `globals.css`                             | Own shadow map in `generateThemeStyles()` (generic `rgba(0,0,0,...)`)                          |
| **Animations**    | Rich keyframes in `globals.css` + Tailwind config (`fadeIn`, `slideUp`, `zoomIn`, `float`, `wiggle`, etc.)       | Own keyframes in `landingStyles` (`fadeInUp`, `fadeIn`, `slideInRight`, `float`, `blob`, etc.) |
| **Glassmorphism** | `.glass`, `.glass-strong`, `.glass-subtle` classes using `hsl(var(--card))`                                      | `.lp-glass`, `.lp-glass-dark` with hardcoded `rgba(255,255,255,0.85)`                          |

---

## 3. Findings — Inconsistencies

### 3.1 Color System Mismatch (Critical)

**Platform:** Uses HSL color scale with 10 shades per color (50–900), allowing fine-grained UI control:

```css
/* globals.css */
--primary: 267 55% 48%;
--primary-50: 267 55% 95%;
--primary-100: 267 55% 90%;
/* ... through --primary-900 */
```

**Landing Page:** Uses flat hex values with no shade scale:

```ts
// styles.ts — generateCssVariables()
--lp-primary: ${colors.primary};     // e.g., "#3B82F6"
--lp-secondary: ${colors.secondary}; // e.g., "#1E40AF"
```

**Impact:**

- Landing pages cannot express subtle color variations (hover states, muted backgrounds, tinted borders)
- Sections use manual hex manipulation (`${primary}40`, `${primary}05`, `${primary}15`) instead of proper opacity/shade tokens
- The admin editor's `BrandingSection` stores `color_primary` as hex, with no shade generation

**Files affected:**

- `components/landing/sections/styles.ts` (lines 257–275)
- `components/landing/sections/context.tsx` (lines 36–50)
- All section components use inline `style={{ color: primary }}` patterns

---

### 3.2 Typography Defaults Divergence (High)

**Platform defaults (globals.css + tailwind.config.js):**

- Body: `Readex Pro` → fallback `Inter`
- Headings: `Readex Pro`
- Feature settings: `"cv02", "cv03", "cv04", "cv11"`

**Landing page defaults (theme-settings.tsx + generateThemeStyles):**

- Body & Headings: `Cairo` (hardcoded fallback)
- No font-feature-settings applied
- Admin editor offers: Cairo, Tajawal, Almarai, Noto Sans Arabic, Inter, Poppins

**Impact:**

- Default landing pages look visually different from the admin platform
- `Readex Pro` (the platform's brand font) is **not available** in the landing page font selector
- No font-feature-settings propagation to landing pages

**Files affected:**

- `components/tenants/tabs/landing-page/theme-settings.tsx` (lines 19–34) — HEADING_FONTS / BODY_FONTS arrays
- `components/landing/sections/styles.ts` (lines 331–332) — fallback to `Cairo`

---

### 3.3 Shadow System Incompatibility (High)

**Platform shadows (globals.css):**

```css
.shadow-card-soft {
  box-shadow:
    0 4px 6px -2px hsl(var(--primary) / 0.04),
    0 12px 40px -8px hsl(var(--primary) / 0.08),
    0 24px 64px -16px hsl(var(--primary) / 0.06);
}
```

- Multi-layer, primary-tinted shadows
- Dark mode variants with increased opacity
- Hover elevation transitions

**Landing page shadows (styles.ts):**

```ts
const shadowMap = {
  subtle: "0 1px 3px rgba(0,0,0,0.08)",
  medium: "0 4px 20px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)",
  strong: "0 20px 60px rgba(0,0,0,0.12), 0 8px 20px rgba(0,0,0,0.08)",
};
```

- Generic black shadows, no brand tinting
- No dark mode shadow variants
- No hover elevation defined in the theme system

**Additionally:** The `.lp-card:hover` in `landingStyles` uses `rgba(0,0,0,0.08)` instead of brand-tinted shadows.

**Files affected:**

- `components/landing/sections/styles.ts` (lines 323–328, 120–129)

---

### 3.4 Dark Mode Implementation Gap (High)

**Platform:** Dark mode variables are dynamically injected by `BrandingCssInjector` using the `.dark` class, with full HSL variable overrides.

**Landing Page:** Uses `.lp-dark` class with:

- Hardcoded hex dark colors in `landingStyles` (`#111827`, `#F9FAFB`, `#1F2937`)
- Heavy use of `!important` overrides (13+ instances in `styles.ts`)
- No connection to platform's dark theme tokens
- `.lp-dark` dark mode does not adapt card backgrounds dynamically from `ThemeSettings.colors.cardBackground` — the dark card bg is hardcoded to `var(--lp-card-bg)` which defaults to `#1F2937`

**Impact:** If a tenant sets a custom light card background (e.g., cream `#FFF8F0`), dark mode still shows `#1F2937` because `generateThemeStyles` only sets `--lp-card-bg` once (the light value), and the `.lp-dark` rule in `landingStyles` overrides it to `#1F2937`.

**Files affected:**

- `components/landing/sections/styles.ts` (lines 18–68)

---

### 3.5 Glassmorphism / Glass Effects Mismatch (Medium)

**Platform:**

```css
.glass {
  background: hsl(var(--card) / 0.7);
  backdrop-filter: blur(16px) saturate(180%);
}
.glass-strong {
  background: hsl(var(--card) / 0.85);
  backdrop-filter: blur(24px) saturate(200%);
}
```

**Landing page:**

```css
.lp-glass {
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.3);
}
.lp-glass-dark {
  background: rgba(0, 0, 0, 0.15);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.1);
}
```

**Issues:**

- Platform uses semantic `var(--card)` with `saturate()`, landing page uses hardcoded white/black
- Platform blur is 16px/24px, landing page uses 12px uniformly
- Landing page header always uses `.lp-glass` with `rgba(255,255,255,0.85)` even in dark mode, causing visibility issues

**Files affected:**

- `components/landing/sections/styles.ts` (lines 107–118)
- `components/landing/sections/LandingHeader.tsx` (line 457, 131)

---

### 3.6 Animation Keyframe Duplication & Inconsistency (Medium)

Both `globals.css` and `styles.ts` define overlapping keyframes with **different values**:

| Keyframe       | globals.css                                        | styles.ts (landingStyles)                             |
| -------------- | -------------------------------------------------- | ----------------------------------------------------- |
| `fadeIn`       | `from { opacity: 0 } to { opacity: 1 }`            | Same ✓                                                |
| `slideInRight` | `from { opacity: 0; transform: translateX(24px) }` | `from { opacity: 0; transform: translateX(-30px) }` ✗ |
| `float`        | `translateY(-8px)`                                 | `translateY(-10px)` ✗                                 |

**Additional:**

- `globals.css` has `slideUp`, `zoomIn`, `shimmer`, `wiggle`, `gradientShift` — not available in landing pages
- Landing pages have `fadeInUp`, `pulse-glow`, `blob` — not in globals
- The `gradient-shift` keyframe used by `HeroSection` (line 72) is defined in `landingStyles` but with a different name (`gradient-shift` vs `gradientShift` in globals.css)

**Files affected:**

- `globals.css` (lines 436–504)
- `components/landing/sections/styles.ts` (lines 70–98)

---

### 3.7 Border Radius Token Mismatch (Medium)

**Platform:** `--radius: 0.5rem` → Tailwind maps to `rounded-lg` (0.5rem), `rounded-md` (calc - 2px), `rounded-sm` (calc - 4px)

**Landing page:** Own map in `generateThemeStyles()`:

```ts
const borderRadiusMap = {
  none: "0",
  sm: "0.25rem",
  md: "0.75rem",
  lg: "1rem",
  full: "1.5rem",
};
```

The "md" value (`0.75rem`) is **larger** than the platform's `rounded-lg` (`0.5rem`). The `.lp-card` base style hardcodes `border-radius: 16px` (1rem), which is then overridden by `--lp-border-radius`.

**Files affected:**

- `components/landing/sections/styles.ts` (lines 120–125, 322)

---

### 3.8 Hardcoded Inline Styles in Section Components (Medium)

Multiple section components use hardcoded inline styles instead of CSS variables:

- **Font sizes:** `fontSize: '2.25rem'` repeated in every section heading (Features, Testimonials, FAQ, Pricing, Gallery, Contact, About, Statistics)
- **Font weights:** `fontWeight: 700` / `fontWeight: 800` hardcoded instead of using `--lp-heading-weight`
- **Margin bottoms:** `marginBottom: '1rem'` / `'1.5rem'` / `'3rem'` inconsistent across sections
- **Line heights:** Mix of `lineHeight: 1.8`, `lineHeight: 1.7`, `lineHeight: 2`, `leading-relaxed`, `leading-loose`

This means theme settings for typography (heading weight, line height) are **partially ignored** by many sections that hardcode their own values.

**Files affected:**

- Every section component in `components/landing/sections/*.tsx`

---

### 3.9 Header Dark Mode Broken (Medium)

The `LandingHeader` component applies `getHeaderStyle()` which returns:

```ts
case 'solid':
  return { background: 'rgba(255, 255, 255, 0.95)' }
```

This is **always white**, even in dark mode. The `.lp-glass` class is applied but the inline `style` overrides take precedence. Dark mode users see a white header bar.

**Files affected:**

- `components/landing/sections/LandingHeader.tsx` (lines 123–133, 457–462)

---

### 3.10 Admin Editor Missing Platform-Aligned Options (Low-Medium)

| Feature                 | Platform Has                                                         | Admin Editor Offers                           | Gap                           |
| ----------------------- | -------------------------------------------------------------------- | --------------------------------------------- | ----------------------------- |
| **Brand fonts**         | Readex Pro, Inter                                                    | Cairo, Tajawal, Almarai, Inter, Poppins, etc. | Readex Pro missing            |
| **Color scales**        | 50–900 per color                                                     | Single hex per color                          | No shade picker               |
| **Transition presets**  | `transition-smooth`, `transition-spring`, `transition-colors-smooth` | Animation speed only (slow/normal/fast)       | No easing/transition controls |
| **Background patterns** | `bg-grid-pattern`, `bg-dot-pattern`, `bg-radial-glow`                | None for sections                             | Missing pattern options       |
| **Glassmorphism**       | `glass`, `glass-strong`, `glass-subtle`                              | Not exposed                                   | Cannot select glass effects   |

**Files affected:**

- `components/tenants/tabs/landing-page/theme-settings.tsx`
- `components/tenants/tabs/landing-page/section-style-editor.tsx`

---

### 3.11 RTL Handling Inconsistency (Low)

**Platform:** Comprehensive RTL rules in `globals.css` (lines 121–158) with margin/padding/position flips, plus logical properties support.

**Landing page:** Uses Tailwind logical utilities (`start-*`, `end-*`, `ms-*`, `me-*`) in some places but falls back to `text-end` / `text-start` inconsistently. Some components use `dir="ltr"` for specific elements (phone, email).

The landing page does **not** set a `dir` attribute on its root `.lp-root` element — it relies on the page's inherited direction. The platform's RTL CSS rules target `[dir="rtl"]` which may or may not be set on the landing page route.

**Files affected:**

- `components/landing/sections/LandingHeader.tsx` — uses `start-*`, `end-*`
- `app/landing/[tenantSlug]/page.tsx` — no explicit `dir` attribute

---

## 4. Admin Editor Settings — Detailed Consistency Review

The admin editor (`components/tenants/tabs/landing-page/`) is a comprehensive UI with 18 sub-components. Its **UI structure and workflow** are solid, but its **defaults, available options, and the CSS it generates** diverge from the platform design system in critical ways.

### 4.1 What Works Well (Consistent)

| Editor Component                                                                      | Status                                                                                     |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Color template presets** (`color-template-selector.tsx`)                            | Pre-built palettes with visual previews — good UX                                          |
| **Theme settings UI** (`theme-settings.tsx`)                                          | Comprehensive controls for typography, spacing, style, animations, dark mode               |
| **Section style overrides** (`section-style-editor.tsx`)                              | Per-section background, padding, layout, animation, responsive visibility                  |
| **Hero editor** (`hero-settings-editor.tsx`)                                          | Rich config: layouts, backgrounds (color/gradient/image/video), multiple CTAs, decorations |
| **Header settings** (`header-settings.tsx`)                                           | 3 styles, 3 layouts, sticky, nav items, social links, dark toggle, language selector       |
| **Footer settings** (`footer-settings.tsx`)                                           | 3 styles (simple/centered/columns), up to 4 columns, social links, custom colors           |
| **Banner settings** (`banner-settings.tsx`)                                           | Position, colors, link, icon, dismissible                                                  |
| **Section builder** (`section-builder.tsx`)                                           | Add/reorder/delete sections, per-section content + style editors                           |
| **Nav items editor**, **Social links editor**                                         | Complete CRUD for navigation and social media                                              |
| **Preview panel**, **version history**, **export/import**, **custom domain**, **SEO** | Full admin workflow                                                                        |

### 4.2 Color Defaults Don't Match Platform Brand

The admin editor's **fallback colors** differ from the platform's brand defaults in `branding-types.ts`:

| Config Field       | Editor Default (branding-section.tsx) | Platform Default (PLATFORM_BRANDING_DEFAULTS) | Match? |
| ------------------ | ------------------------------------- | --------------------------------------------- | ------ |
| `color_primary`    | `#3B82F6` (blue)                      | `#7038BE` (purple)                            | **No** |
| `color_secondary`  | `#1E40AF` (dark blue)                 | `#42C4BE` (teal)                              | **No** |
| `color_accent`     | `#F59E0B` (amber)                     | `#4F5BD5` (indigo)                            | **No** |
| `color_background` | `#FFFFFF` (white)                     | `#FAFAFA` (off-white)                         | **No** |

**Impact:** New tenants start with blue-themed landing pages but purple-teal admin UIs. The visual disconnect is immediately apparent.

**Files:** `components/tenants/tabs/landing-page/branding-section.tsx` lines 277, 311, 345, 379

### 4.3 Font Options Missing Platform Brand Font

The platform's brand font is `Readex Pro` (from `branding-types.ts` line 309: `font_heading: 'Readex Pro'`, `font_body: 'Readex Pro'`). It is **absent** from all three font selectors:

| Selector                              | Fonts Available                                                              | Readex Pro? |
| ------------------------------------- | ---------------------------------------------------------------------------- | ----------- |
| `FONT_OPTIONS` (branding-section.tsx) | Inter, Cairo, Tajawal, Almarai, Noto Sans Arabic, Roboto, Open Sans, Poppins | **Missing** |
| `HEADING_FONTS` (theme-settings.tsx)  | Cairo, Tajawal, Almarai, Noto Sans Arabic, Inter, Poppins                    | **Missing** |
| `BODY_FONTS` (theme-settings.tsx)     | Cairo, Tajawal, Almarai, Inter, Open Sans                                    | **Missing** |

The font preview fallback is also wrong — `branding-section.tsx` line 457 uses `'Inter'` as fallback instead of `'Readex Pro'`.

Additionally, the `generateThemeStyles()` function in `styles.ts` defaults to `'Cairo'` when no font is specified (line 331–332), not `'Readex Pro'`.

**Impact:** Admins have no way to select the platform's primary font for their landing page.

### 4.4 Theme Settings Defaults Misaligned with Platform Tokens

The `DEFAULT_THEME` in `theme-settings.tsx` (line 101) defines values that don't map to the platform's design system tokens:

| Setting                           | Admin Default                      | Platform Design System Value                                               | Match?                  |
| --------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- | ----------------------- |
| `colors.textMuted`                | `#6B7280` (hardcoded hex)          | `rgba(10,10,10,0.7)` via `--muted-foreground` / `text_dark_muted`          | **No**                  |
| `colors.border`                   | `#E5E7EB` (hardcoded hex)          | `#E5E5E5` via `--border` / `border_light`                                  | **Close but different** |
| `colors.cardBackground`           | `#FFFFFF`                          | `#FFFFFF` via `--surface` / `surface_light`                                | **Yes** ✓               |
| `style.borderRadius: 'md'`        | Generates `0.75rem` in `styles.ts` | Platform `--radius: 0.5rem`                                                | **No** (50% larger)     |
| `style.shadowIntensity: 'medium'` | Generates `rgba(0,0,0,0.08)`       | Platform `shadow-card-soft` uses `hsl(var(--primary)/0.08)` (brand-tinted) | **No**                  |
| `animations.speed: 'normal'`      | `0.5s`                             | Platform `animate-slide-up` is `0.4s` with spring curve                    | **Close but different** |
| `typography.headingWeight`        | `700`                              | Platform headings use `font-bold` (700)                                    | **Yes** ✓               |
| `typography.baseFontSize`         | `16`                               | Platform base is `text-sm` (14px) for UI, `16px` for body                  | **Yes** ✓               |

### 4.5 No Dark Mode Customization or Preview

The admin editor offers a dark mode **toggle** (light/dark/auto in `theme-settings.tsx` lines 620–663), but:

1. **No dark color controls** — The platform's `PlatformBranding` type defines 15+ dark-mode-specific fields (`bg_dark`, `surface_dark`, `border_dark`, `text_light`, `color_primary_dark`, etc.). The landing page admin editor offers **zero** dark color controls.

2. **No dark mode preview** — Admins cannot see how their landing page looks in dark mode from the editor. They must publish and visit the page.

3. **Dark values hardcoded** — All dark mode colors are fixed in `styles.ts`:
   - Dark background: `#111827`
   - Dark text: `#F9FAFB`
   - Dark muted text: `#9CA3AF`
   - Dark card background: `#1F2937`
   - Dark border: `rgba(255, 255, 255, 0.1)`

4. **Custom card background ignored in dark mode** — If admin sets `cardBackground: '#FFF8F0'` (cream), dark mode still shows `#1F2937` because `.lp-dark` overrides `--lp-card-bg`.

**Impact:** The dark mode toggle is essentially decorative — admins have no control over the dark appearance.

### 4.6 Shadow Preview ≠ Live Output (Misleading)

The shadow intensity selector in `theme-settings.tsx` (line 76) shows platform shadow classes in the **admin preview**:

```
{ value: 'medium', label: 'متوسط', shadow: 'shadow-card-soft' },  // brand-tinted
{ value: 'strong', label: 'قوي', shadow: 'shadow-elevated' },     // brand-tinted ring
```

But `generateThemeStyles()` in `styles.ts` (line 323) generates **completely different** CSS:

```
medium: '0 4px 20px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)'   // generic black
strong: '0 20px 60px rgba(0,0,0,0.12), 0 8px 20px rgba(0,0,0,0.08)' // generic black
```

**Impact:** What admins see in the editor card preview (brand-tinted, soft, multi-layer) ≠ what appears on the live landing page (generic black shadows). This is a **trust issue** with the editor.

### 4.7 No 3-Layer Background Controls

The platform design system defines 3 depth layers with distinct background colors (§4 of `3-layer-ui-system.md`):

| Platform Layer                           | Variables                                                                     | Admin Editor Control                              |
| ---------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| **Canvas** (page root)                   | `bg_light`, `bg_light_subtle`, `bg_light_muted`                               | `color_background` — 1 color only                 |
| **Surface** (cards, panels)              | `surface_light`, `surface_light_variant`, `surface_light_elevated`            | `cardBackground` in theme_settings — 1 color only |
| **Component** (toolbars, recessed areas) | `component_bg_light`, `component_bg_light_muted`, `component_bg_light_subtle` | **Not available**                                 |
| **Borders**                              | `border_light`, `border_light_subtle`, `divider_light`                        | `border` in theme_settings — 1 color only         |
| **Text**                                 | `text_dark`, `text_dark_muted`, `text_dark_subtle`                            | `textMuted` in theme_settings — 1 color only      |

**Total:** Platform has **15 light + 15 dark = 30 layer-specific colors**. Admin editor has **5 total** (background, card background, border, text muted + the 4 brand colors). Landing pages cannot express the same visual depth as the platform.

### 4.8 Section Style Editor Missing Platform Features

The `SectionStyleEditor` (`section-style-editor.tsx`) offers per-section overrides for background, padding, layout, animation, and responsive visibility. But it's **missing** several platform design system features:

| Platform Feature (from `3-layer-ui-system.md`)                              | Available in Section Editor?            |
| --------------------------------------------------------------------------- | --------------------------------------- |
| Background color / gradient / image                                         | **Yes** ✓                               |
| Padding (none/sm/md/lg/xl)                                                  | **Yes** ✓                               |
| Layout alignment, max-width, columns                                        | **Yes** ✓                               |
| Animation type (fade/slide-up/slide-right/scale)                            | **Yes** ✓                               |
| Responsive visibility (desktop/tablet/mobile)                               | **Yes** ✓                               |
| Background patterns (`bg-grid-pattern`, `bg-dot-pattern`, `bg-radial-glow`) | **No**                                  |
| Glass effects (`glass`, `glass-subtle`, `glass-strong`)                     | **No**                                  |
| Transition presets (`transition-smooth`, `transition-spring`)               | **No**                                  |
| Focus ring customization                                                    | **No**                                  |
| Brand-tinted shadow selection                                               | **No** (uses generic shadows)           |
| Section entrance animation (`section-enter`, `page-enter`)                  | **No**                                  |
| Stagger children delay on grids                                             | **No** (hardcoded `lp-animate-delay-*`) |

### 4.9 Typography Settings Partially Ineffective

The theme settings editor offers controls for heading weight, base font size, and line height. These write to `ThemeSettings` and `generateThemeStyles()` outputs CSS variables (`--lp-heading-weight`, `--lp-base-font-size`, `--lp-line-height`).

**However**, most section components **ignore these variables** and hardcode their own values:

| Section             | Hardcoded Style                                          | Overrides Theme Setting                                    |
| ------------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| FeaturesSection     | `fontSize: '2.25rem', fontWeight: 700`                   | Yes — ignores `--lp-heading-weight`, `--lp-base-font-size` |
| TestimonialsSection | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| StatisticsSection   | `fontSize: '2.25rem', fontWeight: 700, color: '#ffffff'` | Yes                                                        |
| PricingSection      | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| GallerySection      | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| ContactSection      | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| AboutSection        | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| FaqSection          | `fontSize: '2.25rem', fontWeight: 700`                   | Yes                                                        |
| HeroSection         | `fontSize: headingSize, fontWeight: 800`                 | Partial — uses own size map but hardcodes weight           |

**Impact:** Admins change heading weight to 600 or font size to 18px in the editor, but **nothing changes** on the live page because section components hardcode `fontWeight: 700` and `fontSize: '2.25rem'`. This makes the editor controls feel broken.

### 4.10 Admin Editor Summary Verdict

| Area                                | Consistent with Platform Design System?          | Severity     |
| ----------------------------------- | ------------------------------------------------ | ------------ |
| **Editor UI structure & workflow**  | Yes — well-organized, comprehensive              | —            |
| **Color defaults**                  | No — blue palette vs. purple/teal platform       | High         |
| **Font options**                    | No — Readex Pro (platform font) missing          | High         |
| **Font fallback defaults**          | No — Cairo/Inter instead of Readex Pro           | High         |
| **Border radius "md"**              | No — 0.75rem vs. platform 0.5rem                 | Medium       |
| **Shadow preview vs. output**       | No — brand-tinted preview, generic output        | High (trust) |
| **Dark mode controls**              | No — toggle only, zero customization             | High         |
| **Dark mode preview**               | No — admins can't see dark appearance            | Medium       |
| **3-layer depth controls**          | No — 2 colors vs. platform's 30                  | Medium       |
| **Background patterns / glass**     | No — not available in section editor             | Low          |
| **Typography effectiveness**        | No — controls exist but sections hardcode values | High (trust) |
| **Header/footer/banner configs**    | Yes — comprehensive options                      | —            |
| **Section builder & ordering**      | Yes — well-structured                            | —            |
| **SEO, export, versioning, domain** | Yes — complete                                   | —            |

---

## 5. 3-Layer Design System Alignment — Additional Findings

After reviewing `docs/3-layer-ui-system.md`, `lib/branding/branding-css-injector.tsx`, and `lib/branding/branding-types.ts`, the following **additional inconsistencies** were identified. These are organized by the design system's own sections.

---

### 5.1 Golden Rules Violations (from §1 Architecture Pipeline)

The design system defines 4 golden rules. The landing page violates **all four**:

| Golden Rule                                              | Violation in Landing Pages                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Never hardcode a hex/rgb color**                    | Every section component passes hex colors via `theme.primary`, `theme.secondary` directly into `style={{}}`. Examples: `style={{ color: primary }}` in FAQ, `style={{ backgroundColor: accent }}` in Hero badge, `'rgba(0,0,0,0.06)'` in FAQ borders, `'#ffffff'` in CTA buttons, `'#000'` in video backgrounds. Dynamic sections (`dynamic-products-section.tsx`, `dynamic-services-section.tsx`) default to `colorPrimary = "#3B82F6"`. |
| **2. Never set dir or lang manually**                    | Landing page root `.lp-root` does **not** set `dir` or `lang` at all. Contact form inputs use `dir="ltr"` manually. The `LanguageProvider` manages language but doesn't set HTML attributes.                                                                                                                                                                                                                                              |
| **3. Never add a static Google Font @import**            | Landing page loads fonts dynamically via `useGoogleFonts()` hook — this is correct, but it's a **parallel implementation** to the `BrandingCssInjector` font loader, creating potential duplicate font loads.                                                                                                                                                                                                                             |
| **4. Prefer logical utilities (ps-_, pe-_, ms-_, me-_)** | Mixed usage. Some components use `ms-2`, `me-1`, `start-*`, `end-*` correctly. Others use physical `px-6`, `py-5`, `left-0`, `right-0`, `right: -100` (HeroSection blob), `left: -80` (HeroSection blob), `borderRight` (FAQ). The hero bottom wave uses `left: 0, right: 0` inline styles.                                                                                                                                               |

**Files violating rule 1 (most critical):**

- `components/landing/sections/HeroSection.tsx` — 15+ inline hex/rgba values
- `components/landing/sections/FaqSection.tsx` — `rgba(0,0,0,0.06)`, `borderRight` hardcoded
- `components/landing/sections/StatisticsSection.tsx` — `'#ffffff'`, `'rgba(255,255,255,0.75)'`
- `components/landing/sections/TestimonialsSection.tsx` — `${primary}40`, `${primary}20`
- `components/landing/sections/LandingFooter.tsx` — `${txtColor}99`, `${txtColor}cc`, `${txtColor}20`
- `components/landing/sections/LandingHeader.tsx` — `'rgba(255, 255, 255, 0.95)'`, `'rgba(0,0,0,0.06)'`
- `components/landing/sections/styles.ts` — `#ffffff`, `#111827`, `#F9FAFB`, `#1F2937`, `#6B7280`, `#E5E7EB`
- `components/landing/dynamic-products-section.tsx` — `colorPrimary = "#3B82F6"`, `${colorSecondary}20`
- `components/landing/dynamic-services-section.tsx` — `colorPrimary = "#3B82F6"`, `${colorSecondary}10`
- `components/landing/messaging-buttons.tsx` — `CHANNEL_COLORS` with hardcoded hex

---

### 5.2 3-Layer Depth System Not Implemented (from §4)

The platform's 3-layer system defines:

| Layer         | CSS Class       | Purpose                  | Shadow             |
| ------------- | --------------- | ------------------------ | ------------------ |
| **Canvas**    | `bg-background` | Page root                | None               |
| **Surface**   | `bg-card`       | Cards, sections          | `shadow-card-soft` |
| **Component** | `bg-muted/40`   | Toolbars, recessed areas | None               |

**Landing page status:**

- **Canvas layer:** `.lp-root` uses `backgroundColor: theme.background` inline — does NOT use `bg-background` or `var(--background)`
- **Surface layer:** `.lp-card` uses hardcoded `background: #ffffff` with generic `box-shadow` — does NOT use `bg-card` or `shadow-card-soft`
- **Component layer:** No concept of component-layer recessed areas exists in landing pages
- **Section backgrounds** use arbitrary inline gradients (`linear-gradient(135deg, ${primary}, ${secondary})`) with no layer hierarchy

The `.lp-card` class in `styles.ts` is the landing page's equivalent of the platform's Surface layer, but it diverges completely:

```
Platform Surface:   bg-card + shadow-card-soft (brand-tinted, 3-layer)  + no border
Landing Surface:    #ffffff + rgba(0,0,0,0.08) (generic, 2-layer)      + 1px solid rgba(0,0,0,0.06)
```

---

### 5.3 Color Scale Generation Missing (from §5 Color System)

The platform's `BrandingCssInjector` generates a **10-step color scale** (50–900) for primary, secondary, and accent using an algorithm:

- **50**: lightness + 45%
- **500**: base color
- **900**: darker + 10% more saturated

The landing page has **no equivalent**. `generateCssVariables()` only sets 4 flat hex values (`--lp-primary`, `--lp-secondary`, `--lp-accent`, `--lp-bg`). This means landing pages cannot express:

- `bg-primary-50` (very light tinted backgrounds)
- `border-primary-200` (subtle tinted borders)
- `text-primary-900` (deep text on light primary backgrounds)
- `bg-primary/10` (opacity-based tinting, achievable only via hex manipulation like `${primary}1a`)

The admin editor only stores 4 hex values (`color_primary`, `color_secondary`, `color_accent`, `color_background`) with no shade generation.

---

### 5.4 BrandingCssInjector Pipeline Bypass (Critical Architecture Gap)

The design system's architecture pipeline is:

```
Supabase DB → API → BrandingContext → BrandingCssInjector → :root CSS vars → Components
```

The landing page creates a **completely parallel pipeline**:

```
Supabase DB → Public API → useLandingPageData() → extractTheme() → generateCssVariables() → <style> injection → Components
```

**What the landing page misses by bypassing BrandingCssInjector:**

1. **Hex → HSL conversion** — All platform components consume HSL; landing pages work in hex
2. **10-step color scales** — Not generated
3. **3-layer background/surface/component variables** — Not set (`--background`, `--card`, `--muted`, `--surface`, `--component-bg`, etc.)
4. **Border/divider/foreground variables** — Not set (`--border`, `--border-subtle`, `--divider`, `--foreground-muted`, `--foreground-subtle`)
5. **MutationObserver for theme watching** — Landing page uses its own `useDarkMode()` hook
6. **Direction/language management** — Not handled
7. **Favicon/PWA theme-color** — Not set for landing page routes
8. **Custom CSS injection** — `branding.custom_css` not applied to landing pages

---

### 5.5 Dark Mode: Platform vs. Landing Page (from §8)

**Platform dark mode:**

- Triggered by `.dark` class on `<html>`
- `BrandingCssInjector` re-computes **every** CSS variable with dark-mode-specific values from the branding config
- Variables like `--background`, `--card`, `--foreground`, `--border`, `--muted` all auto-switch
- Components need **no** `dark:` prefix — semantic variables handle everything

**Landing page dark mode:**

- Triggered by `.lp-dark` class on `.lp-root` div
- Uses 7 hardcoded hex values in `landingStyles` (`#111827`, `#F9FAFB`, `#9CA3AF`, `#1F2937`)
- Dark mode for cards: hardcoded `var(--lp-card-bg)` → `#1F2937`
- 13+ `!important` overrides to force dark colors
- No concept of surface/component layer dark variants
- Custom `ThemeSettings.colors.cardBackground` (set by admin) is **ignored** in dark mode

**Admin editor gap:** The editor offers a "dark mode" toggle but admins **cannot preview** dark mode. They also cannot customize dark-mode-specific colors (e.g., dark card background, dark text muted color).

---

### 5.6 Shadow System Misalignment (from §10)

**Platform shadow system (from 3-layer-ui-system.md §10):**

- All shadows are **brand-tinted** using `hsl(var(--primary))`
- `shadow-card-soft`: 3-layer, removes border, hover lifts 3px, spring transition 0.4s, dark mode adjustments
- `shadow-elevated`: includes subtle 1px ring, no hover animation, dark mode stronger opacity

**Landing page shadows:**

- `.lp-card:hover` uses `rgba(0, 0, 0, 0.08)` — generic black, not brand-tinted
- `generateThemeStyles()` shadow map uses `rgba(0,0,0,...)` — no brand color
- No hover elevation system tied to theme
- No ring on elevated elements
- `shadow-card-soft` and `shadow-elevated` classes ARE used in `dynamic-products-section.tsx` and `dynamic-services-section.tsx` (correctly!) but not in the core section components (HeroSection, FeaturesSection, etc.)

**Partial good news:** `dynamic-products-section.tsx` and `dynamic-services-section.tsx` use `hover:shadow-card-soft` correctly. This shows the pattern can work within landing pages.

---

### 5.7 Glassmorphism Misalignment (from §11)

**Platform (3-layer-ui-system.md §11):**

| Class          | BG Opacity       | Blur | Saturate |
| -------------- | ---------------- | ---- | -------- |
| `glass-subtle` | 50% (background) | 8px  | —        |
| `glass`        | 70% (card)       | 16px | 180%     |
| `glass-strong` | 85% (card)       | 24px | 200%     |

**Landing page:**

- `.lp-glass`: `rgba(255,255,255,0.85)` + `blur(12px)` — hardcoded white, no `saturate`, non-matching blur
- `.lp-glass-dark`: `rgba(0,0,0,0.15)` + `blur(12px)` — hardcoded black
- Header uses `backdropFilter: 'blur(12px)'` inline — doesn't use platform `glass` class
- **No `glass-subtle` or `glass-strong` variants** available in landing pages

---

### 5.8 Animation System Misalignment (from §9)

**Platform animations (from 3-layer-ui-system.md §9):**

| Platform Class                       | Landing Page Equivalent                    | Match?                        |
| ------------------------------------ | ------------------------------------------ | ----------------------------- |
| `animate-fade-in` (0.35s ease-out)   | `lp-animate` (0.6s ease-out `fadeInUp`)    | Different keyframe & duration |
| `animate-slide-up` (0.4s spring)     | `lp-animate` (same keyframe used)          | Different easing curve        |
| `animate-zoom-in` (0.3s spring)      | Not available                              | Missing                       |
| `stagger-children` (60ms increments) | `lp-animate-delay-1..5` (100ms increments) | Different delay system        |
| `page-enter` (slideUp 0.5s spring)   | Not used on landing pages                  | Missing                       |
| `section-enter` (fadeIn 0.45s)       | Not used                                   | Missing                       |

**Platform spring curve:** `cubic-bezier(0.16, 1, 0.3, 1)` — used consistently.  
**Landing page curve:** `ease-out` — less refined, different feel.

**Stagger system:**

- Platform: `stagger-children` on parent → CSS `nth-child` rules with 60ms increments
- Landing page: Manual `lp-animate-delay-1` through `lp-animate-delay-5` classes with 100ms increments + JS `getAnimationDelay()` helper

---

### 5.9 Interactive Effects Missing (from §12)

The platform defines these interactive classes in `globals.css`:

| Class               | Effect                                                    | Used in Landing Pages?                                                         |
| ------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `card-interactive`  | Pointer + translateY(-3px) + brand-tinted shadow on hover | No — `.lp-card:hover` uses generic shadow                                      |
| `card-hover`        | Same as card-interactive                                  | No                                                                             |
| `icon-badge`        | Circular primary/10 bg, scales 1.1x on hover              | No — `.lp-icon-bg` is similar but different                                    |
| `tag-pill`          | Small rounded pill with muted bg + border                 | No — not available                                                             |
| `transition-smooth` | all 0.3s cubic-bezier(0.4, 0, 0.2, 1)                     | No — landing uses `transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)` |
| `transition-spring` | all 0.5s cubic-bezier(0.16, 1, 0.3, 1)                    | No                                                                             |
| `divider-brand`     | Gradient line with primary                                | `.lp-section-divider` uses generic `rgba(0,0,0,0.08)`                          |
| `focus-ring`        | 2px solid primary/80 offset 2px                           | Not applied to landing page interactive elements                               |

---

### 5.10 Loading States Misalignment (from §13)

**Platform (3-layer-ui-system.md §13):**

- `skeleton` class: shimmer wave via `::after`, uses `--muted` bg, `--radius` corners
- `shimmer` class: branded shimmer animation
- `spinner` class: brand-colored (`--primary`) spinning circle with sm/lg variants

**Landing page:**

- `LoadingState` component in `page.tsx` uses `animate-pulse` with `bg-muted/60` — the design system says to replace `animate-pulse bg-gray-*` with `skeleton`
- `OptimizedImage` uses `animate-pulse` for blur placeholder — same issue
- Hero skeleton uses `bg-gradient-to-br from-gray-100 to-gray-200` — hardcoded gray, violates golden rule #1
- Dynamic sections loading spinner uses `Loader2` icon with `animate-spin text-muted-foreground` — doesn't use platform `spinner` class

---

### 5.11 Gradient System Misalignment (from §15)

**Platform gradients use CSS variables:**

```css
.brand-gradient {
  background: linear-gradient(
    135deg,
    var(--brand-gradient-from),
    var(--brand-gradient-to)
  );
}
.text-gradient {
  /* same with background-clip: text */
}
.brand-gradient-animated {
  /* 300% background-size, 6s gradientShift loop */
}
```

**Landing page gradients use inline hex:**

```tsx
style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
```

This means:

- Platform `--brand-gradient-from` / `--brand-gradient-to` variables are not used
- Landing page cannot benefit from gradient dark mode overrides (`color_gradient_from_dark`)
- The `.lp-heading-gradient`, `.lp-btn-gradient` classes define their own gradient system using `--lp-primary` / `--lp-secondary`

---

### 5.12 Background Decorators Not Available (from §16)

The platform defines:

- `bg-grid-pattern` — 40px grid lines
- `bg-dot-pattern` — 20px dot grid
- `bg-radial-glow` — radial gradient at top with `primary/7%`

Landing pages have their own:

- `.lp-hero-bg-pattern` — radial dot pattern (similar to `bg-dot-pattern` but with different sizing/opacity)
- No grid pattern available
- No radial glow available

The admin editor's `SectionStyleEditor` does **not** offer any background pattern options.

---

### 5.13 Form System Misalignment (from §17)

**Platform form classes:**

- `form-input`: `--radius` corners, `--border`, hover → `primary/40`, focus → `primary` border + `0 0 0 3px primary/12` ring
- `form-label`: 0.875rem, weight 500, `foreground` color

**Landing page contact form:**

- Uses `rounded-xl` (fixed, not theme-controlled)
- Border color: `${colorPrimary}30` inline hex — not using `--border` or `--lp-border-color`
- Focus: `focus:ring-primary/30` via Tailwind (partially correct) but also overridden by inline `borderColor` style
- No `form-input` class used
- Labels use `text-foreground` (correct Tailwind class) — **this is actually consistent**

---

### 5.14 Focus Ring / Accessibility (from §19)

**Platform:** All interactive elements get `focus-visible: 2px solid primary/80%, offset 2px, border-radius 4px`.

**Landing page:**

- The main `page.tsx` includes a "skip to content" link (good)
- Includes `prefers-reduced-motion` media query (good)
- But individual interactive elements (CTA buttons, FAQ accordion buttons, gallery buttons, nav links) do **not** inherit platform focus rings because they're inside `.lp-root` with its own styling context
- The FAQ uses proper `aria-expanded`, `aria-controls` (good)
- Gallery lightbox has keyboard navigation (good)
- But **no focus ring styling** is defined in `landingStyles` for interactive elements

---

### 5.15 Dynamic Sections (Products/Services) — Partial Alignment

`dynamic-products-section.tsx` and `dynamic-services-section.tsx` are **closer** to the platform design system than the core section components:

**What they do right:**

- Use `hover:shadow-card-soft` (platform shadow class)
- Use `bg-background` (platform semantic class)
- Use `text-muted-foreground` consistently
- Use `text-destructive` for out-of-stock
- Use `text-primary-foreground` for badges

**What they still get wrong:**

- Default colors: `colorPrimary = "#3B82F6"` — hardcoded hex fallback instead of using CSS variables
- Heading: `style={{ color: colorPrimary }}` — inline hex instead of Tailwind class
- Background tints: `${colorSecondary}20`, `${colorSecondary}10` — hex opacity hack
- Image placeholder: `style={{ backgroundColor: \`${colorSecondary}10\` }}` — hardcoded
- No `lp-card` or `lp-animate` classes used — they live outside the landing page CSS variable system

---

### 5.16 Messaging Buttons — Hardcoded Channel Colors

`messaging-buttons.tsx` defines `CHANNEL_COLORS`:

```ts
const CHANNEL_COLORS = {
  whatsapp: "#25D366",
  messenger: "#0084FF",
  instagram: "#E4405F",
  telegram: "#0088CC",
};
```

These are brand-specific platform colors (WhatsApp green, etc.) which is acceptable. However, `style={{ backgroundColor: bgColor }}` bypasses Tailwind entirely. The button uses `text-primary-foreground` (correct) but the background is pure inline hex.

---

### 5.17 Database-Level Defaults Misaligned

Seven landing page migrations were reviewed. The **active** `reset_landing_page_to_default` function (from `20260219_phase5_banner_settings.sql`) and the column DEFAULTs (from `20260219_theme_settings.sql`) contain hardcoded values that don't match the platform design system.

**Migrations reviewed:**

| Migration File                             | Needs Update? | Reason                                                         |
| ------------------------------------------ | ------------- | -------------------------------------------------------------- |
| `landing_page_rpc_functions.sql`           | **No**        | `to_jsonb()` auto-captures new columns                         |
| `20260218_landing_page_enhancements.sql`   | **No**        | Superseded by later migrations                                 |
| `20260219_theme_settings.sql`              | **Low**       | Column DEFAULTs have old values; superseded by phase5 function |
| `20260219_phase5_banner_settings.sql`      | **Yes**       | Active `reset_landing_page_to_default` has wrong defaults      |
| `20260219_landing_page_versions_table.sql` | **No**        | Schema-agnostic JSONB snapshots                                |
| `20260219_landing_page_indexes.sql`        | **No**        | Value-independent indexes                                      |
| `20260317_custom_domain_support.sql`       | **No**        | Domain feature, unrelated                                      |

**Specific values that were wrong in `reset_landing_page_to_default`:**

| Field                             | Old DB Default        | Platform Default (`PLATFORM_BRANDING_DEFAULTS`) |
| --------------------------------- | --------------------- | ----------------------------------------------- |
| `color_primary`                   | `#3B82F6` (blue)      | `#7038BE` (purple)                              |
| `color_secondary`                 | `#1E40AF` (dark blue) | `#42C4BE` (teal)                                |
| `color_accent`                    | `#F59E0B` (amber)     | `#4F5BD5` (indigo)                              |
| `color_background`                | `#FFFFFF` (white)     | `#FAFAFA` (off-white)                           |
| `font_family`                     | `'Cairo'`             | `'Readex Pro'`                                  |
| `theme_settings.colors.textMuted` | `#6B7280`             | `#737373`                                       |
| `theme_settings.colors.border`    | `#E5E7EB`             | `#E5E5E5`                                       |
| `banner_settings.backgroundColor` | `#3B82F6`             | `#7038BE`                                       |

**Resolution:** New migration `20260405_align_landing_page_defaults.sql` created to:

1. Update `theme_settings` column DEFAULT with corrected values
2. Update `header_settings` column DEFAULT with all fields (including `autoGenerateSectionLinks`, `showThemeToggle`, `showLanguageSelector`, `availableLanguages`)
3. Replace `reset_landing_page_to_default()` function with platform-aligned defaults

**Note:** No schema changes were needed — the existing JSONB columns (`theme_settings`, `header_settings`, `footer_settings`, `banner_settings`) are flexible enough to store any new fields without ALTER TABLE. The `to_jsonb()` pattern in RPC functions auto-captures all columns.

---

## 6. Recommendations (Aligned to 3-Layer Design System)

### P0 — Architecture Decision: Landing Page CSS Variable Bridge

Create a `LandingPageCssInjector` that mirrors the `BrandingCssInjector` pattern but for tenant landing pages:

1. **Input:** `LandingPageConfig` (tenant colors + theme_settings)
2. **Process:** hex → HSL conversion + 10-step scale generation (reuse `BrandingCssInjector`'s `generateColorScale` algorithm)
3. **Output:** Set `:root` / `.lp-root` CSS variables that **match the platform's variable naming**:
   - `--lp-primary` (HSL) → maps to same semantic meaning as `--primary`
   - `--lp-primary-50` through `--lp-primary-900`
   - `--lp-background`, `--lp-card`, `--lp-muted`, `--lp-border` (3-layer system)
   - `--lp-foreground`, `--lp-foreground-muted`, `--lp-foreground-subtle`

This allows landing pages to use Tailwind-compatible patterns while keeping tenant-specific values.

### P1 — Implement 3-Layer Depth in Landing Pages

Map landing page elements to the 3-layer system:

| Landing Page Element                                 | Should Be Layer         | Implementation                                  |
| ---------------------------------------------------- | ----------------------- | ----------------------------------------------- |
| `.lp-root` / page background                         | Canvas                  | `var(--lp-background)`                          |
| `.lp-card` (feature cards, contact cards, FAQ items) | Surface                 | `var(--lp-card)` + brand-tinted shadow          |
| Section backgrounds (FAQ gradient, pricing gradient) | Canvas variant          | `var(--lp-background)` with subtle primary tint |
| Header                                               | Surface (floating)      | `var(--lp-card)` with glass effect              |
| Footer                                               | Custom (already themed) | Keep current gradient approach                  |

### P2 — Align Typography Defaults

- Add `Readex Pro` to `HEADING_FONTS` and `BODY_FONTS` in admin editor
- Change default fallback in `generateThemeStyles()` from `'Cairo'` to `'Readex Pro'`
- Add `font-feature-settings: "cv02", "cv03", "cv04", "cv11"` to `.lp-root`
- Remove hardcoded `fontSize`, `fontWeight` from all section components — use CSS variables

### P3 — Fix Dark Mode to Match Platform Pattern

- Generate dark-mode-specific variable values in `generateThemeStyles()` (or the new bridge)
- Remove all `!important` overrides from `.lp-dark` styles
- Add dark card/surface/border variables: `--lp-card-dark`, `--lp-border-dark`
- Fix `LandingHeader` to use `var(--lp-card)` with glass opacity instead of hardcoded white
- Add dark mode preview in admin editor

### P4 — Replace All Generic Shadows with Brand-Tinted

- Reuse platform's `shadow-card-soft` CSS class in landing pages (it already uses `var(--primary)`)
- OR replicate the brand-tinted shadow pattern using `--lp-primary` HSL values
- Add hover elevation to `.lp-card` matching `card-interactive` behavior

### P5 — Adopt Platform Animation System

- Replace `lp-animate` with platform's `animate-slide-up` (same spring curve)
- Use `stagger-children` instead of manual `lp-animate-delay-*` classes
- Add `page-enter` to landing page root
- Add `section-enter` to each section
- Match spring curve: `cubic-bezier(0.16, 1, 0.3, 1)`

### P6 — Adopt Platform Loading States

- Replace `animate-pulse` with `skeleton` class in `LoadingState`
- Replace `bg-gradient-to-br from-gray-100 to-gray-200` with `bg-background`
- Use platform `spinner` class for dynamic section loading

### P7 — Add Missing Interactive Effects

- Add `focus-ring` styling to landing page interactive elements (CTA buttons, nav links, FAQ buttons, gallery buttons)
- Replace `.lp-section-divider` generic gray with `divider-brand` gradient
- Add `transition-smooth` / `transition-spring` to appropriate elements
- Expose `bg-grid-pattern`, `bg-dot-pattern`, `bg-radial-glow` in section style editor

### P8 — Remove All Hardcoded Hex Values from Section Components

This is the most labor-intensive task. Every `style={{ color: primary }}`, `style={{ backgroundColor: \`${primary}40\` }}`, etc. needs to be replaced with CSS variable references or Tailwind classes:

- `style={{ color: primary }}` → `className="lp-text-primary"` (already exists in `styles.ts`)
- `style={{ background: \`linear-gradient(135deg, ${primary}, ${secondary})\` }}`→`className="lp-btn-gradient"` (already exists)
- `style={{ color: '#ffffff' }}` → `className="text-white"` or `style={{ color: 'var(--lp-primary-foreground)' }}`
- `style={{ border: '1px solid rgba(0,0,0,0.06)' }}` → use `var(--lp-border)` variable
- `borderRight: \`4px solid ${colorSecondary}\``→`border-inline-end` + variable

### P9 — Set dir/lang on Landing Page Root

- Add `dir` and `lang` attributes to `.lp-root` based on language context
- This enables the platform's RTL CSS overrides to work within landing pages
- Replace remaining physical `left`/`right` positioning with `start`/`end` logical properties

---

## 7. Files Requiring Changes (Complete List)

| File                                                            | Change Type                                                              | Priority   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------- |
| **NEW: `components/landing/sections/LandingCssInjector.ts`**    | Create CSS variable bridge with HSL conversion + scale generation        | P0         |
| `components/landing/sections/styles.ts`                         | Rewrite color vars, shadows, glass, dark mode, animations, border radius | P0–P5      |
| `components/landing/sections/context.tsx`                       | Add shade generation, HSL conversion                                     | P0         |
| `app/landing/[tenantSlug]/page.tsx`                             | Add dir/lang, use platform loading patterns, inject bridge CSS           | P0, P6, P9 |
| `components/tenants/tabs/landing-page/theme-settings.tsx`       | Add Readex Pro to fonts, dark preview, shade picker                      | P2–P3      |
| `components/landing/sections/HeroSection.tsx`                   | Remove 15+ hardcoded styles, use CSS vars                                | P8         |
| `components/landing/sections/FeaturesSection.tsx`               | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/TestimonialsSection.tsx`           | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/StatisticsSection.tsx`             | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/PricingSection.tsx`                | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/GallerySection.tsx`                | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/ContactSection.tsx`                | Remove hardcoded styles, use form-input pattern                          | P8, P7     |
| `components/landing/sections/AboutSection.tsx`                  | Remove hardcoded styles                                                  | P8         |
| `components/landing/sections/FaqSection.tsx`                    | Remove hardcoded styles, fix border-right → border-inline-end            | P8, P9     |
| `components/landing/sections/LandingHeader.tsx`                 | Fix dark mode, glass effect, use variables                               | P3–P4      |
| `components/landing/sections/LandingFooter.tsx`                 | Use CSS vars for colors                                                  | P8         |
| `components/landing/sections/LandingBanner.tsx`                 | Minor — already configurable                                             | —          |
| `components/landing/sections/OptimizedImage.tsx`                | Replace `animate-pulse` with `skeleton`                                  | P6         |
| `components/landing/dynamic-products-section.tsx`               | Replace default hex, use CSS vars                                        | P8         |
| `components/landing/dynamic-services-section.tsx`               | Replace default hex, use CSS vars                                        | P8         |
| `components/landing/messaging-buttons.tsx`                      | Minor — channel colors are acceptable                                    | —          |
| `components/tenants/tabs/landing-page/section-style-editor.tsx` | Add pattern/glass/focus options                                          | P7         |
| `components/tenants/tabs/landing-page/branding-section.tsx`     | Fix color defaults (#7038BE), add Readex Pro, shade preview              | P0, P2     |
| `components/landing/sections/CustomSection.tsx`                 | Remove hardcoded styles                                                  | P8         |
| `supabase/migrations/20260405_align_landing_page_defaults.sql`  | **Created** — aligns DB defaults with platform (colors, font, theme)     | Done ✓     |

---

## 8. Conclusion

The landing page feature is **functionally complete and well-architected** with good separation of concerns (context, styles, sections, admin editor), strong accessibility patterns (ARIA, keyboard nav, focus traps, reduced motion), and comprehensive admin customization.

However, it was built as a **parallel design system** that shares no code or tokens with the platform's 3-layer UI system documented in `3-layer-ui-system.md`. The core architectural gap is the **bypass of the BrandingCssInjector pipeline**, which means landing pages lack HSL color scales, 3-layer depth, brand-tinted shadows, proper dark mode, and platform animation curves.

**The recommended approach is NOT to merge landing pages into the platform's BrandingCssInjector** (since landing pages need tenant-specific colors, not platform colors). Instead, create a **parallel LandingPageCssInjector** that applies the same _patterns_ (HSL conversion, scale generation, 3-layer depth, semantic variable naming) using tenant-specific _values_. This preserves customization while achieving visual consistency.

**Effort estimate:**

- **P0 (CSS Variable Bridge):** ~1 day — creates the foundation
- **P1–P4 (Core alignment):** ~2–3 days — depth system, typography, dark mode, shadows
- **P5–P7 (Animation/loading/effects):** ~1–2 days — adopt platform patterns
- **P8–P9 (Hardcoded removal + RTL):** ~2–3 days — section-by-section refactor

**Total estimated effort: ~6–9 days** for full alignment while preserving all existing tenant customization capabilities.
