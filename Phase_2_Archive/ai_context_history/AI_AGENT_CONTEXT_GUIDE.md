# 🤖 AI Agent Context Guide - Essential Documentation

**Purpose:** Complete context package for AI agents starting new development tasks  
**Date:** November 30, 2024  
**Status:** ✅ Ready for handoff

---

## 🎯 **QUICK START - Read These First (15 min)**

### **Priority 1: Current State (MUST READ)** 🔥

1. **`CURRENT_DEVELOPMENT_STATUS.md`** (5 min)

   - **Why:** Know where we are now (42% complete, Phase 2 at 85%)
   - **Contains:** Overall progress, completed features, what's working
   - **Key Info:** Authentication 100% done, Schema isolation implemented

2. **`NEXT_STEPS_AND_PRIORITIES.md`** (5 min)

   - **Why:** Know what to do next and why
   - **Contains:** Week-by-week plan, priorities, time estimates
   - **Key Info:** Next task = Complete API layer (Teams, Users, Tickets)

3. **`DOCUMENTATION_CONSISTENCY_AUDIT.md`** (5 min)
   - **Why:** Confirms all docs are accurate (100% verified)
   - **Contains:** Verification that everything is consistent
   - **Key Info:** All code references, features, and claims verified

---

## 📚 **ESSENTIAL CONTEXT - Deep Dive (30 min)**

### **Priority 2: Architecture & Design**

4. **`Doc/TENANT_ARCHITECTURE_VISUAL.md`** (10 min)

   - **Why:** Understand the multi-tenancy architecture
   - **Contains:** Schema isolation, tenant provisioning, data flow
   - **Key Concepts:**
     - PUBLIC schema (metadata)
     - TEMPLATE schema (blueprint)
     - TENANT\_\* schemas (isolated data)

5. **`Doc/AUTH_TENANT_INTEGRATION.md`** (5 min)

   - **Why:** How authentication connects with tenant schemas
   - **Contains:** User-tenant relationships, schema context flow
   - **Key Concepts:** JWT contains schema_name, middleware validation

6. **`TASK_TRACKER_2.1_2.3.md`** (10 min)
   - **Why:** Detailed breakdown of current phase work
   - **Contains:** Task 2.1 (Schema - 100%), Task 2.3 (API - 60%)
   - **Key Info:** What's blocked, what's pending, remaining hours

---

## 🔐 **AUTHENTICATION SYSTEM - Complete Reference (20 min)**

### **Priority 3: Auth Implementation (if working on auth-related features)**

7. **`AUTH_SCHEMA_ISOLATION_COMPLETE.md`** (8 min)

   - **Why:** How authentication integrates with schema isolation
   - **Contains:** Login/register flows, JWT structure, session management
   - **Key Features:** schema_name in JWT, role-based isolation

8. **`AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md`** (7 min)

   - **Why:** All user roles and permissions
   - **Contains:** 4 roles (customer, agent, manager, admin), role hierarchy
   - **Key Features:** System admin bypass, role weights (1-4)

9. **`POST_AUTH_FLOW_COMPLETE.md`** (5 min)
   - **Why:** What happens after successful login/registration
   - **Contains:** State updates, middleware flow, session management
   - **Key Features:** Auto-redirect, session monitoring, schema validation

---

## 🗂️ **RECOMMENDED READING ORDER**

### **For New Development Tasks:**

