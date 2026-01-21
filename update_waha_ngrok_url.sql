-- Update WAHA configuration with ngrok URL
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

UPDATE tenant_nojomarwa.messaging_channels
SET 
    config = jsonb_set(
        jsonb_set(
            COALESCE(config, '{}'::jsonb),
            '{waha_server_url}',
            '"https://unfamiliar-georgeanna-supervenient.ngrok-free.dev"'::jsonb
        ),
        '{waha_api_key}',
        '"7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"'::jsonb
    ),
    provider_type = 'waha',
    session_name = 'default',
    is_enabled = true,
    updated_at = now()
WHERE channel_type = 'whatsapp';

-- Verify the update
SELECT 
    config->>'waha_server_url' as waha_url,
    session_name,
    is_enabled,
    updated_at
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';
