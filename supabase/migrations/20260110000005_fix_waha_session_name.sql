-- =====================================================
-- Migration: 20260110000005_fix_waha_session_name.sql
-- Purpose: Fix WAHA session name for Core version
-- =====================================================
-- WAHA Core only supports session name "default"
-- Custom session names require WAHA Plus license
-- =====================================================

-- Update messaging_channels session_name to 'default'
UPDATE tenant_nojomarwa.messaging_channels 
SET 
    session_name = 'default',
    config = COALESCE(config, '{}'::jsonb) || '{"waha_session_name": "default"}'::jsonb,
    updated_at = NOW()
WHERE channel_type = 'whatsapp';

-- Insert WhatsApp channel if it doesn't exist
INSERT INTO tenant_nojomarwa.messaging_channels (
    id,
    channel_type,
    provider_type,
    is_enabled,
    session_name,
    config,
    auth_settings,
    rate_limits,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    'whatsapp',
    'waha',
    false,  -- Disabled by default until configured
    'default',
    '{
        "waha_server_url": "http://localhost:3000",
        "waha_session_name": "default"
    }'::jsonb,
    '{
        "allow_guest_tickets": true,
        "require_name_for_guest": true,
        "session_timeout_minutes": 30,
        "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟",
        "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟"
    }'::jsonb,
    '{
        "messages_per_minute": 30,
        "messages_per_hour": 500,
        "messages_per_day": 1000
    }'::jsonb,
    NOW(),
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_nojomarwa.messaging_channels 
    WHERE channel_type = 'whatsapp'
);

-- =====================================================
-- Verification
-- =====================================================

DO $$
DECLARE
    v_session_name TEXT;
BEGIN
    SELECT session_name INTO v_session_name
    FROM tenant_nojomarwa.messaging_channels
    WHERE channel_type = 'whatsapp'
    LIMIT 1;
    
    IF v_session_name = 'default' THEN
        RAISE NOTICE '✅ WhatsApp session_name correctly set to: default';
    ELSE
        RAISE WARNING '❌ WhatsApp session_name is: %, expected: default', v_session_name;
    END IF;
END $$;
