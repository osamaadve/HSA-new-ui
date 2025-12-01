# 🔐 System Admin Setup Guide

## Overview

System Admins are special users who can access the platform without tenant association. They manage the entire multi-tenant system, not individual tenants.

---

## 🎯 System Admin vs Tenant Users

| Aspect                 | System Admin                              | Tenant User                         |
| ---------------------- | ----------------------------------------- | ----------------------------------- |
| **Tenant Association** | ❌ Not required                           | ✅ Required                         |
| **Login Requirement**  | Email + Password only                     | Email + Password + Tenant mapping   |
| **Access Level**       | Platform-wide                             | Single tenant                       |
| **Purpose**            | Manage platform, tenants, system settings | Manage tickets, users within tenant |
| **Database Schema**    | No schema context required                | Requires tenant schema context      |

---

## 📝 Creating a System Admin User

### **Method 1: Using Supabase Admin Panel (Recommended)**

1. **Go to Supabase Dashboard**

   - Navigate to Authentication → Users
   - Click "Add User"

2. **Create User**

   ```
   Email: admin@yourdomain.com
   Password: [Strong Password]
   Auto Confirm User: ✅ Enabled
   ```

3. **Set User Metadata**
   After creating the user, edit their profile and add to `user_metadata`:
   ```json
   {
     "name": "System Administrator",
     "role": "system_admin"
   }
   ```

### **Method 2: Using Supabase Admin API**

```typescript
// In your admin script or backend
const { data, error } = await supabaseAdmin.auth.admin.createUser({
  email: "admin@yourdomain.com",
  password: "SecurePassword123!",
  email_confirm: true,
  user_metadata: {
    name: "System Administrator",
    role: "system_admin",
  },
  app_metadata: {
    role: "system_admin",
    is_system_admin: true,
  },
});
```

### **Method 3: Using SQL (Direct Database)**

```sql
-- Create auth user first via Supabase Auth
-- Then update metadata

-- Get the user ID
SELECT id, email FROM auth.users WHERE email = 'admin@yourdomain.com';

-- Update user metadata (replace USER_ID with actual ID)
UPDATE auth.users
SET
  raw_user_meta_data = jsonb_set(
    COALESCE(raw_user_meta_data, '{}'::jsonb),
    '{role}',
    '"system_admin"'
  ),
  raw_app_meta_data = jsonb_set(
    COALESCE(raw_app_meta_data, '{}'::jsonb),
    '{role}',
    '"system_admin"'
  )
WHERE id = 'USER_ID';
```

---

## ✅ Verification

### **1. Check User Metadata**

In Supabase Dashboard → Authentication → Users → Select User:

```json
// user_metadata should have:
{
  "name": "System Administrator",
  "role": "system_admin"
}

// app_metadata should have:
{
  "role": "system_admin",
  "is_system_admin": true
}
```

### **2. Test Login**

1. Go to your login page: `http://localhost:3000/login`
2. Enter system admin credentials
3. Should successfully log in **without** tenant selection
4. Check browser console for login response:

```json
{
  "success": true,
  "user": {
    "id": "...",
    "email": "admin@yourdomain.com",
    "role": "system_admin",
    "tenant_id": null,
    "is_system_admin": true
  },
  "message": "System admin login successful"
}
```

---

## 🔒 Auth Implementation Details

### **Login Flow for System Admins**

```typescript
// From: apps/admin/app/api/auth/login/route.ts

// 1. Check if user is system admin
const isSystemAdmin = user.user_metadata?.role === 'system_admin' ||
                     user.app_metadata?.role === 'system_admin'

// 2. Get tenant context (optional for system admins)
let tenantId = user.user_metadata?.tenant_id
if (!tenantId && !isSystemAdmin) {
  // Fetch tenant mapping - ONLY for regular users
  // System admins skip this check
}

// 3. Allow login without tenant for system admins
if (!tenantId && !isSystemAdmin) {
  return 403 // Only block non-system-admin users without tenant
}

// 4. Create session (skip tenant-specific session for system admins)
if (tenantId) {
  await supabase.rpc('create_persistent_session', { ... })
}
```

### **Key Features**

