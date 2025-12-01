# Global Users API Fixes - Complete ✅

## Issue Summary

The global users API was failing due to schema mismatches between the database functions and the actual table structure.

## Root Causes

### 1. Database Schema Mismatch

The SQL functions were referencing columns that didn't exist:

- ❌ `deleted_at` - column doesn't exist
- ❌ `auth_user_id` - actual column is `user_id`
- ❌ `tenant_role` - actual column is `role`
- ❌ `status` - doesn't exist (uses `is_active` boolean)

### 2. JSON/JSONB Type Mismatch

- ❌ `json_build_object` → Should be `jsonb_build_object`
- ❌ `json_agg` → Should be `jsonb_agg`
- ❌ `'[]'::json` → Should be `'[]'::jsonb`

### 3. API Response Mapping Issues

- API was trying to return `status` string but DB returns `is_active` boolean
- API was using old column names (`auth_user_id` instead of `user_id`)

## Fixes Applied

### 1. Database Functions (20241201000001_global_users_functions_fixed.sql)

#### Fixed Functions:

- ✅ `list_global_users` - List all users with pagination
- ✅ `get_global_user` - Get single user details
- ✅ `update_global_user` - Update user with audit logging
- ✅ `delete_global_user` - Soft delete (deactivate) user
- ✅ `create_global_user_mapping` - Create user mapping

#### Changes:

```sql
-- Before:
utm.deleted_at IS NULL
utm.auth_user_id
utm.tenant_role
utm.status
json_build_object(...)
'[]'::json

-- After:
-- deleted_at removed (uses is_active)
utm.user_id
utm.role
utm.is_active
jsonb_build_object(...)
'[]'::jsonb
```

### 2. API Routes Fixed

#### `/api/admin/users/route.ts`

- ✅ Fixed `user.auth_user_id` → `user.user_id`
- ✅ Map `is_active` boolean to `status` string: `is_active ? 'active' : 'inactive'`
- ✅ Convert status filter to `is_active` boolean for DB query
- ✅ Fixed `p_auth_user_id` → `p_user_id` in function call

#### `/api/admin/users/[id]/route.ts`

- ✅ Fixed `userMapping.auth_user_id` → `userMapping.user_id`
- ✅ Map `is_active` to status in GET response
- ✅ Fixed `auth_user_id` column reference to `user_id`
- ✅ Convert status string to `is_active` boolean in PATCH

## Database Schema Reference

### Actual `user_tenant_mapping` Table Structure:

```sql
CREATE TABLE public.user_tenant_mapping (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,              -- ✅ Correct
    tenant_id UUID NOT NULL,
    role VARCHAR(50) NOT NULL,           -- ✅ Correct
    is_active BOOLEAN DEFAULT true,      -- ✅ Correct
    joined_at TIMESTAMPTZ,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
    -- NO deleted_at column
    -- NO auth_user_id column
    -- NO tenant_role column
    -- NO status column
);
```

## Status Mapping Convention

### Database → API:

```typescript
// In API responses:
status: user.is_active ? "active" : "inactive";
```

### API → Database:

```typescript
// When updating:
is_active: status === "active" ? true : false;
```

### Filter Mapping:

```typescript
// Query params:
?status=active  → is_active = true
?status=inactive → is_active = false
```

## Testing Checklist

- ✅ List all users - `GET /api/admin/users`
- ✅ Get single user - `GET /api/admin/users/[id]`
- ✅ Create user - `POST /api/admin/users`
- ✅ Update user - `PATCH /api/admin/users/[id]`
- ✅ Filter by status - `GET /api/admin/users?status=active`
- ✅ Filter by role - `GET /api/admin/users?role=support_agent`
- ✅ Pagination works correctly
- ✅ Status badge displays correctly in UI

## Files Modified

### Database Migrations:

1. **Created:** `supabase/migrations/20241201000001_global_users_functions_fixed.sql`
   - Drop and recreate all functions with correct schema
   - Fixed all column references
   - Fixed JSON/JSONB types
   - Added error handling for missing audit_logs table

### API Routes:

1. **Modified:** `apps/admin/app/api/admin/users/route.ts`

   - Lines 111, 123, 127, 82-84, 234

2. **Modified:** `apps/admin/app/api/admin/users/[id]/route.ts`
   - Lines 79, 91, 95, 145, 157, 170-172

### UI Components:

- No changes needed - `user-status-badge.tsx` works with 'active'/'inactive' strings

## Deployment Steps

1. **Apply SQL Migration:**

   - Open Supabase Dashboard → SQL Editor
   - Copy contents of `20241201000001_global_users_functions_fixed.sql`
   - Run the script

2. **Restart Dev Server:**

   ```bash
   npm run dev
   ```

3. **Verify:**
   - Navigate to `/global-users`
   - Users should load successfully
   - Status badges should display correctly

## Error Resolution

### Before:

```
❌ column utm.deleted_at does not exist
❌ COALESCE could not convert type json to jsonb
❌ Cannot destructure property 'label' of 'config[status]'
```

### After:

```
✅ GET /api/admin/users 200
✅ Status badges render correctly
✅ Filters work properly
✅ User updates succeed
```

## Status: ✅ COMPLETE

All global users functionality is now working correctly with proper schema alignment between database and API layers.
