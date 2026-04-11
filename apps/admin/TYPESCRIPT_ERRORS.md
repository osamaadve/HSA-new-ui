# TypeScript Errors Report

**Total Errors:** 238 errors across 50 files  
**Generated:** February 23, 2026

---

## Summary by Category

| Category | Count | Description |
|----------|-------|-------------|
| React Hook Form | ~120 | Resolver/Control type mismatches in form modals |
| Missing Modules | 8 | vitest, playwright, supabase modules not found |
| Test Matchers | 18 | Jest DOM matchers not typed |
| Type Assertions | 25 | Missing properties, type mismatches |
| Implicit Any | 20 | Parameters implicitly typed as `any` |
| Iterator Issues | 5 | `--downlevelIteration` flag needed |
| Missing Exports | 15 | Functions/members not exported from modules |

---

## Errors by File

### `.next/types/` (2 errors)
```
.next/types/app/global-users/page.ts(2,24): error TS2307: Cannot find module '../../../../app/global-users/page.js'
.next/types/app/global-users/page.ts(5,29): error TS2307: Cannot find module '../../../../app/global-users/page.js'
```

---

### `__tests__/` (57 errors)

#### Missing Test Modules (5 errors)
```
__tests__/components/landing/OptimizedImage.test.tsx(1,65): error TS2307: Cannot find module 'vitest'
__tests__/components/landing/sections.test.tsx(1,42): error TS2307: Cannot find module 'vitest'
__tests__/components/landing/useFocusTrap.test.ts(1,65): error TS2307: Cannot find module 'vitest'
__tests__/components/landing/utils.test.ts(1,38): error TS2307: Cannot find module 'vitest'
__tests__/e2e/landing-page.test.ts(1,30): error TS2307: Cannot find module '@playwright/test'
```

#### Jest DOM Matchers Not Typed (18 errors)
```
__tests__/components/navigation-loading.test.tsx(27,25): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/navigation-loading.test.tsx(33,25): error TS2339: Property 'toHaveAttribute' does not exist
__tests__/components/navigation-loading.test.tsx(34,25): error TS2339: Property 'toHaveAttribute' does not exist
__tests__/components/navigation-loading.test.tsx(35,25): error TS2339: Property 'toHaveAttribute' does not exist
__tests__/components/navigation-loading.test.tsx(46,27): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/navigation-loading.test.tsx(62,31): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/ui/button.test.tsx(7,40): error TS2339: Property 'toHaveTextContent' does not exist
__tests__/components/ui/button.test.tsx(13,20): error TS2339: Property 'toHaveClass' does not exist
__tests__/components/ui/button.test.tsx(19,20): error TS2339: Property 'toHaveClass' does not exist
__tests__/components/ui/button.test.tsx(25,20): error TS2339: Property 'toHaveClass' does not exist
__tests__/components/ui/button.test.tsx(31,20): error TS2339: Property 'toBeDisabled' does not exist
__tests__/components/ui/button.test.tsx(32,51): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/ui/button.test.tsx(38,20): error TS2339: Property 'toBeDisabled' does not exist
__tests__/components/ui/button.test.tsx(44,20): error TS2339: Property 'toBeDisabled' does not exist
__tests__/components/ui/button.test.tsx(67,45): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/ui/button.test.tsx(74,46): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/ui/button.test.tsx(87,51): error TS2339: Property 'toBeInTheDocument' does not exist
__tests__/components/ui/button.test.tsx(88,52): error TS2339: Property 'toBeInTheDocument' does not exist
```

#### E2E Tests Implicit Any (19 errors)
```
__tests__/e2e/landing-page.test.ts(13,30): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(20,58): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(28,65): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(42,55): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(51,62): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(66,55): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(89,62): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(110,59): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(136,56): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(155,55): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(174,55): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(193,68): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(216,60): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(225,47): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(237,70): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(246,62): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(255,53): error TS7006: Parameter 'e' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(263,60): error TS7031: Binding element 'page' implicitly has an 'any' type
__tests__/e2e/landing-page.test.ts(273,49): error TS7031: Binding element 'page' implicitly has an 'any' type
```

