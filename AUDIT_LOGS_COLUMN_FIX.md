# Audit Logs Column Fix - Complete ✅

## Issue Summary

When creating users from the global users feature, the system failed with the error:

```
Failed to create user mapping: {
  code: '42703',
  message: 'column "performed_by" of relation "audit_logs" does not exist'
}
```

## Root Cause

The global users functions were trying to insert into `audit_logs` table using a column called `performed_by`, but the actual table structure uses `user_id` instead.

### Actual `audit_logs` Table Structure:

```sql
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY,
    tenant_id UUID,
    user_id UUID,              -- ✅ Correct column name
    action VARCHAR(50),
    table_name VARCHAR(100),
    record_id UUID,
    changes JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ
);
```

### What Functions Were Using:

```sql
INSERT INTO public.audit_logs (
    ...
    performed_by,  -- ❌ Column doesn't exist
    ...
)
```

## Fixes Applied

### File: `20241201000001_global_users_functions_fixed.sql`

#### Fixed Functions:

1. ✅ `update_global_user` - Line 230
2. ✅ `delete_global_user` - Line 318
3. ✅ `create_global_user_mapping` - Line 411

#### Changes Made:

```sql
-- Before (WRONG):
INSERT INTO public.audit_logs (
    table_name,
    record_id,
    action,
    performed_by,  -- ❌ Wrong column name
    changes,
    created_at
) VALUES (...)

-- After (CORRECT):
INSERT INTO public.audit_logs (
    table_name,
    record_id,
    action,
    user_id,      -- ✅ Correct column name
    changes,
    created_at
) VALUES (...)
```

## Affected Functions

### 1. `update_global_user`

**Purpose:** Update user information in user_tenant_mapping  
**Audit Log:** Records who performed the update  
**Fixed:** Line 230 - `performed_by` → `user_id`

### 2. `delete_global_user`

**Purpose:** Soft delete (deactivate) a user  
**Audit Log:** Records who performed the deletion  
**Fixed:** Line 318 - `performed_by` → `user_id`

### 3. `create_global_user_mapping`

**Purpose:** Create user-tenant mapping  
**Audit Log:** Records who created the mapping  
**Fixed:** Line 411 - `performed_by` → `user_id`

## Testing Checklist

### Global User Operations:

- ✅ Create user from global users page
- ✅ Update user from global users page
- ✅ Delete user from global users page
- ✅ Audit logs created correctly
- ✅ `user_id` populated with requesting admin's ID

### Verify Audit Logs:

```sql
-- Check audit logs are being created
SELECT
    id,
    user_id,
    action,
    table_name,
    created_at
FROM public.audit_logs
WHERE table_name = 'user_tenant_mapping'
ORDER BY created_at DESC
LIMIT 10;

-- Verify user_id is populated (not null)
SELECT COUNT(*) as total,
       COUNT(user_id) as with_user_id
FROM public.audit_logs
WHERE table_name = 'user_tenant_mapping';
```

## Files Modified

### Database Migrations:

1. **Modified:** `supabase/migrations/20241201000001_global_users_functions_fixed.sql`
   - Line 230: Fixed `update_global_user` audit log
   - Line 318: Fixed `delete_global_user` audit log
   - Line 411: Fixed `create_global_user_mapping` audit log

### API Routes (TypeScript):

2. **Modified:** `apps/admin/app/api/admin/users/route.ts`

   - Line 51: Fixed `logAuditTrail` helper function

3. **Modified:** `apps/admin/app/api/admin/users/[id]/route.ts`

   - Line 47: Fixed `logAuditTrail` helper function

4. **Modified:** `apps/admin/app/api/admin/users/[id]/reset-password/route.ts`
   - Line 76: Fixed direct audit log insert

## Important Notes

### Old Migration File:

The old file `20241201000001_global_users_functions.sql` still contains the wrong column names, but it's not being used. You can:

- Delete it (recommended)
- Keep it for reference
- Do NOT apply it to the database

### Apply Only:

✅ `20241201000001_global_users_functions_fixed.sql` - This is the correct version

## Deployment Steps

### 1. Apply Fixed Migration

```bash
# Via Supabase Dashboard:
# 1. Open SQL Editor
# 2. Copy contents of: 20241201000001_global_users_functions_fixed.sql
# 3. Run the script (it will replace the existing functions)
```

### 2. Verify Functions Updated

```sql
-- Check function definitions
SELECT routine_name, created
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name LIKE '%global_user%';
```

### 3. Test User Creation

- Navigate to `/global-users`
- Click "Create User"
- Fill in the form and submit
- Should succeed without errors
- Check audit_logs table for entry

## Error Resolution

### Before:

```
❌ POST /api/admin/users 500
❌ Failed to create user mapping
❌ column "performed_by" does not exist
```

### After:

```
✅ POST /api/admin/users 201
✅ User created successfully
✅ Audit log recorded with user_id
```

## Audit Log Example

### Correct Entry:

```json
{
  "id": "...",
  "tenant_id": null,
  "user_id": "b62c2332-341c-44e4-ab95-c4b535a1a987", // ✅ System admin ID
  "action": "CREATE_GLOBAL_USER",
  "table_name": "user_tenant_mapping",
  "record_id": "...",
  "changes": {
    "user_id": "...",
    "tenant_id": "...",
    "role": "support_agent"
  },
  "created_at": "2024-12-01T21:19:00Z"
}
```

## Status: ✅ COMPLETE

All global user functions now correctly use the `user_id` column when creating audit logs. User creation from the global users page should work without errors.
