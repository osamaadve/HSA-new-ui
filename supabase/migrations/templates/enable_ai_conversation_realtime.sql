-- =====================================================
-- ENABLE REALTIME FOR AI CONVERSATION TABLES
-- =====================================================
--
-- Purpose: Enables Supabase Realtime replication on AI conversation tables
-- to support instant updates in the frontend without polling.
--
-- IMPORTANT: This migration enables realtime at the database level.
-- For multi-tenant schemas, realtime subscriptions filter by schema name.
--
-- Tables Enabled:
--   - chat_sessions (conversation state, mode changes)
--   - chat_messages (new messages, delivery status)
--   - ai_conversation_alerts (keyword alerts)
--   - conversation_session_tags (tag assignments)
--   - ai_conversation_read_status (unread tracking)
--
-- Frontend Integration:
--   - Manager page: Full real-time with takeover/release sync
--   - Agent page: Read-only real-time monitoring
--   - Both use useAIConversationRealtime hook
--
-- Dependencies:
--   - create_unified_chat_management.sql
--   - create_ai_conversation_notifications.sql
--   - create_phase7_chat_enhancements.sql
-- =====================================================

-- =====================================================
-- 1. ENABLE REALTIME PUBLICATION ON TEMPLATE TABLES
-- =====================================================

-- Note: In Supabase, realtime is enabled via the supabase_realtime publication.
-- For tenant schemas created from template, we need to ensure the publication
-- includes the necessary tables.

-- Add chat_sessions to realtime publication
DO $$
BEGIN
    -- Check if table exists in template schema
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' AND table_name = 'chat_sessions'
    ) THEN
        -- Enable RLS replica identity for better change tracking
        ALTER TABLE template.chat_sessions REPLICA IDENTITY FULL;
        RAISE NOTICE 'Enabled REPLICA IDENTITY FULL on template.chat_sessions';
    END IF;
END $$;

-- Add chat_messages to realtime publication
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' AND table_name = 'chat_messages'
    ) THEN
        ALTER TABLE template.chat_messages REPLICA IDENTITY FULL;
        RAISE NOTICE 'Enabled REPLICA IDENTITY FULL on template.chat_messages';
    END IF;
END $$;

-- Add ai_conversation_alerts to realtime publication
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' AND table_name = 'ai_conversation_alerts'
    ) THEN
        ALTER TABLE template.ai_conversation_alerts REPLICA IDENTITY FULL;
        RAISE NOTICE 'Enabled REPLICA IDENTITY FULL on template.ai_conversation_alerts';
    END IF;
END $$;

-- Add conversation_session_tags to realtime publication
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' AND table_name = 'conversation_session_tags'
    ) THEN
        ALTER TABLE template.conversation_session_tags REPLICA IDENTITY FULL;
        RAISE NOTICE 'Enabled REPLICA IDENTITY FULL on template.conversation_session_tags';
    END IF;
END $$;

-- Add ai_conversation_read_status to realtime publication
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' AND table_name = 'ai_conversation_read_status'
    ) THEN
        ALTER TABLE template.ai_conversation_read_status REPLICA IDENTITY FULL;
        RAISE NOTICE 'Enabled REPLICA IDENTITY FULL on template.ai_conversation_read_status';
    END IF;
END $$;

-- =====================================================
-- 2. CREATE FUNCTION TO ENABLE REALTIME ON TENANT SCHEMA
-- =====================================================

-- This function should be called when provisioning a new tenant
-- to enable realtime on their specific schema tables.

