# 🚀 HSA System Deployment Guide

## Prerequisites

1. **Supabase Account**: Sign up at [supabase.com](https://supabase.com)
2. **Supabase CLI**: Install the Supabase CLI
3. **Node.js**: Version 18 or higher
4. **Git**: For version control

## Step-by-Step Deployment

### 1. Create Supabase Project

```bash
# Install Supabase CLI (if not installed)
npm install -g @supabase/cli

# Login to Supabase
npx supabase login

# Initialize project (if not done)
cd d:/Projects/Web/HSA
npx supabase init

# Link to your Supabase project (create one first in dashboard)
npx supabase link --project-ref YOUR_PROJECT_ID
```

### 2. Configure Environment

```bash
# Copy environment template
cp supabase/.env.example supabase/.env

# Edit .env file with your Supabase credentials
# Get these from your Supabase project dashboard > Settings > API
```

Required environment variables:
```env
SUPABASE_PROJECT_ID=your_project_id
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### 3. Deploy Database Schema

```bash
# Start local Supabase (for testing)
npx supabase start

# Apply all migrations to local instance
npx supabase db reset

# Validate local deployment
npx supabase db shell
```

In the database shell, run validation:
```sql
-- Validate deployment
SELECT * FROM validate_deployment();

-- Check system health
SELECT * FROM get_system_health();

-- Run comprehensive tests
SELECT generate_deployment_report();
```

### 4. Deploy to Production

```bash
# Push migrations to your Supabase project
npx supabase db push

# Deploy Edge Functions
npx supabase functions deploy set-tenant-context
npx supabase functions deploy provision-tenant

# Verify deployment
npx supabase functions list
```

### 5. Seed Initial Data

```bash
# Apply seed data (creates demo tenants)
npx supabase db shell < supabase/seed.sql
```

### 6. Configure Admin Application

```bash
# Navigate to admin app
cd apps/admin

# Install dependencies
npm install

# Copy environment template
cp .env.local.example .env.local

# Edit .env.local with your Supabase credentials
```

Required admin app environment:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DOMAIN=localhost:3000
```

### 7. Start Development Server

```bash
# From the admin directory
npm run dev
```

Your admin dashboard will be available at:
- **Main Dashboard**: http://localhost:3000
- **Demo Tenant**: http://demo.localhost:3000
- **TechCorp Tenant**: http://techcorp.localhost:3000

## Validation Checklist

### ✅ Database Deployment Validation

Run these queries in your Supabase SQL editor:

```sql
-- 1. Validate deployment completeness
SELECT * FROM validate_deployment();

-- 2. Check system health
SELECT * FROM get_system_health();

-- 3. Run deployment tests
SELECT * FROM run_deployment_tests();

-- 4. Generate comprehensive report
SELECT generate_deployment_report();

-- 5. View system status
SELECT * FROM system_status;
```

Expected results:
- All validation checks should return "PASS"
- System health should show "GOOD" or "INFO" status
- Deployment tests should all pass
- At least 3 demo tenants should be visible

### ✅ Tenant Creation Test

Test tenant provisioning via Edge Function:

```bash
curl -X POST "https://your-project-id.supabase.co/functions/v1/provision-tenant" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Company",
    "subdomain": "test123",
    "admin_email": "admin@test.com",
    "mode": "single",
    "subscription_tier": "professional"
  }'
```

Expected response:
```json
{
  "success": true,
  "message": "Tenant provisioned successfully",
  "tenant": {
    "id": "uuid",
    "name": "Test Company",
    "subdomain": "test123",
    "schema_name": "tenant_test123",
    "login_url": "https://test123.yourdomain.com"
  }
}
```

### ✅ Schema Isolation Test

Verify tenant isolation:

```sql
-- Set context to demo tenant
SELECT set_tenant_context('tenant_demo');

-- Should show demo tenant data only
SELECT COUNT(*) FROM tickets;

-- Set context to techcorp tenant
SELECT set_tenant_context('tenant_techcorp');

-- Should show different data
SELECT COUNT(*) FROM tickets;
```

### ✅ Authentication Test

1. Visit http://demo.localhost:3000
2. Try logging in with demo credentials:
   - Email: `admin@demo.hsa.local`
   - Password: Set during deployment

3. Verify:
   - Tenant context is properly set
   - Navigation works
   - User permissions are correct

## Troubleshooting

### Common Issues

**1. Migration Errors**
```bash
# Check migration status
npx supabase migration list

# Repair if needed
npx supabase migration repair <version>
```

**2. Edge Function Deploy Errors**
```bash
# Check function logs
npx supabase functions logs set-tenant-context

# Re-deploy specific function
npx supabase functions deploy provision-tenant --no-verify-jwt
```

**3. Schema Context Issues**
```sql
-- Check if context functions exist
SELECT proname FROM pg_proc WHERE proname LIKE '%tenant%';

-- Verify schema exists
SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant_%';
```

**4. Authentication Issues**
- Verify SUPABASE_ANON_KEY is correct
- Check auth settings in Supabase dashboard
- Ensure RLS policies are properly configured

### Monitoring Queries

```sql
-- Monitor active tenants
SELECT 
    name, 
    subdomain, 
    status, 
    created_at 
FROM public.tenants 
ORDER BY created_at DESC;

-- Check system performance
SELECT * FROM system_status;

-- View recent audit logs
SELECT 
    schema_name,
    action,
    table_name,
    created_at
FROM public.audit_logs 
ORDER BY created_at DESC 
LIMIT 20;
```

## Production Deployment Notes

### Supabase Pro Setup
1. Upgrade to Supabase Pro plan
2. Configure custom domain
3. Set up SSL certificates
4. Enable point-in-time recovery
5. Configure automated backups

### Performance Optimization
1. Enable connection pooling
2. Set up read replicas if needed
3. Monitor database performance metrics
4. Optimize queries based on usage patterns

### Security Hardening
1. Review and update RLS policies
2. Enable audit logging
3. Configure rate limiting
4. Set up monitoring and alerts
5. Regular security updates

## Next Steps After Deployment

1. **Complete Phase 1.6**: Documentation & API docs
2. **Start Task 1.3**: Set up CI/CD pipeline
3. **Begin Phase 2**: Complete remaining Edge Functions
4. **Implement Phase 3**: Build remaining dashboard features
5. **Test multi-tenant functionality** thoroughly

## Support

If you encounter issues:
1. Check the troubleshooting section above
2. Review Supabase logs in the dashboard
3. Check the GitHub repository for updates
4. Contact the development team

---

**🎉 Congratulations! Your HSA multi-tenant system is now deployed and ready for development and testing.**
