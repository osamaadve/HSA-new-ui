-- =====================================================
-- Web Chat Channel Migration
-- =====================================================
-- Adds web chat as a first-class messaging channel alongside
-- WhatsApp, Messenger, Telegram, Instagram, TikTok.
-- Supports two modes: authenticated (customer portal) and
-- visitor (landing page anonymous users).
-- =====================================================

-- =====================================================
-- 1. Add web_chat_settings to landing_page_configs
-- =====================================================
-- landing_page_configs lives in the PUBLIC schema (one per tenant).
-- This stores the landing page chat widget appearance and behavior
-- settings that admins configure via the landing page editor.

DO $$
BEGIN
    -- Add web_chat_settings column to public.landing_page_configs if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'landing_page_configs'
          AND column_name = 'web_chat_settings'
    ) THEN
        ALTER TABLE public.landing_page_configs ADD COLUMN web_chat_settings jsonb DEFAULT '{}'::jsonb;
    END IF;
END $$;

-- =====================================================
-- 2. Create or replace: get_web_chat_config RPC
-- =====================================================
-- Public-facing RPC that returns the web chat configuration
-- for a given tenant. Used by the landing page chat widget
-- and customer portal to check if web chat is enabled and
-- get display settings.

CREATE OR REPLACE FUNCTION public.get_web_chat_config(
    p_tenant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result jsonb;
    v_channel_enabled BOOLEAN := FALSE;
    v_ai_enabled BOOLEAN := FALSE;
    v_chat_settings jsonb := '{}'::jsonb;
    v_auth_settings jsonb := '{}'::jsonb;
    v_rate_limits jsonb := '{}'::jsonb;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('enabled', false, 'error', 'Tenant not found');
    END IF;

    -- Check if web channel exists in messaging_channels and is enabled
    EXECUTE format(
        'SELECT mc.is_enabled, mc.auth_settings, mc.rate_limits
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = $1
         LIMIT 1',
        v_schema
    ) INTO v_channel_enabled, v_auth_settings, v_rate_limits
    USING 'web';

    -- Check if AI is enabled for web channel
    -- NOTE: tenant_ai_channel_settings is in the PUBLIC schema, not tenant schemas
    SELECT tacs.ai_enabled INTO v_ai_enabled
    FROM public.tenant_ai_channel_settings tacs
    WHERE tacs.tenant_id = p_tenant_id AND tacs.channel_type = 'web'
    LIMIT 1;

    -- Get chat widget settings from public.landing_page_configs (NOT tenant schema)
    SELECT COALESCE(lpc.web_chat_settings, '{}'::jsonb)
    INTO v_chat_settings
    FROM public.landing_page_configs lpc
    WHERE lpc.tenant_id = p_tenant_id
    LIMIT 1;

    v_result := jsonb_build_object(
        'enabled', COALESCE(v_channel_enabled, false) AND COALESCE(v_ai_enabled, false),
        'channel_enabled', COALESCE(v_channel_enabled, false),
        'ai_enabled', COALESCE(v_ai_enabled, false),
        'chat_settings', COALESCE(v_chat_settings, '{}'::jsonb),
        'auth_settings', COALESCE(v_auth_settings, '{}'::jsonb),
        'rate_limits', COALESCE(v_rate_limits, '{}'::jsonb)
    );

    RETURN v_result;
END;
$function$;

-- =====================================================
-- 3. Create or replace: create_web_session RPC
-- =====================================================
-- Creates or reuses a web chat session. For authenticated
-- users, looks up by user_id. For visitors, looks up by
-- visitor_id stored in session metadata.

CREATE OR REPLACE FUNCTION public.create_web_session(
    p_tenant_id uuid,
    p_user_id uuid DEFAULT NULL,
    p_visitor_id text DEFAULT NULL,
    p_session_timeout_minutes integer DEFAULT 1440
)
RETURNS TABLE(session_id uuid, is_new_session boolean)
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

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.create_web_session($1, $2, $3)',
        v_schema
    ) USING p_user_id, p_visitor_id, p_session_timeout_minutes;
END;
$function$;

-- =====================================================
-- 4. Template-level create_web_session
-- =====================================================