```
Session 1 (15 min) - Get Current State:
├─ CURRENT_DEVELOPMENT_STATUS.md       (5 min) ← START HERE
├─ NEXT_STEPS_AND_PRIORITIES.md        (5 min)
└─ DOCUMENTATION_CONSISTENCY_AUDIT.md  (5 min)

Session 2 (30 min) - Understand Architecture:
├─ Doc/TENANT_ARCHITECTURE_VISUAL.md   (10 min)
├─ Doc/AUTH_TENANT_INTEGRATION.md      (5 min)
├─ TASK_TRACKER_2.1_2.3.md             (10 min)
└─ Doc/INDEX.md                        (5 min) ← Quick reference

Session 3 (20 min) - Authentication Details (if needed):
├─ AUTH_SCHEMA_ISOLATION_COMPLETE.md   (8 min)
├─ AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md (7 min)
└─ POST_AUTH_FLOW_COMPLETE.md          (5 min)

Session 4 (Variable) - Specific Technical Details:
├─ Relevant migration files in supabase/migrations/
├─ Relevant API routes in apps/admin/app/api/
└─ Relevant UI components in apps/admin/app/
```

---

## 📋 **COMPLETE DOCUMENT CATALOG**

### **Status & Planning Documents**

| Document                             | Purpose                         | Read When             | Time   |
| ------------------------------------ | ------------------------------- | --------------------- | ------ |
| `CURRENT_DEVELOPMENT_STATUS.md`      | Current state, progress metrics | **Always first**      | 5 min  |
| `NEXT_STEPS_AND_PRIORITIES.md`       | Roadmap, priorities, timeline   | **Always second**     | 5 min  |
| `TASK_TRACKER_2.1_2.3.md`            | Detailed task breakdown         | Starting Phase 2 work | 10 min |
| `DOCUMENTATION_CONSISTENCY_AUDIT.md` | Verification all docs accurate  | Before trusting docs  | 5 min  |

### **Architecture Documents**

| Document                            | Purpose                    | Read When          | Time   |
| ----------------------------------- | -------------------------- | ------------------ | ------ |
| `Doc/TENANT_ARCHITECTURE_VISUAL.md` | Multi-tenancy architecture | **Essential**      | 10 min |
| `Doc/TENANT_SCHEMA_DIAGRAM.txt`     | ASCII diagrams             | Quick reference    | 3 min  |
| `Doc/TENANT_QUICK_VISUAL.md`        | Quick overview             | Fast introduction  | 5 min  |
| `Doc/AUTH_TENANT_INTEGRATION.md`    | Auth + tenant integration  | Understanding flow | 5 min  |
| `Doc/INDEX.md`                      | Documentation index        | Finding docs       | 2 min  |

### **Authentication Documents**

| Document                              | Purpose                   | Read When          | Time   |
| ------------------------------------- | ------------------------- | ------------------ | ------ |
| `AUTH_SCHEMA_ISOLATION_COMPLETE.md`   | Auth + schema integration | Working on auth    | 8 min  |
| `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md` | User roles & permissions  | Working on RBAC    | 7 min  |
| `POST_AUTH_FLOW_COMPLETE.md`          | Post-login flow           | Understanding UX   | 5 min  |
| `AUTH_EDGE_CASES_FIXED.md`            | Edge cases & fixes        | Debugging auth     | 10 min |
| `AUTH_UI_PRODUCTION_READY.md`         | UI implementation         | Working on auth UI | 8 min  |

### **System Admin Documents**

| Document                                   | Purpose            | Read When        | Time  |
| ------------------------------------------ | ------------------ | ---------------- | ----- |
| `Doc/SYSTEM_ADMIN_SETUP.md`                | Admin system setup | Working on admin | 5 min |
| `Doc/SYSTEM_ADMIN_TABLE_IMPLEMENTATION.md` | Database schema    | DB work          | 5 min |
| `SYSTEM_ADMIN_STATUS_UPDATE.md`            | Admin progress     | Checking status  | 3 min |

### **Technical Reference Documents**

| Document                          | Purpose             | Read When     | Time  |
| --------------------------------- | ------------------- | ------------- | ----- |
| `scripts/README.md`               | SQL utility scripts | DB operations | 5 min |
| `ADMIN_ROUTES_CONSISTENCY_FIX.md` | Route refactoring   | API work      | 5 min |

---

## 🎯 **TASK-SPECIFIC READING LISTS**

