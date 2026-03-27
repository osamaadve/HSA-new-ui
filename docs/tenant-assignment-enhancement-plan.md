# Tenant Assignment Enhancement Plan

## System Admin → Tenant Scoped Access Control

**Date:** 2026-03-27
**Status:** Analysis & Planning

---

## 1. Current System Overview

### 1.1 Current Architecture

The system has a **role + granular permission** model for system admins:

- **3 Admin Levels:** `super_admin`, `admin`, `support`
- **Permission JSONB:** Each admin has a `permissions` JSONB column on `system_admins` table with ~70+ boolean permission keys (e.g., `tenants.view`, `tenants.create`, `ai_settings.view`, `tenant_settings.users`, etc.)
- **Permission Presets:** 4 presets (Full Access, Standard, Support, Read Only)
- **API Guard:** `withPermissionCheck()` middleware validates admin identity + checks specific permission keys before allowing API access
- **Super Admin Bypass:** `super_admin` with `can_access_all_data = true` bypasses all permission checks

### 1.2 Current Tenant Access Model

**Currently, ALL system admins with `tenants.view` permission can see ALL tenants.** There is no concept of tenant-level scoping per admin. The same applies to:

- **Manage Tenants page** (`/tenants`) — shows all tenants
- **Tenant detail page** (`/tenants/[id]`) — any admin with `tenants.edit` can access any tenant
- **AI Settings → Usage Dashboard** — shows stats/warnings/usage for ALL tenants
- **AI Settings → Usage Warnings** — shows warnings for ALL tenants
- **AI Settings → Tenant Usage** — lists ALL tenants with AI usage data
- **Global Users** — shows users across ALL tenants
- **Dashboard** — quick links to all tenants

### 1.3 Key Files Analyzed

| Layer | File | Purpose |
|-------|------|---------|
| **Types** | `lib/types/system-admin.ts` | `SystemAdmin`, `AdminPermissions`, presets, labels |
| **Auth Hook** | `lib/auth/use-permissions.tsx` | Client-side role-based permission checks |
| **API Guard** | `lib/auth/api-permission-guard.ts` | `withPermissionCheck()`, `checkAdminPermission()` |
| **Permissions** | `lib/auth/permissions.ts` | Role → permission mapping (role-based, not admin-specific) |
| **API: List/Create** | `app/api/admin/system-admins/route.ts` | GET (list admins), POST (create admin) |
| **API: CRUD** | `app/api/admin/system-admins/[id]/route.ts` | GET/PATCH/DELETE individual admin |
| **API: Permissions** | `app/api/admin/system-admins/[id]/permissions/route.ts` | GET/PATCH admin permissions |
| **API: Bulk** | `app/api/admin/system-admins/bulk/route.ts` | Bulk activate/suspend/delete |
| **API: Tenants** | `app/api/admin/tenants/route.ts` | GET (list_tenants RPC), POST (create_tenant_with_schema RPC) |
| **API: AI Usage** | `app/api/admin/ai-settings/usage-dashboard/route.ts` | `get_ai_usage_dashboard_stats` RPC |
| **API: AI Warnings** | `app/api/admin/ai-settings/usage-warnings/route.ts` | `get_ai_usage_warnings` RPC |
| **API: Tenant Usage** | `app/api/admin/ai-settings/tenant-usage/route.ts` | `get_ai_tenant_usage_list` RPC |
| **API: Permissions Def** | `app/api/admin/permissions/route.ts` | Permission definitions & roles |
| **Page: Admins** | `app/(admin)/system-admins/page.tsx` | System admins management page |
| **Page: Tenants** | `app/(admin)/tenants/page.tsx` | Tenants listing page |
| **Page: AI Settings** | `app/(admin)/settings/ai-settings/page.tsx` | AI settings with usage tab |
| **Component: Table** | `components/system-admins/system-admins-table.tsx` | Admins data table |
| **Component: Create** | `components/system-admins/create-admin-modal.tsx` | Create admin modal |
| **Component: Edit** | `components/system-admins/edit-admin-modal.tsx` | Edit admin + permissions |
| **Component: Details** | `components/system-admins/admin-details-panel.tsx` | Admin detail view with permissions/security/activity tabs |
| **Component: Perms Editor** | `components/system-admins/admin-permissions-editor.tsx` | Permission toggle UI by category |
| **Component: AI Usage** | `components/settings/ai-usage-dashboard-tab.tsx` | AI usage dashboard with tenant list, warnings |
| **DB Migration** | `20260226_system_admin_permissions.sql` | RPC functions, system_roles, permission_definitions tables |
| **DB Migration** | `20260226_migrate_admin_permissions_data.sql` | Old → new permission structure migration |
| **DB Migration** | `20260228_add_ai_settings_permissions.sql` | AI settings permissions |
| **DB Migration** | `20260301_add_ai_credentials_permissions.sql` | AI credentials permissions |

---

## 2. New Requirements

### Requirement 1: Tenant Assignment per Admin
Each system admin can be assigned to specific tenants. No other system admin can see or manage those tenants (exclusive assignment).

### Requirement 2: Tenant Filtering Across Shared Pages
In shared pages (Manage Tenants, AI Settings Usage Dashboard, AI Warnings, etc.), tenant data must be filtered based on the admin's assigned tenants.

### Requirement 3: Auto-Assign on Tenant Creation
When a system admin creates a tenant, that tenant is automatically assigned exclusively to the creating admin.

---

## 3. Database Changes Required

### 3.1 New Table: `system_admin_tenant_assignments`

```sql
CREATE TABLE IF NOT EXISTS public.system_admin_tenant_assignments (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    admin_id UUID NOT NULL REFERENCES public.system_admins(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES public.system_admins(id),
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    notes TEXT,
    
    -- Ensure unique assignment (one tenant → one admin)
    UNIQUE(tenant_id)
);

-- Indexes
CREATE INDEX idx_admin_tenant_assignments_admin ON public.system_admin_tenant_assignments(admin_id);
CREATE INDEX idx_admin_tenant_assignments_tenant ON public.system_admin_tenant_assignments(tenant_id);
```

> **Key Design Decision:** The `UNIQUE(tenant_id)` constraint enforces that each tenant can only be assigned to ONE admin (exclusive). If you want to allow multiple admins per tenant in the future, remove this constraint and use `UNIQUE(admin_id, tenant_id)` instead.