CREATE OR REPLACE FUNCTION template.create_web_session(
    p_user_id uuid DEFAULT NULL,
    p_visitor_id text DEFAULT NULL,
    p_session_timeout_minutes integer DEFAULT 1440
)
RETURNS TABLE(session_id uuid, is_new_session boolean)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_session_id UUID;
    v_is_new BOOLEAN := FALSE;
    v_current_session UUID;
    v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
    -- For authenticated users: find by user_id + web channel
    IF p_user_id IS NOT NULL THEN
        SELECT cs.id, cs.last_message_at
        INTO v_current_session, v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.user_id = p_user_id
          AND cs.channel = 'web'
          AND cs.ended_at IS NULL
        ORDER BY cs.last_message_at DESC
        LIMIT 1;
    -- For visitors: find by visitor_id in metadata
    ELSIF p_visitor_id IS NOT NULL THEN
        SELECT cs.id, cs.last_message_at
        INTO v_current_session, v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.channel = 'web'
          AND cs.ended_at IS NULL
          AND cs.metadata->>'visitor_id' = p_visitor_id
        ORDER BY cs.last_message_at DESC
        LIMIT 1;
    ELSE
        RAISE EXCEPTION 'Either user_id or visitor_id must be provided';
    END IF;

    -- Check if existing session is still valid
    IF v_current_session IS NOT NULL THEN
        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE template.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;

            v_current_session := NULL;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            p_user_id,
            'web',
            now(),
            now(),
            jsonb_build_object(
                'source', 'web',
                'visitor_id', COALESCE(p_visitor_id, ''),
                'auth_status', CASE WHEN p_user_id IS NOT NULL THEN 'authenticated' ELSE 'anonymous' END
            )
        )
        RETURNING id INTO v_session_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new;
END;
$function$;

-- =====================================================
-- 5. Add index for web session visitor lookups
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_chat_sessions_web_visitor
ON template.chat_sessions USING btree (channel, ((metadata->>'visitor_id')))
WHERE channel = 'web' AND metadata->>'visitor_id' IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_sessions_web_user
ON template.chat_sessions USING btree (user_id, channel)
WHERE channel = 'web';

-- =====================================================
-- 6. Insert default web channel into messaging_channels
-- =====================================================
-- Only insert if not already present

INSERT INTO template.messaging_channels (
    channel_type,
    provider,
    is_enabled,
    provider_type,
    config,
    auth_settings,
    rate_limits
)
SELECT
    'web',
    'internal',
    false,  -- disabled by default, admin enables per tenant
    'internal',
    jsonb_build_object(
        'widget_position', 'bottom-right',
        'welcome_message', 'مرحباً! كيف يمكنني مساعدتك؟',
        'placeholder_text', 'اكتب رسالتك هنا...',
        'offline_message', 'نحن غير متاحين حالياً. يرجى ترك رسالة وسنعود إليك.',
        'allow_visitors', true,
        'allow_authenticated', true,
        'show_on_landing_page', true,
        'show_on_customer_portal', true,
        'require_name_for_visitor', false,
        'auto_greeting_enabled', true,
        'typing_indicator_enabled', true,
        'sound_notifications', true,
        'max_message_length', 2000
    ),
    jsonb_build_object(
        'session_timeout_minutes', 1440,
        'allow_guest_tickets', true,
        'require_name_for_guest', false,
        'unauthenticated_greeting', 'مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟',
        'authenticated_greeting', 'مرحباً {name}! كيف يمكنني مساعدتك اليوم؟'
    ),
    jsonb_build_object(
        'messages_per_minute', 10,
        'messages_per_hour', 100,
        'messages_per_day', 500
    )
WHERE NOT EXISTS (
    SELECT 1 FROM template.messaging_channels
    WHERE channel_type = 'web'
);

-- =====================================================
-- 7. Apply to all existing tenant schemas
-- =====================================================
DO $$
DECLARE
    r RECORD;
    v_schema TEXT;
    v_has_column BOOLEAN;
