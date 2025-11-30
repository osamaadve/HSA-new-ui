# 🏗️ Tenant Architecture - Visual Guide

This document provides a visual explanation of how tenants are managed in the HSA system using PostgreSQL schema isolation.

---

## 📊 High-Level Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         POSTGRESQL DATABASE                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│  ┌──────────────────┐        ┌──────────────────┐                       │
│  │  PUBLIC SCHEMA   │        │ TEMPLATE SCHEMA  │                       │
│  │   (Metadata)     │        │  (Master Copy)   │                       │
│  └────────┬─────────┘        └────────┬─────────┘                       │
│           │                           │                                  │
│           │                           │ Clone Process                    │
│           │                           │                                  │
│           ▼                           ▼                                  │
│  ┌─────────────────┐        ┌─────────────────┐                        │
│  │   tenants       │───────▶│  tenant_acme    │ (Schema for Acme Corp) │
│  │   table         │        │  - teams        │                        │
│  │                 │        │  - users        │                        │
│  │   user_tenant   │        │  - tickets      │                        │
│  │   _mapping      │        │  - priorities   │                        │
│  │                 │        │  - categories   │                        │
│  │   audit_logs    │        │  - messages     │                        │
│  │                 │        │  - attachments  │                        │
│  │   invitations   │        └─────────────────┘                        │
│  └─────────────────┘                                                    │
│           │                  ┌─────────────────┐                        │
│           └─────────────────▶│ tenant_techcorp │ (Schema for TechCorp)  │
│                              │  - teams        │                        │
│                              │  - users        │                        │
│                              │  - tickets      │                        │
│                              │  - priorities   │                        │
│                              │  - categories   │                        │
│                              │  - messages     │                        │
│                              │  - attachments  │                        │
│                              └─────────────────┘                        │
│                                                                          │
│                              ┌─────────────────┐                        │
│                              │ tenant_startup  │ (Schema for Startup)   │
│                              │  - teams        │                        │
│                              │  - users        │                        │
│                              │  - tickets      │                        │
│                              │  - priorities   │                        │
│                              │  - categories   │                        │
│                              │  - messages     │                        │
│                              │  - attachments  │                        │
│                              └─────────────────┘                        │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 🗄️ PUBLIC Schema - Tenant Metadata

The `public` schema stores **global tenant metadata** and **cross-tenant relationships**.

```
┌─────────────────────────────────────────────────────────────────┐
│                        PUBLIC SCHEMA                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  TENANTS TABLE                                          │     │
│  ├────────────────────────────────────────────────────────┤     │
│  │ id                    UUID (PK)                         │     │
│  │ name                  TEXT          "Acme Corp"         │     │
│  │ subdomain             TEXT          "acme"              │     │
│  │ schema_name           TEXT          "tenant_acme" ◄─────┼─┐   │
│  │ subscription_tier     TEXT          "professional"      │ │   │
│  │ status                TEXT          "active"            │ │   │
│  │ provisioning_status   TEXT          "completed"         │ │   │
│  │ settings              JSONB                             │ │   │
│  │ features              JSONB                             │ │   │
│  │ created_at            TIMESTAMP                         │ │   │
│  │ updated_at            TIMESTAMP                         │ │   │
│  └────────────────────────────────────────────────────────┘ │   │
│                           │                                  │   │
│                           │ Referenced by                    │   │
│                           ▼                                  │   │
│  ┌────────────────────────────────────────────────────────┐ │   │
│  │  USER_TENANT_MAPPING TABLE                             │ │   │
│  ├────────────────────────────────────────────────────────┤ │   │
│  │ id                    UUID (PK)                         │ │   │
│  │ user_id               UUID (FK → auth.users)            │ │   │
│  │ tenant_id             UUID (FK → tenants.id)            │ │   │
│  │ role                  TEXT          "support_manager"   │ │   │
│  │ is_active             BOOLEAN       true                │ │   │
│  │ joined_at             TIMESTAMP                         │ │   │
│  └────────────────────────────────────────────────────────┘ │   │
│                                                              │   │
│  ┌────────────────────────────────────────────────────────┐ │   │
│  │  AUDIT_LOGS TABLE                                       │ │   │
│  ├────────────────────────────────────────────────────────┤ │   │
│  │ id                    UUID (PK)                         │ │   │
│  │ user_id               UUID                              │ │   │
│  │ tenant_id             UUID (FK → tenants.id)            │ │   │
│  │ action                TEXT          "ticket_created"    │ │   │
│  │ table_name            TEXT                              │ │   │
│  │ record_id             UUID                              │ │   │
│  │ changes               JSONB                             │ │   │
│  │ created_at            TIMESTAMP                         │ │   │
│  └────────────────────────────────────────────────────────┘ │   │
│                                                              │   │
│  ┌────────────────────────────────────────────────────────┐ │   │
│  │  INVITATIONS TABLE                                      │ │   │
│  ├────────────────────────────────────────────────────────┤ │   │
│  │ id                    UUID (PK)                         │ │   │
│  │ tenant_id             UUID (FK → tenants.id)            │ │   │
│  │ email                 TEXT                              │ │   │
│  │ role                  TEXT                              │ │   │
│  │ status                TEXT          "pending"           │ │   │
│  │ token                 TEXT                              │ │   │
│  │ expires_at            TIMESTAMP                         │ │   │
│  └────────────────────────────────────────────────────────┘ │   │
│                                                              │   │
└──────────────────────────────────────────────────────────────┘   │
                                                                   │
                    Points to actual tenant schema ───────────────┘
```

