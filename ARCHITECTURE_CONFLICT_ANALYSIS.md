# ⚠️ CRITICAL: Architecture Conflict Analysis

**Date:** November 28, 2024  
**Issue:** Conflicting tenant isolation strategies between Phase 1 and new Context Management

---

## 🚨 **THE PROBLEM**

Two **different architectural approaches** for tenant isolation exist in the codebase:

### **Approach 1: Schema-Based Isolation (Phase 1)**

**File:** `supabase/migrations/20241128000000_complete_reset_and_setup.sql` (Line 1430)

```sql
CREATE FUNCTION set_tenant_context(
    tenant_schema_name TEXT  -- ⚠️ Takes schema name
) RETURNS VOID AS $$
BEGIN
    -- Sets PostgreSQL search_path to tenant schema
    EXECUTE format('SET search_path TO %I, public', tenant_schema_name);
END;
```

**Currently Used In:**

- `apps/admin/middleware.ts` (Line 154-156)
- Existing middleware calls this function

**Architecture:**

- Each tenant gets own PostgreSQL schema
- Tables duplicated per tenant: `tenant_abc.tickets`, `tenant_xyz.tickets`
- Isolation via schema separation
- search_path determines which schema is active

---

### **Approach 2: Session Variable-Based Isolation (New)**

**File:** `supabase/migrations/20241128000003_tenant_context_management.sql` (Just created)

```sql
CREATE FUNCTION set_tenant_context(
    tenant_id_param UUID,      -- ⚠️ Takes tenant ID
    user_id_param UUID DEFAULT NULL,
    user_role_param TEXT DEFAULT NULL
) RETURNS BOOLEAN AS $$
BEGIN
    -- Sets session variables
    PERFORM set_config('app.current_tenant_id', tenant_id_param::text, false);
    ...
END;
```

**Architecture:**

- All tenants share `public` schema
- Single set of tables: `public.tickets`, `public.users`, etc.
- Each table has `tenant_id` column
- Isolation via RLS policies using session variables
- RLS WHERE clause: `tenant_id = get_current_tenant_id()`

---

## 🔍 **CONFLICT DETAILS**

### **Function Name Collision:**

Both functions are named `set_tenant_context` but have **different signatures**:

```sql
-- Phase 1 (existing)
set_tenant_context(tenant_schema_name TEXT)

-- New Context Management (just created)
set_tenant_context(tenant_id_param UUID, user_id_param UUID, user_role_param TEXT)
```

PostgreSQL allows this (function overloading), but it causes:

1. **Confusion** - Which one should be used where?
2. **Breaking changes** - Existing middleware calls old version
3. **Architectural inconsistency** - Mixed approaches

### **Current Usage:**

**Existing Middleware (middleware.ts):**

```typescript
// Line 154-156
await supabase.rpc("set_tenant_context", {
  tenant_schema_name: tenant.schema_name, // ⚠️ Calls Phase 1 version
});
```

**New Context Manager (tenant-context-manager.ts):**

```typescript
// Would call new version
await supabase.rpc("set_tenant_context", {
  tenant_id_param: tenantId,
  user_id_param: userId,
  user_role_param: userRole,
});
```

---

## 📊 **COMPARISON: Which Approach?**

### **Schema-Based Isolation (Phase 1)**

**Pros:**

- ✅ Physical separation of tenant data
- ✅ Can have different schemas per tenant
- ✅ Easier to backup/restore individual tenants
- ✅ Can shard tenants to different databases
- ✅ No risk of accidental cross-tenant queries

**Cons:**

- ❌ Complex schema management
- ❌ Migrations must run per tenant
- ❌ Performance overhead (schema switching)
- ❌ More storage (duplicate table structures)
- ❌ Harder to query across tenants (analytics)
- ❌ Connection pooling challenges

**Best For:**

- High-security requirements
- Large tenants with custom needs
- B2B SaaS with enterprise clients

---

### **Session Variable + RLS (New Approach)**

**Pros:**

- ✅ Simple architecture
- ✅ Single migration for all tenants
- ✅ Easy cross-tenant analytics
- ✅ Better connection pooling
- ✅ Less storage overhead
- ✅ Faster tenant provisioning

**Cons:**

- ❌ Must be careful with RLS policies
- ❌ One policy error = data leak risk
- ❌ All tenants affected by schema changes
- ❌ Harder to shard/scale individual tenants
- ❌ Cannot have tenant-specific customizations

**Best For:**

- Standard multi-tenant SaaS
- Many small tenants
- Similar feature set across tenants
- Rapid development

---

## 🤔 **WHICH ONE IS INTENDED?**

### **Evidence for Schema-Based:**

