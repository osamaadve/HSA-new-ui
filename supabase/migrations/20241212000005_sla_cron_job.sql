-- =====================================================
-- SLA NOTIFICATION CRON JOB
-- =====================================================
-- Uses pg_cron to periodically check for SLA deadlines
-- and create warning/breach notifications
-- Date: 2024-12-12
-- =====================================================

-- Enable pg_cron extension if not already enabled
-- Note: This may already be enabled in your Supabase project
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Grant usage to postgres (required for cron)
GRANT USAGE ON SCHEMA cron TO postgres;

-- =====================================================
-- FUNCTION: process_sla_notifications_for_all_tenants
-- Main function that checks all active tenants
-- =====================================================
CREATE OR REPLACE FUNCTION public.process_sla_notifications_for_all_tenants()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tenant RECORD;
    v_ticket RECORD;
    v_notification_id UUID;
    v_total_warnings INT := 0;
    v_total_breaches INT := 0;
    v_warning_minutes INT := 30; -- Warning when 30 minutes or less remaining
BEGIN
    -- Loop through all active tenants
    FOR v_tenant IN 
        SELECT id, schema_name, name 
        FROM public.tenants 
        WHERE status = 'active'
    LOOP
        -- Check SLA deadlines for this tenant
        FOR v_ticket IN 
            SELECT * FROM public.check_sla_deadlines(v_tenant.id, v_warning_minutes)
        LOOP
            -- Check if notification was already sent (prevent duplicates)
            -- We use the notification data to check for existing notifications
            DECLARE
                v_existing_count INT;
                v_notification_type TEXT;
            BEGIN
                v_notification_type := CASE WHEN v_ticket.is_breach THEN 'sla_breach' ELSE 'sla_warning' END;
                
                -- Check for existing notification in last hour (prevent spam)
                EXECUTE format('
                    SELECT COUNT(*)
                    FROM %I.notifications n
                    WHERE n.type = $1
                    AND (n.data->>''ticket_id'')::UUID = $2
                    AND n.created_at > NOW() - INTERVAL ''1 hour''
                ', v_tenant.schema_name) INTO v_existing_count
                USING v_notification_type, v_ticket.ticket_id;
                
                -- Only create if no recent notification exists
                IF v_existing_count = 0 THEN
                    v_notification_id := public.create_sla_notification(
                        v_tenant.id,
                        v_ticket.ticket_id,
                        v_ticket.is_breach
                    );
                    
                    IF v_notification_id IS NOT NULL THEN
                        IF v_ticket.is_breach THEN
                            v_total_breaches := v_total_breaches + 1;
                        ELSE
                            v_total_warnings := v_total_warnings + 1;
                        END IF;
                    END IF;
                END IF;
            END;
        END LOOP;
    END LOOP;
    
    -- Log the run
    RAISE NOTICE 'SLA check complete: % warnings, % breaches', v_total_warnings, v_total_breaches;
    
    RETURN jsonb_build_object(
        'success', true,
        'warnings_sent', v_total_warnings,
        'breaches_sent', v_total_breaches,
        'checked_at', NOW()
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_sla_notifications_for_all_tenants() TO service_role;

-- =====================================================
-- SCHEDULE THE CRON JOB
-- =====================================================
-- Run every 15 minutes to check for SLA deadlines
-- Cron expression: */15 * * * * (every 15 minutes)

-- First, unschedule if exists (for idempotency)
SELECT cron.unschedule('sla-notification-check') 
WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'sla-notification-check'
);

-- Schedule the job
SELECT cron.schedule(
    'sla-notification-check',           -- Job name
    '*/15 * * * *',                     -- Every 15 minutes
    $$SELECT public.process_sla_notifications_for_all_tenants()$$
);

-- =====================================================
-- ALTERNATIVE: Manual trigger function
-- Can be called via API for testing
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_sla_check()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN public.process_sla_notifications_for_all_tenants();
END;
$$;

GRANT EXECUTE ON FUNCTION public.trigger_sla_check() TO authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_sla_check() TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
DECLARE
    v_job_count INT;
BEGIN
    -- Check if job was scheduled
    SELECT COUNT(*) INTO v_job_count
    FROM cron.job
    WHERE jobname = 'sla-notification-check';
    
    IF v_job_count > 0 THEN
        RAISE NOTICE '✅ SLA cron job scheduled successfully';
        RAISE NOTICE '   - Job: sla-notification-check';
        RAISE NOTICE '   - Schedule: Every 15 minutes';
        RAISE NOTICE '   - Function: process_sla_notifications_for_all_tenants()';
    ELSE
        RAISE WARNING '⚠️ Cron job may not be scheduled. Check pg_cron extension.';
    END IF;
END $$;
