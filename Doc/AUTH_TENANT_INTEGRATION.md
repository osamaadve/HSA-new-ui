# 🔐 Auth System & Tenant Schema Integration

Complete guide to how authentication and tenant isolation work together in the HSA system.

---

## 🎯 System Overview

The HSA system uses **Supabase Auth** for authentication combined with **PostgreSQL schema isolation** for tenant data separation.

```
┌─────────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION FLOW                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. User Login        2. Get Tenant        3. Set Context        │
│     ↓                    ↓                     ↓                 │
│  Supabase Auth  →  user_tenant_mapping  →  Schema Switch        │
│  (auth.users)      (PUBLIC schema)        (tenant_xxx schema)    │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

---

## 🔑 Authentication Architecture

### **Layer 1: Supabase Auth (Global)**

```
┌─────────────────────────────────────────────────────────────┐
│  SUPABASE AUTH                                               │
│  (auth.users - Managed by Supabase)                          │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  User Record:                                                │
│  ├─ id: UUID (auth user ID)                                  │
│  ├─ email: "user@example.com"                                │
│  ├─ password: (hashed)                                        │
│  ├─ email_confirmed: true                                     │
│  └─ app_metadata: {                                           │
│       tenant_id: "tenant-uuid"        ← Current tenant        │
│       tenant_name: "Acme Corp"                                │
│       schema_name: "tenant_acme"      ← Current schema        │
│       tenant_role: "support_manager"                          │
│       subscription_tier: "professional"                       │
│    }                                                          │
│                                                               │
│  ✅ Handles: Login, sessions, JWT tokens                     │
│  ✅ Scope: Cross-tenant (one auth user, multiple tenants)    │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

### **Layer 2: Tenant Mapping (PUBLIC Schema)**

```
┌─────────────────────────────────────────────────────────────┐
│  PUBLIC.user_tenant_mapping                                  │
│  (Links auth users to tenants with roles)                    │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  user_id: UUID (FK → auth.users.id)                          │
│  tenant_id: UUID (FK → public.tenants.id)                    │
│  role: "support_manager"                                      │
│  is_active: true                                              │
│  joined_at: timestamp                                         │
│                                                               │
│  Example Records:                                             │
│  ┌────────────────────────────────────────────────────┐      │
│  │ user_id: "abc-123"  tenant_id: "acme-id"          │      │
│  │ role: "support_manager"  is_active: true           │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ user_id: "abc-123"  tenant_id: "techcorp-id"      │      │
│  │ role: "support_agent"  is_active: true             │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ✅ Allows: One user → Multiple tenants                      │
│  ✅ Allows: Different roles per tenant                        │
│  ✅ Scope: Cross-tenant access control                        │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

### **Layer 3: Tenant Schema Users (Isolated)**

```
┌─────────────────────────────────────────────────────────────┐
│  TENANT_ACME.users                                           │
│  (Tenant-specific user data)                                 │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  id: UUID (PK)                                                │
│  auth_user_id: UUID ← Links to auth.users.id                 │
│  email: "user@example.com"                                    │
│  full_name: "John Smith"                                      │
│  role: "support_manager"                                      │
│  team_id: UUID (FK → tenant_acme.teams)                       │
│  avatar_url: "..."                                            │
│  is_active: true                                              │
│                                                               │
│  ✅ Contains: Tenant-specific user profile data              │
│  ✅ Isolated: Cannot see other tenants' user data            │
│  ✅ Linked: via auth_user_id to global auth                  │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

---

## 🔄 Complete Login Flow

