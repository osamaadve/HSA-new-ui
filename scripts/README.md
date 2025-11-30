# Tenant Management SQL Scripts

This directory contains SQL scripts for managing tenants with template schema cloning.

## Prerequisites

Before using these scripts, ensure the following migrations have been applied:

1. `20241128000007_template_schema.sql` - Creates the template schema with all business tables
2. `20241128000008_clone_schema_function.sql` - Creates the `clone_schema()` function
3. `20241128000009_update_tenant_provisioning.sql` - Creates the `create_tenant_with_schema()` function

## Scripts Overview

### 1. `create_tenant.sql` - Comprehensive Tenant Creation

**Purpose:** Creates a new tenant with full validation and verification.

**Features:**

- Validates all prerequisites
- Creates tenant record
- Clones template schema
- Creates user-tenant mapping
- Provides detailed verification output

**Usage:**

```sql
-- Edit the variables in STEP 1
\set tenant_name 'Example Corp'
\set tenant_subdomain 'examplecorp'
\set owner_user_id '00000000-0000-0000-0000-000000000000'
\set owner_email 'admin@example.com'
\set owner_name 'Admin User'
\set subscription_tier 'professional'

-- Then run the script
\i create_tenant.sql
```

### 2. `create_tenant_simple.sql` - Quick Tenant Creation

**Purpose:** Simplified tenant creation for quick testing.

**Features:**

- Single RPC call
- Minimal verification
- Easy to modify

**Usage:**

```sql
-- Edit the parameters in the SELECT statement
-- Then run the script
\i create_tenant_simple.sql
```

**Example:**

```sql
SELECT create_tenant_with_schema(
    'Acme Corporation',              -- tenant_name
    'acme',                          -- tenant_subdomain
    '00000000-0000-0000-0000-000000000000'::UUID,  -- owner_user_id
    'admin@acme.com',                -- owner_email
    'John Smith',                    -- owner_name
    'professional',                  -- subscription_tier
    'medium',                        -- company_size (optional)
    'technology'                     -- industry (optional)
);
```

### 3. `list_tenants.sql` - List All Tenants

**Purpose:** Display all tenants with their schemas and statistics.

**Features:**

- Lists all tenants with details
- Shows schema existence
- Displays table counts
- Shows user counts per tenant
- Tenant statistics by tier and status

**Usage:**

```sql
\i list_tenants.sql
```

### 4. `delete_tenant.sql` - Delete Tenant and Schema

**Purpose:** Permanently delete a tenant and its entire schema.

**⚠️ WARNING:** This is a destructive operation! Use with extreme caution.

**Features:**

- Shows tenant details before deletion
- Displays all users and data
- Safe by default (deletion block commented out)
- Logs deletion in audit_logs

**Usage:**

```sql
-- 1. Edit the tenant_subdomain variable
\set tenant_subdomain 'examplecorp'

-- 2. Run the script to review tenant details
\i delete_tenant.sql

-- 3. If you're sure, uncomment the deletion block and run again
```

### 5. `verify_tenant_schema.sql` - Verify Schema Integrity

**Purpose:** Check if a tenant's schema is properly set up and matches the template.

**Features:**

- Compares table structure with template
- Verifies indexes
- Checks seed data
- Validates foreign keys
- Verifies permissions

**Usage:**

```sql
-- Edit the tenant_subdomain variable
\set tenant_subdomain 'examplecorp'

-- Run the script
\i verify_tenant_schema.sql
```

## Tenant Parameters

### Required Parameters

- **tenant_name** (TEXT): Display name for the tenant (e.g., "Acme Corporation")
- **tenant_subdomain** (TEXT): Unique subdomain identifier (lowercase, alphanumeric + hyphens, min 3 chars)
- **owner_user_id** (UUID): UUID of the owner user from Supabase auth.users
- **owner_email** (TEXT): Email address of the owner
- **owner_name** (TEXT): Full name of the owner

### Optional Parameters

