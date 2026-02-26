# System Users Roles & Permissions - Implementation Analysis Report

> **Generated**: February 26, 2026  
> **Updated**: February 26, 2026  
> **Status**: ✅ Implementation Complete

---

## 1. Executive Summary

This document analyzes the current state of the System Users Roles & Permissions system and identifies gaps that need to be addressed to complete the implementation.

### Current State Overview

| Component         | Status      | Notes                                                             |
| ----------------- | ----------- | ----------------------------------------------------------------- |
| Database Tables   | ✅ Complete | All tables + `system_roles` + `permission_definitions`            |
| RPC Functions     | ✅ Complete | 12 RPC functions implemented                                      |
| API Routes        | ✅ Complete | All routes implemented including permissions, activity, MFA, bulk |
| UI Components     | ✅ Complete | All components: Edit, Permissions, Activity, Details, Stats, Bulk |
| Permission System | ✅ Complete | DB-driven with `system_roles` and `permission_definitions`        |
| Activity Logging  | ✅ Complete | Full activity logging with export functionality                   |

---

## 2. Database Schema Analysis

### 2.1 Existing Tables

#### `public.system_admins`

**Status**: ✅ Complete

| Column                             | Type         | Purpose                                      |
| ---------------------------------- | ------------ | -------------------------------------------- |
| `id`                               | UUID         | Primary key                                  |
| `auth_user_id`                     | UUID         | Link to auth.users                           |
| `full_name`                        | VARCHAR(255) | Display name                                 |
| `email`                            | VARCHAR(255) | Unique email                                 |
| `phone`                            | VARCHAR(50)  | Optional phone                               |
| `avatar_url`                       | TEXT         | Profile image                                |
| `admin_level`                      | VARCHAR(50)  | `super_admin`, `admin`, `support`            |
| `permissions`                      | JSONB        | Granular permissions object                  |
| `can_create_tenants`               | BOOLEAN      | Permission flag                              |
| `can_delete_tenants`               | BOOLEAN      | Permission flag                              |
| `can_manage_billing`               | BOOLEAN      | Permission flag                              |
| `can_access_all_data`              | BOOLEAN      | Permission flag                              |
| `mfa_enabled`                      | BOOLEAN      | MFA status                                   |
| `mfa_method`                       | VARCHAR(50)  | MFA method                                   |
| `is_active`                        | BOOLEAN      | Active status                                |
| `status`                           | VARCHAR(50)  | `active`, `suspended`, `inactive`, `pending` |
| `last_login`                       | TIMESTAMPTZ  | Last login time                              |
| `login_count`                      | INTEGER      | Login counter                                |
| `preferences`                      | JSONB        | User preferences                             |
| `notification_settings`            | JSONB        | Notification config                          |
| `created_at/updated_at/deleted_at` | TIMESTAMPTZ  | Timestamps                                   |

**Default Permissions JSONB**:

```json
{
  "manage_users": true,
  "create_tenants": true,
  "delete_tenants": false,
  "manage_billing": false,
  "access_all_data": false,
  "manage_system_settings": true
}
```

#### `public.system_admin_activity`

**Status**: ✅ Table Exists, ❌ Not Used

| Column          | Type         | Purpose             |
| --------------- | ------------ | ------------------- |
| `id`            | UUID         | Primary key         |
| `admin_id`      | UUID         | FK to system_admins |
| `action`        | VARCHAR(100) | Action type         |
| `resource_type` | VARCHAR(100) | Resource affected   |
| `resource_id`   | UUID         | Resource ID         |
| `details`       | JSONB        | Action details      |
| `ip_address`    | INET         | Client IP           |
| `user_agent`    | TEXT         | Browser info        |
| `success`       | BOOLEAN      | Success flag        |
| `error_message` | TEXT         | Error if failed     |
| `created_at`    | TIMESTAMPTZ  | Timestamp           |

#### `public.user_tenant_mapping`

**Status**: ✅ Complete

Maps users to tenants with roles: `system_admin`, `support_manager`, `support_agent`, `customer`

#### `public.tenants` & `public.tenant_templates`

**Status**: ✅ Complete

---

### 2.2 Missing Tables

#### ❌ `public.system_roles` (Recommended)

A dedicated table for dynamic role management instead of hardcoded values.

