# Schema-Based Tenant Context Management

Automatic schema-based tenant context management for multi-tenant data isolation.

## Overview

The Schema Context Management System ensures that every database operation is scoped to the correct tenant schema, providing:

- **Schema-based isolation** at the PostgreSQL level
- **Automatic search_path management** for tenant queries
- **Zero chance of data leakage** between tenants
- **Clean code** without repetitive schema switching
- **Phase 1 & 2 compatible** - works with RLS now, schemas later

## Architecture: Phase 1 vs Phase 2

### **Phase 1 (Current): RLS-Based with Schema Preparation**

```
All tenants → public schema
├── public.tickets (tenant_id column)
├── public.users (tenant_id column)
└── RLS policies filter by tenant_id

Context: Sets session variables + search_path (falls back to public)
```

### **Phase 2 (Future): True Schema Isolation**

```
Each tenant → own schema
├── tenant_acme.tickets
├── tenant_globex.tickets
└── tenant_initech.tickets

Context: Switches PostgreSQL search_path to tenant schema
```

**This system works in both phases!**

---

## Quick Start

### 1. API Routes (Recommended)

Use the `withSchemaContext` wrapper:

```typescript
// apps/admin/app/api/tickets/route.ts
import { withSchemaContext } from '@/lib/api/with-schema-context'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const GET = withSchemaContext(async (req, context) => {
  const supabase = createClient(...)

  // In Phase 1: RLS filters by tenant_id automatically
  // In Phase 2: Queries go to tenant_acme.tickets automatically
  const { data } = await supabase
    .from('tickets')
    .select('*')

  return NextResponse.json({ tickets: data })
})
```

### 2. Role-Based Access

Use specific wrappers for role restrictions:

```typescript
import {
  withManagerContext,
  withAgentContext,
  withAuthenticatedContext,
} from "@/lib/api/with-schema-context";

// Only system_admin and support_manager
export const DELETE = withManagerContext(async (req, context) => {
  // Delete logic here
  return NextResponse.json({ success: true });
});

// All staff (admin, manager, agent)
export const GET = withAgentContext(async (req, context) => {
  // Get logic here
  return NextResponse.json({ data });
});

// Any authenticated user (including customers)
export const POST = withAuthenticatedContext(async (req, context) => {
  // Create logic here
  return NextResponse.json({ created: true });
});
```

### 3. Manual Context Management

For advanced use cases:

```typescript
import { schemaContextManager } from "@/lib/context";

// Set context manually
await schemaContextManager.setSchemaContext({
  tenantId: "tenant-uuid",
  schemaName: "tenant_acme",
  userId: "user-uuid",
  userRole: "support_agent",
});

// Get context
const context = schemaContextManager.getContext();
console.log(context.schemaName); // 'tenant_acme'

// Clear context
await schemaContextManager.clearContext();
```

---

## Components

### Database Layer (`supabase/migrations/...schema_context_management.sql`)

- `set_tenant_context_schema(tenant_id, schema_name, user_id, role)` - Set context
- `get_current_tenant_id()` - Get current tenant
- `get_current_tenant_schema()` - Get current schema name
- `get_current_user_id()` - Get current user
- `get_current_user_role()` - Get current role
- `clear_tenant_context()` - Clear context
- `validate_tenant_context()` - Validate context
- `is_tenant_context_set()` - Check if context set
- `ensure_tenant_context(user_id)` - Auto-set context
- `set_tenant_context(schema_name)` - Backward compatible

### TypeScript Layer (`lib/context/`)

- **SchemaContextManager** - Main context manager class
- **Types** - TypeScript definitions
- **Errors** - Custom error classes

### API Layer (`lib/api/`)

- **withSchemaContext** - Standard wrapper
- **withSystemAdminContext** - System admin only
- **withManagerContext** - Managers only
- **withAgentContext** - Agents and above
- **withAuthenticatedContext** - All authenticated users
- **withoutSchemaContext** - Public routes

---

## Usage Examples

### Example 1: Simple API Route

