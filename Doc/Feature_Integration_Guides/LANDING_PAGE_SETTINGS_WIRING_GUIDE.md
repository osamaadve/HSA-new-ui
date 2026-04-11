# Landing Page Settings — Full-Stack Wiring Guide

> How to correctly add a new setting so it persists on save, renders in preview, and is editable in the admin panel.

**Last updated:** 2026-04-07

---

## Architecture Overview

Every landing page setting flows through **5 layers**. Miss any one and the setting will either not save, not render, or not be editable.

```
┌─────────────────────────────────────────────────────────────┐
│  1. TYPE          lib/types/landing-page.ts                 │
│  2. VALIDATION    lib/validations/landing-page.ts           │
│  3. CSS           components/landing/sections/styles.ts     │
│  4. COMPONENT     components/landing/sections/<Section>.tsx  │
│  5. EDITOR        components/tenants/tabs/landing-page/*.tsx │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

```
Editor (admin panel)
  │  onChange → form.setValue / parent onChange
  ▼
react-hook-form state (landing-page-tab.tsx)
  │  form data validated by zodResolver(landingPageConfigSchema)
  ▼
Save API → Supabase (JSON column: theme_settings, content, etc.)
  │
  ▼
Load API → form.reset(data) → Editor pre-fills
  │  postMessage for live preview
  ▼
Preview iframe renders via <Section> components + CSS
```

**Critical rule:** Zod schemas strip unknown keys by default. If a field exists in the TypeScript type but NOT in the Zod schema, it will be silently dropped on save. This is the #1 cause of "works in preview but resets after save" bugs.

---

## Layer-by-Layer Checklist

### Layer 1: TypeScript Type

**File:** `apps/admin/lib/types/landing-page.ts`

Add the field to the correct interface. The main interfaces are:

| Interface              | Used For                         | Stored In                       |
| ---------------------- | -------------------------------- | ------------------------------- |
| `ThemeTypography`      | Fonts, sizes, weights            | `theme_settings.typography`     |
| `ThemeColors`          | Text/card/border colors          | `theme_settings.colors`         |
| `ThemeSpacing`         | Padding, container width         | `theme_settings.spacing`        |
| `ThemeStyle`           | Border radius, dividers, effects | `theme_settings.style`          |
| `ThemeAnimations`      | Animation speed/type             | `theme_settings.animations`     |
| `HeaderSettings`       | Header config                    | `header_settings`               |
| `FooterSettings`       | Footer config                    | `footer_settings`               |
| `BannerSettings`       | Banner config                    | `banner_settings`               |
| `HeroEnhancedContent`  | Hero section content             | `sections[].content` (JSON)     |
| `HeroBackground`       | Hero background settings         | Nested in `HeroEnhancedContent` |
| `HeroDecoration`       | Hero decorative effects          | Nested in `HeroEnhancedContent` |
| `HeroContentAnimation` | Hero intro animations            | Nested in `HeroEnhancedContent` |
| `HeroCustomMask`       | Custom mask parameters           | Nested in `HeroDecoration`      |

**Example — adding a new ThemeStyle field:**

```typescript
// In ThemeStyle interface
export interface ThemeStyle {
  // ... existing fields ...
  myNewToggle?: boolean; // for booleans
  myNewEnum?: "a" | "b" | "c"; // for enums — define union type
  myNewNumber?: number; // for numeric ranges
}
```

**Example — adding a new nested type:**

```typescript
// 1. Define the type/interface
export type MyEffectStyle = "none" | "style-a" | "style-b";

export interface MyEffectConfig {
  style?: MyEffectStyle;
  intensity?: number; // 0-100
  color?: string;
}

// 2. Add to parent interface
export interface HeroDecoration {
  // ... existing fields ...
  myEffect?: MyEffectConfig;
}
```

---

### Layer 2: Zod Validation Schema

**File:** `apps/admin/lib/validations/landing-page.ts`

**This is the layer most commonly missed.** Every field in the TypeScript type MUST have a matching entry in the Zod schema, or it will be stripped on save.

The schema hierarchy mirrors the type hierarchy:

```
landingPageConfigSchema
  ├── themeSettingsSchema
  │     ├── themeTypographySchema
  │     ├── themeColorsSchema
  │     ├── themeSpacingSchema
  │     ├── themeStyleSchema          ← ThemeStyle fields go here
  │     └── themeAnimationsSchema
  ├── headerSettingsSchema
  ├── footerSettingsSchema
  ├── bannerSettingsSchema
  └── (sections validated separately)
        └── heroEnhancedContentSchema
              ├── heroBackgroundSchema
              │     └── heroSlideshowSchema
              ├── heroDecorationSchema
              │     └── customMask (inline object)
              ├── heroContentAnimationSchema
              ├── heroCtaSchema
              ├── heroLayoutSchema
              └── heroMediaSchema
