# 🚨 MIGRATION INCONSISTENCIES DETECTED

## **CRITICAL ISSUES FOUND IN MIGRATION:**

---

## **1. FUNCTION PARAMETER NAMING INCONSISTENCIES**

### **❌ Problem: Inconsistent Parameter Names**

Some functions use `user_id_param` while others use `auth_user_id_param` for the same concept:

**Functions with `user_id_param`:**

- `create_persistent_session(user_id_param)`
- `complete_invited_registration(user_id_param)`
- `invalidate_sessions(user_id_param)`
- `track_session_device(user_id_param)`
- `get_custom_claims(user_id_param)`

**Functions with `auth_user_id_param`:**

- `create_tenant_user(auth_user_id_param)`
- `validate_jwt_claims(auth_user_id_param)`

**Impact:** This creates confusion and potential issues when calling functions.

---

## **2. FUNCTION CALL WITH WRONG PARAMETER NAME**

### **❌ Problem in `create_persistent_session`:**

**Line 157:** Function uses `user_id_param` parameter:

```sql
CREATE FUNCTION create_persistent_session(
    user_id_param UUID,
    ...
```

**BUT Lines 1722-1728:** The calling code references a different field:

```sql
INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
SELECT
    u.id,  -- ← This should match the function parameter
    '00000000-0000-0000-0000-000000000001',
    'system_admin',
    true
FROM auth.users u
WHERE u.email = 'admin@test.com'
```

---

## **3. CRITICAL: CREATE_PERSISTENT_SESSION PARAMETER MISMATCH**

### **❌ WRONG PARAMETER IN LINE 157:**

The function signature in `apps/admin/app/api/auth/register/route.ts` expects:

```typescript
await supabaseAdmin.rpc("create_persistent_session", {
  session_id_param: sessionData.session.access_token,
  user_id_param: authUser.user.id, // ← user_id_param
  tenant_id_param: result.tenant_id,
  // ...
});
```

**But in another place it might be called with:**

```typescript
await supabaseAdmin.rpc("create_persistent_session", {
  session_id_param: sessionId,
  auth_user_id_param: authUserId, // ← auth_user_id_param (MISMATCH!)
  tenant_id_param: tenantId,
});
```

---

## **4. INSERTION INTO AUTH.USERS TABLE**

### **❌ Problem: Direct insertion into `auth.users`**

**Lines 1688-1719:** The migration tries to insert directly into `auth.users`:

```sql
INSERT INTO auth.users (
    id,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_user_meta_data,
    created_at,
    updated_at,
    instance_id,
    aud,
    role
) VALUES (...)
```

**Issues:**

1. `auth.users` is managed by Supabase Auth, not user code
2. Direct inserts may conflict with Supabase's auth system
3. The `instance_id` should be dynamic, not hardcoded
4. Password hashing may not work correctly

---

## **5. MISSING FOREIGN KEY CONSTRAINTS**

### **❌ Problem: References without proper FK constraints**

Several tables reference `auth.users.id` but don't have formal foreign keys:

```sql
-- These are just comments, not actual FK constraints:
user_id UUID NOT NULL,  -- References auth.users.id
invited_by UUID NOT NULL,  -- References auth.users.id
used_by UUID,  -- References auth.users.id
```

**Impact:** No referential integrity between auth.users and custom tables.

---

## **6. SCHEMA VALIDATION ISSUE**

### **❌ Problem in `set_tenant_context` function:**

**Lines 1427-1432:**

```sql
IF NOT EXISTS (
    SELECT 1 FROM information_schema.schemata
    WHERE schema_name = tenant_schema_name
) THEN
    RAISE EXCEPTION 'Tenant schema does not exist: %', tenant_schema_name;
END IF;
```

**Issue:** This checks for schema existence but the migration doesn't create any tenant schemas. All tenant schemas like `tenant_default`, `tenant_testcompany` don't exist!

---

## **7. INCONSISTENT RETURN TYPES**

### **❌ Problem: Function return types don't match usage**

**`create_invitation` function returns:**

```sql
RETURNS TABLE (
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ
)
```

**But `create_tenant_invitation_enhanced` expects different return:**

```sql
RETURNS TABLE(
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ,
    tenant_id UUID,        -- ← Additional field
    success BOOLEAN,       -- ← Additional field
    message TEXT          -- ← Additional field
)
```

---

## **8. POSSIBLE TABLE STRUCTURE MISMATCH**

### **❌ Problem: auth.users expected columns**

The function `get_tenant_users` tries to JOIN with `auth.users`:

```sql
FROM public.user_tenant_mapping utm
JOIN auth.users au ON utm.user_id = au.id  -- ← This JOIN may fail
```

**Issue:** We don't know if `auth.users` has the expected structure in all Supabase instances.

---

## **🔧 FIXES NEEDED:**

1. **Standardize parameter names** (use `user_id_param` everywhere)
2. **Remove direct `auth.users` insertions** (use Supabase Admin API instead)
3. **Fix schema validation** (remove schema existence checks for Phase 1)
4. **Add proper error handling** for auth.users JOINs
5. **Standardize return types** across similar functions
6. **Add proper FK constraints** where possible
7. **Fix parameter name mismatches** in function calls

---

## **PRIORITY LEVELS:**

🔴 **CRITICAL (Must Fix):**

- Parameter naming consistency
- Schema validation removal
- Auth.users insertion removal

🟡 **HIGH (Should Fix):**

- Return type standardization
- FK constraints

🟢 **MEDIUM (Nice to Have):**

- Better error handling
- Documentation improvements
