# 🧪 Phase 2 Testing Guide

**Comprehensive Tests for Tenant Provisioning System**

---

## 📋 **Testing Checklist Overview**

- [ ] **Test 1:** Verify database functions exist
- [ ] **Test 2:** Test basic tenant creation (SQL)
- [ ] **Test 3:** Test API endpoints
- [ ] **Test 4:** Test error handling
- [ ] **Test 5:** Test data integrity
- [ ] **Test 6:** Test cleanup functions
- [ ] **Test 7:** Performance test

---

## 🧪 **Test 1: Verify Database Functions**

### **Run in Supabase SQL Editor:**

```sql
-- Check if all functions exist
SELECT
    routine_name as function_name,
    routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name IN (
    'create_tenant_with_schema',
    'validate_tenant_provisioning',
    'cleanup_failed_provisioning',
    'get_tenant_provisioning_status'
)
ORDER BY routine_name;
```

**Expected Result:** 4 functions listed ✅

---

## 🧪 **Test 2: Test Basic Tenant Creation (SQL)**

### **Step 2.1: Get a Real User ID**

```sql
-- Get existing users (you need one for testing)
SELECT id, email, created_at
FROM auth.users
ORDER BY created_at DESC
LIMIT 5;
```

**Copy one of the user IDs for the next test.**

### **Step 2.2: Create Test Tenant**

```sql
-- Replace 'YOUR-USER-ID-HERE' with actual user ID from step 2.1
SELECT create_tenant_with_schema(
    'Test Company Ltd',           -- tenant_name_param
    'testcompany123',            -- tenant_subdomain_param
    'f0e06cd3-9d2d-4097-baa7-cad0a92b1d77',         -- owner_user_id_param (REPLACE THIS)
    'owner@testcompany.com',     -- owner_email_param
    'John Test Owner'            -- owner_name_param
    -- tenant_plan_param defaults to 'starter'
    -- company_size_param defaults to NULL
    -- industry_param defaults to NULL
);
```

**Expected Result:**

```json
{
  "success": true,
  "tenant": {
    "id": "uuid-here",
    "name": "Test Company Ltd",
    "subdomain": "testcompany123",
    "schema_name": "tenant_testcompany123",
    "plan": "starter",
    "status": "active",
    "provisioning_duration_ms": "<5000"
  },
  "owner_mapping_created": true,
  "audit_logged": true
}
```

---

## 🧪 **Test 3: Verify Data Was Created**

### **Step 3.1: Check Tenant Record**

```sql
SELECT 
    id, name, subdomain, schema_name, 
    subscription_tier, status, created_at
FROM public.tenants 
WHERE subdomain = 'testcompany123';
```

### **Step 3.2: Check User Mapping**

```sql
SELECT
    utm.*,
    t.name as tenant_name
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON t.id = utm.tenant_id
WHERE t.subdomain = 'testcompany123';
```

### **Step 3.3: Check Audit Log**

```sql
SELECT
    action,
    table_name,
    changes,
    created_at
FROM public.audit_logs
WHERE changes->>'subdomain' = 'testcompany123'
ORDER BY created_at DESC;
```

**Expected Results:** All queries should return data ✅

---

## 🧪 **Test 4: Test Validation Functions**

### **Step 4.1: Test Validation**

```sql
-- Use the tenant ID from Test 3.1
SELECT validate_tenant_provisioning('TENANT-ID-FROM-TEST-3');
```

### **Step 4.2: Test Status Check**

```sql
-- Use the tenant ID from Test 3.1
SELECT get_tenant_provisioning_status('TENANT-ID-FROM-TEST-3');
```

**Expected Results:** Both should return success with tenant details ✅

---

## 🧪 **Test 5: Test Error Handling**

### **Step 5.1: Test Duplicate Subdomain**

```sql
-- Try to create tenant with same subdomain (should fail)
SELECT create_tenant_with_schema(
    'Another Company',
    'testcompany123',            -- Same subdomain as before
    'YOUR-USER-ID-HERE',
    'another@test.com',
    'Another Owner'
);
```

**Expected Result:**

```json
{
  "success": false,
  "error": "Subdomain already exists"
}
```

### **Step 5.2: Test Invalid Subdomain**

```sql
-- Try invalid subdomain format
SELECT create_tenant_with_schema(
    'Invalid Company',
    'INVALID_SUBDOMAIN!',        -- Invalid characters
    'YOUR-USER-ID-HERE',
    'invalid@test.com',
    'Invalid Owner'
);
```

**Expected Result:**

