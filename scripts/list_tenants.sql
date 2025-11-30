-- =====================================================
-- LIST ALL TENANTS WITH SCHEMA INFO
-- =====================================================
-- Shows all tenants with their schemas and statistics
-- =====================================================

\echo '=== ALL TENANTS ==='
SELECT 
    t.id,
    t.name,
    t.subdomain,
    t.schema_name,
    t.subscription_tier,
    t.status,
    t.provisioning_status,
    t.created_at,
    COUNT(DISTINCT utm.user_id) as user_count
FROM public.tenants t
LEFT JOIN public.user_tenant_mapping utm ON t.id = utm.tenant_id
GROUP BY t.id, t.name, t.subdomain, t.schema_name, t.subscription_tier, t.status, t.provisioning_status, t.created_at
ORDER BY t.created_at DESC;

\echo ''
\echo '=== TENANT SCHEMAS ==='
SELECT 
    t.name as tenant_name,
    t.subdomain,
    t.schema_name,
    s.schema_name as actual_schema,
    CASE 
        WHEN s.schema_name IS NOT NULL THEN 'EXISTS'
        ELSE 'MISSING'
    END as schema_status,
    (
        SELECT COUNT(*) 
        FROM information_schema.tables 
        WHERE table_schema = t.schema_name
    ) as table_count
FROM public.tenants t
LEFT JOIN information_schema.schemata s ON t.schema_name = s.schema_name
ORDER BY t.created_at DESC;

\echo ''
\echo '=== TENANT STATISTICS ==='
SELECT 
    subscription_tier,
    status,
    provisioning_status,
    COUNT(*) as count
FROM public.tenants
GROUP BY ROLLUP (subscription_tier, status, provisioning_status)
ORDER BY subscription_tier, status, provisioning_status;

\echo ''
\echo '=== RECENTLY CREATED TENANTS (Last 10) ==='
SELECT 
    t.name,
    t.subdomain,
    t.subscription_tier,
    t.provisioning_status,
    t.created_at,
    EXTRACT(EPOCH FROM (NOW() - t.created_at))/3600 as hours_ago
FROM public.tenants t
ORDER BY t.created_at DESC
LIMIT 10;
