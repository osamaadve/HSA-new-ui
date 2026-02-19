# Landing Page Renderer Redesign

> **Feature:** Tenant Landing Page Visual Redesign  
> **Status:** ✅ IMPLEMENTED & REFACTORED (February 2026)  
> **Main File:** `apps/admin/app/landing/[tenantSlug]/page.tsx`  
> **Components:** `apps/admin/components/landing/sections/`  
> **Architecture:** Component-based with separation of concerns

---

## 1. Overview

The tenant landing page renderer was redesigned from a basic, utilitarian layout into a modern, polished design system. Each tenant's landing page now reflects premium quality matching the HSA platform standards.

### Before vs After

| Aspect          | Before              | After                                          |
| --------------- | ------------------- | ---------------------------------------------- |
| **Animations**  | None                | Fade-in-up, float, pulse, gradient-shift, blob |
| **Backgrounds** | Plain `bg-gray-50`  | Gradients, glassmorphism, patterns             |
| **Typography**  | Basic sizing        | Gradient text, text-shadow, hierarchy          |
| **Cards**       | Flat gray           | Glass effect, hover lift, depth shadows        |
| **Layout**      | Generic spacing     | RTL-first, section-specific layouts            |
| **Header**      | Basic centered logo | Sticky glassmorphism navbar with CTA           |
| **Footer**      | Single line         | Multi-column with gradient border              |

---

## 2. Design System

### 2.1 CSS Variables (Dynamic from Config)

```css
:root {
  --lp-primary: ${config.color_primary};
  --lp-secondary: ${config.color_secondary};
  --lp-accent: ${config.color_accent};
  --lp-bg: ${config.color_background};
  --lp-primary-rgb: ${hexToRgb(primary)};
  --lp-secondary-rgb: ${hexToRgb(secondary)};
}
```

### 2.2 Animation Keyframes

| Animation        | Purpose             | Duration      |
| ---------------- | ------------------- | ------------- |
| `fadeInUp`       | Content entrance    | 0.6s ease-out |
| `fadeIn`         | Simple fade         | 0.3s          |
| `slideInRight`   | RTL slide entrance  | 0.5s          |
| `float`          | Subtle hover effect | 3s infinite   |
| `pulse-glow`     | CTA attention       | 2s infinite   |
| `gradient-shift` | Hero background     | 8s infinite   |
| `blob`           | Decorative shapes   | 8s infinite   |

### 2.3 Utility Classes

| Class                     | Effect                                |
| ------------------------- | ------------------------------------- |
| `.lp-animate`             | Base animation (fade-in-up)           |
| `.lp-animate-delay-{1-5}` | Staggered delays (0.1s–0.5s)          |
| `.lp-glass`               | Light glassmorphism (blur + white bg) |
| `.lp-glass-dark`          | Dark glassmorphism (blur + dark bg)   |
| `.lp-card`                | Modern card with hover lift           |
| `.lp-section`             | Section base (overflow hidden)        |
| `.lp-cta-btn`             | Animated CTA with shine effect        |
| `.lp-gradient-text`       | Text with gradient fill               |
| `.lp-section-divider`     | Subtle section separator              |
| `.lp-accordion-content`   | Smooth expand/collapse                |

---

## 3. Section-by-Section Design

### 3.1 Header (Sticky Navbar)

```
┌─────────────────────────────────────────────────────────────────┐
│  [LOGO / Title]                              [CTA Button]       │
│  ─────────────── glassmorphism backdrop-blur ──────────────────│
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Sticky positioning (`top-0 z-50`)
- Glassmorphism effect (`backdrop-blur: 12px`)
- Logo or gradient title fallback
- CTA button with gradient + glow shadow

### 3.2 Hero Section

```
┌─────────────────────────────────────────────────────────────────┐
│  ╭───────╮                                      ╭───────╮       │
│  │ BLOB  │    animated gradient background      │ BLOB  │       │
│  ╰───────╯                                      ╰───────╯       │
│                    ┌─────────────────┐                          │
│                    │     [LOGO]      │                          │
│                    │   ═══════════   │                          │
│                    │  مرحباً بكم      │ ← large white text      │
│                    │   subheading    │ ← semi-transparent       │
│                    │                 │                          │
│                    │  [  CTA BTN  ]  │ ← white bg, primary text │
│                    └─────────────────┘                          │
│  ░░░░░░░░░░░░░░ dot pattern overlay ░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│  ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿ wave SVG bottom ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿  │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- `min-height: 85vh`
- Animated gradient background (`gradient-shift`)
- Decorative blobs with `blob` animation
- Dot pattern overlay (radial-gradient)
- Wave SVG transition to next section
- Text shadows for depth