```typescript
// app/api/teams/route.ts
import { withSchemaContext } from "@/lib/api/with-schema-context";

export const GET = withSchemaContext(async (req, context) => {
  // context.schemaName = 'tenant_acme'
  // In Phase 1: RLS filters, In Phase 2: Queries tenant_acme schema
  const teams = await supabase.from("teams").select("*");
  return NextResponse.json(teams);
});
```

### Example 2: Role-Based Route

```typescript
// app/api/admin/settings/route.ts
import { withManagerContext } from "@/lib/api/with-schema-context";

export const PATCH = withManagerContext(async (req, context) => {
  const body = await req.json();

  const { data } = await supabase
    .from("settings")
    .update(body)
    .eq("id", body.id);

  return NextResponse.json(data);
});
```

### Example 3: Background Job with Scoped Context

```typescript
// lib/jobs/send-notifications.ts
import { SchemaContextManager } from "@/lib/context";

export async function sendDailyNotifications() {
  // Get all tenants
  const tenants = await getTenants();

  for (const tenant of tenants) {
    // Create scoped context for each tenant
    const manager = await SchemaContextManager.createScoped(
      tenant.id,
      tenant.schema_name
    );

    try {
      // All DB queries automatically scoped to this tenant
      await processNotificationsForTenant();
    } finally {
      await manager.clearContext();
    }
  }
}
```

### Example 4: Create Context by Subdomain

```typescript
// Useful for webhook handlers or background jobs
const manager = await SchemaContextManager.createScopedBySubdomain("acme");

// Now queries go to tenant_acme schema
const tickets = await fetchTickets();

await manager.clearContext();
```

---

## How It Works

### Flow Diagram

```
┌──────────────────────────────────────────────────────────────┐
│ 1. REQUEST                                                    │
│    https://acme.helpdesk.com/api/tickets                     │
│    Authorization: Bearer <token>                             │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 2. MIDDLEWARE (middleware.ts)                                 │
│    - Extract subdomain: 'acme'                               │
│    - Lookup tenant in database                               │
│    - Get schema_name: 'tenant_acme'                          │
│    - Inject headers:                                         │
│      x-tenant-id: uuid                                       │
│      x-tenant-schema: tenant_acme                            │
│      x-user-id: uuid                                         │
│      x-user-role: support_agent                              │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 3. API WRAPPER (with-schema-context.ts)                      │
│    - Extract headers                                         │
│    - Validate context                                        │
│    - Check role permissions                                  │
│    - Call schemaContextManager.setSchemaContext()            │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 4. CONTEXT MANAGER (schema-context-manager.ts)               │
│    - Store context in memory                                 │
│    - Call set_tenant_context_schema() PostgreSQL function    │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 5. DATABASE (PostgreSQL)                                     │
│    Phase 1:                                                  │
│    - Set session variables                                   │
│    - RLS uses get_current_tenant_id()                        │
│                                                              │
│    Phase 2:                                                  │
│    - SET search_path TO tenant_acme, public                  │
│    - All queries go to tenant_acme schema                    │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 6. API HANDLER                                               │
│    const tickets = await supabase                            │
│      .from('tickets')                                        │
│      .select('*')                                            │
│    // Phase 1: public.tickets (RLS filtered)                │
│    // Phase 2: tenant_acme.tickets (schema isolated)         │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│ 7. RESPONSE + CLEANUP                                        │
│    - Return NextResponse.json({ tickets })                   │
│    - schemaContextManager.clearContext()                     │
│    - Reset search_path to public                             │
└──────────────────────────────────────────────────────────────┘
```

---

## Migration from Phase 1 to Phase 2

### Phase 1 (Current)

```sql
-- All data in public schema
SELECT * FROM public.tickets WHERE tenant_id = get_current_tenant_id();
-- ↑ RLS policy automatically adds this WHERE clause
```

### Phase 2 (After schema creation)

```sql
-- Each tenant has own schema
SET search_path TO tenant_acme, public;
SELECT * FROM tickets;
-- ↑ Queries tenant_acme.tickets automatically
```

**Your code doesn't change!** The context manager handles both phases automatically.

---

## Security Features

### 1. Automatic Validation

- ✅ Validates tenant exists and is active
- ✅ Validates user has access to tenant
- ✅ Validates schema name format
- ✅ Throws errors on invalid context

