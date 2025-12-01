# Admin Full Tenant Control - Implementation Plan

## 🎯 Objective

Enable system administrators to have **complete control** over:

1. **Public Schema Data** - Tenant metadata, user mappings, sessions
2. **Isolated Schema Data** - Each tenant's business data (users, teams, tickets, etc.)

---

## 📊 Current Architecture

### Public Schema Tables (Tenant Metadata)

```
public.tenants                   ✅ Can edit via /tenants/[id]
public.user_tenant_mapping       ⚠️ No admin UI
public.persistent_sessions       ⚠️ No admin UI (view-only recommended)
public.audit_logs               ⚠️ No admin UI (view-only)
public.system_admins            ⚠️ No admin UI
```

### Isolated Schema Tables (Per Tenant: `tenant_{subdomain}`)

```
{schema}.teams                   ⚠️ Tab exists, needs enhancement
{schema}.users                   ⚠️ Tab exists, needs enhancement
{schema}.tickets                 ⚠️ Tab exists, needs implementation
{schema}.ticket_priorities       ❌ No UI
{schema}.ticket_categories       ❌ No UI
{schema}.ticket_messages         ❌ No UI
{schema}.attachments            ❌ No UI
```

---

## 🏗️ Implementation Plan

## Phase 1: Database Layer (Schema-Aware Functions)

### 1.1 Cross-Schema Query Functions ✅ CRITICAL

**File:** `supabase/migrations/20241201000002_admin_cross_schema_functions.sql`

```sql
-- =====================================================
-- ADMIN CROSS-SCHEMA QUERY FUNCTIONS
-- =====================================================
-- Allow system admins to query any tenant's isolated schema
-- =====================================================

-- Function: Get tenant users (from isolated schema)
CREATE OR REPLACE FUNCTION admin_get_tenant_users(
    tenant_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;

    -- Dynamic query to tenant's schema
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''users'', (
                SELECT JSON_AGG(row_to_json(u))
                FROM (
                    SELECT * FROM %I.users
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                ) u
            ),
            ''total'', (SELECT COUNT(*) FROM %I.users)
        )',
        schema_name_var,
        limit_param,
        offset_param,
        schema_name_var
    );

    EXECUTE query INTO result;
    RETURN result;

EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to query tenant users: ' || SQLERRM
        );
END;
$$;

-- Function: Create user in tenant schema
CREATE OR REPLACE FUNCTION admin_create_tenant_user(
    tenant_id_param UUID,
    user_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_user_id UUID;
BEGIN
    -- Get schema name
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Generate new user ID
    new_user_id := gen_random_uuid();

    -- Insert into tenant schema
    query := FORMAT('
        INSERT INTO %I.users (
            id, auth_user_id, email, full_name, role, team_id, is_active
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(users)',
        schema_name_var,
        new_user_id,
        user_data->>'auth_user_id',
        user_data->>'email',
        user_data->>'full_name',
        COALESCE(user_data->>'role', 'customer'),
        user_data->>'team_id',
        COALESCE((user_data->>'is_active')::BOOLEAN, true)
    );

    EXECUTE query INTO result;

    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_create_tenant_user',
        schema_name_var || '.users', new_user_id,
        JSON_BUILD_OBJECT('data', user_data)::jsonb
    );

    RETURN JSON_BUILD_OBJECT('success', true, 'user', result);

EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

-- Function: Update user in tenant schema
CREATE OR REPLACE FUNCTION admin_update_tenant_user(
    tenant_id_param UUID,
    user_id_param UUID,
    user_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    old_data JSON;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get old data for audit
    query := FORMAT('SELECT row_to_json(users) FROM %I.users WHERE id = %L',
        schema_name_var, user_id_param);
    EXECUTE query INTO old_data;

    -- Update user
    query := FORMAT('
        UPDATE %I.users SET
            email = COALESCE(%L, email),
            full_name = COALESCE(%L, full_name),
            role = COALESCE(%L, role),
            team_id = COALESCE(%L::UUID, team_id),
            is_active = COALESCE(%L::BOOLEAN, is_active),
            updated_at = NOW()
        WHERE id = %L
        RETURNING row_to_json(users)',
        schema_name_var,
        user_data->>'email',
        user_data->>'full_name',
        user_data->>'role',
        user_data->>'team_id',
        user_data->>'is_active',
        user_id_param
    );

    EXECUTE query INTO result;

    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_user',
        schema_name_var || '.users', user_id_param,
        JSON_BUILD_OBJECT('old', old_data, 'new', result)::jsonb
    );

    RETURN JSON_BUILD_OBJECT('success', true, 'user', result);

EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

-- Function: Delete user in tenant schema
CREATE OR REPLACE FUNCTION admin_delete_tenant_user(
    tenant_id_param UUID,
    user_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    query TEXT;
    old_data JSON;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get data for audit before deletion
    query := FORMAT('SELECT row_to_json(users) FROM %I.users WHERE id = %L',
        schema_name_var, user_id_param);
    EXECUTE query INTO old_data;

    -- Soft delete (set is_active = false)
    query := FORMAT('
        UPDATE %I.users SET is_active = false, updated_at = NOW()
        WHERE id = %L',
        schema_name_var, user_id_param
    );
    EXECUTE query;

    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_delete_tenant_user',
        schema_name_var || '.users', user_id_param,
        JSON_BUILD_OBJECT('deleted_user', old_data)::jsonb
    );

    RETURN JSON_BUILD_OBJECT('success', true, 'message', 'User deleted');

EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

-- Similar functions needed for:
-- - admin_get_tenant_teams
-- - admin_create_tenant_team
-- - admin_update_tenant_team
-- - admin_delete_tenant_team
-- - admin_get_tenant_tickets
-- - admin_update_tenant_ticket
-- - admin_get_ticket_priorities
-- - admin_update_ticket_priorities
-- - admin_get_ticket_categories
-- - admin_update_ticket_categories

GRANT EXECUTE ON FUNCTION admin_get_tenant_users TO authenticated;
GRANT EXECUTE ON FUNCTION admin_create_tenant_user TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_tenant_user TO authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_tenant_user TO authenticated;
```