### 3.3 Features Section

```
┌─────────────────────────────────────────────────────────────────┐
│                      مميزاتنا (gradient text)                    │
│                    description paragraph                         │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐                     │
│  │ [icon]   │   │ [icon]   │   │ [icon]   │  ← gradient bg      │
│  │  Title   │   │  Title   │   │  Title   │  ← secondary color  │
│  │  desc    │   │  desc    │   │  desc    │                     │
│  └──────────┘   └──────────┘   └──────────┘  ← lp-card + hover  │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- 2-3 column responsive grid
- `.lp-card` with hover lift (`translateY(-6px)`)
- Icon in gradient background circle
- Staggered fade-in animations

### 3.4 Services Section

**Static Mode:** Same as Features (grid of cards)

**Dynamic Mode:** Wraps `<DynamicServicesSection>` with styled container:

- Gradient background (`primary 8%` at bottom)
- Passes brand colors as props

### 3.5 Products Section

Always dynamic via `<DynamicProductsSection>`:

- Passes all brand colors
- Component handles its own card styling

### 3.6 About Section

```
┌─────────────────────────────────────────────────────────────────┐
│                    ═══════════════════                          │
│                   (gradient accent bar)                         │
│                      من نحن                                      │
│                                                                 │
│         Large paragraph text with generous line-height          │
│              (line-height: 2, max-width: 4xl)                   │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Centered layout with accent bar above title
- Relaxed typography (`line-height: 2`)

### 3.7 Statistics Section

```
┌─────────────────────────────────────────────────────────────────┐
│  ███████████████ full gradient background ████████████████████  │
│                                                                 │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐               │
│  │  icon   │ │  icon   │ │  icon   │ │  icon   │ ← accent      │
│  │  1,234  │ │   50+   │ │   24/7  │ │  100%   │ ← white bold  │
│  │  label  │ │  label  │ │  label  │ │  label  │ ← white 75%   │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘               │
│  ↑ lp-glass-dark cards                                         │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Full gradient background (primary → secondary)
- Glass-dark cards for contrast
- Accent color icons
- 2×4 responsive grid

### 3.8 Testimonials Section

```
┌─────────────────────────────────────────────────────────────────┐
│                     آراء العملاء                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ "            │  │ "            │  │ "            │ ← quote   │
│  │  content...  │  │  content...  │  │  content...  │           │
│  │ ┌──┐ Name    │  │ ┌──┐ Name    │  │ ┌──┐ Name    │           │
│  │ │🧑│ Role    │  │ │🧑│ Role    │  │ │🧑│ Role    │           │
│  │ └──┘ ★★★★★   │  │ └──┘ ★★★★☆   │  │ └──┘ ★★★★★   │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Large gradient quote mark decoration
- Avatar with gradient ring border
- Fallback initial avatar with gradient
- Star rating with accent color

### 3.9 FAQ Section

```
┌─────────────────────────────────────────────────────────────────┐
│                   الأسئلة الشائعة                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ ▼  ما هي الخدمات المتاحة؟                                 │  │
│  │    ┌─────────────────────────────────────────────────────┐│  │
│  │    │ Answer text with smooth expand animation...        ││  │
│  │    └─────────────────────────────────────────────────────┘│  │
│  └───────────────────────────────────────────────────────────┘  │
│  │← gradient right border when open                             │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Custom `<FaqItem>` component with React state
- CSS Grid-based smooth expand (`grid-template-rows: 0fr → 1fr`)
- Gradient right border on open state
- Rotate arrow indicator

### 3.10 Contact Section

```
┌─────────────────────────────────────────────────────────────────┐
│                      تواصل معنا                                  │
│                   description text                               │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐                     │
│  │   ✉️     │   │   📞     │   │   📍     │                     │
│  │  Email   │   │  Phone   │   │ Address  │                     │
│  │  value   │   │  value   │   │  value   │                     │
│  └──────────┘   └──────────┘   └──────────┘                     │
│                                                                 │
│           [WhatsApp] [Messenger] [Telegram] [Instagram]         │
│                    ↑ MessagingButtons component                 │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- 3-column card grid for contact info
- Icon in gradient circle
- `<MessagingButtons>` component integration

### 3.11 Gallery Section

