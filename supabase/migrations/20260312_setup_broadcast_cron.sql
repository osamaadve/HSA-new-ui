-- ============================================================
-- Migration: Setup pg_cron job to periodically trigger broadcast-sender
-- This ensures scheduled broadcasts are auto-started when their time arrives
-- and ongoing broadcasts continue processing batches.
--
-- Requires: pg_cron and pg_net extensions (available on Supabase Pro+)
-- Date: 2026-03-12
-- ============================================================

-- Enable extensions if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove old job if exists (idempotent)
SELECT cron.unschedule('broadcast-sender-cron')
WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'broadcast-sender-cron'
);

-- Schedule broadcast-sender to run every minute
-- This calls the edge function via pg_net HTTP request
-- The edge function handles:
--   1. Auto-starting scheduled broadcasts whose scheduled_at <= NOW()
--   2. Processing pending recipients for active (sending) broadcasts
--   3. Completing broadcasts when all recipients are processed
SELECT cron.schedule(
    'broadcast-sender-cron',        -- job name
    '* * * * *',                     -- every minute
    $$
    SELECT net.http_post(
        url := current_setting('app.settings.supabase_url') || '/functions/v1/broadcast-sender',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
        ),
        body := '{}'::jsonb
    );
    $$
);

-- Verify
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '✅ broadcast-sender-cron scheduled (every minute)';
    RAISE NOTICE '   This will auto-start scheduled broadcasts and process sending queues.';
    RAISE NOTICE '';
    RAISE NOTICE '⚠️  If pg_cron or pg_net is not available on your plan:';
    RAISE NOTICE '   Use an external cron (e.g., Vercel Cron, GitHub Actions) to call:';
    RAISE NOTICE '   POST {SUPABASE_URL}/functions/v1/broadcast-sender';
    RAISE NOTICE '   with Authorization: Bearer {SERVICE_ROLE_KEY}';
    RAISE NOTICE '';
END $$;
