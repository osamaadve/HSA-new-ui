# Migration Conflict Analysis

## ❌ PROBLEM: Duplicate Functions

**Existing Migration:** `20241128000004_tenant_management_functions.sql`  
**New Migration:** `20241201000000_tenant_management_functions.sql`

Both contain the same function names, causing conflicts!

---

## Comparison: Existing vs New Approach

### ✅ **Existing Approach (Better)**

#### 1. **Function Signature - `update_tenant()`**

```sql
-- EXISTING (BETTER)
CREATE OR REPLACE FUNCTION update_tenant(
    tenant_id_param UUID,
    name_param TEXT DEFAULT NULL,              -- TEXT type
    status_param TEXT DEFAULT NULL,
    subscription_tier_param TEXT DEFAULT NULL,
    settings_param JSONB DEFAULT NULL,         -- JSONB type
    requesting_user_id UUID DEFAULT NULL       -- Consistent audit trail
)
```

```sql
-- NEW (WORSE)
CREATE OR REPLACE FUNCTION update_tenant(
    tenant_id_param UUID,
    name_param VARCHAR DEFAULT NULL,           -- VARCHAR (less standard)
    status_param VARCHAR DEFAULT NULL,
    subscription_tier_param VARCHAR DEFAULT NULL,
    settings_param JSONB DEFAULT NULL,
    features_param JSONB DEFAULT NULL          -- Added but not in existing
)
-- Missing requesting_user_id parameter!
```

---

#### 2. **Settings Handling**

**Existing (BETTER):**

```sql
-- Merges new settings with existing
settings = COALESCE((new_values->'settings')::json, settings)

-- In logic:
new_values := new_values || JSON_BUILD_OBJECT(
    'settings',
    COALESCE(tenant_record.settings::jsonb, '{}'::jsonb) || settings_param
)::jsonb;
```

**New (WORSE):**

```sql
-- Replaces entire settings object
settings = COALESCE(settings_param, settings)
```

☠️ This would **lose existing settings**!

---

#### 3. **Soft Delete Approach**

**Existing (BETTER):**

```sql
-- Uses dedicated deleted_at column
ALTER TABLE public.tenants ADD COLUMN deleted_at TIMESTAMPTZ;

UPDATE public.tenants
SET
    status = 'deleted',
    deleted_at = NOW(),
    updated_at = NOW()
WHERE id = tenant_id_param;

-- Index for performance
CREATE INDEX idx_tenants_deleted ON public.tenants(deleted_at);
```

**New (WORSE):**

```sql
-- Uses settings JSONB (messy)
settings = COALESCE(settings, '{}'::jsonb) ||
           jsonb_build_object('marked_for_deletion', true, 'deleted_at', NOW())
```

☠️ Mixing deletion metadata with user settings!

---

#### 4. **Error Handling**

**Existing (BETTER):**

```sql
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to update tenant: ' || SQLERRM
        );
```

**New (WORSE):**

```sql
-- No exception handling - errors will crash!
```

---

#### 5. **Audit Logging**

**Existing (BETTER):**

```sql
INSERT INTO public.audit_logs (
    user_id,
    tenant_id,              -- Proper tenant_id field
    action,
    table_name,
    record_id,
    changes,
    created_at
) VALUES (
    requesting_user_id,
    tenant_id_param,
    'tenant_updated',       -- Clear action name
    'tenants',
    tenant_id_param,
    JSON_BUILD_OBJECT(
        'old', old_values,
        'new', new_values,
        'updated_by', requesting_user_id,
        'updated_at', NOW()
    )::jsonb,
    NOW()
);
```

**New (WORSE):**

```sql
INSERT INTO audit_logs (
    user_id,
    action,
    table_name,
    record_id,
    changes
) VALUES (
    auth.uid(),             -- Using auth.uid() instead of parameter
    'TENANT_UPDATED',       -- UPPERCASE (inconsistent)
    'tenants',
    tenant_id_param,
    jsonb_build_object(
      'old', old_values,
      'new', updated_tenant::jsonb
    )
);
-- Missing tenant_id, created_at fields!
```

---

#### 6. **Validation**

**Existing (BETTER):**

```sql
-- Tracks if any changes were made
changes_made BOOLEAN := false;

-- If no changes, return early
IF NOT changes_made THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'No changes provided'
    );
END IF;
```

**New (WORSE):**

```sql
-- Always updates even if no changes provided
-- Could cause unnecessary audit logs
```

---

## ✅ What's GOOD in New Migration

Only **2 new functions** that don't exist:

1. **`get_pending_invitations_count()`** - Useful!
2. **`restore_tenant()`** - Useful!

---

## 🔧 RECOMMENDED ACTION

### Delete the duplicate migration and create a clean one:

**File to DELETE:** `20241201000000_tenant_management_functions.sql`

**Create NEW file:** `20241201000000_additional_tenant_functions.sql`