```

**Example — ThemeStyle boolean:**

```typescript
export const themeStyleSchema = z.object({
  // ... existing fields ...
  myNewToggle: z.boolean().optional(),
});
```

**Example — ThemeStyle enum:**

```typescript
export const themeStyleSchema = z.object({
  // ... existing fields ...
  myNewEnum: z.enum(["a", "b", "c"]).optional(),
});
```

**Example — nested object in HeroDecoration:**

```typescript
export const heroDecorationSchema = z.object({
  // ... existing fields ...
  myEffect: z
    .object({
      style: z.enum(["none", "style-a", "style-b"]).optional(),
      intensity: z.number().min(0).max(100).optional(),
      color: hexColorSchema.optional(),
    })
    .optional(),
});
```

**Common validation patterns:**

| Type                    | Schema                                   |
| ----------------------- | ---------------------------------------- |
| Optional boolean        | `z.boolean().optional()`                 |
| Optional enum           | `z.enum(['a', 'b', 'c']).optional()`     |
| Optional number (range) | `z.number().min(0).max(100).optional()`  |
| Optional hex color      | `hexColorSchema.optional()`              |
| Optional string         | `z.string().max(200).optional()`         |
| Optional URL            | `z.string().url().optional()`            |
| Optional array          | `z.array(itemSchema).max(10).optional()` |
| Optional nested object  | `z.object({ ... }).optional()`           |

---

### Layer 3: CSS Styles

**File:** `apps/admin/components/landing/sections/styles.ts`

Only needed if the setting requires new CSS classes, keyframes, or variables. Skip this layer for settings that only change inline styles or toggle existing classes.

**Insertion point:** Add new CSS **before** the `@media (prefers-reduced-motion: reduce)` block (search for `/* ── Phase 2 reduced motion ── */`).

**Example — new CSS class:**

```typescript
// Inside the template literal in styles.ts
`
  .lp-my-effect {
    /* your styles */
  }

  @keyframes lp-my-animation {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;
```

**If your effect uses animations**, add a reduced-motion override inside the existing `@media (prefers-reduced-motion: reduce)` block:

```css
@media (prefers-reduced-motion: reduce) {
  /* ... existing entries ... */
  .lp-my-effect {
    animation: none !important;
  }
}
```

---

### Layer 4: Component (Rendering)

**File:** `apps/admin/components/landing/sections/<SectionName>.tsx`

This is where the setting is read and applied. The pattern depends on the setting location:

#### For `theme_settings.style.*` fields:

These are consumed in section components via the `config` prop:

```typescript
// In any section component
const dividerShape = config.theme_settings?.style?.dividerShape || "none";
```

Theme settings are also consumed in `landing-css-injector.ts` which generates CSS variables. If your setting maps to a CSS variable, add it there.

#### For `HeroEnhancedContent` fields (hero section):

Read from the `section.content` cast:

```typescript
// In HeroSection.tsx
const content = section.content as HeroEnhancedContent | undefined;
const decoration = content?.decoration || {
  showPattern: true,
  showBlobs: true,
};
const myEffect = decoration.myEffect || { style: "none" };
```

#### Application patterns:

| Pattern            | When to Use                    | Example                                    |
| ------------------ | ------------------------------ | ------------------------------------------ |
| CSS class toggle   | Boolean → add/remove class     | `className={toggle ? 'lp-effect-on' : ''}` |
| Inline style       | Dynamic values (colors, sizes) | `style={{ opacity: value / 100 }}`         |
| Conditional render | Show/hide elements             | `{enabled && <div>...</div>}`              |
| CSS variable       | Theme-wide values              | Set `--lp-my-var` in css-injector          |

---

### Layer 5: Editor (Admin UI)

**Files:**

- `apps/admin/components/tenants/tabs/landing-page/theme-settings.tsx` — for `ThemeStyle`, `ThemeTypography`, etc.
- `apps/admin/components/tenants/tabs/landing-page/hero-settings-editor.tsx` — for hero section settings
- `apps/admin/components/tenants/tabs/landing-page/section-style-editor.tsx` — for per-section style settings

