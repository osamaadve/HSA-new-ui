# UI Upgrade Task Tracker

> Tracks progress of applying the 3-Layer UI system, new CSS effects, and branding compliance across all pages.
> Reference: [`docs/3-layer-ui-system.md`](./3-layer-ui-system.md) | [`apps/admin/app/globals.css`](../apps/admin/app/globals.css)

---

## ✅ Phase 0 — Foundation (DONE)

- [x] Define and document the 3-Layer semantic system (`docs/3-layer-ui-system.md`)
- [x] Enhance `globals.css` with premium animations, shadows, glassmorphism, shimmer, stagger helpers
- [x] Update `tailwind.config.js` — all colors use `hsl(var(--...))` CSS variables
- [x] Remove legacy hardcoded Enova tokens from `globals.css`
- [x] Run `scripts/apply-3layer-ui.js` (116 files, 562 replacements as baseline)
- [x] Manually refactor Tenants List page (`tenants-content.tsx`) as reference implementation

---

## ✅ Phase 1 — Base UI Primitives (DONE)

> Editing these once cascades the fix to every page automatically.

- [x] **`components/ui/card.tsx`** — Removed `border`, activated `card-interactive` on `hover` prop, upgraded `StatCard` progress bar
- [x] **`components/ui/dialog.tsx`** — `shadow-elevated`, `backdrop-blur-md`, `rounded-2xl`, polished close button (rounded-full + hover:bg-muted)
- [x] **`components/ui/sheet.tsx`** — `shadow-elevated`, removed side border variants, `bg-card`, richer overlay
- [x] **`components/ui/dropdown-menu.tsx`** — `shadow-elevated`, `rounded-xl`, no border, gap-2 items with larger hit target
- [x] **`components/ui/modal.tsx`** — `shadow-elevated`, removed `border border-border`, richer backdrop
- [x] **`components/ui/skeleton.tsx`** — Now uses `skeleton` CSS class (shimmer wave instead of flat pulse)
- [x] **`components/ui/popover.tsx`** — `shadow-elevated`, `rounded-xl`, no border, `sideOffset=6`

---

## 🔄 Phase 2 — Most-Used Pages (IN PROGRESS)

> These are the highest-traffic pages seen by all user roles. Apply full Layer 1/2/3 structure + entrance animations.

### Admin Pages

- [x] **Dashboard** (`app/(admin)/dashboard/dashboard-content.tsx`)
  - [x] Page root → `page-enter`
  - [x] Loading state → `.spinner` CSS class
  - [x] Hero section → `shadow-card-soft`, removed `border border-border`
  - [x] Quick-link buttons → `card-interactive`
  - [x] Info cards → `shadow-card-soft`, removed `border border-border`

- [ ] **Tenants List** (`tenants-content.tsx`) ✅ Layer 1/2/3 done — check animations
  - [ ] Add `page-enter` to root div
  - [ ] Add `stagger-children` to stat cards grid

- [ ] **Tenant Detail** (`app/(admin)/tenants/[id]/page.tsx`)
  - [ ] Sidebar → `bg-card shadow-card-soft` (Layer 2)
  - [ ] Tab content panels → `bg-card shadow-card-soft rounded-2xl`

- [ ] **Users** (`app/(admin)/users/page.tsx`)
  - [ ] Full 3-layer page structure

- [ ] **System Admins** (`app/(admin)/system-admins/page.tsx`)
  - [ ] Table surface → `bg-card shadow-card-soft rounded-2xl`

### Manager Pages

- [x] **Manager Dashboard** (`manager-dashboard/manager-dashboard-content.tsx`)
  - [x] Already uses Framer Motion stagger — no changes needed
  - [x] District/section bars already use `bg-primary` / `bg-success` (semantic)

- [x] **Manager Tickets** (`app/(manager)/manager-tickets/page.tsx`)
  - [x] Stat mini-cards → removed `border-*` color overrides
  - [x] Conversation cards → `card-interactive`
  - [x] Border divider → `border-border/60`

- [x] **Manager Team** (`app/(manager)/manager-team/page.tsx`)
  - [x] Stat cards → removed `border-*` color overrides
  - [x] Loading state → `.spinner` CSS class
  - [x] Member cards → `card-interactive`
  - [x] Cleaned up unused imports (`AnimatePresence`, `Loader2`, `Filter`, etc.)

---

## ✅ Phase 3 — Branding Compliance (DONE)