#### Missing Utils Exports (13 errors)
```
__tests__/lib/utils.test.ts(3,3): error TS2305: Module '"@/lib/utils"' has no exported member 'formatDate'
__tests__/lib/utils.test.ts(6,3): error TS2305: Module '"@/lib/utils"' has no exported member 'truncate'
__tests__/lib/utils.test.ts(7,3): error TS2305: Module '"@/lib/utils"' has no exported member 'capitalize'
__tests__/lib/utils.test.ts(8,3): error TS2305: Module '"@/lib/utils"' has no exported member 'slugify'
__tests__/lib/utils.test.ts(9,3): error TS2305: Module '"@/lib/utils"' has no exported member 'formatNumber'
__tests__/lib/utils.test.ts(10,3): error TS2305: Module '"@/lib/utils"' has no exported member 'formatCurrency'
__tests__/lib/utils.test.ts(11,3): error TS2305: Module '"@/lib/utils"' has no exported member 'formatFileSize'
__tests__/lib/utils.test.ts(12,3): error TS2305: Module '"@/lib/utils"' has no exported member 'isValidEmail'
__tests__/lib/utils.test.ts(13,3): error TS2305: Module '"@/lib/utils"' has no exported member 'isValidUrl'
__tests__/lib/utils.test.ts(14,3): error TS2305: Module '"@/lib/utils"' has no exported member 'getStatusColor'
__tests__/lib/utils.test.ts(15,3): error TS2305: Module '"@/lib/utils"' has no exported member 'getPriorityColor'
__tests__/lib/utils.test.ts(16,3): error TS2305: Module '"@/lib/utils"' has no exported member 'generateTicketNumber'
__tests__/lib/utils.test.ts(17,3): error TS2305: Module '"@/lib/utils"' has no exported member 'parseTicketNumber'
```

---

### `app/` (27 errors)

#### `app/analytics/` (7 errors)
```
app/analytics/agents/page.tsx(36,28): error TS2339: Property 'app_metadata' does not exist on type 'User'
app/analytics/agents/page.tsx(36,61): error TS2339: Property 'user_metadata' does not exist on type 'User'
app/analytics/page.tsx(10,10): error TS2305: Module '"@/lib/utils"' has no exported member 'formatNumber'
app/analytics/page.tsx(57,26): error TS2339: Property 'app_metadata' does not exist on type 'User'
app/analytics/page.tsx(57,59): error TS2339: Property 'user_metadata' does not exist on type 'User'
app/analytics/page.tsx(274,11): error TS2322: Type '"yellow"' is not assignable to type '"blue" | "green" | "orange" | "violet" | undefined'
app/analytics/page.tsx(282,11): error TS2322: Type '"purple"' is not assignable to type '"blue" | "green" | "orange" | "violet" | undefined'
```

#### `app/analytics/tickets/` (3 errors)
```
app/analytics/tickets/page.tsx(31,28): error TS2339: Property 'app_metadata' does not exist on type 'User'
app/analytics/tickets/page.tsx(31,61): error TS2339: Property 'user_metadata' does not exist on type 'User'
app/analytics/tickets/page.tsx(68,35): error TS2345: Argument of type '{}' is not assignable to parameter of type 'SetStateAction<any[]>'
```

#### `app/api/` (1 error)
```
app/api/messenger/comments/action/route.ts(2,30): error TS2307: Cannot find module '@/lib/supabase/server'
```

#### `app/landing/` (3 errors)
```
app/landing/[tenantSlug]/page.tsx(87,65): error TS2322: Type 'LandingPageConfig | null' is not assignable to type 'LandingPageConfig'
app/landing/[tenantSlug]/page.tsx(417,56): error TS2345: Argument of type 'LandingPageConfig | null | undefined' is not assignable
app/landing/[tenantSlug]/page.tsx(420,20): error TS2345: Argument of type 'LandingPageConfig | null | undefined' is not assignable
```

#### `app/profile/` (4 errors)
```
app/profile/page.tsx(17,11): error TS2339: Property 'addToast' does not exist on type 'ToastContextType'
app/profile/page.tsx(50,9): error TS2353: Object literal may only specify known properties, 'phone' does not exist in type 'Partial<User>'
app/profile/page.tsx(184,31): error TS2339: Property 'last_login' does not exist on type 'User'
app/profile/page.tsx(184,58): error TS2339: Property 'last_login' does not exist on type 'User'
```