```
┌─────────────────────────────────────────────────────────────────┐
│  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐                               │
│  │░░░░░│ │░░░░░│ │░░░░░│ │░░░░░│  ← 2-4 column grid           │
│  │░IMG░│ │░IMG░│ │░IMG░│ │░IMG░│  ← aspect-square              │
│  │░░░░░│ │░░░░░│ │░░░░░│ │░░░░░│  ← hover: scale(1.1)         │
│  │caption│ │     │ │     │ │     │  ← gradient overlay + text   │
│  └─────┘ └─────┘ └─────┘ └─────┘                               │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Responsive 2-4 column grid
- Aspect-square containers
- Hover: scale image + show gradient overlay + slide-up caption

### 3.12 Pricing Section

```
┌─────────────────────────────────────────────────────────────────┐
│                        الأسعار                                   │
│  ┌──────────┐   ┌──────────────┐   ┌──────────┐                 │
│  │  Basic   │   │ ▓▓▓▓▓▓▓▓▓▓▓▓ │   │ Premium  │                 │
│  │  100 ر.س │   │ الأكثر طلباً  │   │  300 ر.س │                 │
│  │  ✓ feat  │   │   200 ر.س    │   │  ✓ feat  │                 │
│  │  ✓ feat  │   │   ✓ feat     │   │  ✓ feat  │                 │
│  │ [  CTA ] │   │   ✓ feat     │   │ [  CTA ] │                 │
│  └──────────┘   │   ✓ feat     │   └──────────┘                 │
│                 │  [ ████████ ]│  ← scale(1.05) + border        │
│                 └──────────────┘                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Recommended card with `scale(1.05)` + primary border
- Gradient header on recommended card
- Feature list with gradient checkmarks
- CTA button (gradient for recommended, outline for others)

### 3.13 Footer

```
┌─────────────────────────────────────────────────────────────────┐
│  ═══════════════ gradient top border (3px) ═══════════════════  │
│  ████████████████ gradient background ████████████████████████  │
│                                                                 │
│  [LOGO / Title]                  © 2026 جميع الحقوق محفوظة      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Features:**

- Full gradient background (secondary → primary)
- Thin gradient accent border at top
- Inverted logo filter for visibility
- Centered on mobile, space-between on desktop

---

## 4. File Structure

```
apps/admin/
├── app/landing/
│   ├── [tenantSlug]/
│   │   └── page.tsx              # Main renderer (~256 lines, orchestrator)
│   └── layout.tsx                # Base layout with smooth scroll
│
└── components/landing/
    ├── sections/                  # Section components (NEW)
    │   ├── index.ts              # Barrel exports
    │   ├── styles.ts             # Global CSS styles & animations
    │   ├── utils.ts              # Helper functions (hexToRgb, etc.)
    │   ├── types.ts              # TypeScript interfaces
    │   ├── context.tsx           # Theme context provider
    │   ├── LandingHeader.tsx     # Sticky glassmorphism navbar
    │   ├── LandingFooter.tsx     # Gradient footer
    │   ├── HeroSection.tsx       # Full-viewport hero with blobs
    │   ├── FeaturesSection.tsx   # Feature cards grid
    │   ├── ServicesSection.tsx   # Static/dynamic services
    │   ├── ProductsSection.tsx   # Dynamic products
    │   ├── AboutSection.tsx      # Centered about text
    │   ├── StatisticsSection.tsx # Glass-dark stat cards
    │   ├── TestimonialsSection.tsx # Quote cards with ratings
    │   ├── FaqSection.tsx        # Accordion FAQ
    │   ├── ContactSection.tsx    # Contact cards + messaging
    │   ├── GallerySection.tsx    # Image grid with hover
    │   ├── PricingSection.tsx    # Pricing tiers
    │   └── CustomSection.tsx     # Generic custom content
    │
    ├── dynamic-services-section.tsx
    ├── dynamic-products-section.tsx
    └── messaging-buttons.tsx
```

### 4.1 Architecture Overview

The landing page uses a **component-based architecture** with clear separation of concerns:

| Layer            | File(s)                                  | Responsibility                             |
| ---------------- | ---------------------------------------- | ------------------------------------------ |
| **Orchestrator** | `page.tsx`                               | Data fetching, routing, layout composition |
| **Styles**       | `styles.ts`                              | CSS animations, utilities, variables       |
| **Utils**        | `utils.ts`                               | Pure helper functions                      |
| **Types**        | `types.ts`                               | TypeScript interfaces for props            |
| **Context**      | `context.tsx`                            | Theme extraction & provider                |
| **Layout**       | `LandingHeader.tsx`, `LandingFooter.tsx` | Page frame components                      |
| **Sections**     | `*Section.tsx`                           | Individual section renderers               |

### 4.2 page.tsx Structure (Refactored)

```typescript
// 1. Imports from barrel export
import {
  landingStyles,
  generateCssVariables,
  extractTheme,
  LandingHeader,
  LandingFooter,
  HeroSection,
  FeaturesSection /* ...etc */,
} from "@/components/landing/sections";