### 3.2 New RPC: `get_admin_assigned_tenant_ids`

```sql
-- Returns array of tenant IDs assigned to an admin
-- Super admins with can_access_all_data bypass this (see all tenants)
CREATE OR REPLACE FUNCTION public.get_admin_assigned_tenant_ids(
    admin_id_param UUID
) RETURNS UUID[]
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_level VARCHAR;
    v_can_access_all BOOLEAN;
    v_tenant_ids UUID[];
BEGIN
    -- Check admin level
    SELECT admin_level, can_access_all_data
    INTO v_admin_level, v_can_access_all
    FROM public.system_admins
    WHERE id = admin_id_param AND deleted_at IS NULL;
    
    -- Super admin with full access sees everything
    IF v_admin_level = 'super_admin' AND v_can_access_all THEN
        RETURN NULL; -- NULL means "all tenants" (no filter)
    END IF;
    
    -- Get assigned tenant IDs
    SELECT ARRAY_AGG(tenant_id)
    INTO v_tenant_ids
    FROM public.system_admin_tenant_assignments
    WHERE admin_id = admin_id_param;
    
    RETURN COALESCE(v_tenant_ids, ARRAY[]::UUID[]);
END;
$$;
```

### 3.3 New RPC: `assign_tenant_to_admin`

```sql
CREATE OR REPLACE FUNCTION public.assign_tenant_to_admin(
    admin_id_param UUID,
    tenant_id_param UUID,
    assigned_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    -- Validate admin exists
    IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = admin_id_param AND deleted_at IS NULL) THEN
        RETURN QUERY SELECT false, 'Admin not found'::TEXT;
        RETURN;
    END IF;
    
    -- Validate tenant exists
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = tenant_id_param) THEN
        RETURN QUERY SELECT false, 'Tenant not found'::TEXT;
        RETURN;
    END IF;
    
    -- Check if tenant is already assigned
    IF EXISTS (SELECT 1 FROM public.system_admin_tenant_assignments WHERE tenant_id = tenant_id_param) THEN
        RETURN QUERY SELECT false, 'Tenant is already assigned to another admin'::TEXT;
        RETURN;
    END IF;
    
    -- Insert assignment
    INSERT INTO public.system_admin_tenant_assignments (admin_id, tenant_id, assigned_by)
    VALUES (admin_id_param, tenant_id_param, assigned_by_param);
    
    RETURN QUERY SELECT true, 'Tenant assigned successfully'::TEXT;
END;
$$;
```

### 3.4 New RPC: `unassign_tenant_from_admin`

```sql
CREATE OR REPLACE FUNCTION public.unassign_tenant_from_admin(
    admin_id_param UUID,
    tenant_id_param UUID,
    unassigned_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT)
...
```

### 3.5 New RPC: `bulk_assign_tenants_to_admin`

```sql
-- For assigning multiple tenants at once (from the UI)
CREATE OR REPLACE FUNCTION public.bulk_assign_tenants_to_admin(
    admin_id_param UUID,
    tenant_ids_param UUID[],
    assigned_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT, assigned_count INTEGER, failed_count INTEGER)
...
```

### 3.6 Modify Existing RPC: `list_tenants`

The current `list_tenants` RPC needs a new parameter to filter by assigned tenant IDs:

```sql
-- Add parameter: admin_tenant_ids UUID[] DEFAULT NULL
-- When NOT NULL, add: AND t.id = ANY(admin_tenant_ids)
-- When NULL (super admin), no filter applied
```

### 3.7 Modify Existing RPC: `get_ai_usage_dashboard_stats`

Add parameter to filter aggregated stats by tenant IDs:
```sql
-- Add parameter: p_tenant_ids UUID[] DEFAULT NULL
-- Filter all tenant-related counts/sums by: t.id = ANY(p_tenant_ids) when not null
```

### 3.8 Modify Existing RPC: `get_ai_usage_warnings`

Add tenant filter parameter:
```sql
-- Add parameter: p_tenant_ids UUID[] DEFAULT NULL
-- Filter warnings by: tenant_id = ANY(p_tenant_ids) when not null
```

### 3.9 Modify Existing RPC: `get_ai_tenant_usage_list`

Add tenant filter parameter:
```sql
-- Add parameter: p_tenant_ids UUID[] DEFAULT NULL
-- Filter tenant list by: tenant_id = ANY(p_tenant_ids) when not null
```

### 3.10 Modify Existing RPC: `create_tenant_with_schema`

After successful tenant creation, auto-assign the tenant to the creating admin:
```sql
-- At the end of the function, after tenant creation:
INSERT INTO public.system_admin_tenant_assignments (admin_id, tenant_id, assigned_by)
VALUES (creating_admin_id_param, new_tenant_id, creating_admin_id_param);
```

> **Alternative:** Handle auto-assignment in the API layer (Node.js) after the RPC returns, to avoid coupling the RPC.

---

## 4. API Changes Required

### 4.1 `withPermissionCheck()` — Enhance Context (`api-permission-guard.ts`)

Add `assigned_tenant_ids` to the `AdminContextData` so all downstream handlers can use it:

```typescript
export interface AdminContextData {
    id: string
    auth_user_id: string
    full_name: string
    email: string
    admin_level: string
    permissions: AdminPermissions
    can_access_all_data: boolean
    assigned_tenant_ids: string[] | null  // NEW: null = all tenants (super admin)
}
```

Inside `withPermissionCheck()`, after fetching admin data, call the new RPC:
```typescript
const { data: tenantIds } = await supabase.rpc('get_admin_assigned_tenant_ids', {
    admin_id_param: admin.id
})
admin.assigned_tenant_ids = tenantIds // null = super admin, [] = no tenants, [...] = specific tenants
```

### 4.2 `GET /api/admin/tenants` (`app/api/admin/tenants/route.ts`)

Pass `admin.assigned_tenant_ids` to the `list_tenants` RPC:
```typescript
const { data: result, error } = await supabase.rpc('list_tenants', {
    // ...existing params...
    admin_tenant_ids: admin.assigned_tenant_ids  // NEW
})
```

### 4.3 `POST /api/admin/tenants` (`app/api/admin/tenants/route.ts`)