#### `app/teams/` (4 errors)
```
app/teams/page.tsx(102,11): error TS2339: Property 'addToast' does not exist on type 'ToastContextType'
app/teams/page.tsx(157,18): error TS2345: Argument of type 'unknown[]' is not assignable to parameter of type 'SetStateAction<Team[]>'
app/teams/page.tsx(158,38): error TS2339: Property 'totalPages' does not exist on type
app/teams/page.tsx(204,50): error TS2339: Property 'name' does not exist on type '{}'
```

#### `app/tickets/[id]/` (12 errors)
```
app/tickets/[id]/page.tsx(83,11): error TS2339: Property 'addToast' does not exist on type 'ToastContextType'
app/tickets/[id]/page.tsx(135,11): error TS2345: Argument of type '(a: TicketMessage, b: TicketMessage) => number' is not assignable
app/tickets/[id]/page.tsx(137,21): error TS2345: Argument of type 'unknown[]' is not assignable to parameter of type 'SetStateAction<TicketMessage[]>'
app/tickets/[id]/page.tsx(164,19): error TS2345: Argument of type '{}' is not assignable to parameter of type 'SetStateAction<TicketDetails | null>'
app/tickets/[id]/page.tsx(194,19): error TS2345: Argument of type '{}' is not assignable to parameter of type 'SetStateAction<TicketDetails | null>'
app/tickets/[id]/page.tsx(227,21): error TS2345: Argument of type '(prev: TicketMessage[]) => unknown[]' is not assignable
app/tickets/[id]/page.tsx(628,25): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
app/tickets/[id]/page.tsx(633,41): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
app/tickets/[id]/page.tsx(636,33): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
app/tickets/[id]/page.tsx(639,30): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
app/tickets/[id]/page.tsx(641,44): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
app/tickets/[id]/page.tsx(641,94): error TS2339: Property 'sla_status' does not exist on type 'TicketDetails'
```

#### `app/tickets/` (3 errors)
```
app/tickets/page.tsx(50,11): error TS2339: Property 'addToast' does not exist on type 'ToastContextType'
app/tickets/page.tsx(83,20): error TS2345: Argument of type 'unknown[]' is not assignable to parameter of type 'SetStateAction<Ticket[]>'
app/tickets/page.tsx(84,38): error TS2339: Property 'totalPages' does not exist on type
```

---

### `components/` (143 errors)

#### `components/charts/` (2 errors)
```
components/charts/heatmap-chart.tsx(40,28): error TS2802: Type 'Set<string>' can only be iterated through when using '--downlevelIteration'
components/charts/heatmap-chart.tsx(41,28): error TS2802: Type 'Set<string>' can only be iterated through when using '--downlevelIteration'
```

#### `components/messenger/` (2 errors)
```
components/messenger/facebook-comments-panel.tsx(4,30): error TS2307: Cannot find module '@/lib/supabase/client'
components/messenger/tiktok-comments-panel.tsx(134,44): error TS2802: Type 'Set<any>' can only be iterated through when using '--downlevelIteration'
```

#### `components/realtime/` (4 errors)
```
components/realtime/index.ts(15,8): error TS2614: Module '"@/lib/realtime"' has no exported member 'RealtimeChannel'
components/realtime/live-data-sync.tsx(129,7): error TS2322: Type '(payload: RealtimePayload) => Record<string, any> | undefined' is not assignable
components/realtime/live-data-sync.tsx(158,7): error TS2322: Type '(payload: RealtimePayload) => Record<string, any> | undefined' is not assignable
components/realtime/live-data-sync.tsx(200,7): error TS2322: Type '(payload: RealtimePayload) => Record<string, any> | undefined' is not assignable
```

#### `components/shared/` (1 error)
```
components/shared/conversation/conversation-panel.tsx(102,17): error TS2322: Property 'ref' does not exist on type 'IntrinsicAttributes & HTMLAttributes<HTMLDivElement>'
```

#### `components/system-admins/` (2 errors)
```
components/system-admins/system-admins-table.tsx(196,17): error TS2322: Type 'TableColumn<SystemAdmin>[]' is not assignable to type 'TableColumn<Record<string, unknown>>[]'
components/system-admins/system-admins-table.tsx(197,17): error TS2322: Type 'SystemAdmin[]' is not assignable to type 'Record<string, unknown>[]'
```

#### `components/tenants/` (118 errors)

**create-district-modal.tsx** (7 errors)
- Lines: 58, 113, 115, 132, 146, 160, 174
- Issue: React Hook Form Resolver/Control type mismatches

