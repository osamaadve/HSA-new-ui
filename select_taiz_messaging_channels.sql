-- =====================================================
-- Script to select messaging_channels for tenant_taiz
-- =====================================================

-- 1. Get the Tenant ID for context
SELECT id, schema_name, name, status
FROM public.tenants 
WHERE schema_name = 'tenant_taiz';

-- 2. Select all data from messaging_channels for tenant_taiz
SELECT 
    id,
    channel_type,
    provider,
    provider_type,
    is_enabled,
    session_name,
    phone_number,
    session_status,
    last_connected_at,
    config,
    auth_settings,
    webhook_secret,
    created_at
FROM tenant_taiz.messaging_channels;