After successful tenant creation, auto-assign to creating admin:
```typescript
// After successful create_tenant_with_schema...
if (result.tenant?.id) {
    await supabase.rpc('assign_tenant_to_admin', {
        admin_id_param: admin.id,
        tenant_id_param: result.tenant.id,
        assigned_by_param: admin.id
    })
}
```

### 4.4 `GET /api/admin/tenants/[id]` — Add Tenant Access Check

Before returning tenant details, verify the requesting admin has access:
```typescript
if (admin.assigned_tenant_ids !== null && !admin.assigned_tenant_ids.includes(tenantId)) {
    return NextResponse.json({ error: 'Access denied to this tenant' }, { status: 403 })
}
```

**This pattern must be applied to ALL tenant-specific API routes:**
- `GET/PATCH/DELETE /api/admin/tenants/[id]`
- All sub-routes under `/api/admin/tenants/[id]/...` (teams, users, tickets, knowledge-base, integrations, landing-page, etc.)

### 4.5 AI Settings Usage APIs

**`GET /api/admin/ai-settings/usage-dashboard/route.ts`**
```typescript
// Pass admin's tenant scope to the RPC
const { data } = await supabase.rpc("get_ai_usage_dashboard_stats", {
    p_tenant_ids: admin.assigned_tenant_ids  // NEW
})
```

**`GET /api/admin/ai-settings/usage-warnings/route.ts`**
```typescript
const { data } = await supabase.rpc("get_ai_usage_warnings", {
    p_threshold_pct: threshold,
    p_tenant_ids: admin.assigned_tenant_ids  // NEW
})
```

**`GET /api/admin/ai-settings/tenant-usage/route.ts`**
```typescript
const { data } = await supabase.rpc("get_ai_tenant_usage_list", {
    // ...existing params...
    p_tenant_ids: admin.assigned_tenant_ids  // NEW
})
```

### 4.6 New API Endpoints for Tenant Assignment Management

**`GET /api/admin/system-admins/[id]/tenants`** — Get admin's assigned tenants
**`POST /api/admin/system-admins/[id]/tenants`** — Assign tenants to admin
**`DELETE /api/admin/system-admins/[id]/tenants`** — Unassign tenants from admin

These should be protected with `system_admins.manage_permissions` permission.

### 4.7 Helper: `withTenantAccessCheck()` Utility

Create a reusable utility to verify tenant access in API routes:
```typescript
export function assertTenantAccess(admin: AdminContextData, tenantId: string): NextResponse | null {
    if (admin.assigned_tenant_ids === null) return null // super admin
    if (admin.assigned_tenant_ids.includes(tenantId)) return null // has access
    return NextResponse.json(
        { success: false, message: 'Access denied to this tenant', code: 'TENANT_ACCESS_DENIED' },
        { status: 403 }
    )
}
```

---

## 5. Frontend / UI Changes Required

### 5.1 Admin Details Panel — New "Assigned Tenants" Tab

**File:** `components/system-admins/admin-details-panel.tsx`

Add a 5th tab "المستأجرين المعينين" (Assigned Tenants) to the admin detail view:
- Show list of currently assigned tenants (name, subdomain, plan, status)
- "Assign Tenant" button → opens a picker showing unassigned tenants
- "Unassign" button per tenant row
- Protected by `system_admins.manage_permissions` permission

### 5.2 Edit Admin Modal — Tenant Assignment Section

**File:** `components/system-admins/edit-admin-modal.tsx`

Add a 3rd tab "المستأجرين" (Tenants) alongside "البيانات الأساسية" and "الصلاحيات":
- Multi-select tenant picker for assigning/unassigning tenants
- Show currently assigned tenant count

### 5.3 Create Admin Modal — Optional Initial Tenant Assignment

**File:** `components/system-admins/create-admin-modal.tsx`

Optionally add a step to assign initial tenants during admin creation.

### 5.4 System Admins Table — Show Assigned Tenant Count

**File:** `components/system-admins/system-admins-table.tsx`

Add a column "المستأجرين" showing the count of assigned tenants per admin.

### 5.5 Tenants Page — Already Filtered by API

**File:** `app/(admin)/tenants/page.tsx`

No major frontend changes needed — the API will return only assigned tenants. However:
- Consider showing an indicator that the view is scoped (e.g., "عرض المستأجرين المعينين لك")
- Super admins should see all tenants with no indicator

### 5.6 AI Usage Dashboard — Already Filtered by API

**File:** `components/settings/ai-usage-dashboard-tab.tsx`

No major frontend changes — the API will return filtered data. Stats will naturally reflect only the admin's assigned tenants.

### 5.7 Tenant Detail Page — Access Check

**File:** `app/(admin)/tenants/[id]/page.tsx`

The API-level check will return 403 if the admin doesn't have access. The frontend should handle this gracefully (redirect to tenants list with error toast).

---

## 6. Type Changes Required

### 6.1 `SystemAdmin` Interface (`lib/types/system-admin.ts`)

```typescript
export interface SystemAdmin {
    // ...existing fields...
    assigned_tenant_ids?: string[]      // NEW
    assigned_tenant_count?: number       // NEW (for list views)
}
```

### 6.2 `AdminContextData` Interface (`lib/auth/api-permission-guard.ts`)

```typescript
export interface AdminContextData {
    // ...existing fields...
    assigned_tenant_ids: string[] | null  // NEW: null = all access
}
```

### 6.3 New Types

```typescript
export interface TenantAssignment {
    id: string
    admin_id: string
    tenant_id: string
    tenant_name?: string
    tenant_subdomain?: string
    tenant_plan?: string
    assigned_by: string
    assigned_at: string
    notes?: string
}

export interface AssignTenantsRequest {
    tenant_ids: string[]
}

export interface UnassignTenantsRequest {
    tenant_ids: string[]
}
```

---

## 7. Security Considerations

1. **Super Admin Bypass:** Super admins with `can_access_all_data = true` should always see all tenants (no filtering). This is already the pattern in `withPermissionCheck()`.

2. **DB-Level Enforcement:** All tenant filtering MUST happen at the DB level (in RPC functions), not just in the API layer, to prevent data leaks.