**Priority:** 🔴 CRITICAL  
**Effort:** 8 hours (all functions)  
**Complexity:** HIGH - Dynamic SQL, schema switching, security

---

## Phase 2: API Layer (RESTful Endpoints)

### 2.1 Tenant Users API

**File:** `apps/admin/app/api/admin/tenants/[id]/users/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { withSystemAdminContext } from "@/lib/api/with-schema-context";
import { z } from "zod";

const userSchema = z.object({
  auth_user_id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().optional(),
  role: z.enum([
    "customer",
    "support_agent",
    "support_manager",
    "system_admin",
  ]),
  team_id: z.string().uuid().optional(),
  is_active: z.boolean().default(true),
});

// GET /api/admin/tenants/[id]/users
export const GET = withSystemAdminContext(async (request, context, params) => {
  const tenantId = params.params.id;
  const { searchParams } = new URL(request.url);

  const limit = parseInt(searchParams.get("limit") || "50");
  const offset = parseInt(searchParams.get("offset") || "0");

  const supabase = createSupabaseAdminClient();

  const { data, error } = await supabase.rpc("admin_get_tenant_users", {
    tenant_id_param: tenantId,
    limit_param: limit,
    offset_param: offset,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
});

// POST /api/admin/tenants/[id]/users
export const POST = withSystemAdminContext(async (request, context, params) => {
  const tenantId = params.params.id;
  const body = await request.json();

  // Validate
  const validated = userSchema.parse(body);

  const supabase = createSupabaseAdminClient();

  const { data, error } = await supabase.rpc("admin_create_tenant_user", {
    tenant_id_param: tenantId,
    user_data: validated,
  });

  if (error || !data.success) {
    return NextResponse.json(
      { error: data?.error || error?.message },
      { status: 500 }
    );
  }

  return NextResponse.json(data, { status: 201 });
});
```

**File:** `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts`

```typescript
// PATCH /api/admin/tenants/[id]/users/[userId]
export const PATCH = withSystemAdminContext(
  async (request, context, params) => {
    const { id: tenantId, userId } = params.params;
    const body = await request.json();

    const validated = userSchema.partial().parse(body);

    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("admin_update_tenant_user", {
      tenant_id_param: tenantId,
      user_id_param: userId,
      user_data: validated,
    });

    if (error || !data.success) {
      return NextResponse.json(
        { error: data?.error || error?.message },
        { status: 500 }
      );
    }

    return NextResponse.json(data);
  }
);

// DELETE /api/admin/tenants/[id]/users/[userId]
export const DELETE = withSystemAdminContext(
  async (request, context, params) => {
    const { id: tenantId, userId } = params.params;

    const supabase = createSupabaseAdminClient();

    const { data, error } = await supabase.rpc("admin_delete_tenant_user", {
      tenant_id_param: tenantId,
      user_id_param: userId,
    });

    if (error || !data.success) {
      return NextResponse.json(
        { error: data?.error || error?.message },
        { status: 500 }
      );
    }

    return NextResponse.json(data);
  }
);
```

**Priority:** 🔴 CRITICAL  
**Effort:** 2 hours per resource  
**Total API Routes Needed:** 7 resources × 2 files = 14 files

---

## Phase 3: UI Components (Admin Interface)

### 3.1 Enhanced User Management Tab

**File:** `apps/admin/components/tenants/tabs/user-management-tab.tsx`

**Features:**

