# 🔐 System Admin Setup Instructions

## Overview

The system uses **dual authentication** for system administrators:

1. **Auth User** in `auth.users` with role metadata
2. **Admin Profile** in `public.system_admins` with permissions

The middleware now properly checks `public.system_admins` table and sets `x-user-role: system_admin` header for API routes.

---

## ✅ Setup Steps

### **Step 1: Sign Up First**

1. Go to your login page: `http://localhost:3000/login`
2. Click "Sign Up" and create an account with your email
3. Complete the signup process

### **Step 2: Run the SQL Script**

1. Open `CREATE_SYSTEM_ADMIN.sql` file
2. Edit lines 17-20 with your information:

   ```sql
   \set admin_email 'your-email@example.com'  -- ← Your email
   \set admin_name 'Your Full Name'             -- ← Your name
   \set admin_phone '+1234567890'               -- ← Your phone (optional)
   \set admin_level 'super_admin'               -- ← Keep as super_admin
   ```

3. Go to **Supabase Dashboard** → **SQL Editor**
4. Paste the entire script
5. Click "Run"

### **Step 3: Verify Success**

You should see output like this:

```
NOTICE: Updated auth.users role to system_admin for user: abc123-...
NOTICE: Created/Updated system_admins profile for: Your Name (your-email@example.com)

┌─────────────┬──────────────┬───────────────┬─────────────────┬──────────────┬──────────┬────────┬──────────────┐
│  admin_id   │auth_user_id  │  full_name    │     email       │ admin_level  │is_active │ status │  auth_role   │
├─────────────┼──────────────┼───────────────┼─────────────────┼──────────────┼──────────┼────────┼──────────────┤
│ xyz789-...  │ abc123-...   │ Your Name     │your@email.com   │ super_admin  │   true   │ active │system_admin  │
└─────────────┴──────────────┴───────────────┴─────────────────┴──────────────┴──────────┴────────┴──────────────┘
```

### **Step 4: Log Out and Log In**

1. Log out from the application
2. Log back in with the same credentials
3. The session will now include system admin permissions

### **Step 5: Test the Dashboard**

1. Visit `http://localhost:3000/dashboard`
2. You should now see:
   - ✅ Dashboard compiles successfully
   - ✅ API calls return 200 (not 401)
   - ✅ Metrics cards load with data
   - ✅ Recent tenants table populated
   - ✅ All features working!

---

## 🔍 What Was Changed

### **1. CREATE_SYSTEM_ADMIN.sql**

- ✅ Comprehensive script that handles both auth and profile setup
- ✅ Updates `auth.users.raw_app_meta_data` with role
- ✅ Creates/updates `public.system_admins` record
- ✅ Sets appropriate permissions based on admin_level
- ✅ Includes verification query

### **2. Middleware (apps/admin/middleware.ts)**

- ✅ Now checks `public.system_admins` table instead of metadata
- ✅ Sets `x-user-role: system_admin` header
- ✅ Sets additional headers: `x-admin-level`, `x-admin-permissions`
- ✅ Skips tenant validation for system admins
- ✅ Logs admin access for audit trail

### **3. API Authorization**

- ✅ `withSystemAdminContext` checks `x-user-role` header
- ✅ Middleware sets this header from `system_admins` table
- ✅ APIs now properly authorize system admin access

---

## 📊 Admin Levels

The system supports 3 admin levels:

### **super_admin** (Recommended)

- ✅ All permissions
- ✅ Can create/delete tenants
- ✅ Can manage billing
- ✅ Access all data
- ✅ Manage system settings

### **admin**

- ✅ Can create tenants (but not delete)
- ✅ Can manage users
- ✅ Can manage system settings
- ❌ Cannot delete tenants
- ❌ Cannot manage billing
- ❌ Limited data access

### **support**

- ✅ Read-only access
- ❌ Cannot create/delete tenants
- ❌ Cannot manage users
- ❌ Limited permissions

---

## 🛠️ Troubleshooting

### **Error: "User not found"**

**Cause:** You haven't signed up yet  
**Fix:** Complete Step 1 first

### **Error: Still getting 401**

**Cause:** Session hasn't refreshed  
**Fix:**

1. Clear browser cookies
2. Log out completely
3. Log back in
4. Hard refresh (Ctrl+Shift+R)

### **Error: "Cannot find table system_admins"**

**Cause:** Migration hasn't run  
**Fix:**

1. Check Supabase migrations
2. Ensure `system_admins` table exists
3. Run migrations if needed

### **Dashboard loads but no data**

**Cause:** API permissions not set correctly  
**Fix:**

1. Check terminal logs
2. Look for `System admin access:` message
3. Verify `x-user-role` header is set

---

## 🔐 Security Notes

1. **Password Security**

   - Use strong passwords for admin accounts
   - Enable MFA when available

2. **Admin Level**

   - Use `super_admin` only for trusted administrators
   - Use `admin` for team leads
   - Use `support` for support staff

3. **Audit Logging**

   - All admin actions are logged
   - Check `system_admins.last_login` and `last_active`
   - Monitor `login_count` for unusual activity

4. **Account Locking**
   - After 5 failed login attempts, account locks
   - Unlock via `account_locked_until` field

---

## 📝 Quick Reference

### **Check Current Admins**

```sql
SELECT
  email,
  admin_level,
  status,
  is_active,
  last_login
FROM public.system_admins
ORDER BY created_at DESC;
```

### **Check User's Auth Role**

```sql
SELECT
  email,
  raw_app_meta_data->>'role' as role,
  created_at
FROM auth.users
WHERE email = 'your-email@example.com';
```

### **Activate Suspended Admin**

```sql
UPDATE public.system_admins
SET status = 'active', is_active = true
WHERE email = 'admin@example.com';
```

### **Deactivate Admin**

```sql
UPDATE public.system_admins
SET status = 'inactive', is_active = false
WHERE email = 'admin@example.com';
```

---

## ✅ Expected Terminal Output

After logging in as system admin, you should see:

```bash
System admin access: admin@example.com (super_admin)
GET /dashboard 200
GET /api/admin/tenants?limit=5 200  ← Not 401!
GET /api/tickets?limit=1 200         ← Not 401!
GET /api/users?limit=1 200           ← Not 401!
```

---

## 🎯 Next Steps After Setup

1. ✅ Test Dashboard - verify metrics load
2. ✅ Test Tenants page - try CRUD operations
3. ✅ Create more admins if needed
4. ✅ Set up proper admin levels for team
5. ✅ Configure MFA for security

---

**Status:** Ready to create system admin user  
**Action:** Follow Steps 1-5 above  
**Time:** ~5 minutes total

---

**Created:** November 30, 2024  
**Purpose:** System Admin Setup  
**Related Files:** `CREATE_SYSTEM_ADMIN.sql`, `apps/admin/middleware.ts`