BEGIN
    FOR r IN SELECT id, schema_name FROM public.tenants WHERE schema_name IS NOT NULL
    LOOP
        v_schema := r.schema_name;

        -- Check if the column 'provider_type' exists in this tenant's table
        SELECT EXISTS (
            SELECT 1 
            FROM information_schema.columns 
            WHERE table_schema = v_schema 
              AND table_name = 'messaging_channels' 
              AND column_name = 'provider_type'
        ) INTO v_has_column;

        -- If the column is missing, skip this tenant
        IF NOT v_has_column THEN
            RAISE NOTICE 'Skipping tenant %: Column "provider_type" not found.', v_schema;
            CONTINUE;
        END IF;

        -- 1. Insert web channel (Safe to run now because we verified the column)
        EXECUTE format(
            'INSERT INTO %I.messaging_channels (channel_type, provider, is_enabled, provider_type, config, auth_settings, rate_limits)
             SELECT ''web'', ''internal'', false, ''internal'',
                $1::jsonb, $2::jsonb, $3::jsonb
             WHERE NOT EXISTS (
                 SELECT 1 FROM %I.messaging_channels WHERE channel_type = ''web''
             )',
            v_schema, v_schema
        ) USING
            '{"widget_position":"bottom-right","welcome_message":"مرحباً! كيف يمكنني مساعدتك؟","placeholder_text":"اكتب رسالتك هنا...","offline_message":"نحن غير متاحين حالياً. يرجى ترك رسالة وسنعود إليك.","allow_visitors":true,"allow_authenticated":true,"show_on_landing_page":true,"show_on_customer_portal":true,"require_name_for_visitor":false,"auto_greeting_enabled":true,"typing_indicator_enabled":true,"sound_notifications":true,"max_message_length":2000}'::jsonb,
            '{"session_timeout_minutes":1440,"allow_guest_tickets":true,"require_name_for_guest":false,"unauthenticated_greeting":"مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟","authenticated_greeting":"مرحباً {name}! كيف يمكنني مساعدتك اليوم؟"}'::jsonb,
            '{"messages_per_minute":10,"messages_per_hour":100,"messages_per_day":500}'::jsonb;

        -- 2. Create web session index
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS idx_chat_sessions_web_visitor ON %I.chat_sessions USING btree (channel, ((metadata->>''visitor_id''))) WHERE channel = ''web'' AND metadata->>''visitor_id'' IS NOT NULL',
            v_schema
        );
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS idx_chat_sessions_web_user ON %I.chat_sessions USING btree (user_id, channel) WHERE channel = ''web''',
            v_schema
        );

        -- 3. Create schema-level function
        EXECUTE format(
            'CREATE OR REPLACE FUNCTION %I.create_web_session(
                p_user_id uuid DEFAULT NULL,
                p_visitor_id text DEFAULT NULL,
                p_session_timeout_minutes integer DEFAULT 1440
            )
            RETURNS TABLE(session_id uuid, is_new_session boolean)
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $fn$
            DECLARE
                v_session_id UUID;
                v_is_new BOOLEAN := FALSE;
                v_current_session UUID;
                v_last_activity TIMESTAMP WITH TIME ZONE;
            BEGIN
                IF p_user_id IS NOT NULL THEN
                    SELECT cs.id, cs.last_message_at
                    INTO v_current_session, v_last_activity
                    FROM %I.chat_sessions cs
                    WHERE cs.user_id = p_user_id
                      AND cs.channel = ''web''
                      AND cs.ended_at IS NULL
                    ORDER BY cs.last_message_at DESC
                    LIMIT 1;
                ELSIF p_visitor_id IS NOT NULL THEN
                    SELECT cs.id, cs.last_message_at
                    INTO v_current_session, v_last_activity
                    FROM %I.chat_sessions cs
                    WHERE cs.channel = ''web''
                      AND cs.ended_at IS NULL
                      AND cs.metadata->>''visitor_id'' = p_visitor_id
                    ORDER BY cs.last_message_at DESC
                    LIMIT 1;
                ELSE
                    RAISE EXCEPTION ''Either user_id or visitor_id must be provided'';
                END IF;

                IF v_current_session IS NOT NULL THEN
                    IF v_last_activity IS NOT NULL AND
                       v_last_activity > (now() - (p_session_timeout_minutes || '' minutes'')::interval) THEN
                        UPDATE %I.chat_sessions SET last_message_at = now() WHERE id = v_current_session;
                        v_session_id := v_current_session;
                    ELSE
                        UPDATE %I.chat_sessions SET ended_at = now() WHERE id = v_current_session;
                        v_current_session := NULL;
                    END IF;
                END IF;

                IF v_current_session IS NULL THEN
                    INSERT INTO %I.chat_sessions (user_id, channel, started_at, last_message_at, metadata)
                    VALUES (p_user_id, ''web'', now(), now(), 
                            jsonb_build_object(''source'', ''web'', ''visitor_id'', COALESCE(p_visitor_id, ''''), ''auth_status'', CASE WHEN p_user_id IS NOT NULL THEN ''authenticated'' ELSE ''anonymous'' END))
                    RETURNING id INTO v_session_id;
                    v_is_new := TRUE;
                END IF;
                RETURN QUERY SELECT v_session_id, v_is_new;
            END;
            $fn$',
            v_schema, v_schema, v_schema, v_schema, v_schema, v_schema
        );

        RAISE NOTICE 'Web channel successfully configured for tenant: %', v_schema;
    END LOOP;
END $$;