---

## 🏭 TEMPLATE Schema - The Master Blueprint

The `template` schema contains the **canonical structure** for all business tables.

```
┌─────────────────────────────────────────────────────────────────┐
│                       TEMPLATE SCHEMA                            │
│                    (Master Blueprint - Read Only)                │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  📋 TEAMS                          👤 USERS                      │
│  ├─ id (UUID)                      ├─ id (UUID)                  │
│  ├─ name                           ├─ auth_user_id               │
│  ├─ description                    ├─ email                      │
│  ├─ settings (JSONB)               ├─ full_name                  │
│  ├─ is_active                      ├─ role                       │
│  └─ created_at                     ├─ team_id → teams            │
│                                    ├─ avatar_url                 │
│  🎫 TICKETS                        └─ is_active                  │
│  ├─ id (UUID)                                                    │
│  ├─ ticket_number                  ⚡ TICKET_PRIORITIES          │
│  ├─ subject                        ├─ id (UUID)                  │
│  ├─ description                    ├─ name ("Critical")          │
│  ├─ status                         ├─ level (1)                  │
│  ├─ priority_id → priorities       ├─ color (#ef4444)            │
│  ├─ category_id → categories       ├─ response_time_hours (1)    │
│  ├─ requester_id → users           └─ is_default                 │
│  ├─ assignee_id → users                                          │
│  ├─ team_id → teams                🏷️ TICKET_CATEGORIES         │
│  ├─ source                         ├─ id (UUID)                  │
│  ├─ tags                           ├─ name ("Technical")         │
│  ├─ metadata (JSONB)               ├─ description                │
│  └─ sla_deadline                   ├─ parent_id → categories     │
│                                    └─ is_active                  │
│  💬 TICKET_MESSAGES                                              │
│  ├─ id (UUID)                      📎 ATTACHMENTS                │
│  ├─ ticket_id → tickets            ├─ id (UUID)                  │
│  ├─ sender_id → users              ├─ ticket_id → tickets        │
│  ├─ content                        ├─ message_id → messages      │
│  ├─ is_internal                    ├─ file_name                  │
│  └─ created_at                     ├─ file_path                  │
│                                    ├─ file_size                  │
│                                    ├─ mime_type                  │
│                                    ├─ uploaded_by → users        │
│                                    └─ created_at                 │
│                                                                   │
│  ✅ Seed Data Included:                                          │
│     • 4 Default Priorities (Critical, High, Medium, Low)         │
│     • 3 Default Categories (Technical, Billing, General)         │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
                             │
                             │ clone_schema() function
                             │
                             ▼
                    Creates identical copies for each tenant
```

---

## 🔄 Schema Cloning Process

When a new tenant is created, this process happens:

```
STEP 1: API Call
─────────────────────────────────────────────────────────────────
POST /api/admin/tenants
{
  "name": "Acme Corporation",
  "subdomain": "acme",
  "owner_email": "admin@acme.com",
  "subscription_tier": "professional"
}
                            │
                            ▼
─────────────────────────────────────────────────────────────────
STEP 2: Create Tenant Record in PUBLIC Schema
─────────────────────────────────────────────────────────────────
INSERT INTO public.tenants (
  id: "a1b2c3d4-..."
  name: "Acme Corporation"
  subdomain: "acme"
  schema_name: "tenant_acme"  ◄── Generated name
  subscription_tier: "professional"
  status: "active"
  provisioning_status: "in_progress"
)
                            │
                            ▼
─────────────────────────────────────────────────────────────────
STEP 3: Clone Template Schema
─────────────────────────────────────────────────────────────────
SELECT clone_schema('template', 'tenant_acme', true);

This function:
  1. CREATE SCHEMA tenant_acme
  2. Clone all 7 tables with structure
  3. Copy indexes
  4. Copy constraints (including foreign keys)
  5. Copy triggers
  6. Copy seed data (priorities & categories)
  7. Set permissions
                            │
                            ▼
─────────────────────────────────────────────────────────────────
STEP 4: Create User Mapping
─────────────────────────────────────────────────────────────────
INSERT INTO public.user_tenant_mapping (
  user_id: "owner-uuid"
  tenant_id: "a1b2c3d4-..."
  role: "support_manager"
  is_active: true
)
                            │
                            ▼
─────────────────────────────────────────────────────────────────
STEP 5: Update Provisioning Status
─────────────────────────────────────────────────────────────────
UPDATE public.tenants
SET provisioning_status = 'completed'
WHERE id = "a1b2c3d4-...";
                            │
                            ▼
─────────────────────────────────────────────────────────────────
STEP 6: Log in Audit Trail
─────────────────────────────────────────────────────────────────
INSERT INTO public.audit_logs (
  action: "tenant_created"
  tenant_id: "a1b2c3d4-..."
  changes: { ... tenant details ... }
)

✅ TENANT PROVISIONED!
```

---

## 🎯 Tenant Schema Structure After Cloning

Each tenant gets an **identical copy** of the template schema:

```
┌─────────────────────────────────────────────────────────────────┐
│                    TENANT_ACME SCHEMA                            │
│              (Completely Isolated from Other Tenants)            │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Same structure as TEMPLATE, but with:                           │
│  • Own data (starts empty except seed data)                      │
│  • Own sequences                                                 │
│  • Own indexes                                                   │
│  • Foreign keys pointing within same schema                      │
│                                                                   │
│  tenant_acme.teams          ┌──────────────┐                     │
│  tenant_acme.users          │   TEAMS      │                     │
│  tenant_acme.tickets        │              │                     │
│  tenant_acme.priorities     │  Sales Team  │                     │
│  tenant_acme.categories     │  Support Team│                     │
│  tenant_acme.messages       └──────────────┘                     │
│  tenant_acme.attachments            │                            │
│                                     ▼                            │
│                             ┌──────────────┐                     │
│                             │    USERS     │                     │
│                             │              │                     │
│                             │  John (Mgr)  │                     │
│                             │  Jane (Agent)│                     │
│                             └──────────────┘                     │
│                                     │                            │
│                                     ▼                            │
│                             ┌──────────────┐                     │
│                             │   TICKETS    │                     │
│                             │              │                     │
│                             │  #1001 Open  │                     │
│                             │  #1002 Close │                     │
│                             └──────────────┘                     │
│                                                                   │
│  ⚡ Has 4 priorities (seeded from template)                      │
│  🏷️ Has 3 categories (seeded from template)                     │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

---

## 🔗 Complete Relationship Map

Here's how everything connects:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         SUPABASE AUTH                                    │
│  ┌──────────────────────────────────────────────────────────────┐       │
│  │  auth.users (Supabase managed)                               │       │
│  │  ├─ id: "user-uuid-1"  (admin@acme.com)                      │       │
│  │  ├─ id: "user-uuid-2"  (admin@techcorp.com)                  │       │
│  │  └─ id: "user-uuid-3"  (admin@startup.com)                   │       │
│  └──────────────────────────────────────────────────────────────┘       │
│         │           │           │                                        │
└─────────┼───────────┼───────────┼────────────────────────────────────────┘
          │           │           │
          ▼           ▼           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      PUBLIC SCHEMA (Global Metadata)                     │
│                                                                           │
│  ┌────────────────────────────────────────────────────────────────┐     │
│  │  USER_TENANT_MAPPING                                            │     │
│  ├────────────────────────────────────────────────────────────────┤     │
│  │  user_id: "user-uuid-1" → tenant_id: "acme-id"    ───────┐     │     │
│  │  user_id: "user-uuid-2" → tenant_id: "techcorp-id" ──┐   │     │     │
│  │  user_id: "user-uuid-3" → tenant_id: "startup-id"  ─┐│   │     │     │
│  └─────────────────────────────────────────────────────┼┼───┼─────┘     │
│                                                         ││   │           │
│  ┌────────────────────────────────────────────────────┼┼───┼──────┐    │
│  │  TENANTS                                           ││   │       │    │
│  ├────────────────────────────────────────────────────┼┼───┼──────┤    │
│  │  id: "acme-id"      schema_name: "tenant_acme"  ◄──┼────┘       │    │
│  │  id: "techcorp-id"  schema_name: "tenant_techcorp"◄┘            │    │
│  │  id: "startup-id"   schema_name: "tenant_startup" ◄─────────────┘    │
│  └─────────────────────────────────────────────────────────────────┘    │
│         │                    │                    │                      │
└─────────┼────────────────────┼────────────────────┼──────────────────────┘
          │                    │                    │
          │                    │                    │
    Points to schema     Points to schema     Points to schema
          │                    │                    │
          ▼                    ▼                    ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  tenant_acme     │  │ tenant_techcorp  │  │  tenant_startup  │
├──────────────────┤  ├──────────────────┤  ├──────────────────┤
│ • teams          │  │ • teams          │  │ • teams          │
│ • users          │  │ • users          │  │ • users          │
│ • tickets        │  │ • tickets        │  │ • tickets        │
│ • priorities     │  │ • priorities     │  │ • priorities     │
│ • categories     │  │ • categories     │  │ • categories     │
│ • messages       │  │ • messages       │  │ • messages       │
│ • attachments    │  │ • attachments    │  │ • attachments    │
└──────────────────┘  └──────────────────┘  └──────────────────┘

  ISOLATED DATA       ISOLATED DATA        ISOLATED DATA
  Acme's tickets      TechCorp's tickets   Startup's tickets
  Acme's users        TechCorp's users     Startup's users
  etc.                etc.                 etc.
```

