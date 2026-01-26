-- Unlink WAHA from tenant_nojomarwa
-- This will disable the WhatsApp channel and clear WAHA configuration
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

-- Step 1: Disable and clear WAHA configuration
UPDATE tenant_nojomarwa.messaging_channels
SET 
    config = jsonb_build_object(
        'waha_server_url', null,
        'waha_api_key', null
    ),
    is_enabled = false,
    provider_type = null,
    session_name = null,
    updated_at = now()
WHERE channel_type = 'whatsapp';

-- Step 2: Verify the channel is disabled
SELECT 
    id,
    channel_type,
    provider_type,
    session_name,
    is_enabled,
    config->>'waha_server_url' as waha_url,
    config->>'waha_api_key' as waha_api_key_set,
    updated_at
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';

-- Step 3: Optional - Check if there are any active conversations that need cleanup
SELECT 
    COUNT(*) as active_whatsapp_conversations
FROM tenant_nojomarwa.conversations
WHERE channel_id IN (
    SELECT id 
    FROM tenant_nojomarwa.messaging_channels 
    WHERE channel_type = 'whatsapp'
)
AND status != 'closed';
