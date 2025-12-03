# Role-Based UI Implementation Overview

**Project:** HSA Multi-Tenant Helpdesk System  
**Date:** December 2, 2025  
**Status:** In Progress

---

## Implementation Progress

| Priority | Document              | Status          | Notes                                 |
| -------- | --------------------- | --------------- | ------------------------------------- |
| P4       | Role-Based Middleware | ✅ Complete     | Route protection, permissions, guards |
| P5       | Shared Infrastructure | ✅ Complete     | Components, APIs, DB functions        |
| P1       | Customer Portal       | ⏳ Team Working | Can use shared components             |
| P2       | Support Agent UI      | ⏳ Team Working | Can use shared components             |
| P3       | Support Manager UI    | ⏳ Team Working | Can use shared components             |

---

## Executive Summary

This documentation suite provides comprehensive implementation guides for the missing role-based user interfaces in the HSA system. The system currently has a fully functional **System Admin Dashboard** but lacks dedicated UIs for:

1. **Customer Portal** (Priority 1) - Team implementing
2. **Support Agent Dashboard** (Priority 2) - Team implementing
3. **Support Manager Dashboard** (Priority 3) - Team implementing
4. **Role-Based Middleware** (Priority 4) - ✅ Complete
5. **Shared Infrastructure** (Priority 5) - ✅ Complete

---

## Current System Architecture

### User Roles (Defined in Database)

| Role              | Level | Scope         | Current UI Status |
| ----------------- | ----- | ------------- | ----------------- |
| `system_admin`    | 4     | Platform-wide | ✅ Complete       |
| `support_manager` | 3     | Tenant-scoped | ⚠️ Uses admin UI  |
| `support_agent`   | 2     | Tenant-scoped | ❌ Missing        |
| `customer`        | 1     | Tenant-scoped | ❌ Missing        |

### Existing Technology Stack

| Layer              | Technology                   |
| ------------------ | ---------------------------- |
| Frontend Framework | Next.js 14 (App Router)      |
| UI Components      | shadcn/ui + TailwindCSS      |
| State Management   | React Context + Hooks        |
| API Layer          | REST via `/api/` routes      |
| Database           | Supabase (PostgreSQL)        |
| Authentication     | Supabase Auth + JWT Claims   |
| Real-time          | Supabase Realtime            |
| Language Support   | RTL (Arabic) + LTR (English) |

### Key Files Reference

| Purpose           | Path                                         |
| ----------------- | -------------------------------------------- |
| Navigation Config | `apps/admin/lib/navigation.tsx`              |
| Auth Service      | `apps/admin/lib/auth.ts`                     |
| API Client        | `apps/admin/lib/api.ts`                      |
| App Shell         | `apps/admin/components/layout/app-shell.tsx` |
| Tenant Context    | `apps/admin/lib/tenant-context.tsx`          |
| UI Components     | `apps/admin/components/ui/*`                 |
| Type Definitions  | `apps/admin/lib/types/*`                     |

---

## Documentation Structure

Each priority document includes:

1. **Objective** - What this implementation achieves
2. **Prerequisites** - What must exist before starting
3. **Architecture** - Folder structure and component hierarchy
4. **Screen Specifications** - Detailed UI requirements per screen
5. **Component Specifications** - Reusable components needed
6. **API Requirements** - Backend endpoints needed
7. **Database Queries** - SQL/Supabase patterns
8. **Testing Checklist** - Verification criteria
9. **Acceptance Criteria** - Definition of done

---

## Implementation Dependencies

```
┌─────────────────────────────────────────────────────────────┐
│                  Priority 4: Role-Based Middleware          │
│         (Can be implemented in parallel with others)        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Priority 1: Customer Portal                │
│              (Foundation for tenant-scoped UIs)             │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                Priority 2: Support Agent UI                 │
│              (Depends on Customer Portal patterns)          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Priority 3: Support Manager UI                 │
│          (Depends on Agent UI + analytics patterns)         │
└─────────────────────────────────────────────────────────────┘
```

---

## Shared Design Principles

### 1. Consistency Rules

- **Use existing UI components** from `components/ui/*`
- **Follow RTL-first design** (Arabic is primary language)
- **Match existing color scheme** and design tokens
- **Use `AppShell` layout** for all pages
- **Follow existing API patterns** from `lib/api.ts`

### 2. Naming Conventions

| Type         | Convention    | Example                           |
| ------------ | ------------- | --------------------------------- |
| Route Groups | `(role-name)` | `(customer)`, `(agent)`           |
| Page Files   | `page.tsx`    | `app/(customer)/tickets/page.tsx` |
| Components   | PascalCase    | `TicketCard.tsx`                  |
| API Routes   | kebab-case    | `/api/customer/tickets`           |
| CSS Classes  | TailwindCSS   | `className="flex items-center"`   |

### 3. State Management Pattern

```typescript
// Use existing context pattern
import { useAuth } from "@/app/providers";
import { useTenant } from "@/lib/tenant-context";

// Component pattern
export default function PageComponent() {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const [data, setData] = useState<DataType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  // ... rest of component
}
```

### 4. API Call Pattern

```typescript
// Use existing api client
import api from "@/lib/api";

// Or direct fetch for new endpoints
const response = await fetch("/api/customer/tickets", {
  method: "GET",
  headers: { "Content-Type": "application/json" },
});
const data = await response.json();
```

---

## Estimated Timeline

| Priority                       | Effort   | Dependencies   |
| ------------------------------ | -------- | -------------- |
| Priority 1: Customer Portal    | 3-4 days | None           |
| Priority 2: Support Agent UI   | 4-5 days | Priority 1     |
| Priority 3: Support Manager UI | 3-4 days | Priority 1 & 2 |
| Priority 4: Role Middleware    | 1-2 days | Parallel       |

**Total Estimated:** 11-15 days with 4 developers working in parallel

---

## Document Index

1. **[01_CUSTOMER_PORTAL.md](./01_CUSTOMER_PORTAL.md)** - Customer/End-User Interface
2. **[02_SUPPORT_AGENT_UI.md](./02_SUPPORT_AGENT_UI.md)** - Support Agent Dashboard
3. **[03_SUPPORT_MANAGER_UI.md](./03_SUPPORT_MANAGER_UI.md)** - Support Manager Dashboard
4. **[04_ROLE_MIDDLEWARE.md](./04_ROLE_MIDDLEWARE.md)** - Route Protection & Access Control

---

## Contact & Questions

For questions about implementation, refer to:

- Existing ticket detail page: `apps/admin/app/tickets/[id]/page.tsx`
- Existing tenant management: `apps/admin/app/tenants/[id]/page.tsx`
- Component patterns: `apps/admin/components/tenants/tabs/*`