### 2. Audit Logging

- ✅ Logs all context operations
- ✅ Tracks tenant_id, schema_name, user_id, role
- ✅ Includes timestamps and session info

### 3. Role-Based Access

- ✅ `withSystemAdminContext` - system_admin only
- ✅ `withManagerContext` - managers and above
- ✅ `withAgentContext` - agents and above
- ✅ `withAuthenticatedContext` - all authenticated users

### 4. Fail-Safe Design

- ✅ Context required by default
- ✅ Automatic cleanup on error
- ✅ Backward compatible with existing middleware

---

## Configuration

### Enable/Disable Features

```typescript
import { SchemaContextManager } from "@/lib/context";

const manager = new SchemaContextManager({
  enableAuditLog: true, // Log context changes
  autoValidate: true, // Validate on set
  throwOnInvalid: true, // Throw on validation errors
  phaseMode: "phase1", // 'phase1' or 'phase2'
});
```

---

## Best Practices

1. **Always use wrappers for API routes** - Don't manually manage context
2. **Use role-specific wrappers** - `withManagerContext`, etc.
3. **Clear context in finally blocks** - Prevent leaks
4. **Validate in production** - Set `autoValidate: true`
5. **Enable audit logging** - Track context changes
6. **Test with different tenants** - Ensure isolation
7. **Use scoped managers for background jobs** - Don't pollute global context

---

## Monitoring

### Check Audit Logs

```sql
-- View recent context actions
SELECT * FROM public.tenant_context_audit
ORDER BY created_at DESC
LIMIT 100;

-- Count by tenant
SELECT
  t.name,
  t.schema_name,
  COUNT(*) as context_actions
FROM public.tenant_context_audit tca
JOIN public.tenants t ON t.id = tca.tenant_id
GROUP BY t.name, t.schema_name
ORDER BY context_actions DESC;

-- Check for failed validations
SELECT * FROM public.tenant_context_audit
WHERE action = 'validate_context'
ORDER BY created_at DESC;
```

---

## Troubleshooting

### Context Not Set

```
Error: Tenant context not set
```

**Solution**: Ensure you're using `withSchemaContext` wrapper or accessing from tenant subdomain

### Invalid Schema Name

```
Error: Invalid schema name format
```

**Solution**: Schema names must match pattern `tenant_[a-z0-9_]+`

### No Access

```
Error: User does not have access to tenant
```

**Solution**: Verify user-tenant mapping exists and is_active = true

### Phase 1 vs Phase 2

In Phase 1, you'll see notice:

```
NOTICE: Schema tenant_acme does not exist yet (Phase 1 - using public schema)
```

This is normal! The system falls back to RLS-based isolation until schemas are created in Phase 2.

---

## Comparison: Before vs After

### Before (Manual)

```typescript
// ❌ Easy to forget tenant filtering
const tickets = await supabase
  .from("tickets")
  .select("*")
  .eq("tenant_id", tenantId); // Manual, error-prone

// ❌ Schema switching is complex
await supabase.rpc("set_tenant_context", { tenant_schema_name: schema });
const tickets = await supabase.from("tickets").select("*");
await supabase.rpc("clear_tenant_context");
```

### After (Automatic)

```typescript
// ✅ Automatic tenant isolation
export const GET = withSchemaContext(async (req, context) => {
  const tickets = await supabase.from("tickets").select("*");
  // Phase 1: RLS filters automatically
  // Phase 2: Queries tenant schema automatically

  return NextResponse.json(tickets);
});
```

---

## Additional Resources

- [Database Migration](../../../../supabase/migrations/20241128000003_schema_context_management.sql)
- [Middleware Documentation](../../../middleware.ts)
- [Architecture Analysis](../../../../ARCHITECTURE_CONFLICT_ANALYSIS.md)
- [Redesign Plan](../../../../CONTEXT_MANAGEMENT_REDESIGN_PLAN.md)

---

## Support

For issues or questions about schema-based context management, contact the HSA development team or review the architecture documentation.

---

**Version:** 2.0.0 (Schema-Based)  
**Compatible With:** Phase 1 (RLS) and Phase 2 (Schema Isolation)  
**Last Updated:** November 28, 2024