3. **Tenant Detail Access:** Every single API route under `/api/admin/tenants/[id]/...` must verify tenant access. This includes:
   - Teams, Users, Tickets, Knowledge Base, Integrations
   - Landing Pages, Custom Domains
   - AI Settings (per-tenant), AI Channels, AI Credentials
   - Products, Categories, Districts, Priorities, Business Settings, Escalations

4. **Assignment Management:** Only admins with `system_admins.manage_permissions` should be able to assign/unassign tenants.

5. **Self-Assignment Prevention:** Consider whether an admin should be able to assign tenants to themselves (probably only super admins should manage assignments).

---

## 8. Migration Strategy

### Phase 1: Database
1. Create `system_admin_tenant_assignments` table
2. Create RPC functions (`get_admin_assigned_tenant_ids`, `assign_tenant_to_admin`, `unassign_tenant_from_admin`, `bulk_assign_tenants_to_admin`)
3. Modify existing RPCs (`list_tenants`, `get_ai_usage_dashboard_stats`, `get_ai_usage_warnings`, `get_ai_tenant_usage_list`)
4. Add auto-assignment logic to `create_tenant_with_schema` or handle in API layer

### Phase 2: API Layer
1. Enhance `withPermissionCheck()` to fetch `assigned_tenant_ids`
2. Create `assertTenantAccess()` utility
3. Update `GET /api/admin/tenants` to pass tenant scope
4. Update `POST /api/admin/tenants` for auto-assignment
5. Add tenant access checks to ALL `/api/admin/tenants/[id]/...` routes
6. Update AI usage/warnings/tenant-usage APIs
7. Create new assignment management endpoints

### Phase 3: Frontend
1. Add "Assigned Tenants" tab to admin details panel
2. Update edit admin modal with tenant assignment
3. Update system admins table with tenant count column
4. Handle 403 responses on tenant detail pages
5. Optional: Add scoping indicator to tenants page

### Phase 4: Data Migration
1. Assign all existing tenants to the primary super admin (or leave unassigned for super admin to distribute)
2. Or: Auto-assign all existing tenants to all existing super admins (depending on business requirement)

---

## 9. Questions That Need Answers

### Business Logic Questions

1. **Exclusive vs Shared Assignment:** Should a tenant be assignable to ONLY ONE admin (exclusive), or can multiple admins share access to the same tenant?
   - Current plan assumes **exclusive** (UNIQUE constraint on `tenant_id`)
   - If shared is needed, change to `UNIQUE(admin_id, tenant_id)`

answer to questions number 1 :
shared : a tenant can belong to multi system admins 

2. **Unassigned Tenants Visibility:** Who can see tenants that are NOT assigned to anyone?
   - Option A: Only super admins see unassigned tenants
   - Option B: All admins with `tenants.view` see unassigned tenants
   - Option C: Unassigned tenants are invisible to all non-super admins

answer to questions number 2 :
2- Unassigned tenant visibility : super admin only 


3. **Super Admin Scope:** Should ALL super admins see all tenants regardless, or should scoping apply to some super admins too?
   - Current plan: Only `super_admin` + `can_access_all_data = true` bypasses scoping
answer to questions number 3 :
super admins see all tenants regardless
 
4. **Existing Tenants Migration:** How should existing tenants be assigned?
   - Option A: All existing tenants assigned to the primary super admin
   - Option B: All existing tenants left unassigned (super admins distribute them manually)
   - Option C: Specific mapping provided by you
   answer to questions number 4 :
 Option B: All existing tenants left unassigned (super admins distribute them manually)

5. **Tenant Creation — Auto-assign to whom?** When a super admin creates a tenant, should it auto-assign to them, or should it remain unassigned for later assignment?
answer to questions number 5 :
if a super admin creates a tenant it should remain unassigned for later assignment

6. **Cross-Tenant Data (Global Users, Tickets, Analytics):** These pages show data from multiple tenants. Should they also be scoped?
   - Global Users page — only show users from assigned tenants?
   - Analytics page — only show analytics from assigned tenants?
   - Dashboard stats — scoped to assigned tenants?
answer to questions number 6 :
yes all should be scoped with a support of new future features to be scoped too 

7. **Tenant Transfer:** Should there be a way to transfer a tenant from one admin to another?
answer to questions number 7 :
yes tenants can be un asigned from a system admin and assign to another or remain un assigned for the super admin to assign it 

### Technical Questions I Need From You

8. **`list_tenants` RPC:** Can you share the current SQL for this function? I need to know its exact signature and query to add the tenant filter parameter.

8. here is the list_tenants current rpc definitions :

CREATE OR REPLACE FUNCTION public.list_tenants(page_param integer DEFAULT 1, limit_param integer DEFAULT 10, search_param text DEFAULT NULL::text, status_param text DEFAULT NULL::text, plan_param text DEFAULT NULL::text, requesting_user_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    offset_val INTEGER;
    total_count INTEGER;
    tenants_data JSON;
    result JSON;
BEGIN
    -- Calculate offset
    offset_val := (page_param - 1) * limit_param;
    
    -- Ensure limit is reasonable
    IF limit_param > 50 THEN
        limit_param := 50;
    END IF;
    
    -- Get total count with filters
    SELECT COUNT(*)::INTEGER INTO total_count
    FROM public.tenants t
    WHERE 
        (status_param IS NULL OR t.status = status_param)
        AND (plan_param IS NULL OR t.subscription_tier = plan_param)
        AND (search_param IS NULL OR search_param = '' OR 
             t.name ILIKE '%' || search_param || '%' OR 
             t.subdomain ILIKE '%' || search_param || '%');
    
    -- Get tenants with user counts
    SELECT JSON_AGG(tenant_row ORDER BY tenant_row.created_at DESC)
    INTO tenants_data
    FROM (
        SELECT 
            t.id,
            t.name,
            t.subdomain,
            t.subscription_tier,
            t.status,
            t.schema_name,
            t.created_at,
            t.updated_at,
            t.settings,
            t.features,
            t.deleted_at,
            COALESCE(
                (SELECT COUNT(*)::INTEGER 
                 FROM public.user_tenant_mapping utm 
                 WHERE utm.tenant_id = t.id AND utm.is_active = true),
                0
            ) as user_count
        FROM public.tenants t
        WHERE 
            (status_param IS NULL OR t.status = status_param)
            AND (plan_param IS NULL OR t.subscription_tier = plan_param)
            AND (search_param IS NULL OR search_param = '' OR 
                 t.name ILIKE '%' || search_param || '%' OR 
                 t.subdomain ILIKE '%' || search_param || '%')
        ORDER BY t.created_at DESC
        LIMIT limit_param
        OFFSET offset_val
    ) tenant_row;
    
    -- Build result
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenants', COALESCE(tenants_data, '[]'::json),
        'pagination', JSON_BUILD_OBJECT(
            'page', page_param,
            'limit', limit_param,
            'total', total_count,
            'totalPages', CEIL(total_count::FLOAT / limit_param)
        ),
        'filters', JSON_BUILD_OBJECT(
            'search', search_param,
            'status', status_param,
            'plan', plan_param
        )
    );
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to list tenants: ' || SQLERRM
        );