#### For theme_settings (in `theme-settings.tsx`):

Use the `updateTheme` helper with dot-notation paths:

```typescript
// Boolean toggle
<Switch
    checked={themeSettings.style.myNewToggle !== false}
    onCheckedChange={(v) => updateTheme('style.myNewToggle', v)}
/>

// Enum picker (button group)
{MY_OPTIONS.map((opt) => (
    <button
        key={opt.value}
        onClick={() => updateTheme('style.myNewEnum', opt.value)}
        className={cn(
            "p-3 rounded-lg border-2",
            themeSettings.style.myNewEnum === opt.value
                ? "border-primary bg-primary/5"
                : "border-border"
        )}
    >
        {opt.label}
    </button>
))}

// Range slider
<input
    type="range"
    min="0" max="100"
    value={themeSettings.style.myNumber ?? 50}
    onChange={(e) => updateTheme('style.myNumber', parseInt(e.target.value))}
/>
```

**Don't forget to add a scroll mapping** in `SETTING_SCROLL_MAP` so the preview auto-scrolls to show the effect:

```typescript
const SETTING_SCROLL_MAP: Record<
  string,
  { target?: string; selector?: string }
> = {
  // ... existing entries ...
  "style.myNewToggle": { target: "features" },
};
```

#### For hero settings (in `hero-settings-editor.tsx`):

Use helper functions that spread the updated field into the parent object:

```typescript
// Simple field on HeroDecoration
const updateDecoration = (field: keyof HeroDecoration, value: ...) => {
    onChange({ ...hero, decoration: { ...hero.decoration, [field]: value } })
}

// Nested field (e.g., customMask sub-object)
const updateMyEffect = (field: keyof MyEffectConfig, value: ...) => {
    onChange({
        ...hero,
        decoration: {
            ...hero.decoration,
            myEffect: { ...hero.decoration?.myEffect, [field]: value }
        }
    })
}
```

#### Adding a new tab in the hero editor:

1. Update `TabsList` grid columns: `grid-cols-5` → `grid-cols-6`
2. Add `<TabsTrigger value="mytab">` with an icon
3. Add `<TabsContent value="mytab">` with the UI controls

---

## Complete Example: Adding `glowIntensity` to ThemeStyle

### Step 1 — Type (`lib/types/landing-page.ts`)

```typescript
export interface ThemeStyle {
  // ... existing ...
  glowIntensity?: "none" | "subtle" | "medium" | "strong";
}
```

### Step 2 — Validation (`lib/validations/landing-page.ts`)

```typescript
export const themeStyleSchema = z.object({
  // ... existing ...
  glowIntensity: z.enum(["none", "subtle", "medium", "strong"]).optional(),
});
```

### Step 3 — CSS (`components/landing/sections/styles.ts`)

```css
.lp-glow-subtle {
  box-shadow: 0 0 20px rgba(var(--lp-primary-rgb), 0.1);
}
.lp-glow-medium {
  box-shadow: 0 0 40px rgba(var(--lp-primary-rgb), 0.2);
}
.lp-glow-strong {
  box-shadow: 0 0 60px rgba(var(--lp-primary-rgb), 0.35);
}
```

### Step 4 — Component (section `.tsx`)

```typescript
const glowClass = config.theme_settings?.style?.glowIntensity
  ? `lp-glow-${config.theme_settings.style.glowIntensity}`
  : "";
// Apply: className={`lp-card-premium ${glowClass}`}
```

### Step 5 — Editor (`theme-settings.tsx`)

```typescript
// Add to SETTING_SCROLL_MAP
'style.glowIntensity': { target: 'features' },

// Add UI in the Style card
<Label>شدة التوهج</Label>
<div className="grid grid-cols-4 gap-2">
    {GLOW_OPTIONS.map((opt) => (
        <button
            key={opt.value}
            onClick={() => updateTheme('style.glowIntensity', opt.value)}
            className={cn(
                "p-2 rounded-lg border-2 text-xs",
                themeSettings.style.glowIntensity === opt.value
                    ? "border-primary bg-primary/5"
                    : "border-border"
            )}
        >
            {opt.label}
        </button>
    ))}
</div>
```

---

## Complete Example: Adding a Hero Section Nested Setting

### Steps for `heroDecoration.myEffect`

**Type:**

```typescript
export interface HeroDecoration {
  // ... existing ...
  myEffect?: { style?: "none" | "glow" | "pulse"; intensity?: number };
}
```