```sql
CREATE TABLE public.system_roles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  display_name_ar VARCHAR(100),
  description TEXT,
  level INTEGER NOT NULL DEFAULT 0,
  is_system_role BOOLEAN DEFAULT false,
  permissions JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### ❌ `public.permission_definitions` (Recommended)

Define all possible permissions in database for dynamic UI.

```sql
CREATE TABLE public.permission_definitions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100),
  description TEXT,
  category VARCHAR(50) NOT NULL,
  is_active BOOLEAN DEFAULT true
);
```

---

## 3. RPC Functions Analysis

### 3.1 Existing Functions

| Function                        | Status      | Notes                                 |
| ------------------------------- | ----------- | ------------------------------------- |
| `create_system_admin`           | ✅ Complete | Creates admin + updates auth metadata |
| `get_system_admin_by_auth_user` | ✅ Complete | Fetches admin by auth_user_id         |
| `list_system_admins`            | ✅ Complete | Lists with filters                    |
| `update_system_admin`           | ✅ Complete | Updates admin details                 |
| `revoke_system_admin`           | ✅ Complete | Soft delete + cleanup                 |

### 3.2 Missing Functions

| Function                   | Priority  | Purpose                                    |
| -------------------------- | --------- | ------------------------------------------ |
| `update_admin_permissions` | 🔴 High   | Update individual permission flags         |
| `log_admin_activity`       | 🔴 High   | Log admin actions to activity table        |
| `get_admin_activity_log`   | 🔴 High   | Retrieve activity with pagination          |
| `bulk_update_admin_status` | 🟡 Medium | Bulk activate/deactivate                   |
| `get_permission_summary`   | 🟡 Medium | Summary of all permissions for admin       |
| `clone_admin_permissions`  | 🟢 Low    | Copy permissions from one admin to another |

### 3.3 Required RPC Function Implementations

```sql
-- 1. Update Admin Permissions
CREATE OR REPLACE FUNCTION update_admin_permissions(
  admin_id_param UUID,
  permissions_param JSONB,
  updated_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.system_admins
  SET
    permissions = permissions_param,
    can_create_tenants = COALESCE((permissions_param->>'create_tenants')::boolean, can_create_tenants),
    can_delete_tenants = COALESCE((permissions_param->>'delete_tenants')::boolean, can_delete_tenants),
    can_manage_billing = COALESCE((permissions_param->>'manage_billing')::boolean, can_manage_billing),
    can_access_all_data = COALESCE((permissions_param->>'access_all_data')::boolean, can_access_all_data),
    updated_by = updated_by_param,
    updated_at = NOW()
  WHERE id = admin_id_param AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Admin not found'::TEXT;
    RETURN;
  END IF;

  RETURN QUERY SELECT true, 'Permissions updated successfully'::TEXT;
END;
$$;

-- 2. Log Admin Activity
CREATE OR REPLACE FUNCTION log_admin_activity(
  admin_id_param UUID,
  action_param VARCHAR(100),
  resource_type_param VARCHAR(100) DEFAULT NULL,
  resource_id_param UUID DEFAULT NULL,
  details_param JSONB DEFAULT '{}',
  ip_address_param INET DEFAULT NULL,
  user_agent_param TEXT DEFAULT NULL,
  success_param BOOLEAN DEFAULT true,
  error_message_param TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_activity_id UUID;
BEGIN
  INSERT INTO public.system_admin_activity (
    admin_id, action, resource_type, resource_id,
    details, ip_address, user_agent, success, error_message
  ) VALUES (
    admin_id_param, action_param, resource_type_param, resource_id_param,
    details_param, ip_address_param, user_agent_param, success_param, error_message_param
  )
  RETURNING id INTO v_activity_id;

  RETURN v_activity_id;
END;
$$;

-- 3. Get Admin Activity Log
CREATE OR REPLACE FUNCTION get_admin_activity_log(
  admin_id_param UUID DEFAULT NULL,
  action_filter VARCHAR(100) DEFAULT NULL,
  from_date TIMESTAMPTZ DEFAULT NULL,
  to_date TIMESTAMPTZ DEFAULT NULL,
  limit_param INTEGER DEFAULT 50,
  offset_param INTEGER DEFAULT 0
) RETURNS TABLE (
  id UUID,
  admin_id UUID,
  admin_name VARCHAR,
  admin_email VARCHAR,
  action VARCHAR,
  resource_type VARCHAR,
  resource_id UUID,
  details JSONB,
  ip_address INET,
  success BOOLEAN,
  error_message TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.id,
    a.admin_id,
    sa.full_name,
    sa.email,
    a.action,
    a.resource_type,
    a.resource_id,
    a.details,
    a.ip_address,
    a.success,
    a.error_message,
    a.created_at
  FROM public.system_admin_activity a
  JOIN public.system_admins sa ON sa.id = a.admin_id
  WHERE
    (admin_id_param IS NULL OR a.admin_id = admin_id_param)
    AND (action_filter IS NULL OR a.action = action_filter)
    AND (from_date IS NULL OR a.created_at >= from_date)
    AND (to_date IS NULL OR a.created_at <= to_date)
  ORDER BY a.created_at DESC
  LIMIT limit_param
  OFFSET offset_param;
END;
$$;
```

---

## 4. API Routes Analysis

### 4.1 Existing Routes

| Route                           | Method | Status | Implementation           |
| ------------------------------- | ------ | ------ | ------------------------ |
| `/api/admin/system-admins`      | GET    | ✅     | List admins with filters |
| `/api/admin/system-admins`      | POST   | ✅     | Create new admin         |
| `/api/admin/system-admins/[id]` | GET    | ✅     | Get admin details        |
| `/api/admin/system-admins/[id]` | PATCH  | ✅     | Update admin             |
| `/api/admin/system-admins/[id]` | DELETE | ✅     | Revoke admin             |

### 4.2 Missing Routes

| Route                                          | Method | Priority  | Purpose                         |
| ---------------------------------------------- | ------ | --------- | ------------------------------- |
| `/api/admin/system-admins/[id]/permissions`    | GET    | 🔴 High   | Get detailed permissions        |
| `/api/admin/system-admins/[id]/permissions`    | PATCH  | 🔴 High   | Update permissions              |
| `/api/admin/system-admins/[id]/activity`       | GET    | 🔴 High   | Get admin activity log          |
| `/api/admin/system-admins/activity`            | GET    | 🔴 High   | Get all activity log            |
| `/api/admin/system-admins/[id]/reset-password` | POST   | 🟡 Medium | Reset admin password            |
| `/api/admin/system-admins/[id]/toggle-mfa`     | POST   | 🟡 Medium | Enable/disable MFA              |
| `/api/admin/permissions`                       | GET    | 🟢 Low    | List all permission definitions |

### 4.3 Required Route Implementations

**File**: `apps/admin/app/api/admin/system-admins/[id]/permissions/route.ts`

```typescript
// GET - Get admin permissions
// PATCH - Update admin permissions
```

**File**: `apps/admin/app/api/admin/system-admins/[id]/activity/route.ts`

```typescript
// GET - Get activity log for specific admin
```

**File**: `apps/admin/app/api/admin/system-admins/activity/route.ts`

```typescript
// GET - Get all admin activity with filters
```

---

## 5. UI Components Analysis

### 5.1 Existing Components

| Component           | Location                                           | Status | Features                       |
| ------------------- | -------------------------------------------------- | ------ | ------------------------------ |
| `CreateAdminModal`  | `components/system-admins/create-admin-modal.tsx`  | ✅     | Create admin with basic fields |
| `SystemAdminsTable` | `components/system-admins/system-admins-table.tsx` | ✅     | List, status toggle, delete    |
| `SystemAdminsPage`  | `app/(admin)/system-admins/page.tsx`               | ✅     | Page wrapper                   |

### 5.2 Missing Components

| Component                | Priority  | Purpose                       |
| ------------------------ | --------- | ----------------------------- |
| `EditAdminModal`         | 🔴 High   | Edit admin details            |
| `AdminPermissionsEditor` | 🔴 High   | Visual permissions editor     |
| `AdminActivityLog`       | 🔴 High   | Activity history view         |
| `AdminDetailsPanel`      | 🟡 Medium | Detailed admin view with tabs |
| `AdminStatsCards`        | 🟡 Medium | Statistics overview           |
| `BulkActionsToolbar`     | 🟢 Low    | Bulk operations               |

### 5.3 Required Component Implementations

#### `EditAdminModal` Component

**File**: `apps/admin/components/system-admins/edit-admin-modal.tsx`

Features needed:

- Edit full_name, phone, admin_level
- Status management (active/suspended/inactive)
- Integration with PATCH API

#### `AdminPermissionsEditor` Component

**File**: `apps/admin/components/system-admins/admin-permissions-editor.tsx`

Features needed:

- Visual toggle switches for each permission
- Permission categories grouping
- Real-time save feedback
- Permission level presets (Full, Standard, Limited)

#### `AdminActivityLog` Component

**File**: `apps/admin/components/system-admins/admin-activity-log.tsx`

Features needed:

- Filterable activity list
- Date range picker
- Action type filter
- Export functionality
- Pagination

---

## 6. Permission System Analysis

### 6.1 Current Implementation

The permission system is currently **code-based** in:

- `lib/auth/permissions.ts` - Permission definitions
- `lib/auth/role-guards.ts` - Role hierarchy & guards
- `lib/auth/route-config.ts` - Route access control
- `lib/auth/use-permissions.tsx` - React hook for permission checks

**Current Permissions Structure**:

```typescript
PERMISSIONS = {
  "tickets.create": [
    "system_admin",
    "support_manager",
    "support_agent",
    "customer",
  ],
  "tickets.read_all": ["system_admin", "support_manager", "support_agent"],
  "users.create": ["system_admin", "support_manager"],
  "users.delete": ["system_admin"],
  "tenants.create": ["system_admin"],
  "system.access": ["system_admin"],
  // ... etc
};
```

### 6.2 Gap Analysis

| Feature                    | Current                | Status              |
| -------------------------- | ---------------------- | ------------------- |
| Permission Storage         | DB + Code hybrid       | ✅ Complete         |
| Per-Admin Permissions      | JSONB in system_admins | ✅ Complete with UI |
| Dynamic Permission Updates | Admin UI               | ✅ Complete         |
| Permission Audit Trail     | Activity logging       | ✅ Complete         |
| Role Presets               | DB-driven              | ✅ Complete         |

### 6.3 Recommended Approach

**Hybrid Model**: Keep code-based definitions for route protection, but use DB-stored permissions for per-admin customization.

```typescript
// Check permission flow:
// 1. Check if user role has base permission (code-based)
// 2. If base allowed, check admin's custom permissions (DB-based)
// 3. Custom permissions can only RESTRICT, not EXPAND base permissions
```

---

## 7. Implementation Roadmap

### Phase 1: Core Missing Features (High Priority) ✅ COMPLETE

#### Week 1: Database & RPC

- [x] Create `update_admin_permissions` RPC function
- [x] Create `log_admin_activity` RPC function
- [x] Create `get_admin_activity_log` RPC function
- [x] Create `get_admin_activity_count` RPC function
- [x] Create `get_admin_permissions` RPC function

#### Week 2: API Routes

- [x] Implement `/api/admin/system-admins/[id]/permissions` routes (GET/PATCH)
- [x] Implement `/api/admin/system-admins/[id]/activity` route
- [x] Implement `/api/admin/system-admins/activity` route
- [x] Add activity logging to existing routes

#### Week 3: UI Components

- [x] Create `EditAdminModal` component
- [x] Create `AdminPermissionsEditor` component
- [x] Create `AdminActivityLog` component
- [x] Update `SystemAdminsTable` with edit action

### Phase 2: Enhanced Features (Medium Priority) ✅ COMPLETE

#### Week 4-5

- [x] Add password reset functionality (`/api/admin/system-admins/[id]/reset-password`)
- [x] Add MFA toggle functionality (`/api/admin/system-admins/[id]/mfa`)
- [x] Create admin details panel with tabs (`AdminDetailsPanel`)
- [x] Add statistics cards to system-admins page (`AdminStatsCards`)
- [x] Implement permission change audit trail (via `log_admin_activity`)
- [x] Create dedicated admin details page (`/system-admins/[id]`)

### Phase 3: Advanced Features (Low Priority) ✅ COMPLETE

#### Week 6+

- [x] Bulk operations toolbar (`BulkActionsToolbar`)
- [x] Permission presets management (`PermissionPresetsManager`)
- [x] Export activity logs (CSV/JSON via `/api/admin/system-admins/activity/export`)
- [x] Dynamic roles table (`system_roles`)
- [x] Permission definitions table (`permission_definitions`)
- [x] Clone permissions API (`/api/admin/system-admins/[id]/permissions/clone`)
- [x] Permission summary API (`/api/admin/system-admins/[id]/permissions/summary`)
- [x] Roles API (`/api/admin/roles`)
- [x] Permissions definitions API (`/api/admin/permissions`)
- [ ] Email notifications for critical actions (Future)
- [ ] Session management (view/revoke sessions) (Future)

---

## 8. File Structure Summary

### Files to Create

```
apps/admin/
├── app/
│   └── api/
│       └── admin/
│           └── system-admins/
│               ├── [id]/
│               │   ├── permissions/
│               │   │   └── route.ts          # NEW
│               │   └── activity/
│               │       └── route.ts          # NEW
│               └── activity/
│                   └── route.ts              # NEW
├── components/
│   └── system-admins/
│       ├── edit-admin-modal.tsx              # NEW
│       ├── admin-permissions-editor.tsx      # NEW
│       ├── admin-activity-log.tsx            # NEW
│       ├── admin-details-panel.tsx           # NEW (optional)
│       └── admin-stats-cards.tsx             # NEW (optional)
└── lib/
    └── types/
        └── system-admin.ts                   # UPDATE - add new types
```

### Database Migrations

```sql
-- migrations/YYYYMMDD_add_permission_functions.sql
-- Contains: update_admin_permissions, log_admin_activity, get_admin_activity_log
```

---

## 9. Type Definitions to Add

```typescript
// Add to lib/types/system-admin.ts

export interface AdminActivityLog {
  id: string;
  admin_id: string;
  admin_name: string;
  admin_email: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  details: Record<string, unknown>;
  ip_address?: string;
  success: boolean;
  error_message?: string;
  created_at: string;
}

export interface UpdatePermissionsRequest {
  permissions: Partial<AdminPermissions>;
}

export interface ActivityLogParams {
  admin_id?: string;
  action?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
  offset?: number;
}

export interface PermissionPreset {
  id: string;
  name: string;
  name_ar: string;
  permissions: AdminPermissions;
}

export const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: "full_access",
    name: "Full Access",
    name_ar: "وصول كامل",
    permissions: {
      create_tenants: true,
      delete_tenants: true,
      manage_users: true,
      manage_billing: true,
      access_all_data: true,
      manage_system_settings: true,
    },
  },
  {
    id: "standard",
    name: "Standard",
    name_ar: "قياسي",
    permissions: {
      create_tenants: true,
      delete_tenants: false,
      manage_users: true,
      manage_billing: false,
      access_all_data: false,
      manage_system_settings: true,
    },
  },
  {
    id: "limited",
    name: "Limited",
    name_ar: "محدود",
    permissions: {
      create_tenants: false,
      delete_tenants: false,
      manage_users: true,
      manage_billing: false,
      access_all_data: false,
      manage_system_settings: false,
    },
  },
];
```

---

## 10. Security Considerations

### Current Security ✅

- Routes protected with `withSuperAdminContext` wrapper
- Admin level validation in RPC functions
- Soft delete prevents data loss
- Auth metadata cleanup on revocation

### Required Security Enhancements

- [ ] Add rate limiting to admin creation
- [ ] Implement IP-based access logging
- [ ] Add confirmation for destructive actions
- [ ] Prevent last super_admin deletion
- [ ] Add permission change notifications

---

## 11. Summary of Missing Items

### 🔴 High Priority (Must Have)

1. **RPC Functions**: `update_admin_permissions`, `log_admin_activity`, `get_admin_activity_log`
2. **API Routes**: Permissions endpoint, Activity log endpoints
3. **UI Components**: `EditAdminModal`, `AdminPermissionsEditor`, `AdminActivityLog`

### 🟡 Medium Priority (Should Have)

4. Password reset functionality
5. MFA management
6. Admin details panel
7. Statistics overview cards

### 🟢 Low Priority (Nice to Have)

8. Bulk operations
9. Permission presets management UI
10. Activity log export
11. Dynamic roles table (future scalability)

---

**Next Steps**: Begin implementation starting with Phase 1 - Database & RPC functions, followed by API routes, then UI components.
