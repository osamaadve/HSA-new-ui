# 🛠️ Schema Isolation Implementation Guide
## Practical Code & Configuration for HSA System

---

## 📋 Table of Contents
1. [Database Setup](#database-setup)
2. [Schema Management](#schema-management)
3. [Connection Handling](#connection-handling)
4. [Tenant Provisioning](#tenant-provisioning)
5. [API Implementation](#api-implementation)
6. [Migration Scripts](#migration-scripts)
7. [Monitoring & Maintenance](#monitoring--maintenance)
8. [Testing Strategy](#testing-strategy)

---

## 1. Database Setup

### **Initial Database Configuration**

```sql
-- Create the main database
CREATE DATABASE hsa_system;

-- Connect to the database
\c hsa_system;

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For text search
CREATE EXTENSION IF NOT EXISTS "btree_gist";  -- For exclusion constraints

-- Create public schema tables (shared across all tenants)
CREATE TABLE public.tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    subdomain VARCHAR(100) UNIQUE NOT NULL,
    schema_name VARCHAR(100) UNIQUE NOT NULL,
    mode VARCHAR(20) CHECK (mode IN ('single', 'multi')) DEFAULT 'single',
    status VARCHAR(20) DEFAULT 'active',
    settings JSONB DEFAULT '{}',
    features JSONB DEFAULT '{}',
    limits JSONB DEFAULT '{
        "max_users": 10,
        "max_tickets_per_month": 1000,
        "max_storage_gb": 10
    }',
    subscription_tier VARCHAR(50) DEFAULT 'basic',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for fast lookups
CREATE INDEX idx_tenants_subdomain ON public.tenants(subdomain);
CREATE INDEX idx_tenants_status ON public.tenants(status);

-- Audit table for tracking changes
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES public.tenants(id),
    schema_name VARCHAR(100),
    action VARCHAR(50),
    table_name VARCHAR(100),
    record_id UUID,
    changes JSONB,
    user_id UUID,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### **Template Schema Creation**

```sql
-- Create template schema that will be cloned for each tenant
CREATE SCHEMA template;

-- Switch to template schema
SET search_path TO template;

-- Core tables that every tenant needs
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    role VARCHAR(50) DEFAULT 'customer',
    status VARCHAR(20) DEFAULT 'active',
    settings JSONB DEFAULT '{}',
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    settings JSONB DEFAULT '{
        "distribution_method": "round_robin",
        "max_tickets_per_agent": 20,
        "auto_assign": true
    }',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'open',
    priority VARCHAR(20) DEFAULT 'medium',
    category VARCHAR(100),
    assignee_id UUID REFERENCES users(id),
    team_id UUID REFERENCES teams(id),
    customer_id UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    sla_deadline TIMESTAMPTZ
);

CREATE TABLE ticket_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    message TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT FALSE,
    attachments JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_assignee ON tickets(assignee_id);
CREATE INDEX idx_tickets_customer ON tickets(customer_id);
CREATE INDEX idx_tickets_created ON tickets(created_at DESC);
CREATE INDEX idx_messages_ticket ON ticket_messages(ticket_id);
```

---

## 2. Schema Management

### **Schema Cloning Function**

```sql
-- Function to clone a schema with all objects
CREATE OR REPLACE FUNCTION clone_schema(
    source_schema TEXT,
    target_schema TEXT
) RETURNS void AS $$
DECLARE
    object_record RECORD;
    buffer TEXT;
BEGIN
    -- Create new schema
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', target_schema);
    
    -- Clone tables
    FOR object_record IN
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = source_schema
        AND table_type = 'BASE TABLE'
    LOOP
        buffer := format('CREATE TABLE %I.%I (LIKE %I.%I INCLUDING ALL)',
            target_schema, object_record.table_name,
            source_schema, object_record.table_name);
        EXECUTE buffer;
    END LOOP;
    
    -- Clone sequences
    FOR object_record IN
        SELECT sequence_name 
        FROM information_schema.sequences 
        WHERE sequence_schema = source_schema
    LOOP
        EXECUTE format('CREATE SEQUENCE %I.%I', target_schema, object_record.sequence_name);
    END LOOP;
    
    -- Clone views
    FOR object_record IN
        SELECT table_name, view_definition 
        FROM information_schema.views 
        WHERE table_schema = source_schema
    LOOP
        buffer := format('CREATE VIEW %I.%I AS %s',
            target_schema, object_record.table_name, object_record.view_definition);
        EXECUTE buffer;
    END LOOP;
    
    -- Clone functions
    FOR object_record IN
        SELECT proname, pg_get_functiondef(oid) as func_def
        FROM pg_proc
        WHERE pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = source_schema)
    LOOP
        buffer := replace(object_record.func_def, source_schema || '.', target_schema || '.');
        EXECUTE buffer;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to safely delete a schema
CREATE OR REPLACE FUNCTION drop_schema_cascade(schema_name TEXT) 
RETURNS void AS $$
BEGIN
    EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', schema_name);
END;
$$ LANGUAGE plpgsql;
```

---

## 3. Connection Handling

### **Supabase Edge Function for Schema Switching**

```typescript
// supabase/functions/set-tenant-context/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from '@supabase/supabase-js'

serve(async (req) => {
  const { subdomain } = await req.json()
  
  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )
  
  // Get tenant schema
  const { data: tenant, error } = await supabaseAdmin
    .from('tenants')
    .select('schema_name, status')
    .eq('subdomain', subdomain)
    .single()
  
  if (error || !tenant) {
    return new Response(JSON.stringify({ error: 'Tenant not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  
  if (tenant.status !== 'active') {
    return new Response(JSON.stringify({ error: 'Tenant suspended' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    })
  }
  
  // Set schema for this session
  await supabaseAdmin.rpc('set_config', {
    setting: 'search_path',
    value: tenant.schema_name
  })
  
  return new Response(JSON.stringify({ 
    success: true, 
    schema: tenant.schema_name 
  }), {
    headers: { 'Content-Type': 'application/json' }
  })
})
```

### **Next.js Middleware for Tenant Resolution**

```typescript
// middleware.ts
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'

export async function middleware(req: NextRequest) {
  const res = NextResponse.next()
  const supabase = createMiddlewareClient({ req, res })
  
  // Extract subdomain
  const hostname = req.headers.get('host') || ''
  const subdomain = hostname.split('.')[0]
  
  // Skip for main domain
  if (subdomain === 'www' || subdomain === 'hsa') {
    return res
  }
  
  // Get tenant information
  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, schema_name, status, settings')
    .eq('subdomain', subdomain)
    .single()
  
  if (!tenant) {
    return NextResponse.redirect(new URL('/404', req.url))
  }
  
  if (tenant.status === 'suspended') {
    return NextResponse.redirect(new URL('/suspended', req.url))
  }
  
  // Add tenant info to headers
  res.headers.set('x-tenant-id', tenant.id)
  res.headers.set('x-tenant-schema', tenant.schema_name)
  res.headers.set('x-tenant-settings', JSON.stringify(tenant.settings))
  
  return res
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
}
```

---

## 4. Tenant Provisioning

### **Complete Tenant Provisioning Service**

```typescript
// services/tenant-provisioning.service.ts
import { createClient } from '@supabase/supabase-js'

export class TenantProvisioningService {
  private supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  
  async provisionNewTenant(data: {
    name: string
    subdomain: string
    adminEmail: string
    mode: 'single' | 'multi'
    tier: 'basic' | 'pro' | 'enterprise'
  }) {
    const schemaName = `tenant_${data.subdomain.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
    
    try {
      // 1. Check subdomain availability
      const { data: existing } = await this.supabase
        .from('tenants')
        .select('id')
        .eq('subdomain', data.subdomain)
        .single()
      
      if (existing) {
        throw new Error('Subdomain already taken')
      }
      
      // 2. Create schema
      await this.supabase.rpc('clone_schema', {
        source_schema: 'template',
        target_schema: schemaName
      })
      
      // 3. Customize for multi-tenant mode
      if (data.mode === 'multi') {
        await this.addMultiTenantSupport(schemaName)
      }
      
      // 4. Apply tier-specific features
      await this.applyTierFeatures(schemaName, data.tier)
      
      // 5. Create tenant record
      const { data: tenant } = await this.supabase
        .from('tenants')
        .insert({
          name: data.name,
          subdomain: data.subdomain,
          schema_name: schemaName,
          mode: data.mode,
          subscription_tier: data.tier,
          settings: this.getDefaultSettings(data.tier),
          features: this.getTierFeatures(data.tier)
        })
        .select()
        .single()
      
      // 6. Create admin user
      await this.createAdminUser(schemaName, data.adminEmail)
      
      // 7. Initialize default data
      await this.initializeDefaultData(schemaName)
      
      // 8. Send welcome email
      await this.sendWelcomeEmail(data.adminEmail, data.subdomain)
      
      return {
        success: true,
        tenant,
        loginUrl: `https://${data.subdomain}.yourdomain.com`
      }
    } catch (error) {
      // Rollback on error
      await this.rollbackTenant(schemaName)
      throw error
    }
  }
  
  private async addMultiTenantSupport(schemaName: string) {
    // Add locations table for multi-tenant clients
    await this.supabase.rpc('execute_sql', {
      sql: `
        SET search_path TO ${schemaName};
        
        CREATE TABLE locations (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          name VARCHAR(255) NOT NULL,
          code VARCHAR(50) UNIQUE,
          address TEXT,
          settings JSONB DEFAULT '{}',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        ALTER TABLE tickets ADD COLUMN location_id UUID REFERENCES locations(id);
        ALTER TABLE users ADD COLUMN location_id UUID REFERENCES locations(id);
        
        CREATE INDEX idx_tickets_location ON tickets(location_id);
        CREATE INDEX idx_users_location ON users(location_id);
      `
    })
  }
  
  private getTierFeatures(tier: string) {
    const features = {
      basic: {
        tickets: true,
        users: true,
        teams: true,
        file_upload: false,
        ai_chat: false,
        analytics: 'basic',
        api_access: false,
        custom_fields: 0,
        integrations: []
      },
      pro: {
        tickets: true,
        users: true,
        teams: true,
        file_upload: true,
        ai_chat: true,
        analytics: 'advanced',
        api_access: true,
        custom_fields: 10,
        integrations: ['slack', 'email']
      },
      enterprise: {
        tickets: true,
        users: true,
        teams: true,
        file_upload: true,
        ai_chat: true,
        ai_model: 'gpt-4',
        analytics: 'custom',
        api_access: true,
        custom_fields: -1, // unlimited
        integrations: ['*'], // all
        white_label: true,
        custom_domain: true,
        sla_automation: true
      }
    }
    
    return features[tier] || features.basic
  }
}
```

---

## 5. API Implementation

### **API Route Handlers with Schema Context**

```typescript
// app/api/tickets/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

export async function GET(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies })
  const schema = request.headers.get('x-tenant-schema')
  
  if (!schema) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
  }
  
  // Set schema context
  await supabase.rpc('set_config', {
    setting: 'search_path',
    value: schema
  })
  
  // Now query without tenant_id!
  const { data: tickets, error } = await supabase
    .from('tickets')
    .select(`
      *,
      assignee:users!assignee_id(id, name, email),
      customer:users!customer_id(id, name, email),
      messages:ticket_messages(count)
    `)
    .order('created_at', { ascending: false })
    .limit(50)
  
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  
  return NextResponse.json(tickets)
}

export async function POST(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies })
  const schema = request.headers.get('x-tenant-schema')
  const body = await request.json()
  
  // Set schema context
  await supabase.rpc('set_config', {
    setting: 'search_path',
    value: schema
  })
  
  // Create ticket
  const { data: ticket, error } = await supabase
    .from('tickets')
    .insert({
      title: body.title,
      description: body.description,
      category: body.category,
      priority: body.priority || 'medium',
      customer_id: body.customer_id
    })
    .select()
    .single()
  
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  
  // Trigger auto-assignment
  await supabase.rpc('auto_assign_ticket', { ticket_id: ticket.id })
  
  return NextResponse.json(ticket, { status: 201 })
}
```

---

## 6. Migration Scripts

### **Apply Migration to All Schemas**

```sql
-- Function to run migration on all tenant schemas
CREATE OR REPLACE FUNCTION migrate_all_schemas(migration_sql TEXT)
RETURNS TABLE(schema_name TEXT, status TEXT) AS $$
DECLARE
    tenant_schema TEXT;
BEGIN
    FOR tenant_schema IN 
        SELECT t.schema_name 
        FROM public.tenants t 
        WHERE t.status = 'active'
    LOOP
        BEGIN
            -- Set search path
            EXECUTE format('SET search_path TO %I', tenant_schema);
            
            -- Execute migration
            EXECUTE migration_sql;
            
            -- Return success
            RETURN QUERY SELECT tenant_schema, 'success'::TEXT;
            
        EXCEPTION WHEN OTHERS THEN
            -- Return error
            RETURN QUERY SELECT tenant_schema, SQLERRM::TEXT;
        END;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Example migration
SELECT * FROM migrate_all_schemas('
    ALTER TABLE tickets ADD COLUMN IF NOT EXISTS tags TEXT[];
    CREATE INDEX IF NOT EXISTS idx_tickets_tags ON tickets USING gin(tags);
');
```

---

## 7. Monitoring & Maintenance

### **Schema Health Monitoring**

```sql
-- View to monitor schema sizes and performance
CREATE OR REPLACE VIEW schema_health AS
SELECT 
    n.nspname AS schema_name,
    pg_size_pretty(sum(pg_total_relation_size(c.oid))::bigint) AS total_size,
    count(c.oid) AS table_count,
    (SELECT count(*) FROM pg_stat_user_tables WHERE schemaname = n.nspname) AS table_rows_estimate
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname LIKE 'tenant_%'
GROUP BY n.nspname
ORDER BY sum(pg_total_relation_size(c.oid)) DESC;

-- Function to backup single schema
CREATE OR REPLACE FUNCTION backup_schema(schema_name TEXT)
RETURNS TEXT AS $$
DECLARE
    backup_path TEXT;
BEGIN
    backup_path := '/backups/' || schema_name || '_' || to_char(NOW(), 'YYYYMMDD_HH24MISS') || '.sql';
    
    EXECUTE format('COPY (SELECT * FROM %I.tickets) TO %L', schema_name, backup_path || '_tickets.csv');
    EXECUTE format('COPY (SELECT * FROM %I.users) TO %L', schema_name, backup_path || '_users.csv');
    
    RETURN backup_path;
END;
$$ LANGUAGE plpgsql;
```

### **Performance Monitoring Dashboard**

```typescript
// app/admin/monitoring/page.tsx
export default async function MonitoringPage() {
  const schemaStats = await getSchemaStats()
  
  return (
    <div className="grid grid-cols-3 gap-4">
      {schemaStats.map(schema => (
        <div key={schema.name} className="border p-4 rounded">
          <h3>{schema.name}</h3>
          <p>Size: {schema.size}</p>
          <p>Tables: {schema.tableCount}</p>
          <p>Queries/min: {schema.queryRate}</p>
          <p>Avg Response: {schema.avgResponseTime}ms</p>
        </div>
      ))}
    </div>
  )
}
```

---

## 8. Testing Strategy

### **Schema Isolation Testing**

```typescript
// tests/schema-isolation.test.ts
import { createClient } from '@supabase/supabase-js'

describe('Schema Isolation', () => {
  let supabase: any
  
  beforeEach(async () => {
    supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_ANON_KEY!
    )
  })
  
  test('schemas are completely isolated', async () => {
    // Create test data in tenant_a
    await supabase.rpc('set_config', {
      setting: 'search_path',
      value: 'tenant_a'
    })
    
    await supabase.from('tickets').insert({
      title: 'Test Ticket A'
    })
    
    // Switch to tenant_b
    await supabase.rpc('set_config', {
      setting: 'search_path',
      value: 'tenant_b'
    })
    
    // Query should not see tenant_a data
    const { data } = await supabase
      .from('tickets')
      .select('*')
      .eq('title', 'Test Ticket A')
    
    expect(data).toHaveLength(0)
  })
  
  test('schema permissions are enforced', async () => {
    // Try to access wrong schema
    const { error } = await supabase.rpc('set_config', {
      setting: 'search_path',
      value: 'tenant_unauthorized'
    })
    
    expect(error).toBeTruthy()
  })
})
```

---

## 🚀 Quick Start Commands

```bash
# 1. Create your database
createdb hsa_system

# 2. Run initial setup
psql hsa_system < setup.sql

# 3. Create template schema
psql hsa_system < template.sql

# 4. Test tenant provisioning
curl -X POST http://localhost:3000/api/tenants \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Company",
    "subdomain": "testco",
    "adminEmail": "admin@testco.com",
    "mode": "single",
    "tier": "basic"
  }'

# 5. Access tenant
open https://testco.localhost:3000
```

---

## 📋 Implementation Checklist

- [ ] Set up main database with public schema
- [ ] Create template schema with base tables
- [ ] Implement schema cloning function
- [ ] Build tenant provisioning API
- [ ] Add middleware for schema switching
- [ ] Create admin UI for tenant management
- [ ] Implement backup/restore per schema
- [ ] Add monitoring and health checks
- [ ] Test isolation between schemas
- [ ] Document deployment process

---

*This implementation guide provides everything needed to build the schema isolation architecture for your HSA system.*