**create-priority-modal.tsx** (8 errors)
- Lines: 59, 117, 119, 133, 148, 170, 187, 204
- Issue: React Hook Form Resolver/Control type mismatches

**create-product-category-modal.tsx** (12 errors)
- Lines: 79, 145, 147, 161, 175, 193, 226, 240, 268, 296, 317, 333
- Issue: React Hook Form Resolver/Control type mismatches

**create-product-modal.tsx** (18 errors)
- Lines: 97, 189, 201, 215, 229, 243, 262, 326, 348, 372, 436, 451, 473, 492, 514, 535, 562, 633
- Issue: React Hook Form Resolver/Control type mismatches

**create-service-modal.tsx** (18 errors)
- Lines: 109, 238, 252, 277, 292, 306, 325, 339, 440, 454, 478, 492, 515, 571, 594, 665, 688, 709
- Issue: React Hook Form Resolver/Control type mismatches

**create-team-modal.tsx** (7 errors)
- Lines: 70, 215, 217, 231, 245, 272, 298
- Issue: React Hook Form Resolver/Control type mismatches

**create-ticket-modal.tsx** (13 errors)
- Lines: 86, 147, 149, 163, 181, 206, 231, 256, 283, 308, 333, 351, 369
- Issue: React Hook Form Resolver/Control type mismatches

**edit-service-modal.tsx** (18 errors)
- Lines: 161, 274, 288, 313, 328, 342, 360, 374, 470, 484, 506, 520, 541, 596, 619, 690, 713, 734
- Issue: React Hook Form Resolver/Control type mismatches

#### `components/tenants/tabs/` (15 errors)

**escalation-settings-tab.tsx** (1 error)
```
components/tenants/tabs/escalation-settings-tab.tsx(203,51): error TS2802: Type 'Set<string>' can only be iterated through when using '--downlevelIteration'
```

**landing-page-tab.tsx** (2 errors)
```
components/tenants/tabs/landing-page-tab.tsx(286,25): error TS2322: Type 'LandingPageConfig | null' is not assignable to type 'Record<string, unknown> | null'
components/tenants/tabs/landing-page-tab.tsx(287,25): error TS2322: Type 'LandingPageSection[]' is not assignable to type 'Record<string, unknown>[]'
```

**landing-page/footer-settings.tsx** (1 error)
```
components/tenants/tabs/landing-page/footer-settings.tsx(46,42): error TS2345: Argument of type '{}' is not assignable to parameter of type 'FooterSettings'
```

**landing-page/header-settings.tsx** (1 error)
```
components/tenants/tabs/landing-page/header-settings.tsx(62,42): error TS2345: Argument of type '{}' is not assignable to parameter of type 'HeaderSettings'
```

**landing-page/hero-settings-editor.tsx** (2 errors)
```
components/tenants/tabs/landing-page/hero-settings-editor.tsx(90,9): error TS2322: Type '...' is not assignable to type 'HeroLayout'
components/tenants/tabs/landing-page/hero-settings-editor.tsx(91,9): error TS2322: Type '...' is not assignable to type 'HeroBackground'
```

**landing-page/section-builder.tsx** (1 error)
```
components/tenants/tabs/landing-page/section-builder.tsx(400,41): error TS2741: Property 'heading' is missing in type 'Record<string, any>' but required in type 'HeroEnhancedContent'
```

**landing-page/section-style-editor.tsx** (5 errors)
```
components/tenants/tabs/landing-page/section-style-editor.tsx(81,9): error TS2322: Type '...' is not assignable to type 'SectionBackground'
components/tenants/tabs/landing-page/section-style-editor.tsx(82,9): error TS2322: Type '...' is not assignable to type 'SectionPadding'
components/tenants/tabs/landing-page/section-style-editor.tsx(83,9): error TS2322: Type '...' is not assignable to type 'SectionLayout'
components/tenants/tabs/landing-page/section-style-editor.tsx(84,9): error TS2322: Type '...' is not assignable to type 'SectionAnimation'
components/tenants/tabs/landing-page/section-style-editor.tsx(85,9): error TS2322: Type '...' is not assignable to type 'SectionVisibility'
```