**Validation:**

```typescript
export const heroDecorationSchema = z.object({
  // ... existing ...
  myEffect: z
    .object({
      style: z.enum(["none", "glow", "pulse"]).optional(),
      intensity: z.number().min(0).max(100).optional(),
    })
    .optional(),
});
```

**Component (HeroSection.tsx):**

```typescript
const myEffect = decoration.myEffect || { style: "none" };
const effectClass =
  myEffect.style !== "none" ? `lp-hero-effect-${myEffect.style}` : "";
// Apply to the <section> className or render conditionally
```

**Editor (hero-settings-editor.tsx):**

```typescript
const updateMyEffect = (field: string, value: string | number) => {
  onChange({
    ...hero,
    decoration: {
      ...hero.decoration,
      myEffect: { ...hero.decoration?.myEffect, [field]: value },
    },
  });
};
// Then render UI controls calling updateMyEffect('style', 'glow'), etc.
```

---

## Debugging Checklist

If a setting doesn't persist after save:

1. **Check the Zod schema** — is the field present? This is the #1 cause.
2. **Check the type** — does the TS interface include the field?
3. **Check `form.setValue`** — is the editor calling it with the correct path?
4. **Check the API** — does the save endpoint pass through `theme_settings` as-is?
5. **Check load** — does `form.reset(data)` receive the field from the API?

If a setting doesn't render in preview:

1. **Check the component** — is it reading from the correct path in `config` or `section.content`?
2. **Check CSS** — if using a CSS class, is it defined in `styles.ts`?
3. **Check postMessage** — does `notifyPreview()` fire after the editor change?

If a setting works in preview but not after page reload:

1. **Zod is stripping it** — add it to the schema (Layer 2).

---

## File Reference

| Layer          | File                                                            | Purpose                           |
| -------------- | --------------------------------------------------------------- | --------------------------------- |
| Types          | `lib/types/landing-page.ts`                                     | TypeScript interfaces             |
| Validation     | `lib/validations/landing-page.ts`                               | Zod schemas (save/load)           |
| CSS            | `components/landing/sections/styles.ts`                         | Global landing page CSS           |
| CSS Vars       | `components/landing/sections/landing-css-injector.ts`           | Theme → CSS variables             |
| Hero           | `components/landing/sections/HeroSection.tsx`                   | Hero section renderer             |
| Dividers       | `components/landing/sections/section-dividers.tsx`              | SVG divider shapes                |
| Theme Editor   | `components/tenants/tabs/landing-page/theme-settings.tsx`       | Theme settings UI                 |
| Hero Editor    | `components/tenants/tabs/landing-page/hero-settings-editor.tsx` | Hero settings UI                  |
| Section Editor | `components/tenants/tabs/landing-page/section-style-editor.tsx` | Per-section style UI              |
| Section Items  | `components/tenants/tabs/landing-page/section-item-editors.tsx` | Section content items UI          |
| Tab Container  | `components/tenants/tabs/landing-page-tab.tsx`                  | Form, save, preview orchestration |
| Preview Page   | `app/landing/[tenantSlug]/page.tsx`                             | Landing page SSR render           |

---

## Implemented Settings Reference

Below is a complete reference for every setting currently wired across all 5 layers.

---

### ThemeStyle Settings (`theme_settings.style.*`)

**Type:** `ThemeStyle` in `lib/types/landing-page.ts:31-52`
**Schema:** `themeStyleSchema` in `lib/validations/landing-page.ts:62-82`
**Editor:** `theme-settings.tsx` — uses `updateTheme('style.<field>', value)`