---

## 🔐 Data Isolation - How It Works

### Physical Isolation

```
┌──────────────────────────────────────────────────────────────┐
│  PostgreSQL Database                                          │
│                                                                │
│  Schema: tenant_acme           Schema: tenant_techcorp        │
│  ┌──────────────────┐          ┌──────────────────┐          │
│  │ tickets          │          │ tickets          │          │
│  ├──────────────────┤          ├──────────────────┤          │
│  │ #1001 Bug fix    │  ✗      │ #2001 Feature    │          │
│  │ #1002 Support    │  │       │ #2002 Question   │          │
│  └──────────────────┘  │       └──────────────────┘          │
│           │             │                │                    │
│           │             │                │                    │
│  No cross-schema queries allowed         │                    │
│           │             │                │                    │
│           ▼             ▼                ▼                    │
│                                                                │
│  Each tenant's data is in a SEPARATE PostgreSQL schema        │
│  This provides PHYSICAL isolation at the database level       │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

### Benefits of Schema-Per-Tenant

```
✅ SECURITY
   • Physical data separation
   • No risk of cross-tenant data leaks
   • Can't accidentally query wrong tenant's data

✅ PERFORMANCE
   • Smaller indexes per tenant
   • Better query performance
   • No need for tenant_id in every WHERE clause
   • Each tenant has own sequences (no conflicts)

✅ MAINTENANCE
   • Easy backup/restore per tenant
   • Can upgrade one tenant at a time
   • Simple tenant deletion (DROP SCHEMA CASCADE)
   • Clear data boundaries

✅ SCALABILITY
   • Can move schemas to different databases later
   • Easy to implement read replicas per tenant
   • Natural sharding boundary
```

---

## 🎬 Query Flow Example

When a user makes a request:

```
1. USER LOGS IN
─────────────────────────────────────────────────────────────────
   User: admin@acme.com
   Auth: Supabase returns user_id: "user-uuid-1"

2. IDENTIFY TENANT
─────────────────────────────────────────────────────────────────
   Query: SELECT tenant_id, role
          FROM public.user_tenant_mapping
          WHERE user_id = 'user-uuid-1'

   Result: tenant_id = "acme-id", role = "support_manager"

