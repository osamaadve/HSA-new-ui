# Tenant Context Management System

Automatic tenant context management for multi-tenant data isolation.

## Overview

The Context Management System ensures that every database operation knows which tenant it's operating on, providing:

- **Automatic data isolation** at the database level
- **Zero chance of data leakage** between tenants
- **Clean code** without repetitive tenant filtering
- **Security by default** through Row-Level Security (RLS)

## Architecture

```
Request → Middleware → Extract Context → Set DB Session → API Handler → Response
                                            ↓
                                    RLS Auto-Filters
```

## Quick Start

### 1. API Routes (Recommended)

Use the `withTenantContext` wrapper:

```typescript
// apps/admin/app/api/tickets/route.ts
import { withTenantContext } from "@/lib/api/with-tenant-context";
import { NextResponse } from "next/server";

export const GET = withTenantContext(async (req, context) => {
  // context.tenantId is automatically set
  // RLS will filter all queries to this tenant

  const tickets = await supabase.from("tickets").select("*");
  // No need for .eq('tenant_id', context.tenantId) !
  // RLS does this automatically!

  return NextResponse.json(tickets);
});
```

### 2. Role-Based Access

Use specific wrappers for role restrictions:

```typescript
import {
  withManagerContext,
  withAgentContext,
} from "@/lib/api/with-tenant-context";

// Only system_admin and support_manager
export const DELETE = withManagerContext(async (req, context) => {
  // Delete logic here
  return NextResponse.json({ success: true });
});

// All authenticated users
export const GET = withAgentContext(async (req, context) => {
  // Get logic here
  return NextResponse.json({ data });
});
```

### 3. Manual Context Management

For advanced use cases:

```typescript
import { contextManager } from "@/lib/context";

// Set context manually
await contextManager.setContext({
  tenantId: "tenant-uuid",
  userId: "user-uuid",
  userRole: "support_agent",
});

// Get context
const context = contextManager.getContext();

// Clear context
await contextManager.clearContext();
```

## Components

### Database Layer (`supabase/migrations/...tenant_context_management.sql`)

- `set_tenant_context(tenant_id, user_id, role)` - Set context
- `get_current_tenant_id()` - Get current tenant
- `clear_tenant_context()` - Clear context
- `validate_tenant_context()` - Validate context
- `ensure_tenant_context(user_id)` - Auto-set context

### TypeScript Layer (`lib/context/`)

- **TenantContextManager** - Main context manager class
- **Types** - TypeScript definitions
- **Errors** - Custom error classes

### Middleware Layer (`middleware/`)

- **tenantContextMiddleware** - Automatic context extraction
- **extractTenantContext** - Extract from request
- **getTenantContextFromHeaders** - Get from headers

### API Layer (`lib/api/`)

- **withTenantContext** - Standard wrapper
- **withSystemAdminContext** - System admin only
- **withManagerContext** - Managers only
- **withAgentContext** - Agents and above
- **withoutTenantContext** - Public routes

## Usage Examples

### Example 1: Simple API Route

```typescript
// app/api/teams/route.ts
import { withTenantContext } from "@/lib/api/with-tenant-context";

export const GET = withTenantContext(async (req, context) => {
  const teams = await supabase.from("teams").select("*");
  return NextResponse.json(teams);
});
```

### Example 2: Role-Based Route

```typescript
// app/api/admin/settings/route.ts
import { withManagerContext } from "@/lib/api/with-tenant-context";

export const PATCH = withManagerContext(async (req, context) => {
  const body = await req.json();

  const { data } = await supabase
    .from("tenant_settings")
    .update(body)
    .eq("tenant_id", context.tenantId) // Explicit for UPDATE
    .single();

  return NextResponse.json(data);
});
```

### Example 3: Background Job

```typescript
// lib/jobs/send-notifications.ts
import { TenantContextManager } from "@/lib/context";

export async function sendDailyNotifications() {
  // Get all tenants
  const tenants = await getTenants();

  for (const tenant of tenants) {
    // Create scoped context for each tenant
    const manager = await TenantContextManager.createScoped(tenant.id);

    try {
      // All DB queries automatically scoped to this tenant
      await processNotifications();
    } finally {
      await manager.clearContext();
    }
  }
}
```

### Example 4: Testing

```typescript
// __tests__/api/tickets.test.ts
import { contextManager } from "@/lib/context";

describe("Tickets API", () => {
  beforeEach(async () => {
    await contextManager.setContext({
      tenantId: "test-tenant-id",
      userId: "test-user-id",
      userRole: "support_agent",
    });
  });

  afterEach(async () => {
    await contextManager.clearContext();
  });

  it("should only return tenant tickets", async () => {
    const response = await GET(request);
    // assertions...
  });
});
```

## Security Benefits

### Before Context Management

```typescript
// ❌ Easy to forget tenant filtering
const tickets = await supabase
  .from("tickets")
  .select("*")
  // Oops! No .eq('tenant_id') - data leak!

  // ❌ Risk of using wrong tenant ID
  .eq("tenant_id", wrongTenantId);
```

### After Context Management

```typescript
// ✅ Impossible to forget - RLS enforces it
const tickets = await supabase.from("tickets").select("*");
// RLS automatically filters!
```

## Error Handling

```typescript
import { ContextNotSetError, ContextValidationError } from "@/lib/context";

try {
  await contextManager.setContext({ tenantId: "invalid" });
} catch (error) {
  if (error instanceof ContextValidationError) {
    console.error("Validation failed:", error.errors);
  }
}
```

## Configuration

### Enable/Disable Features

```typescript
import { TenantContextManager } from "@/lib/context";

const manager = new TenantContextManager({
  enableAuditLog: true, // Log context changes
  autoValidate: true, // Validate on set
  throwOnInvalid: true, // Throw on validation errors
});
```

## Best Practices

1. **Always use wrappers for API routes** - Don't manually manage context
2. **Use role-specific wrappers** - `withManagerContext`, etc.
3. **Clear context in finally blocks** - Prevent leaks
4. **Validate in production** - Set `autoValidate: true`
5. **Enable audit logging** - Track context changes
6. **Test with different tenants** - Ensure isolation

## Monitoring

Check audit logs:

```sql
-- View recent context actions
SELECT * FROM tenant_context_audit
ORDER BY created_at DESC
LIMIT 100;

-- Count by tenant
SELECT tenant_id, COUNT(*)
FROM tenant_context_audit
GROUP BY tenant_id;
```

## Troubleshooting

### Context Not Set

```
Error: Tenant context not set
```

**Solution**: Ensure you're using `withTenantContext` wrapper

### Invalid Tenant

```
Error: Invalid or inactive tenant
```

**Solution**: Check tenant exists and `is_active = true`

### No Access

```
Error: User does not have access to tenant
```

**Solution**: Verify user-tenant mapping exists

## Migration Guide

### Converting Existing API Routes

**Before:**

```typescript
export async function GET(req: NextRequest) {
  const user = await getUser();
  const tenantId = await getTenantId(user.id);

  const data = await supabase
    .from("table")
    .select("*")
    .eq("tenant_id", tenantId);

  return NextResponse.json(data);
}
```

**After:**

```typescript
export const GET = withTenantContext(async (req, context) => {
  const data = await supabase.from("table").select("*");
  // tenant_id filter automatic!

  return NextResponse.json(data);
});
```

## Additional Resources

- [RLS Policies Documentation](../../../supabase/migrations/)
- [Middleware Documentation](../../../middleware/)
- [API Examples](../../app/api/)

## Support

For issues or questions, contact the HSA development team.
