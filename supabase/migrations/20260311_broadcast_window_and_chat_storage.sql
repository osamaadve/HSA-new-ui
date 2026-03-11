-- =====================================================
-- BROADCAST: Window State Preview + Chat Message Storage
-- =====================================================
-- 
-- Purpose:
--   1. Preview broadcast recipients with messaging window state
--      so managers see how many need paid templates vs free messages
--   2. Store broadcast messages in chat_messages for conversation history
--
-- Dependencies:
--   - contact_list_members, broadcasts (from create_mass_messaging_tables_and_rpcs.sql)
--   - unified_conversations, chat_sessions, chat_messages (from phase7)
--   - Platform contact tables (whatsapp_contacts, messenger_contacts, etc.)
-- =====================================================

-- =====================================================
-- 1. TEMPLATE: Preview broadcast recipients with window state
-- =====================================================

CREATE OR REPLACE FUNCTION template.preview_broadcast_recipients(
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb
)
RETURNS TABLE(
    member_id uuid,
    display_name character varying,
    phone_number character varying,
    email character varying,
    source_platform character varying,
    channel text,
    window_open boolean,
    requires_template boolean,
    remaining_minutes integer,
    last_user_message_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        clm.id AS member_id,
        clm.display_name,
        clm.phone_number,
        clm.email,
        clm.source_platform,
        ch.channel::text,
        -- Window state per channel
        CASE
            WHEN ch.channel = 'telegram' THEN true
            WHEN ch.channel = 'whatsapp' THEN
                CASE WHEN wc.last_user_message_at IS NOT NULL 
                     AND wc.last_user_message_at > now() - interval '24 hours' THEN true ELSE false END
            WHEN ch.channel = 'messenger' THEN
                CASE WHEN mc.last_user_message_at IS NOT NULL 
                     AND mc.last_user_message_at > now() - interval '24 hours' THEN true ELSE false END
            WHEN ch.channel = 'instagram' THEN
                CASE WHEN ic.last_user_message_at IS NOT NULL 
                     AND ic.last_user_message_at > now() - interval '24 hours' THEN true ELSE false END
            ELSE false
        END AS window_open,
        -- Requires paid template?
        CASE
            WHEN ch.channel = 'telegram' THEN false
            WHEN ch.channel = 'whatsapp' THEN
                CASE WHEN wc.last_user_message_at IS NULL 
                     OR wc.last_user_message_at <= now() - interval '24 hours' THEN true ELSE false END
            WHEN ch.channel = 'messenger' THEN
                CASE WHEN mc.last_user_message_at IS NULL 
                     OR mc.last_user_message_at <= now() - interval '24 hours' THEN true ELSE false END
            WHEN ch.channel = 'instagram' THEN
                CASE WHEN ic.last_user_message_at IS NULL 
                     OR ic.last_user_message_at <= now() - interval '24 hours' THEN true ELSE false END
            WHEN ch.channel = 'email' THEN false
            ELSE true
        END AS requires_template,
        -- Remaining minutes
        CASE
            WHEN ch.channel = 'telegram' THEN 999999
            WHEN ch.channel = 'whatsapp' AND wc.last_user_message_at IS NOT NULL THEN
                GREATEST(0, EXTRACT(EPOCH FROM (wc.last_user_message_at + interval '24 hours' - now())) / 60)::integer
            WHEN ch.channel = 'messenger' AND mc.last_user_message_at IS NOT NULL THEN
                GREATEST(0, EXTRACT(EPOCH FROM (mc.last_user_message_at + interval '24 hours' - now())) / 60)::integer
            WHEN ch.channel = 'instagram' AND ic.last_user_message_at IS NOT NULL THEN
                GREATEST(0, EXTRACT(EPOCH FROM (ic.last_user_message_at + interval '24 hours' - now())) / 60)::integer
            ELSE 0
        END AS remaining_minutes,
        -- Last user message time
        CASE
            WHEN ch.channel = 'whatsapp' THEN wc.last_user_message_at
            WHEN ch.channel = 'messenger' THEN mc.last_user_message_at
            WHEN ch.channel = 'instagram' THEN ic.last_user_message_at
            WHEN ch.channel = 'telegram' THEN tc.last_user_message_at
            ELSE NULL
        END AS last_user_message_at
    FROM template.contact_list_members clm
    CROSS JOIN jsonb_array_elements_text(p_channels) AS ch(channel)
    -- Join platform contacts for window state
    LEFT JOIN template.whatsapp_contacts wc 
        ON ch.channel = 'whatsapp' AND clm.whatsapp_contact_id = wc.id
    LEFT JOIN template.messenger_contacts mc 
        ON ch.channel = 'messenger' AND clm.messenger_contact_id = mc.id
    LEFT JOIN template.instagram_contacts ic 
        ON ch.channel = 'instagram' AND clm.instagram_contact_id = ic.id
    LEFT JOIN template.telegram_contacts tc 
        ON ch.channel = 'telegram' AND clm.telegram_contact_id = tc.id
    WHERE clm.list_id = p_list_id
    AND clm.is_subscribed = true
    -- Contact must have the required field for the channel
    AND (
        (ch.channel = 'whatsapp' AND clm.phone_number IS NOT NULL)
        OR (ch.channel = 'messenger' AND clm.messenger_contact_id IS NOT NULL)
        OR (ch.channel = 'instagram' AND clm.instagram_contact_id IS NOT NULL)
        OR (ch.channel = 'telegram' AND clm.telegram_contact_id IS NOT NULL)
        OR (ch.channel = 'email' AND clm.email IS NOT NULL)
    )
    ORDER BY clm.display_name;
END;
$function$;

-- =====================================================
-- 2. TEMPLATE: Store a broadcast message in chat history
-- =====================================================

CREATE OR REPLACE FUNCTION template.store_broadcast_chat_message(
    p_broadcast_id uuid,
    p_broadcast_name text,
    p_channel text,
    p_contact_id uuid,
    p_message_text text,
    p_external_message_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_session_id uuid;
    v_message_id uuid;
    v_contact_id_col text;
BEGIN
    -- Determine the contact ID column for this channel
    v_contact_id_col := CASE p_channel
        WHEN 'whatsapp' THEN 'whatsapp_contact_id'
        WHEN 'messenger' THEN 'messenger_contact_id'
        WHEN 'instagram' THEN 'instagram_contact_id'
        WHEN 'telegram' THEN 'telegram_contact_id'
        WHEN 'tiktok' THEN 'tiktok_contact_id'
        ELSE NULL
    END;

    IF v_contact_id_col IS NULL THEN
        RETURN NULL;
    END IF;

    -- Find the most recent active session for this contact+channel
    EXECUTE format(
        'SELECT id FROM template.chat_sessions 
         WHERE channel = $1 AND %I = $2 
         AND (ended_at IS NULL OR ended_at > now() - interval ''1 hour'')
         ORDER BY last_message_at DESC NULLS LAST
         LIMIT 1',
        v_contact_id_col
    ) INTO v_session_id USING p_channel, p_contact_id;

    -- If no active session, create one
    IF v_session_id IS NULL THEN
        EXECUTE format(
            'INSERT INTO template.chat_sessions (channel, %I, started_at, last_message_at, metadata)
             VALUES ($1, $2, now(), now(), $3)
             RETURNING id',
            v_contact_id_col
        ) INTO v_session_id 
        USING p_channel, p_contact_id, 
              jsonb_build_object('created_by', 'broadcast', 'broadcast_id', p_broadcast_id);
    END IF;

    -- Insert the broadcast message
    INSERT INTO template.chat_messages (
        session_id, role, content, 
        delivery_status, external_message_id, metadata
    ) VALUES (
        v_session_id, 
        'system',
        p_message_text,
        'sent',
        p_external_message_id,
        jsonb_build_object(
            'type', 'broadcast_message',
            'broadcast_id', p_broadcast_id,
            'broadcast_name', p_broadcast_name,
            'is_broadcast', true
        )
    )
    RETURNING id INTO v_message_id;

    -- Update session last_message_at
    UPDATE template.chat_sessions
    SET last_message_at = now()
    WHERE id = v_session_id;

    RETURN v_message_id;
END;
$function$;

-- =====================================================
-- 3. PUBLIC WRAPPERS
-- =====================================================

-- Public wrapper: preview_broadcast_recipients
CREATE OR REPLACE FUNCTION public.preview_broadcast_recipients(
    p_tenant_id uuid,
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb
)
RETURNS TABLE(
    member_id uuid,
    display_name character varying,
    phone_number character varying,
    email character varying,
    source_platform character varying,
    channel text,
    window_open boolean,
    requires_template boolean,
    remaining_minutes integer,
    last_user_message_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.preview_broadcast_recipients($1, $2)', v_schema
    ) USING p_list_id, p_channels;
END;
$function$;

-- Public wrapper: store_broadcast_chat_message
CREATE OR REPLACE FUNCTION public.store_broadcast_chat_message(
    p_tenant_id uuid,
    p_broadcast_id uuid,
    p_broadcast_name text,
    p_channel text,
    p_contact_id uuid,
    p_message_text text,
    p_external_message_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_message_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.store_broadcast_chat_message($1, $2, $3, $4, $5, $6)', v_schema
    ) INTO v_message_id
    USING p_broadcast_id, p_broadcast_name, p_channel, p_contact_id, p_message_text, p_external_message_id;
    RETURN v_message_id;
END;
$function$;

-- =====================================================
-- 4. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.preview_broadcast_recipients(uuid, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_broadcast_chat_message(uuid, uuid, text, text, uuid, text, text) TO authenticated, service_role;
