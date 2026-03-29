# HSA UI/UX Design System — Master Guide

> **Single source of truth** for styling, branding, layout direction, and component upgrades across the admin platform.
> Every color, font, shadow, and animation is **brand-reactive** — tenant settings stored in the database update the entire UI at runtime.

---

## Table of Contents

1. [Architecture Pipeline](#1-architecture-pipeline)
2. [Branding Data Model](#2-branding-data-model)
3. [CSS Variable System — Complete Reference](#3-css-variable-system--complete-reference)
4. [The 3-Layer Depth System](#4-the-3-layer-depth-system)
5. [Color System](#5-color-system)
6. [Typography System](#6-typography-system)
7. [Layout Direction — RTL / LTR](#7-layout-direction--rtl--ltr)
8. [Dark Mode System](#8-dark-mode-system)
9. [Animation System](#9-animation-system)
10. [Shadow System](#10-shadow-system)
11. [Glassmorphism](#11-glassmorphism)
12. [Interactive Effects](#12-interactive-effects)
13. [Loading States](#13-loading-states)
14. [Badge & Pill System](#14-badge--pill-system)
15. [Gradient System](#15-gradient-system)
16. [Background Decorators](#16-background-decorators)
17. [Form System](#17-form-system)
18. [Table System](#18-table-system)
19. [Scrollbar & Focus Branding](#19-scrollbar--focus-branding)
20. [Print Styles](#20-print-styles)
21. [Component Upgrade Checklist](#21-component-upgrade-checklist)
22. [Page Template — Full Example](#22-page-template--full-example)
23. [Do's and Don'ts](#23-dos-and-donts)

---

## 1. Architecture Pipeline

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Supabase DB (platform_branding table)                                 │
│       │                                                                │
│  /api/admin/branding  (API route)                                      │
│       │                                                                │
│  BrandingContext  (React context — fetches, normalizes, provides)       │
│       │                                                                │
│  BrandingCssInjector  (client component — side-effect only)            │
│    • hex → HSL conversion                                              │
│    • 10-step color scale generation (50–900)                           │
│    • sets :root CSS custom properties                                  │
│    • loads Google Fonts dynamically                                    │
│    • sets dir="rtl|ltr" and lang="ar|en" on <html>                     │
│    • sets favicon, PWA theme-color, custom CSS                         │
│       │                                                                │
│  :root { --primary, --secondary, --background, --card, ... }           │
│       │                                                                │
│  ┌────┴─────────────────────┬──────────────────────────┐               │
│  │                          │                          │               │
│  tailwind.config.js    globals.css               Component code        │
│  (semantic utilities)  (custom classes)           (Tailwind only)      │
│  └──────────────────────────┴──────────────────────────┘               │
│       │                                                                │
│  Rendered UI                                                           │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Files

| File                                     | Role                                                                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/branding/branding-types.ts`         | `PlatformBranding` TypeScript interface + `PLATFORM_BRANDING_DEFAULTS`                                                                                    |
| `lib/branding/branding-context.tsx`      | React context provider — fetches from `/api/admin/branding`, normalizes JSON, exposes `useBranding()` hook                                                |
| `lib/branding/branding-css-injector.tsx` | Side-effect-only component — converts DB hex → `:root` CSS vars (HSL + hex), loads fonts, sets `dir`/`lang`, watches theme changes via `MutationObserver` |
| `tailwind.config.js`                     | Maps CSS vars → Tailwind utilities (`bg-primary`, `text-secondary-400`, etc.) with full 50–900 color scales                                               |
| `app/globals.css`                        | Fallback `:root` vars, keyframes, all custom utility classes (`shadow-card-soft`, `skeleton`, `glass`, etc.)                                              |

### Golden Rules

1. **Never hardcode a hex/rgb color.** Use `hsl(var(--...))` in raw CSS or a Tailwind semantic class in JSX.
2. **Never set `dir` or `lang` manually.** `BrandingCssInjector` handles direction from the DB config.
3. **Never add a static Google Font `@import` for tenant fonts.** The injector loads them dynamically at runtime.
4. **Prefer Tailwind logical utilities** (`ps-*`, `pe-*`, `ms-*`, `me-*`) over physical `pl-*`/`pr-*` for RTL safety.

---

## 2. Branding Data Model

All values are stored in the `platform_branding` Supabase table and exposed via the `PlatformBranding` interface in `branding-types.ts`. Defaults from `PLATFORM_BRANDING_DEFAULTS` kick in when the DB is unreachable.

### 2.1 Identity & Logos

| Field                    | Default                                   | Notes                                        |
| ------------------------ | ----------------------------------------- | -------------------------------------------- |
| `platform_name`          | `'منصة اينوفا'`                           | Arabic display name                          |
| `platform_name_en`       | `'Enova Platform'`                        | English display name                         |
| `tagline` / `tagline_en` | `'الادارة الذكية'` / `'Smart Management'` |                                              |
| `logo_light_url`         | `/branding/logo-gradient-d.svg`           | Logo shown on light backgrounds              |
| `logo_dark_url`          | `/branding/logo-gradient-w.svg`           | Logo shown on dark backgrounds               |
| `logo_icon_url`          | `null`                                    | Square icon variant                          |
| `favicon_url`            | `null`                                    | Injected into `<link rel="icon">` at runtime |

### 2.2 Brand Colors (Light + Dark)

Each color has a **light-mode** value and an optional **dark-mode** override. If the dark override is `null`, the light value is used for both themes.

| Field                      | Default (Light)    | Dark Override                               |
| -------------------------- | ------------------ | ------------------------------------------- |
| `color_primary`            | `#7038BE` (purple) | `color_primary_dark` → `null`               |
| `color_primary_foreground` | `#FFFFFF`          | `color_primary_dark_foreground` → `#FFFFFF` |
| `color_secondary`          | `#42C4BE` (teal)   | `color_secondary_dark` → `null`             |
| `color_accent`             | `#4F5BD5` (indigo) | `color_accent_dark` → `null`                |
| `color_gradient_from`      | `#7038BE`          | `color_gradient_from_dark` → `null`         |
| `color_gradient_to`        | `#42C4BE`          | `color_gradient_to_dark` → `null`           |

### 2.3 Design System Layers (Light + Dark)

**Background Layer** (App Canvas):

| Field                                | Light Default | Dark Default |
| ------------------------------------ | ------------- | ------------ |
| `bg_light` / `bg_dark`               | `#FAFAFA`     | `#0A0A0A`    |
| `bg_light_subtle` / `bg_dark_subtle` | `#F5F5F5`     | `#141414`    |
| `bg_light_muted` / `bg_dark_muted`   | `#E5E5E5`     | `#1F1F1F`    |

**Surface Layer** (Cards, Panels, Tables):

| Field                                              | Light Default | Dark Default |
| -------------------------------------------------- | ------------- | ------------ |
| `surface_light` / `surface_dark`                   | `#FFFFFF`     | `#1A1A1A`    |
| `surface_light_variant` / `surface_dark_variant`   | `#FAFAFA`     | `#262626`    |
| `surface_light_elevated` / `surface_dark_elevated` | `#FFFFFF`     | `#2E2E2E`    |

**Component Layer** (Interactive Elements):

| Field                                                    | Light Default | Dark Default |
| -------------------------------------------------------- | ------------- | ------------ |
| `component_bg_light` / `component_bg_dark`               | `#FFFFFF`     | `#1C1C1C`    |
| `component_bg_light_muted` / `component_bg_dark_muted`   | `#F5F5F5`     | `#2A2A2A`    |
| `component_bg_light_subtle` / `component_bg_dark_subtle` | `#EBEBEB`     | `#404040`    |

**Borders & Dividers:**

| Field                                        | Light Default | Dark Default |
| -------------------------------------------- | ------------- | ------------ |
| `border_light` / `border_dark`               | `#E5E5E5`     | `#2E2E2E`    |
| `border_light_subtle` / `border_dark_subtle` | `#F0F0F0`     | `#1F1F1F`    |
| `divider_light` / `divider_dark`             | `#E5E5E5`     | `#2E2E2E`    |

**Text Colors (Foreground):**

| Field                     | Default                 |
| ------------------------- | ----------------------- |
| `text_dark` (on light bg) | `#0A0A0A`               |
| `text_dark_muted`         | `rgba(10,10,10,0.7)`    |
| `text_dark_subtle`        | `rgba(10,10,10,0.5)`    |
| `text_light` (on dark bg) | `#FFFFFF`               |
| `text_light_muted`        | `rgba(255,255,255,0.7)` |
| `text_light_subtle`       | `rgba(255,255,255,0.5)` |

### 2.4 Typography

| Field          | Default        |
| -------------- | -------------- |
| `font_heading` | `'Readex Pro'` |
| `font_body`    | `'Readex Pro'` |

### 2.5 Language & Direction

| Field                   | Default | Notes                                                             |
| ----------------------- | ------- | ----------------------------------------------------------------- |
| `default_language`      | `'ar'`  | Sets `<html lang="...">`                                          |
| `default_direction`     | `'rtl'` | Sets `<html dir="...">` and `<body dir="...">`                    |
| `auto_detect_direction` | `true`  | When `true`, overrides direction based on language (Arabic → RTL) |

### 2.6 Other

| Field               | Notes                                                                    |
| ------------------- | ------------------------------------------------------------------------ |
| `pwa_theme_color`   | Injected into `<meta name="theme-color">`                                |
| `custom_css`        | Raw CSS injected as `<style id="brand-custom-css">` — enterprise feature |
| `show_powered_by`   | Footer branding toggle                                                   |
| Landing page fields | Hero, features, about, nav, footer, social — all configurable from DB    |

---

## 3. CSS Variable System — Complete Reference

The `BrandingCssInjector` sets **both hex and HSL** variants on `:root`. Tailwind uses the HSL versions; you can use the hex versions for edge cases.

### 3.1 HSL Variables (used by Tailwind via `hsl(var(--...))`)

**Semantic Colors:**

| Variable               | Tailwind Class                   | Source                               |
| ---------------------- | -------------------------------- | ------------------------------------ |
| `--primary`            | `bg-primary`, `text-primary`     | `color_primary` hex → HSL            |
| `--primary-foreground` | `text-primary-foreground`        | `color_primary_foreground` hex → HSL |
| `--secondary`          | `bg-secondary`, `text-secondary` | `color_secondary` hex → HSL          |
| `--accent`             | `bg-accent`, `text-accent`       | `color_accent` hex → HSL             |
| `--destructive`        | `bg-destructive`                 | Static: `0 72% 51%`                  |
| `--success`            | `bg-success`                     | Static: `145 63% 42%`                |
| `--warning`            | `bg-warning`                     | Static: `30 100% 48%`                |

**Color Scales** (generated automatically from each brand color):

```
--primary-50 … --primary-900       →   bg-primary-50 … bg-primary-900
--secondary-50 … --secondary-900   →   bg-secondary-50 … bg-secondary-900
--accent-50 … --accent-900         →   bg-accent-50 … bg-accent-900
```

Scale generation algorithm (from `BrandingCssInjector`):

- **50**: lightness + 45% (max 95%)
- **100–400**: progressively darker toward base
- **500**: base color (same as `--primary`)
- **600–900**: progressively darker, 900 gains +10% saturation

**Layout Colors:**

| Variable             | Tailwind Class          | Source                                                 |
| -------------------- | ----------------------- | ------------------------------------------------------ |
| `--background`       | `bg-background`         | `bg_light` / `bg_dark`                                 |
| `--foreground`       | `text-foreground`       | `text_dark` / `text_light`                             |
| `--card`             | `bg-card`               | `surface_light` / `surface_dark`                       |
| `--card-foreground`  | `text-card-foreground`  | Same as foreground                                     |
| `--popover`          | `bg-popover`            | `surface_light_elevated` / `surface_dark_elevated`     |
| `--muted`            | `bg-muted`              | `component_bg_light_muted` / `component_bg_dark_muted` |
| `--muted-foreground` | `text-muted-foreground` | `text_dark_muted` / `text_light_muted`                 |
| `--border`           | `border-border`         | `border_light` / `border_dark`                         |
| `--input`            | `bg-input`              | `component_bg_light` / `component_bg_dark`             |
| `--ring`             | `ring-ring`             | Same as `--primary`                                    |

**Chart Colors:**

| Variable    | Source                         |
| ----------- | ------------------------------ |
| `--chart-1` | `--primary`                    |
| `--chart-2` | `--secondary`                  |
| `--chart-3` | `--accent`                     |
| `--chart-4` | `36 100% 50%` (orange, static) |
| `--chart-5` | `0 72% 51%` (red, static)      |

### 3.2 Hex Variables (for direct use outside Tailwind)

| Variable                     | Source                                                   |
| ---------------------------- | -------------------------------------------------------- |
| `--brand-primary`            | `color_primary` raw hex                                  |
| `--brand-primary-foreground` | `color_primary_foreground` raw hex                       |
| `--brand-secondary`          | `color_secondary` raw hex                                |
| `--brand-accent`             | `color_accent` raw hex                                   |
| `--brand-gradient-from`      | `color_gradient_from` raw hex                            |
| `--brand-gradient-to`        | `color_gradient_to` raw hex                              |
| `--background-hex`           | `bg_light` / `bg_dark` raw hex                           |
| `--background-subtle`        | `bg_light_subtle` / `bg_dark_subtle`                     |
| `--background-muted`         | `bg_light_muted` / `bg_dark_muted`                       |
| `--surface`                  | `surface_light` / `surface_dark`                         |
| `--surface-variant`          | `surface_light_variant` / `surface_dark_variant`         |
| `--surface-elevated`         | `surface_light_elevated` / `surface_dark_elevated`       |
| `--component-bg`             | `component_bg_light` / `component_bg_dark`               |
| `--component-bg-muted`       | `component_bg_light_muted` / `component_bg_dark_muted`   |
| `--component-bg-subtle`      | `component_bg_light_subtle` / `component_bg_dark_subtle` |
| `--border-hex`               | `border_light` / `border_dark`                           |
| `--border-subtle`            | `border_light_subtle` / `border_dark_subtle`             |
| `--divider`                  | `divider_light` / `divider_dark`                         |
| `--foreground-hex`           | `text_dark` / `text_light`                               |
| `--foreground-muted`         | `text_dark_muted` / `text_light_muted`                   |
| `--foreground-subtle`        | `text_dark_subtle` / `text_light_subtle`                 |

### 3.3 Font Variables

| Variable               | Tailwind Class | Default        |
| ---------------------- | -------------- | -------------- |
| `--brand-font-heading` | `font-heading` | `'Readex Pro'` |
| `--brand-font-body`    | `font-sans`    | `'Readex Pro'` |

### 3.4 Other Variables

| Variable   | Default  |
| ---------- | -------- |
| `--radius` | `0.5rem` |

---

## 4. The 3-Layer Depth System

Every page is built from exactly **3 depth layers**. Do not mix them.

| Layer             | CSS Class       | Purpose                                                | Shadow             | Border                      |
| ----------------- | --------------- | ------------------------------------------------------ | ------------------ | --------------------------- |
| **1 — Canvas**    | `bg-background` | Page root / scroll container                           | None               | None                        |
| **2 — Surface**   | `bg-card`       | Floating content sections, tables, cards               | `shadow-card-soft` | None (shadow creates depth) |
| **3 — Component** | `bg-muted/40`   | Toolbars, filter bars, recessed areas inside a surface | None               | Optional `border-border/50` |

### How the layers map to CSS variables

```
Layer 1 (Canvas)    →  --background / --background-subtle / --background-muted
Layer 2 (Surface)   →  --card (--surface) / --surface-variant / --surface-elevated
Layer 3 (Component) →  --muted (--component-bg-muted) / --component-bg / --component-bg-subtle
```

### Visual Rule

```
Canvas (lightest) → Surface (white/card) → Component (recessed/muted)
         ↑ no shadow         ↑ shadow-card-soft         ↑ no shadow
```

---

## 5. Color System

### 5.1 Semantic Color Usage

| Intent                 | Tailwind                                     | Variable                      |
| ---------------------- | -------------------------------------------- | ----------------------------- |
| **Primary action**     | `bg-primary text-primary-foreground`         | `--primary`                   |
| **Secondary/accent**   | `bg-secondary`, `bg-accent`                  | `--secondary`, `--accent`     |
| **Danger / delete**    | `bg-destructive text-destructive-foreground` | `--destructive`               |
| **Success / complete** | `bg-success text-success-foreground`         | `--success`                   |
| **Warning / caution**  | `bg-warning text-warning-foreground`         | `--warning`                   |
| **Tinted background**  | `bg-primary/10`, `bg-success/10`             | Use Tailwind opacity modifier |

### 5.2 Color Scales (50–900)

Use scales for subtle tints and depth. Available for `primary`, `secondary`, and `accent`:

```tsx
{
  /* Very light tint background */
}
<div className="bg-primary-50 text-primary-900">...</div>;

{
  /* Medium emphasis */
}
<div className="bg-primary-100 border border-primary-200">...</div>;

{
  /* Dark variant */
}
<div className="bg-primary-800 text-white">...</div>;
```

### 5.3 Chart Colors

For data visualizations, use the semantic chart tokens:

```tsx
className = "fill-chart-1"; // primary
className = "fill-chart-2"; // secondary
className = "fill-chart-3"; // accent
className = "fill-chart-4"; // orange
className = "fill-chart-5"; // red
```

---

## 6. Typography System

### 6.1 Font Families

| Tailwind       | Variable               | Default Font     | Use For                     |
| -------------- | ---------------------- | ---------------- | --------------------------- |
| `font-sans`    | `--brand-font-body`    | Readex Pro       | Body text, UI elements      |
| `font-heading` | `--brand-font-heading` | Readex Pro       | `<h1>`–`<h6>`, hero titles  |
| `font-mono`    | (static)               | system monospace | Code blocks, technical data |

Fonts are loaded **dynamically** by `BrandingCssInjector` via Google Fonts. The CSS also declares `h1`–`h6` to use `--brand-font-heading` automatically.

### 6.2 Font Feature Settings

The body uses OpenType features `cv02`, `cv03`, `cv04`, `cv11` for refined character rendering.

### 6.3 RTL Font Fallbacks

When `dir="rtl"`, the font stack falls back to Arabic-optimized fonts:

```
Readex Pro → Cairo → Tajawal → Almarai → system
```

### 6.4 Usage

```tsx
<h1 className="font-heading text-3xl font-bold">Page Title</h1>
<p className="font-sans text-sm text-muted-foreground">Description</p>
<code className="font-mono text-xs">API_KEY</code>
```

---

## 7. Layout Direction — RTL / LTR

### 7.1 How It Works

`BrandingCssInjector` reads `default_direction` and `default_language` from branding config and sets:

```html
<html dir="rtl" lang="ar">
  <body dir="rtl"></body>
</html>
```

If `auto_detect_direction` is `true`, the language is checked: Arabic → RTL, otherwise → LTR.

### 7.2 CSS RTL Overrides (globals.css)

The following physical utilities are automatically mirrored for `[dir="rtl"]`:

| LTR Class                 | RTL Behavior                |
| ------------------------- | --------------------------- |
| `ml-2`, `ml-4`, `ml-auto` | Becomes `margin-right`      |
| `mr-2`, `mr-4`, `mr-auto` | Becomes `margin-left`       |
| `pl-2`, `pl-4`            | Becomes `padding-right`     |
| `pr-2`, `pr-4`            | Becomes `padding-left`      |
| `left-0`                  | Becomes `right: 0`          |
| `right-0`                 | Becomes `left: 0`           |
| `border-l`                | Becomes `border-right`      |
| `border-r`                | Becomes `border-left`       |
| `text-left`               | Becomes `text-align: right` |
| `text-right`              | Becomes `text-align: left`  |

### 7.3 RTL Animation Reversal

Slide animations are automatically flipped:

| Class                    | LTR Direction     | RTL Direction         |
| ------------------------ | ----------------- | --------------------- |
| `animate-slide-in-right` | Slides from right | Slides from **left**  |
| `animate-slide-in-left`  | Slides from left  | Slides from **right** |

Utility class `rtl:rotate-180` is available for icon flipping under `[dir="rtl"]`.

### 7.4 Best Practices

- **Prefer logical utilities**: `ps-4` (padding-start), `pe-4` (padding-end), `ms-auto` (margin-start-auto).
- **Avoid** hardcoded `left`/`right` in inline styles.
- **Test** every new page in both directions.

---

## 8. Dark Mode System

### 8.1 Toggle Mechanism

Dark mode is triggered by adding class `dark` to `<html>` or setting `data-theme="dark"`.

`tailwind.config.js` uses `darkMode: ['class']` — Tailwind's `dark:` prefix activates when `<html class="dark">`.

### 8.2 Runtime Theme Watching

`BrandingCssInjector` watches for theme changes via:

- **MutationObserver** on `<html>` for `class` and `data-theme` attribute changes.
- **`prefers-color-scheme`** media query listener.

When the theme toggles, **all** CSS variables are re-computed with the appropriate light/dark values from the branding config.

### 8.3 Dark-Specific Overrides in globals.css

Custom classes with `.dark` prefix handle dark mode adjustments:

```css
.dark .shadow-card-soft {
  /* stronger opacity shadows */
}
.dark .status-badge.open {
  /* higher opacity background */
}
.dark .table-cell {
  /* uses --foreground */
}
```

### 8.4 Usage

```tsx
{
  /* Tailwind dark: prefix */
}
<div className="bg-card dark:bg-card">...</div>;

{
  /* Automatic — semantic vars already switch */
}
<div className="bg-background text-foreground">Always correct</div>;
```

Because `BrandingCssInjector` re-sets `--background`, `--card`, `--foreground`, etc. on theme change, **most components need no `dark:` prefix** — the semantic variables handle it.

---

## 9. Animation System

### 9.1 Entrance Animations (add on mount)

| Class                    | Keyframe                   | Duration | Easing       |
| ------------------------ | -------------------------- | -------- | ------------ |
| `animate-fade-in`        | `fadeIn`                   | 0.35s    | ease-out     |
| `animate-slide-up`       | `slideUp` (+20px → 0)      | 0.4s     | spring curve |
| `animate-slide-down`     | `slideDown` (-16px → 0)    | 0.35s    | spring curve |
| `animate-slide-in-right` | `slideInRight` (+24px → 0) | 0.4s     | spring curve |
| `animate-slide-in-left`  | `slideInLeft` (-24px → 0)  | 0.4s     | spring curve |
| `animate-zoom-in`        | `zoomIn` (scale 0.94 → 1)  | 0.3s     | spring curve |
| `page-enter`             | `slideUp`                  | 0.5s     | spring curve |
| `section-enter`          | `fadeIn`                   | 0.45s    | ease-out     |

Spring curve: `cubic-bezier(0.16, 1, 0.3, 1)`.

### 9.2 Staggered Lists

Add `stagger-children` to the **parent**. Children get automatic incremental delays:

| Child Index | Delay |
| ----------- | ----- |
| 1st         | 0ms   |
| 2nd         | 60ms  |
| 3rd         | 120ms |
| 4th         | 180ms |
| 5th         | 240ms |
| 6th         | 300ms |
| 7th+        | 360ms |

```tsx
<div className="grid grid-cols-4 gap-4 stagger-children">
  {items.map((item) => (
    <Card key={item.id} className="animate-slide-up shadow-card-soft" />
  ))}
</div>
```

### 9.3 Continuous Animations

| Class            | Effect                                          | Duration  |
| ---------------- | ----------------------------------------------- | --------- |
| `animate-float`  | Gentle vertical float                           | 3s loop   |
| `animate-wiggle` | Shake/wobble                                    | 1s loop   |
| `pulse-soft`     | Opacity 1 → 0.65 → 1                            | 2.4s loop |
| `ping-dot`       | Pulsing ring expanding outward (via `::before`) | 1.5s loop |

### 9.4 Tailwind Config Animations

These are registered in `tailwind.config.js` and usable as `animate-*`:

| Tailwind Class           | Effect                     |
| ------------------------ | -------------------------- |
| `animate-accordion-down` | Expand accordion content   |
| `animate-accordion-up`   | Collapse accordion content |
| `animate-fade-in`        | Fade + slight slide        |
| `animate-slide-in-right` | Full slide from right      |
| `animate-pulse-soft`     | Subtle opacity pulse       |

---

## 10. Shadow System

All shadows are **brand-tinted** — they use `hsl(var(--primary))` with low opacity. This means every tenant's shadows subtly match their brand color.

### 10.1 Shadow Classes

| Class                           | Use On                             | Hover Effect                   |
| ------------------------------- | ---------------------------------- | ------------------------------ |
| `shadow-card-soft`              | Layer 2 surfaces (tables, cards)   | Lifts 3px + intensifies shadow |
| `shadow-elevated`               | Modals, dialogs, dropdown popovers | No hover (static)              |
| `shadow-sm` + `hover:shadow-md` | Small interactive buttons          | Standard Tailwind              |

### 10.2 shadow-card-soft Details

- Removes `border` (`border: none !important`)
- 3-layer shadow: subtle close + medium mid + diffuse far
- Hover: `translateY(-3px)` + stronger opacity
- Dark mode: higher opacity values for visibility
- Transition: 0.4s spring curve

### 10.3 shadow-elevated Details

- Includes a subtle 1px ring (`0 0 0 1px`) for definition
- Dark mode: stronger opacity
- No hover animation — used on static overlays

---

## 11. Glassmorphism

Use on overlays, navbars, or floating toolbars over a background image/gradient:

| Class          | Background Opacity | Blur | Saturate |
| -------------- | ------------------ | ---- | -------- |
| `glass-subtle` | 50% (background)   | 8px  | —        |
| `glass`        | 70% (card)         | 16px | 180%     |
| `glass-strong` | 85% (card)         | 24px | 200%     |

```tsx
<nav className="glass sticky top-0 z-50 border-b border-border/30">...</nav>
```

---

## 12. Interactive Effects

| Class                      | Behavior                                                           |
| -------------------------- | ------------------------------------------------------------------ |
| `card-interactive`         | Pointer cursor + translateY(-3px) + brand-tinted shadow on hover   |
| `card-hover`               | Same as `card-interactive` — use on non-semantic wrappers          |
| `icon-badge`               | Circular `primary/10` bg, `primary` text, scales 1.1× on hover     |
| `tag-pill`                 | Small rounded pill with `muted` bg + `border`, 0.7rem text         |
| `transition-smooth`        | `all 0.3s cubic-bezier(0.4, 0, 0.2, 1)`                            |
| `transition-spring`        | `all 0.5s cubic-bezier(0.16, 1, 0.3, 1)`                           |
| `transition-colors-smooth` | Color/bg/border only, 0.2s ease                                    |
| `divider-brand`            | Horizontal 2px gradient line (transparent → primary → transparent) |

---

## 13. Loading States

### 13.1 Skeleton

Replace bare `animate-pulse` with the semantic `skeleton` class (shimmer wave via `::after`):

```tsx
{
  /* Before */
}
<div className="h-4 w-24 bg-muted animate-pulse rounded" />;

{
  /* After */
}
<div className="skeleton h-4 w-24" />;
```

### 13.2 Shimmer

Full-width shimmer bar for loading bars:

```tsx
<div className="shimmer h-4 w-full rounded-md" />
```

### 13.3 Spinner

Brand-colored spinning circle. Replaces manual `border-2 border-primary ...`:

```tsx
<div className="spinner" />          {/* 20×20px */}
<div className="spinner spinner-sm" /> {/* 14×14px */}
<div className="spinner spinner-lg" /> {/* 32×32px */}
```

---

## 14. Badge & Pill System

### 14.1 Status Badges

Apply class `status-badge` + status modifier:

| Modifier       | Light BG     | Color              | Dark BG      |
| -------------- | ------------ | ------------------ | ------------ |
| `.open`        | `primary/10` | `primary`          | `primary/20` |
| `.in-progress` | `warning/10` | `warning`          | `warning/20` |
| `.resolved`    | `success/10` | `success`          | `success/20` |
| `.closed`      | `muted`      | `muted-foreground` | `muted/50`   |

### 14.2 Priority Badges

Apply class `priority-badge` + priority modifier:

| Modifier    | Light BG         | Color         | Dark BG          |
| ----------- | ---------------- | ------------- | ---------------- |
| `.critical` | `destructive/12` | `destructive` | `destructive/22` |
| `.high`     | `destructive/7`  | `destructive` | `destructive/16` |
| `.medium`   | `warning/10`     | `warning`     | `warning/20`     |
| `.low`      | `success/10`     | `success`     | `success/20`     |

### 14.3 Icon Badge & Tag Pill

```tsx
{
  /* Icon badge — circular, primary-tinted, scales on hover */
}
<div className="icon-badge">
  <Settings className="w-5 h-5" />
</div>;

{
  /* Tag pill — small label with muted bg + border */
}
<span className="tag-pill">Category</span>;
```

---

## 15. Gradient System

All gradients use `--brand-gradient-from` and `--brand-gradient-to`, which default to primary → secondary.

### 15.1 Solid Gradient Background

```tsx
<div className="brand-gradient rounded-2xl p-8 text-white">Hero content</div>
```

Aliases: `brand-gradient`, `hsa-gradient`.

### 15.2 Gradient Text

```tsx
<h1 className="text-gradient font-heading text-5xl font-bold">Platform Name</h1>
```

Aliases: `text-gradient`, `brand-gradient-text`, `hsa-gradient-text`.

### 15.3 Animated Gradient

Shifts 300% background position on a 6s loop:

```tsx
<div className="brand-gradient-animated rounded-2xl p-8 text-white">
  CTA banner
</div>
```

---

## 16. Background Decorators

| Class             | Effect                                   | Use On                      |
| ----------------- | ---------------------------------------- | --------------------------- |
| `bg-grid-pattern` | 40px grid lines at `border/40` opacity   | Page headers, hero sections |
| `bg-dot-pattern`  | 20px dot grid at `border/50` opacity     | Empty state backgrounds     |
| `bg-radial-glow`  | Radial gradient at top with `primary/7%` | Hero section tops           |

```tsx
<section className="relative bg-background">
  <div className="absolute inset-0 bg-radial-glow pointer-events-none" />
  <div className="relative z-10">Content</div>
</section>
```

---

## 17. Form System

### 17.1 Custom Form Classes

| Class        | Purpose                                                                       |
| ------------ | ----------------------------------------------------------------------------- |
| `form-group` | Flex column container with `gap-0.5rem`                                       |
| `form-label` | 0.875rem, weight 500, `foreground` color                                      |
| `form-input` | Full-width, `--radius` corners, `--border` border, transitions on hover/focus |
| `form-error` | 0.75rem `destructive` color text                                              |

### 17.2 Form Input Behavior

- **Hover**: border → `primary/40`
- **Focus**: border → `primary`, ring → `0 0 0 3px primary/12`
- **Placeholder**: `muted-foreground/70`

```tsx
<div className="form-group">
  <label className="form-label">Email</label>
  <input className="form-input" placeholder="user@example.com" />
  <span className="form-error">Required field</span>
</div>
```

---

## 18. Table System

### 18.1 Custom Table Classes

| Class                         | Styles                                                                 |
| ----------------------------- | ---------------------------------------------------------------------- |
| `table-header`                | Uppercase, 0.7rem, weight 600, `muted-foreground` color, `muted/50` bg |
| `table-cell`                  | 0.875rem, `foreground` color, bottom border at `border/60`             |
| `table-row:hover .table-cell` | Row hover → `primary/3%` background tint                               |

### 18.2 RTL Tables

`table-header` uses `text-align: left` by default. When `[dir="rtl"]`, the global `.text-left { text-align: right }` override applies. Prefer Tailwind `text-start` class for explicit alignment.

---

## 19. Scrollbar & Focus Branding

### 19.1 Scrollbar

- Width: 5px
- Track: transparent
- Thumb: `primary/25%`, hover `primary/45%`
- Border-radius: 99px (pill-shaped)

### 19.2 Focus Rings

All interactive elements (`button`, `a`, `input`, `textarea`, `select`, `[tabindex]`) get:

- **`focus-visible`**: 2px solid `primary/80%`, offset 2px, border-radius 4px

The `focus-ring` utility class provides the same ring on demand.

---

## 20. Print Styles

```css
@media print {
  .no-print {
    display: none !important;
  }
  .print-only {
    display: block !important;
  }
  .shadow-card-soft,
  .shadow-elevated {
    box-shadow: none !important;
  }
}
```

---

## 21. Component Upgrade Checklist

Use this checklist when upgrading any existing component to the design system:

| Component                          | Required Changes                                               |
| ---------------------------------- | -------------------------------------------------------------- |
| **`card.tsx`**                     | Add `shadow-card-soft rounded-2xl`, remove `border`            |
| **`dialog.tsx`** content           | Add `shadow-elevated animate-zoom-in`                          |
| **`sheet.tsx`** content            | Add `animate-slide-in-right`                                   |
| **`dropdown-menu.tsx`**            | Add `shadow-elevated animate-slide-down`                       |
| **Badge / Pill**                   | Use `icon-badge` or `tag-pill`                                 |
| **Skeleton loader**                | Replace `animate-pulse bg-gray-*` with `skeleton h-N w-N`      |
| **Page root `<div>`**              | Add `page-enter bg-background`                                 |
| **Stat card grid**                 | Add `stagger-children` on parent                               |
| **Form inputs**                    | Use `form-input` or ensure hover/focus transitions             |
| **Any hardcoded color**            | Replace with semantic Tailwind class or `hsl(var(--...))`      |
| **`pl-*`/`pr-*` spacing**          | Replace with `ps-*`/`pe-*` for RTL safety                      |
| **`left-*`/`right-*` positioning** | Replace with `start-*`/`end-*` for RTL safety                  |
| **`ml-*`/`mr-*` margin**           | Replace with `ms-*`/`me-*` for RTL safety                      |
| **Static font imports**            | Remove — fonts are loaded by `BrandingCssInjector`             |
| **`border` on cards**              | Remove — `shadow-card-soft` includes `border: none !important` |
| **`animate-pulse bg-gray-200`**    | Replace with `skeleton` class                                  |

### Upgrade Verification

After upgrading a component, verify:

1. Switch theme to **dark mode** — colors should auto-adapt
2. Switch direction to **RTL** — layout should mirror correctly
3. Check that **brand colors** are used (not hardcoded hex)
4. Verify **entrance animations** play on mount
5. Confirm **hover states** have transitions (not instant)
6. Test **focus-visible** ring on keyboard navigation

---

## 22. Page Template — Full Example

```tsx
{/* LAYER 1 — Canvas */}
<div className="min-h-screen bg-background page-enter px-6 py-8 space-y-8">

  {/* Page Header */}
  <header className="flex items-end justify-between border-b border-border/40 pb-6">
    <div className="space-y-1">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full
                      bg-primary/10 text-primary text-xs font-semibold
                      border border-primary/20">
        <Icon className="w-3.5 h-3.5" /> Section Label
      </div>
      <h1 className="text-3xl font-heading font-bold text-foreground">Page Title</h1>
      <p className="text-muted-foreground">Short description of this page.</p>
    </div>
    <div className="flex gap-3">
      <Button variant="outline" className="shadow-sm">Secondary Action</Button>
      <Button className="shadow-md">Primary Action</Button>
    </div>
  </header>

  {/* Stat Cards — Layer 2 Surface, staggered entrance */}
  <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-children">
    <StatCard className="animate-slide-up shadow-card-soft" ... />
    <StatCard className="animate-slide-up shadow-card-soft" ... />
    <StatCard className="animate-slide-up shadow-card-soft" ... />
    <StatCard className="animate-slide-up shadow-card-soft" ... />
  </section>

  {/* LAYER 2 — Main Surface */}
  <section className="bg-card rounded-2xl shadow-card-soft overflow-hidden">

    {/* Surface Header */}
    <div className="px-6 py-5 border-b border-border/40 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <div className="icon-badge"><Icon className="w-5 h-5" /></div>
        <div>
          <h2 className="text-lg font-semibold">Section Title</h2>
          <p className="text-sm text-muted-foreground">Sub-description.</p>
        </div>
      </div>

      {/* LAYER 3 — Toolbar recess inside surface */}
      <div className="flex items-center gap-2 bg-muted/40 p-1.5 rounded-xl">
        <Input className="bg-background shadow-sm w-56" placeholder="Search..." />
        <SelectField ... />
      </div>
    </div>

    {/* Table / Content — no extra wrapper needed */}
    <div className="bg-card">
      <DataTable ... />
    </div>

  </section>

</div>
```

---

## 23. Do's and Don'ts

| Do                                                     | Don't                                                 |
| ------------------------------------------------------ | ----------------------------------------------------- |
| Use `bg-card shadow-card-soft` for Layer 2 surfaces    | Add `border` to surface cards                         |
| Use `bg-muted/40` for Layer 3 recessed toolbars        | Give Layer 3 a shadow                                 |
| Use `stagger-children` on grids/lists                  | Animate every child manually with custom delays       |
| Use `skeleton` for loading placeholders                | Use `animate-pulse bg-gray-200`                       |
| Use `text-gradient` for hero titles                    | Hardcode a color in `style={{}}`                      |
| Use `page-enter` on every page root                    | Skip entrance animations                              |
| Use `ps-*`/`pe-*`/`ms-*`/`me-*` for spacing            | Use physical `pl-*`/`pr-*`/`ml-*`/`mr-*`              |
| Use `font-heading` for headings                        | Import a Google Font directly in a component          |
| Use semantic colors (`bg-primary`, `text-destructive`) | Use raw color names (`bg-purple-500`, `text-red-600`) |
| Use `hsl(var(--primary))` in raw CSS                   | Write `#7038BE` anywhere in component code            |
| Let `BrandingCssInjector` set direction                | Manually set `dir="rtl"` on elements                  |
| Use `shadow-card-soft` for branded shadows             | Use plain `shadow-lg` or `shadow-xl`                  |
| Use `form-input` or ensure focus transitions           | Leave inputs without focus/hover states               |
| Test in RTL + dark mode after every change             | Only test in LTR light mode                           |