### **Task: Complete API Routes (Teams, Users, Tickets)**

**Must Read:**

1. ✅ `CURRENT_DEVELOPMENT_STATUS.md` - Current state
2. ✅ `NEXT_STEPS_AND_PRIORITIES.md` - Priority 1 details
3. ✅ `TASK_TRACKER_2.1_2.3.md` - API Layer section
4. ✅ `Doc/TENANT_ARCHITECTURE_VISUAL.md` - Schema isolation
5. ✅ `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md` - Role permissions

**Optional:**

- Existing API routes in `apps/admin/app/api/`
- Database schema in `supabase/migrations/20241128000000_complete_reset_and_setup.sql`

**Estimated Reading:** 30 minutes

---

### **Task: Build System Admin UI**

**Must Read:**

1. ✅ `CURRENT_DEVELOPMENT_STATUS.md` - Current state
2. ✅ `NEXT_STEPS_AND_PRIORITIES.md` - Priority 2 details
3. ✅ `Doc/SYSTEM_ADMIN_SETUP.md` - Admin setup
4. ✅ `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md` - Admin privileges
5. ✅ `SYSTEM_ADMIN_STATUS_UPDATE.md` - Backend implementation

**Optional:**

- `apps/admin/app/api/admin/system-admins/route.ts` - Existing API
- Existing admin pages for UI patterns

**Estimated Reading:** 25 minutes

---

### **Task: Enhance Tenant Management UI**

**Must Read:**

1. ✅ `CURRENT_DEVELOPMENT_STATUS.md` - Current state
2. ✅ `NEXT_STEPS_AND_PRIORITIES.md` - Priority 3 details
3. ✅ `Doc/TENANT_ARCHITECTURE_VISUAL.md` - Tenant system
4. ✅ `TASK_TRACKER_2.1_2.3.md` - Tenant provisioning

**Optional:**

- `apps/admin/app/tenants/` - Existing tenant pages
- `apps/admin/app/api/admin/tenants/route.ts` - Tenant API

**Estimated Reading:** 20 minutes

---

### **Task: Build Ticket System UI**

**Must Read:**

1. ✅ `CURRENT_DEVELOPMENT_STATUS.md` - Current state
2. ✅ `NEXT_STEPS_AND_PRIORITIES.md` - Priority 4 details
3. ✅ `Doc/TENANT_ARCHITECTURE_VISUAL.md` - Schema isolation
4. ✅ `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md` - Permissions

**Optional:**

- Tickets API routes (when complete)
- Database schema for tickets table

**Estimated Reading:** 20 minutes

---

## 🚀 **AI AGENT ONBOARDING CHECKLIST**

### **Before Starting Any Task:**

- [ ] Read `CURRENT_DEVELOPMENT_STATUS.md` (5 min)
- [ ] Read `NEXT_STEPS_AND_PRIORITIES.md` (5 min)
- [ ] Read `DOCUMENTATION_CONSISTENCY_AUDIT.md` (5 min)
- [ ] Identify your specific task from priorities
- [ ] Read task-specific documents from list above
- [ ] Review relevant code files mentioned in docs
- [ ] Understand schema isolation concept
- [ ] Understand role-based permissions

**Total Time:** 15-45 minutes depending on task

---

## 💡 **KEY CONCEPTS TO UNDERSTAND**

### **1. Multi-Tenancy Architecture**

**Core Concept:**

- Each tenant has own PostgreSQL schema (`tenant_acmecorp`, etc.)
- `PUBLIC` schema stores metadata (tenants table, user mappings)
- `TEMPLATE` schema is blueprint for tenant schemas
- Schema isolation via `set_tenant_context()` function

**Where to Learn:**

- `Doc/TENANT_ARCHITECTURE_VISUAL.md`
- Lines 68-180 of `supabase/migrations/20241128000007_template_schema.sql`

---

### **2. Schema Isolation**

**Core Concept:**

