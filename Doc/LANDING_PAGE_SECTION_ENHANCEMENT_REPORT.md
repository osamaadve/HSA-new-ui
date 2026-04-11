# Landing Page Section-by-Section Enhancement Report

> **Date**: 2025-04-05  
> **Scope**: Audit every landing page section component against admin settings, CSS variable system, and modern UI/UX standards  
> **Goal**: Map consistency gaps, propose advanced enhancements, identify missing admin settings, and provide a wiring roadmap

---

## Table of Contents

1. [System Architecture Summary](#1-system-architecture-summary)
2. [Settings ↔ Sections Consistency Matrix](#2-settings--sections-consistency-matrix)
3. [Section-by-Section Audit](#3-section-by-section-audit)
   - [3.1 HeroSection](#31-herosection)
   - [3.2 FeaturesSection](#32-featuressection)
   - [3.3 ServicesSection](#33-servicessection)
   - [3.4 ProductsSection](#34-productssection)
   - [3.5 AboutSection](#35-aboutsection)
   - [3.6 StatisticsSection](#36-statisticssection)
   - [3.7 TestimonialsSection](#37-testimonialssection)
   - [3.8 FaqSection](#38-faqsection)
   - [3.9 ContactSection](#39-contactsection)
   - [3.10 GallerySection](#310-gallerysection)
   - [3.11 PricingSection](#311-pricingsection)
   - [3.12 CustomSection](#312-customsection)
   - [3.13 LandingHeader](#313-landingheader)
   - [3.14 LandingFooter](#314-landingfooter)
   - [3.15 LandingBanner](#315-landingbanner)
4. [Cross-Cutting Issues](#4-cross-cutting-issues)
5. [New Admin Settings Proposals](#5-new-admin-settings-proposals)
6. [Enhancement Roadmap](#6-enhancement-roadmap)
7. [Implementation Strategy per Section](#7-implementation-strategy-per-section)
8. [Database & RPC Analysis](#8-database--rpc-analysis)

---

## 1. System Architecture Summary

### Current Flow

```
Admin Editor (branding-section.tsx + theme-settings.tsx + section-style-editor.tsx)
       ↓ form.setValue() → LandingPageConfig (DB)
       ↓
page.tsx (renderer)
       ↓ extractTheme(config)  → LandingTheme { primary, secondary, accent, background, primaryRgb, secondaryRgb }
       ↓ generateLandingCssVariables(config) → CSS vars (.lp-root scope)
       ↓ generateThemeStyles(theme_settings)  → Typography, spacing, card, animation vars
       ↓
<style>{landingStyles}</style>  ← Global utility classes (lp-card, lp-glass, lp-animate, etc.)
<style>{cssVars}</style>         ← Color HSL scales, 3-layer depth, brand shadows
<style>{themeStyles}</style>     ← Typography, spacing, border-radius, card-style vars
       ↓
SectionRenderer → routes to HeroSection / FeaturesSection / etc.
```

### CSS Variable Layers

| Layer                    | Source                                           | Variables                                                                                                  |
| ------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Color (HSL + scales)** | `landing-css-injector.ts`                        | `--lp-primary`, `--lp-primary-50`…`900`, `--lp-primary-hex`, `--lp-primary-rgb`, same for secondary/accent |
| **3-Layer Depth**        | `landing-css-injector.ts`                        | `--lp-bg`, `--lp-card-bg`, `--lp-border-hex`, `--lp-text`, `--lp-text-muted`, `--lp-surface`, shadows      |
| **Typography**           | `styles.ts → generateThemeStyles()`              | `--lp-heading-font`, `--lp-body-font`, `--lp-heading-weight`, `--lp-base-font-size`, `--lp-line-height`    |
| **Spacing**              | `styles.ts → generateThemeStyles()`              | `--lp-section-padding`, `--lp-container-width`                                                             |
| **Style**                | `styles.ts → generateThemeStyles()`              | `--lp-border-radius`, `--lp-shadow`, `--lp-card-border`, `--lp-card-shadow`, `--lp-animation-speed`        |
| **Section-level**        | `section-style-editor.tsx` via `style_overrides` | background, padding, layout, animation, visibility per section                                             |

### Admin Settings Tabs

| Tab                   | File                       | Controls                                                                                                                                          |
| --------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Branding**          | `branding-section.tsx`     | Logo, color presets, 4 hex colors (primary/secondary/accent/bg), font family                                                                      |
| **Theme Settings**    | `theme-settings.tsx`       | Heading/body fonts, weight, size, line-height, text-muted/border/cardBg colors, spacing, border-radius, shadow, card-style, animations, dark mode |
| **Per-Section Style** | `section-style-editor.tsx` | Background (color/gradient/image), padding, alignment, maxWidth, columns, animation type/delay, visibility per breakpoint                         |
| **Header**            | `header-settings.tsx`      | Style, sticky, logo, nav items, social, CTA, height, layout, theme toggle, language                                                               |
| **Footer**            | `footer-settings.tsx`      | Style, logo, copyright, columns, social, contact, bgColor, textColor                                                                              |
| **Banner**            | `banner-settings.tsx`      | Enabled, text, link, bgColor, textColor, dismissible, icon, position                                                                              |
| **Hero**              | `hero-settings-editor.tsx` | Layout, background, CTAs, decorations, media, text color                                                                                          |

---

## 2. Settings ↔ Sections Consistency Matrix

### Legend

- ✅ Properly uses CSS vars / admin settings
- ⚠️ Partial — uses some vars but has hardcoded fallbacks or bypasses settings
- ❌ Does not respect the setting at all
- ➖ Not applicable

| Setting                           | Hero                                       | Features                                  | Services            | Products            | About          | Stats                                 | Testimonials             | FAQ                             | Contact                            | Gallery                    | Pricing                     | Custom         | Header                  | Footer              |
| --------------------------------- | ------------------------------------------ | ----------------------------------------- | ------------------- | ------------------- | -------------- | ------------------------------------- | ------------------------ | ------------------------------- | ---------------------------------- | -------------------------- | --------------------------- | -------------- | ----------------------- | ------------------- |
| **--lp-heading-font**             | ✅ via `.lp-hero-title`                    | ✅ `.lp-section-title`                    | ✅                  | ✅                  | ✅             | ⚠️ `font-heading` class               | ✅                       | ✅                              | ✅                                 | ✅                         | ⚠️ `font-heading` class     | ✅             | ❌ inline gradient text | ❌ no font var      |
| **--lp-body-font**                | ✅ via `.lp-root *`                        | ✅                                        | ✅                  | ✅                  | ✅             | ✅                                    | ✅                       | ✅                              | ⚠️ form inputs use `bg-card` class | ✅                         | ✅                          | ✅             | ✅                      | ✅                  |
| **--lp-border-radius**            | ❌ hardcoded `rounded-full`, `rounded-2xl` | ❌ class `rounded-2xl` via `.lp-card` var | ✅ via `.lp-card`   | ✅ via `.lp-card`   | ➖             | ❌ hardcoded `rounded-2xl`            | ✅ via `.lp-card`        | ❌ hardcoded `borderRadius: 12` | ⚠️ hardcoded `rounded-xl`          | ❌ hardcoded `rounded-2xl` | ✅ via `.lp-card`           | ➖             | ❌ hardcoded            | ❌ hardcoded        |
| **--lp-card-shadow**              | ➖                                         | ✅ via `.lp-card`                         | ✅ via `.lp-card`   | ✅ via `.lp-card`   | ➖             | ❌ no shadow var                      | ✅ via `.lp-card`        | ❌ no card class                | ✅ via `.lp-card`                  | ❌ hardcoded `boxShadow`   | ✅ `.lp-card` + overrides   | ➖             | ❌                      | ❌                  |
| **--lp-card-border**              | ➖                                         | ✅ via `.lp-card`                         | ✅                  | ✅                  | ➖             | ❌                                    | ✅                       | ❌ hardcoded `rgba(0,0,0,0.06)` | ✅                                 | ❌                         | ⚠️ recommended overrides    | ➖             | ❌                      | ❌                  |
| **--lp-section-padding**          | ❌ via minHeight                           | ⚠️ hardcoded `py-24`                      | ⚠️ `py-24`          | ⚠️ `py-24`          | ⚠️ `py-24`     | ⚠️ `py-24`                            | ⚠️ `py-24`               | ⚠️ `py-24`                      | ⚠️ `py-24`                         | ⚠️ `py-24`                 | ⚠️ `py-24`                  | ⚠️ `py-24`     | ➖                      | ➖                  |
| **--lp-container-width**          | ❌ hardcoded `max-w-7xl`                   | ❌ `max-w-6xl`                            | ❌ `max-w-6xl`      | ❌ `max-w-6xl`      | ❌ `max-w-4xl` | ❌ `max-w-6xl`                        | ❌ `max-w-6xl`           | ❌ `max-w-3xl`                  | ❌ `max-w-4xl`                     | ❌ `max-w-6xl`             | ❌ `max-w-6xl`              | ❌ `max-w-4xl` | `max-w-7xl`             | `max-w-6xl`         |
| **--lp-animation-speed**          | ❌                                         | ❌                                        | ❌                  | ❌                  | ❌             | ❌                                    | ❌                       | ❌                              | ❌                                 | ❌                         | ❌                          | ❌             | ❌                      | ➖                  |
| **style_overrides (per-section)** | ❌ not wired                               | ✅ getSectionStyles                       | ⚠️ spread but wrong | ⚠️ spread but wrong | ⚠️ raw spread  | ❌ spread wrong                       | ⚠️ raw spread            | ⚠️ spread wrong                 | ⚠️ raw spread                      | ⚠️ raw spread              | ⚠️ spread wrong             | ⚠️ raw spread  | ➖                      | ➖                  |
| **Dark mode**                     | ⚠️ mostly works                            | ✅ via utility classes                    | ✅                  | ✅                  | ✅             | ⚠️ hardcoded `rgba(255,255,255,0.75)` | ⚠️ hardcoded hex borders | ⚠️ hardcoded `rgba` borders     | ⚠️ form inputs partial             | ✅                         | ⚠️ hardcoded `rgba` borders | ✅             | ⚠️                      | ⚠️ hardcoded colors |

---

## 3. Section-by-Section Audit

### 3.1 HeroSection

**File**: `components/landing/sections/HeroSection.tsx` (329 lines)

#### Current State

- Rich feature set: multiple layouts, backgrounds (color/gradient/image/video), CTAs, decorations, badge, split layout
- Uses `theme` prop destructured colors directly for inline styles
- Has `HeroEnhancedContent` type with many options

#### Consistency Issues

| Issue  | Severity | Detail                                                                                                      |
| ------ | -------- | ----------------------------------------------------------------------------------------------------------- |
| **H1** | HIGH     | `--lp-section-padding` / `--lp-container-width` ignored — uses inline `minHeight` and hardcoded `max-w-7xl` |
| **H2** | HIGH     | `style_overrides` not consumed at all — `getSectionStyles()` never called                                   |
| **H3** | MEDIUM   | CTA button uses `var(--lp-card-bg)` for bg but hardcodes primary hex for text color via `theme.primary`     |
| **H4** | MEDIUM   | `borderRadius` on CTAs/images hardcoded (`rounded-full`, `rounded-2xl`) — should use `--lp-border-radius`   |
| **H5** | LOW      | `textShadow: '0 2px 30px rgba(0,0,0,0.15)'` is hardcoded, not adaptive to dark/light                        |
| **H6** | LOW      | Subheading `fontSize: '1.25rem'` and `maxWidth: '600px'` hardcoded                                          |

#### UI/UX Enhancement Opportunities

- **E1**: Add animated typing/morphing text effect for headline (admin toggle)
- **E2**: Add particle/mesh background option (lightweight canvas)
- **E3**: Scroll indicator arrow at bottom (admin toggle)
- **E4**: Badge could support icon + custom positioning
- **E5**: Parallax scroll depth for blobs/decorations
- **E6**: Add `blur` ring glow effect on CTA buttons on hover

#### New Admin Settings Needed

- `hero.showScrollIndicator: boolean`
- `hero.headingEffect: 'none' | 'typing' | 'gradient-shift'`
- `hero.ctaBorderRadius: 'theme' | 'full' | 'md'` (override or follow `--lp-border-radius`)

---

### 3.2 FeaturesSection

**File**: `components/landing/sections/FeaturesSection.tsx` (82 lines)

#### Current State

- Clean implementation using CSS utility classes (`lp-heading-gradient`, `lp-icon-bg`, `lp-card`)
- Properly uses `getSectionStyles()`, `getSectionContainerStyles()`, `getSectionOverlayStyles()`, `getSectionVisibilityClass()`
- **Best-practice reference** among all sections

#### Consistency Issues

| Issue  | Severity | Detail                                                                                                                           |
| ------ | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **F1** | MEDIUM   | `py-24 px-6` hardcoded — should use `lp-section` class (which applies `--lp-section-padding`) but also has `py-24` overriding it |
| **F2** | MEDIUM   | `max-w-6xl` hardcoded — should use `lp-container` class for `--lp-container-width`                                               |
| **F3** | LOW      | Grid is always 3-col on lg — doesn't respect `style_overrides.layout.columns`                                                    |
| **F4** | LOW      | Icon bg size `w-16 h-16` hardcoded — no admin control                                                                            |

#### UI/UX Enhancement Opportunities

- **E1**: Add layout variants: **grid** (current), **horizontal cards**, **icon-left with description**, **bento grid**
- **E2**: Add feature card hover state with accent border-left/right animation
- **E3**: Support Lucide icon names (rendered dynamically) instead of emoji-only
- **E4**: Optional "Learn more" link per feature item
- **E5**: Stagger animation on scroll (Intersection Observer like Stats section)

#### New Admin Settings Needed

- `features.layout: 'grid' | 'horizontal' | 'bento' | 'icon-left'`
- `features.iconStyle: 'rounded' | 'circle' | 'square' | 'none'`
- `features.showLearnMore: boolean`
- Per-feature `link_url` field in FeatureItem type

---

### 3.3 ServicesSection

**File**: `components/landing/sections/ServicesSection.tsx` (90 lines)

#### Current State

- Supports both static items and dynamic catalog via `DynamicServicesSection`
- Card structure similar to Features but slightly different icon sizing

#### Consistency Issues

| Issue  | Severity | Detail                                                                                                                                        |
| ------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **S1** | HIGH     | Background uses raw `theme.primary + '08'` hex concatenation — breaks with 3-char hex, should use `hsl(var(--lp-primary) / 0.03)`             |
| **S2** | HIGH     | `style_overrides` spread directly as style (`...section.style_overrides`) — this is the raw DB object, not processed via `getSectionStyles()` |
| **S3** | MEDIUM   | Doesn't use `getSectionVisibilityClass()` or `getSectionOverlayStyles()`                                                                      |
| **S4** | MEDIUM   | `py-24` hardcoded, not using `--lp-section-padding`                                                                                           |
| **S5** | LOW      | `DynamicServicesSection` receives raw hex colors — not CSS var aware                                                                          |

#### UI/UX Enhancement Opportunities

- **E1**: Add service card image support (thumbnail above title)
- **E2**: Add "view all services" CTA link at bottom
- **E3**: Category filter tabs for services
- **E4**: Horizontal scroll carousel variant on mobile

#### New Admin Settings Needed

- `services.showViewAll: boolean` + `services.viewAllUrl: string`
- `services.showImage: boolean`
- `services.mobileLayout: 'grid' | 'carousel'`

---

### 3.4 ProductsSection

**File**: `components/landing/sections/ProductsSection.tsx` (101 lines)

#### Current State

- Similar to Services — supports static and dynamic catalog
- Has price display and badge support
- Uses `lp-badge` CSS class (not defined in `styles.ts`)

#### Consistency Issues

| Issue  | Severity | Detail                                                                        |
| ------ | -------- | ----------------------------------------------------------------------------- |
| **P1** | HIGH     | Same hex concatenation issue (`${secondary}08`)                               |
| **P2** | HIGH     | Same `...section.style_overrides` raw spread issue                            |
| **P3** | MEDIUM   | `lp-badge` class used but **never defined** in `styles.ts` — renders unstyled |
| **P4** | MEDIUM   | No `getSectionStyles()` usage                                                 |
| **P5** | LOW      | Product images not supported in static items                                  |

#### UI/UX Enhancement Opportunities

- **E1**: Product card with image, hover "Quick View" overlay
- **E2**: Price with strikethrough "was price" for discounts
- **E3**: Add-to-cart or "Enquire" button per product
- **E4**: Category tabs / filter bar
- **E5**: Product badge with custom colors (sale, new, hot)

#### New Admin Settings Needed

- `ProductItem.image_url: string`
- `ProductItem.was_price: string` (strikethrough)
- `ProductItem.cta_text: string` + `ProductItem.cta_url: string`
- `products.showPrices: boolean`
- `products.cardLayout: 'vertical' | 'horizontal'`

---

### 3.5 AboutSection

**File**: `components/landing/sections/AboutSection.tsx` (44 lines)

#### Current State

- Simplest section — just heading + description with gradient accent bar
- Uses `theme.primary` and `theme.accent` directly for accent bar inline style

#### Consistency Issues

| Issue  | Severity | Detail                                                                       |
| ------ | -------- | ---------------------------------------------------------------------------- |
| **A1** | MEDIUM   | `style_overrides` spread raw, not via `getSectionStyles()`                   |
| **A2** | MEDIUM   | Accent bar uses inline `primary`/`accent` hex — should use CSS gradient vars |
| **A3** | LOW      | `py-24` hardcoded                                                            |
| **A4** | LOW      | No image support, no columns                                                 |

#### UI/UX Enhancement Opportunities

- **E1**: Add optional image/video alongside text (split layout)
- **E2**: Support rich text / multiple paragraphs
- **E3**: Team member mini-grid below description
- **E4**: Timeline variant for company history
- **E5**: Milestone/achievement badges inline

#### New Admin Settings Needed

- `about.layout: 'centered' | 'split-image-right' | 'split-image-left' | 'timeline'`
- `about.image_url: string`
- `about.showAccentBar: boolean`

---

### 3.6 StatisticsSection

**File**: `components/landing/sections/StatisticsSection.tsx` (172 lines)

#### Current State

- Full gradient background with animated counters (Intersection Observer)
- Sophisticated number parsing for prefixes/suffixes
- Uses `lp-glass-dark` class (**not defined** in `styles.ts`)

#### Consistency Issues

| Issue   | Severity | Detail                                                                                  |
| ------- | -------- | --------------------------------------------------------------------------------------- |
| **ST1** | HIGH     | Background uses raw hex gradient (`${primary}…${secondary}`) — not CSS var based        |
| **ST2** | HIGH     | `lp-glass-dark` class **undefined** — stat cards have no visible glass effect           |
| **ST3** | MEDIUM   | Text color hardcoded `rgba(255,255,255,0.75)` — breaks if bg is light                   |
| **ST4** | MEDIUM   | `style_overrides` spread wrong (same pattern)                                           |
| **ST5** | MEDIUM   | `font-heading` and `font-extrabold` classes — not guaranteed to use `--lp-heading-font` |
| **ST6** | LOW      | Counter uses `ar-SA` locale hardcoded — should use i18n context                         |

#### UI/UX Enhancement Opportunities

- **E1**: Optional icon per stat (currently supported but with raw text, not Lucide)
- **E2**: Circular progress / radial chart variant
- **E3**: Allow background type choice (gradient / color / image) like hero
- **E4**: Horizontal strip variant vs grid

#### New Admin Settings Needed

- `statistics.backgroundType: 'gradient' | 'color' | 'transparent'`
- `statistics.counterDuration: number` (ms)
- `statistics.layout: 'grid' | 'strip'`

---

### 3.7 TestimonialsSection

**File**: `components/landing/sections/TestimonialsSection.tsx` (111 lines)

#### Current State

- Cards with quote marks, avatars, star ratings
- Avatar fallback with gradient initial circle
- Uses `lp-card` class properly

#### Consistency Issues

| Issue  | Severity | Detail                                                                          |
| ------ | -------- | ------------------------------------------------------------------------------- |
| **T1** | MEDIUM   | Quote mark uses inline hex with opacity (`${primary}40`) — should use HSL alpha |
| **T2** | MEDIUM   | Avatar border uses raw hex (`border: 3px solid ${primary}`) — not var based     |
| **T3** | MEDIUM   | `style_overrides` raw spread                                                    |
| **T4** | LOW      | `py-24` hardcoded                                                               |
| **T5** | LOW      | Star color uses `theme.accent` directly                                         |

#### UI/UX Enhancement Opportunities

- **E1**: Carousel/slider variant with auto-scroll
- **E2**: Large quote card (single testimonial spotlight) + small grid
- **E3**: Video testimonial support (thumbnail + play button)
- **E4**: Company logo next to testimonial author
- **E5**: Masonry layout for varying content lengths

#### New Admin Settings Needed

- `testimonials.layout: 'grid' | 'carousel' | 'spotlight'`
- `testimonials.autoScroll: boolean`
- `testimonials.showRating: boolean`
- `TestimonialItem.company_logo: string`
- `TestimonialItem.video_url: string`

---

### 3.8 FaqSection

**File**: `components/landing/sections/FaqSection.tsx` (152 lines)

#### Current State

- Proper accordion with keyboard navigation (ArrowUp/Down/Home/End)
- `aria-expanded`, `aria-controls` — good a11y
- Uses `colorSecondary` passed directly, not CSS vars

#### Consistency Issues

| Issue    | Severity | Detail                                                                                                  |
| -------- | -------- | ------------------------------------------------------------------------------------------------------- |
| **FAQ1** | HIGH     | Border uses `rgba(0,0,0,0.06)` — hardcoded, not `--lp-border-hex`                                       |
| **FAQ2** | HIGH     | `borderRadius: 12` hardcoded px — ignores `--lp-border-radius`                                          |
| **FAQ3** | HIGH     | `borderRight: 4px solid ${colorSecondary}` — in RTL should be `borderLeft` or use `border-inline-start` |
| **FAQ4** | MEDIUM   | Background hex concatenation `${primary}05`                                                             |
| **FAQ5** | MEDIUM   | `style_overrides` spread wrong                                                                          |
| **FAQ6** | LOW      | Chevron `▼` is a text char — should use Lucide `ChevronDown` for consistency                            |

#### UI/UX Enhancement Opportunities

- **E1**: Search/filter FAQ items
- **E2**: Category tabs for grouped FAQs
- **E3**: "Was this helpful?" feedback per answer
- **E4**: Expandable answer with rich text / HTML support
- **E5**: "Contact us" CTA at bottom if question not found

#### New Admin Settings Needed

- `faq.showSearch: boolean`
- `faq.categories: string[]`
- `faq.showContactCta: boolean`
- `FaqItem.category: string`

---

### 3.9 ContactSection

**File**: `components/landing/sections/ContactSection.tsx` (344 lines)

#### Current State

- Full contact form with validation
- Messaging buttons integration
- Contact info cards (email, phone, address)

#### Consistency Issues

| Issue  | Severity | Detail                                                                                                                        |
| ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **C1** | MEDIUM   | Form inputs use `bg-card` / `border-border` Tailwind classes — not LP CSS vars, so dark mode depends on global Tailwind theme |
| **C2** | MEDIUM   | Input border uses inline `${colorPrimary}30` hex opacity                                                                      |
| **C3** | MEDIUM   | `style_overrides` raw spread                                                                                                  |
| **C4** | LOW      | Submit button gradient uses raw hex, not `lp-btn-gradient` class                                                              |
| **C5** | LOW      | Error/success states use Tailwind `bg-success/10` — not LP-scoped                                                             |

#### UI/UX Enhancement Opportunities

- **E1**: Embedded Google Maps
- **E2**: Working hours display
- **E3**: File attachment in form
- **E4**: Social proof ("usually responds within 24h") micro-copy
- **E5**: Floating contact card variant (side-by-side with form)
- **E6**: Form field customization (add/remove fields, required toggle)

#### New Admin Settings Needed

- `contact.mapEmbed: string` (Google Maps embed URL)
- `contact.workingHours: { day: string; hours: string }[]`
- `contact.responseTimeText: string`
- `contact.formFields: { name: string; type: string; required: boolean }[]`

---

### 3.10 GallerySection

**File**: `components/landing/sections/GallerySection.tsx` (247 lines)

#### Current State

- Grid + lightbox with zoom, keyboard nav, counter
- Hover overlay with caption reveal
- Uses `OptimizedImage` component

#### Consistency Issues

| Issue  | Severity | Detail                                                                                              |
| ------ | -------- | --------------------------------------------------------------------------------------------------- |
| **G1** | MEDIUM   | Gallery item `boxShadow: '0 4px 20px rgba(0,0,0,0.06)'` hardcoded — should use `--lp-shadow-subtle` |
| **G2** | MEDIUM   | `rounded-2xl` hardcoded on gallery items — ignores `--lp-border-radius`                             |
| **G3** | MEDIUM   | `style_overrides` raw spread                                                                        |
| **G4** | LOW      | Lightbox controls use `bg-card text-card-foreground/10` — should be LP-scoped                       |
| **G5** | LOW      | Grid columns hardcoded `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` — not admin configurable         |

#### UI/UX Enhancement Opportunities

- **E1**: Masonry layout option
- **E2**: Category/tag filter tabs
- **E3**: Infinite scroll or "Load more" for large galleries
- **E4**: Video items in gallery (with play button overlay)
- **E5**: Image aspect ratio choice (square, 4:3, 16:9)

#### New Admin Settings Needed

- `gallery.layout: 'grid' | 'masonry'`
- `gallery.columns: 2 | 3 | 4`
- `gallery.aspectRatio: 'square' | '4:3' | '16:9' | 'auto'`
- `GalleryItem.type: 'image' | 'video'`
- `GalleryItem.video_url: string`

---

### 3.11 PricingSection

**File**: `components/landing/sections/PricingSection.tsx` (151 lines)

#### Current State

- Card with gradient header for recommended plan
- Feature list with gradient checkmarks
- CTA buttons with outline/filled variants

#### Consistency Issues

| Issue   | Severity | Detail                                                                              |
| ------- | -------- | ----------------------------------------------------------------------------------- |
| **PR1** | HIGH     | Recommended card border uses raw hex `2px solid ${primary}` — not `--lp-border-hex` |
| **PR2** | HIGH     | Non-recommended border `rgba(0,0,0,0.06)` hardcoded                                 |
| **PR3** | MEDIUM   | Background hex concatenation `${primary}05`                                         |
| **PR4** | MEDIUM   | `style_overrides` spread wrong                                                      |
| **PR5** | MEDIUM   | `font-heading font-extrabold` — not guaranteed to use heading font var              |
| **PR6** | LOW      | `scale(1.05)` on recommended — should be a CSS var for consistency                  |

#### UI/UX Enhancement Opportunities

- **E1**: Monthly/yearly toggle with price switch animation
- **E2**: "Save X%" badge on yearly plans
- **E3**: Comparison table toggle view
- **E4**: Animated feature list entrance
- **E5**: "Most popular" badge with ribbon design
- **E6**: Currency/pricing localization

#### New Admin Settings Needed

- `pricing.showToggle: boolean` (monthly/yearly)
- `PricingItem.yearly_price: string`
- `PricingItem.save_badge: string`
- `pricing.layout: 'cards' | 'table'`

---

### 3.12 CustomSection

**File**: `components/landing/sections/CustomSection.tsx` (31 lines)

#### Current State

- Minimal: heading + description only
- Uses `lp-heading-gradient` and `text-muted-foreground`

#### Consistency Issues

| Issue   | Severity | Detail                       |
| ------- | -------- | ---------------------------- |
| **CU1** | MEDIUM   | `style_overrides` raw spread |
| **CU2** | LOW      | `py-24` hardcoded            |
| **CU3** | LOW      | No rich content support      |

#### UI/UX Enhancement Opportunities

- **E1**: Rich HTML content rendering (sanitized)
- **E2**: Embed support (YouTube, Vimeo, Maps)
- **E3**: Custom CTA button
- **E4**: Image/icon support
- **E5**: Code block / markdown rendering for technical pages

#### New Admin Settings Needed

- `custom.contentType: 'text' | 'html' | 'embed'`
- `custom.embedUrl: string`
- `custom.ctaText: string` + `custom.ctaUrl: string`

---

### 3.13 LandingHeader

**File**: `components/landing/sections/LandingHeader.tsx` (472 lines)

#### Current State

- Full-featured: logo, nav, social, CTA, theme toggle, language, mobile menu
- Multiple layouts (logo-right, logo-center, logo-left)
- Focus trap for mobile menu

#### Consistency Issues

| Issue   | Severity | Detail                                                                           |
| ------- | -------- | -------------------------------------------------------------------------------- |
| **HD1** | MEDIUM   | Nav link color uses raw `secondary` hex — not `--lp-secondary-hex` CSS var       |
| **HD2** | MEDIUM   | Header glass effect border `rgba(0,0,0,0.06)` hardcoded                          |
| **HD3** | MEDIUM   | Social icons are emoji strings — not real SVG icons                              |
| **HD4** | LOW      | Mobile menu `slideInRight` animation re-declared inline — already in `styles.ts` |
| **HD5** | LOW      | CTA `rounded-full` hardcoded                                                     |

#### UI/UX Enhancement Opportunities

- **E1**: Scroll-triggered header background change (transparent → solid)
- **E2**: Active nav item indicator based on scroll position
- **E3**: Mega menu support for sub-navigation
- **E4**: Real SVG social icons instead of emoji
- **E5**: Header announcement bar integration (merge with banner?)

#### New Admin Settings Needed

- `header.scrollEffect: 'none' | 'solid-on-scroll' | 'shrink'`
- `header.activeIndicator: boolean`

---

### 3.14 LandingFooter

**File**: `components/landing/sections/LandingFooter.tsx` (225 lines)

#### Current State

- Three styles: simple, centered, columns
- Social links, contact info, copyright
- Gradient top border

#### Consistency Issues

| Issue   | Severity | Detail                                                        |
| ------- | -------- | ------------------------------------------------------------- |
| **FT1** | MEDIUM   | All colors are raw hex — no CSS var usage at all              |
| **FT2** | MEDIUM   | `txtColor + '99'` / `'cc'` / `'20'` hex opacity concatenation |
| **FT3** | LOW      | Logo filter `brightness(0) invert(1)` — fragile               |
| **FT4** | LOW      | Social icons are emoji                                        |

#### UI/UX Enhancement Opportunities

- **E1**: Newsletter subscription input
- **E2**: Back-to-top button
- **E3**: App store badge links
- **E4**: Payment method icons
- **E5**: Animated gradient border on hover links

#### New Admin Settings Needed

- `footer.showNewsletter: boolean`
- `footer.showBackToTop: boolean`
- `footer.appLinks: { store: 'apple' | 'google'; url: string }[]`

---

### 3.15 LandingBanner

**File**: `components/landing/sections/LandingBanner.tsx` (89 lines)

#### Current State

- Simple bar with text, link, icon, dismiss
- Position (top/bottom) support via page.tsx
- localStorage dismiss with 24h TTL

#### Consistency Issues

| Issue  | Severity | Detail                                                                |
| ------ | -------- | --------------------------------------------------------------------- |
| **B1** | MEDIUM   | Default bgColor `#3B82F6` — doesn't use platform primary              |
| **B2** | LOW      | Dismiss button uses `bg-card text-card-foreground/20` — not LP-scoped |

#### UI/UX Enhancement Opportunities

- **E1**: Countdown timer for time-limited offers
- **E2**: Multiple banner types (info, warning, promo)
- **E3**: Animated text entrance
- **E4**: Custom dismiss duration setting

#### New Admin Settings Needed

- `banner.type: 'info' | 'warning' | 'promo'`
- `banner.countdownDate: string` (ISO date)
- `banner.dismissDuration: number` (hours)

---

## 4. Cross-Cutting Issues

### 4.1 `style_overrides` Wiring (Critical)

**Problem**: Only `FeaturesSection` properly uses `getSectionStyles()`, `getSectionContainerStyles()`, etc. All other sections either:

- Spread `style_overrides` directly as `style` prop (invalid — it's not a CSS object, it's a structured config)
- Ignore it completely (HeroSection)

**Fix**: Every section must call the style helper functions from `styles.ts`:

```typescript
const sectionStyles = getSectionStyles(section.style_overrides);
const containerStyles = getSectionContainerStyles(section.style_overrides);
const overlayStyles = getSectionOverlayStyles(section.style_overrides);
const visibilityClass = getSectionVisibilityClass(section.style_overrides);
const animationClass = getSectionAnimationClass(section.style_overrides);
```

### 4.2 Section Padding & Container Width

**Problem**: Every section hardcodes `py-24 px-6` and `max-w-6xl` (or similar). The admin settings for `sectionPadding` and `containerWidth` generate `--lp-section-padding` and `--lp-container-width` CSS vars via `generateThemeStyles()`, and the `.lp-section` / `.lp-container` classes consume them — but sections don't use these classes consistently.

**Fix**: Replace all `py-24 px-6` with the `lp-section` class (already defined). Replace all `max-w-Xll mx-auto` with `lp-container` class.

### 4.3 Hex Opacity Concatenation

**Problem**: Many sections do `${primary}08` or `${hex}40` to create semi-transparent colors. This breaks with 3-character hex codes and doesn't use the HSL system.

**Fix**: Use `hsl(var(--lp-primary) / 0.03)` pattern instead, or use `rgba(var(--lp-primary-rgb), 0.03)`.

### 4.4 Border Radius Consistency

**Problem**: `--lp-border-radius` is defined and the `.lp-card` class uses it, but many elements use hardcoded `rounded-2xl`, `rounded-xl`, `rounded-full`, or inline `borderRadius: 12`.

**Fix**: Create additional utility classes:

```css
.lp-rounded {
  border-radius: var(--lp-border-radius);
}
.lp-rounded-lg {
  border-radius: calc(var(--lp-border-radius) * 2);
}
.lp-rounded-full {
  border-radius: 9999px;
}
```

### 4.5 Missing CSS Classes

| Class            | Used In                      | Status          |
| ---------------- | ---------------------------- | --------------- |
| `lp-glass-dark`  | StatisticsSection            | **NOT DEFINED** |
| `lp-badge`       | ProductsSection              | **NOT DEFINED** |
| `lp-slide-right` | `getSectionAnimationClass()` | **NOT DEFINED** |
| `lp-scale`       | `getSectionAnimationClass()` | **NOT DEFINED** |

### 4.6 RTL Issues

- FAQ section uses `borderRight` instead of `borderInlineStart`
- Some sections use `text-end` inconsistently
- Gallery lightbox navigation arrows may be reversed

### 4.7 Social Icons

Both Header and Footer use emoji strings for social icons. These render inconsistently across platforms and don't match the modern design system. Should use SVG icon components.

---

## 5. New Admin Settings Proposals

### 5.1 Global Settings (theme-settings.tsx)

| Setting           | Path                       | Type      | Default | Purpose                                 |
| ----------------- | -------------------------- | --------- | ------- | --------------------------------------- |
| Heading gradient  | `style.headingGradient`    | `boolean` | `true`  | Toggle gradient vs solid color headings |
| Glass effect      | `style.glassEffect`        | `boolean` | `true`  | Toggle glassmorphism globally           |
| Section dividers  | `style.showDividers`       | `boolean` | `true`  | Show/hide dividers between sections     |
| Hover lift        | `style.hoverLift`          | `boolean` | `true`  | Enable card hover translateY effect     |
| Scroll animations | `animations.scrollTrigger` | `boolean` | `true`  | Intersection Observer animations        |

### 5.2 Per-Section Settings (section-style-editor.tsx additions)

| Setting        | Path             | Type                  | Purpose                         |
| -------------- | ---------------- | --------------------- | ------------------------------- | ------------ | ----------------------------- | -------------------------------------- |
| Layout variant | `layout.variant` | enum per section type | Section-specific layout options |
| Card variant   | `cardStyle`      | `'default'            | 'glass'                         | 'flat'       | 'outlined'`                   | Override global card style per section |
| Heading style  | `headingStyle`   | `'gradient'           | 'solid'                         | 'underline'` | Per-section heading treatment |

---

## 6. Enhancement Roadmap

### Phase 1: Consistency Fixes (Foundation)

**Priority**: CRITICAL — Must be done before any visual enhancements

| #   | Task                                                                                   | Effort | Files            |
| --- | -------------------------------------------------------------------------------------- | ------ | ---------------- |
| 1.1 | Wire `getSectionStyles()` + helpers into ALL 11 sections                               | Medium | 11 section files |
| 1.2 | Replace `py-24 px-6` → `lp-section` class in all sections                              | Small  | 11 files         |
| 1.3 | Replace `max-w-Xll mx-auto` → `lp-container` class                                     | Small  | 11 files         |
| 1.4 | Fix hex opacity concatenation → HSL alpha vars                                         | Medium | 6 files          |
| 1.5 | Define missing CSS classes (`lp-glass-dark`, `lp-badge`, `lp-scale`, `lp-slide-right`) | Small  | `styles.ts`      |
| 1.6 | Fix RTL issues (`borderRight` → `borderInlineStart`)                                   | Small  | `FaqSection.tsx` |
| 1.7 | Add `lp-rounded` utility classes                                                       | Small  | `styles.ts`      |
| 1.8 | Replace hardcoded border-radius values with CSS var usage                              | Medium | 8 files          |

### Phase 2: Modern UI Enhancements (Visual Upgrade)

| #    | Task                                                                     | Effort | Impact                    |
| ---- | ------------------------------------------------------------------------ | ------ | ------------------------- |
| 2.1  | Add Intersection Observer scroll animations to all sections (like Stats) | Medium | High — professional feel  |
| 2.2  | Implement carousel/slider variant for Testimonials                       | Medium | High — common expectation |
| 2.3  | Add monthly/yearly toggle to Pricing                                     | Medium | High — SaaS standard      |
| 2.4  | Replace emoji social icons with SVG components                           | Small  | Medium — polished look    |
| 2.5  | Add split-layout variant to About section                                | Medium | Medium                    |
| 2.6  | Add masonry layout to Gallery                                            | Medium | Medium                    |
| 2.7  | Scroll-triggered header solid background                                 | Small  | Medium                    |
| 2.8  | Enhanced CTA button styles (glow, shimmer, gradient-shift)               | Small  | Medium                    |
| 2.9  | Product cards with image support                                         | Medium | High                      |
| 2.10 | FAQ search/filter                                                        | Medium | Medium                    |

### Phase 3: Advanced Admin Settings

| #   | Task                                                                  | Effort | Impact             |
| --- | --------------------------------------------------------------------- | ------ | ------------------ |
| 3.1 | Add layout variant selector per section in `section-style-editor.tsx` | Medium | High — admin power |
| 3.2 | Section card style override in style editor                           | Small  | Medium             |
| 3.3 | Heading style override per section                                    | Small  | Low                |
| 3.4 | Gallery columns & aspect ratio settings                               | Small  | Medium             |
| 3.5 | Contact form field customization                                      | Large  | High               |
| 3.6 | Hero text effects admin controls                                      | Medium | Medium             |
| 3.7 | Pricing toggle admin controls                                         | Small  | High               |
| 3.8 | Footer newsletter & back-to-top settings                              | Small  | Medium             |

---

## 7. Implementation Strategy per Section

### How to Enhance a Section (Step-by-Step Template)

For each section, follow this order:

#### Step 1: Fix Consistency (Phase 1)

```typescript
// 1. Import style helpers
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass } from './styles'

// 2. Use them in the component
const sectionStyles = getSectionStyles(section.style_overrides)
const containerStyles = getSectionContainerStyles(section.style_overrides)
const overlayStyles = getSectionOverlayStyles(section.style_overrides)
const visibilityClass = getSectionVisibilityClass(section.style_overrides)

// 3. Apply to JSX — use lp-section and lp-container classes
<section className={`lp-section px-6 relative ${visibilityClass}`} style={sectionStyles}>
    {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}
    <div className="lp-container mx-auto text-center relative z-10" style={containerStyles}>
```

#### Step 2: Fix Colors

```typescript
// Replace: background: `linear-gradient(180deg, ${background} 0%, ${primary}08 100%)`
// With:
// Option A (CSS var):
style={{ background: `linear-gradient(180deg, var(--lp-bg) 0%, hsl(var(--lp-primary) / 0.03) 100%)` }}

// Option B (for inline where needed):
style={{ background: `linear-gradient(180deg, var(--lp-bg) 0%, rgba(var(--lp-primary-rgb), 0.03) 100%)` }}
```

#### Step 3: Fix Border Radius

```typescript
// Replace: rounded-2xl, rounded-xl, borderRadius: 12
// With: Use .lp-card (for cards) or style={{ borderRadius: 'var(--lp-border-radius)' }}
```

#### Step 4: Add Scroll Animation (Phase 2)

```typescript
// Add IntersectionObserver pattern (copy from StatisticsSection)
const sectionRef = useRef<HTMLElement>(null);
const [isVisible, setIsVisible] = useState(false);

useEffect(() => {
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.disconnect();
      }
    },
    { threshold: 0.2 },
  );
  if (sectionRef.current) observer.observe(sectionRef.current);
  return () => observer.disconnect();
}, []);
```

#### Step 5: Add Layout Variants (Phase 2-3)

```typescript
// Read layout from section content or style_overrides
const layout =
  section.content?.layout || section.style_overrides?.layout?.variant || "grid";

// Switch render based on layout
switch (layout) {
  case "carousel":
    return renderCarousel();
  case "horizontal":
    return renderHorizontal();
  default:
    return renderGrid();
}
```

#### Step 6: Wire Admin Settings (Phase 3)

- Add new fields to `LandingPageSection` content type
- Add UI controls in `section-item-editors.tsx` or `section-style-editor.tsx`
- Read in section component

---

## Summary Priority List

| Priority    | Count | Description                                               |
| ----------- | ----- | --------------------------------------------------------- |
| 🔴 CRITICAL | 5     | `style_overrides` wiring, hex concat, missing CSS classes |
| 🟠 HIGH     | 12    | Section padding/container, border-radius, raw hex colors  |
| 🟡 MEDIUM   | 18    | Dark mode gaps, form input styling, emoji icons           |
| 🟢 LOW      | 15    | Hardcoded font sizes, text shadows, locale                |

**Recommended start**: Phase 1 (consistency) for ALL sections first, then Phase 2 enhancements section-by-section starting with the highest-impact: **Hero → Features → Testimonials → Pricing → Contact**.

---

## 8. Database & RPC Analysis

### 8.1 Current DB Schema

#### Tables

| Table                   | Purpose                   | Key Columns                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `landing_page_configs`  | Main config per tenant    | `id`, `tenant_id`, `logo_url`, `logo_position`, `color_primary/secondary/accent/background`, `font_family`, `page_title`, `meta_description`, `meta_keywords[]`, `cta_*`, `status`, `published_at`, **`theme_settings` (JSONB)**, **`header_settings` (JSONB)**, **`footer_settings` (JSONB)**, **`banner_settings` (JSONB)** |
| `landing_page_sections` | Section rows per config   | `id`, `config_id` (FK CASCADE), `section_type`, `section_key`, `is_visible`, `display_order`, **`content` (JSONB)**, **`style_overrides` (JSONB)**                                                                                                                                                                            |
| `landing_page_versions` | Version history snapshots | `id`, `config_id` (FK CASCADE), `version_number`, `name`, `description`, `config_snapshot` (JSONB), `sections_snapshot` (JSONB)                                                                                                                                                                                               |
| `landing_page_assets`   | Uploaded media            | `id`, `tenant_id`, `config_id`, `asset_type`, `file_name`, `file_path`, `file_size`, `mime_type`                                                                                                                                                                                                                              |

#### Constraints

- `landing_page_sections_section_type_check`: Allows `hero`, `features`, `services`, `products`, `about`, `statistics`, `testimonials`, `faq`, `contact`, `gallery`, `pricing`, `custom`
- `unique_version_per_config`: Unique `(config_id, version_number)` on versions table
- FK `landing_page_sections.config_id` → `landing_page_configs.id` ON DELETE CASCADE

#### Indexes

| Index                                     | Table    | Columns                                 | Notes          |
| ----------------------------------------- | -------- | --------------------------------------- | -------------- |
| `idx_landing_page_sections_config_order`  | sections | `(config_id, display_order)`            | Fetch in order |
| `idx_landing_page_configs_tenant_status`  | configs  | `(tenant_id, status)`                   | Admin lookup   |
| `idx_landing_page_configs_status`         | configs  | `(status)` WHERE published              | Partial index  |
| `idx_landing_page_sections_visible`       | sections | `(config_id, is_visible)` WHERE visible | Partial index  |
| `idx_landing_page_sections_type`          | sections | `(config_id, section_type)`             | Type filter    |
| `idx_landing_page_versions_config`        | versions | `(config_id, version_number DESC)`      | Version lookup |
| `idx_landing_page_configs_theme_settings` | configs  | GIN on `theme_settings`                 | JSONB queries  |

#### Triggers

- `landing_page_configs_updated_at` → `update_landing_page_updated_at()` BEFORE UPDATE
- `landing_page_sections_updated_at` → `update_landing_page_updated_at()` BEFORE UPDATE

### 8.2 RPC Functions Inventory

| #   | Function Name                        | Signature                           | Purpose                                                | Called From                                 |
| --- | ------------------------------------ | ----------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| 1   | **`get_landing_page_config`**        | `(p_tenant_id UUID) → JSONB`        | Admin: fetch full config + ALL sections (any status)   | `GET /api/admin/tenants/[id]/landing-page`  |
| 2   | **`get_published_landing_page`**     | `(p_tenant_subdomain TEXT) → JSONB` | Public: fetch published config + visible sections only | `GET /api/public/landing-page/[tenantSlug]` |
| 3   | **`initialize_tenant_landing_page`** | `(p_tenant_id UUID) → UUID`         | Create default draft landing page if none exists       | `POST /api/admin/tenants/[id]/landing-page` |
| 4   | **`publish_landing_page`**           | `(p_tenant_id UUID) → JSONB`        | Set status=published + published_at                    | Admin publish action                        |
| 5   | **`reset_landing_page_to_default`**  | `(p_tenant_id UUID) → JSONB`        | DELETE + recreate with platform-aligned defaults       | Admin reset action                          |
| 6   | **`reorder_landing_page_sections`**  | `(p_sections JSONB) → void`         | Atomically reorder section display_order               | Admin drag-and-drop                         |
| 7   | **`update_landing_page_updated_at`** | `() → TRIGGER`                      | Auto-set `updated_at` on UPDATE                        | Trigger (automatic)                         |

### 8.3 DB Changes Needed for Enhancements

#### Key Finding: **NO table schema changes required**

Because `content` and `style_overrides` on `landing_page_sections` are **JSONB**, and `theme_settings`, `header_settings`, `footer_settings`, `banner_settings` on `landing_page_configs` are also **JSONB**, all new fields proposed in this report (layout variants, new item properties, additional section settings) can be added **purely at the application layer** — the DB already stores arbitrary JSON.

#### What DOES need updating:

##### 8.3.1 Bug Fix in `initialize_tenant_landing_page` (Critical)

**File**: `20260405_add_products_section_to_defaults.sql` → lines 38-49

The `initialize_tenant_landing_page` function uses **outdated defaults** that were never aligned with the platform design system:

```sql
-- CURRENT (wrong):
color_primary = '#3B82F6', color_secondary = '#1E40AF', color_accent = '#F59E0B', color_background = '#FFFFFF'
font_family = 'Cairo'
theme_settings = '{}'::jsonb, header_settings = '{}'::jsonb, footer_settings = '{}'::jsonb, banner_settings = '{}'::jsonb

-- SHOULD BE (platform-aligned, matching reset_landing_page_to_default):
color_primary = '#7038BE', color_secondary = '#42C4BE', color_accent = '#4F5BD5', color_background = '#FAFAFA'
font_family = 'Readex Pro'
theme_settings = <full platform defaults>, header_settings = <full defaults>, etc.
```

This means **new tenants** get the old blue/amber colors and empty settings objects instead of the platform purple/teal brand and proper defaults.

##### 8.3.2 RPC Updates Needed for Default Content Enrichment

When we add new content fields to section types (e.g., `layout` for Features, `image_url` for About, `showSearch` for FAQ), the **default section content** in these two RPCs should include those new keys so fresh landing pages demonstrate the new capabilities:

| RPC                              | Change Needed                                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initialize_tenant_landing_page` | **Fix colors/font** to platform defaults + add full `theme_settings`/`header_settings`/`footer_settings`/`banner_settings` objects (currently `'{}'::jsonb`) + add new content keys to section defaults |
| `reset_landing_page_to_default`  | Add new content keys to section defaults (e.g., `'layout', 'grid'` in features content)                                                                                                                 |

##### 8.3.3 Duplicate Function Body Bug

**File**: `landing_page_rpc_functions.sql` → lines 151-209

The comment at line 152 says "4.3 initialize_tenant_landing_page" but the actual function declared at line 155 is `get_published_landing_page` (a duplicate of the one at line 94). The real `initialize_tenant_landing_page` body was later created in `20260405_add_products_section_to_defaults.sql`. This is a **documentation/code hygiene** issue — the base RPC file is misleading.

### 8.4 Migration Plan

A single new migration file is needed:

**File**: `supabase/migrations/20260406_landing_page_section_enhancements.sql`

```sql
-- What it does:
-- 1. Fix initialize_tenant_landing_page: align colors, font, settings to platform defaults
-- 2. Update default section content in both initialize + reset RPCs with new fields
-- 3. No table ALTER needed (all changes are JSONB content-level)
```

#### Detailed Changes:

| #   | Change                                                                                | Type           | Scope            |
| --- | ------------------------------------------------------------------------------------- | -------------- | ---------------- |
| M1  | Fix `initialize_tenant_landing_page` colors → `#7038BE`/`#42C4BE`/`#4F5BD5`/`#FAFAFA` | **RPC UPDATE** | Critical bug fix |
| M2  | Fix `initialize_tenant_landing_page` font → `'Readex Pro'`                            | **RPC UPDATE** | Critical bug fix |
| M3  | Fix `initialize_tenant_landing_page` settings → full JSONB objects (not `'{}'`)       | **RPC UPDATE** | Critical bug fix |
| M4  | Add `'layout', 'grid'` to features default content in both RPCs                       | **RPC UPDATE** | Phase 2-3        |
| M5  | Add `'layout', 'centered'` to about default content                                   | **RPC UPDATE** | Phase 2-3        |
| M6  | Add `'layout', 'grid'` to testimonials default content                                | **RPC UPDATE** | Phase 2-3        |
| M7  | Add `'layout', 'cards'` to pricing default content                                    | **RPC UPDATE** | Phase 2-3        |
| M8  | Add `'showSearch', false` to faq default content                                      | **RPC UPDATE** | Phase 2-3        |
| M9  | Add `'layout', 'grid'` to gallery default content (if added to defaults)              | **RPC UPDATE** | Phase 2-3        |

> **NOTE**: Changes M4-M9 are optional and only needed when the corresponding Phase 2/3 frontend features are implemented. They ensure newly created landing pages showcase the new layout capabilities.

### 8.5 No Changes Needed

The following do **NOT** require any DB or RPC changes:

| Item                                                             | Reason                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| Phase 1 consistency fixes (CSS vars, `getSectionStyles()`, etc.) | Pure frontend changes                                    |
| New CSS classes (`lp-glass-dark`, `lp-badge`, etc.)              | Frontend `styles.ts` only                                |
| `style_overrides` wiring                                         | Frontend component changes — DB already stores the JSONB |
| RTL fixes                                                        | Frontend CSS                                             |
| Scroll animations                                                | Frontend JS                                              |
| TypeScript type updates                                          | Frontend types only                                      |
| Zod validation schema updates                                    | Frontend validation only                                 |
| New admin UI controls                                            | Frontend editor components                               |

### 8.6 RPCs That Need NO Changes

| RPC                              | Reason                                                        |
| -------------------------------- | ------------------------------------------------------------- |
| `get_landing_page_config`        | Uses `to_jsonb(c)` — automatically returns any new JSONB keys |
| `get_published_landing_page`     | Same — uses `to_jsonb()` for both config and sections         |
| `publish_landing_page`           | Only touches `status` + `published_at` — no content awareness |
| `reorder_landing_page_sections`  | Only touches `display_order` — no content awareness           |
| `update_landing_page_updated_at` | Trigger — just sets timestamp                                 |

These RPCs are **future-proof** because they use `to_jsonb()` which serializes ALL columns including any new JSONB keys without modification.
