# Core UI Components - Branding Integration Analysis

## Overview

This document outlines all UI components in the HSA platform that require branding integration to support the dynamic branding system. Components are categorized by priority and current integration status.

**Created:** March 28, 2026  
**Purpose:** Systematic branding integration roadmap  
**Total Components:** 57+ components needing integration

---

## Available Branding Properties

### Colors (Light Mode)

- `color_primary` - Primary brand color (#7038BE)
- `color_primary_foreground` - Primary text color (#FFFFFF)
- `color_secondary` - Secondary color (#42C4BE)
- `color_accent` - Accent color (#4F5BD5)
- `color_gradient_from` - Gradient start (#7038BE)
- `color_gradient_to` - Gradient end (#42C4BE)

### Colors (Dark Mode - Optional)

- `color_primary_dark` - Primary brand color for dark mode (falls back to light)
- `color_primary_dark_foreground` - Primary text color for dark mode (#FFFFFF)
- `color_secondary_dark` - Secondary color for dark mode (falls back to light)
- `color_accent_dark` - Accent color for dark mode (falls back to light)
- `color_gradient_from_dark` - Gradient start for dark mode (falls back to light)
- `color_gradient_to_dark` - Gradient end for dark mode (falls back to light)

### Design System - Background Layer

**Light Mode:**

- `bg_light` - Main app background (#FAFAFA)
- `bg_light_subtle` - Subtle background variant (#F5F5F5)
- `bg_light_muted` - Muted background (#E5E5E5)

**Dark Mode:**

- `bg_dark` - Main app background (#0A0A0A)
- `bg_dark_subtle` - Subtle background variant (#141414)
- `bg_dark_muted` - Muted background (#1F1F1F)

### Design System - Surface Layer

**Light Mode:**

- `surface_light` - Card/panel background (#FFFFFF)
- `surface_light_variant` - Alternative surface (#FAFAFA)
- `surface_light_elevated` - Elevated surface/modals (#FFFFFF)

**Dark Mode:**

- `surface_dark` - Card/panel background (#1A1A1A)
- `surface_dark_variant` - Alternative surface (#262626)
- `surface_dark_elevated` - Elevated surface/modals (#2E2E2E)

### Design System - Component Layer

**Light Mode:**

- `component_bg_light` - Component background (#FFFFFF)
- `component_bg_light_muted` - Muted component bg (#F5F5F5)
- `component_bg_light_subtle` - Subtle component bg (#EBEBEB)

**Dark Mode:**

- `component_bg_dark` - Component background (#1C1C1C)
- `component_bg_dark_muted` - Muted component bg (#2A2A2A)
- `component_bg_dark_subtle` - Subtle component bg (#404040)

### Design System - Borders & Text

**Light Mode:**

- `border_light` - Border color (#E5E5E5)
- `border_light_subtle` - Subtle border (#F0F0F0)
- `divider_light` - Divider color (#E5E5E5)
- `text_dark` - Text on light backgrounds (#0A0A0A)
- `text_dark_muted` - Muted text (rgba(10,10,10,0.7))

**Dark Mode:**

- `border_dark` - Border color (#2E2E2E)
- `border_dark_subtle` - Subtle border (#1F1F1F)
- `divider_dark` - Divider color (#2E2E2E)
- `text_light` - Text on dark backgrounds (#FFFFFF)
- `text_light_muted` - Muted text (rgba(255,255,255,0.7))

### Typography

- `font_heading` - Heading font (Readex Pro)
- `font_body` - Body font (Readex Pro)

### Language & Direction

- `default_language` - 'ar' | 'en'
- `default_direction` - 'ltr' | 'rtl'
- `auto_detect_direction` - boolean

### Identity

- `platform_name` - Platform name (Arabic)
- `platform_name_en` - Platform name (English)
- `tagline` - Tagline (Arabic)
- `tagline_en` - Tagline (English)

---

## Critical: CSS Custom Properties Approach

**Template literals in Tailwind classes DON'T WORK:**

```tsx
// BAD - Tailwind JIT can't parse this at build time
className={`bg-[${branding.brand_primary}]`}
```

**CORRECT - Use CSS Custom Properties (Project Convention):**

```tsx
// CSS variables injected by BrandingCssInjector (ALREADY EXISTS in project)
// --brand-primary, --brand-secondary, --brand-accent
// --brand-primary-foreground
// --brand-gradient-from, --brand-gradient-to
// --brand-font-heading, --brand-font-body

// Tailwind HSL variables (for shadcn components - auto-converted by BrandingCssInjector)
// --primary, --primary-foreground, --secondary, --accent, --ring

// 2. Use static references in components
className = "bg-primary text-primary-foreground"; // Uses injected --primary HSL
className = "bg-[var(--brand-primary)]"; // Direct brand color reference
```

---

## High Priority Components (Core UI)

### 1. Button Component (`button.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\button.tsx`  
**Impact:** Most used component across the platform  
**Current Issues:**

- Uses static `bg-primary` instead of branding CSS variables
- Missing dynamic color application
- Hardcoded variant colors (success, warning)

**Integration Needed:**

```tsx
// Use shadcn standard variables (injected as HSL by BrandingCssInjector)
const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:opacity-90",
        secondary: "bg-secondary text-secondary-foreground hover:opacity-90",
        outline: "border border-primary text-primary hover:bg-primary/10",
        ghost: "hover:bg-primary/10 text-primary",
        // Keep semantic colors unchanged
        success: "bg-green-600 text-white hover:bg-green-700",
        warning: "bg-amber-500 text-white hover:bg-amber-600",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
    },
  },
);
```

---

### 2. Badge Component (`badge.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\badge.tsx`  
**Impact:** Status indicators, labels, and tags  
**Current Issues:**

- Uses static `bg-primary` instead of branding CSS variables
- Hardcoded semantic colors

**Integration Needed:**

```tsx
const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground border-transparent",
        secondary: "bg-secondary text-secondary-foreground border-transparent",
        outline: "border border-primary text-primary",
      },
    },
  },
);
```

---

### 3. Card Component (`card.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\card.tsx`  
**Impact:** Container for all content sections  
**Current Issues:**

- Uses static `bg-card` instead of branding
- Missing accent color integration

**Integration Needed:**

```tsx
// Card container with subtle branding
const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { variant?: "default" | "branded" }
>(({ className, variant = "default", ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-2xl border text-card-foreground shadow-card-soft transition-all",
      variant === "default" && "bg-card border-border",
      variant === "branded" && "bg-primary/5 border-secondary/20",
      className,
    )}
    {...props}
  />
));
```

---

### 4. Input Component (`input.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\input.tsx`  
**Impact:** Form inputs across all forms  
**Current Issues:**

- Missing branding color integration
- No focus state branding

**Integration Needed:**

```tsx
<input
  className={cn(
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background",
    "placeholder:text-muted-foreground",
    // Uses shadcn ring variable (injected by BrandingCssInjector)
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50",
    className,
  )}
  {...props}
/>
```

---

### 5. Select Component (`select.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\select.tsx`  
**Impact:** Dropdown selections in forms  
**Current Issues:**

- Missing branding colors
- Static hover states

**Integration Needed:**

```tsx
// SelectTrigger with branded focus (uses shadcn ring variable)
<SelectTrigger
  className={cn(
    "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm",
    "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50",
    className
  )}
/>

// SelectItem with branded hover
<SelectItem
  className={cn(
    "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none",
    "data-[highlighted]:bg-primary/10 data-[highlighted]:text-primary",
    "data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
  )}
/>
```

### 6. Textarea Component (`textarea.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\textarea.tsx`  
**Impact:** Multi-line text inputs  
**Current Issues:**

- Missing branded focus states

**Integration Needed:**

```tsx
<textarea
  className={cn(
    "flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background",
    "placeholder:text-muted-foreground",
    // Uses shadcn ring variable (injected by BrandingCssInjector)
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50",
    className,
  )}
  {...props}
/>
```

### 7. Theme Toggle Component (`theme-toggle.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\theme-toggle.tsx`  
**Impact:** Theme switching functionality  
**Current Issues:**

- No branding integration
- Static styling

**Integration Needed:**

```tsx
// Use branded accent colors for active state
<button
  className={cn(
    "inline-flex items-center justify-center rounded-md text-sm font-medium",
    "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
  )}
>
  {/* Toggle content */}
</button>
```

---

## Medium Priority Components (Feature UI)

### 8. KPI Card Component (`kpi-card.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\dashboard\kpi-card.tsx`  
**Impact:** Dashboard metrics display  
**Current Issues:**

- Uses static color variants
- Missing gradient integration

**Integration Needed:**

```tsx
// Replace static colors with CSS variable references
const variants = {
  info: {
    bg: "bg-primary/10",
    border: "border-primary/20",
    text: "text-primary",
    gradient: "from-primary/10 to-secondary/5",
  },
  success: {
    // Keep semantic - green
    bg: "bg-green-500/10",
    border: "border-green-500/20",
    text: "text-green-600",
  },
};
```

---

### 9. Chat Widget Component (`chat-widget.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\chat\chat-widget.tsx`  
**Impact:** Customer communication interface  
**Current Issues:**

- Missing branding colors
- Static bubble colors

**Integration Needed:**

```tsx
// Chat header with branding (using brand-* variables for direct colors)
<div className="bg-[var(--brand-primary)] text-[var(--brand-primary-foreground)]">
  <h3 style={{ fontFamily: 'var(--brand-font-heading)' }}>{platformName}</h3>
</div>

// Agent messages with branded colors
<div className="bg-primary/10 text-primary border-l-4 border-primary">
  {/* Message content */}
</div>
```

### 10. Product Card Component (`product-card.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\customer\product-card.tsx`  
**Impact:** Customer catalog display  
**Current Issues:**

- Missing branding integration
- Static hover states

**Integration Needed:**

```tsx
<div
  className={cn(
    "group relative rounded-xl border bg-card p-4 transition-all",
    "hover:border-primary/50 hover:shadow-lg",
    "focus-within:ring-2 focus-within:ring-primary",
  )}
>
  {/* Card content */}
</div>
```

### 11. Service Card Component (`service-card.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\customer\service-card.tsx`  
**Impact:** Service catalog display  
**Current Issues:**

- Missing branding colors

**Integration Needed:**

```tsx
// Similar to Product Card
className = "hover:border-secondary/50 hover:bg-secondary/5";
```

### 12. Alert Card Component (`alert-card.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\dashboard\alert-card.tsx`  
**Impact:** Dashboard alerts display  
**Current Issues:**

- Static alert colors

**Integration Needed:**

```tsx
// Keep semantic colors for alerts (error, warning, success)
// Use branding only for 'info' type
const alertStyles = {
  info: "border-primary/20 bg-primary/5 text-primary",
  warning: "border-amber-500/20 bg-amber-500/5 text-amber-700", // Keep semantic
  error: "border-red-500/20 bg-red-500/5 text-red-700", // Keep semantic
  success: "border-green-500/20 bg-green-500/5 text-green-700", // Keep semantic
};
```

### 13. Dialog Component (`dialog.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\dialog.tsx`  
**Impact:** Modal dialogs  
**Current Issues:**

- Missing branding colors for primary actions

**Integration Needed:**

```tsx
// Dialog actions use branded button
<DialogFooter>
  <Button variant="outline">Cancel</Button>
  <Button>Confirm</Button> {/* Uses default branded variant */}
</DialogFooter>
```

### 14. Dropdown Menu Component (`dropdown-menu.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\dropdown-menu.tsx`  
**Impact:** Navigation menus  
**Current Issues:**

- Static hover states

**Integration Needed:**

```tsx
<DropdownMenuItem
  className={cn(
    "relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none",
    "focus:bg-primary/10 focus:text-primary",
  )}
/>
```

### 15. Tooltip Component (`tooltip.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\tooltip.tsx`  
**Impact:** UI tooltips  
**Current Issues:**

- Missing branding colors

**Integration Needed:**

```tsx
// Optional: branded tooltip variant
<TooltipContent
  className={cn(
    "z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md",
    "data-[state=delayed-open]:animate-in data-[state=closed]:animate-out",
  )}
/>
```

### 16. Popover Component (`popover.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\popover.tsx`  
**Impact:** Floating content  
**Current Issues:**

- Static styling

**Integration Needed:**

```tsx
// Minimal branding needed - keep neutral
<PopoverContent className="z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none" />
```

### 17. Tabs Component (`tabs.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\tabs.tsx`  
**Impact:** Tab navigation  
**Current Issues:**

- Missing branding active states

**Integration Needed:**

```tsx
<TabsTrigger
  className={cn(
    "inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium",
    "ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm",
  )}
/>
```

### 18. Accordion Component (`accordion.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\accordion.tsx`  
**Impact:** Expandable content  
**Current Issues:**

- Static styling

**Integration Needed:**

```tsx
// Minimal branding - focus states only
<AccordionTrigger
  className={cn(
    "flex flex-1 items-center justify-between py-4 font-medium transition-all",
    "hover:text-primary",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  )}
/>
```

### 19. Progress Component (`progress.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\progress.tsx`  
**Impact:** Progress indicators  
**Current Issues:**

- Missing branding colors

**Integration Needed:**

```tsx
// Use primary color for indicator (shadcn variable)
<div
  className="h-full w-full flex-1 bg-primary transition-all"
  style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
/>
```

### 20. Slider Component (`slider.tsx`)

**Path:** `d:\Projects\Web\HSA\apps\admin\components\ui\slider.tsx`  
**Impact:** Range inputs  
**Current Issues:**

- Static colors

**Integration Needed:**

```tsx
// Use shadcn variables for track and thumb
<SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-primary/20">
  <SliderPrimitive.Range className="absolute h-full bg-primary" />
</SliderPrimitive.Track>
<SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-background ring-offset-background transition-colors" />
```

### 21-57. Other Components

See component list below for remaining components. Apply same patterns:

- **Progress/Slider**: Use `bg-primary` for fill (shadcn variable)
- **Accordion**: Minimal branding needed
- **Charts**: Pass color values as props from branded wrapper

---

## Complete Component List

### Basic UI Components (42 files)

| Component               | Path                          | Priority | Status               |
| ----------------------- | ----------------------------- | -------- | -------------------- |
| button.tsx              | `/ui/button.tsx`              | 🔥 High  | ❌ Needs Integration |
| badge.tsx               | `/ui/badge.tsx`               | 🔥 High  | ❌ Needs Integration |
| card.tsx                | `/ui/card.tsx`                | 🔥 High  | ❌ Needs Integration |
| input.tsx               | `/ui/input.tsx`               | 🔥 High  | ❌ Needs Integration |
| select.tsx              | `/ui/select.tsx`              | 🔥 High  | ❌ Needs Integration |
| textarea.tsx            | `/ui/textarea.tsx`            | 🔥 High  | ❌ Needs Integration |
| theme-toggle.tsx        | `/ui/theme-toggle.tsx`        | 🔥 High  | ❌ Needs Integration |
| dialog.tsx              | `/ui/dialog.tsx`              | 💡 Low   | ❌ Needs Integration |
| alert.tsx               | `/ui/alert.tsx`               | 💡 Low   | ❌ Needs Integration |
| dropdown-menu.tsx       | `/ui/dropdown-menu.tsx`       | 💡 Low   | ❌ Needs Integration |
| tooltip.tsx             | `/ui/tooltip.tsx`             | 💡 Low   | ❌ Needs Integration |
| popover.tsx             | `/ui/popover.tsx`             | 💡 Low   | ❌ Needs Integration |
| tabs.tsx                | `/ui/tabs.tsx`                | 💡 Low   | ❌ Needs Integration |
| accordion.tsx           | `/ui/accordion.tsx`           | 💡 Low   | ❌ Needs Integration |
| progress.tsx            | `/ui/progress.tsx`            | 💡 Low   | ❌ Needs Integration |
| slider.tsx              | `/ui/slider.tsx`              | 💡 Low   | ❌ Needs Integration |
| switch.tsx              | `/ui/switch.tsx`              | 💡 Low   | ❌ Needs Integration |
| checkbox.tsx            | `/ui/checkbox.tsx`            | 💡 Low   | ❌ Needs Integration |
| radio-group.tsx         | `/ui/radio-group.tsx`         | 💡 Low   | ❌ Needs Integration |
| calendar.tsx            | `/ui/calendar.tsx`            | 💡 Low   | ❌ Needs Integration |
| pagination.tsx          | `/ui/pagination.tsx`          | 💡 Low   | ❌ Needs Integration |
| table.tsx               | `/ui/table.tsx`               | 💡 Low   | ❌ Needs Integration |
| data-table.tsx          | `/ui/data-table.tsx`          | 💡 Low   | ❌ Needs Integration |
| form.tsx                | `/ui/form.tsx`                | 💡 Low   | ❌ Needs Integration |
| toast.tsx               | `/ui/toast.tsx`               | 💡 Low   | ❌ Needs Integration |
| avatar.tsx              | `/ui/avatar.tsx`              | 💡 Low   | ❌ Needs Integration |
| separator.tsx           | `/ui/separator.tsx`           | 💡 Low   | ❌ Needs Integration |
| scroll-area.tsx         | `/ui/scroll-area.tsx`         | 💡 Low   | ❌ Needs Integration |
| skeleton.tsx            | `/ui/skeleton.tsx`            | 💡 Low   | ❌ Needs Integration |
| collapsible.tsx         | `/ui/collapsible.tsx`         | 💡 Low   | ❌ Needs Integration |
| command.tsx             | `/ui/command.tsx`             | 💡 Low   | ❌ Needs Integration |
| combobox.tsx            | `/ui/combobox.tsx`            | 💡 Low   | ❌ Needs Integration |
| multi-select.tsx        | `/ui/multi-select.tsx`        | 💡 Low   | ❌ Needs Integration |
| navigation-link.tsx     | `/ui/navigation-link.tsx`     | 💡 Low   | ❌ Needs Integration |
| navigation-progress.tsx | `/ui/navigation-progress.tsx` | 💡 Low   | ❌ Needs Integration |
| section-selector.tsx    | `/ui/section-selector.tsx`    | 💡 Low   | ❌ Needs Integration |
| sheet.tsx               | `/ui/sheet.tsx`               | 💡 Low   | ❌ Needs Integration |
| label.tsx               | `/ui/label.tsx`               | 💡 Low   | ❌ Needs Integration |
| modal.tsx               | `/ui/modal.tsx`               | 💡 Low   | ❌ Needs Integration |

### Feature-Specific Components (15+ files)

| Component                 | Path                                | Priority  | Status               |
| ------------------------- | ----------------------------------- | --------- | -------------------- |
| kpi-card.tsx              | `/dashboard/kpi-card.tsx`           | ⚡ Medium | ❌ Needs Integration |
| alert-card.tsx            | `/dashboard/alert-card.tsx`         | ⚡ Medium | ❌ Needs Integration |
| evaluation-metrics.tsx    | `/dashboard/evaluation-metrics.tsx` | ⚡ Medium | ❌ Needs Integration |
| managed-teams-card.tsx    | `/dashboard/managed-teams-card.tsx` | ⚡ Medium | ❌ Needs Integration |
| agent-leaderboard.tsx     | `/dashboard/agent-leaderboard.tsx`  | ⚡ Medium | ❌ Needs Integration |
| district-filter.tsx       | `/dashboard/district-filter.tsx`    | ⚡ Medium | ❌ Needs Integration |
| chat-widget.tsx           | `/chat/chat-widget.tsx`             | ⚡ Medium | ❌ Needs Integration |
| chat-message.tsx          | `/chat/chat-message.tsx`            | ⚡ Medium | ❌ Needs Integration |
| chat-message-enhanced.tsx | `/chat/chat-message-enhanced.tsx`   | ⚡ Medium | ❌ Needs Integration |
| create-ticket-dialog.tsx  | `/chat/create-ticket-dialog.tsx`    | ⚡ Medium | ❌ Needs Integration |
| rich-card.tsx             | `/chat/rich-card.tsx`               | ⚡ Medium | ❌ Needs Integration |
| suggestion-chips.tsx      | `/chat/suggestion-chips.tsx`        | ⚡ Medium | ❌ Needs Integration |
| ticket-preview-card.tsx   | `/chat/ticket-preview-card.tsx`     | ⚡ Medium | ❌ Needs Integration |
| typing-indicator.tsx      | `/chat/typing-indicator.tsx`        | ⚡ Medium | ❌ Needs Integration |
| file-upload.tsx           | `/chat/file-upload.tsx`             | ⚡ Medium | ❌ Needs Integration |
| agent-kb-search.tsx       | `/chat/agent-kb-search.tsx`         | ⚡ Medium | ❌ Needs Integration |
| product-card.tsx          | `/customer/product-card.tsx`        | ⚡ Medium | ❌ Needs Integration |
| service-card.tsx          | `/customer/service-card.tsx`        | ⚡ Medium | ❌ Needs Integration |
| favorites-list.tsx        | `/customer/favorites-list.tsx`      | ⚡ Medium | ❌ Needs Integration |
| message-bubble.tsx        | `/customer/message-bubble.tsx`      | ⚡ Medium | ❌ Needs Integration |
| ticket-card.tsx           | `/customer/ticket-card.tsx`         | ⚡ Medium | ❌ Needs Integration |
| product-detail.tsx        | `/customer/product-detail.tsx`      | ⚡ Medium | ❌ Needs Integration |
| service-detail.tsx        | `/customer/service-detail.tsx`      | ⚡ Medium | ❌ Needs Integration |
| catalog-search.tsx        | `/customer/catalog-search.tsx`      | ⚡ Medium | ❌ Needs Integration |
| service-browser.tsx       | `/customer/service-browser.tsx`     | ⚡ Medium | ❌ Needs Integration |
| product-browser.tsx       | `/customer/product-browser.tsx`     | ⚡ Medium | ❌ Needs Integration |
| service-select.tsx        | `/customer/service-select.tsx`      | ⚡ Medium | ❌ Needs Integration |
| district-select.tsx       | `/customer/district-select.tsx`     | ⚡ Medium | ❌ Needs Integration |

### Analytics Components (5+ files)

| Component             | Path                               | Priority | Status               |
| --------------------- | ---------------------------------- | -------- | -------------------- |
| date-range-picker.tsx | `/analytics/date-range-picker.tsx` | 💡 Low   | ❌ Needs Integration |
| export-button.tsx     | `/analytics/export-button.tsx`     | 💡 Low   | ❌ Needs Integration |
| export-dialog.tsx     | `/analytics/export-dialog.tsx`     | 💡 Low   | ❌ Needs Integration |
| area-chart.tsx        | `/charts/area-chart.tsx`           | 💡 Low   | ❌ Needs Integration |
| bar-chart.tsx         | `/charts/bar-chart.tsx`            | 💡 Low   | ❌ Needs Integration |
| heatmap-chart.tsx     | `/charts/heatmap-chart.tsx`        | 💡 Low   | ❌ Needs Integration |
| line-chart.tsx        | `/charts/line-chart.tsx`           | 💡 Low   | ❌ Needs Integration |
| pie-chart.tsx         | `/charts/pie-chart.tsx`            | 💡 Low   | ❌ Needs Integration |

---

## Already Integrated Components (11 files)

### Layout Components

- `sidebar.tsx` - ✅ Uses `platform_name`, `tagline`, `default_direction`
- `app-shell.tsx` - ✅ Uses branding for layout structure

### Authentication Components

- `user-menu.tsx` - ✅ Uses `platform_name`, `primaryColor`

### Landing Page Components (7 files)

- `hero-section.tsx` - ✅ Uses `landing_hero_*` content, colors, fonts
- `features-section.tsx` - ✅ Uses `landing_features_*` content
- `about-section.tsx` - ✅ Uses `landing_about_*` content
- `integration-section.tsx` - ✅ Uses branding content
- `landing-footer.tsx` - ✅ Uses `landing_footer_*`, social links
- `landing-navbar.tsx` - ✅ Uses `landing_nav_links`, logo
- `branding-section.tsx` - ✅ Manages branding settings

---

## BrandingProvider Implementation

**⚠️ ALREADY EXISTS in the project - DO NOT CREATE AGAIN:**

The project already has `BrandingProvider` and `BrandingCssInjector` at:

- `apps/admin/lib/branding/branding-context.tsx`
- `apps/admin/lib/branding/branding-css-injector.tsx`

### CSS Variables Already Injected by `BrandingCssInjector`:

The injector detects the current theme (light/dark) and applies the appropriate colors:

```css
/* Brand variables (hex colors) - switches based on theme */
--brand-primary: #7038be; /* Uses color_primary_dark in dark mode if set */
--brand-primary-foreground: #ffffff; /* Uses color_primary_dark_foreground in dark mode */
--brand-secondary: #42c4be; /* Uses color_secondary_dark in dark mode if set */
--brand-accent: #4f5bd5; /* Uses color_accent_dark in dark mode if set */
--brand-gradient-from: #7038be; /* Uses color_gradient_from_dark in dark mode */
--brand-gradient-to: #42c4be; /* Uses color_gradient_to_dark in dark mode */
--brand-font-heading: "Readex Pro";
--brand-font-body: "Readex Pro";

/* Shadcn HSL variables (auto-converted from hex) - theme aware */
--primary: 250 80% 50%; /* HSL format for shadcn */
--primary-foreground: 0 0% 100%;
--secondary: 174 60% 50%;
--accent: 230 60% 60%;
--ring: 250 80% 50%; /* Focus rings */
```

### Comprehensive 3-Layer Design System:

The branding system now includes a **3-layer design system** following Material Design 3 principles:

#### Layer 1: Background (App Canvas)

```css
/* Light Mode */
--background: #fafafa;
--background-subtle: #f5f5f5;
--background-muted: #e5e5e5;

/* Dark Mode */
--background: #0a0a0a;
--background-subtle: #141414;
--background-muted: #1f1f1f;
```

#### Layer 2: Surface (Cards, Panels, Tables)

```css
/* Light Mode */
--surface: #ffffff;
--surface-variant: #fafafa;
--surface-elevated: #ffffff;
--card: #ffffff;
--popover: #ffffff;

/* Dark Mode */
--surface: #1a1a1a;
--surface-variant: #262626;
--surface-elevated: #2e2e2e;
--card: #1a1a1a;
--popover: #2e2e2e;
```

#### Layer 3: Components (Interactive Elements)

```css
/* Light Mode */
--component-bg: #ffffff;
--component-bg-muted: #f5f5f5;
--component-bg-subtle: #ebebeb;
--input: #ffffff;
--muted: #f5f5f5;

/* Dark Mode */
--component-bg: #1c1c1c;
--component-bg-muted: #2a2a2a;
--component-bg-subtle: #404040;
--input: #1c1c1c;
--muted: #2a2a2a;
```

#### Borders & Text

```css
/* Light Mode */
--border: #e5e5e5;
--border-subtle: #f0f0f0;
--divider: #e5e5e5;
--foreground: #0a0a0a;
--foreground-muted: rgba(10, 10, 10, 0.7);

/* Dark Mode */
--border: #2e2e2e;
--border-subtle: #1f1f1f;
--divider: #2e2e2e;
--foreground: #ffffff;
--foreground-muted: rgba(255, 255, 255, 0.7);
```

### Dark Mode Support:

The branding system supports **separate colors for light and dark themes**:

| Light Mode                 | Dark Mode (Optional)            |
| -------------------------- | ------------------------------- |
| `color_primary`            | `color_primary_dark`            |
| `color_primary_foreground` | `color_primary_dark_foreground` |
| `color_secondary`          | `color_secondary_dark`          |
| `color_accent`             | `color_accent_dark`             |
| `color_gradient_from`      | `color_gradient_from_dark`      |
| `color_gradient_to`        | `color_gradient_to_dark`        |

**Fallback behavior**: If dark mode colors are not set, the light mode colors are used for both themes.

### How to Use in Components:

```tsx
// For shadcn components (RECOMMENDED) - uses HSL variables
className="bg-primary text-primary-foreground"
className="ring-2 ring-ring"  // Focus states

// For direct brand colors (when needed)
className="bg-[var(--brand-primary)]"
style={{ fontFamily: 'var(--brand-font-heading)' }}
```

---

## Implementation Strategy

### Phase 1: Foundation (Day 1)

1. **Verify BrandingCssInjector** - Already exists and working
2. **Test with Button** - Verify `bg-primary` works with injected HSL vars
3. **Check globals.css** - Ensure fallback values exist

### Phase 2: Core UI (Days 2-3)

4. **Button Component** - Use `bg-primary`, `bg-secondary` (HSL vars)
5. **Badge Component** - Use standard shadcn variables
6. **Input/Textarea/Select** - Use `ring-ring` for focus states
7. **Card Component** - Optional branded variant with `bg-primary/5`

### Phase 3: Feature Components (Days 4-5)

8. **Dashboard Components** - KPI cards with `bg-primary/10`
9. **Chat Components** - Header with `[var(--brand-primary)]`
10. **Customer Components** - Product/service cards

### Phase 4: Polish (Day 6)

11. **Tabs, Dropdown** - Use `data-[state=active]:bg-primary`
12. **Charts** - Branded color palette wrapper using brand vars
13. **Testing** - Multiple branding configs

---

## Integration Guidelines

### 1. Use Shadcn HSL Variables (RECOMMENDED)

```tsx
// CORRECT - Uses HSL variables auto-injected by BrandingCssInjector
className="bg-primary text-primary-foreground"
className="bg-secondary text-secondary-foreground"
className="ring-2 ring-ring"  // Focus states
className="bg-accent text-accent-foreground"

// WRONG - Dynamic template literal (Tailwind JIT can't parse)
className={`bg-[${branding.color_primary}]`}
```

### 2. Keep Semantic Colors Unchanged

```tsx
// Don't brand these - they're semantic
success: "bg-green-600 text-white";
warning: "bg-amber-500 text-white";
error: "bg-red-600 text-white";
info: "bg-primary text-primary-foreground"; // Brand info color
```

### 3. Typography via Brand Variables

```tsx
// Use brand variable for font family (when needed)
<h1 style={{ fontFamily: "var(--brand-font-heading)" }}>Title</h1>;

// Or use Tailwind font-sans (already configured)
className = "font-sans";
```

### 4. RTL Support (Already Handled)

```tsx
// BrandingCssInjector already sets:
// document.documentElement.dir = branding.default_direction

// Use logical properties in CSS
className = "text-start"; // Works for both LTR and RTL
className = "ms-2"; // margin-start (logical)
```

### 5. Gradients with Brand Variables

```tsx
// For direct hex colors (chat headers, etc.)
className = "bg-[var(--brand-primary)]";

// For gradient backgrounds
className =
  "bg-gradient-to-r from-[var(--brand-gradient-from)] to-[var(--brand-gradient-to)]";
```

---

## Success Metrics

### Completion Criteria

- [ ] All high-priority components use `bg-primary` / `text-primary-foreground`
- [ ] Focus states use `ring-ring` (shadcn standard)
- [ ] No template literal classNames with dynamic colors
- [ ] RTL/LTR support works (handled by BrandingCssInjector)
- [ ] Semantic colors (success/error/warning) remain unchanged
- [ ] Component variants respect branding
- [ ] Chat widgets can use `[var(--brand-primary)]` for direct colors

### Testing Requirements

- [ ] Visual regression with different branding configs
- [ ] RTL layout testing (Arabic content)
- [ ] Theme switching with branded colors
- [ ] Component variant testing
- [ ] Responsive design verification
- [ ] Build output verification (no missing styles)

---

## Next Steps

### ✅ Completed

1. **Database Migrations** - Added 30+ design system color columns
2. **TypeScript Types** - Updated `PlatformBranding` interface with all new fields
3. **BrandingCssInjector** - Now injects 3-layer design system variables
4. **Admin Settings UI** - Added "نظام التصميم" tab with comprehensive controls
5. **globals.css** - Updated to use hex-based CSS variables

### 🔄 In Progress

6. **Component Integration** - Apply design system to high-priority components:
   - Use `var(--surface)` for Card backgrounds
   - Use `var(--component-bg)` for Input backgrounds
   - Use `var(--border)` for borders
   - Use `var(--foreground)` for text

### ⏳ Pending

7. **Update Button Component** - Verify `bg-primary` works with injected HSL vars
8. **Test Build Output** - Verify branding changes apply immediately
9. **Batch Update** - Apply pattern to all 57+ components
10. **Visual Testing** - Test with different branding configurations

---

**📅 Last Updated:** March 28, 2026  
**👤 Maintainer:** HSA Development Team  
**🔄 Version:** 2.0.0 (Comprehensive 3-Layer Design System)
