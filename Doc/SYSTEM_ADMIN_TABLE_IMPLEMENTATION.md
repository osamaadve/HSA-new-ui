# 🔐 System Admin Table - Complete Implementation

## Overview

This document details the complete implementation of the `public.system_admins` table and related infrastructure for managing platform administrators.

---

## 📊 Database Schema

### **Main Table: `public.system_admins`**

```sql
CREATE TABLE public.system_admins (
    -- Identity
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Profile
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(50),
    avatar_url TEXT,

    -- Admin Hierarchy
    admin_level VARCHAR(50) NOT NULL DEFAULT 'admin',
        -- super_admin | admin | support

    -- Permissions (JSONB)
    permissions JSONB DEFAULT '{
        "create_tenants": true,
        "delete_tenants": false,
        "manage_users": true,
        "manage_billing": false,
        "access_all_data": false,
        "manage_system_settings": true
    }',

    -- Feature Flags
    can_create_tenants BOOLEAN DEFAULT true,
    can_delete_tenants BOOLEAN DEFAULT false,
    can_manage_billing BOOLEAN DEFAULT false,
    can_access_all_data BOOLEAN DEFAULT false,

    -- Security
    mfa_enabled BOOLEAN DEFAULT false,
    mfa_method VARCHAR(50),
    api_key_hash VARCHAR(255),
    last_password_change TIMESTAMPTZ,
    failed_login_attempts INTEGER DEFAULT 0,
    account_locked_until TIMESTAMPTZ,

    -- Activity Tracking
    last_login TIMESTAMPTZ,
    last_active TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,

    -- Settings
    preferences JSONB DEFAULT '{}',
    notification_settings JSONB DEFAULT '{}',
    timezone VARCHAR(50) DEFAULT 'UTC',

    -- Status
    is_active BOOLEAN DEFAULT true,
    status VARCHAR(50) DEFAULT 'active',
        -- active | suspended | inactive | pending
    notes TEXT,

    -- Audit
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);
```

### **Activity Log: `public.system_admin_activity`**

```sql
CREATE TABLE public.system_admin_activity (
    id UUID PRIMARY KEY,
    admin_id UUID NOT NULL REFERENCES public.system_admins(id),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(100),
    resource_id UUID,
    details JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN DEFAULT true,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### **Session Updates: `public.persistent_sessions`**

```sql
ALTER TABLE public.persistent_sessions
    ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE public.persistent_sessions
    ADD COLUMN is_admin_session BOOLEAN DEFAULT false,
    ADD COLUMN admin_id UUID REFERENCES public.system_admins(id);
```

---

## 🎯 Admin Hierarchy

| Level           | Weight | Capabilities                              |
| --------------- | ------ | ----------------------------------------- |
| **super_admin** | 4      | Full platform access, manage other admins |
| **admin**       | 3      | Tenant management, user management        |
| **support**     | 2      | Read-only access, support functions       |

---

## 🔧 Database Functions

### **1. create_system_admin()**

Creates a new system administrator and updates auth metadata.

**Parameters:**

- `auth_user_id_param` - Auth user ID
- `full_name_param` - Full name
- `email_param` - Email address
- `admin_level_param` - Admin level (default: 'admin')
- `created_by_param` - Creator's user ID

**Returns:**

```typescript
{
  success: boolean;
  admin_id: UUID | null;
  message: string;
}
```

### **2. update_system_admin()**

Updates system admin details.

**Parameters:**

- `admin_id_param` - Admin ID
- `full_name_param` - New full name (optional)
- `admin_level_param` - New admin level (optional)
- `permissions_param` - New permissions JSONB (optional)
- `is_active_param` - Active status (optional)
- `status_param` - Status (optional)
- `updated_by_param` - Updater's user ID

### **3. list_system_admins()**

Lists all system administrators with filtering.

**Parameters:**

- `include_inactive` - Include inactive admins (default: false)
- `admin_level_filter` - Filter by admin level (optional)

### **4. get_system_admin_by_auth_user()**

Retrieves admin record by auth user ID.

### **5. update_admin_login_activity()**

Updates login statistics and tracks activity.

### **6. revoke_system_admin()**

Soft deletes admin and removes auth metadata.

### **7. create_admin_session()**

Creates an admin session (no tenant context required).

---

## 🚀 API Endpoints

### **GET /api/admin/system-admins**

List all system administrators.

**Auth:** Requires `super_admin` level  
**Query Params:**

- `include_inactive` - Include inactive admins
- `admin_level` - Filter by level

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "full_name": "Admin User",
      "email": "admin@example.com",
      "admin_level": "super_admin",
      "is_active": true,
      "last_login": "2024-11-30T00:00:00Z"
    }
  ],
  "count": 1
}
```

### **POST /api/admin/system-admins**

Create a new system administrator.

**Auth:** Requires `super_admin` level  
**Body:**

```json
{
  "auth_user_id": "uuid",
  "full_name": "New Admin",
  "email": "newadmin@example.com",
  "admin_level": "admin"
}
```

### **GET /api/admin/system-admins/:id**

Get system admin details.

**Auth:** Requires `super_admin` or self

### **PATCH /api/admin/system-admins/:id**

Update system admin.

**Auth:** Requires `super_admin` level  
**Body:**

```json
{
  "full_name": "Updated Name",
  "admin_level": "super_admin",
  "is_active": true,
  "status": "active"
}
```

### **DELETE /api/admin/system-admins/:id**

