-- Configure WAHA for tenant_taiz with current ngrok URL
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

-- Step 1: Update or insert WhatsApp channel configuration
INSERT INTO tenant_taiz.messaging_channels (
    channel_type,
    provider_type,
    session_name,
    is_enabled,
    config,
    created_at,
    updated_at
)
VALUES (
    'whatsapp',
    'waha',
    'default',
    true,
    jsonb_build_object(
        'waha_server_url', 'https://unfamiliar-georgeanna-supervenient.ngrok-free.dev',
        'waha_api_key', '7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f'
    ),
    now(),
    now()
)
ON CONFLICT (channel_type) 
DO UPDATE SET
    config = jsonb_set(
        jsonb_set(
            COALESCE(messaging_channels.config, '{}'::jsonb),
            '{waha_server_url}',
            '"https://unfamiliar-georgeanna-supervenient.ngrok-free.dev"'::jsonb
        ),
        '{waha_api_key}',
        '"7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"'::jsonb
    ),
    provider_type = 'waha',
    session_name = 'default',
    is_enabled = true,
    updated_at = now();

-- Step 2: Verify the configuration
SELECT 
    id,
    channel_type,
    provider_type,
    session_name,
    is_enabled,
    config->>'waha_server_url' as waha_url,
    config->>'waha_api_key' as api_key_set,
    created_at,
    updated_at
FROM tenant_taiz.messaging_channels
WHERE channel_type = 'whatsapp';

-- Step 3: Check if webhook is configured (optional)
SELECT 
    config->>'webhook_url' as webhook_url,
    config->>'webhook_secret' as webhook_secret_set
FROM tenant_taiz.messaging_channels
WHERE channel_type = 'whatsapp';