- ✅ List all users in tenant schema
- ✅ Create new user
- ✅ Edit user (role, team, active status)
- ✅ Delete/deactivate user
- ✅ Pagination
- ✅ Search/filter
- ✅ Bulk actions

**Components Needed:**

```typescript
// Main tab component
<UserManagementTab tenantId={tenant.id} schemaName={tenant.schema_name} />

// Sub-components:
- <UsersList /> - Table with actions
- <CreateUserModal /> - Form to create user
- <EditUserModal /> - Form to edit user
- <UserFilters /> - Search, role filter, status filter
- <BulkUserActions /> - Select multiple, deactivate, etc.
```

### 3.2 Similar for Other Resources

| Resource        | Tab Component               | Priority    | Effort |
| --------------- | --------------------------- | ----------- | ------ |
| **Users**       | `user-management-tab.tsx`   | 🔴 Critical | 6h     |
| **Teams**       | `team-management-tab.tsx`   | 🔴 Critical | 6h     |
| **Tickets**     | `ticket-management-tab.tsx` | 🟠 High     | 8h     |
| **Priorities**  | `ticket-priorities-tab.tsx` | 🟡 Medium   | 3h     |
| **Categories**  | `ticket-categories-tab.tsx` | 🟡 Medium   | 3h     |
| **Messages**    | `ticket-messages-tab.tsx`   | 🟢 Low      | 4h     |
| **Attachments** | `attachments-tab.tsx`       | 🟢 Low      | 3h     |

---

## Phase 4: Public Schema Management

### 4.1 User-Tenant Mappings Tab

**Purpose:** Manage which users belong to which tenants

**File:** `apps/admin/components/tenants/tabs/user-mappings-tab.tsx`

**Features:**

- View all user-tenant mappings
- Add user to tenant
- Remove user from tenant
- Change user's role in tenant
- Activate/deactivate mapping

**API:** Already exists in `apps/admin/app/api/admin/global-users/route.ts`

**Priority:** 🟠 HIGH  
**Effort:** 4 hours

### 4.2 Sessions Tab (View-Only)

**Purpose:** View active sessions for tenant users

**Features:**

- List all active sessions
- View session details (device, IP, last activity)
- Revoke session (admin action)

**Priority:** 🟡 MEDIUM  
**Effort:** 3 hours

### 4.3 Audit Logs Tab (View-Only)

**Purpose:** View all audit logs for tenant

**Features:**

- Filter by action type
- Filter by date range
- Search by user
- Export to CSV

**Priority:** 🟡 MEDIUM  
**Effort:** 4 hours

---

## 📋 Complete Implementation Checklist

### Phase 1: Database Functions (16 hours)

- [ ] `admin_get_tenant_users` ✅ Sample above
- [ ] `admin_create_tenant_user` ✅ Sample above
- [ ] `admin_update_tenant_user` ✅ Sample above
- [ ] `admin_delete_tenant_user` ✅ Sample above
- [ ] `admin_get_tenant_teams`
- [ ] `admin_create_tenant_team`
- [ ] `admin_update_tenant_team`
- [ ] `admin_delete_tenant_team`
- [ ] `admin_get_tenant_tickets`
- [ ] `admin_update_tenant_ticket`
- [ ] `admin_delete_tenant_ticket`
- [ ] `admin_get_ticket_priorities`
- [ ] `admin_update_ticket_priority`
- [ ] `admin_get_ticket_categories`
- [ ] `admin_update_ticket_category`
- [ ] `admin_get_attachments`

### Phase 2: API Routes (28 hours)

- [ ] `/api/admin/tenants/[id]/users` (GET, POST)
- [ ] `/api/admin/tenants/[id]/users/[userId]` (GET, PATCH, DELETE)
- [ ] `/api/admin/tenants/[id]/teams` (GET, POST)
- [ ] `/api/admin/tenants/[id]/teams/[teamId]` (GET, PATCH, DELETE)
- [ ] `/api/admin/tenants/[id]/tickets` (GET, POST)
- [ ] `/api/admin/tenants/[id]/tickets/[ticketId]` (GET, PATCH, DELETE)
- [ ] `/api/admin/tenants/[id]/priorities` (GET, POST)
- [ ] `/api/admin/tenants/[id]/priorities/[priorityId]` (PATCH, DELETE)
- [ ] `/api/admin/tenants/[id]/categories` (GET, POST)
- [ ] `/api/admin/tenants/[id]/categories/[categoryId]` (PATCH, DELETE)
- [ ] `/api/admin/tenants/[id]/sessions` (GET)
- [ ] `/api/admin/tenants/[id]/sessions/[sessionId]` (DELETE)
- [ ] `/api/admin/tenants/[id]/audit-logs` (GET)
- [ ] `/api/admin/tenants/[id]/mappings` (GET, POST, DELETE)

### Phase 3: UI Components (40 hours)