3. GET SCHEMA NAME
─────────────────────────────────────────────────────────────────
   Query: SELECT schema_name
          FROM public.tenants
          WHERE id = 'acme-id'

   Result: schema_name = "tenant_acme"

4. SET SCHEMA CONTEXT
─────────────────────────────────────────────────────────────────
   Execute: SELECT set_tenant_context_schema(
              'acme-id',
              'tenant_acme',
              'user-uuid-1',
              'support_manager'
            );

   Sets: app.current_tenant_id = 'acme-id'
         app.current_schema = 'tenant_acme'
         app.current_user_id = 'user-uuid-1'
         app.current_user_role = 'support_manager'

5. QUERY TENANT DATA
─────────────────────────────────────────────────────────────────
   Application queries:

   SELECT * FROM tickets WHERE status = 'open';

   Actually executes as:

   SELECT * FROM tenant_acme.tickets WHERE status = 'open';

   ✅ Returns only Acme's tickets
   ✗ Cannot access tenant_techcorp.tickets
   ✗ Cannot access tenant_startup.tickets

6. WRITE TENANT DATA
─────────────────────────────────────────────────────────────────
   Application inserts:

   INSERT INTO tickets (subject, description)
   VALUES ('New ticket', 'Help needed');

   Actually executes as:

   INSERT INTO tenant_acme.tickets (subject, description)
   VALUES ('New ticket', 'Help needed');

   ✅ Data goes into Acme's schema only
```

---

## 📋 Summary Table

| Aspect            | Public Schema                                         | Template Schema                               | Tenant Schemas             |
| ----------------- | ----------------------------------------------------- | --------------------------------------------- | -------------------------- |
| **Purpose**       | Global metadata                                       | Master blueprint                              | Actual data                |
| **Tables**        | tenants, user_tenant_mapping, audit_logs, invitations | Business tables (teams, users, tickets, etc.) | Same as template           |
| **Data**          | All tenants' metadata                                 | Seed data only                                | Tenant-specific data       |
| **Access**        | All users/tenants                                     | Read-only                                     | Tenant-specific users only |
| **Quantity**      | 1 (always exists)                                     | 1 (always exists)                             | 1 per tenant               |
| **Modifications** | Admin operations                                      | Only during migrations                        | Normal CRUD operations     |

---

## 🔄 Lifecycle Diagram

```
TENANT LIFECYCLE
═══════════════════════════════════════════════════════════════

┌─────────────┐
│   CREATE    │  1. Admin creates tenant via API
└──────┬──────┘     ↓ create_tenant_with_schema()
       │            • INSERT into public.tenants
       │            • clone_schema('template', 'tenant_xxx')
       ▼            • INSERT into user_tenant_mapping
┌─────────────┐     • INSERT into audit_logs
│  PROVISION  │
└──────┬──────┘  2. Schema cloning happens
       │            • CREATE SCHEMA tenant_xxx
       │            • Clone 7 tables
       ▼            • Copy seed data
┌─────────────┐     • Set permissions
│   ACTIVE    │
└──────┬──────┘  3. Tenant in use
       │            • Users query tenant_xxx.tables
       │            • Data isolated per tenant
       │            • Normal operations
       ▼
┌─────────────┐  4. Suspend/Delete
│  SUSPENDED  │     • Status = 'suspended' (soft)
└──────┬──────┘     • Schema remains intact
       │
       ▼
┌─────────────┐  5. Permanent deletion
│   DELETED   │     • DELETE from public.tenants
└─────────────┘     • DROP SCHEMA tenant_xxx CASCADE
                    • All data removed
```

---

## 🎓 Key Takeaways

1. **Public Schema** = Global control center

   - Stores tenant records
   - Maps users to tenants
   - Tracks all tenants

2. **Template Schema** = Blueprint

   - Master table structure
   - Default seed data
   - Never modified by users

3. **Tenant Schemas** = Data containers

   - One per tenant
   - Completely isolated
   - Identical structure, unique data

4. **Relationships**:

   - `public.tenants.schema_name` → Points to tenant schema
   - `public.user_tenant_mapping` → Links users to tenants
   - Each tenant schema is self-contained

5. **Data Flow**:
   - Auth → Identify user
   - Public schema → Find tenant
   - Set context → Switch to tenant schema
   - Query → Access isolated data

This architecture provides **maximum security**, **performance**, and **flexibility** for multi-tenant SaaS applications! 🚀