END;
$function$
; |

9. **`create_tenant_with_schema` RPC:** Can you share this function? I need to know if auto-assignment should happen inside it or in the API layer.
9. here is the create_tenant_with_schema current rpc definitions :


CREATE OR REPLACE FUNCTION public.create_tenant_with_schema(tenant_name_param text, tenant_subdomain_param text, owner_user_id_param uuid, owner_email_param text, owner_name_param text, tenant_plan_param text DEFAULT NULL::text, company_size_param text DEFAULT NULL::text, industry_param text DEFAULT NULL::text, template_id_param uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    new_tenant_id UUID;
    schema_name TEXT;
    provisioning_start TIMESTAMP;
    provisioning_end TIMESTAMP;
    clone_result JSONB;
    result JSON;
    template_record RECORD;
    effective_template_id UUID;
    owner_schema_user_id UUID;
    v_default_tier text;
    v_actual_tier text;
BEGIN
    provisioning_start := NOW();

    -- =========================================
    -- INPUT VALIDATION
    -- =========================================

    IF tenant_name_param IS NULL OR LENGTH(TRIM(tenant_name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant name must be at least 2 characters'
        );
    END IF;

    IF tenant_subdomain_param IS NULL OR LENGTH(TRIM(tenant_subdomain_param)) < 3 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain must be at least 3 characters'
        );
    END IF;

    IF tenant_subdomain_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain can only contain lowercase letters, numbers, and hyphens'
        );
    END IF;

    IF EXISTS(SELECT 1 FROM public.tenants WHERE subdomain = tenant_subdomain_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain already exists'
        );
    END IF;

    -- =========================================
    -- RESOLVE SUBSCRIPTION TIER (DYNAMIC)
    -- =========================================
    
    IF tenant_plan_param IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = tenant_plan_param AND is_active = true) THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Invalid or inactive subscription tier: ' || tenant_plan_param
            );
        END IF;
        v_actual_tier := tenant_plan_param;
    ELSE
        SELECT tier INTO v_default_tier FROM public.subscription_tiers WHERE is_default = true LIMIT 1;
        IF v_default_tier IS NULL THEN
            SELECT tier INTO v_default_tier FROM public.subscription_tiers WHERE is_active = true ORDER BY sort_order ASC LIMIT 1;
        END IF;
        IF v_default_tier IS NULL THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'No active subscription tiers available'
            );
        END IF;
        v_actual_tier := v_default_tier;
    END IF;

    -- =========================================
    -- RESOLVE TEMPLATE
    -- =========================================

    IF template_id_param IS NOT NULL THEN
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE id = template_id_param AND is_active = true;

        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Template not found or inactive'
            );
        END IF;

        effective_template_id := template_id_param;
    ELSE
        -- Get default template
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE is_default = true AND is_active = true;

        IF NOT FOUND THEN
            -- Fallback to 'template' schema
            SELECT * INTO template_record
            FROM public.tenant_templates
            WHERE schema_name = 'template' AND is_active = true;

            IF NOT FOUND THEN
                RETURN JSON_BUILD_OBJECT(
                    'success', false,
                    'error', 'No default template configured. Please run the template setup migration.'
                );
            END IF;
        END IF;

        effective_template_id := template_record.id;
    END IF;

    -- Verify template schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Template schema "%s" does not exist', template_record.schema_name)
        );
    END IF;

    -- Generate schema name
    schema_name := 'tenant_' || REPLACE(tenant_subdomain_param, '-', '_');

    -- Check if schema already exists
    IF check_schema_exists(schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema already exists for this subdomain'
        );
    END IF;

    -- =========================================
    -- CREATE TENANT RECORD
    -- =========================================

    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        provisioning_status,
        template_id,
        settings,
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        v_actual_tier,
        'active',
        'in_progress',
        effective_template_id,
        JSON_BUILD_OBJECT(
            'company_size', company_size_param,
            'industry', COALESCE(industry_param, template_record.industry),
            'provisioned_at', NOW(),
            'provisioned_by', owner_user_id_param,
            'timezone', 'UTC',
            'currency', 'USD'
        ),
        JSON_BUILD_OBJECT(
            'tickets', true,
            'teams', true,
            'reports', CASE WHEN v_actual_tier IN ('professional', 'enterprise') THEN true ELSE false END,
            'api_access', CASE WHEN v_actual_tier = 'enterprise' THEN true ELSE false END,
            'ai_features', CASE WHEN v_actual_tier = 'enterprise' THEN true ELSE false END
        )
    ) RETURNING id INTO new_tenant_id;

    RAISE NOTICE 'Created tenant record: % with schema: % using template: %',
        new_tenant_id, schema_name, template_record.name;

    -- =========================================
    -- CLONE TEMPLATE SCHEMA TO TENANT SCHEMA
    -- =========================================

    BEGIN
        clone_result := clone_schema(
            template_record.schema_name,
            schema_name,
            true,
            template_record.seed_data_tables
        );

        IF NOT (clone_result->>'success')::boolean THEN
            DELETE FROM public.tenants WHERE id = new_tenant_id;

            INSERT INTO public.audit_logs (
                user_id, action, table_name, changes, created_at
            ) VALUES (
                owner_user_id_param,
                'tenant_schema_creation_failed',
                'tenants',
                jsonb_build_object(
                    'tenant_name', tenant_name_param,
                    'subdomain', tenant_subdomain_param,
                    'schema_name', schema_name,
                    'template_id', effective_template_id,
                    'error', clone_result->>'message'
                ),
                NOW()
            );

            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to create tenant schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;

        RAISE NOTICE 'Successfully cloned schema: % tables, % policies',
            clone_result->>'tables_cloned', clone_result->>'policies_cloned';

    EXCEPTION WHEN OTHERS THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        INSERT INTO public.audit_logs (
            user_id, action, table_name, changes, created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_schema_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE OWNER USER IN TENANT SCHEMA
    -- =========================================

    owner_schema_user_id := gen_random_uuid();

    BEGIN
        EXECUTE format($sql$
            INSERT INTO %I.users (
                id,
                auth_user_id,
                email,
                full_name,
                role,
                is_active,
                notification_preferences,
                created_at,
                updated_at
            ) VALUES (
                %L,
                %L,
                %L,
                %L,
                'support_manager',
                true,
                '{
                    "sms": false, "push": true, "email": true, "in_app": true,
                    "events": {
                        "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
                        "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
                        "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
                        "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true}
                    }
                }'::jsonb,
                NOW(),
                NOW()
            )
        $sql$,
            schema_name,
            owner_schema_user_id,
            owner_user_id_param,
            owner_email_param,
            COALESCE(owner_name_param, '')
        );

        RAISE NOTICE 'Created owner user in schema %.users: id=%, email=%',
            schema_name, owner_schema_user_id, owner_email_param;

    EXCEPTION WHEN OTHERS THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;

        INSERT INTO public.audit_logs (
            user_id, action, table_name, changes, created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_owner_user_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'owner_email', owner_email_param,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create owner user in tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE USER-TENANT MAPPING
    -- =========================================

    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'support_manager',
        true,
        NOW(),
        NOW(),
        NOW()
    );

    -- =========================================
    -- UPDATE PROVISIONING STATUS
    -- =========================================

    UPDATE public.tenants
    SET provisioning_status = 'completed'
    WHERE id = new_tenant_id;

    -- =========================================
    -- LOG SUCCESSFUL TENANT CREATION
    -- =========================================

    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'tenant_created',
        'tenants',
        new_tenant_id,
        jsonb_build_object(
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'subscription_tier', v_actual_tier,
            'schema_name', schema_name,
            'template_id', effective_template_id,
            'template_name', template_record.name,
            'owner_email', owner_email_param,
            'tables_cloned', clone_result->>'tables_cloned',
            'policies_cloned', clone_result->>'policies_cloned'
        ),
        NOW()
    );

    provisioning_end := NOW();

    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', v_actual_tier,
            'status', 'active',
            'provisioning_status', 'completed',
            'created_at', provisioning_start,
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'template', JSON_BUILD_OBJECT(
            'id', effective_template_id,
            'name', template_record.name,
            'industry', template_record.industry
        ),
        'schema', JSON_BUILD_OBJECT(
            'name', schema_name,
            'tables_cloned', clone_result->>'tables_cloned',
            'policies_cloned', clone_result->>'policies_cloned',
            'seed_data_included', true
        ),
        'owner', JSON_BUILD_OBJECT(
            'auth_user_id', owner_user_id_param,
            'schema_user_id', owner_schema_user_id,
            'email', owner_email_param,
            'role', 'support_manager'
        )
    );

