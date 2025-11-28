# Remote Supabase Database Testing Guide

**For Phase 2 Tenant Provisioning System**

---

## 🎯 Remote Database Setup Steps

### **1. Apply Migration to Remote Supabase**

#### **Method A: Supabase Dashboard (Recommended)**

1. Open your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Copy the entire content from:
   ```
   supabase/migrations/20241128000001_tenant_provisioning_functions.sql
   ```
4. Paste into SQL Editor
5. Click **"Run"** to execute

#### **Method B: Direct SQL Execution**

Execute these key functions in your remote database:

```sql
-- 1. Create tenant with schema function
CREATE OR REPLACE FUNCTION create_tenant_with_schema(
    tenant_name TEXT,
    tenant_subdomain TEXT,
    tenant_plan TEXT DEFAULT 'starter',
    owner_user_id UUID,
    owner_email TEXT,
    owner_name TEXT,
    company_size TEXT DEFAULT NULL,
    industry TEXT DEFAULT NULL
) RETURNS JSON AS $$
-- [Full function code from migration file]
```

---

## 🧪 Testing Steps

### **Step 1: Verify Functions Exist**

Run in Supabase SQL Editor:

```sql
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

**Expected Result:** 4 functions should be listed

---

### **Step 2: Test Basic Tenant Creation**

Run in Supabase SQL Editor:

```sql
-- Test tenant creation
SELECT create_tenant_with_schema(
    'Test Company',           -- tenant_name
    'testco123',             -- tenant_subdomain
    'starter',               -- tenant_plan
    'your-auth-user-id-here',-- owner_user_id (replace with real ID)
    'owner@testco.com',      -- owner_email
    'John Doe',              -- owner_name
    'small',                 -- company_size
    'technology'             -- industry
);
```

**Replace `'your-auth-user-id-here'` with an actual user ID from your auth.users table**

---

### **Step 3: Verify Tenant Creation**

Check if tenant was created:

```sql
SELECT
    id,
    name,
    subdomain,
    schema_name,
    plan,
    status,
    created_at
FROM public.tenants
WHERE subdomain = 'testco123';
```

Check user mapping:

```sql
SELECT
    utm.*,
    t.name as tenant_name
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON t.id = utm.tenant_id
WHERE t.subdomain = 'testco123';
```

---

### **Step 4: Test API Endpoint**

#### **Start Development Server**

```bash
cd apps/admin
npm run dev
```

#### **Test API Call**

Use a tool like Postman or curl:

```bash
# Test GET /api/admin/tenants
curl -X GET "http://localhost:3000/api/admin/tenants" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Test POST /api/admin/tenants
curl -X POST "http://localhost:3000/api/admin/tenants" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "name": "API Test Company",
    "subdomain": "apitest456",
    "plan": "professional",
    "owner_email": "api@test.com",
    "owner_name": "API Test User",
    "company_size": "medium",
    "industry": "saas"
  }'
```

---

## 🔧 Configuration for Remote DB

### **Environment Variables**

Ensure your `.env.local` has correct remote Supabase settings:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### **Database Connection**

The TypeScript code automatically connects to your remote database using these environment variables.

---

## 🚨 Troubleshooting

### **Problem: Functions Don't Exist**

**Solution:** Re-run the migration SQL in Supabase dashboard

### **Problem: Permission Denied**

**Solution:** Ensure you're using the correct service role key and user has proper permissions

### **Problem: CORS Errors**

**Solution:** Check that your domain is added to Supabase allowed origins

### **Problem: Auth User Not Found**

**Solution:**

1. Get a real user ID from auth.users table:
   ```sql
   SELECT id, email FROM auth.users LIMIT 5;
   ```
2. Use one of these IDs in your tests

---

## 📊 Validation Checklist

### **Database Functions:**

- [ ] `create_tenant_with_schema` exists and executes
- [ ] `validate_tenant_provisioning` exists
- [ ] `cleanup_failed_provisioning` exists
- [ ] `get_tenant_provisioning_status` exists

### **API Endpoints:**

- [ ] `GET /api/admin/tenants` returns tenant list
- [ ] `POST /api/admin/tenants` creates new tenant
- [ ] Authentication works with remote database
- [ ] Validation errors are handled properly

### **Data Integrity:**

- [ ] Tenant record created in `public.tenants`
- [ ] User mapping created in `public.user_tenant_mapping`
- [ ] Audit log created in `public.audit_logs`
- [ ] No orphaned data on creation failure

---

## 🎯 Success Metrics

### **Performance Targets:**

- ✅ Tenant creation under 5 seconds
- ✅ API response under 2 seconds
- ✅ Database function execution under 1 second

### **Functionality Targets:**

- ✅ End-to-end tenant provisioning works
- ✅ Validation prevents duplicate subdomains
- ✅ Error handling and rollback works
- ✅ Audit trail is complete

---

## 📝 Next Steps After Testing

### **When Basic Testing Passes:**

1. ✅ Mark Task 2.1.1 as complete
2. 🔄 Move to Task 2.1.2: Context Management System
3. 🔄 Begin tenant management UI development
4. 🔄 Implement middleware integration

### **If Issues Found:**

1. 🔍 Debug and fix issues
2. 📝 Document solutions
3. 🧪 Re-test until passing
4. ✅ Then proceed to next task

---

## 💡 Remote Database Tips

### **Monitoring:**

- Use Supabase Dashboard logs for debugging
- Check "Database" → "Logs" for function execution
- Monitor API performance in "API" section

### **Backup:**

- Supabase handles automatic backups
- Consider point-in-time recovery for testing

### **Security:**

- Row Level Security (RLS) is enforced
- Service role bypasses RLS for admin functions
- Regular user tokens respect RLS policies

---

**Ready to test the tenant provisioning system on your remote Supabase database!** 🚀

**Remember: Apply the migration first, then test the API endpoints.** ⚡
