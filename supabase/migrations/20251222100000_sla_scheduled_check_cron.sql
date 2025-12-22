-- ============================================================
-- Migration: 20251222100000_sla_scheduled_check_cron.sql
-- Purpose: Set up scheduled SLA breach checking via pg_cron
-- ============================================================
-- This migration creates a cron job that periodically invokes the 
-- sla-management Edge Function to check for SLA breaches proactively.
-- 
-- PREREQUISITES:
-- 1. pg_cron extension must be enabled (Supabase Dashboard > Database > Extensions)
-- 2. pg_net extension must be enabled (for HTTP requests)
-- 3. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be available
-- ============================================================

-- ============================================================
-- STEP 1: Enable required extensions (if not already enabled)
-- ============================================================

-- Note: These may already be enabled. The IF NOT EXISTS prevents errors.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ============================================================
-- STEP 2: Create helper function to invoke SLA check
-- ============================================================
-- This function makes an HTTP POST request to the sla-management Edge Function
-- It's called by the cron job and handles the HTTP invocation

CREATE OR REPLACE FUNCTION invoke_sla_breach_check()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_supabase_url TEXT;
    v_service_role_key TEXT;
    v_function_url TEXT;
BEGIN
    -- Get Supabase URL and service role key from vault secrets or settings
    -- These should be configured as database secrets
    v_supabase_url := current_setting('app.supabase_url', true);
    v_service_role_key := current_setting('app.service_role_key', true);
    
    -- Fallback to environment variables if settings not available
    IF v_supabase_url IS NULL OR v_supabase_url = '' THEN
        -- You may need to hardcode the URL for your project
        RAISE NOTICE 'app.supabase_url not configured. Skipping SLA check.';
        RETURN;
    END IF;
    
    IF v_service_role_key IS NULL OR v_service_role_key = '' THEN
        RAISE NOTICE 'app.service_role_key not configured. Skipping SLA check.';
        RETURN;
    END IF;
    
    v_function_url := v_supabase_url || '/functions/v1/sla-management';
    
    -- Make HTTP POST request to Edge Function
    PERFORM net.http_post(
        url := v_function_url,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_service_role_key
        ),
        body := jsonb_build_object(
            'action', 'check_breaches'
        )::text
    );
    
    RAISE NOTICE 'SLA breach check invoked at %', now();
END;
$$;

-- ============================================================
-- STEP 3: Schedule the cron job
-- ============================================================
-- Run every 5 minutes to check for SLA breaches
-- Cron expression: */5 * * * * = every 5 minutes

-- First, remove any existing job with the same name to prevent duplicates
SELECT cron.unschedule('sla-breach-check') WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'sla-breach-check'
);

-- Schedule the job
SELECT cron.schedule(
    'sla-breach-check',           -- Job name
    '*/5 * * * *',                -- Every 5 minutes
    'SELECT invoke_sla_breach_check()'  -- Function to call
);

-- ============================================================
-- STEP 4: Create management functions
-- ============================================================

-- Function to enable/disable the SLA check cron job
CREATE OR REPLACE FUNCTION manage_sla_cron_job(p_enabled BOOLEAN DEFAULT true)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_enabled THEN
        -- Re-enable the job
        SELECT cron.schedule(
            'sla-breach-check',
            '*/5 * * * *',
            'SELECT invoke_sla_breach_check()'
        );
        RETURN jsonb_build_object('success', true, 'message', 'SLA cron job enabled');
    ELSE
        -- Disable the job
        SELECT cron.unschedule('sla-breach-check');
        RETURN jsonb_build_object('success', true, 'message', 'SLA cron job disabled');
    END IF;
END;
$$;

-- Function to check cron job status
CREATE OR REPLACE FUNCTION get_sla_cron_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_job RECORD;
    v_last_run RECORD;
BEGIN
    -- Get job info
    SELECT * INTO v_job 
    FROM cron.job 
    WHERE jobname = 'sla-breach-check';
    
    IF v_job IS NULL THEN
        RETURN jsonb_build_object(
            'enabled', false,
            'message', 'SLA cron job not scheduled'
        );
    END IF;
    
    -- Get last run info
    SELECT * INTO v_last_run
    FROM cron.job_run_details
    WHERE jobid = v_job.jobid
    ORDER BY start_time DESC
    LIMIT 1;
    
    RETURN jsonb_build_object(
        'enabled', true,
        'job_id', v_job.jobid,
        'schedule', v_job.schedule,
        'command', v_job.command,
        'last_run', CASE WHEN v_last_run IS NOT NULL THEN jsonb_build_object(
            'start_time', v_last_run.start_time,
            'end_time', v_last_run.end_time,
            'status', v_last_run.status,
            'return_message', v_last_run.return_message
        ) ELSE NULL END
    );
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION invoke_sla_breach_check() TO service_role;
GRANT EXECUTE ON FUNCTION manage_sla_cron_job(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sla_cron_status() TO authenticated;

-- ============================================================
-- CONFIGURATION INSTRUCTIONS
-- ============================================================
-- After running this migration, you need to configure the database settings:
--
-- Option 1: Using SQL (temporary, resets on restart)
--   ALTER DATABASE postgres SET app.supabase_url = 'https://YOUR_PROJECT_REF.supabase.co';
--   ALTER DATABASE postgres SET app.service_role_key = 'YOUR_SERVICE_ROLE_KEY';
--
-- Option 2: Using Supabase Vault (recommended for production)
--   Store secrets in vault and reference them in the function
--
-- Option 3: Hardcode in the function (not recommended for security)
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA SCHEDULED CHECK MIGRATION COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Created:';
    RAISE NOTICE '  - invoke_sla_breach_check() function';
    RAISE NOTICE '  - sla-breach-check cron job (every 5 minutes)';
    RAISE NOTICE '  - manage_sla_cron_job() to enable/disable';
    RAISE NOTICE '  - get_sla_cron_status() to check status';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'IMPORTANT: Configure app.supabase_url and app.service_role_key';
    RAISE NOTICE '=====================================================';
END $$;
