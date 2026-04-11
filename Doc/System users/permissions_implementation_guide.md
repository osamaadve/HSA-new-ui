# Permissions Implementation Guide

> **Created**: February 26, 2026  
> **Updated**: February 27, 2026  
> **Status**: ✅ Core Implementation Complete  
> **Related**: `system_users_implementation_analysis.md`

---

## Implementation Status

| Component                       | Status      | File Location                                    |
| ------------------------------- | ----------- | ------------------------------------------------ |
| `useAdminPermissions` hook      | ✅ Complete | `lib/hooks/use-admin-permissions.ts`             |
| `AdminPermissionsProvider`      | ✅ Complete | `lib/contexts/admin-permissions-context.tsx`     |
| `AdminPermissionGate`           | ✅ Complete | `components/auth/admin-permission-gate.tsx`      |
| `AdminPermissionButton`         | ✅ Complete | `components/auth/admin-permission-button.tsx`    |
| `AdminProtectedPage`            | ✅ Complete | `components/auth/admin-protected-page.tsx`       |
| `withPermissionCheck` API guard | ✅ Complete | `lib/auth/api-permission-guard.ts`               |
| Index exports                   | ✅ Complete | `components/auth/index.ts`, `lib/hooks/index.ts` |

### Permission Caching Architecture

Permissions are fetched **once** after authentication and cached globally:

```
┌─────────────────────────────────────────────────────────────────┐
│  AdminPermissionsProvider (in app/providers.tsx)                │
│  ├── Fetches permissions ONCE after auth completes              │
│  ├── Caches in React Context (5-minute cache duration)          │
│  ├── Provides refreshPermissions() for manual refresh           │
│  └── Auto-clears cache on logout                                │
├─────────────────────────────────────────────────────────────────┤
│  useAdminPermissions() hook                                     │
│  ├── Reads from cached context (NO DB call)                     │
│  ├── All components share the same cached data                  │
│  └── Provides hasPermission, hasAnyPermission, etc.             │
└─────────────────────────────────────────────────────────────────┘
```

**Key Files:**

- `lib/contexts/admin-permissions-context.tsx` - Context provider with caching
- `lib/hooks/use-admin-permissions.ts` - Hook that reads from context
- `app/providers.tsx` - Where `AdminPermissionsProvider` is mounted

### New System Admin Permissions (Feb 2026)

Two additional permissions have been added for system admin management:

| Permission Key                  | Description                             | API Routes Protected                                |
| ------------------------------- | --------------------------------------- | --------------------------------------------------- |
| `system_admins.manage_security` | MFA and password reset management       | `[id]/mfa/route.ts`, `[id]/reset-password/route.ts` |
| `system_admins.bulk_actions`    | Bulk activate/suspend/delete operations | `bulk/route.ts`                                     |

**UI Components Updated:**