1. ✅ Phase 1 explicitly creates `set_tenant_context(schema_name)`
2. ✅ Phase 2 mentions "Schema Management System"
3. ✅ Function `create_tenant_with_schema()` exists
4. ✅ Tenants table has `schema_name` column
5. ✅ Middleware currently uses schema-based approach

### **Evidence for Session Variable:**

1. ⚠️ Phase 1 function has comment: "In Phase 1, we don't create tenant schemas"
2. ⚠️ Comment says: "This function is prepared for Phase 2"
3. ⚠️ No actual schema creation code exists yet
4. ⚠️ Current DB only uses `public` schema
5. ⚠️ All current tables have `tenant_id` columns (RLS-ready)

### **CONCLUSION:**

The architecture appears to be **in transition**:

- **Phase 1:** Uses `tenant_id` columns + RLS (current state)
- **Phase 2:** Plans to migrate to schema-based isolation (future)
- **Current:** Hybrid - schema names exist but schemas not created yet

---

## ✅ **RECOMMENDED SOLUTIONS**

### **Option 1: Align with Phase 1/2 Plan (Schema-Based) ⭐**

**Action:**

1. **Rename new functions** to avoid conflict:

   - `set_tenant_context()` → `set_tenant_context_by_id()`
   - Or create module: `tenant_context_rls.*` functions

2. **Keep both approaches**:

   - Phase 1: `set_tenant_context(schema_name)` for future schema-based
   - New: `set_tenant_context_by_id(uuid)` for current RLS-based

3. **Update new middleware** to use `set_tenant_context_by_id()`

4. **Document** that:
   - Current: RLS-based with `tenant_id`
   - Future: Schema-based isolation
   - Both supported for transition

**Timeline:**

- Immediate: Use RLS-based (new system)
- Phase 2+: Migrate to schema-based
- Both coexist during transition

---

### **Option 2: Replace Phase 1 Approach (RLS-Based)**

**Action:**

1. **Drop** old `set_tenant_context(schema_name)`
2. **Replace** with new `set_tenant_context(tenant_id, user_id, role)`
3. **Update** middleware.ts to use new version
4. **Commit** to RLS-based isolation (no schemas)
5. **Remove** `schema_name` from tenants table

**Pros:**

- ✅ Simpler architecture
- ✅ Faster to implement
- ✅ No confusion
- ✅ Works with current DB structure

**Cons:**

- ❌ Changes Phase 2 plan
- ❌ Less flexibility for future
- ❌ May need refactor later

---

### **Option 3: Keep Both, Clear Separation**

**Action:**

1. **Namespace functions:**

   ```sql
   -- For RLS approach
   rls_set_tenant_context(tenant_id, user_id, role)
   rls_get_current_tenant_id()

   -- For Schema approach (future)
   schema_set_tenant_context(schema_name)
   schema_get_current_schema()
   ```

2. **Use RLS functions now**, schema functions later

3. **Document** clearly which is for what

---

## 💡 **MY RECOMMENDATION**

**Use Option 1: Align with Phase Plan + Rename Functions**

**Reasoning:**

1. Phase 2 explicitly plans for "Schema Management"
2. Existing code references schemas
3. Allows gradual migration
4. Supports both during transition
5. More flexible for future

**Implementation:**

```sql
-- Rename new functions to avoid conflict
CREATE FUNCTION set_tenant_context_by_id(...)  -- Instead of set_tenant_context
CREATE FUNCTION get_current_tenant_id_from_session(...)  -- Clear naming

-- Keep Phase 1 function for future use
-- (already exists, no change)

-- Update application to use *_by_id functions
-- (middleware, context manager, etc.)
```

---

## 🎯 **IMMEDIATE ACTIONS NEEDED**

### **1. Rename New Functions (5 min)**

```sql
-- In migration: 20241128000003_tenant_context_management.sql
-- Change all function names to include "_by_id" or "_rls" suffix
```

### **2. Update TypeScript (10 min)**

```typescript
// In tenant-context-manager.ts
await supabase.rpc('set_tenant_context_by_id', {  // Changed name
  tenant_id_param: tenantId,
  ...
})
```

### **3. Update Documentation (5 min)**

- Add note about two approaches
- Explain when to use each
- Document transition plan

### **4. Decision Required**

**User must decide:**

- Do we want schema-based isolation eventually?
- Or commit to RLS-based only?
- Timeline for migration?

---

## 📝 **SUMMARY**

**Conflict:** Two `set_tenant_context` functions with different approaches

**Impact:**

- ⚠️ Function name collision
- ⚠️ Architectural confusion
- ⚠️ Middleware incompatibility

**Solution:** Rename new functions to `*_by_id` or `*_rls` prefix

**Time to Fix:** 20 minutes

**Status:** Waiting for decision on which approach to use

---

**RECOMMENDATION: Rename new functions, keep both approaches, document transition plan**
