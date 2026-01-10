-- =====================================================
-- URGENT FIX: Insert WhatsApp messaging channel
-- Run this in Supabase SQL Editor
-- =====================================================

-- First check if a WhatsApp channel exists
DO $$
DECLARE
    v_channel_exists boolean;
    v_config jsonb;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM tenant_nojomarwa.messaging_channels 
        WHERE channel_type = 'whatsapp'
    ) INTO v_channel_exists;
    
    IF v_channel_exists THEN
        RAISE NOTICE 'WhatsApp channel exists, updating session_name to default...';
        
        UPDATE tenant_nojomarwa.messaging_channels 
        SET 
            session_name = 'default',
            config = COALESCE(config, '{}'::jsonb) || '{"waha_session_name": "default"}'::jsonb,
            updated_at = NOW()
        WHERE channel_type = 'whatsapp';
    ELSE
        RAISE NOTICE 'WhatsApp channel does NOT exist, creating new one...';
        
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
        ) VALUES (
            gen_random_uuid(),
            'whatsapp',
            'waha',
            true,  -- Enabled
            'default',  -- Session name for WAHA Core
            '{
                "waha_server_url": "http://localhost:3000",
                "waha_session_name": "default",
                "waha_api_key": "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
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
        );
    END IF;
END $$;

-- =====================================================
-- Verification: Show the WhatsApp channel
-- =====================================================

SELECT 
    id,
    channel_type,
    provider_type,
    is_enabled,
    session_name,
    config->>'waha_session_name' as waha_session_name,
    config->>'waha_server_url' as waha_server_url,
    created_at,
    updated_at
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';
