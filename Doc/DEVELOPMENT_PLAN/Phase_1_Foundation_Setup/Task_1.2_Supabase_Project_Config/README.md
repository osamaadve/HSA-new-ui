# Task 1.2: Supabase Project Configuration
**Duration:** 12 hours  
**Priority:** Critical
**Dependencies:** Task 1.1 (Database Schema)

---

## 🎯 Task Objectives

Configure complete Supabase project with all required services for the multi-tenant HSA system.

---

## 📋 Subtasks

### **Subtask 1.2.1: Project Setup and Configuration** (4h)
**Reference:** `Technology/Complete_Tech_Stack_Simplified.md`

**Implementation Steps:**
1. **Create Supabase Project**
   ```bash
   npx create-supabase-app hsa-system
   cd hsa-system
   npx supabase init
   ```

2. **Configure Database Connection**
   - Set up PostgreSQL connection
   - Configure connection pooling
   - Set database timezone and settings

3. **Environment Configuration**
   ```env
   SUPABASE_URL=your_project_url
   SUPABASE_ANON_KEY=your_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_service_key
   ```

**Deliverable:** Configured Supabase project ready for schema deployment

---

### **Subtask 1.2.2: Database Migration Setup** (3h)
**Reference:** `Database Architecture/DB/SUPABASE_PRODUCTION_SCHEMA.sql`

**Implementation Steps:**
1. **Migration Files Structure**
   ```
   supabase/
   ├── migrations/
   │   ├── 001_initial_schema.sql
   │   ├── 002_template_schema.sql
   │   └── 003_functions_and_triggers.sql
   ```

2. **Deploy Schema to Supabase**
   ```bash
   npx supabase db push
   npx supabase db reset
   ```

3. **Validate Schema Deployment**
   - Verify all tables created
   - Test schema functions
   - Validate constraints and indexes

**Deliverable:** Complete schema deployed to Supabase

---

### **Subtask 1.2.3: Authentication Configuration** (3h)
**Reference:** `Technology/Complete_Tech_Stack_Simplified.md` - Auth section

**Implementation Steps:**
1. **Configure Auth Settings**
   - Enable email/password authentication
   - Set up JWT configuration
   - Configure session management

2. **Tenant Context Integration**
   ```sql
   -- Custom claims for tenant context
   CREATE OR REPLACE FUNCTION auth.tenant_context()
   RETURNS jsonb AS $$
   BEGIN
     RETURN jsonb_build_object(
       'tenant_id', auth.jwt() ->> 'tenant_id',
       'schema_name', auth.jwt() ->> 'schema_name'
     );
   END;
   $$ LANGUAGE plpgsql;
   ```

3. **Row Level Security Setup**
   - Configure RLS policies for public tables
   - Set up tenant isolation policies
   - Test authentication flow

**Deliverable:** Working authentication with tenant context

---

### **Subtask 1.2.4: API and Realtime Setup** (2h)
**Reference:** `Technology/Complete_Tech_Stack_Simplified.md` - API section

**Implementation Steps:**
1. **Auto-Generated API Configuration**
   - Verify REST API endpoints
   - Test GraphQL interface
   - Configure API permissions

2. **Realtime Subscriptions**
   ```typescript
   // Configure schema-specific realtime
   supabase
     .channel(`tenant_techcorp:tickets`)
     .on('postgres_changes', {
       event: '*',
       schema: 'tenant_techcorp',
       table: 'tickets'
     }, handler)
     .subscribe()
   ```

3. **API Testing**
   - Test CRUD operations
   - Validate schema isolation in API
   - Test realtime functionality

**Deliverable:** Working API with schema-aware endpoints

---

## 🔧 Technical Requirements

**Tools:** Supabase CLI, Node.js 18+, PostgreSQL client
**Access:** Supabase account with project creation permissions
**Skills:** Supabase platform, PostgreSQL, API configuration

---

## 📊 Acceptance Criteria

✅ **Supabase project** fully configured and accessible  
✅ **Database schema** successfully deployed via migrations  
✅ **Authentication system** working with tenant context  
✅ **API endpoints** automatically generated and accessible  
✅ **Realtime subscriptions** working for schema-specific changes  

---

## 🚀 Configuration Files

### **supabase/config.toml**
```toml
[project]
name = "hsa-system"
id = "your-project-id"

[database]
port = 54322
max_connections = 60

[auth]
enabled = true
email_confirm = true
email_change_confirm = true

[realtime]
enabled = true
max_rows = 1000000
max_changes = 1000000
max_duration = "08:00:00"
```

### **Environment Variables**
```env
# Development
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key

# Production
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co  
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_production_anon_key
```

---

## 📁 Reference Documents

- `Technology/Complete_Tech_Stack_Simplified.md` - Complete tech stack overview
- `Database Architecture/DB/SUPABASE_PRODUCTION_SCHEMA.sql` - Schema structure
- `ARCHITECTURE_DECISION_REPORT.md` - Architecture decisions