```
┌─────────────────────────────────────────────────────────────────┐
│  STEP 1: USER SUBMITS LOGIN                                     │
└─────────────────────────────────────────────────────────────────┘
                            │
      POST /api/auth/login  │
      { email, password }   │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 2: AUTHENTICATE WITH SUPABASE                              │
├─────────────────────────────────────────────────────────────────┤
│  supabase.auth.signInWithPassword()                             │
│  ✓ Validates credentials                                         │
│  ✓ Creates JWT session                                           │
│  ✓ Returns: { session, user }                                    │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 3: LOOKUP TENANT MAPPING                                   │
├─────────────────────────────────────────────────────────────────┤
│  SELECT tenant_id, role                                          │
│  FROM public.user_tenant_mapping                                 │
│  WHERE user_id = 'abc-123'                                       │
│    AND is_active = true                                          │
│                                                                   │
│  Returns: { tenant_id: "acme-id", role: "support_manager" }     │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 4: GET TENANT DETAILS                                      │
├─────────────────────────────────────────────────────────────────┤
│  SELECT id, name, schema_name, status                            │
│  FROM public.tenants                                             │
│  WHERE id = 'acme-id'                                            │
│                                                                   │
│  Returns: { id, name: "Acme Corp", schema_name: "tenant_acme" } │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 5: UPDATE JWT WITH TENANT CONTEXT                          │
├─────────────────────────────────────────────────────────────────┤
│  supabase.auth.admin.updateUserById(userId, {                   │
│    app_metadata: {                                               │
│      tenant_id: "acme-id",                                       │
│      tenant_name: "Acme Corp",                                   │
│      schema_name: "tenant_acme",                                 │
│      tenant_role: "support_manager"                              │
│    }                                                             │
│  })                                                              │
│                                                                   │
│  ✓ JWT now contains tenant context                              │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 6: SET DATABASE SCHEMA CONTEXT                             │
├─────────────────────────────────────────────────────────────────┤
│  CALL set_tenant_context_schema(                                │
│    tenant_id: "acme-id",                                         │
│    schema_name: "tenant_acme",                                   │
│    user_id: "abc-123",                                           │
│    user_role: "support_manager"                                  │
│  )                                                               │
│                                                                   │
│  This sets PostgreSQL session variables:                         │
│  • app.current_tenant_id = "acme-id"                            │
│  • app.current_schema = "tenant_acme"                           │
│  • app.current_user_id = "abc-123"                              │
│  • app.current_user_role = "support_manager"                    │
│                                                                   │
│  ✓ All queries now scoped to tenant_acme schema                 │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 7: CREATE PERSISTENT SESSION                               │
├─────────────────────────────────────────────────────────────────┤
│  INSERT INTO public.sessions (                                   │
│    session_id: "session-token",                                  │
│    user_id: "abc-123",                                           │
│    tenant_id: "acme-id",                                         │
│    expires_at: NOW() + 24 hours,                                 │
│    device_info: { userAgent, ... },                              │
│    ip_address: "192.168.1.1"                                     │
│  )                                                               │
│                                                                   │
│  ✓ Session tracked for security                                 │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 8: RETURN SUCCESS TO CLIENT                                │
├─────────────────────────────────────────────────────────────────┤
│  {                                                               │
│    success: true,                                                │
│    session: { access_token, refresh_token },                     │
│    user: { id, email, name, role },                              │
│    tenant: { id, name, schema_name }                             │
│  }                                                               │
│                                                                   │
│  ✅ Client stores JWT token                                      │
│  ✅ Subsequent requests include tenant context                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📝 Registration Flow (Invitation-Based)

```
┌─────────────────────────────────────────────────────────────────┐
│  STEP 1: ADMIN CREATES INVITATION                                │
├─────────────────────────────────────────────────────────────────┤
│  INSERT INTO public.invitations (                                │
│    tenant_id: "acme-id",                                         │
│    email: "newuser@example.com",                                 │
│    role: "support_agent",                                        │
│    token: "secure-random-token",                                 │
│    expires_at: NOW() + 7 days                                    │
│  )                                                               │
│                                                                   │
│  ✅ Invitation created in PUBLIC schema                          │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 2: USER RECEIVES EMAIL WITH LINK                           │
├─────────────────────────────────────────────────────────────────┤
│  https://app.hsa.com/register?code=secure-random-token          │
│                         &email=newuser@example.com               │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 3: VALIDATE INVITATION CODE                                │
├─────────────────────────────────────────────────────────────────┤
│  GET /api/auth/register/validate-invitation                      │
│    ?code=secure-random-token                                     │
│    &email=newuser@example.com                                    │
│                                                                   │
│  Checks:                                                         │
│  ✓ Token exists and not used                                    │
│  ✓ Not expired                                                   │
│  ✓ Email matches                                                 │
│  ✓ Tenant is active                                              │
│                                                                   │
│  Returns: { valid: true, tenant: {...}, role: "..." }           │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 4: USER SUBMITS REGISTRATION                               │
├─────────────────────────────────────────────────────────────────┤
│  POST /api/auth/register                                         │
│  {                                                               │
│    invitationCode: "secure-random-token",                        │
│    email: "newuser@example.com",                                 │
│    password: "secure-password",                                  │
│    name: "New User"                                              │
│  }                                                               │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 5: CREATE AUTH USER                                        │
├─────────────────────────────────────────────────────────────────┤
│  supabase.auth.admin.createUser({                               │
│    email: "newuser@example.com",                                 │
│    password: "secure-password",                                  │
│    email_confirm: true,  ← Auto-confirm for invited users       │
│    user_metadata: {                                              │
│      name: "New User",                                           │
│      invited_to_tenant: "acme-id"                                │
│    }                                                             │
│  })                                                              │
│                                                                   │
│  Returns: { user: { id: "new-user-id", ... } }                  │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 6: CREATE USER-TENANT MAPPING                              │
├─────────────────────────────────────────────────────────────────┤
│  INSERT INTO public.user_tenant_mapping (                        │
│    user_id: "new-user-id",                                       │
│    tenant_id: "acme-id",                                         │
│    role: "support_agent",                                        │
│    is_active: true,                                              │
│    joined_at: NOW()                                              │
│  )                                                               │
│                                                                   │
│  ✅ User now linked to tenant in PUBLIC schema                   │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 7: CREATE USER IN TENANT SCHEMA                            │
├─────────────────────────────────────────────────────────────────┤
│  -- Switch to tenant_acme schema                                 │
│  SET search_path TO tenant_acme;                                 │
│                                                                   │
│  INSERT INTO tenant_acme.users (                                 │
│    id: UUID,                                                     │
│    auth_user_id: "new-user-id",  ← Link to auth.users          │
│    email: "newuser@example.com",                                 │
│    full_name: "New User",                                        │
│    role: "support_agent",                                        │
│    is_active: true                                               │
│  )                                                               │
│                                                                   │
│  ✅ User profile created in TENANT schema                        │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 8: MARK INVITATION AS USED                                 │
├─────────────────────────────────────────────────────────────────┤
│  UPDATE public.invitations                                       │
│  SET status = 'accepted',                                        │
│      used_at = NOW(),                                            │
│      used_by = "new-user-id"                                     │
│  WHERE token = "secure-random-token"                             │
│                                                                   │
│  ✅ Invitation cannot be reused                                  │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 9: AUTO-LOGIN & REDIRECT                                   │
├─────────────────────────────────────────────────────────────────┤
│  • Create session                                                │
│  • Set tenant context                                            │
│  • Redirect to /dashboard                                        │
│                                                                   │
│  ✅ User immediately logged in                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔀 Multi-Tenant User Access

