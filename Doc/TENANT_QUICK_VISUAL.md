# 🎯 Tenant Architecture - Quick Visual Summary

## The Three-Schema Pattern

```
┏━━━━━━━━━━━━━━━━━━━━━┓
┃   PUBLIC SCHEMA     ┃  ← WHO: All tenant metadata
┃   (Metadata Store)  ┃  ← WHAT: Tenants table, user mappings
┗━━━━━━━━━━━━━━━━━━━━━┛  ← WHY: Single source of truth
          ┃
          ┃ References
          ┃
          ▼
┏━━━━━━━━━━━━━━━━━━━━━┓
┃  TEMPLATE SCHEMA    ┃  ← WHO: Master blueprint
┃  (Master Copy)      ┃  ← WHAT: 7 business tables + seed data
┗━━━━━━━━━━━━━━━━━━━━━┛  ← WHY: Single source to clone from
          ┃
          ┃ Clone via clone_schema()
          ┃
          ▼
┏━━━━━━━━━━━━━━━━━━━━━┓
┃  TENANT SCHEMAS     ┃  ← WHO: Each customer/organization
┃  (Isolated Data)    ┃  ← WHAT: Tenant-specific data
┗━━━━━━━━━━━━━━━━━━━━━┛  ← WHY: Physical isolation & security
```

---

## Simple Connection Map

```
PUBLIC SCHEMA                 TENANT SCHEMAS
─────────────                 ──────────────

tenants table:
┌─────────────────┐
│ ID: acme-id     │──────────────────┐
│ Name: Acme Corp │                  │
│ Schema: ────────┼──┐               │
│  tenant_acme    │  │               │
└─────────────────┘  │               │
                     │               │
┌─────────────────┐  │               │
│ ID: tech-id     │──┼───────┐       │
│ Name: TechCorp  │  │       │       │
│ Schema: ────────┼──┼──┐    │       │
│  tenant_techcorp│  │  │    │       │
└─────────────────┘  │  │    │       │
                     │  │    │       │
     Points to →     ▼  ▼    ▼       ▼

              tenant_acme     tenant_techcorp
              ─────────────   ───────────────
              • teams         • teams
              • users         • users
              • tickets       • tickets
              • priorities    • priorities
              • categories    • categories
              • messages      • messages
              • attachments   • attachments
```

---

## Data Isolation Visualization

```
┌───────────────────────────────────────────────────┐
│             COMPLETELY ISOLATED                   │
├───────────────────────────────────────────────────┤
│                                                   │
│  tenant_acme          tenant_techcorp             │
│  ╔═══════════╗        ╔═══════════╗              │
│  ║ Ticket #1 ║   ✗    ║ Ticket #1 ║              │
│  ║ Ticket #2 ║   │    ║ Ticket #2 ║              │
│  ╚═══════════╝   │    ╚═══════════╝              │
│                  │                                │
│     Different schemas = Cannot access each other  │
│     No risk of data leakage                       │
│                                                   │
└───────────────────────────────────────────────────┘
```

---

## What Happens When You Create a Tenant

```
Step 1: Call create_tenant_with_schema()
        ↓
Step 2: Creates record in public.tenants
        ↓
Step 3: Clones template → tenant_xxx
        ├── Copies 7 tables
        ├── Copies indexes
        ├── Copies constraints
        ├── Copies seed data
        └── Sets permissions
        ↓
Step 4: Links owner to tenant
        ↓
Step 5: ✅ DONE - Tenant ready!
```

---

## Tables in Each Schema

### PUBLIC (Shared)

- ✅ `tenants` - All tenant records
- ✅ `user_tenant_mapping` - User access
- ✅ `audit_logs` - Activity tracking
- ✅ `invitations` - Pending invites

### TEMPLATE (Blueprint)

- 📋 `teams` - Empty
- 👤 `users` - Empty
- 🎫 `tickets` - Empty
- ⚡ `ticket_priorities` - **4 defaults**
- 🏷️ `ticket_categories` - **3 defaults**
- 💬 `ticket_messages` - Empty
- 📎 `attachments` - Empty

### TENANT\_\* (Each Tenant)

- Same structure as TEMPLATE
- Contains actual data
- Isolated from other tenants

---

## One-Minute Summary

**🎯 Goal:** Separate data for each customer

**📂 How:**

1. **PUBLIC schema** = List of all tenants
2. **TEMPLATE schema** = Blueprint to copy
3. **TENANT schemas** = One per customer with their data

**🔒 Security:** Physical separation = No data leaks

**⚡ Performance:** Smaller tables = Faster queries

**🛠️ Maintenance:** Easy backup/restore/delete per tenant

---

## Color-Coded Example

```
🔵 PUBLIC.tenants
   ├─ Acme Corp → points to → 🟢 tenant_acme
   ├─ TechCorp  → points to → 🟡 tenant_techcorp
   └─ StartupCo → points to → 🟣 tenant_startup

🔴 TEMPLATE
   └─ Master structure (never changes)

🟢 tenant_acme (Acme's data)
   └─ 100 tickets, 10 users, 3 teams

🟡 tenant_techcorp (TechCorp's data)
   └─ 250 tickets, 25 users, 5 teams

🟣 tenant_startup (StartupCo's data)
   └─ 20 tickets, 5 users, 1 team
```

**Key Point:** Each color = Isolated universe of data! 🚀

---

## Common Questions

**Q: Where is tenant metadata stored?**  
A: In `public.tenants` table

**Q: Where is tenant data stored?**  
A: In `tenant_{subdomain}` schema

**Q: Can tenants access each other's data?**  
A: No! Physically separated schemas

**Q: How do we know which schema to query?**  
A: Look up `schema_name` from `public.tenants`

**Q: What gets cloned?**  
A: All 7 tables + indexes + constraints + seed data

**Q: How many tables per tenant?**  
A: 7 business tables (same as template)

---

## The Magic Function

```sql
SELECT create_tenant_with_schema(
    'Company Name',    -- Shows in UI
    'subdomain',       -- Creates tenant_subdomain schema
    owner_uuid,        -- Owner user ID
    'email',          -- Owner email
    'Owner Name',     -- Owner full name
    'professional'    -- Subscription tier
);
```

**Result:** Fully provisioned tenant in seconds! ⚡

---

## Files to Check

1. **Migration:** `20241128000007_template_schema.sql` - Template creation
2. **Migration:** `20241128000008_clone_schema_function.sql` - Clone function
3. **Migration:** `20241128000009_update_tenant_provisioning.sql` - Provisioning
4. **Script:** `scripts/create_tenant.sql` - Create new tenant
5. **Script:** `scripts/verify_tenant_schema.sql` - Verify tenant

---

## Remember

✅ ONE public.tenants record → ONE tenant schema  
✅ Each tenant schema = Complete isolation  
✅ Template schema = Never modified by users  
✅ Schema name format = `tenant_{subdomain}`  
✅ Physical separation = Maximum security

🎉 **That's the architecture!** 🎉