> All hardcoded Tailwind color utilities replaced with semantic CSS variable tokens.

### Audit Results

- [x] **`ticket-detail-modal.tsx`** — Already fully semantic (bg-primary/5, bg-success/5, text-destructive etc.) — no changes needed
- [x] **`manager-ai-conversations/*.tsx`** — Zero hardcoded color violations found
- [x] **`manager-whatsapp-templates/page.tsx`** — 50+ violations fixed
  - [x] Header/dialog icons: `text-green-600` → `text-success`
  - [x] Stat cards: `text-emerald-600`, `text-amber-600`, `text-purple-600`, `text-sky-600` → semantic tokens
  - [x] Stale-sync warning: `border-amber-200 bg-amber-50/50` → `border-warning/30 bg-warning/5`
  - [x] Template parameter count: `text-blue-600` → `text-primary`
  - [x] Usage stats: `text-blue-600`, `text-emerald-600`, `text-purple-600`, `text-red-600` → semantic
  - [x] Setup guide card: `border-blue-200 bg-blue-50/30` → `border-primary/30 bg-primary/5`
  - [x] MARKETING section: `border-purple-200 bg-purple-50/30` → `border-secondary/30 bg-secondary/5`
  - [x] Template 1–3 containers: `border-purple-300`, `bg-purple-600` → `border-secondary/40`, `bg-secondary`
  - [x] Template 4 (UTILITY) container: `border-sky-300`, `bg-sky-600`, `bg-sky-100 text-sky-700` → `border-primary/40`, `bg-primary`, `bg-primary/20 text-primary`
  - [x] All MARKETING badges: `bg-purple-100 text-purple-700` → `bg-secondary/20 text-secondary-foreground`
  - [x] All body-text code boxes: `border-green-200 bg-green-50/30 text-green-700` → `border-success/30 bg-success/5 text-success`
  - [x] All variable-hint info boxes (4): `bg-blue-50 border-blue-200 text-blue-700/600/70` → `bg-primary/5 border-primary/20 text-primary/70`
- [x] **`manager-whatsapp-settings/page.tsx`** — 3 violations fixed
  - [x] `text-green-600` (header icon) → `text-success`
  - [x] `text-green-500` (Wifi icon) → `text-success`
  - [x] `text-green-500` (CheckCircle) → `text-success`

---

## 🟡 Phase 4 — Polish (LOW IMPACT)

- [ ] **Skeleton loaders** — grep `animate-pulse` and replace with `skeleton` class across all files
- [ ] **Replace manual spinner divs** — Find remaining spinner divs and replace with `.spinner` CSS class
- [ ] **Add `divider-brand`** to section separators in detail pages
- [ ] **Add `.icon-badge`** to section header icons in cards
- [ ] **`bg-radial-glow`** to hero/landing page header sections
- [ ] **Manager Broadcasts** (`manager-broadcasts/page.tsx`) — realtime indicator → `bg-success/10`
- [ ] **Admin templates page** (`app/(admin)/templates/page.tsx`) — `industryColors` map → semantic
- [ ] **Admin analytics page** (`app/(admin)/analytics/page.tsx`) — stat cards + chart colors → semantic
- [ ] **User management dashboard** (`components/admin/user-management-dashboard.tsx`) — roles/workload colors → semantic

---

## 🔧 Technical Debt (BUGS / INFRA)

- [ ] Fix `/api/notifications` for `system_admin` — returns empty because `tenantId` is `null`.
- [ ] Investigate `ci.score` column schema mismatch causing intermittent production build failures.

---

## 📊 Progress Summary

| Phase                   | Status         | Files                                                                 |
| ----------------------- | -------------- | --------------------------------------------------------------------- |
| Phase 0 — Foundation    | ✅ Done        | `globals.css`, `tailwind.config.js`, `3-layer-ui-system.md`           |
| Phase 1 — UI Primitives | ✅ Done        | `card.tsx`, `dialog.tsx`, `sheet.tsx`, `dropdown-menu.tsx`, + 3 more  |
| Phase 2 — Key Pages     | 🔄 In progress | Dashboard ✅, Tickets ✅, Team ✅ — 4 more admin pages pending        |
| Phase 3 — Branding      | ✅ Done        | `manager-whatsapp-templates.tsx` (50+ fixes), `whatsapp-settings` (3) |
| Phase 4 — Polish        | ⬜ Not started | Scattered across codebase                                             |
| Technical Debt          | ⬜ Not started | 2 issues                                                              |