EXCEPTION WHEN OTHERS THEN
    -- Cleanup on any unexpected error
    IF new_tenant_id IS NOT NULL THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;
    END IF;

    INSERT INTO public.audit_logs (
        user_id, action, table_name, changes, created_at
    ) VALUES (
        owner_user_id_param,
        'tenant_creation_failed',
        'tenants',
        jsonb_build_object(
            'error', SQLERRM,
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param
        ),
        NOW()
    );

    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Tenant provisioning failed: ' || SQLERRM
    );
END;
$function$
; |

10. **`get_ai_usage_dashboard_stats` RPC:** Can you share this function? I need to add the tenant scope filter.
10. here is the get_ai_usage_dashboard_stats current rpc definitions :


CREATE OR REPLACE FUNCTION public.get_ai_usage_dashboard_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  SELECT jsonb_build_object(
    -- Tenant counts
    'totalTenants', (SELECT COUNT(*) FROM public.tenants WHERE status = 'active' AND deleted_at IS NULL),
    'tenantsWithAI', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE ai_enabled = true),
    'tenantsWithOwnKeys', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE use_own_api_keys = true),
    'tenantsSuspended', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE suspended_until IS NOT NULL AND suspended_until > now()),
    'tenantsAIDisabled', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE ai_enabled = false),
    -- Current period usage (all tenants combined)
    'totalMessagesToday', (SELECT COALESCE(SUM(messages_today), 0) FROM public.tenant_ai_limits),
    'totalMessagesThisMonth', (SELECT COALESCE(SUM(messages_this_month), 0) FROM public.tenant_ai_limits),
    'totalTokensThisMonth', (SELECT COALESCE(SUM(tokens_this_month), 0) FROM public.tenant_ai_limits),
    -- All-time stats
    'totalMessagesAllTime', (SELECT COALESCE(SUM(total_messages_all_time), 0) FROM public.tenant_ai_limits),
    'totalTokensAllTime', (SELECT COALESCE(SUM(total_tokens_all_time), 0) FROM public.tenant_ai_limits),
    'totalSessionsAllTime', (SELECT COALESCE(SUM(total_sessions_all_time), 0) FROM public.tenant_ai_limits),
    'totalTicketsCreated', (SELECT COALESCE(SUM(total_tickets_created), 0) FROM public.tenant_ai_limits),
    'totalEscalations', (SELECT COALESCE(SUM(total_escalations), 0) FROM public.tenant_ai_limits),
    -- Global API key stats
    'globalKeysTotal', (SELECT COUNT(*) FROM public.global_ai_credentials),
    'globalKeysActive', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE is_active = true AND (cooldown_until IS NULL OR cooldown_until < now())),
    'globalKeysInCooldown', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE cooldown_until IS NOT NULL AND cooldown_until > now()),
    'globalKeyRequestsToday', (SELECT COALESCE(SUM(requests_today), 0) FROM public.global_ai_credentials),
    -- Usage by tier (joined with subscription_tiers for metadata and sort_order)
    'usageByTier', (
      SELECT COALESCE(jsonb_agg(tier_stats), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object(
          'tier', st.tier,
          'displayName', st.display_name,
          'displayNameAr', st.display_name_ar,
          'color', st.color,
          'tenantCount', COUNT(t.id),
          'messagesToday', COALESCE(SUM(l.messages_today), 0),
          'messagesThisMonth', COALESCE(SUM(l.messages_this_month), 0),
          'tokensThisMonth', COALESCE(SUM(l.tokens_this_month), 0)
        ) AS tier_stats
        FROM public.subscription_tiers st
        LEFT JOIN public.tenants t ON t.subscription_tier = st.tier AND t.status = 'active' AND t.deleted_at IS NULL
        LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
        WHERE st.is_active = true
        GROUP BY st.tier, st.display_name, st.display_name_ar, st.color, st.sort_order
        ORDER BY st.sort_order ASC
      ) sub
    ),
    -- Usage by provider (from global keys)
    'usageByProvider', (
      SELECT COALESCE(jsonb_agg(provider_stats), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object(
          'provider', provider,
          'keysTotal', COUNT(*),
          'keysActive', COUNT(*) FILTER (WHERE is_active = true),
          'requestsToday', COALESCE(SUM(requests_today), 0),
          'requestsThisHour', COALESCE(SUM(requests_this_hour), 0),
          'tokensThisMonth', COALESCE(SUM(tokens_used_this_month), 0),
          'failureCount', COALESCE(SUM(failure_count), 0)
        ) AS provider_stats
        FROM public.global_ai_credentials
        GROUP BY provider
        ORDER BY provider
      ) sub
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$
; |


11. **`get_ai_usage_warnings` RPC:** Can you share this function? Same reason.
11. here is the get_ai_usage_warnings current rpc definitions :

CREATE OR REPLACE FUNCTION public.get_ai_usage_warnings(p_threshold_pct integer DEFAULT 80)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(warning ORDER BY severity DESC, usage_pct DESC), '[]'::jsonb)
    FROM (
      -- Daily message limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'daily_messages',
        'current', l.messages_today,
        'limit', COALESCE(l.messages_per_day_override, s.messages_per_day),
        'usagePct', CASE
          WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
          WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
          ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
        END,
        'severity', CASE
          WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 'critical'
          ELSE 'warning'
        END
      ) AS warning,
      CASE WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 2 ELSE 1 END AS severity,
      CASE
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
        ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
      END AS usage_pct
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.messages_per_day_override, s.messages_per_day) IS NOT NULL
        AND l.messages_today >= (COALESCE(l.messages_per_day_override, s.messages_per_day) * p_threshold_pct / 100)

      UNION ALL

      -- Monthly message limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'monthly_messages',
        'current', l.messages_this_month,
        'limit', COALESCE(l.messages_per_month_override, s.messages_per_month),
        'usagePct', CASE
          WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
          WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
          ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
        END,
        'severity', CASE
          WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 'critical'
          ELSE 'warning'
        END
      ),
      CASE WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 2 ELSE 1 END,
      CASE
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
        ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
      END
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.messages_per_month_override, s.messages_per_month) IS NOT NULL
        AND l.messages_this_month >= (COALESCE(l.messages_per_month_override, s.messages_per_month) * p_threshold_pct / 100)

      UNION ALL

      -- Monthly token limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'monthly_tokens',
        'current', l.tokens_this_month,
        'limit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
        'usagePct', CASE
          WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
          WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
          ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
        END,
        'severity', CASE
          WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 'critical'
          ELSE 'warning'
        END
      ),
      CASE WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 2 ELSE 1 END,
      CASE
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
        ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
      END
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NOT NULL
        AND l.tokens_this_month >= (COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) * p_threshold_pct / 100)

      UNION ALL

      -- Suspended tenants
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'suspended',
        'current', 0,
        'limit', 0,
        'usagePct', 100,
        'severity', 'critical',
        'suspendedUntil', l.suspended_until,
        'suspensionReason', l.suspension_reason
      ),
      3, -- highest severity
      100
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND l.suspended_until IS NOT NULL AND l.suspended_until > now()

      UNION ALL

      -- AI disabled tenants
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'ai_disabled',
        'current', 0,
        'limit', 0,
        'usagePct', 0,
        'severity', 'info'
      ),
      0,
      0
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND l.ai_enabled = false
    ) warnings
  );