- `admin-details-panel.tsx` - Security tab actions disabled without `manage_security`
- `bulk-actions-toolbar.tsx` - Toolbar hidden without `bulk_actions`

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [AI Assistant Integration Guide](#2-ai-assistant-integration-guide)
3. [Implemented Components Reference](#3-implemented-components-reference)
4. [Usage Examples](#4-usage-examples)
5. [API Route Protection](#5-api-route-protection)
6. [Navigation & Sidebar](#6-navigation--sidebar)
7. [Best Practices Summary](#7-best-practices-summary)
8. [Integration Checklist](#8-integration-checklist)

---

## 1. Architecture Overview

### Three-Layer Permission Enforcement

```
┌─────────────────────────────────────────────────────────────────┐
│  Layer 1: UI Layer (Visibility & UX)                            │
│  ├── Hide/show elements based on permissions                    │
│  ├── Disable buttons with contextual tooltips                   │
│  ├── Filter navigation items                                    │
│  └── Graceful degradation for restricted users                  │
├─────────────────────────────────────────────────────────────────┤
│  Layer 2: API Layer (Authorization)                             │
│  ├── Middleware guards on all routes                            │
│  ├── Permission validation before any operation                 │
│  ├── Consistent error responses (403 Forbidden)                 │
│  └── Activity logging for audit trail                           │
├─────────────────────────────────────────────────────────────────┤
│  Layer 3: Database Layer (RLS Policies)                         │
│  ├── Row-level security as last defense                         │
│  ├── Cannot be bypassed from client                             │
│  └── Enforced at Supabase level                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Permission Key Convention

All permissions follow the pattern: `{resource}.{action}`

| Resource            | Actions                                                                       | Example Keys                     |
| ------------------- | ----------------------------------------------------------------------------- | -------------------------------- |
| `tenants`           | view, create, edit, delete, manage_settings                                   | `tenants.view`, `tenants.delete` |
| `templates`         | view, create, edit, delete, set_default                                       | `templates.create`               |
| `system_admins`     | view, create, edit, delete, manage_permissions, manage_security, bulk_actions | `system_admins.manage_security`  |
| `users`             | view, create, edit, delete                                                    | `users.edit`                     |
| `teams`             | view, create, edit, delete                                                    | `teams.delete`                   |
| `tickets`           | view, manage, assign, delete                                                  | `tickets.assign`                 |
| `analytics`         | view, export                                                                  | `analytics.export`               |
| `billing`           | view, manage                                                                  | `billing.manage`                 |
| `settings`          | view, edit                                                                    | `settings.edit`                  |
| `activity_logs`     | view, export                                                                  | `activity_logs.view`             |
| `tenant_settings.*` | Various sub-permissions                                                       | `tenant_settings.users_delete`   |
| `global_users`      | view, manage                                                                  | `global_users.manage`            |

---

## 2. AI Assistant Integration Guide

> **IMPORTANT FOR AI ASSISTANTS**: This section provides instructions for integrating permissions throughout the HSA admin application.

### 2.1 Quick Start - Import Statements

```typescript
// For UI components - import from components/auth
import {
  AdminPermissionGate, // Wrap content conditionally
  AdminPermissionButton, // Permission-aware buttons
  AdminProtectedPage, // Page-level protection
} from "@/components/auth";

// For hooks - import from lib/hooks
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions";

// For API routes - import from lib/auth
import { withPermissionCheck, logAdminActivity } from "@/lib/auth";
```

### 2.2 Integration Patterns

#### Pattern A: Hide Elements (Default)

```tsx
<AdminPermissionGate permission="tenants.create">
  <Button onClick={handleCreate}>إنشاء مستأجر جديد</Button>
</AdminPermissionGate>
```

#### Pattern B: Disable with Tooltip

```tsx
<AdminPermissionGate permission="tenants.delete" fallback="disable">
  <Button variant="destructive">حذف</Button>
</AdminPermissionGate>
```

#### Pattern C: Show Message

```tsx
<AdminPermissionGate permission="billing.manage" fallback="message">
  <BillingManagementPanel />
</AdminPermissionGate>
```

#### Pattern D: Multiple Permissions

```tsx
// ANY of these permissions
<AdminPermissionGate permission={['analytics.view', 'analytics.export']}>
  <AnalyticsSection />
</AdminPermissionGate>

// ALL required
<AdminPermissionGate
  permission={['tenants.edit', 'tenants.manage_settings']}
  requireAll={true}
>
  <TenantAdvancedSettings />
</AdminPermissionGate>
```

#### Pattern E: Permission Button

```tsx
<AdminPermissionButton permission="tenants.create" onClick={handleCreate}>
  إنشاء مستأجر
</AdminPermissionButton>

// Hide completely if no permission
<AdminPermissionButton permission="tenants.delete" hideWhenDenied variant="destructive">
  حذف
</AdminPermissionButton>
```

#### Pattern F: Page Protection

```tsx
export default function BillingPage() {
  return (
    <AdminProtectedPage permission="billing.view">
      <BillingDashboard />
    </AdminProtectedPage>
  );
}
```

#### Pattern G: Programmatic Check

```tsx
const { hasPermission, canPerformAction } = useAdminPermissions();

if (hasPermission("tenants.edit")) {
  /* show edit form */
}
if (canPerformAction("delete", "tenants")) {
  /* show delete button */
}
```

#### Pattern H: Table Actions

```tsx
function ActionsCell({ row }) {
  const { hasPermission } = useAdminPermissions();
  return (
    <DropdownMenu>
      <DropdownMenuContent>
        {hasPermission("tenants.view") && (
          <DropdownMenuItem>عرض</DropdownMenuItem>
        )}
        {hasPermission("tenants.edit") && (
          <DropdownMenuItem>تعديل</DropdownMenuItem>
        )}
        {hasPermission("tenants.delete") && (
          <DropdownMenuItem className="text-destructive">حذف</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

#### Pattern I: API Route Protection

```typescript
import { withPermissionCheck } from "@/lib/auth";

export const GET = withPermissionCheck(
  "tenants.view",
  async (req, { admin, supabase }) => {
    const { data } = await supabase.from("tenants").select("*");
    return NextResponse.json({ success: true, data });
  },
);

export const POST = withPermissionCheck(
  "tenants.create",
  async (req, { admin, supabase }) => {
    // Create logic here
  },
);
```

### 2.3 Permission Key Quick Reference

| Category            | Keys                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenants**         | `tenants.view`, `tenants.create`, `tenants.edit`, `tenants.delete`, `tenants.manage_settings`                                                                                                                                                                                                                                                                                                            |
| **Templates**       | `templates.view`, `templates.create`, `templates.edit`, `templates.delete`, `templates.set_default`                                                                                                                                                                                                                                                                                                      |
| **System Admins**   | `system_admins.view`, `system_admins.create`, `system_admins.edit`, `system_admins.delete`, `system_admins.manage_permissions`                                                                                                                                                                                                                                                                           |
| **Analytics**       | `analytics.view`, `analytics.export`                                                                                                                                                                                                                                                                                                                                                                     |
| **Billing**         | `billing.view`, `billing.manage`                                                                                                                                                                                                                                                                                                                                                                         |
| **Settings**        | `settings.view`, `settings.edit`                                                                                                                                                                                                                                                                                                                                                                         |
| **Activity Logs**   | `activity_logs.view`, `activity_logs.export`                                                                                                                                                                                                                                                                                                                                                             |
| **Tenant Settings** | `tenant_settings.users`, `tenant_settings.teams`, `tenant_settings.tickets`, `tenant_settings.knowledge_base`, `tenant_settings.integrations`, `tenant_settings.notifications`, `tenant_settings.landing_pages`, `tenant_settings.products`, `tenant_settings.categories`, `tenant_settings.districts`, `tenant_settings.priorities`, `tenant_settings.business_settings`, `tenant_settings.escalations` |
| **Global Users**    | `global_users.view`, `global_users.manage`                                                                                                                                                                                                                                                                                                                                                               |

### 2.4 Common Integration Tasks

**Add permission to existing button:**

```tsx
// BEFORE
<Button onClick={handleDelete}>حذف</Button>

// AFTER
<AdminPermissionGate permission="resource.delete" fallback="disable">
  <Button onClick={handleDelete}>حذف</Button>
</AdminPermissionGate>
```

**Protect a new page:**

```tsx
import { AdminProtectedPage } from "@/components/auth";

export default function NewPage() {
  return (
    <AdminProtectedPage permission="feature.view">
      {/* Page content */}
    </AdminProtectedPage>
  );
}
```

---

## 2.5 Adding New Permissions - Complete Guide

> **AI ASSISTANT CHECKLIST**: When adding a new feature that requires permissions, follow ALL steps below in order.

### Step 1: Define Permission Key Convention

Follow the pattern: `{resource}.{action}`

Examples:

- `reports.view`, `reports.export`, `reports.delete`
- `integrations.configure`, `integrations.delete`
- `system_admins.manage_security`, `system_admins.bulk_actions`

### Step 2: Update TypeScript Type Definition

**File**: `apps/admin/lib/types/system-admin.ts`

Add the new permission keys to the `AdminPermissions` interface:

```typescript
export interface AdminPermissions {
  // ... existing permissions ...

  // NEW: Add your permission keys here
  "new_feature.view": boolean;
  "new_feature.create": boolean;
  "new_feature.edit": boolean;
  "new_feature.delete": boolean;
}
```

### Step 3: Update Permission Presets

**File**: `apps/admin/lib/types/system-admin.ts`

Add the new permissions to ALL preset objects:

```typescript
// SUPER_ADMIN_PRESET - full access
export const SUPER_ADMIN_PRESET: AdminPermissions = {
  // ... existing ...
  "new_feature.view": true,
  "new_feature.create": true,
  "new_feature.edit": true,
  "new_feature.delete": true,
};

// ADMIN_PRESET - standard access
export const ADMIN_PRESET: AdminPermissions = {
  // ... existing ...
  "new_feature.view": true,
  "new_feature.create": true,
  "new_feature.edit": true,
  "new_feature.delete": false, // Usually restricted
};

// SUPPORT_PRESET - limited access
export const SUPPORT_PRESET: AdminPermissions = {
  // ... existing ...
  "new_feature.view": true,
  "new_feature.create": false,
  "new_feature.edit": false,
  "new_feature.delete": false,
};

// VIEWER_PRESET - read-only
export const VIEWER_PRESET: AdminPermissions = {
  // ... existing ...
  "new_feature.view": true,
  "new_feature.create": false,
  "new_feature.edit": false,
  "new_feature.delete": false,
};
```

### Step 4: Add Permission Labels

**File**: `apps/admin/lib/types/system-admin.ts`

Add human-readable labels for the UI:

```typescript
export const PERMISSION_LABELS: Record<
  keyof AdminPermissions,
  { en: string; ar: string }
> = {
  // ... existing ...
  "new_feature.view": { en: "View New Feature", ar: "عرض الميزة الجديدة" },
  "new_feature.create": {
    en: "Create New Feature",
    ar: "إنشاء الميزة الجديدة",
  },
  "new_feature.edit": { en: "Edit New Feature", ar: "تعديل الميزة الجديدة" },
  "new_feature.delete": { en: "Delete New Feature", ar: "حذف الميزة الجديدة" },
};
```

### Step 5: Update Permission Editor Categories

**File**: `apps/admin/components/system-admins/admin-permissions-editor.tsx`

Add the new permissions to the appropriate category in `PERMISSION_CATEGORIES`:

```typescript
const PERMISSION_CATEGORIES: Record<string, PermissionKey[]> = {
  // ... existing categories ...

  // Add to existing category OR create new category
  new_feature: [
    "new_feature.view",
    "new_feature.create",
    "new_feature.edit",
    "new_feature.delete",
  ],
};
```

### Step 6: Update Permission Presets Manager

**File**: `apps/admin/components/system-admins/permission-presets-manager.tsx`

Add the new permissions to the `newPreset` state initialization (appears TWICE in file):

```typescript
const [newPreset, setNewPreset] = useState<Partial<PermissionPreset>>({
  name: "",
  name_ar: "",
  permissions: {
    // ... existing permissions ...
    "new_feature.view": false,
    "new_feature.create": false,
    "new_feature.edit": false,
    "new_feature.delete": false,
  },
});
```

**IMPORTANT**: Search for all instances where permissions are initialized as objects and add the new keys.

### Step 7: Create Database Migration

**File**: `supabase/migrations/YYYYMMDD_add_new_feature_permissions.sql`

```sql
-- =====================================================
-- ADD NEW FEATURE PERMISSIONS
-- Migration: YYYYMMDD_add_new_feature_permissions.sql
-- =====================================================

-- 1. Add new permission definitions
INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES
  ('new_feature.view', 'View New Feature', 'عرض الميزة الجديدة', 'Ability to view new feature', 'القدرة على عرض الميزة الجديدة', 'new_feature', 'الميزة الجديدة', 1501),
  ('new_feature.create', 'Create New Feature', 'إنشاء الميزة الجديدة', 'Ability to create new feature items', 'القدرة على إنشاء عناصر الميزة الجديدة', 'new_feature', 'الميزة الجديدة', 1502),
  ('new_feature.edit', 'Edit New Feature', 'تعديل الميزة الجديدة', 'Ability to edit new feature items', 'القدرة على تعديل عناصر الميزة الجديدة', 'new_feature', 'الميزة الجديدة', 1503),
  ('new_feature.delete', 'Delete New Feature', 'حذف الميزة الجديدة', 'Ability to delete new feature items', 'القدرة على حذف عناصر الميزة الجديدة', 'new_feature', 'الميزة الجديدة', 1504)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  name_ar = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  description_ar = EXCLUDED.description_ar,
  sort_order = EXCLUDED.sort_order;

-- 2. Update system_roles to include new permissions
UPDATE public.system_roles
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": true, "new_feature.edit": true, "new_feature.delete": true}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

UPDATE public.system_roles
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": true, "new_feature.edit": true, "new_feature.delete": false}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

UPDATE public.system_roles
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": false, "new_feature.edit": false, "new_feature.delete": false}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- 3. Update existing super_admin users to have new permissions
UPDATE public.system_admins
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": true, "new_feature.edit": true, "new_feature.delete": true}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- 4. Update existing admin users
UPDATE public.system_admins
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": true, "new_feature.edit": true, "new_feature.delete": false}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- 5. Update existing support users
UPDATE public.system_admins
SET permissions = permissions || '{"new_feature.view": true, "new_feature.create": false, "new_feature.edit": false, "new_feature.delete": false}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;
```

**Run migration**: Execute via Supabase Dashboard SQL Editor or `npx supabase db push`

### Step 8: Protect API Routes

**File**: `apps/admin/app/api/admin/new-feature/route.ts`

```typescript
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";

export const GET = withPermissionCheck(
  "new_feature.view",
  async (req, { admin, supabase }) => {
    // Handler logic
  },
);

export const POST = withPermissionCheck(
  "new_feature.create",
  async (req, { admin, supabase }) => {
    // Handler logic
  },
);
```

### Step 9: Add UI Permission Checks

**Pattern A - Hide elements:**

```tsx
<AdminPermissionGate permission="new_feature.create">
  <Button>إنشاء جديد</Button>
</AdminPermissionGate>
```

**Pattern B - Disable with tooltip:**

```tsx
<AdminPermissionGate permission="new_feature.delete" fallback="disable">
  <Button variant="destructive">حذف</Button>
</AdminPermissionGate>
```

**Pattern C - Programmatic check:**

```tsx
const { hasPermission } = useAdminPermissions();

if (hasPermission("new_feature.edit")) {
  // Show edit form
}
```

### Step 10: Update Documentation

Add the new permission keys to:

1. This guide's permission key reference table (Section 2.3)
2. The architecture overview table (Section 1)

---

### Quick Reference: Files to Update

| Step | File Path                                                 | Action                                             |
| ---- | --------------------------------------------------------- | -------------------------------------------------- |
| 1    | -                                                         | Define permission key naming                       |
| 2    | `lib/types/system-admin.ts`                               | Add to `AdminPermissions` interface                |
| 3    | `lib/types/system-admin.ts`                               | Add to ALL preset objects                          |
| 4    | `lib/types/system-admin.ts`                               | Add to `PERMISSION_LABELS`                         |
| 5    | `components/system-admins/admin-permissions-editor.tsx`   | Add to `PERMISSION_CATEGORIES`                     |
| 6    | `components/system-admins/permission-presets-manager.tsx` | Add to `newPreset` state (2 places)                |
| 7    | `supabase/migrations/YYYYMMDD_*.sql`                      | Create and run migration                           |
| 8    | `app/api/admin/*/route.ts`                                | Add `withPermissionCheck` guards                   |
| 9    | UI components                                             | Add `AdminPermissionGate` or `useAdminPermissions` |
| 10   | `Doc/System users/permissions_implementation_guide.md`    | Update documentation                               |

### Common Mistakes to Avoid

1. **Missing preset updates**: Ensure ALL 4 presets are updated, not just super_admin
2. **Missing migration**: Database won't have the new permissions for existing users
3. **Forgetting permission-presets-manager.tsx**: Has TWO places to update
4. **Not running migration**: Super admins will get 403 errors when trying to edit permissions
5. **Inconsistent key naming**: Always use `resource.action` pattern

---

## 3. Implemented Components Reference

### Main Hook: `useAdminPermissions`

**File**: `apps/admin/lib/hooks/use-admin-permissions.ts`

```typescript
"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import { useAuth, useSupabase } from "@/app/providers";
import type { AdminPermissions, SystemAdmin } from "@/lib/types/system-admin";

export type PermissionKey = keyof AdminPermissions;

export interface UseAdminPermissionsReturn {
  /** Check if user has a specific permission */
  hasPermission: (permission: PermissionKey) => boolean;
  /** Check if user has ANY of the specified permissions */
  hasAnyPermission: (permissions: PermissionKey[]) => boolean;
  /** Check if user has ALL of the specified permissions */
  hasAllPermissions: (permissions: PermissionKey[]) => boolean;
  /** Check permission with resource.action pattern */
  canPerformAction: (action: string, resource: string) => boolean;
  /** Check if user can access a specific route */
  canAccessRoute: (route: string) => boolean;
  /** Current user's permissions object */
  permissions: AdminPermissions | null;
  /** Current user's admin level */
  adminLevel: string | null;
  /** Whether permissions are still loading */
  isLoading: boolean;
}

// Route to permission mapping
const ROUTE_PERMISSIONS: Record<string, PermissionKey | PermissionKey[]> = {
  "/tenants": "tenants.view",
  "/tenants/new": "tenants.create",
  "/system-admins": "system_admins.view",
  "/billing": "billing.view",
  "/settings": "settings.view",
  "/analytics": "analytics.view",
  "/activity-logs": "activity_logs.view",
  "/users": "global_users.view",
};

export function useAdminPermissions(): UseAdminPermissionsReturn {
  const { currentAdmin, isLoading } = useAdminContext();

  const hasPermission = useCallback(
    (permission: PermissionKey): boolean => {
      if (!currentAdmin?.permissions) return false;

      // Super admin with access_all_data has all permissions
      if (
        currentAdmin.admin_level === "super_admin" &&
        currentAdmin.can_access_all_data
      ) {
        return true;
      }

      return currentAdmin.permissions[permission] === true;
    },
    [currentAdmin],
  );

  const hasAnyPermission = useCallback(
    (permissions: PermissionKey[]): boolean => {
      return permissions.some((p) => hasPermission(p));
    },
    [hasPermission],
  );

  const hasAllPermissions = useCallback(
    (permissions: PermissionKey[]): boolean => {
      return permissions.every((p) => hasPermission(p));
    },
    [hasPermission],
  );

  const canPerformAction = useCallback(
    (action: string, resource: string): boolean => {
      const permission = `${resource}.${action}` as PermissionKey;

      // For destructive actions (delete), also require view permission
      if (action === "delete") {
        const viewPermission = `${resource}.view` as PermissionKey;
        return hasPermission(permission) && hasPermission(viewPermission);
      }

      // For edit actions, require view permission
      if (action === "edit" || action === "manage") {
        const viewPermission = `${resource}.view` as PermissionKey;
        return hasPermission(permission) && hasPermission(viewPermission);
      }

      return hasPermission(permission);
    },
    [hasPermission],
  );

  const canAccessRoute = useCallback(
    (route: string): boolean => {
      // Find matching route pattern
      const routeKey = Object.keys(ROUTE_PERMISSIONS).find((key) => {
        if (key === route) return true;
        // Handle dynamic routes
        if (key.includes("[") && route.startsWith(key.split("[")[0]))
          return true;
        return false;
      });

      if (!routeKey) return true; // No restriction defined

      const requiredPermissions = ROUTE_PERMISSIONS[routeKey];

      if (Array.isArray(requiredPermissions)) {
        return hasAnyPermission(requiredPermissions);
      }

      return hasPermission(requiredPermissions);
    },
    [hasPermission, hasAnyPermission],
  );

  const permissions = useMemo(() => {
    return currentAdmin?.permissions ?? null;
  }, [currentAdmin]);

  const adminLevel = useMemo(() => {
    return currentAdmin?.admin_level ?? null;
  }, [currentAdmin]);

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canPerformAction,
    canAccessRoute,
    permissions,
    adminLevel,
    isLoading,
  };
}
```

### Usage Examples

```typescript
// In any component
const { hasPermission, canPerformAction } = useAdminPermissions();

// Simple check
if (hasPermission("tenants.create")) {
  // Show create button
}

// Action-based check
if (canPerformAction("delete", "tenants")) {
  // Show delete button
}

// Multiple permissions
if (hasAnyPermission(["billing.view", "billing.manage"])) {
  // Show billing section
}
```

---

## 3. UI Components & Patterns

### 3.1 PermissionGate Component

**File**: `apps/admin/components/auth/permission-gate.tsx`

```typescript
"use client"

import { ReactNode } from 'react'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { Shield, Lock } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

interface PermissionGateProps {
  /** Required permission(s) */
  permission: PermissionKey | PermissionKey[]
  /** How to handle missing permission */
  fallback?: 'hide' | 'disable' | 'message' | 'blur'
  /** Custom message for 'message' fallback */
  message?: string
  /** Arabic message */
  messageAr?: string
  /** Require ALL permissions (default: ANY) */
  requireAll?: boolean
  /** Children to render when permission is granted */
  children: ReactNode
}

export function PermissionGate({
  permission,
  fallback = 'hide',
  message = 'You do not have permission to access this feature',
  messageAr = 'لا تملك صلاحية الوصول لهذه الميزة',
  requireAll = false,
  children,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions, isLoading } = useAdminPermissions()

  // Loading state
  if (isLoading) {
    if (fallback === 'hide') return null
    return <div className="animate-pulse h-8 w-24 bg-muted rounded" />
  }

  // Check permission(s)
  const permissions = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll
    ? hasAllPermissions(permissions)
    : hasAnyPermission(permissions)

  if (hasAccess) {
    return <>{children}</>
  }

  // Handle fallback
  switch (fallback) {
    case 'hide':
      return null

    case 'disable':
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="opacity-50 cursor-not-allowed pointer-events-none">
                {children}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <div className="flex items-center gap-2">
                <Lock className="h-3 w-3" />
                <span>{messageAr}</span>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )

    case 'message':
      return (
        <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border border-dashed">
          <Shield className="h-5 w-5 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{messageAr}</p>
        </div>
      )

    case 'blur':
      return (
        <div className="relative">
          <div className="blur-sm pointer-events-none select-none">
            {children}
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-background/50">
            <div className="flex items-center gap-2 px-4 py-2 bg-background rounded-lg shadow-lg border">
              <Lock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{messageAr}</span>
            </div>
          </div>
        </div>
      )

    default:
      return null
  }
}
```

### 3.2 PermissionButton Component

**File**: `apps/admin/components/auth/permission-button.tsx`

```typescript
"use client"

import { forwardRef } from 'react'
import { Button, ButtonProps } from '@/components/ui/button'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Lock } from 'lucide-react'

interface PermissionButtonProps extends ButtonProps {
  permission: PermissionKey
  hideWhenDenied?: boolean
  tooltipMessage?: string
}

export const PermissionButton = forwardRef<HTMLButtonElement, PermissionButtonProps>(
  ({ permission, hideWhenDenied = false, tooltipMessage, children, ...props }, ref) => {
    const { hasPermission } = useAdminPermissions()
    const allowed = hasPermission(permission)

    if (!allowed && hideWhenDenied) {
      return null
    }

    if (!allowed) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-block">
                <Button ref={ref} {...props} disabled className="gap-2">
                  <Lock className="h-3 w-3" />
                  {children}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {tooltipMessage || 'لا تملك صلاحية لهذا الإجراء'}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
    }

    return (
      <Button ref={ref} {...props}>
        {children}
      </Button>
    )
  }
)
PermissionButton.displayName = 'PermissionButton'
```

### 3.3 Usage Patterns

#### Pattern A: Hide Elements

```tsx
<PermissionGate permission="tenants.create">
  <Button onClick={handleCreate}>إنشاء مستأجر جديد</Button>
</PermissionGate>
```

#### Pattern B: Disable with Tooltip

```tsx
<PermissionGate permission="tenants.delete" fallback="disable">
  <Button variant="destructive" onClick={handleDelete}>
    <Trash className="h-4 w-4" />
    حذف
  </Button>
</PermissionGate>
```

#### Pattern C: Show Message

```tsx
<PermissionGate
  permission="billing.manage"
  fallback="message"
  messageAr="تحتاج صلاحية إدارة الفواتير للوصول لهذا القسم"
>
  <BillingSettings />
</PermissionGate>
```

#### Pattern D: Multiple Permissions

```tsx
<PermissionGate
  permission={["tenants.edit", "tenants.manage_settings"]}
  requireAll={true}
>
  <TenantSettingsForm />
</PermissionGate>
```

#### Pattern E: Conditional Actions in Tables

```tsx
// In a data table
const columns = [
  // ... other columns
  {
    id: "actions",
    cell: ({ row }) => (
      <div className="flex gap-2">
        <PermissionGate permission="tenants.edit">
          <Button size="sm" onClick={() => handleEdit(row.original)}>
            تعديل
          </Button>
        </PermissionGate>
        <PermissionGate permission="tenants.delete" fallback="disable">
          <Button
            size="sm"
            variant="destructive"
            onClick={() => handleDelete(row.original)}
          >
            حذف
          </Button>
        </PermissionGate>
      </div>
    ),
  },
];
```

---

## 4. API Route Protection

### 4.1 Permission Middleware

**File**: `apps/admin/lib/auth/api-permission-guard.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import type { AdminPermissions } from "@/lib/types/system-admin";

type PermissionKey = keyof AdminPermissions;

interface PermissionContext {
  admin: {
    id: string;
    auth_user_id: string;
    admin_level: string;
    permissions: AdminPermissions;
    can_access_all_data: boolean;
  };
  supabase: ReturnType<typeof createServerClient>;
}

type RouteHandler = (
  req: NextRequest,
  context: PermissionContext,
) => Promise<NextResponse>;

/**
 * Wrap API route handlers with permission checking
 */
export function withPermissionCheck(
  permission: PermissionKey | PermissionKey[],
  handler: RouteHandler,
  options?: { requireAll?: boolean },
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      const supabase = await createServerClient();

      // Get current user
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) {
        return NextResponse.json(
          { success: false, message: "Unauthorized" },
          { status: 401 },
        );
      }

      // Get admin details with permissions
      const { data: admin, error: adminError } = await supabase
        .from("system_admins")
        .select(
          "id, auth_user_id, admin_level, permissions, can_access_all_data",
        )
        .eq("auth_user_id", user.id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .single();

      if (adminError || !admin) {
        return NextResponse.json(
          { success: false, message: "Not a system admin" },
          { status: 403 },
        );
      }

      // Check permissions
      const permissions = Array.isArray(permission) ? permission : [permission];
      const requireAll = options?.requireAll ?? false;

      // Super admin with can_access_all_data bypasses checks
      const isSuperWithFullAccess =
        admin.admin_level === "super_admin" && admin.can_access_all_data;

      if (!isSuperWithFullAccess) {
        const hasPermission = requireAll
          ? permissions.every((p) => admin.permissions[p] === true)
          : permissions.some((p) => admin.permissions[p] === true);

        if (!hasPermission) {
          // Log denied access attempt
          await supabase.rpc("log_admin_activity", {
            admin_id_param: admin.id,
            action_param: "ACCESS_DENIED",
            details_param: {
              required_permissions: permissions,
              path: req.nextUrl.pathname,
              method: req.method,
            },
            success_param: false,
            error_message_param: "Permission denied",
          });

          return NextResponse.json(
            {
              success: false,
              message: "Permission denied",
              required: permissions,
            },
            { status: 403 },
          );
        }
      }

      // Call the actual handler with context
      return handler(req, { admin, supabase });
    } catch (error) {
      console.error("Permission check error:", error);
      return NextResponse.json(
        { success: false, message: "Internal server error" },
        { status: 500 },
      );
    }
  };
}
```

### 4.2 Usage in API Routes

**File**: `apps/admin/app/api/admin/tenants/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";

// GET /api/admin/tenants - List tenants
export const GET = withPermissionCheck(
  "tenants.view",
  async (req, { admin, supabase }) => {
    const { data, error } = await supabase
      .from("tenants")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, data });
  },
);

// POST /api/admin/tenants - Create tenant
export const POST = withPermissionCheck(
  "tenants.create",
  async (req, { admin, supabase }) => {
    const body = await req.json();

    const { data, error } = await supabase
      .from("tenants")
      .insert({ ...body, created_by: admin.id })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 },
      );
    }

    // Log activity
    await supabase.rpc("log_admin_activity", {
      admin_id_param: admin.id,
      action_param: "TENANT_CREATED",
      resource_type_param: "tenants",
      resource_id_param: data.id,
      details_param: { tenant_name: data.name },
      success_param: true,
    });

    return NextResponse.json({ success: true, data });
  },
);

// DELETE /api/admin/tenants/[id] - Delete tenant
export const DELETE = withPermissionCheck(
  "tenants.delete",
  async (req, { admin, supabase }) => {
    const id = req.nextUrl.pathname.split("/").pop();

    // ... deletion logic
  },
);
```

---

## 5. Navigation & Sidebar

### 5.1 Permission-Filtered Navigation

**File**: `apps/admin/components/layout/sidebar-nav.tsx`

```typescript
"use client"

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { cn } from '@/lib/utils'
import {
  Building2, Users, Shield, CreditCard, Settings,
  BarChart3, Activity, LayoutDashboard, FileText,
  Ticket, UsersRound, Globe
} from 'lucide-react'

interface NavItem {
  href: string
  label: string
  labelAr: string
  icon: React.ComponentType<{ className?: string }>
  permission?: PermissionKey | PermissionKey[]
  badge?: string
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    labelAr: 'لوحة التحكم',
    icon: LayoutDashboard,
    permission: 'dashboard.view',
  },
  {
    href: '/tenants',
    label: 'Tenants',
    labelAr: 'المستأجرين',
    icon: Building2,
    permission: 'tenants.view',
  },
  {
    href: '/templates',
    label: 'Templates',
    labelAr: 'القوالب',
    icon: FileText,
    permission: 'templates.view',
  },
  {
    href: '/system-admins',
    label: 'System Admins',
    labelAr: 'مسؤولو النظام',
    icon: Shield,
    permission: 'system_admins.view',
  },
  {
    href: '/users',
    label: 'Global Users',
    labelAr: 'المستخدمين العامين',
    icon: Globe,
    permission: 'global_users.view',
  },
  {
    href: '/analytics',
    label: 'Analytics',
    labelAr: 'التحليلات',
    icon: BarChart3,
    permission: 'analytics.view',
  },
  {
    href: '/billing',
    label: 'Billing',
    labelAr: 'الفواتير',
    icon: CreditCard,
    permission: 'billing.view',
  },
  {
    href: '/activity-logs',
    label: 'Activity Logs',
    labelAr: 'سجل النشاط',
    icon: Activity,
    permission: 'activity_logs.view',
  },
  {
    href: '/settings',
    label: 'Settings',
    labelAr: 'الإعدادات',
    icon: Settings,
    permission: 'settings.view',
  },
]

export function SidebarNav() {
  const pathname = usePathname()
  const { hasPermission, hasAnyPermission, isLoading } = useAdminPermissions()

  // Filter nav items based on permissions
  const visibleItems = NAV_ITEMS.filter(item => {
    if (!item.permission) return true

    const permissions = Array.isArray(item.permission)
      ? item.permission
      : [item.permission]

    return hasAnyPermission(permissions)
  })

  if (isLoading) {
    return (
      <nav className="space-y-1">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-10 bg-muted animate-pulse rounded-md" />
        ))}
      </nav>
    )
  }

  return (
    <nav className="space-y-1">
      {visibleItems.map((item) => {
        const Icon = item.icon
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'hover:bg-muted text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{item.labelAr}</span>
            {item.badge && (
              <span className="mr-auto bg-primary/20 text-primary text-xs px-2 py-0.5 rounded-full">
                {item.badge}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
```

---

## 6. Page-Level Protection

### 6.1 Protected Page Wrapper

**File**: `apps/admin/components/auth/protected-page.tsx`

```typescript
"use client"

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { Shield, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ProtectedPageProps {
  permission: PermissionKey | PermissionKey[]
  requireAll?: boolean
  children: React.ReactNode
  redirectTo?: string
}

export function ProtectedPage({
  permission,
  requireAll = false,
  children,
  redirectTo = '/dashboard',
}: ProtectedPageProps) {
  const router = useRouter()
  const { hasPermission, hasAnyPermission, hasAllPermissions, isLoading } = useAdminPermissions()

  const permissions = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll
    ? hasAllPermissions(permissions)
    : hasAnyPermission(permissions)

  // Redirect if no access
  useEffect(() => {
    if (!isLoading && !hasAccess) {
      // Optional: Auto-redirect after delay
      // const timer = setTimeout(() => router.push(redirectTo), 3000)
      // return () => clearTimeout(timer)
    }
  }, [isLoading, hasAccess, router, redirectTo])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
          <p className="text-muted-foreground">جاري التحقق من الصلاحيات...</p>
        </div>
      </div>
    )
  }

  if (!hasAccess) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-6 max-w-md text-center">
          <div className="p-4 bg-destructive/10 rounded-full">
            <Shield className="h-12 w-12 text-destructive" />
          </div>
          <div>
            <h2 className="text-xl font-semibold mb-2">صلاحية غير متوفرة</h2>
            <p className="text-muted-foreground">
              لا تملك الصلاحيات اللازمة للوصول إلى هذه الصفحة.
              يرجى التواصل مع مسؤول النظام إذا كنت تعتقد أن هذا خطأ.
            </p>
          </div>
          <Button onClick={() => router.push(redirectTo)} className="gap-2">
            <ArrowRight className="h-4 w-4" />
            العودة للصفحة الرئيسية
          </Button>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
```

### 6.2 Usage in Pages

**File**: `apps/admin/app/(admin)/billing/page.tsx`

```typescript
import { ProtectedPage } from '@/components/auth/protected-page'
import { BillingDashboard } from '@/components/billing/billing-dashboard'

export default function BillingPage() {
  return (
    <ProtectedPage permission="billing.view">
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">الفواتير والاشتراكات</h1>
        <BillingDashboard />
      </div>
    </ProtectedPage>
  )
}
```

---

## 7. Form & Action Patterns

### 7.1 Form with Permission-Based Fields

```tsx
function TenantEditForm({ tenant }: { tenant: Tenant }) {
  const { hasPermission } = useAdminPermissions();
  const canManageSettings = hasPermission("tenants.manage_settings");
  const canDelete = hasPermission("tenants.delete");

  return (
    <form>
      {/* Always visible fields */}
      <Input name="name" label="اسم المستأجر" />
      <Input name="domain" label="النطاق" />

      {/* Conditional settings section */}
      {canManageSettings && (
        <Card>
          <CardHeader>
            <CardTitle>الإعدادات المتقدمة</CardTitle>
          </CardHeader>
          <CardContent>
            <Switch name="allow_signup" label="السماح بالتسجيل" />
            <Switch name="require_mfa" label="إلزام المصادقة الثنائية" />
          </CardContent>
        </Card>
      )}

      <div className="flex gap-4">
        <Button type="submit">حفظ التغييرات</Button>

        {canDelete && (
          <Button type="button" variant="destructive" onClick={handleDelete}>
            حذف المستأجر
          </Button>
        )}
      </div>
    </form>
  );
}
```

### 7.2 Table Actions Pattern

```tsx
function TenantsTable({ tenants }: { tenants: Tenant[] }) {
  const { hasPermission } = useAdminPermissions();

  const columns = [
    { header: "الاسم", accessor: "name" },
    { header: "النطاق", accessor: "domain" },
    { header: "الحالة", accessor: "status" },
    {
      header: "الإجراءات",
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {hasPermission("tenants.view") && (
              <DropdownMenuItem onClick={() => viewTenant(row.original)}>
                <Eye className="h-4 w-4 ml-2" />
                عرض
              </DropdownMenuItem>
            )}
            {hasPermission("tenants.edit") && (
              <DropdownMenuItem onClick={() => editTenant(row.original)}>
                <Pencil className="h-4 w-4 ml-2" />
                تعديل
              </DropdownMenuItem>
            )}
            {hasPermission("tenants.manage_settings") && (
              <DropdownMenuItem onClick={() => manageSettings(row.original)}>
                <Settings className="h-4 w-4 ml-2" />
                الإعدادات
              </DropdownMenuItem>
            )}
            {hasPermission("tenants.delete") && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => deleteTenant(row.original)}
                  className="text-destructive"
                >
                  <Trash className="h-4 w-4 ml-2" />
                  حذف
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return <DataTable columns={columns} data={tenants} />;
}
```

### 7.3 Empty State with Permission Context

```tsx
function TenantsEmptyState() {
  const { hasPermission } = useAdminPermissions();

  return (
    <div className="flex flex-col items-center justify-center py-12">
      <Building2 className="h-12 w-12 text-muted-foreground mb-4" />
      <h3 className="text-lg font-medium mb-2">لا يوجد مستأجرين</h3>

      {hasPermission("tenants.create") ? (
        <>
          <p className="text-muted-foreground mb-4">
            ابدأ بإنشاء أول مستأجر لتفعيل النظام
          </p>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4 ml-2" />
            إنشاء مستأجر جديد
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground">
          لا تملك صلاحية إنشاء مستأجرين جدد
        </p>
      )}
    </div>
  );
}
```

---

## 8. Best Practices Summary

### DO ✅

| Practice                                     | Reason                                         |
| -------------------------------------------- | ---------------------------------------------- |
| **Always check permissions server-side**     | UI can be bypassed; API is the real guard      |
| **Use consistent permission keys**           | `resource.action` pattern for maintainability  |
| **Provide contextual feedback**              | Tooltips explaining why action is disabled     |
| **Log permission denials**                   | Security audit trail                           |
| **Cache permissions in context**             | Avoid repeated API calls                       |
| **Fail gracefully**                          | Show friendly messages, not errors             |
| **Hide destructive actions when denied**     | Better UX than showing disabled delete buttons |
| **Show non-destructive actions as disabled** | User knows feature exists but lacks access     |

### DON'T ❌

| Practice                                    | Reason                                              |
| ------------------------------------------- | --------------------------------------------------- |
| **Don't rely only on UI hiding**            | Security must be enforced server-side               |
| **Don't show raw permission keys to users** | Use human-readable messages                         |
| **Don't allow permission escalation**       | Custom permissions should only restrict, not expand |
| **Don't check permissions in loops**        | Cache the check result                              |
| **Don't mix permission checking logic**     | Centralize in hooks/utilities                       |
| **Don't forget loading states**             | Prevent flash of unauthorized content               |

### Error Messages

```typescript
// ❌ Bad
"Permission denied";

// ✅ Good (Arabic)
"لا تملك صلاحية حذف هذا المستأجر. يرجى التواصل مع مسؤول النظام.";

// ✅ Good (English)
"You don't have permission to delete this tenant. Please contact your system administrator.";
```

---

## 9. Integration Checklist

### Phase 1: Foundation ✅ COMPLETE

- [x] Create `useAdminPermissions` hook → `lib/hooks/use-admin-permissions.ts`
- [x] Create `AdminPermissionGate` component → `components/auth/admin-permission-gate.tsx`
- [x] Create `AdminPermissionButton` component → `components/auth/admin-permission-button.tsx`
- [x] Create `AdminProtectedPage` wrapper → `components/auth/admin-protected-page.tsx`
- [x] Create `withPermissionCheck` API middleware → `lib/auth/api-permission-guard.ts`
- [x] Export all components → `components/auth/index.ts`, `lib/hooks/index.ts`

### Phase 2: Navigation Integration 🔄 TODO

- [ ] Apply permissions to sidebar navigation
- [ ] Filter nav items based on user permissions
- [ ] Add loading states for navigation

### Phase 3: Core Pages Integration 🔄 TODO

- [ ] Tenants page - list, create, edit, delete buttons
- [ ] System Admins page - permissions already in place
- [ ] Templates page - list, create, edit, delete buttons

### Phase 4: Secondary Pages Integration 🔄 TODO

- [ ] Billing page - wrap with `AdminProtectedPage`
- [ ] Analytics page - wrap with `AdminProtectedPage`
- [ ] Settings page - wrap with `AdminProtectedPage`
- [ ] Activity Logs page - wrap with `AdminProtectedPage`

### Phase 5: Tenant Settings Tabs 🔄 TODO

- [ ] Users tab (`tenant_settings.users`)
- [ ] Teams tab (`tenant_settings.teams`)
- [ ] Knowledge Base tab (`tenant_settings.knowledge_base`)
- [ ] Integrations tab (`tenant_settings.integrations`)
- [ ] Landing Pages tab (`tenant_settings.landing_pages`)
- [ ] Products tab (`tenant_settings.products`)
- [ ] Categories tab (`tenant_settings.categories`)
- [ ] Districts tab (`tenant_settings.districts`)
- [ ] Priorities tab (`tenant_settings.priorities`)
- [ ] Business Settings tab (`tenant_settings.business_settings`)
- [ ] Escalations tab (`tenant_settings.escalations`)

### Phase 6: API Routes Protection 🔄 TODO

- [ ] Protect tenant API routes with `withPermissionCheck`
- [ ] Protect template API routes
- [ ] Protect billing API routes
- [ ] Add activity logging to all mutations

### Phase 7: Testing & Refinement 🔄 TODO

- [ ] Test all permission combinations
- [ ] Test with different admin levels (super_admin, admin, support)
- [ ] Verify activity logs are comprehensive
- [ ] Performance optimization (permission caching)

---

## Quick Reference

### Permission Check Cheat Sheet

```typescript
// Simple check
hasPermission("tenants.view");

// Any of multiple
hasAnyPermission(["billing.view", "billing.manage"]);

// All required
hasAllPermissions(["tenants.view", "tenants.edit", "tenants.delete"]);

// Action-based
canPerformAction("delete", "tenants"); // Checks tenants.delete AND tenants.view
```

### Component Quick Reference

```tsx
// Hide if no permission (default)
<AdminPermissionGate permission="tenants.create">{content}</AdminPermissionGate>

// Disable if no permission
<AdminPermissionGate permission="tenants.delete" fallback="disable">{content}</AdminPermissionGate>

// Show message if no permission
<AdminPermissionGate permission="billing.manage" fallback="message">{content}</AdminPermissionGate>

// Button with permission
<AdminPermissionButton permission="tenants.create">إنشاء</AdminPermissionButton>

// Protected page
<AdminProtectedPage permission="billing.view">{pageContent}</AdminProtectedPage>
```

---

**Document End** | Last Updated: February 27, 2026