- JWT contains `schema_name` in `app_metadata`
- Sessions store `schema_name` in database
- Middleware validates `schema_name` on every request
- API routes receive schema context in headers

**Where to Learn:**

- `AUTH_SCHEMA_ISOLATION_COMPLETE.md`
- `apps/admin/middleware.ts` (lines 78-167)
- `apps/admin/app/api/auth/login/route.ts` (lines 190-207)

---

### **3. Role-Based Access Control**

**Core Concept:**

- 4 roles: customer (1), support_agent (2), support_manager (3), system_admin (4)
- Role hierarchy enforced by weight
- System admins bypass tenant restrictions
- Regular users isolated to their tenant

**Where to Learn:**

- `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md`
- `apps/admin/app/api/auth/login/route.ts` (lines 108-109, 213-269)

---

### **4. Session Management**

**Core Concept:**

- Persistent sessions stored in `public.persistent_sessions`
- Sessions include `schema_name` and `tenant_id`
- Session monitoring with expiry warnings
- Automatic token refresh

**Where to Learn:**

- `POST_AUTH_FLOW_COMPLETE.md`
- `apps/admin/app/providers.tsx` (lines 106-125)

---

## 📁 **CODE DIRECTORIES TO EXPLORE**

### **Essential Directories:**

```
HSA/
├── apps/admin/
│   ├── app/
│   │   ├── api/                    ← Backend API routes
│   │   │   ├── auth/              ← Authentication endpoints
│   │   │   └── admin/             ← Admin endpoints
│   │   ├── login/                 ← Auth UI pages
│   │   ├── register/
│   │   ├── dashboard/             ← Main dashboard
│   │   └── providers.tsx          ← Auth context provider
│   ├── middleware.ts              ← Request interceptor (IMPORTANT!)
│   └── lib/
│       ├── api/                   ← API utilities
│       └── security/              ← CSRF, session management
│
├── supabase/migrations/           ← Database schema
│   ├── 20241128000000_complete_reset_and_setup.sql
│   ├── 20241128000007_template_schema.sql
│   ├── 20241128000008_clone_schema_function.sql
│   └── 20241130000000_create_system_admins.sql
│
└── Doc/                           ← Documentation
    └── [All architecture docs]
```

---

## 🔍 **QUICK REFERENCE CARDS**

### **Authentication Flow:**

```
1. User logs in → apps/admin/app/api/auth/login/route.ts
2. Backend validates → Sets schema_name in JWT
3. Frontend updates → apps/admin/app/providers.tsx
4. Middleware validates → apps/admin/middleware.ts
5. Dashboard loads → apps/admin/app/dashboard/page.tsx
```

### **Schema Isolation:**

```
1. Middleware reads JWT → Extracts schema_name
2. Validates against tenant → Checks user access
3. Sets headers → x-tenant-schema, x-tenant-id
4. API routes receive → Use headers for context
5. Database queries → Isolated to tenant schema
```

### **Role Hierarchy:**

```
System Admin (4) → Global access, no restrictions
Support Manager (3) → Manage users, invitations
Support Agent (2) → Handle tickets, support
Customer (1) → Basic access, own data only
```

---

## ✅ **VERIFICATION CHECKLIST**

Before starting development, verify you understand:

### **Architecture:**

- [ ] Multi-tenancy with schema-per-tenant
- [ ] PUBLIC, TEMPLATE, TENANT\_\* schema pattern
- [ ] Schema cloning process
- [ ] Tenant provisioning flow

### **Authentication:**

- [ ] JWT structure (includes schema_name)
- [ ] Session management (persistent_sessions table)
- [ ] Middleware validation process
- [ ] Role-based access control

### **Current State:**

- [ ] Phase 2 at 85% complete
- [ ] Authentication 100% done
- [ ] API layer 60% done (Teams, Users, Tickets pending)
- [ ] System admin backend done, UI pending

### **Next Tasks:**

