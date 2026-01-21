-- =====================================================
-- Update WAHA Configuration for Local Development
-- =====================================================
-- Run this script to point messaging_channels to your local WAHA instance
-- 
-- USAGE: Run in Supabase SQL Editor (https://supabase.com/dashboard)
--
-- ARCHITECTURE:
-- ┌─────────────────┐     ┌─────────────────────┐     ┌──────────────────┐
-- │   Admin Panel   │────▶│  WAHA (localhost)   │◀────│  Supabase Edge   │
-- │ (Next.js local) │     │     Port 3005       │     │    Functions     │
-- └─────────────────┘     └─────────────────────┘     └──────────────────┘
--        Uses                    Uses                      Needs
--   localhost:3005          Gets webhooks from       PUBLIC URL or ngrok
--                           Supabase webhook URL
--
-- FOR ADMIN PANEL: Use http://localhost:3005 (runs on your machine)
-- FOR EDGE FUNCTIONS: Need PUBLIC URL since they run on Supabase Cloud
--
-- OPTIONS FOR EDGE FUNCTIONS TO REACH LOCAL WAHA:
-- 1. Use ngrok: ngrok http 3005 → gives you https://xxx.ngrok.io
-- 2. Use Cloudflare Tunnel: cloudflared tunnel
-- 3. Deploy WAHA to Render/Railway (production approach)
-- =====================================================

-- =====================================================
-- STEP 1: Update messaging_channels with LOCAL WAHA URL
-- =====================================================
-- NOTE: Replace 'tenant_nojomarwa' with your tenant schema name

-- Use ngrok public URL so both Admin Panel AND Edge Functions can reach WAHA
-- ngrok URL: https://unfamiliar-georgeanna-supervenient.ngrok-free.dev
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
    -- Webhook secret for signature verification (must match WAHA session config)
    webhook_secret = 'hsa_waha_webhook_secret_2026',
    provider_type = 'waha',
    session_name = 'default',
    is_enabled = true,
    updated_at = now()
WHERE channel_type = 'whatsapp';

-- =====================================================
-- STEP 2: Verify the update
-- =====================================================
SELECT 
    id,
    channel_type,
    provider_type,
    session_name,
    is_enabled,
    session_status,
    config->>'waha_server_url' as waha_url,
    CASE WHEN config->>'waha_api_key' IS NOT NULL THEN 'SET' ELSE 'NOT SET' END as api_key_status,
    updated_at
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';

-- =====================================================
-- STEP 3: If no record exists, INSERT one
-- =====================================================
-- Uncomment and run if the UPDATE affected 0 rows

-- INSERT INTO tenant_nojomarwa.messaging_channels (
--     channel_type,
--     provider,
--     provider_type,
--     session_name,
--     is_enabled,
--     config
-- ) VALUES (
--     'whatsapp',
--     'waha',
--     'waha',
--     'default',
--     true,
--     '{
--         "waha_server_url": "http://localhost:3005",
--         "waha_api_key": "7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"
--     }'::jsonb
-- );

-- =====================================================
-- OPTION A: For ngrok (Edge Functions can reach local WAHA)
-- =====================================================
-- Run: ngrok http 3005
-- Then update with your ngrok URL:

-- UPDATE tenant_nojomarwa.messaging_channels
-- SET 
--     config = jsonb_set(
--         config,
--         '{waha_server_url}',
--         '"https://YOUR-SUBDOMAIN.ngrok-free.app"'::jsonb
--     ),
--     updated_at = now()
-- WHERE channel_type = 'whatsapp';

-- =====================================================
-- OPTION B: For Public IP + Port Forwarding
-- =====================================================
-- 1. Find your public IP (google "what is my ip")
-- 2. Configure router to forward port 3005 to your PC
-- 3. Update with your public IP:

-- UPDATE tenant_nojomarwa.messaging_channels
-- SET 
--     config = jsonb_set(
--         config,
--         '{waha_server_url}',
--         '"http://YOUR.PUBLIC.IP.HERE:3005"'::jsonb
--     ),
--     updated_at = now()
-- WHERE channel_type = 'whatsapp';

-- =====================================================
-- OPTION C: For Cloudflare Tunnel
-- =====================================================
-- Run: cloudflared tunnel --url http://localhost:3005
-- Then update with your tunnel URL:

-- UPDATE tenant_nojomarwa.messaging_channels
-- SET 
--     config = jsonb_set(
--         config,
--         '{waha_server_url}',
--         '"https://YOUR-TUNNEL.trycloudflare.com"'::jsonb
--     ),
--     updated_at = now()
-- WHERE channel_type = 'whatsapp';

-- =====================================================
-- For Render/Production deployment
-- =====================================================
-- UPDATE tenant_nojomarwa.messaging_channels
-- SET 
--     config = jsonb_set(
--         jsonb_set(
--             config,
--             '{waha_server_url}',
--             '"https://hsa-waha.onrender.com"'::jsonb
--         ),
--         '{waha_api_key}',
--         '"YOUR_PRODUCTION_API_KEY"'::jsonb
--     ),
--     updated_at = now()
-- WHERE channel_type = 'whatsapp';
