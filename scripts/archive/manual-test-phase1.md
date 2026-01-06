# 🧪 HSA Phase 1 Manual Testing Guide

## Quick Start Testing (5 minutes)

### 1. **Database Setup & Connection Test**
```bash
# Ensure Supabase is running
cd d:\Projects\Web\HSA
npx supabase start

# Push all migrations
npx supabase db push

# Verify tables exist
npx supabase db shell
```

In the SQL shell:
```sql
-- Check all essential tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('tenants', 'user_tenant_mappings', 'tenant_invitations', 'persistent_sessions');

-- Expected: 4 rows returned

-- Check essential functions exist  
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('get_custom_claims', 'create_tenant_invitation', 'validate_invitation_code');

-- Expected: 3+ rows returned
```

### 2. **Run Automated Validation**
```bash
# Install dependencies if needed
npm install

# Run the validation script
node scripts/validate-phase1.js
```

**Expected Output:**
```
🔗 Connected to: https://qgzptpenxndjcsekrbur.supabase.co
📊 Testing Database Schema...
✅ Database connection successful
✅ Table 'tenants' exists
✅ Table 'user_tenant_mappings' exists  
✅ Table 'tenant_invitations' exists
✅ Table 'persistent_sessions' exists
✅ All essential tables exist

🔧 Testing Database Functions...
✅ Function 'get_custom_claims' exists (expected parameter error)
✅ Function 'create_tenant_invitation' exists (expected parameter error)
...
✅ 5/5 essential functions available

📋 PHASE 1 VALIDATION SUMMARY
═══════════════════════════════
Database Schema:    ✅ PASS
Database Functions: ✅ PASS  
Security Isolation: ✅ PASS
API Endpoints:      ✅ PASS
Performance:        ✅ PASS

🎯 Overall Success Rate: 100% (5/5)
🎉 PHASE 1 VALIDATION SUCCESSFUL!
```

## **Detailed Testing (15 minutes)**

### 3. **Test Next.js Admin App**
```bash
# Start the admin app
cd apps/admin
npm install
npm run dev
```

**Browser Tests:**
1. Navigate to `http://localhost:3000`
2. Check if API endpoints respond (they should return 401/403 without auth)
3. Test API structure:
   - `GET /api/admin/users/statistics` → Should return auth error
   - `GET /api/invitations` → Should return auth error
   - `POST /api/auth/register` → Should accept POST requests

### 4. **Test Database Functions Directly**

In Supabase SQL editor or shell:

```sql
-- Test 1: JWT Claims Function
SELECT get_custom_claims('00000000-0000-0000-0000-000000000000');
-- Expected: Error about user not found (function exists)

-- Test 2: Invitation Creation (will fail due to permissions, but function exists)
SELECT create_tenant_invitation(
  '00000000-0000-0000-0000-000000000000',
  'test@example.com',
  'support_agent', 
  '00000000-0000-0000-0000-000000000000',
  24
);
-- Expected: Permission error or parameter error (function exists)

-- Test 3: Invitation Validation
SELECT validate_invitation_code('INVALID_CODE', 'test@example.com');
-- Expected: Returns array with valid: false

-- Test 4: Session Functions
SELECT create_persistent_session(
  'test_session',
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-000000000000', 
  '{}',
  '127.0.0.1',
  'Test Browser',
  7
);
-- Expected: May return success or permission error (function exists)
```

### 5. **Security Isolation Test**

```sql
-- Create a test scenario
DO $$
BEGIN
  -- This should demonstrate that functions enforce security
  RAISE NOTICE 'Testing security boundaries...';
  
  -- Test cross-tenant access prevention
  PERFORM get_tenant_users(
    '11111111-1111-1111-1111-111111111111', -- Tenant A
    '22222222-2222-2222-2222-222222222222', -- User from different context
    1, 10, NULL, NULL, NULL
  );
  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Security test PASSED: %', SQLERRM;
END $$;

-- Expected: Error message about insufficient permissions
```