- [ ] Enhanced `user-management-tab.tsx` with full CRUD
- [ ] Enhanced `team-management-tab.tsx` with full CRUD
- [ ] New `ticket-management-tab.tsx` with full CRUD
- [ ] New `ticket-priorities-tab.tsx` with CRUD
- [ ] New `ticket-categories-tab.tsx` with CRUD
- [ ] New `user-mappings-tab.tsx` (public schema)
- [ ] New `sessions-tab.tsx` (view/revoke)
- [ ] New `audit-logs-tab.tsx` (view/filter/export)
- [ ] Modals for create/edit operations (reusable)
- [ ] Data tables with pagination/search/filter
- [ ] Bulk action components

### Phase 4: Testing & Polish (16 hours)

- [ ] Unit tests for database functions
- [ ] Integration tests for API routes
- [ ] E2E tests for UI flows
- [ ] Error handling improvements
- [ ] Loading states
- [ ] Success/error notifications
- [ ] Documentation

---

## 🎯 Priority Implementation Order

### Sprint 1: Core User Management (1 week)

1. ✅ Database functions for users (4h)
2. ✅ API routes for users (4h)
3. ✅ Enhanced user management tab (8h)
4. ✅ Testing (4h)

**Deliverable:** Fully functional user management in tenant schemas

### Sprint 2: Team Management (1 week)

1. ✅ Database functions for teams (4h)
2. ✅ API routes for teams (4h)
3. ✅ Enhanced team management tab (8h)
4. ✅ Testing (4h)

**Deliverable:** Fully functional team management

### Sprint 3: Ticket Management (1.5 weeks)

1. ✅ Database functions for tickets (6h)
2. ✅ API routes for tickets (6h)
3. ✅ Ticket management tab (12h)
4. ✅ Priorities & categories tabs (6h)
5. ✅ Testing (6h)

**Deliverable:** Complete ticket system management

### Sprint 4: Public Schema Management (1 week)

1. ✅ User mappings tab (8h)
2. ✅ Sessions tab (6h)
3. ✅ Audit logs tab (8h)
4. ✅ Testing (4h)

**Deliverable:** Full visibility into public schema data

---

## 🔒 Security Considerations

### 1. Schema Isolation Validation

```typescript
// Every function must validate tenant schema access
if (!context.isSystemAdmin) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
}
```

### 2. Dynamic SQL Safety

```sql
-- Always use FORMAT with %I for identifiers (prevents SQL injection)
query := FORMAT('SELECT * FROM %I.users WHERE id = %L', schema_name, user_id);
```

### 3. Audit Everything

```sql
-- Every admin action must create audit log
INSERT INTO public.audit_logs (
    user_id,
    tenant_id,
    action,
    table_name,
    record_id,
    changes
) VALUES (...);
```

### 4. Input Validation

```typescript
// Use Zod for all inputs
const validated = userSchema.parse(body);
```

---

## 📊 Estimated Timeline

| Phase              | Duration       | Complexity    |
| ------------------ | -------------- | ------------- |
| Database Functions | 2 weeks        | HIGH          |
| API Routes         | 3.5 weeks      | MEDIUM        |
| UI Components      | 5 weeks        | MEDIUM        |
| Testing & Polish   | 2 weeks        | MEDIUM        |
| **TOTAL**          | **12.5 weeks** | **~3 months** |

**With 2 developers:** 6-7 weeks  
**With 3 developers:** 4-5 weeks

---

## 🚀 Quick Wins (Do First)

1. **User Management** (Sprint 1)

   - Most requested feature
   - Highest business value
   - Foundation for other features

2. **Team Management** (Sprint 2)

   - Builds on user management
   - Required for ticket assignment

3. **Audit Logs** (Can do in parallel)
   - View-only, simpler
   - High security value

---

## 📝 Documentation Requirements

### For Each Feature:

- [ ] API documentation (OpenAPI/Swagger)
- [ ] Database function documentation
- [ ] UI user guide with screenshots
- [ ] Security considerations
- [ ] Migration guide
- [ ] Rollback procedures

---

## 🎯 Success Metrics

### Feature Completeness:

- ✅ 100% CRUD for isolated schema tables
- ✅ View access to all public schema data
- ✅ Bulk operations support
- ✅ Export capabilities

### Performance:

- ⚡ Page load < 2 seconds
- ⚡ API response < 500ms
- ⚡ Pagination for large datasets

### Security:

- 🔒 All actions audited
- 🔒 Schema isolation enforced
- 🔒 Input validation on all endpoints

### UX:

- ✨ Consistent UI patterns
- ✨ Loading states everywhere
- ✨ Clear error messages
- ✨ Keyboard shortcuts

---

**Last Updated:** December 1, 2025  
**Status:** 📋 PLAN READY - AWAITING APPROVAL