| Field                 | Type    | Values                                                                   | Editor Control             | Preview Target        |
| --------------------- | ------- | ------------------------------------------------------------------------ | -------------------------- | --------------------- |
| `borderRadius`        | enum    | `none` `sm` `md` `lg` `full`                                             | Button group               | `contact`             |
| `buttonRadius`        | enum    | `sharp` `rounded` `pill`                                                 | Button group               | `hero`                |
| `cardRadius`          | enum    | `none` `sm` `md` `lg` `xl`                                               | Button group               | `features`            |
| `dividerShape`        | enum    | `none` `wave` `curve` `triangle` `zigzag` `arrow` `tilt` `waves-layered` | Grid picker w/ SVG preview | `.lp-section-divider` |
| `shadowIntensity`     | enum    | `none` `subtle` `medium` `strong`                                        | Button group               | `features`            |
| `cardStyle`           | enum    | `flat` `bordered` `elevated`                                             | Button group               | `features`            |
| `headingGradient`     | boolean | —                                                                        | Switch                     | `features`            |
| `glassEffect`         | boolean | —                                                                        | Switch                     | `testimonials`        |
| `showDividers`        | boolean | —                                                                        | Switch                     | `.lp-section-divider` |
| `hoverLift`           | boolean | —                                                                        | Switch                     | `features`            |
| `scrollAnimations`    | boolean | —                                                                        | Switch                     | `features`            |
| `premiumEffects`      | boolean | —                                                                        | Switch                     | `features`            |
| `meshBackground`      | boolean | —                                                                        | Switch                     | `hero`                |
| `grainTexture`        | boolean | —                                                                        | Switch                     | `hero`                |
| `spotlightCursor`     | boolean | —                                                                        | Switch                     | `features`            |
| `floatingDecorations` | boolean | —                                                                        | Switch                     | `features`            |
| `glowDividers`        | boolean | —                                                                        | Switch                     | `.lp-divider-glow`    |
| `stepNumbers`         | boolean | —                                                                        | Switch                     | `how-it-works`        |
| `progressRings`       | boolean | —                                                                        | Switch                     | `how-it-works`        |

**CSS:** Applied via `landing-css-injector.ts` (generates `--lp-border-radius`, `--lp-button-radius`, `--lp-card-radius`, `--lp-card-border`, `--lp-card-shadow`) and conditional CSS classes in `styles.ts`.

**Component:** Section components read from `config.theme_settings?.style?.<field>`. Divider shapes are rendered by `SectionDivider` component in `section-dividers.tsx`.

---

### Hero Background (`HeroEnhancedContent.background`)

**Type:** `HeroBackground` in `lib/types/landing-page.ts:332-354`
**Schema:** `heroBackgroundSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — Background tab, uses `updateBackground('<path>', value)`
**Component:** `HeroSection.tsx` — `getBackgroundStyles()` switch on `bgSettings.type`

| Field                  | Type    | Values / Range                                 | Editor Control                  |
| ---------------------- | ------- | ---------------------------------------------- | ------------------------------- |
| `type`                 | enum    | `color` `gradient` `image` `video` `slideshow` | Button group (BACKGROUND_TYPES) |
| `color`                | hex     | `#000000`–`#FFFFFF`                            | Color input                     |
| `gradient.from`        | hex     | —                                              | Color input                     |
| `gradient.to`          | hex     | —                                              | Color input                     |
| `gradient.direction`   | enum    | `to-b` `to-r` `to-br` `to-bl`                  | Select                          |
| `image.url`            | URL     | —                                              | MediaPickerInline               |
| `image.overlay`        | hex     | —                                              | Color input                     |
| `image.overlayOpacity` | number  | 0–100                                          | Range slider                    |
| `image.position`       | enum    | `cover` `contain` `fixed`                      | Select                          |
| `image.parallax`       | boolean | —                                              | Switch                          |
| `video.url`            | URL     | —                                              | MediaPickerInline               |
| `video.poster`         | URL     | —                                              | MediaPickerInline               |
| `video.overlay`        | hex     | —                                              | Color input                     |
| `video.overlayOpacity` | number  | 0–100                                          | Range slider                    |
| `slideshow`            | object  | See slideshow section below                    | Conditional panel               |

---

### Hero Slideshow (`HeroBackground.slideshow`)