// 2. SectionRenderer - routes section_type to component
function SectionRenderer({ section, theme, tenantSlug, config });

// 3. State components
function LoadingState();
function ErrorState({ message });
function NotPublishedState();

// 4. Custom hooks
function useLandingPageData(tenantSlug); // Fetch landing page
function useGoogleFonts(fontFamily); // Dynamic font loading

// 5. Main component - minimal orchestration
export default function LandingPagePreview() {
  const { data, loading, error } = useLandingPageData(tenantSlug);
  useGoogleFonts(data?.config?.font_family);

  // Early returns for states
  // Render: Header → Sections.map(SectionRenderer) → Footer
}
```

### 4.3 Section Component Pattern

Each section follows a consistent pattern:

```typescript
// Example: FeaturesSection.tsx
import type { BaseSectionProps } from './types'
import { getAnimationDelay } from './utils'

export function FeaturesSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary } = theme
    const items = section.content?.items

    return (
        <section className="lp-section py-24 px-6">
            {/* Heading with gradient text */}
            {/* Description */}
            {/* Items grid with staggered animations */}
        </section>
    )
}
```

---

## 5. Dynamic Features

### 5.1 Preview Mode Support

The preview panel adds `?preview=true` to bypass publish status check:

```typescript
const queryString = window.location.search;
const apiUrl = `/api/public/landing-page/${tenantSlug}${queryString}`;
```

### 5.2 Dynamic Google Fonts

Fonts are loaded dynamically based on `config.font_family`:

```typescript
useEffect(() => {
  if (!data?.config?.font_family) return;
  // Skip system fonts
  // Create <link> element for Google Fonts
  // Cleanup on unmount
}, [data?.config?.font_family]);
```

### 5.3 Real-time Color Theming

All colors flow from config → CSS variables → components:

```
config.color_primary → --lp-primary → gradient-shift animation
config.color_secondary → --lp-secondary → card titles
config.color_accent → --lp-accent → icons, highlights
config.color_background → --lp-bg → body, wave fill
```

---

## 6. Accessibility & RTL

- Root container has `dir="rtl"`
- All text alignment respects RTL
- Flex layouts use `justify-between` (auto-flips in RTL)
- Right border accents for active states
- Readable contrast ratios maintained

---

## 7. Performance Considerations

| Optimization         | Implementation                          |
| -------------------- | --------------------------------------- |
| CSS-only animations  | No JS animation libraries               |
| Lazy state           | Animations use CSS `opacity: 0` initial |
| Efficient re-renders | Single useState for data                |
| Font loading         | Dynamic `<link>` injection              |
| Image handling       | Native `<img>` with object-fit          |

---

## 8. Future Enhancements

| Enhancement           | Priority | Description                            |
| --------------------- | -------- | -------------------------------------- |
| Intersection Observer | Medium   | Trigger animations on scroll into view |
| Image lazy loading    | Medium   | Add `loading="lazy"` to images         |
| Parallax effects      | Low      | Hero background parallax scroll        |
| Dark mode             | Low      | Auto-detect system preference          |
| Print styles          | Low      | Clean print layout                     |

---

## 9. Related Files

| File                           | Purpose                          |
| ------------------------------ | -------------------------------- |
| `page.tsx`                     | Main landing page renderer       |
| `layout.tsx`                   | Base layout with scroll behavior |
| `dynamic-services-section.tsx` | Catalog services display         |
| `dynamic-products-section.tsx` | Catalog products display         |
| `messaging-buttons.tsx`        | Auto messaging channel buttons   |
| `landing-page-tab.tsx`         | Admin preview integration        |
| `preview-panel.tsx`            | Live preview with device toggle  |

---

## 10. Implementation Checklist

- [x] CSS keyframe animations
- [x] CSS utility classes
- [x] Dynamic CSS variables from config
- [x] RTL support (`dir="rtl"`)
- [x] Sticky glassmorphism header
- [x] Hero with gradient + blobs + wave
- [x] Features cards with hover lift
- [x] Services section (static + dynamic)
- [x] Products section (dynamic)
- [x] About section with accent bar
- [x] Statistics with glass-dark cards
- [x] Testimonials with quote marks
- [x] FAQ with smooth accordion
- [x] Contact with messaging buttons
- [x] Gallery with hover zoom
- [x] Pricing with featured card
- [x] Gradient footer
- [x] Dynamic Google Fonts loading
- [x] Preview mode support (`?preview=true`)
- [x] Unpublish action in admin
- [x] Environment-based domain handling

---

**Document Version:** 1.0  
**Last Updated:** February 18, 2026