```json
{
  "success": false,
  "error": "Subdomain can only contain lowercase letters, numbers, and hyphens"
}
```

---

## 🧪 **Test 6: Test API Endpoints**

### **Step 6.1: Start Development Server**

```bash
cd apps/admin
npm run dev
```

### **Step 6.2: Test GET Tenants**

Open another terminal and run:

```bash
# Test list tenants (you may need to handle auth)
curl -X GET "http://localhost:3000/api/admin/tenants" \
  -H "Content-Type: application/json"
```

**Note:** You may get 401 Unauthorized due to authentication. That's expected behavior.

### **Step 6.3: Check Console Logs**

In your dev server terminal, you should see:

- No compilation errors ✅
- API routes loading successfully ✅

---

## 🧪 **Test 7: Test Cleanup Function**

### **Step 7.1: Create Tenant to Clean Up**

```sql
-- Create another test tenant
SELECT create_tenant_with_schema(
    'Cleanup Test Co',
    'cleanuptest456',
    'YOUR-USER-ID-HERE',
    'cleanup@test.com',
    'Cleanup Owner'
);
```

### **Step 7.2: Test Cleanup**

```sql
-- Clean up the tenant we just created
SELECT cleanup_failed_provisioning(
    null,                        -- tenant_id_param
    'cleanuptest456'            -- subdomain_param
);
```

### **Step 7.3: Verify Cleanup**

```sql
-- Should return no results
SELECT * FROM public.tenants WHERE subdomain = 'cleanuptest456';

-- Should show cleanup in audit logs
SELECT * FROM public.audit_logs
WHERE action = 'tenant_cleanup_performed'
ORDER BY created_at DESC LIMIT 1;
```

**Expected Results:**

- No tenant record found ✅
- Cleanup logged in audit ✅

---

## 🧪 **Test 8: Performance Test**

### **Step 8.1: Measure Creation Time**

```sql
-- Test performance (should be under 5 seconds)
SELECT create_tenant_with_schema(
    'Performance Test Ltd',
    'perftest789',
    'YOUR-USER-ID-HERE',
    'perf@test.com',
    'Performance Owner'
);
```

**Check the `provisioning_duration_ms` field should be < 5000 (5 seconds)**

---

## 📊 **Test Results Summary**

### **Database Layer:**

- [ ] ✅ All 4 functions exist
- [ ] ✅ Basic tenant creation works
- [ ] ✅ Data integrity maintained (tenant + mapping + audit)
- [ ] ✅ Validation functions work
- [ ] ✅ Error handling works correctly
- [ ] ✅ Cleanup function works
- [ ] ✅ Performance under 5 seconds

### **API Layer:**

- [ ] ✅ Development server starts without errors
- [ ] ✅ API routes load successfully
- [ ] ✅ Authentication protection working (401 expected)

### **Integration:**

- [ ] ✅ End-to-end tenant creation flow
- [ ] ✅ Audit trail completeness
- [ ] ✅ Error rollback mechanism

---

## 🚨 **Troubleshooting**

### **If Function Doesn't Exist:**

```sql
-- Re-run the migration
-- Copy entire content of 20241128000001_tenant_provisioning_functions.sql
-- Paste in Supabase SQL Editor and run
```

### **If User ID Issues:**

```sql
-- Create a test user if needed
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  gen_random_uuid(),
  'authenticated',
  'authenticated',
  'test@example.com',
  crypt('password123', gen_salt('bf')),
  NOW(),
  NOW(),
  NOW(),
  '',
  '',
  '',
  ''
);
```

### **If API Errors:**

```bash
# Clear cache and restart
npm run clean:all
npm run dev:clean
```

---

## ✅ **Success Criteria**

### **All Tests Pass When:**

1. ✅ Database functions execute without errors
2. ✅ Tenant creation completes in < 5 seconds
3. ✅ All related records created (tenant, mapping, audit)
4. ✅ Error handling prevents invalid data
5. ✅ Cleanup removes all traces
6. ✅ API server starts without compilation errors

### **Ready for Next Task When:**

- All 8 tests above pass ✅
- No console errors in dev server ✅
- Database functions working correctly ✅

---

## 🚀 **After Testing**

### **If All Tests Pass:**

✅ **Task 2.1.1 Complete** - Move to Task 2.1.2c (Tenant Management UI)

### **If Issues Found:**

🔧 **Debug and fix** - Check error logs and fix before proceeding

---

**Run these tests and let me know the results! This will ensure your tenant provisioning system is rock-solid before we build the UI.** 🎯