Users can belong to **multiple tenants** with **different roles**.

```
┌─────────────────────────────────────────────────────────────────┐
│  USER: john@example.com (auth.users.id = "abc-123")             │
└─────────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┴───────────────────┐
        │                                       │
        ▼                                       ▼
┌──────────────────────┐              ┌──────────────────────┐
│ TENANT: Acme Corp    │              │ TENANT: TechCorp     │
├──────────────────────┤              ├──────────────────────┤
│ tenant_id: acme-id   │              │ tenant_id: tech-id   │
│ schema: tenant_acme  │              │ schema: tenant_tech  │
│ role: support_manager│              │ role: support_agent  │
│ is_active: true      │              │ is_active: true      │
└──────────────────────┘              └──────────────────────┘
        │                                       │
        ▼                                       ▼
┌──────────────────────┐              ┌──────────────────────┐
│ tenant_acme.users    │              │ tenant_tech.users    │
├──────────────────────┤              ├──────────────────────┤
│ auth_user_id: abc123 │              │ auth_user_id: abc123 │
│ role: support_manager│              │ role: support_agent  │
│ team_id: sales-team  │              │ team_id: dev-team    │
│ avatar_url: photo1   │              │ avatar_url: photo2   │
└──────────────────────┘              └──────────────────────┘
```

### Switching Tenants

```
POST /api/auth/switch-tenant
{
  "tenantId": "tech-id"
}

Process:
1. Verify user has access to "tech-id"
2. Update JWT app_metadata with new tenant info
3. Call set_tenant_context_schema("tech-id", "tenant_tech", ...)
4. Return new tenant context
5. Client refreshes JWT token
6. All subsequent requests use tenant_tech schema

✅ User seamlessly switches between tenant contexts
```

---

## 🛡️ Security Model

### **3-Layer Security**

