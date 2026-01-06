-- =====================================================
-- QUICK REFERENCE - TENANT OPERATIONS
-- =====================================================
-- Common tenant management queries and operations
-- =====================================================

-- =====================================================
-- 1. CREATE A NEW TENANT
-- =====================================================

/*
SELECT create_tenant_with_schema(
    'Company Name',          -- tenant_name
    'subdomain',             -- tenant_subdomain (lowercase, alphanumeric + hyphens)
    'uuid-here'::UUID,       -- owner_user_id
    'email@example.com',     -- owner_email
    'Owner Name',            -- owner_name
    'professional',          -- subscription_tier (starter/professional/enterprise)
    'medium',                -- company_size (optional)
    'technology'             -- industry (optional)
);
*/

-- =====================================================
-- 2. LIST ALL TENANTS
-- =====================================================

SELECT 
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    provisioning_status,
    created_at
FROM public.tenants
ORDER BY created_at DESC;

-- =====================================================
-- 3. GET TENANT BY SUBDOMAIN
-- =====================================================

-- \set subdomain 'mycompany'

SELECT 
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    provisioning_status,
    settings,
    features,
    created_at
FROM public.tenants
WHERE subdomain = :'subdomain';
-- WHERE subdomain = 'mycompany';  -- Or use literal value

-- =====================================================
-- 4. CHECK IF TENANT SCHEMA EXISTS
-- =====================================================

SELECT 
    t.subdomain,
    t.schema_name,
    CASE 
        WHEN s.schema_name IS NOT NULL THEN 'EXISTS ✓'
        ELSE 'MISSING ✗'
    END as schema_status,
    (
        SELECT COUNT(*) 
        FROM information_schema.tables 
        WHERE table_schema = t.schema_name
    ) as table_count
FROM public.tenants t
LEFT JOIN information_schema.schemata s ON t.schema_name = s.schema_name
WHERE t.subdomain = :'subdomain';
-- WHERE t.subdomain = 'mycompany';

-- =====================================================
-- 5. LIST USERS IN A TENANT
-- =====================================================

SELECT 
    utm.user_id,
    utm.role,
    utm.is_active,
    utm.joined_at,
    t.name as tenant_name,
    t.subdomain
FROM public.user_tenant_mapping utm
JOIN public.tenants t ON utm.tenant_id = t.id
WHERE t.subdomain = :'subdomain'
-- WHERE t.subdomain = 'mycompany'
ORDER BY utm.joined_at;

-- =====================================================
-- 6. COUNT DATA IN TENANT SCHEMA
-- =====================================================

DO $$
DECLARE
    v_schema TEXT := 'tenant_' || :'subdomain';  -- or 'tenant_mycompany'
    v_table TEXT;
    v_count BIGINT;
BEGIN
    RAISE NOTICE 'Data counts for schema: %', v_schema;
    RAISE NOTICE '================================';
    
    FOR v_table IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = v_schema
        ORDER BY table_name
    LOOP
        EXECUTE format('SELECT COUNT(*) FROM %I.%I', v_schema, v_table) INTO v_count;
        RAISE NOTICE '  %.%: % rows', v_schema, v_table, v_count;
    END LOOP;
END $$;

-- =====================================================
-- 7. UPDATE TENANT SUBSCRIPTION TIER
-- =====================================================

/*
UPDATE public.tenants
SET 
    subscription_tier = 'enterprise',
    features = jsonb_set(
        features,
        '{api_access}',
        'true'::jsonb
    ),
    updated_at = NOW()
WHERE subdomain = 'mycompany';
*/

-- =====================================================
-- 8. DEACTIVATE A TENANT (SOFT DELETE)
-- =====================================================

/*
UPDATE public.tenants
SET 
    status = 'suspended',
    updated_at = NOW()
WHERE subdomain = 'mycompany';
*/

-- =====================================================
-- 9. REACTIVATE A TENANT
-- =====================================================

/*
UPDATE public.tenants
SET 
    status = 'active',
    updated_at = NOW()
WHERE subdomain = 'mycompany';
*/

-- =====================================================
-- 10. GET TENANT AUDIT TRAIL
-- =====================================================

SELECT 
    al.id,
    al.action,
    al.table_name,
    al.changes,
    al.created_at
FROM public.audit_logs al
JOIN public.tenants t ON al.tenant_id = t.id
WHERE t.subdomain = :'subdomain'
-- WHERE t.subdomain = 'mycompany'
ORDER BY al.created_at DESC
LIMIT 50;

-- =====================================================
-- 11. CHECK TENANT PROVISIONING STATUS
-- =====================================================

SELECT 
    subdomain,
    provisioning_status,
    provisioning_error,
    created_at,
    EXTRACT(EPOCH FROM (NOW() - created_at))/60 as minutes_since_creation
FROM public.tenants
WHERE provisioning_status != 'completed'
ORDER BY created_at DESC;

-- =====================================================
-- 12. LIST ALL TENANT SCHEMAS
-- =====================================================

SELECT 
    schema_name,
    schema_owner,
    (
        SELECT COUNT(*) 
        FROM information_schema.tables 
        WHERE table_schema = s.schema_name
    ) as table_count