- [ ] Know Priority 1: Complete API routes
- [ ] Know Priority 2: Build System Admin UI
- [ ] Know Priority 3: Enhance Tenant UI
- [ ] Understand time estimates

---

## 🎓 **LEARNING PATH FOR NEW AI AGENTS**

### **Session 1: Orientation (20 min)**

```
1. Read CURRENT_DEVELOPMENT_STATUS.md
2. Read NEXT_STEPS_AND_PRIORITIES.md
3. Scan DOCUMENTATION_CONSISTENCY_AUDIT.md
4. Review Doc/INDEX.md for navigation
```

**Goal:** Know where we are and what's next

### **Session 2: Core Architecture (30 min)**

```
1. Read TENANT_ARCHITECTURE_VISUAL.md carefully
2. Review relevant migration files
3. Understand schema isolation concept
4. Look at middleware.ts for enforcement
```

**Goal:** Understand the foundation

### **Session 3: Authentication (20 min)**

```
1. Read AUTH_SCHEMA_ISOLATION_COMPLETE.md
2. Read AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md
3. Review login/register API routes
4. Understand role hierarchy
```

**Goal:** Know how auth works

### **Session 4: Task Preparation (20 min)**

```
1. Read task-specific documents
2. Review relevant existing code
3. Understand requirements
4. Plan approach
```

**Goal:** Ready to code

**Total Onboarding:** ~90 minutes for complete context

---

## 📞 **WHERE TO FIND ANSWERS**

### **"How does multi-tenancy work?"**

→ `Doc/TENANT_ARCHITECTURE_VISUAL.md`

### **"How does authentication work?"**

→ `AUTH_SCHEMA_ISOLATION_COMPLETE.md`

### **"What are the user roles?"**

→ `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md`

### **"What happens after login?"**

→ `POST_AUTH_FLOW_COMPLETE.md`

### **"What should I work on next?"**

→ `NEXT_STEPS_AND_PRIORITIES.md`

### **"What's the current status?"**

→ `CURRENT_DEVELOPMENT_STATUS.md`

### **"Are the docs accurate?"**

→ `DOCUMENTATION_CONSISTENCY_AUDIT.md` (100% verified!)

### **"How do I create a tenant?"**

→ `scripts/README.md` + `scripts/create_tenant.sql`

### **"How do I verify everything?"**

→ `scripts/verify_tenant_schema.sql`

---

## 🎯 **SUMMARY: MINIMUM REQUIRED READING**

### **For ANY Task (Must Read - 15 min):**

1. `CURRENT_DEVELOPMENT_STATUS.md`
2. `NEXT_STEPS_AND_PRIORITIES.md`
3. `DOCUMENTATION_CONSISTENCY_AUDIT.md`

### **For Backend Tasks (Add 20 min):**

4. `Doc/TENANT_ARCHITECTURE_VISUAL.md`
5. `TASK_TRACKER_2.1_2.3.md`

### **For Auth-Related Tasks (Add 20 min):**

6. `AUTH_SCHEMA_ISOLATION_COMPLETE.md`
7. `AUTH_ROLES_SYSTEM_ADMIN_COMPLETE.md`

### **For UI Tasks (Add 15 min):**

8. `POST_AUTH_FLOW_COMPLETE.md`
9. Relevant existing UI pages

---

## 🚀 **READY TO START?**

**Minimum Time Investment:** 15 minutes  
**Recommended Time Investment:** 45 minutes  
**Complete Context Time:** 90 minutes

**After reading this guide + required docs, you'll have:**

- ✅ Complete understanding of current state
- ✅ Clear picture of architecture
- ✅ Knowledge of what's done and what's next
- ✅ Context to start coding immediately
- ✅ References for deep dives when needed

---

**Created:** November 30, 2024  
**Status:** ✅ Ready for AI agent onboarding  
**Verification:** All referenced docs exist and are accurate (100% verified)