**landing-page/theme-settings.tsx** (5 errors)
```
components/tenants/tabs/landing-page/theme-settings.tsx(151,13): error TS7053: Element implicitly has an 'any' type
components/tenants/tabs/landing-page/theme-settings.tsx(151,33): error TS7053: Element implicitly has an 'any' type
components/tenants/tabs/landing-page/theme-settings.tsx(152,19): error TS7053: Element implicitly has an 'any' type
components/tenants/tabs/landing-page/theme-settings.tsx(154,9): error TS7053: Element implicitly has an 'any' type
components/tenants/tabs/landing-page/theme-settings.tsx(156,41): error TS2345: Argument of type '{}' is not assignable to parameter of type 'ThemeSettings'
```

**ticket-management-tab.tsx** (1 error)
```
components/tenants/tabs/ticket-management-tab.tsx(471,17): error TS2719: Type 'TenantTicket | null' is not assignable to type 'TenantTicket | null'. Two different types with this name exist
```

#### `components/tickets/` (7 errors)
```
components/tickets/escalate-ticket-modal.tsx(405,37): error TS2322: Type 'boolean | null' is not assignable to type 'boolean | undefined'
components/tickets/ticket-priority-badge.tsx(11,9): error TS2344: Type 'TicketPriority' does not satisfy the constraint 'string | number | symbol'
components/tickets/ticket-priority-badge.tsx(40,29): error TS2538: Type 'TicketPriority' cannot be used as an index type
components/tickets/ticket-status-badge.tsx(9,11): error TS2741: Property 'solved' is missing in type
components/tickets/tickets-table.tsx(47,43): error TS2339: Property 'customer_name' does not exist on type 'Ticket'
components/tickets/tickets-table.tsx(57,57): error TS2551: Property 'tenant_name' does not exist on type 'Ticket'. Did you mean 'team_name'?
components/tickets/tickets-table.tsx(72,46): error TS2322: Type 'TicketPriority | undefined' is not assignable to type 'TicketPriority'
components/tickets/tickets-table.tsx(73,33): error TS2339: Property 'sla_breached' does not exist on type 'Ticket'
components/tickets/tickets-table.tsx(93,47): error TS2551: Property 'assigned_to_name' does not exist on type 'Ticket'. Did you mean 'assignee_name'?
```

#### `components/ui/` (3 errors)
```
components/ui/calendar.tsx(57,9): error TS2353: Object literal may only specify known properties, 'IconLeft' does not exist in type 'Partial<CustomComponents>'
components/ui/card.tsx(88,26): error TS2344: Type 'string | undefined' does not satisfy the constraint 'string | number | symbol'
components/ui/use-toast.ts(5,3): error TS2305: Module '"@/components/ui/toast"' has no exported member 'ToastActionElement'
```

---

### `lib/` (1 error)
```
lib/security/rate-limiter.ts(111,31): error TS2802: Type 'MapIterator<[string, RateLimitRecord]>' can only be iterated through when using '--downlevelIteration'
```

---

## Recommended Fixes

### 1. Install Missing Dev Dependencies
```bash
npm install -D vitest @playwright/test @testing-library/jest-dom @types/testing-library__jest-dom
```

### 2. Add `downlevelIteration` to tsconfig.json
```json
{
  "compilerOptions": {
    "downlevelIteration": true
  }
}
```

### 3. Fix React Hook Form Issues
The majority of errors (120+) are due to react-hook-form Resolver/Control type mismatches. Fix by explicitly typing the `useForm` generic:
```typescript
const form = useForm<FormValues>({
  resolver: zodResolver(formSchema) as Resolver<FormValues>,
  // ...
})
```

### 4. Add Missing Type Properties
- Add `sla_status` to `TicketDetails` type
- Add `solved` status to `TicketStatus` type
- Add `app_metadata` and `user_metadata` to `User` type
- Add `addToast` to `ToastContextType`
- Add `totalPages` to pagination type

### 5. Create Missing Modules
- Create `@/lib/supabase/server` module
- Create `@/lib/supabase/client` module
- Export `RealtimeChannel` from `@/lib/realtime`

### 6. Export Missing Utils Functions
Add these exports to `@/lib/utils`:
- `formatDate`, `truncate`, `capitalize`, `slugify`
- `formatNumber`, `formatCurrency`, `formatFileSize`
- `isValidEmail`, `isValidUrl`
- `getStatusColor`, `getPriorityColor`
- `generateTicketNumber`, `parseTicketNumber`
