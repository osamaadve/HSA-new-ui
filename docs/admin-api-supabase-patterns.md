# Admin API Routes - Supabase Client Usage Patterns

This document defines the correct patterns for using Supabase clients in admin API routes.

## Quick Reference

| Pattern | Client to Use | Use Case |
|---------|--------------|----------|
| **Standard Admin RPC** | `context.supabase` | RPC functions with `is_system_admin()` check |
| **Direct Table Access** | `createSupabaseAdminClient()` | Direct `.from()` table operations |
| **Public/Unauthenticated** | `createSupabaseAdminClient()` | Webhooks, widget config, public endpoints |
| **Mixed Operations** | Both (as appropriate) | RPC calls + table operations in same route |

---

## Pattern 1: RPC Functions with Admin Check

**When to use:** Calling RPC functions that internally check `is_system_admin()`

**Client:** `context.supabase` (from `withPermissionCheck`)

**Why:** These RPCs need an authenticated user context to validate `auth.uid()`

```typescript
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const PUT = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest, context) => {
        // ✅ CORRECT: Use context.supabase for RPC with is_system_admin() check
        const supabase = context.supabase
        
        const { data, error } = await supabase.rpc("update_subscription_tier", {
            p_tier: tier,
            p_settings: body
        })
    }
)
```

**Examples of RPCs requiring this pattern:**
- `update_subscription_tier`
- `upsert_tenant_ai_limits`
- `update_channel_default`
- `upsert_tenant_ai_credential`
- `update_global_ai_provider`
- `get_tenant_ai_credentials`

---

## Pattern 2: Direct Table Operations

**When to use:** Direct `.from()` table access when no RPC wrapper exists

**Client:** `createSupabaseAdminClient()`

**Why:** Need service role to bypass RLS policies

```typescript
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"
import { createSupabaseAdminClient } from "@/lib/supabase"

export const DELETE = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        // ✅ CORRECT: Use admin client for direct table access
        const supabase = createSupabaseAdminClient()
        
        const { error } = await supabase
            .from("tenant_ai_limits")
            .delete()
            .eq("tenant_id", tenantId)
    }
)
```

---

## Pattern 3: RPC Functions WITHOUT Admin Check

**When to use:** RPC functions that don't check `is_system_admin()` (protected by middleware only)

**Client:** `createSupabaseAdminClient()` or `context.supabase` (either works)

**Preferred:** `createSupabaseAdminClient()` for consistency

```typescript
export const PUT = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest, context) => {
        // ✅ CORRECT: RPC has no is_system_admin() check, either client works
        const supabase = createSupabaseAdminClient()
        
        const { data, error } = await supabase.rpc("update_subscription_tier_metadata", {
            p_tier: body.tier,
            p_settings: body,
        })
    }
)
```

---

## Pattern 4: Public/Unauthenticated Routes

**When to use:** Routes not wrapped by `withPermissionCheck` (webhooks, widgets, etc.)

**Client:** `createSupabaseAdminClient()`

```typescript
// No withPermissionCheck wrapper
export async function POST(request: NextRequest) {
    // ✅ CORRECT: Use admin client - no user session available
    const supabase = createSupabaseAdminClient()
    
    const { data } = await supabase.rpc('get_widget_config', {
        p_tenant_id: tenantId,
    })
}
```

---

## Anti-Patterns (AVOID)

### ❌ Wrong Client for RPC with Admin Check
```typescript
export const PUT = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest, context) => {
        // ❌ WRONG: This will fail - auth.uid() is NULL
        const supabase = createSupabaseAdminClient()
        
        const { data } = await supabase.rpc("update_subscription_tier", {...})
        // Returns: { success: false, error: 'Unauthorized: system admin access required' }
    }
)
```

### ❌ Using User Client for Direct Table Access
```typescript
export const DELETE = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        // ❌ WRONG: Will be blocked by RLS policies
        const supabase = context.supabase
        
        const { error } = await supabase
            .from("tenant_ai_limits")
            .delete()
            .eq("tenant_id", tenantId)
        // Error: RLS policy violation
    }
)
```

---

## How to Check an RPC Function

To determine which client to use, check if the RPC has `is_system_admin()`:

```sql
-- Look for this pattern in the RPC:
CREATE OR REPLACE FUNCTION public.some_function(...)
RETURNS ...
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- If you see this check, use context.supabase:
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;
  
  -- ... function logic
END;
$$;
```

### Quick Check Command
```sql
-- Find all RPCs with is_system_admin check
SELECT proname, prosrc 
FROM pg_proc 
WHERE prosrc LIKE '%is_system_admin%' 
AND pronamespace = 'public'::regnamespace;
```

---

## Security Layers

```
┌─────────────────────────────────────────┐
│  Layer 1: API Route                     │
│  - withPermissionCheck middleware       │
│  - Validates user has required permission│
└─────────────────────────────────────────┘
                   ↓
┌─────────────────────────────────────────┐
│  Layer 2: RPC Function (optional)         │
│  - is_system_admin() check               │
│  - Defense in depth                      │
└─────────────────────────────────────────┘
                   ↓
┌─────────────────────────────────────────┐
│  Layer 3: Database (RLS)                 │
│  - Row Level Security policies           │
│  - Blocks unauthorized direct access   │
└─────────────────────────────────────────┘
```

---

## Decision Flowchart

```
Is the route wrapped by withPermissionCheck?
├── No → Use createSupabaseAdminClient()
│
└── Yes → Are you calling an RPC function?
    ├── No (direct table access) → Use createSupabaseAdminClient()
    │
    └── Yes → Does the RPC check is_system_admin()?
        ├── Yes → Use context.supabase
        └── No → Use createSupabaseAdminClient() (preferred) or context.supabase
```

---

## Common RPCs Reference

### Require `context.supabase` (have `is_system_admin()` check):
- `update_subscription_tier`
- `upsert_tenant_ai_limits`
- `update_channel_default`
- `get_subscription_tiers`
- `update_global_ai_provider`
- `upsert_tenant_ai_credential`
- `delete_tenant_ai_credential`
- `toggle_tenant_ai_credential`
- `get_tenant_ai_credentials`

### Can use either client (no admin check):
- `update_subscription_tier_metadata`
- `create_subscription_tier`
- `delete_subscription_tier`

---

## Migration Checklist

When updating existing routes:

- [ ] Identify all RPC calls in the route
- [ ] Check each RPC for `is_system_admin()` function
- [ ] Verify direct table operations use `createSupabaseAdminClient()`
- [ ] Test the route after changes
- [ ] Update this document if you encounter new patterns

---

## Related Files

- `apps/admin/lib/auth/api-permission-guard.ts` - Middleware implementation
- `apps/admin/lib/supabase.ts` - Client factory functions
- `supabase/migrations/20260228_ai_platform_customization_settings.sql` - RPC definitions