**Type:** `HeroSlideshow` in `lib/types/landing-page.ts:294-305`
**Schema:** `heroSlideshowSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — appears when `background.type === 'slideshow'`
**Component:** `HeroSection.tsx` — slideshow state machine with `useState`/`useEffect`/`useCallback`
**CSS:** `styles.ts` — classes `lp-slideshow`, `lp-slideshow-fade`, `lp-slideshow-slide-tr`, `lp-slideshow-zoom`, `lp-slideshow-blur`, `lp-slideshow-flip`, `lp-slideshow-kenburns`, `lp-slide-active`, `lp-slide-prev`, `lp-slideshow-overlay`, `lp-slideshow-indicators`, `lp-slideshow-dot`, `lp-slideshow-arrow`

| Field                | Type    | Values / Range                                 | Default | Editor Control                      |
| -------------------- | ------- | ---------------------------------------------- | ------- | ----------------------------------- |
| `images`             | array   | `HeroSlideshowImage[]` (1–10)                  | `[]`    | MediaPickerInline + reorder buttons |
| `images[].url`       | URL     | —                                              | —       | MediaPickerInline                   |
| `images[].alt`       | string  | max 200 chars                                  | —       | Input                               |
| `interval`           | number  | 3–15 seconds                                   | 5       | Range slider                        |
| `transition`         | enum    | `fade` `slide` `zoom` `blur` `flip` `kenburns` | `fade`  | Button group (TRANSITION_STYLES)    |
| `transitionDuration` | number  | 300–2000 ms                                    | 800     | Range slider                        |
| `autoPlay`           | boolean | —                                              | `true`  | Switch                              |
| `pauseOnHover`       | boolean | —                                              | `false` | Switch                              |
| `showIndicators`     | boolean | —                                              | `true`  | Switch                              |
| `showArrows`         | boolean | —                                              | `true`  | Switch                              |
| `overlay`            | hex     | —                                              | —       | Color input                         |
| `overlayOpacity`     | number  | 0–100                                          | 40      | Range slider                        |

**Component logic:** `TRANSITION_CLASS_MAP` maps `HeroTransitionStyle` → CSS class. Timer managed by `useRef<setInterval>`. `currentSlide`/`prevSlide` state drives active/prev CSS classes. `onMouseEnter`/`onMouseLeave` handles `pauseOnHover`.

---

### Hero Content Animation (`HeroEnhancedContent.contentAnimation`)

**Type:** `HeroContentAnimation` in `lib/types/landing-page.ts:310-314`
**Schema:** `heroContentAnimationSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — Effects tab, first section
**Component:** `HeroSection.tsx` — `introClass` applied to content wrapper, `delay()` function for stagger
**CSS:** `styles.ts` — keyframes `lp-hero-intro-*` and classes `lp-hero-intro`, `lp-hero-intro-fade-up`, `lp-hero-intro-fade-down`, `lp-hero-intro-slide-right`, `lp-hero-intro-slide-left`, `lp-hero-intro-zoom-in`, `lp-hero-intro-blur-in`, `lp-hero-intro-typewriter`

| Field          | Type    | Values                                                                                   | Default | Editor Control                  |
| -------------- | ------- | ---------------------------------------------------------------------------------------- | ------- | ------------------------------- |
| `intro`        | enum    | `none` `fade-up` `fade-down` `slide-right` `slide-left` `zoom-in` `blur-in` `typewriter` | `none`  | Button group (INTRO_ANIMATIONS) |
| `stagger`      | boolean | —                                                                                        | `true`  | Switch                          |
| `staggerDelay` | number  | 50–300 ms                                                                                | 120     | Range slider                    |

**Component logic:** `introClass = introType !== 'none' ? 'lp-hero-intro lp-hero-intro-${introType}' : ''`. Each child element gets `animationDelay: i * staggerDelay` via the `delay()` helper.

---

### Hero Decoration (`HeroEnhancedContent.decoration`)

