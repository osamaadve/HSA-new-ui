-- =====================================================
-- UPDATE SESSION TIMEOUT TO MATCH PLATFORM MESSAGING WINDOW
-- =====================================================
--
-- Problem: Default 30-minute session timeout creates too many sessions
-- for the same customer conversation. A customer chatting every hour
-- gets a new session each time.
--
-- Solution: Set session timeout per-channel to match the platform's
-- free messaging window:
--   - WhatsApp:  24 hours (matches 24h free window)
--   - Messenger: 24 hours (matches 24h standard window)
--   - Instagram: 24 hours (matches 24h standard window)
--   - Telegram:  24 hours (no window limit, but 24h is reasonable)
--   - TikTok:    24 hours (matches 24h window)
--   - Web chat:  30 minutes (web sessions are shorter by nature)
--
-- This means: 1 session = 1 conversation window = 1 billing cycle
-- Benefits:
--   - Fewer sessions in the manager's conversation list
--   - Complete conversation history in one session
--   - Session lifecycle matches platform billing window
--   - Manager sees the full picture when reviewing
-- =====================================================

-- Update default session_timeout_minutes in messaging_channels auth_settings
-- from 30 to 1440 (24 hours) for all social platforms

UPDATE template.messaging_channels
SET auth_settings = jsonb_set(
    COALESCE(auth_settings, '{}'::jsonb),
    '{session_timeout_minutes}',
    '1440'::jsonb
)
WHERE channel_type IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
AND (
    auth_settings->>'session_timeout_minutes' IS NULL
    OR (auth_settings->>'session_timeout_minutes')::integer < 1440
);

-- Also update the SESSION_TIMEOUT_MINUTES default in the webhook handlers
-- This is done via the auth_settings in messaging_channels config,
-- but we also need to update the fallback default in the code.
-- The webhook handlers use: channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
-- We change SESSION_TIMEOUT_MINUTES from 30 to 1440 in the code.

DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  SESSION TIMEOUT UPDATED TO 24 HOURS                        ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  All social platform channels now use 1440 min (24h)        ║';
    RAISE NOTICE '║  timeout instead of 30 min. This means:                     ║';
    RAISE NOTICE '║    - 1 session = 1 conversation window                      ║';
    RAISE NOTICE '║    - Complete history in one view                            ║';
    RAISE NOTICE '║    - Matches platform messaging window                      ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  NOTE: Also update SESSION_TIMEOUT_MINUTES in               ║';
    RAISE NOTICE '║  webhook handlers from 30 to 1440                           ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
