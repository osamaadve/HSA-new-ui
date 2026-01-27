# Phase 4 Migration Execution Order

## Problem Summary

Multiple Phase 4 migrations created duplicate function definitions because:

1. They didn't drop all overloaded versions before creating new ones
2. Some parameter orders didn't match what the API routes were calling
3. Old deprecated wrapper functions remained after new versions were created

## Solution

### Step 1: Cleanup Duplicate update_ticket/update_tenant_user Functions

Run first to remove all existing overloaded versions:

```bash
psql -f supabase/migrations/phase4_cleanup_duplicate_functions.sql
```

### Step 2: Apply Fixed Mutations

Run the corrected migration:

```bash
psql -f supabase/migrations/phase4_update_ticket_user_mutations.sql
```

### Step 3: Cleanup Duplicate calculate_sla_deadline Functions

Remove old/deprecated SLA deadline calculation functions:

```bash
psql -f supabase/migrations/phase4_cleanup_sla_deadline_duplicates.sql
```

## What Was Fixed

### `update_ticket` Function

**Before (WRONG):**

```sql
CREATE FUNCTION update_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,      -- ❌ Wrong position
    p_updates JSONB      -- ❌ Wrong position
)
```

**After (CORRECT):**

```sql
CREATE FUNCTION update_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_updates JSONB,     -- ✅ Matches API calls
    p_user_id UUID       -- ✅ Matches API calls
)
```

### API Route Calls (Reference)

All these routes call with this parameter order:

```typescript
supabase.rpc("update_ticket", {
  p_tenant_id: context.tenantId,
  p_ticket_id: ticketId,
  p_updates: allowedUpdates,
  p_user_id: context.userId,
});
```

**Files using this pattern:**

- `/api/tickets/[id]/route.ts`
- `/api/tickets/route.ts` (bulk update)
- `/api/agent/tickets/[id]/respond/route.ts`
- `/api/agent/tickets/[id]/status/route.ts`
- `/api/customer/tickets/[id]/reopen/route.ts`

### `update_tenant_user` Function

**Status:** ✅ Already correct

- Uses named parameters in API calls, so order doesn't matter
- Signature: `(p_tenant_id, p_user_id, p_updater_id, p_updates)`

**Files using this:**

- `/api/users/[id]/route.ts`
- `/api/users/route.ts` (bulk update)
- `/api/customer/profile/route.ts`

## New Features Added

### `update_ticket`

- ✅ Added `district_id` field support
- ✅ Added `service_catalog_id` field support
- ✅ Included new fields in audit logs
- ✅ Proper NULL handling with CASE statements

### `update_tenant_user`

- ✅ Added `district_id` field support
- ✅ Included district_id in audit logs

### `calculate_sla_deadline` Function

**3 Duplicate Versions Found:**

1. ❌ **DROPPED:** `calculate_sla_deadline(p_schema_name, p_priority_id)`

   - Just a wrapper calling version 3
   - Deprecated and removed

2. ✅ **KEPT:** `calculate_sla_deadline(p_start_time, p_hours, p_schema_name, p_category_id, p_priority_id, p_team_id)`

   - Full Phase 4 version with category SLA support
   - Priority order: explicit hours → category SLA → priority SLA → 24h default
   - From `phase4_update_category_sla_functions.sql`

3. ❌ **DROPPED:** `calculate_sla_deadline(p_schema_name, p_priority_id, p_team_id)`
   - Old version without category support
   - Replaced by version 2

## Verification

After running all migrations, verify:

```sql
-- Check function signatures
SELECT
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname IN ('update_ticket', 'update_tenant_user', 'calculate_sla_deadline')
ORDER BY p.proname;
```

Expected output:

```
function_name           | arguments
------------------------+-------------------------------------------------------------------------
calculate_sla_deadline  | p_start_time timestamptz, p_hours integer, p_schema_name text DEFAULT 'tenant_taiz', p_category_id uuid DEFAULT NULL, p_priority_id uuid DEFAULT NULL, p_team_id uuid DEFAULT NULL
update_tenant_user      | p_tenant_id uuid, p_user_id uuid, p_updater_id uuid, p_updates jsonb
update_ticket           | p_tenant_id uuid, p_ticket_id uuid, p_updates jsonb, p_user_id uuid
```

**Important:** You should see exactly **1** row for each function. If you see multiple rows for any function, duplicates still exist.

## Notes

- `create_ticket` is NOT modified in this migration - it already has district/service support from the original Phase 4 migration
- All DROP statements use `IF EXISTS` to be safe for re-runs
- Functions use `SECURITY DEFINER` for proper tenant isolation

---

## ⚠️ IMPORTANT: Migrations to SKIP

### phase4_fix_function_overloading.sql - **DO NOT RUN**

**Reason:** This migration is **superseded** by `phase4_update_ticket_listing_functions.sql`

**Issue:** Both create `list_agent_tickets` function, but:

- ❌ `phase4_fix_function_overloading.sql` - Minimal district/service data
- ✅ `phase4_update_ticket_listing_functions.sql` - Complete Phase 4 implementation

**See:** `PHASE4_LIST_AGENT_TICKETS_COMPARISON.md` for detailed comparison

**Action:** Skip this migration entirely and use `phase4_update_ticket_listing_functions.sql` instead