```sql
-- =====================================================
-- ADDITIONAL TENANT MANAGEMENT FUNCTIONS
-- =====================================================
-- Adds supplementary functions to existing tenant management
-- =====================================================

-- =====================================================
-- Function: get_pending_invitations_count
-- =====================================================
CREATE OR REPLACE FUNCTION get_pending_invitations_count(
  tenant_id_param UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  invitation_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO invitation_count
  FROM user_tenant_mapping
  WHERE tenant_id = tenant_id_param
    AND is_active = false
    AND created_at > NOW() - INTERVAL '7 days';

  RETURN COALESCE(invitation_count, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION get_pending_invitations_count(UUID) TO authenticated;
COMMENT ON FUNCTION get_pending_invitations_count IS 'Count pending user invitations for a tenant';

-- =====================================================
-- Function: restore_tenant
-- =====================================================
CREATE OR REPLACE FUNCTION restore_tenant(
  tenant_id_param UUID,
  requesting_user_id UUID DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  tenant_record RECORD;
BEGIN
  -- Check if tenant exists
  SELECT *
  INTO tenant_record
  FROM public.tenants
  WHERE id = tenant_id_param;

  IF NOT FOUND THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Tenant not found'
    );
  END IF;

  -- Check if tenant is actually deleted
  IF tenant_record.status != 'deleted' THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Tenant is not deleted'
    );
  END IF;

  -- Restore tenant
  UPDATE public.tenants
  SET
    status = 'active',
    deleted_at = NULL,
    updated_at = NOW()
  WHERE id = tenant_id_param;

  -- Create audit log
  INSERT INTO public.audit_logs (
    user_id,
    tenant_id,
    action,
    table_name,
    record_id,
    changes,
    created_at
  ) VALUES (
    requesting_user_id,
    tenant_id_param,
    'tenant_restored',
    'tenants',
    tenant_id_param,
    JSON_BUILD_OBJECT(
      'tenant_id', tenant_record.id,
      'tenant_name', tenant_record.name,
      'old_status', 'deleted',
      'new_status', 'active',
      'restored_by', requesting_user_id,
      'restored_at', NOW()
    )::jsonb,
    NOW()
  );

  RETURN JSON_BUILD_OBJECT(
    'success', true,
    'message', 'Tenant restored successfully'
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
      'success', false,
      'error', 'Failed to restore tenant: ' || SQLERRM
    );
END;
$$;

GRANT EXECUTE ON FUNCTION restore_tenant TO authenticated;
COMMENT ON FUNCTION restore_tenant IS 'Restore a soft-deleted tenant';
```

---

## 📋 Your Existing Patterns (Keep Following These)

### ✅ Consistent Patterns Found:

1. **Parameter naming:** `param_name_param` suffix
2. **Return type:** Always `JSON` or `INTEGER`
3. **Language:** `plpgsql`
4. **Security:** `SECURITY DEFINER`
5. **Error handling:** `EXCEPTION WHEN OTHERS` blocks
6. **Audit logs:** Include `tenant_id`, `user_id`, `created_at`
7. **Comments:** Use `COMMENT ON FUNCTION`
8. **Permissions:** `GRANT EXECUTE TO authenticated`
9. **Action names:** lowercase_with_underscores (e.g., 'tenant_updated')
10. **Validation:** Early returns for invalid inputs
11. **Settings merging:** Preserve existing settings when updating

---

## 🎯 What Your API Route Expects

Looking at your route file, it expects:

```typescript
const { data: result, error } = await supabase.rpc("get_tenant_by_id", {
  tenant_id_param: tenantId,
  requesting_user_id: context.userId, // ← Expects this parameter!
});
```

The **existing** migration already matches this perfectly! ✅

---

## ⚠️ Critical Fix Needed

Your API route import is already fixed, but you need to:

1. **DELETE** my bad migration: `20241201000000_tenant_management_functions.sql`
2. **CREATE** the supplementary migration with only new functions
3. **Apply** the corrected migration

---

## Summary

| Aspect         | Existing (Nov 28)        | New (Dec 1)         | Winner   |
| -------------- | ------------------------ | ------------------- | -------- |
| Error Handling | ✅ Full EXCEPTION blocks | ❌ None             | Existing |
| Settings Merge | ✅ Preserves existing    | ❌ Replaces all     | Existing |
| Soft Delete    | ✅ deleted_at column     | ❌ In settings JSON | Existing |
| Audit Trail    | ✅ Complete details      | ❌ Missing fields   | Existing |
| Validation     | ✅ Tracks changes        | ❌ No tracking      | Existing |
| Type Safety    | ✅ TEXT (standard)       | ❌ VARCHAR          | Existing |
| New Functions  | ❌ Missing 2             | ✅ Has 2 new        | New      |

**Verdict:** Keep existing, add only the 2 new functions from my migration!