✅ **Bypass tenant association check** - Lines 92-94, 115-121  
✅ **Skip tenant-specific session creation** - Lines 126-144  
✅ **Special audit log action** - `SYSTEM_ADMIN_LOGIN` vs `USER_LOGIN`  
✅ **Return system admin flag** - `is_system_admin: true` in response

---

## 🛡️ Security Considerations

### **Important Notes**

1. **Limited System Admins**

   - Create only 1-2 system admin accounts
   - Use strong passwords + 2FA (when available)
   - Regularly audit system admin access

2. **Separation of Concerns**

   - System admins manage platform
   - Tenant admins manage their tenants
   - Don't mix roles

3. **Audit Trail**

   - All system admin logins are logged as `SYSTEM_ADMIN_LOGIN`
   - Separate from regular user logins
   - Monitor for unusual activity

4. **Access Control**
   - System admins have `role: 'system_admin'`
   - Check this role for platform-wide operations
   - Use role hierarchy: `system_admin` (4) > `support_manager` (3)

---

## 🎨 UI/UX Considerations

### **Dashboard Access**

System admins should see:

- ✅ All tenants list
- ✅ Platform-wide analytics
- ✅ System settings
- ✅ User management across tenants
- ❌ No single-tenant context (unless they switch)

### **Tenant Switching**

System admins can optionally:

1. View all tenants
2. "Switch to tenant" for support
3. Operate within tenant context temporarily
4. Return to system-wide view

---

## 📊 Role Hierarchy

```
system_admin (4)         ← Platform-wide access, no tenant required
   ↓
support_manager (3)      ← Tenant-level management
   ↓
support_agent (2)        ← Ticket handling
   ↓
customer (1)             ← End users
```

---

## 🚀 Quick Start Script

Create this file: `scripts/create-system-admin.ts`

```typescript
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function createSystemAdmin(
  email: string,
  password: string,
  name: string
) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      name,
      role: "system_admin",
    },
    app_metadata: {
      role: "system_admin",
      is_system_admin: true,
    },
  });

  if (error) {
    console.error("❌ Error creating system admin:", error);
    return;
  }

  console.log("✅ System admin created successfully!");
  console.log("📧 Email:", data.user.email);
  console.log("🆔 User ID:", data.user.id);
  console.log("👤 Name:", name);
  console.log("🔐 Role: system_admin");
}

// Usage
createSystemAdmin(
  "admin@yourdomain.com",
  "SecurePassword123!",
  "System Administrator"
);
```

Run it:

```bash
cd apps/admin
npx tsx ../../scripts/create-system-admin.ts
```

---

## 📚 Related Documentation

- **[AUTH_TENANT_INTEGRATION.md](./AUTH_TENANT_INTEGRATION.md)** - Full auth system architecture
- **[TENANT_ARCHITECTURE_VISUAL.md](./TENANT_ARCHITECTURE_VISUAL.md)** - Multi-tenant design
- **Login API**: `apps/admin/app/api/auth/login/route.ts`
- **Auth Helper**: `apps/admin/lib/auth.ts`

---

## ✅ Checklist

- [ ] System admin user created in Supabase
- [ ] `user_metadata.role` set to `system_admin`
- [ ] `app_metadata.role` set to `system_admin`
- [ ] Login tested successfully
- [ ] No tenant association error
- [ ] Audit log shows `SYSTEM_ADMIN_LOGIN`
- [ ] Strong password used
- [ ] Email confirmed

---

## 📋 Implementation Checklist

After running the migration, complete these steps:

- [ ] Apply migration: `supabase db reset` or `supabase db push`
- [ ] Verify tables created: `system_admins`, `system_admin_activity`
- [ ] Verify functions exist: `create_system_admin`, `list_system_admins`, etc.
- [ ] Create first super admin using script
- [ ] Test login flow
- [ ] Verify session creation
- [ ] Check audit logs
- [ ] Review API endpoints

---

**Related Documentation:**

- **[SYSTEM_ADMIN_TABLE_IMPLEMENTATION.md](./SYSTEM_ADMIN_TABLE_IMPLEMENTATION.md)** - Full technical details

**Last Updated:** November 30, 2024  
**Version:** 2.0