Revoke admin access (soft delete).

**Auth:** Requires `super_admin` level

---

## 🔐 Authentication Flow

### **Login Process**

```mermaid
graph TD
    A[User Login] --> B{Auth Valid?}
    B -->|No| C[401 Error]
    B -->|Yes| D{Is System Admin?}
    D -->|Yes| E[Get System Admin Record]
    D -->|No| F[Get Tenant Mapping]
    E --> G[Create Admin Session]
    F --> H[Create Tenant Session]
    G --> I[Update Login Activity]
    I --> J[Return Success]
    H --> J
```

### **Code Integration**

```typescript
// In apps/admin/app/api/auth/login/route.ts

// 1. Check if user is system admin
const isSystemAdmin = user.user_metadata?.role === 'system_admin' ||
                     user.app_metadata?.role === 'system_admin'

// 2. Get admin record if system admin
if (isSystemAdmin) {
  const { data: adminData } = await supabase
    .rpc('get_system_admin_by_auth_user', {
      auth_user_id_param: user.id
    })

  // 3. Create admin session (no tenant required)
  await supabase.rpc('create_admin_session', {
    session_id_param: data.session.access_token,
    user_id_param: user.id,
    admin_id_param: adminData.id,
    device_info_param: {...},
    ip_address_param: ipAddress,
    expires_in_hours_param: expiresInHours
  })

  // 4. Update login activity
  await supabase.rpc('update_admin_login_activity', {
    auth_user_id_param: user.id,
    ip_address_param: ipAddress,
    user_agent_param: userAgent
  })
}
```

---

## 📝 TypeScript Types

```typescript
// apps/admin/lib/types/system-admin.ts

export type AdminLevel = "super_admin" | "admin" | "support";
export type AdminStatus = "active" | "suspended" | "inactive" | "pending";

export interface SystemAdmin {
  id: string;
  auth_user_id: string;
  full_name: string;
  email: string;
  admin_level: AdminLevel;
  permissions: AdminPermissions;
  is_active: boolean;
  status: AdminStatus;
  last_login?: string;
  login_count: number;
  // ... more fields
}

export interface AdminPermissions {
  create_tenants: boolean;
  delete_tenants: boolean;
  manage_users: boolean;
  manage_billing: boolean;
  access_all_data: boolean;
  manage_system_settings: boolean;
}
```

---

## 🛠️ Quick Start Script

### **Create System Admin via Script**

```bash
# Navigate to project root
cd /path/to/HSA

# Run the script
tsx scripts/create-system-admin.ts
```

The script will prompt for:

- Email
- Password
- Full Name
- Admin Level

### **Manual Creation via Supabase**

1. **Create Auth User** in Supabase Dashboard
2. **Run SQL:**

```sql
SELECT create_system_admin(
  'auth-user-id',
  'Full Name',
  'email@example.com',
  'super_admin',
  NULL
);
```

---

## 🔒 Security Features

### **1. Access Control**

- ✅ Only `super_admin` can create/update/delete admins
- ✅ Admins can view their own profile
- ✅ Prevent self-deletion

### **2. Audit Trail**

- ✅ All admin actions logged to `system_admin_activity`
- ✅ Separate audit action: `SYSTEM_ADMIN_LOGIN`
- ✅ IP address and user agent tracking

### **3. Session Management**

- ✅ Admin sessions tracked separately (`is_admin_session`)
- ✅ No tenant context required
- ✅ Device fingerprinting support

### **4. Authentication Metadata**

```json
// auth.users.raw_user_meta_data
{
  "name": "Admin User",
  "role": "system_admin",
  "admin_level": "super_admin"
}

// auth.users.raw_app_meta_data
{
  "role": "system_admin",
  "is_system_admin": true,
  "admin_id": "uuid"
}
```

---

## 📊 Migration Details

**File:** `supabase/migrations/20241130000000_create_system_admins.sql`

**Includes:**

1. `system_admins` table creation
2. `system_admin_activity` table creation
3. `persistent_sessions` updates
4. 7 management functions
5. Proper indexes for performance
6. Permission grants
7. Comments and documentation

**To Apply:**

```bash
supabase db reset
# or
supabase db push
```

---

## ✅ Features Implemented

- ✅ Dedicated system admin table with full metadata
- ✅ Admin hierarchy (super_admin > admin > support)
- ✅ Granular permissions system (JSONB)
- ✅ Activity tracking and audit logging
- ✅ Session management without tenant context
- ✅ Login flow integration
- ✅ Complete CRUD API endpoints
- ✅ TypeScript types and interfaces
- ✅ Quick creation script
- ✅ Comprehensive documentation

---

## 🎯 Next Steps

1. **Run the migration** to create all tables and functions
2. **Create your first super admin** using the script
3. **Test login** with admin credentials
4. **Build admin dashboard UI** for managing admins
5. **Add MFA support** for enhanced security

---

## 📚 Related Documentation

- **[SYSTEM_ADMIN_SETUP.md](./SYSTEM_ADMIN_SETUP.md)** - Setup guide for creating admins
- **[AUTH_TENANT_INTEGRATION.md](./AUTH_TENANT_INTEGRATION.md)** - Auth system architecture
- **[AUTH_SYSTEM_FIX.md](../apps/admin/AUTH_SYSTEM_FIX.md)** - Login bypass implementation

---

**Migration File:** `supabase/migrations/20241130000000_create_system_admins.sql`  
**Created:** November 30, 2024  
**Version:** 1.0