- **subscription_tier** (TEXT): One of `starter`, `professional`, `enterprise` (default: `professional`)
- **company_size** (TEXT): Company size category (e.g., `small`, `medium`, `large`)
- **industry** (TEXT): Industry category (e.g., `technology`, `healthcare`, `retail`)

## What Gets Created

When you create a tenant, the following happens:

1. **Tenant Record** in `public.tenants` table

   - Generated UUID
   - Tenant name and subdomain
   - Schema name (`tenant_{subdomain}`)
   - Subscription tier and features
   - Status and provisioning status

2. **Tenant Schema** (e.g., `tenant_acme`)

   - 7 business tables cloned from template:
     - `teams`
     - `users`
     - `tickets`
     - `ticket_priorities` (with 4 default priorities)
     - `ticket_categories` (with 3 default categories)
     - `ticket_messages`
     - `attachments`
   - All indexes and constraints
   - All triggers
   - Proper permissions

3. **User-Tenant Mapping** in `public.user_tenant_mapping`

   - Links owner user to tenant
   - Assigns `support_manager` role

4. **Audit Log Entry** in `public.audit_logs`
   - Records tenant creation
   - Includes all creation details

## Subscription Tiers and Features

### Starter

- Basic ticket management
- Teams and users
- Core features

### Professional

- All Starter features
- Reports and analytics
- Advanced team management

### Enterprise

- All Professional features
- API access
- AI-powered features
- Custom integrations

## Schema Isolation

Each tenant gets its own PostgreSQL schema:

- **Template Schema**: `template` (the master schema)
- **Tenant Schemas**: `tenant_{subdomain}` (cloned from template)

This provides:

- **Physical isolation**: Data is completely separated at the database level
- **Security**: No risk of cross-tenant data leakage
- **Flexibility**: Each tenant can have schema modifications if needed
- **Performance**: Queries don't need complex WHERE clauses for tenant filtering

## Troubleshooting

### Problem: "Template schema does not exist"

**Solution:** Run migration `20241128000007_template_schema.sql`

### Problem: "clone_schema function does not exist"

**Solution:** Run migration `20241128000008_clone_schema_function.sql`

### Problem: "Subdomain already exists"

**Solution:** Use a different subdomain or delete the existing tenant first

### Problem: "Schema already exists for this subdomain"

**Solution:** The schema exists but the tenant record might not. Either:

- Delete the schema manually: `DROP SCHEMA tenant_{subdomain} CASCADE;`
- Use a different subdomain

### Problem: Tenant created but provisioning_status is 'failed'

**Solution:**

1. Check the `provisioning_error` column in the tenant record
2. Use `verify_tenant_schema.sql` to check what's missing
3. Manual cleanup: delete tenant record and schema, then try again

## Best Practices

1. **Always verify** tenant details before creation
2. **Use unique subdomains** - they're permanent identifiers
3. **Keep owner_user_id** from Supabase auth to maintain proper relationships
4. **Test first** with `verify_tenant_schema.sql` after creation
5. **Back up** before using `delete_tenant.sql`
6. **Monitor** provisioning_status for failed creations

## Examples

### Example 1: Create a Professional Tier Tenant

```sql
SELECT create_tenant_with_schema(
    'TechCorp Solutions',
    'techcorp',
    'a1b2c3d4-e5f6-7890-abcd-ef1234567890'::UUID,
    'admin@techcorp.com',
    'Jane Smith',
    'professional',
    'medium',
    'technology'
);
```

### Example 2: Create a Starter Tier Tenant

```sql
SELECT create_tenant_with_schema(
    'Small Business LLC',
    'smallbiz',
    'b2c3d4e5-f6a7-8901-bcde-f12345678901'::UUID,
    'owner@smallbiz.com',
    'John Doe',
    'starter',
    'small',
    'retail'
);
```

### Example 3: Verify a Tenant

```sql
-- Set the subdomain
\set tenant_subdomain 'techcorp'

-- Run verification
\i verify_tenant_schema.sql
```

## Support

For issues or questions:

1. Check the verification scripts first
2. Review the audit_logs table for error details
3. Ensure all prerequisite migrations are applied
4. Check PostgreSQL logs for detailed error messages
