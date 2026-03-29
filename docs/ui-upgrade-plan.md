# HSA UI Upgrade Plan

> **Generated from codebase audit** — quantified gaps between the current state and the design system defined in `3-layer-ui-system.md`.

---

## Audit Summary

| Issue | Matches | Files | Severity |
|-------|---------|-------|----------|
| Physical RTL utilities (`pl-*`, `pr-*`, `ml-*`, `mr-*`) | 781 | 223 | **Critical** |
| Hardcoded hex colors in `.tsx` files | 239 | 51 | High |
| Hardcoded gray-scale classes (`bg-gray-*`, `text-gray-*`, etc.) | 144 | ~40 | High |
| Legacy `animate-pulse` (should be `skeleton`) | 68 | 24 | Medium |
| Non-branded shadows (`shadow-lg`, `shadow-xl`, `shadow-2xl`) | 23 | 20 | Medium |
| Missing `page-enter` on page roots | ~56 pages | 56 | Medium |
| Missing `stagger-children` on grids/lists | 0 usage | — | Low |
| Missing `font-heading` on headings | 1 usage | 1 | Low |

### What's Already Done ✅

The **UI primitives** are already upgraded:

- **`card.tsx`** — `shadow-card-soft`, `rounded-2xl`, `card-interactive` ✅
- **`dialog.tsx`** — `shadow-elevated`, `bg-card`, zoom animations ✅
- **`sheet.tsx`** — `shadow-elevated`, `bg-card`, slide animations ✅
- **`dropdown-menu.tsx`** — `shadow-elevated`, `bg-popover`, `rounded-xl` ✅
- **`skeleton.tsx`** — uses `skeleton` class ✅
- **`globals.css`** — full utility class library defined ✅
- **`BrandingCssInjector`** — complete color/font/direction pipeline ✅
- **`tailwind.config.js`** — semantic color scales, font vars, animations ✅

---

## Upgrade Phases

### Phase 1: RTL Safety (Critical — 781 matches across 223 files)

**Goal:** Replace all physical spacing/positioning utilities with logical equivalents.

| Find | Replace With | Count |
|------|-------------|-------|
| `pl-{n}` | `ps-{n}` | ~200+ |
| `pr-{n}` | `pe-{n}` | ~200+ |
| `ml-{n}` | `ms-{n}` | ~200+ |
| `mr-{n}` | `me-{n}` | ~180+ |
| `ml-auto` | `ms-auto` | scattered |
| `mr-auto` | `me-auto` | scattered |
| `left-{n}` | `start-{n}` | needs review |
| `right-{n}` | `end-{n}` | needs review |
| `text-left` | `text-start` | needs review |
| `text-right` | `text-end` | needs review |

**Approach:**
1. Can be done with bulk find-and-replace, but **must be reviewed** per file — some physical utilities may be intentional (e.g., `pl-8` for `inset` in Radix checkbox indicators).
2. Exclude `components/ui/*.tsx` Radix primitives where physical positioning is tied to absolute positioning of indicators.
3. Exclude `components/landing/*` if the landing page is LTR-only by design.

**Priority files** (highest match count):
- `components/tenants/tabs/ai-limits-tab.tsx` (20)
- `app/(manager)/manager-broadcasts/new/page.tsx` (17)
- `components/messenger/facebook-comments-panel.tsx` (16)
- `app/(manager)/manager-sla-settings/page.tsx` (14)
- `components/admin/user-management-dashboard.tsx` (14)
- `app/(manager)/manager-customers/components/CustomersTab.tsx` (13)
- `app/(manager)/manager-customers/components/ContactListsTab.tsx` (12)
- `components/shared/advanced-filters.tsx` (12)
- `components/tenants/ticket-detail-view.tsx` (12)

---

### Phase 2: Semantic Colors (High — 144 gray-scale + 239 hex)

**Goal:** Replace hardcoded colors with semantic Tailwind classes.

#### 2a. Gray-Scale Replacements

| Find | Replace With |
|------|-------------|
| `bg-gray-50`, `bg-slate-50` | `bg-muted/40` or `bg-background` |
| `bg-gray-100`, `bg-slate-100` | `bg-muted` |
| `bg-gray-200`, `bg-slate-200` | `bg-muted` |
| `bg-gray-800`, `bg-slate-800` | `bg-foreground` or `bg-card` (dark) |
| `bg-gray-900`, `bg-slate-900` | `bg-foreground` |
| `text-gray-400`, `text-slate-400` | `text-muted-foreground` |
| `text-gray-500`, `text-slate-500` | `text-muted-foreground` |
| `text-gray-600`, `text-slate-600` | `text-foreground/70` |
| `text-gray-700`, `text-slate-700` | `text-foreground` |
| `text-gray-900`, `text-slate-900` | `text-foreground` |
| `border-gray-200`, `border-slate-200` | `border-border` |
| `border-gray-300`, `border-slate-300` | `border-border` |

**Priority files** (highest match count):
- `app/reset-password/page.tsx` (15 total)
- `components/shared/performance-monitor-display.tsx` (12)
- `components/admin/invite-user-modal.tsx` (10)
- `app/register/page.tsx` (7)
- `components/auth/user-menu.tsx` (7)
- `app/forgot-password/page.tsx` (5)
- `app/verify-email/page.tsx` (5)
- `app/landing/[tenantSlug]/page.tsx` (6)

#### 2b. Hex Color Review

Most hex colors (239 matches) fall into these categories:

| Category | Action |
|----------|--------|
| **Branding settings page** (color pickers) | **Keep** — legitimate hex for user input |
| **Landing page editors** (theme/hero settings) | **Keep** — user-facing color configuration |
| **Chart colors** | **Replace** with `hsl(var(--chart-{n}))` or `hsl(var(--primary))` |
| **Component code** (hardcoded brand colors) | **Replace** with `var(--brand-primary)` etc. |
| **Landing sections** (inline styles) | **Replace** with CSS variable references where possible |