**Type:** `HeroDecoration` in `lib/types/landing-page.ts:379-392`
**Schema:** `heroDecorationSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — split across Background tab (pattern/blobs) and Effects tab (bgShape, mask)
**Component:** `HeroSection.tsx` — conditional rendering of blobs, patterns, shapes, masks

| Field            | Type    | Values / Range                                                                                                 | Default             | Editor Location                          |
| ---------------- | ------- | -------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------- |
| `showPattern`    | boolean | —                                                                                                              | `true`              | Background tab                           |
| `showBlobs`      | boolean | —                                                                                                              | `true`              | Background tab                           |
| `showParticles`  | boolean | —                                                                                                              | `false`             | Background tab                           |
| `patternColor`   | hex     | —                                                                                                              | `var(--lp-card-bg)` | Background tab                           |
| `blobColors`     | hex[]   | max 3                                                                                                          | —                   | Background tab                           |
| `bgShape`        | enum    | `none` `shatter` `paint-splash` `geometric` `liquid` `waves-abstract` `dots-grid` `circles`                    | `none`              | Effects tab                              |
| `bgShapeColor`   | hex     | —                                                                                                              | textColor           | Effects tab                              |
| `bgShapeOpacity` | number  | 0–100                                                                                                          | 30                  | Effects tab                              |
| `maskStyle`      | enum    | `none` `brush-stroke` `torn-paper` `distressed` `deckle-edge` `painted` `diagonal-rough` `wave-rough` `custom` | `none`              | Effects tab                              |
| `maskWidth`      | number  | 80–120 %                                                                                                       | 100                 | Effects tab (visible when mask ≠ none)   |
| `maskHeight`     | number  | 80–120 %                                                                                                       | 100                 | Effects tab (visible when mask ≠ none)   |
| `customMask`     | object  | See custom mask below                                                                                          | —                   | Effects tab (visible when mask = custom) |

---

### Hero Background Shapes (`decoration.bgShape`)

**Type:** `HeroBgShape` in `lib/types/landing-page.ts:316`
**Component:** `HeroBgShapeRenderer` in `HeroSection.tsx:60-167` — renders inline SVG for each shape
**CSS:** `styles.ts` — classes `lp-hero-bg-shape`, `lp-shape-animate-1`, `lp-shape-animate-2`, keyframes `lp-shape-float-1`, `lp-shape-float-2`
**Editor:** Effects tab — grid picker (BG_SHAPES constant) + color input + opacity slider

| Shape            | SVG Elements                      | Animation        |
| ---------------- | --------------------------------- | ---------------- |
| `shatter`        | 7 polygons at varied opacity      | float-1, float-2 |
| `paint-splash`   | Bezier paths, circles             | float-1, float-2 |
| `geometric`      | Rotated rects, triangles, hexagon | float-1, float-2 |
| `liquid`         | Organic bezier blobs              | float-1, float-2 |
| `waves-abstract` | 3 layered wave paths              | float-1, float-2 |
| `dots-grid`      | 35 circles in grid pattern        | float-1, float-2 |
| `circles`        | 7 circles, mixed fill/stroke      | float-1, float-2 |

---

### Hero Mask Styles (`decoration.maskStyle`)

**Type:** `HeroMaskStyle` in `lib/types/landing-page.ts:318`
**CSS:** `styles.ts` — classes `lp-hero-mask` (base), `lp-hero-mask-<style>` (per-style mask-image)
**Component:** `HeroSection.tsx` — `maskClass` applied to `<section>` className, `maskSizeStyle` spread into inline style
**Editor:** Effects tab — grid picker (MASK_STYLES constant) + width/height sliders

Each preset mask uses an inline SVG data URI with `feTurbulence` + `feDisplacementMap` filters:

| Style            | CSS Class                     | Noise Type   | Frequency  | Scale | Extras               |
| ---------------- | ----------------------------- | ------------ | ---------- | ----- | -------------------- |
| `brush-stroke`   | `lp-hero-mask-brush-stroke`   | turbulence   | 0.015×0.04 | 35    | 4 octaves            |
| `torn-paper`     | `lp-hero-mask-torn-paper`     | fractalNoise | 0.04×0.08  | 45    | 5 octaves            |
| `distressed`     | `lp-hero-mask-distressed`     | fractalNoise | 0.065      | 55    | 6 octaves            |
| `deckle-edge`    | `lp-hero-mask-deckle-edge`    | turbulence   | 0.025×0.06 | 28    | blur=1               |
| `painted`        | `lp-hero-mask-painted`        | turbulence   | 0.008×0.03 | 50    | blur=2               |
| `diagonal-rough` | `lp-hero-mask-diagonal-rough` | fractalNoise | 0.03×0.05  | 30    | polygon base shape   |
| `wave-rough`     | `lp-hero-mask-wave-rough`     | turbulence   | 0.01×0.02  | 40    | wave path base shape |

**Width/Height controls:** Applied via inline `mask-size` / `-webkit-mask-size` on the `<section>`. Values 80–120% control how much edge effect is visible (< 100% = deeper cuts, > 100% = subtler).

---

### Hero Custom Mask (`decoration.customMask`)

**Type:** `HeroCustomMask` in `lib/types/landing-page.ts:320-330`
**Schema:** Inline `z.object({...})` inside `heroDecorationSchema`
**Component:** `HeroSection.tsx` — `buildCustomMaskSvg()` generates dynamic SVG data URI at render time
**Editor:** Effects tab — advanced panel with 9 sliders (visible when `maskStyle === 'custom'`)
**CSS:** No static CSS needed — mask-image is generated inline

| Field          | Type    | Range                       | Default      | Editor Label    | What It Controls                 |
| -------------- | ------- | --------------------------- | ------------ | --------------- | -------------------------------- |
| `noiseType`    | enum    | `turbulence` `fractalNoise` | `turbulence` | نوع التشويش     | Organic vs crystalline pattern   |
| `frequencyX`   | number  | 0.005–0.100                 | 0.020        | خشونة أفقية     | Horizontal roughness of edges    |
| `frequencyY`   | number  | 0.005–0.100                 | 0.040        | خشونة عمودية    | Vertical roughness of edges      |
| `octaves`      | integer | 1–6                         | 4            | مستوى التفاصيل  | Detail/complexity level          |
| `scale`        | number  | 10–80                       | 35           | شدة التشويه     | Displacement intensity           |
| `seed`         | integer | 1–100                       | 2            | بذرة العشوائية  | Randomization pattern            |
| `blur`         | number  | 0–5                         | 0            | نعومة الحواف    | Gaussian blur on edges           |
| `inset`        | number  | 0–80                        | 30           | هامش داخلي      | Distance from edges (viewBox px) |
| `borderRadius` | number  | 0–40                        | 8            | استدارة الزوايا | Corner rounding of base rect     |

**`buildCustomMaskSvg()` output:** Generates `url("data:image/svg+xml,<encoded-svg>")` containing a `<rect>` with an SVG filter using the above parameters. Applied via inline `mask-image` / `-webkit-mask-image`.

---

### Hero Layout & Content

**Type:** `HeroLayout` in `lib/types/landing-page.ts:364-369`
**Schema:** `heroLayoutSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — Layout tab