FROM information_schema.schemata s
WHERE schema_name LIKE 'tenant_%'
ORDER BY schema_name;

-- =====================================================
-- 13. FIND ORPHANED SCHEMAS (schema exists but no tenant record)
-- =====================================================

SELECT 
    s.schema_name,
    'ORPHANED - No tenant record' as status
FROM information_schema.schemata s
WHERE s.schema_name LIKE 'tenant_%'
    AND NOT EXISTS (
        SELECT 1 FROM public.tenants t 
        WHERE t.schema_name = s.schema_name
    );

-- =====================================================
-- 14. FIND MISSING SCHEMAS (tenant record exists but no schema)
-- =====================================================

SELECT 
    t.subdomain,
    t.schema_name,
    t.provisioning_status,
    'MISSING SCHEMA' as status
FROM public.tenants t
WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.schemata s
    WHERE s.schema_name = t.schema_name
);

-- =====================================================
-- 15. GET TENANT STATISTICS
-- =====================================================

SELECT 
    subscription_tier,
    status,
    COUNT(*) as tenant_count,
    COUNT(CASE WHEN provisioning_status = 'completed' THEN 1 END) as provisioned,
    COUNT(CASE WHEN provisioning_status = 'failed' THEN 1 END) as failed,
    AVG(EXTRACT(EPOCH FROM (NOW() - created_at))/86400)::NUMERIC(10,2) as avg_age_days
FROM public.tenants
GROUP BY subscription_tier, status
ORDER BY subscription_tier, status;

-- =====================================================
-- 16. VERIFY TEMPLATE SCHEMA
-- =====================================================

SELECT 
    'Template Schema' as info,
    (
        SELECT COUNT(*) 
        FROM information_schema.tables 
        WHERE table_schema = 'template'
    ) as table_count,
    (
        SELECT COUNT(*) 
        FROM template.ticket_priorities
    ) as priorities,
    (
        SELECT COUNT(*) 
        FROM template.ticket_categories
    ) as categories;

-- =====================================================
-- 17. CLONE SCHEMA MANUALLY (Advanced)
-- =====================================================

/*
SELECT clone_schema(
    'template',              -- source schema
    'tenant_newcompany',     -- target schema
    true                     -- include seed data
);
*/

-- =====================================================
-- 18. SET TENANT CONTEXT FOR QUERIES
-- =====================================================

/*
-- Set context to specific tenant
SELECT set_tenant_context_schema(
    (SELECT id FROM public.tenants WHERE subdomain = 'mycompany'),
    (SELECT schema_name FROM public.tenants WHERE subdomain = 'mycompany'),
    'user-uuid'::UUID,
    'support_agent'
);

-- Now queries will use the tenant's schema
-- Check current context
SELECT 
    current_setting('app.current_tenant_id', true) as tenant_id,
    current_setting('app.current_schema', true) as schema_name,
    current_setting('app.current_user_id', true) as user_id,
    current_setting('app.current_user_role', true) as role;

-- Clear context
SELECT clear_tenant_context();
*/

-- =====================================================
-- 19. SEARCH ACROSS ALL TENANT SCHEMAS
-- =====================================================

/*
-- Example: Find all tickets with specific keyword across all tenants
DO $$
DECLARE
    v_schema TEXT;
    v_count BIGINT;
    v_total BIGINT := 0;
BEGIN
    FOR v_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        EXECUTE format(
            'SELECT COUNT(*) FROM %I.tickets WHERE subject ILIKE ''%%urgent%%''',
            v_schema
        ) INTO v_count;
        
        IF v_count > 0 THEN
            RAISE NOTICE 'Schema %: % tickets', v_schema, v_count;
            v_total := v_total + v_count;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Total: % tickets across all tenants', v_total;
END $$;
*/

-- =====================================================
-- 20. BACKUP TENANT DATA (Generate commands)
-- =====================================================

/*
-- Generate pg_dump commands for each tenant schema
SELECT format(
    'pg_dump -h localhost -U postgres -n %s -f backup_%s_%s.sql dbname',
    schema_name,
    subdomain,
    to_char(NOW(), 'YYYYMMDD')
) as backup_command
FROM public.tenants
WHERE status = 'active'
ORDER BY subdomain;
*/

-- =====================================================
-- NOTES
-- =====================================================

/*
IMPORTANT REMINDERS:

1. Always use parameterized queries or prepared statements in production
2. Never hard-code credentials or sensitive data
3. Test schema changes on template schema first
4. Backup before bulk operations
5. Use transactions for multi-step operations
6. Monitor provisioning_status for failed creations
7. Keep audit logs for compliance
8. Regularly verify schema integrity
9. Plan for schema migrations when updating template
10. Consider impact of schema changes on existing tenants

SUBSCRIPTION TIERS:
- starter: Basic features, tickets, teams
- professional: + Reports, advanced teams
- enterprise: + API access, AI features

TENANT STATUS:
- active: Normal operation
- suspended: Temporarily disabled
- pending: Awaiting activation

PROVISIONING STATUS:
- pending: Not started
- in_progress: Being provisioned
- completed: Successfully provisioned
- failed: Provisioning failed (check provisioning_error)
*/
