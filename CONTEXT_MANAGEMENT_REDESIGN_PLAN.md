# Context Management System - Redesign for Schema-Based Architecture

**Date:** November 28, 2024  
**Reason:** Align with Phase 2 Schema Isolation Plan  
**Status:** Planning

---

## 🎯 **OBJECTIVE**

Redesign Context Management System to work with **schema-based tenant isolation** instead of RLS-based isolation.

---

## 📋 **CORE REQUIREMENTS**

### **1. Schema-Based Context**

```sql
-- Set context by switching PostgreSQL search_path
set_tenant_context_schema(tenant_id UUID, schema_name TEXT)
- Validates tenant exists
- Switches to tenant schema
- Sets session tracking variables
- Logs audit trail
```

### **2. TypeScript Integration**

```typescript
// Context manager switches schemas
await contextManager.setSchemaContext({
  tenantId: "uuid",
  schemaName: "tenant_acme",
  userId: "user-uuid",
});

// All queries automatically go to tenant_acme schema
const tickets = await supabase.from("tickets").select("*");
// ^ Queries tenant_acme.tickets, not public.tickets
```

### **3. Middleware Enhancement**

```typescript
// Extract tenant subdomain → lookup schema → set context
tenant.subdomain = "acme";
tenant.schema_name = "tenant_acme";

await supabase.rpc("set_tenant_context_schema", {
  tenant_id: tenant.id,
  schema_name: tenant.schema_name,
});
```

---

## 🔧 **ARCHITECTURE**

### **Database Layer**

**Enhanced Functions:**

```sql
-- 1. Enhanced schema context (replaces old simple version)
CREATE FUNCTION set_tenant_context_schema(
    tenant_id_param UUID,
    schema_name_param TEXT,
    user_id_param UUID DEFAULT NULL,
    user_role_param TEXT DEFAULT NULL
) RETURNS BOOLEAN AS $$
BEGIN
    -- Validate tenant
    IF NOT EXISTS(SELECT 1 FROM public.tenants WHERE id = tenant_id_param AND is_active = true) THEN
        RAISE EXCEPTION 'Invalid or inactive tenant';
    END IF;

    -- Validate schema name format
    IF schema_name_param !~ '^tenant_[a-z0-9_]+$' THEN
        RAISE EXCEPTION 'Invalid schema name format';
    END IF;

    -- Validate schema exists (Phase 2+)
    IF NOT EXISTS(
        SELECT 1 FROM information_schema.schemata
        WHERE schema_name = schema_name_param
    ) THEN
        RAISE WARNING 'Schema % does not exist yet (Phase 1)', schema_name_param;
        -- Don't fail - Phase 1 doesn't have schemas yet
    END IF;

    -- Set search_path to tenant schema
    EXECUTE format('SET search_path TO %I, public', schema_name_param);

    -- Set tracking variables
    PERFORM set_config('app.current_tenant_id', tenant_id_param::text, false);
    PERFORM set_config('app.current_schema_name', schema_name_param, false);
    PERFORM set_config('app.current_user_id', COALESCE(user_id_param::text, ''), false);
    PERFORM set_config('app.current_user_role', COALESCE(user_role_param, ''), false);

    -- Audit log
    INSERT INTO public.tenant_context_audit (
        tenant_id,
        schema_name,
        user_id,
        user_role,
        action,
        session_id
    ) VALUES (
        tenant_id_param,
        schema_name_param,
        user_id_param,
        user_role_param,
        'set_schema_context',
        current_setting('application_name', true)
    );

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Get current schema
CREATE FUNCTION get_current_tenant_schema() RETURNS TEXT AS $$
BEGIN
    RETURN current_setting('app.current_schema_name', true);
END;
$$ LANGUAGE plpgsql STABLE;

-- 3. Validate schema context
CREATE FUNCTION validate_schema_context() RETURNS BOOLEAN AS $$
DECLARE
    tenant_id_val TEXT;
    schema_name_val TEXT;
BEGIN
    tenant_id_val := current_setting('app.current_tenant_id', true);
    schema_name_val := current_setting('app.current_schema_name', true);

    IF tenant_id_val IS NULL OR tenant_id_val = '' THEN
        RAISE EXCEPTION 'Tenant context not set';
    END IF;

    IF schema_name_val IS NULL OR schema_name_val = '' THEN
        RAISE EXCEPTION 'Schema context not set';
    END IF;

    -- Verify current search_path includes the schema
    IF current_setting('search_path') NOT LIKE '%' || schema_name_val || '%' THEN
        RAISE EXCEPTION 'Search path does not include tenant schema';
    END IF;

    RETURN true;
END;
$$ LANGUAGE plpgsql STABLE;
```

---

### **TypeScript Layer**

**Context Manager (Redesigned):**

```typescript
// lib/context/schema-context-manager.ts

export class SchemaContextManager {
  private context: SchemaContext | null = null;

  /**
   * Set schema-based tenant context
   */
  async setSchemaContext(
    options: SetSchemaContextOptions
  ): Promise<SchemaContext> {
    const { tenantId, schemaName, userId, userRole } = options;

    // Validate
    if (!schemaName.match(/^tenant_[a-z0-9_]+$/)) {
      throw new Error("Invalid schema name format");
    }

    // Call enhanced schema function
    const { data, error } = await supabase.rpc("set_tenant_context_schema", {
      tenant_id_param: tenantId,
      schema_name_param: schemaName,
      user_id_param: userId || null,
      user_role_param: userRole || null,
    });

    if (error) throw error;

    // Store in memory
    this.context = {
      tenantId,
      schemaName,
      userId,
      userRole,
      setAt: new Date(),
    };

    return this.context;
  }

  /**
   * Get current schema name
   */
  getSchemaName(): string {
    if (!this.context) throw new ContextNotSetError();
    return this.context.schemaName;
  }

  /**
   * Validate schema context is properly set
   */
  async validateSchemaContext(): Promise<boolean> {
    const { data, error } = await supabase.rpc("validate_schema_context");
    return data === true;
  }
}
```