---

### Phase 3: Loading States (Medium — 68 matches)

**Goal:** Replace all `animate-pulse` with the `skeleton` class or `<Skeleton>` component.

| Find | Replace With |
|------|-------------|
| `animate-pulse rounded bg-gray-*` | `skeleton` class |
| `animate-pulse rounded bg-muted` | `skeleton` class |
| `<div className="h-4 w-24 animate-pulse ...">` | `<Skeleton className="h-4 w-24" />` |

**Priority files:**
- `app/landing/[tenantSlug]/page.tsx` (17 matches)
- `app/(admin)/tenants/[id]/page.tsx` (14)
- `app/(admin)/tenants/tenants-content.tsx` (10)
- `app/(manager)/manager-analytics/page.tsx` (3)
- `components/tenants/tenant-settings-sidebar.tsx` (3)

---

### Phase 4: Branded Shadows (Medium — 23 matches)

**Goal:** Replace generic Tailwind shadows with brand-tinted shadows.

| Find | Replace With | Context |
|------|-------------|---------|
| `shadow-lg` | `shadow-card-soft` | Cards, panels |
| `shadow-xl` | `shadow-elevated` | Modals, dropdowns, floating UI |
| `shadow-2xl` | `shadow-elevated` | Large overlays |

**Priority files:**
- `app/landing/[tenantSlug]/page.tsx` (2)
- `components/landing/integration-section.tsx` (2)
- `components/landing/sections/HeroSection.tsx` (2)
- `app/login/page.tsx` (1)
- `app/register/page.tsx` (1)
- `components/chat/chat-widget.tsx` (1)
- `components/layout/sidebar-new.tsx` (1)
- `components/layout/sidebar.tsx` (1)

---

### Phase 5: Page Entrance Animations (Medium — ~56 pages)

**Goal:** Add `page-enter` to every page root, `section-enter` to secondary sections, and `stagger-children` to grids.

**Current state:** Only `dashboard-content.tsx` uses `page-enter`. Zero files use `stagger-children`.

**Template for every `page.tsx`:**

```tsx
<div className="min-h-screen bg-background page-enter px-6 py-8 space-y-8">
  {/* Page header */}
  <header className="...">
    <h1 className="text-3xl font-heading font-bold text-foreground">...</h1>
  </header>

  {/* Content with staggered cards */}
  <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-children">
    ...
  </section>
</div>
```

**Priority:** Start with the highest-traffic role pages:
1. `app/(admin)/dashboard/` — already done ✅
2. `app/(manager)/manager-dashboard/page.tsx`
3. `app/(agent)/agent-dashboard/page.tsx`
4. `app/(admin)/tenants/page.tsx`
5. `app/(admin)/tickets/page.tsx`
6. `app/(manager)/manager-tickets/page.tsx`
7. `app/(agent)/agent-tickets/page.tsx`
8. Then all remaining pages alphabetically

---

### Phase 6: Typography (Low — 1 usage)

**Goal:** Add `font-heading` to all `<h1>`–`<h3>` elements.

**Current state:** Only `tenants-content.tsx` uses `font-heading`. The CSS auto-applies `--brand-font-heading` to `h1`–`h6` tags, but in JSX we use `<div>` or `<p>` with text sizes, missing the font family.

**Action:** Search for headings and add `font-heading`:

```
text-3xl font-bold  →  text-3xl font-heading font-bold
text-2xl font-bold  →  text-2xl font-heading font-bold
text-xl font-semibold  →  text-xl font-heading font-semibold
```

---

## Execution Order & Estimates

| Phase | Effort | Risk | Can Batch? | Estimated Scope |
|-------|--------|------|------------|-----------------|
| **1. RTL Safety** | Large | Medium (review needed) | Partial — needs per-file review | 223 files |
| **2. Semantic Colors** | Medium | Low | Yes — straightforward replacements | ~50 files |
| **3. Loading States** | Small | Low | Yes — `animate-pulse` → `skeleton` | 24 files |
| **4. Branded Shadows** | Small | Low | Yes — direct replacement | 20 files |
| **5. Page Animations** | Medium | None | No — each page needs layout review | ~56 pages |
| **6. Typography** | Small | None | Yes — add `font-heading` to headings | Many files |

### Recommended Order

```
Phase 3 (Loading)  →  Phase 4 (Shadows)  →  Phase 2 (Colors)  →  Phase 6 (Typography)
   ↓ quick wins first, build momentum
Phase 5 (Animations)  →  Phase 1 (RTL)
   ↓ RTL last because it needs the most review
```

---

## Verification Checklist

After each phase, verify:

- [ ] `npm run build` passes with no errors
- [ ] Visual check in **light mode** + **dark mode**
- [ ] Visual check in **RTL** + **LTR** direction
- [ ] No hardcoded hex colors visible in upgraded files
- [ ] Entrance animations play on page navigation
- [ ] Hover/focus states have smooth transitions
- [ ] Skeletons show shimmer wave (not plain pulse)
- [ ] Shadows have brand tint (not plain gray)

---

## Files Excluded from Upgrade

| Path | Reason |
|------|--------|
| `components/ui/*.tsx` | Radix primitives — already upgraded, physical positioning intentional for indicators |
| `lib/branding/*.tsx` | Infrastructure — not UI components |
| `app/(admin)/settings/branding/page.tsx` | Color picker page — hex values are user inputs |
| `components/tenants/tabs/landing-page/*.tsx` | Landing page editors — hex values are configuration |
| `__tests__/**` | Test files — update after component changes |
| `app/design-system/page.tsx` | Design system showcase — update last |