END;
$function$
; |


12. **`get_ai_tenant_usage_list` RPC:** Can you share this function? Same reason.

12. here is the get_ai_tenant_usage_list current rpc definitions :

CREATE OR REPLACE FUNCTION public.get_ai_tenant_usage_list(p_sort_by text DEFAULT 'messages_today'::text, p_sort_dir text DEFAULT 'desc'::text, p_filter_tier text DEFAULT NULL::text, p_filter_status text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_rows jsonb;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  -- Count total matching rows
  SELECT COUNT(*) INTO v_total
  FROM public.tenants t
  LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
  WHERE t.status = 'active' AND t.deleted_at IS NULL
    AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
    AND (p_filter_status IS NULL
      OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
      OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
      OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
      OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
    )
    AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%');

  -- Get paginated rows with dynamic sorting
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'tenantId', t.id,
      'tenantName', t.name,
      'subdomain', t.subdomain,
      'tier', t.subscription_tier,
      'aiEnabled', COALESCE(l.ai_enabled, true),
      'useOwnKeys', COALESCE(l.use_own_api_keys, false),
      'suspendedUntil', l.suspended_until,
      'suspensionReason', l.suspension_reason,
      -- Current period
      'messagesToday', COALESCE(l.messages_today, 0),
      'messagesThisMonth', COALESCE(l.messages_this_month, 0),
      'tokensThisMonth', COALESCE(l.tokens_this_month, 0),
      -- Effective limits (override > tier default)
      'dailyMessageLimit', COALESCE(l.messages_per_day_override, s.messages_per_day),
      'monthlyMessageLimit', COALESCE(l.messages_per_month_override, s.messages_per_month),
      'monthlyTokenLimit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
      -- Usage percentages
      'dailyUsagePct', CASE
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL OR COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.messages_today, 0) * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day)), 999)
      END,
      'monthlyUsagePct', CASE
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL OR COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.messages_this_month, 0) * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month)), 999)
      END,
      'tokenUsagePct', CASE
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL OR COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.tokens_this_month, 0) * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month)), 999)
      END,
      -- All-time
      'totalMessagesAllTime', COALESCE(l.total_messages_all_time, 0),
      'totalTokensAllTime', COALESCE(l.total_tokens_all_time, 0),
      'totalSessionsAllTime', COALESCE(l.total_sessions_all_time, 0),
      'totalTicketsCreated', COALESCE(l.total_tickets_created, 0),
      'totalEscalations', COALESCE(l.total_escalations, 0),
      -- Own key count
      'ownKeyCount', (SELECT COUNT(*) FROM public.tenant_ai_credentials c WHERE c.tenant_id = t.id),
      -- Timestamps
      'lastDailyReset', l.last_daily_reset,
      'lastMonthlyReset', l.last_monthly_reset
    ) AS row_data
    FROM public.tenants t
    LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
    LEFT JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
    LEFT JOIN public.subscription_tiers st ON st.tier = t.subscription_tier
    WHERE t.status = 'active' AND t.deleted_at IS NULL
      AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
      AND (p_filter_status IS NULL
        OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
        OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
        OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
        OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
      )
      AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%')
    ORDER BY
      CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_today, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_today, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_this_month, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_this_month, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'desc' THEN COALESCE(l.tokens_this_month, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'asc' THEN COALESCE(l.tokens_this_month, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'desc' THEN COALESCE(l.total_messages_all_time, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'asc' THEN COALESCE(l.total_messages_all_time, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN t.name END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'desc' THEN t.name END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'asc' THEN COALESCE(st.sort_order, 999) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'desc' THEN COALESCE(st.sort_order, 999) END DESC NULLS LAST,
      t.name ASC -- secondary sort
    LIMIT p_limit OFFSET p_offset
  ) sub;

  RETURN jsonb_build_object(
    'total', v_total,
    'tenants', v_rows,
    'limit', p_limit,
    'offset', p_offset
  );
END;
$function$
; |


13. **`list_global_users` RPC:** Can you share this function? Same reason.
13. here is the list_global_users current rpc definitions :

CREATE OR REPLACE FUNCTION public.list_global_users(p_requesting_user_id uuid, p_filters jsonb DEFAULT '{}'::jsonb, p_pagination jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_role TEXT;
    v_is_active BOOLEAN;
    v_tenant_id UUID;
    v_sort_by TEXT;
    v_sort_order TEXT;
    v_users JSONB;
    v_total_count INTEGER;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins 
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 25), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_role := p_filters->>'role';
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_tenant_id := (p_filters->>'tenant_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sort_by', 'created_at');
    v_sort_order := UPPER(COALESCE(p_filters->>'sort_order', 'DESC'));

    -- Get total count
    SELECT COUNT(*)
    INTO v_total_count
    FROM public.user_tenant_mapping utm
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id);

    -- Get users with tenant info
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', utm.id,
            'user_id', utm.user_id,
            'tenant_id', utm.tenant_id,
            'tenant_name', t.name,
            'role', utm.role,
            'is_active', utm.is_active,
            'joined_at', utm.joined_at,
            'last_login', utm.last_login,
            'created_at', utm.created_at,
            'updated_at', utm.updated_at
        )
        ORDER BY 
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'ASC' THEN utm.created_at END ASC,
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'DESC' THEN utm.created_at END DESC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'ASC' THEN utm.updated_at END ASC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'DESC' THEN utm.updated_at END DESC
    )
    INTO v_users
    FROM public.user_tenant_mapping utm
    LEFT JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id)
    LIMIT v_limit OFFSET v_offset;

    RETURN jsonb_build_object(
        'users', COALESCE(v_users, '[]'::jsonb),
        'pagination', jsonb_build_object(
            'page', v_page,
            'limit', v_limit,
            'total', v_total_count,
            'total_pages', CEIL(v_total_count::FLOAT / v_limit)
        )
    );
