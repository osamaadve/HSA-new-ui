# Task 2.1: Schema Management System
**Duration:** 20 hours
**Priority:** Critical  
**Dependencies:** Phase 1 Complete

---

## 🎯 Task Objectives

Build complete tenant schema management system with automatic provisioning, context switching, and security validation.

---

## 📋 Subtasks

### **Subtask 2.1.1: Tenant Provisioning API** (8h)
**Reference:** `Database Architecture/DB/CODE_EXAMPLES_COMPARISON.md`

**Implementation Steps:**
1. **Tenant Creation Endpoint**
   ```typescript
   // supabase/functions/create-tenant/index.ts
   export default serve(async (req) => {
     const { name, subdomain, subscription_tier } = await req.json()
     
     // Generate schema name
     const schema_name = `tenant_${subdomain.toLowerCase()}`
     
     // Create tenant record
     const { data: tenant } = await supabase
       .from('tenants')
       .insert({
         name,
         subdomain,
         schema_name,
         subscription_tier,
         status: 'provisioning'
       })
       .select()
       .single()
     
     // Clone template schema
     await supabase.rpc('clone_schema', {
       source_schema: 'template',
       target_schema: schema_name
     })
     
     // Update status to active
     await supabase
       .from('tenants')
       .update({ status: 'active' })
       .eq('id', tenant.id)
     
     return new Response(JSON.stringify({ tenant }))
   })
   ```

2. **Schema Cloning Function**
   ```sql
   CREATE OR REPLACE FUNCTION clone_schema(source_schema text, target_schema text)
   RETURNS void AS $$
   DECLARE
     object_name text;
     buffer text;
   BEGIN
     -- Create new schema
     EXECUTE 'CREATE SCHEMA ' || quote_ident(target_schema);
     
     -- Clone all tables with data
     FOR object_name IN
       SELECT tablename FROM pg_tables WHERE schemaname = source_schema
     LOOP
       buffer := target_schema || '.' || quote_ident(object_name);
       EXECUTE 'CREATE TABLE ' || buffer || ' (LIKE ' || source_schema || '.' || quote_ident(object_name) || ' INCLUDING ALL)';
     END LOOP;
     
     -- Clone functions and triggers
     -- Implementation continues...
   END;
   $$ LANGUAGE plpgsql;
   ```

**Deliverable:** Working tenant creation API with schema cloning

---

### **Subtask 2.1.2: Context Management System** (6h)
**Reference:** `Database Architecture/DB/COMPLETE_DATA_STORAGE_EXAMPLE.md`

**Implementation Steps:**
1. **Context Setting Function**
   ```typescript
   // Tenant context management
   export class TenantContext {
     private static currentTenant: string | null = null
     
     static async setTenant(tenantId: string) {
       // Get schema name from tenant ID
       const { data: tenant } = await supabase
         .from('tenants')
         .select('schema_name')
         .eq('id', tenantId)
         .single()
       
       if (!tenant) throw new Error('Tenant not found')
       
       // Set PostgreSQL search path
       await supabase.rpc('set_search_path', {
         schema_name: tenant.schema_name
       })
       
       this.currentTenant = tenantId
     }
     
     static getCurrentTenant() {
       return this.currentTenant
     }
   }
   ```

2. **Middleware Integration**
   ```typescript
   // Next.js middleware for tenant context
   export function middleware(request: NextRequest) {
     const tenantId = request.headers.get('x-tenant-id')
     
     if (tenantId) {
       // Set tenant context for this request
       request.headers.set('x-tenant-context', tenantId)
     }
   }
   ```

**Deliverable:** Complete tenant context management system

---

### **Subtask 2.1.3: Security Validation System** (4h)
**Reference:** `ARCHITECTURE_DECISION_REPORT.md` security section

**Implementation Steps:**
1. **Tenant Boundary Validation**
   ```sql
   -- Security function to validate tenant access
   CREATE OR REPLACE FUNCTION validate_tenant_access(user_id UUID, tenant_id UUID)
   RETURNS BOOLEAN AS $$
   BEGIN
     -- Check if user belongs to tenant
     RETURN EXISTS (
       SELECT 1 FROM users u
       JOIN public.tenants t ON u.tenant_id = t.id
       WHERE u.id = user_id AND t.id = tenant_id
     );
   END;
   $$ LANGUAGE plpgsql SECURITY DEFINER;
   ```

2. **Cross-Schema Access Prevention**
   ```typescript
   // Middleware to prevent cross-tenant data access
   export const tenantSecurityCheck = async (req: Request) => {
     const userTenantId = getUserTenantId(req)
     const requestedTenantId = getRequestedTenantId(req)
     
     if (userTenantId !== requestedTenantId) {
       throw new Error('Cross-tenant access denied')
     }
   }
   ```

**Deliverable:** Complete security validation system

---

### **Subtask 2.1.4: Performance Optimization** (2h)
**Reference:** `Database Architecture/DB/FILTERING_CAPABILITIES.md`

**Implementation Steps:**
1. **Connection Pooling Optimization**
   ```typescript
   // Optimized connection management
   class SchemaConnectionPool {
     private pools: Map<string, Pool> = new Map()
     
     async getConnection(schemaName: string) {
       if (!this.pools.has(schemaName)) {
         const pool = new Pool({
           ...dbConfig,
           application_name: `tenant_${schemaName}`
         })
         this.pools.set(schemaName, pool)
       }
       
       return this.pools.get(schemaName)
     }
   }
   ```

2. **Schema Caching**
   ```typescript
   // Cache frequently accessed schema metadata
   const schemaCache = new Map<string, TenantSchema>()
   
   export async function getCachedSchema(tenantId: string) {
     if (!schemaCache.has(tenantId)) {
       const schema = await loadTenantSchema(tenantId)
       schemaCache.set(tenantId, schema)
     }
     return schemaCache.get(tenantId)
   }
   ```

**Deliverable:** Optimized performance for schema operations

---

## 🔧 Technical Requirements

**Backend:** Node.js 18+, TypeScript, Supabase Edge Functions
**Database:** PostgreSQL 14+ with schema management capabilities  
**Skills:** Advanced PostgreSQL, Supabase platform, TypeScript

---

## 📊 Acceptance Criteria

✅ **Tenant creation** completes in under 5 seconds  
✅ **Schema isolation** 100% secure with no cross-tenant access  
✅ **Context switching** works seamlessly across all APIs  
✅ **Performance tests** show no degradation with multiple tenants  
✅ **Security validation** passes all boundary tests  

---

## 📁 Reference Documents

- `Database Architecture/DB/CODE_EXAMPLES_COMPARISON.md` - Implementation examples
- `Database Architecture/DB/COMPLETE_DATA_STORAGE_EXAMPLE.md` - Data patterns
- `ARCHITECTURE_DECISION_REPORT.md` - Security and performance requirements