```
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 1: AUTHENTICATION (Supabase Auth)                        │
├─────────────────────────────────────────────────────────────────┤
│  • Password hashing (bcrypt)                                     │
│  • JWT tokens (signed & encrypted)                               │
│  • Session management                                            │
│  • Email verification                                            │
│  • Password reset                                                │
│  • Rate limiting (5 attempts / 15 min)                           │
│  • Account lockout                                               │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 2: AUTHORIZATION (user_tenant_mapping)                   │
├─────────────────────────────────────────────────────────────────┤
│  • Tenant access control                                         │
│  • Role-based permissions                                        │
│  • Multi-tenant membership                                       │
│  • Active/inactive status                                        │
│  • Invitation validation                                         │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│  LAYER 3: DATA ISOLATION (Schema separation)                    │
├─────────────────────────────────────────────────────────────────┤
│  • Physical schema isolation                                     │
│  • PostgreSQL search_path switching                              │
│  • Session-based context                                         │
│  • Cannot query other tenants' schemas                           │
│  • Foreign keys within same schema only                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## ✅ Consistency with Tenant Schema Approach

### **Perfectly Aligned! ✓**

| Aspect               | Auth Implementation               | Schema Approach             | Consistency   |
| -------------------- | --------------------------------- | --------------------------- | ------------- |
| **User Storage**     | `auth.users` (global)             | Links via `auth_user_id`    | ✅ Consistent |
| **Tenant Mapping**   | `public.user_tenant_mapping`      | Maps users to tenants       | ✅ Consistent |
| **Schema Isolation** | Context set per session           | One schema per tenant       | ✅ Consistent |
| **Multi-tenancy**    | Users can access multiple tenants | Supported via mapping       | ✅ Consistent |
| **Role Management**  | Roles per tenant in mapping       | Roles in tenant schema      | ✅ Consistent |
| **Data Isolation**   | Schema switching via RPC          | PostgreSQL schema isolation | ✅ Consistent |

### **Key Strengths**

1. **Single Source of Auth**: Supabase `auth.users` manages all authentication
2. **Flexible Mapping**: Users can belong to multiple tenants with different roles
3. **Physical Isolation**: Each tenant's data in separate PostgreSQL schema
4. **Seamless Switching**: Users can switch between tenants without re-login
5. **Audit Trail**: All access logged in `public.audit_logs`

---

## 📊 Data Flow Diagram

```
USER LOGIN
    │
    ├──→ Supabase Auth validates credentials
    │    └──→ Returns JWT with user ID
    │
    ├──→ Lookup user_tenant_mapping in PUBLIC
    │    └──→ Get tenant_id, role
    │
    ├──→ Lookup tenants in PUBLIC
    │    └──→ Get schema_name
    │
    ├──→ Update JWT app_metadata
    │    └──→ Add tenant context to JWT
    │
    └──→ Set database context
         └──→ Switch to tenant schema


SUBSEQUENT API REQUESTS
    │
    ├──→ Extract JWT from Authorization header
    │    └──→ Get user ID, tenant ID from JWT
    │
    ├──→ Validate tenant context
    │    └──→ Check user still has access
    │
    ├──→ Set schema context
    │    └──→ Switch to tenant_xxx schema
    │
    └──→ Execute query
         └──→ Data isolated to tenant schema
```

---

## 🎓 Summary

### **The Integration is SOLID! ✅**

1. **Auth Layer (Supabase)**: Handles login, JWT, sessions globally
2. **Mapping Layer (PUBLIC)**: Links users to tenants with roles
3. **Data Layer (Tenant Schemas)**: Isolated data per tenant
4. **Context Switching**: Seamless schema switching per request
5. **Security**: Triple-layer protection (auth + authorization + isolation)

### **Benefits**

- ✅ **Secure**: Physical data separation
- ✅ **Flexible**: Multi-tenant user access
- ✅ **Scalable**: Each tenant isolated
- ✅ **Auditable**: All actions logged
- ✅ **Maintainable**: Clear separation of concerns

### **No Inconsistencies Found!**

The auth system is **perfectly aligned** with the tenant schema approach. Every aspect works together harmoniously! 🎉

---

## 📚 Related Documentation

- [TENANT_ARCHITECTURE_VISUAL.md](./TENANT_ARCHITECTURE_VISUAL.md) - Schema isolation details
- [TENANT_QUICK_VISUAL.md](./TENANT_QUICK_VISUAL.md) - Quick overview
- `scripts/` - Tenant management SQL scripts