END;
$function$
; |

14. **Tenant sub-routes:** 
here the full list of api routes under tenants /api/admin/tenants/[id]/
    - apps\admin\app\api\admin\tenants\[id]\business-settings
    - apps\admin\app\api\admin\tenants\[id]\categories
    - apps\admin\app\api\admin\tenants\[id]\custom-domain
    - apps\admin\app\api\admin\tenants\[id]\districts
    - apps\admin\app\api\admin\tenants\[id]\escalation-settings
    - apps\admin\app\api\admin\tenants\[id]\landing-page
    - apps\admin\app\api\admin\tenants\[id]\priorities
    - apps\admin\app\api\admin\tenants\[id]\product-categories
    - apps\admin\app\api\admin\tenants\[id]\products
    - apps\admin\app\api\admin\tenants\[id]\services
    - apps\admin\app\api\admin\tenants\[id]\teams
    - apps\admin\app\api\admin\tenants\[id]\ticket-settings
    - apps\admin\app\api\admin\tenants\[id]\tickets
    - apps\admin\app\api\admin\tenants\[id]\users
---

## 10. Impact Summary

| Area | Impact Level | Changes |
|------|-------------|---------|
| **Database** | HIGH | New table, 4+ new RPCs, 4+ modified RPCs |
| **API Guard** | HIGH | Enhanced context with tenant IDs |
| **Tenant APIs** | HIGH | All tenant routes need access checks |
| **AI Settings APIs** | MEDIUM | 3 usage APIs need tenant filtering |
| **System Admin UI** | MEDIUM | New tab, table column, edit modal tab |
| **Tenant Pages** | LOW | Handled by API filtering, minor UI indicators |
| **Types** | LOW | New interfaces, extended existing ones |

### Estimated Files to Modify

- **New files:** ~3-5 (new API routes, new components, new migration)
- **Modified files:** ~15-20 (API routes, components, types, guard)
- **New DB migration:** 1 comprehensive migration file

---

## 11. Implementation Order (Recommended)

```
1. Answer questions (Section 9)
2. Share requested RPC source code (Section 9.8-9.12)
3. Write DB migration
4. Enhance withPermissionCheck() + create assertTenantAccess()
5. Update tenant list API + create assignment APIs
6. Update AI usage/warnings APIs
7. Add access checks to all tenant/[id] sub-routes
8. Frontend: admin details panel tenant tab
9. Frontend: edit modal, table column
10. Update POST /api/admin/tenants for auto-assign
11. Testing & data migration
```