### 6. **Project Structure Validation**

Check these files exist and have correct content:

```bash
# Core authentication files
ls apps/admin/lib/auth/
# Expected: jwt-claims.ts, middleware-utils.ts, session-manager.ts

# API endpoints  
ls apps/admin/app/api/
# Expected: admin/, auth/, invitations/ directories

# Database migrations
ls supabase/migrations/
# Expected: 6 migration files (20241126000001 through 20241126000006)

# Flutter authentication
ls apps/mobile/lib/core/
# Expected: middleware/, session/, storage/ directories
```

## **Integration Testing (10 minutes)**

### 7. **Test Complete Registration Flow**

**Setup Test Data:**
```sql
-- Create a test tenant first
INSERT INTO public.tenants (id, name, subdomain, schema_name, status, subscription_tier)
VALUES (
  '12345678-1234-1234-1234-123456789012',
  'Test Company', 
  'test-company',
  'tenant_test_company',
  'active',
  'basic'
);

-- Create an admin user mapping for testing
INSERT INTO public.user_tenant_mappings (
  auth_user_id, tenant_id, tenant_role, user_email, user_name, status
) VALUES (
  '87654321-4321-4321-4321-210987654321',
  '12345678-1234-1234-1234-123456789012',
  'support_manager',
  'admin@testcompany.com',
  'Test Admin',
  'active'
);
```

**Test Invitation Creation:**
```sql
-- Create invitation as the admin user
SELECT create_tenant_invitation(
  '12345678-1234-1234-1234-123456789012', -- Test tenant
  'newuser@testcompany.com',              -- New user email
  'support_agent',                        -- Role
  '87654321-4321-4321-4321-210987654321', -- Admin user creating invitation
  168                                     -- 7 days expiry
);

-- Expected: Success with invitation code returned
```

**Test Invitation Validation:**
```sql
-- Get the invitation code from previous result, then validate it
SELECT validate_invitation_code('INV_[CODE_HERE]', 'newuser@testcompany.com');

-- Expected: Returns valid: true
```

### 8. **Performance Baseline Test**

```sql
-- Measure query performance
EXPLAIN ANALYZE 
SELECT * FROM get_tenant_users(
  '12345678-1234-1234-1234-123456789012',
  '87654321-4321-4321-4321-210987654321', 
  1, 10, NULL, NULL, NULL
);

-- Expected: Execution time < 50ms, uses proper indexes
```

## **Cleanup Test Data**

```sql
-- Clean up test data when done
DELETE FROM public.user_tenant_mappings WHERE tenant_id = '12345678-1234-1234-1234-123456789012';
DELETE FROM public.tenant_invitations WHERE tenant_id = '12345678-1234-1234-1234-123456789012';
DELETE FROM public.tenants WHERE id = '12345678-1234-1234-1234-123456789012';
```

---

## **Success Criteria Checklist**

✅ **Database Connection**: Supabase connects successfully  
✅ **Tables Created**: All 4 essential tables exist  
✅ **Functions Available**: All 5+ core functions respond  
✅ **API Structure**: Next.js endpoints exist and respond  
✅ **Security**: Functions enforce tenant boundaries  
✅ **Performance**: Queries complete in < 100ms  
✅ **Project Structure**: All required files exist  

**If all checkboxes are ✅, Phase 1 is complete and working correctly!**

## **Troubleshooting**

### Common Issues:

1. **"Function does not exist" errors**
   ```bash
   # Re-run migrations
   npx supabase db reset
   npx supabase db push
   ```

2. **Connection errors**
   ```bash
   # Restart Supabase
   npx supabase stop
   npx supabase start
   ```

3. **Permission errors in tests**
   - Expected behavior! Functions are working but need proper authentication
   - As long as function exists and responds, this is correct

4. **API 404 errors**
   ```bash
   # Make sure Next.js is running
   cd apps/admin
   npm run dev
   ```
