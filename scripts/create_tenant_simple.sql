-- =====================================================
-- SIMPLE TENANT CREATION SCRIPT
-- =====================================================
-- Quick tenant creation using the RPC function
--
-- Usage: Just update the SELECT statement below and run
-- =====================================================

-- Create tenant and show result
SELECT create_tenant_with_schema(
    'Acme Corporation',              -- tenant_name
    'acme',                          -- tenant_subdomain (lowercase, alphanumeric + hyphens)
    '00000000-0000-0000-0000-000000000000'::UUID,  -- owner_user_id
    'admin@acme.com',                -- owner_email
    'John Smith',                    -- owner_name
    'professional',                  -- subscription_tier (starter, professional, enterprise)
    'medium',                        -- company_size (optional)
    'technology'                     -- industry (optional)
) AS result;

-- Verify the tenant was created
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
ORDER BY created_at DESC 
LIMIT 1;