| Field           | Type | Values                                                                           | Default    |
| --------------- | ---- | -------------------------------------------------------------------------------- | ---------- |
| `variant`       | enum | `centered` `left-aligned` `right-aligned` `split-image-right` `split-image-left` | `centered` |
| `height`        | enum | `auto` `screen` `large` `medium`                                                 | `large`    |
| `contentWidth`  | enum | `narrow` `default` `wide`                                                        | `default`  |
| `verticalAlign` | enum | `top` `center` `bottom`                                                          | `center`   |

**Type:** `HeroEnhancedContent` (top-level fields) in `lib/types/landing-page.ts:394-408`

| Field         | Type                   | Editor Tab             |
| ------------- | ---------------------- | ---------------------- |
| `heading`     | string                 | Content                |
| `subheading`  | string                 | Content                |
| `badge`       | string                 | Content                |
| `badgeColor`  | hex                    | Content                |
| `textColor`   | hex                    | Content                |
| `headingSize` | `default` `large` `xl` | Content                |
| `ctas`        | `HeroCta[]` (max 3)    | CTAs                   |
| `media`       | `HeroMedia`            | Layout (split layouts) |

---

### Hero CTAs (`HeroEnhancedContent.ctas`)

**Type:** `HeroCta` in `lib/types/landing-page.ts:356-362`
**Schema:** `heroCtaSchema` in `lib/validations/landing-page.ts`
**Editor:** `hero-settings-editor.tsx` — CTAs tab

| Field   | Type   | Values                                  |
| ------- | ------ | --------------------------------------- |
| `text`  | string | 1–50 chars                              |
| `url`   | string | max 500 chars                           |
| `style` | enum   | `primary` `secondary` `outline` `ghost` |
| `size`  | enum   | `sm` `md` `lg`                          |
| `icon`  | string | Icon name (max 10 chars)                |

---

### Section Dividers

**Type:** `DividerShape` in `section-dividers.tsx:5`
**Stored in:** `theme_settings.style.dividerShape`
**Component:** `SectionDivider` in `section-dividers.tsx` — renders SVG shapes
**Editor:** `theme-settings.tsx` — grid picker with inline SVG previews

| Shape           | SVG Element                                  |
| --------------- | -------------------------------------------- |
| `wave`          | Single smooth wave path                      |
| `curve`         | Quadratic bezier curve                       |
| `triangle`      | Centered triangle polygon                    |
| `zigzag`        | 12-point zigzag polygon                      |
| `arrow`         | Wide arrow polygon                           |
| `tilt`          | Diagonal tilt polygon                        |
| `waves-layered` | 3 layered wave paths (0.3, 0.6, 1.0 opacity) |

**Rendering:** Each section component checks `config.theme_settings?.style?.dividerShape` and conditionally renders `<SectionDivider>` at top/bottom. The hero section's built-in bottom wave is hidden when `dividerShape !== 'none'` to avoid doubling.

---

## DB Notes

- Landing page config is stored as **JSONB** in the `landing_pages` table (`config` column).
- Section content is stored as **JSONB** in `landing_page_sections` table (`content` column).
- No migration is needed when adding new optional fields — JSONB is schema-flexible.
- Existing records without the new field will use the component's default value.