CREATE OR REPLACE FUNCTION public.enable_tenant_realtime(p_schema_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    -- Enable REPLICA IDENTITY FULL on tenant tables for better change tracking
    EXECUTE format('ALTER TABLE %I.chat_sessions REPLICA IDENTITY FULL', p_schema_name);
    EXECUTE format('ALTER TABLE %I.chat_messages REPLICA IDENTITY FULL', p_schema_name);
    
    -- Optional tables (may not exist in all tenants)
    BEGIN
        EXECUTE format('ALTER TABLE %I.ai_conversation_alerts REPLICA IDENTITY FULL', p_schema_name);
    EXCEPTION WHEN undefined_table THEN
        NULL; -- Table doesn't exist, skip
    END;
    
    BEGIN
        EXECUTE format('ALTER TABLE %I.conversation_session_tags REPLICA IDENTITY FULL', p_schema_name);
    EXCEPTION WHEN undefined_table THEN
        NULL;
    END;
    
    BEGIN
        EXECUTE format('ALTER TABLE %I.ai_conversation_read_status REPLICA IDENTITY FULL', p_schema_name);
    EXCEPTION WHEN undefined_table THEN
        NULL;
    END;
    
    RAISE NOTICE 'Enabled realtime on schema: %', p_schema_name;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.enable_tenant_realtime(text) TO service_role;

-- =====================================================
-- 3. CREATE BROADCAST HELPER FUNCTION
-- =====================================================

-- Helper function to broadcast events from Edge Functions/webhooks
-- This provides a fallback when postgres_changes don't propagate reliably

CREATE OR REPLACE FUNCTION public.broadcast_ai_conversation_event(
    p_tenant_id uuid,
    p_event_type text,
    p_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    -- Use pg_notify to send event (can be picked up by Supabase Realtime)
    PERFORM pg_notify(
        'ai_conversation_events',
        jsonb_build_object(
            'schema', v_schema,
            'event', p_event_type,
            'payload', p_payload
        )::text
    );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.broadcast_ai_conversation_event(uuid, text, jsonb) TO authenticated, service_role;

-- =====================================================
-- 4. CREATE REALTIME TRIGGERS FOR MODE CHANGES
-- =====================================================

-- Trigger to broadcast mode changes (takeover/release) for cross-tab sync
CREATE OR REPLACE FUNCTION template.notify_mode_change()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.mode IS DISTINCT FROM NEW.mode THEN
        PERFORM pg_notify(
            'ai_conversation_mode_change',
            jsonb_build_object(
                'session_id', NEW.id,
                'old_mode', OLD.mode,
                'new_mode', NEW.mode,
                'changed_by', NEW.mode_changed_by,
                'changed_at', NEW.mode_changed_at
            )::text
        );
    END IF;
    RETURN NEW;
END;
$function$;

-- Create trigger on template (will be copied to tenant schemas)
DROP TRIGGER IF EXISTS trg_notify_mode_change ON template.chat_sessions;
CREATE TRIGGER trg_notify_mode_change
    AFTER UPDATE OF mode ON template.chat_sessions
    FOR EACH ROW
    EXECUTE FUNCTION template.notify_mode_change();

-- =====================================================
-- 5. CREATE REALTIME TRIGGERS FOR NEW MESSAGES
-- =====================================================

-- Trigger to broadcast new messages for instant delivery
CREATE OR REPLACE FUNCTION template.notify_new_message()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    -- Only notify for social channels
    IF NEW.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok') THEN
        PERFORM pg_notify(
            'ai_conversation_new_message',
            jsonb_build_object(
                'message_id', NEW.id,
                'session_id', NEW.session_id,
                'channel', NEW.channel,
                'role', NEW.role,
                'content_preview', LEFT(NEW.content, 100),
                'created_at', NEW.created_at
            )::text
        );
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_new_message ON template.chat_messages;
CREATE TRIGGER trg_notify_new_message
    AFTER INSERT ON template.chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION template.notify_new_message();

-- =====================================================
-- 6. CREATE REALTIME TRIGGERS FOR DELIVERY STATUS
-- =====================================================

CREATE OR REPLACE FUNCTION template.notify_delivery_status()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.delivery_status IS DISTINCT FROM NEW.delivery_status THEN
        PERFORM pg_notify(
            'ai_conversation_delivery_status',
            jsonb_build_object(
                'message_id', NEW.id,
                'session_id', NEW.session_id,
                'old_status', OLD.delivery_status,
                'new_status', NEW.delivery_status
            )::text
        );
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_delivery_status ON template.chat_messages;
CREATE TRIGGER trg_notify_delivery_status
    AFTER UPDATE OF delivery_status ON template.chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION template.notify_delivery_status();

-- =====================================================
-- 7. CREATE REALTIME TRIGGERS FOR ALERTS
-- =====================================================

CREATE OR REPLACE FUNCTION template.notify_new_alert()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    PERFORM pg_notify(
        'ai_conversation_alert',
        jsonb_build_object(
            'alert_id', NEW.id,
            'session_id', NEW.session_id,
            'alert_type', NEW.alert_type,
            'title', NEW.title,
            'channel', NEW.channel
        )::text
    );
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_new_alert ON template.ai_conversation_alerts;
CREATE TRIGGER trg_notify_new_alert
    AFTER INSERT ON template.ai_conversation_alerts
    FOR EACH ROW
    EXECUTE FUNCTION template.notify_new_alert();

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  AI CONVERSATION REALTIME ENABLED SUCCESSFULLY              ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables with REPLICA IDENTITY FULL:                         ║';
    RAISE NOTICE '║    - chat_sessions                                          ║';
    RAISE NOTICE '║    - chat_messages                                          ║';
    RAISE NOTICE '║    - ai_conversation_alerts                                 ║';
    RAISE NOTICE '║    - conversation_session_tags                              ║';
    RAISE NOTICE '║    - ai_conversation_read_status                            ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Functions Created:                                          ║';
    RAISE NOTICE '║    - enable_tenant_realtime(schema_name)                    ║';
    RAISE NOTICE '║    - broadcast_ai_conversation_event(tenant_id, type, data) ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Triggers Created:                                           ║';
    RAISE NOTICE '║    - trg_notify_mode_change                                 ║';
    RAISE NOTICE '║    - trg_notify_new_message                                 ║';
    RAISE NOTICE '║    - trg_notify_delivery_status                             ║';
    RAISE NOTICE '║    - trg_notify_new_alert                                   ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  IMPORTANT: Enable Realtime in Supabase Dashboard:          ║';
    RAISE NOTICE '║  Database → Replication → Enable tables in publication      ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