---

### **API Wrapper (Redesigned):**

```typescript
// lib/api/with-schema-context.ts

export function withSchemaContext(
  handler: ApiHandler,
  options: WithSchemaContextOptions = {}
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return async (request: NextRequest, params?: any): Promise<NextResponse> => {
    try {
      // Extract context from headers
      const tenantId = request.headers.get("x-tenant-id");
      const schemaName = request.headers.get("x-tenant-schema");
      const userId = request.headers.get("x-user-id");
      const userRole = request.headers.get("x-user-role");

      if (!tenantId || !schemaName) {
        return NextResponse.json(
          { error: "Tenant context not set" },
          { status: 401 }
        );
      }

      // Set schema context
      await schemaContextManager.setSchemaContext({
        tenantId,
        schemaName,
        userId: userId || undefined,
        userRole: userRole as any,
      });

      // Execute handler - queries go to tenant schema!
      const response = await handler(request, {
        tenantId,
        schemaName,
        userId,
        userRole,
        params,
      });

      // Clear context
      await schemaContextManager.clearContext();

      return response;
    } catch (error) {
      await schemaContextManager.clearContext();
      throw error;
    }
  };
}
```

---

### **Middleware (Enhanced):**

```typescript
// Already exists, just enhance it

// Line 134-142 - Already sets schema headers!
res.headers.set("x-tenant-id", tenant.id);
res.headers.set("x-tenant-schema", tenant.schema_name); // ← Key!

// Line 152-160 - Already calls schema function!
await supabase.rpc("set_tenant_context", {
  tenant_schema_name: tenant.schema_name, // ← Correct!
});

// Just need to enhance with validation and user context
```

---

## ✅ **MIGRATION STRATEGY**

### **Phase 1 (Current - No Schemas Yet):**

```sql
-- Context functions work but schemas don't exist
-- Queries fall back to public schema
-- RLS still provides protection via tenant_id
```

### **Phase 2 (Schema Creation):**

```sql
-- Create actual tenant schemas
CREATE SCHEMA tenant_acme;
CREATE SCHEMA tenant_globex;

-- Clone table structure to each schema
-- Or use template schema

-- Context switching now uses real schemas
```

### **Phase 3 (Full Migration):**

```sql
-- Migrate data from public.tables to tenant_*.tables
-- Remove RLS policies (no longer needed)
-- Pure schema-based isolation
```

---

## 📊 **COMPARISON**

| Feature         | Old (RLS)         | New (Schema)              |
| --------------- | ----------------- | ------------------------- |
| **Isolation**   | RLS WHERE clause  | PostgreSQL schemas        |
| **Context**     | Session variables | search_path + variables   |
| **Tables**      | `public.tickets`  | `tenant_*.tickets`        |
| **Performance** | RLS overhead      | Native schema performance |
| **Security**    | RLS policies      | Physical separation       |
| **Migration**   | N/A               | Table cloning per tenant  |
| **Phase 1**     | ❌ Wrong approach | ✅ Matches plan           |

---

## 🚀 **IMPLEMENTATION PLAN**

### **Step 1: Redesign Database Functions (1 hour)**

- Drop new RLS functions
- Enhance existing schema functions
- Add validation and audit

### **Step 2: Redesign TypeScript (1 hour)**

- Rename context manager to schema-context-manager
- Update to use schema-based functions
- Add schema validation

### **Step 3: Update API Wrappers (30 min)**

- Use schema context instead of RLS context
- Maintain same developer experience

### **Step 4: Test (30 min)**

- Verify schema switching
- Test with Phase 1 (no schemas yet)
- Prepare for Phase 2 (with schemas)

### **Step 5: Documentation (30 min)**

- Update README to explain schema approach
- Document Phase 1 vs Phase 2 behavior
- Add migration guide

**Total Time:** ~3.5 hours

---

## ✅ **BENEFITS OF REDESIGN**

1. ✅ **Aligns with Phase 2 plan** - Schema-based isolation
2. ✅ **No breaking changes** - Enhances existing functions
3. ✅ **Works in Phase 1** - Graceful degradation
4. ✅ **Ready for Phase 2** - Schema creation ready
5. ✅ **Better performance** - Native schema isolation
6. ✅ **Simpler RLS** - Eventually can remove RLS
7. ✅ **Matches middleware** - Already schema-aware

---

## 🎯 **DECISION**

**Recommendation:** **Redesign Context Management for schema-based isolation**

**Why:**

- ✅ Your Phase 2 explicitly plans schema isolation
- ✅ Your middleware already uses schemas
- ✅ Your tenant provisioning generates schema names
- ✅ Industry best practice for multi-tenant SaaS
- ✅ Better security and performance

**Action:**

1. Delete RLS-based Context Management files
2. Implement schema-based version
3. Maintain backward compatibility with Phase 1
4. Document transition to Phase 2

---

**Status:** Awaiting approval to proceed with redesign
