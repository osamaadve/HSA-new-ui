-- =====================================================
-- PHASE 7: CHAT MANAGEMENT ENHANCEMENTS
-- =====================================================
--
-- Purpose: Adds proper conversation mode state machine, messaging window
-- tracking, conversation tags, and updates all existing RPCs/views.
--
-- Changes:
--   1. Add mode/mode_changed_at/mode_changed_by to chat_sessions
--   2. Add last_user_message_at to all platform contact tables
--   3. Recreate unified_conversations view with mode columns
--   4. Replace get_unified_conversations + get_conversation_detail with mode
--   5. Atomic takeover/release RPCs with concurrency protection
--   6. Auto-release stale takeovers
--   7. Messaging window status RPC
--   8. Conversation tags tables + CRUD
--   9. Public wrappers for all new functions
--
-- Depends on: create_unified_chat_management.sql
-- =====================================================

-- =====================================================
-- 1. ALTER chat_sessions: add mode columns
-- =====================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'chat_sessions' AND column_name = 'mode'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN mode character varying(20) DEFAULT 'ai'
            CHECK (mode IN ('ai', 'human', 'paused'));
        ALTER TABLE template.chat_sessions ADD COLUMN mode_changed_at timestamp with time zone;
        ALTER TABLE template.chat_sessions ADD COLUMN mode_changed_by uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_mode ON template.chat_sessions(mode);
    END IF;
END $$;

-- =====================================================
-- 2. ALTER contact tables: add last_user_message_at
-- =====================================================

DO $$
BEGIN
    -- WhatsApp
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'whatsapp_contacts' AND column_name = 'last_user_message_at'
    ) THEN
        ALTER TABLE template.whatsapp_contacts ADD COLUMN last_user_message_at timestamp with time zone;
    END IF;
    -- Messenger
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'messenger_contacts' AND column_name = 'last_user_message_at'
    ) THEN
        ALTER TABLE template.messenger_contacts ADD COLUMN last_user_message_at timestamp with time zone;
    END IF;
    -- Instagram
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'instagram_contacts' AND column_name = 'last_user_message_at'
    ) THEN
        ALTER TABLE template.instagram_contacts ADD COLUMN last_user_message_at timestamp with time zone;
    END IF;
    -- Telegram
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'telegram_contacts' AND column_name = 'last_user_message_at'
    ) THEN
        ALTER TABLE template.telegram_contacts ADD COLUMN last_user_message_at timestamp with time zone;
    END IF;
    -- TikTok
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'tiktok_contacts' AND column_name = 'last_user_message_at'
    ) THEN
        ALTER TABLE template.tiktok_contacts ADD COLUMN last_user_message_at timestamp with time zone;
    END IF;
END $$;

-- =====================================================
-- 3. Conversation tags tables
-- =====================================================

CREATE TABLE IF NOT EXISTS template.conversation_tags (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(100) NOT NULL,
    color character varying(30) DEFAULT 'gray',
    sort_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT conversation_tags_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS template.conversation_session_tags (
    session_id uuid NOT NULL,
    tag_id uuid NOT NULL REFERENCES template.conversation_tags(id) ON DELETE CASCADE,
    tagged_by uuid,
    tagged_at timestamp with time zone DEFAULT now(),
    CONSTRAINT conversation_session_tags_pkey PRIMARY KEY (session_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_session_tags_session ON template.conversation_session_tags(session_id);
CREATE INDEX IF NOT EXISTS idx_conv_session_tags_tag ON template.conversation_session_tags(tag_id);

-- =====================================================
-- 4. Recreate unified_conversations view WITH mode
-- =====================================================

DROP VIEW IF EXISTS template.unified_conversations CASCADE;
CREATE OR REPLACE VIEW template.unified_conversations AS
SELECT
    cs.id AS session_id,
    cs.channel,
    cs.started_at,
    cs.last_message_at,
    cs.ended_at,
    cs.user_id AS session_user_id,
    cs.metadata AS session_metadata,
    cs.mode,
    cs.mode_changed_at,
    cs.mode_changed_by,
    COALESCE(wc.id, mc.id, ic.id, tc.id, tkc.id) AS contact_id,
    COALESCE(wc.display_name, mc.display_name, ic.display_name, tc.display_name, tkc.display_name) AS contact_name,
    COALESCE(wc.phone_number::text, mc.psid::text, ic.igsid::text, tc.telegram_chat_id::text, tkc.open_id::text) AS platform_identifier,
    COALESCE(wc.auth_status, mc.auth_status, ic.auth_status, tc.auth_status, tkc.auth_status)::text AS auth_status,
    COALESCE(wc.user_id, mc.user_id, ic.user_id, tc.user_id, tkc.user_id) AS linked_user_id,
    COALESCE(wc.total_messages, mc.total_messages, ic.total_messages, tc.total_messages, tkc.total_messages, 0) AS contact_total_messages,
    COALESCE(mc.profile_pic_url, ic.profile_pic_url, tc.profile_pic_url, tkc.avatar_url) AS contact_avatar_url,
    COALESCE(ic.username::text, tc.username::text, tkc.username::text) AS contact_username,
    -- Last user message time for messaging window calculation
    COALESCE(
        wc.last_user_message_at, mc.last_user_message_at,
        ic.last_user_message_at, tc.last_user_message_at, tkc.last_user_message_at
    ) AS last_user_message_at
FROM template.chat_sessions cs
LEFT JOIN template.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
LEFT JOIN template.messenger_contacts mc ON cs.messenger_contact_id = mc.id
LEFT JOIN template.instagram_contacts ic ON cs.instagram_contact_id = ic.id
LEFT JOIN template.telegram_contacts tc ON cs.telegram_contact_id = tc.id
LEFT JOIN template.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok');

-- =====================================================
-- 5. REPLACE get_unified_conversations (add mode + filter)
-- =====================================================

DROP FUNCTION IF EXISTS template.get_unified_conversations(text, text, text, timestamptz, timestamptz, integer, integer);
DROP FUNCTION IF EXISTS template.get_unified_conversations(text, text, text, timestamptz, timestamptz, integer, integer, text, uuid);
CREATE OR REPLACE FUNCTION template.get_unified_conversations(
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50,
    p_mode text DEFAULT NULL,
    p_tag_id uuid DEFAULT NULL
)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, session_message_count bigint,
    last_message_content text, last_message_role text, is_active boolean,
    mode text, mode_changed_at timestamptz, mode_changed_by uuid,
    last_user_message_at timestamptz, window_open boolean, tags jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_offset integer;
BEGIN
    v_offset := (GREATEST(p_page, 1) - 1) * p_limit;

    RETURN QUERY
    SELECT
        uc.session_id,
        uc.channel::text,
        uc.started_at,
        uc.last_message_at,
        uc.ended_at,
        uc.contact_id,
        uc.contact_name::text,
        uc.platform_identifier::text,
        uc.auth_status::text,
        uc.linked_user_id,
        uc.contact_total_messages::integer,
        uc.contact_avatar_url::text,
        uc.contact_username::text,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id) AS session_message_count,
        (SELECT cm.content FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1) AS last_message_content,
        (SELECT cm.role::text FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1) AS last_message_role,
        (uc.ended_at IS NULL)::boolean AS is_active,
        COALESCE(uc.mode, 'ai')::text AS mode,
        uc.mode_changed_at,
        uc.mode_changed_by,
        uc.last_user_message_at,
        -- Window calculation: open if last user msg within 24h (or unlimited for telegram)
        CASE
            WHEN uc.channel = 'telegram' THEN true
            WHEN uc.last_user_message_at IS NULL THEN false
            WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
            ELSE false
        END AS window_open,
        -- Tags as JSON array
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
            FROM template.conversation_session_tags cst
            JOIN template.conversation_tags t ON cst.tag_id = t.id
            WHERE cst.session_id = uc.session_id
        ), '[]'::jsonb) AS tags
    FROM template.unified_conversations uc
    WHERE
        (p_channel IS NULL OR uc.channel = p_channel)
        AND (p_auth_status IS NULL OR uc.auth_status = p_auth_status)
        AND (p_date_from IS NULL OR uc.last_message_at >= p_date_from)
        AND (p_date_to IS NULL OR uc.last_message_at <= p_date_to)
        AND (p_mode IS NULL OR COALESCE(uc.mode, 'ai') = p_mode)
        AND (p_tag_id IS NULL OR EXISTS (
            SELECT 1 FROM template.conversation_session_tags cst WHERE cst.session_id = uc.session_id AND cst.tag_id = p_tag_id
        ))
        AND (p_search IS NULL OR p_search = '' OR
            uc.contact_name ILIKE '%' || p_search || '%' OR
            uc.platform_identifier ILIKE '%' || p_search || '%' OR
            uc.contact_username ILIKE '%' || p_search || '%'
        )
    ORDER BY uc.last_message_at DESC NULLS LAST
    LIMIT p_limit
    OFFSET v_offset;
END;
$function$;

-- =====================================================
-- 5b. REPLACE count_unified_conversations (add mode + tag filter)
-- =====================================================

DROP FUNCTION IF EXISTS template.count_unified_conversations(text, text, text, timestamptz, timestamptz);
DROP FUNCTION IF EXISTS template.count_unified_conversations(text, text, text, timestamptz, timestamptz, text, uuid);
CREATE OR REPLACE FUNCTION template.count_unified_conversations(
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL,
    p_mode text DEFAULT NULL,
    p_tag_id uuid DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_count bigint;
BEGIN
    SELECT COUNT(*)
    INTO v_count
    FROM template.unified_conversations uc
    WHERE
        (p_channel IS NULL OR uc.channel = p_channel)
        AND (p_auth_status IS NULL OR uc.auth_status = p_auth_status)
        AND (p_date_from IS NULL OR uc.last_message_at >= p_date_from)
        AND (p_date_to IS NULL OR uc.last_message_at <= p_date_to)
        AND (p_mode IS NULL OR COALESCE(uc.mode, 'ai') = p_mode)
        AND (p_tag_id IS NULL OR EXISTS (
            SELECT 1 FROM template.conversation_session_tags cst WHERE cst.session_id = uc.session_id AND cst.tag_id = p_tag_id
        ))
        AND (p_search IS NULL OR p_search = '' OR
            uc.contact_name ILIKE '%' || p_search || '%' OR
            uc.platform_identifier ILIKE '%' || p_search || '%' OR
            uc.contact_username ILIKE '%' || p_search || '%'
        );

    RETURN v_count;
END;
$function$;

-- =====================================================
-- 6. REPLACE get_conversation_detail (add mode + window)
-- =====================================================

DROP FUNCTION IF EXISTS template.get_conversation_detail(uuid);
CREATE OR REPLACE FUNCTION template.get_conversation_detail(
    p_session_id uuid
)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, contact_total_sessions integer,
    linked_user_name text, linked_user_email text, session_message_count bigint,
    is_active boolean,
    mode text, mode_changed_at timestamptz, mode_changed_by uuid, mode_agent_name text,
    last_user_message_at timestamptz, window_hours integer, window_expires_at timestamptz,
    window_open boolean, remaining_minutes integer, tags jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        uc.session_id,
        uc.channel::text,
        uc.started_at,
        uc.last_message_at,
        uc.ended_at,
        uc.contact_id,
        uc.contact_name::text,
        uc.platform_identifier::text,
        uc.auth_status::text,
        uc.linked_user_id,
        uc.contact_total_messages::integer,
        uc.contact_avatar_url::text,
        uc.contact_username::text,
        COALESCE(
            (SELECT wc2.total_sessions FROM template.whatsapp_contacts wc2 WHERE wc2.id = uc.contact_id),
            (SELECT mc2.total_sessions FROM template.messenger_contacts mc2 WHERE mc2.id = uc.contact_id),
            (SELECT ic2.total_sessions FROM template.instagram_contacts ic2 WHERE ic2.id = uc.contact_id),
            (SELECT tc2.total_sessions FROM template.telegram_contacts tc2 WHERE tc2.id = uc.contact_id),
            (SELECT tkc2.total_sessions FROM template.tiktok_contacts tkc2 WHERE tkc2.id = uc.contact_id),
            0
        )::integer AS contact_total_sessions,
        usr.full_name::text AS linked_user_name,
        usr.email::text AS linked_user_email,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id) AS session_message_count,
        (uc.ended_at IS NULL)::boolean AS is_active,
        -- Mode info
        COALESCE(uc.mode, 'ai')::text AS mode,
        uc.mode_changed_at,
        uc.mode_changed_by,
        agent_usr.full_name::text AS mode_agent_name,
        -- Messaging window
        uc.last_user_message_at,
        CASE WHEN uc.channel = 'telegram' THEN 0 ELSE 24 END AS window_hours,
        CASE
            WHEN uc.channel = 'telegram' THEN NULL
            WHEN uc.last_user_message_at IS NOT NULL THEN uc.last_user_message_at + interval '24 hours'
            ELSE NULL
        END AS window_expires_at,
        CASE
            WHEN uc.channel = 'telegram' THEN true
            WHEN uc.last_user_message_at IS NULL THEN false
            WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
            ELSE false
        END AS window_open,
        CASE
            WHEN uc.channel = 'telegram' THEN 999999
            WHEN uc.last_user_message_at IS NULL THEN 0
            ELSE GREATEST(0, EXTRACT(EPOCH FROM (uc.last_user_message_at + interval '24 hours' - now())) / 60)::integer
        END AS remaining_minutes,
        -- Tags
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
            FROM template.conversation_session_tags cst
            JOIN template.conversation_tags t ON cst.tag_id = t.id
            WHERE cst.session_id = uc.session_id
        ), '[]'::jsonb) AS tags
    FROM template.unified_conversations uc
    LEFT JOIN template.users usr ON uc.linked_user_id = usr.id
    LEFT JOIN template.users agent_usr ON uc.mode_changed_by = agent_usr.id
    WHERE uc.session_id = p_session_id;
END;
$function$;

-- =====================================================
-- 7. Atomic takeover/release RPCs
-- =====================================================

-- Atomic takeover with concurrency check
CREATE OR REPLACE FUNCTION template.takeover_conversation(
    p_session_id uuid,
    p_agent_id uuid,
    p_timeout_minutes integer DEFAULT 60
)
RETURNS TABLE(success boolean, error_message text, current_mode text, current_agent_id uuid, current_agent_name text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_current_mode text;
    v_current_agent uuid;
    v_agent_name text;
BEGIN
    -- Lock the row to prevent race conditions
    SELECT cs.mode, cs.mode_changed_by
    INTO v_current_mode, v_current_agent
    FROM template.chat_sessions cs
    WHERE cs.id = p_session_id
    FOR UPDATE;

    IF v_current_mode IS NULL THEN
        RETURN QUERY SELECT false, 'Session not found'::text, NULL::text, NULL::uuid, NULL::text;
        RETURN;
    END IF;

    -- Check if already taken over by someone else
    IF v_current_mode = 'human' AND v_current_agent IS NOT NULL AND v_current_agent != p_agent_id THEN
        SELECT u.full_name INTO v_agent_name FROM template.users u WHERE u.id = v_current_agent;
        RETURN QUERY SELECT false,
            ('المحادثة محجوزة بواسطة ' || COALESCE(v_agent_name, 'مستخدم آخر'))::text,
            v_current_mode, v_current_agent, v_agent_name;
        RETURN;
    END IF;

    -- Perform takeover
    UPDATE template.chat_sessions
    SET mode = 'human', mode_changed_at = now(), mode_changed_by = p_agent_id
    WHERE id = p_session_id;

    -- Add system note
    INSERT INTO template.chat_messages (session_id, role, content, channel, agent_id, metadata)
    SELECT p_session_id, 'system',
        '🔄 تم تولي المحادثة — الردود الآن يدوية',
        cs.channel, p_agent_id,
        jsonb_build_object('type', 'mode_change', 'new_mode', 'human', 'agent_id', p_agent_id::text)
    FROM template.chat_sessions cs WHERE cs.id = p_session_id;

    SELECT u.full_name INTO v_agent_name FROM template.users u WHERE u.id = p_agent_id;
    RETURN QUERY SELECT true, NULL::text, 'human'::text, p_agent_id, v_agent_name;
END;
$function$;

-- Atomic release
CREATE OR REPLACE FUNCTION template.release_conversation(
    p_session_id uuid,
    p_agent_id uuid
)
RETURNS TABLE(success boolean, error_message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_current_mode text;
    v_current_agent uuid;
BEGIN
    SELECT cs.mode, cs.mode_changed_by
    INTO v_current_mode, v_current_agent
    FROM template.chat_sessions cs
    WHERE cs.id = p_session_id
    FOR UPDATE;

    IF v_current_mode != 'human' THEN
        RETURN QUERY SELECT false, 'المحادثة ليست في وضع التولي'::text;
        RETURN;
    END IF;

    -- Only the owner or a manager can release
    -- (we don't strictly enforce owner-only here since managers need override)

    UPDATE template.chat_sessions
    SET mode = 'ai', mode_changed_at = now(), mode_changed_by = NULL
    WHERE id = p_session_id;

    -- Add system note
    INSERT INTO template.chat_messages (session_id, role, content, channel, agent_id, metadata)
    SELECT p_session_id, 'system',
        '🤖 تم إعادة المحادثة للمساعد الذكي',
        cs.channel, p_agent_id,
        jsonb_build_object('type', 'mode_change', 'new_mode', 'ai', 'released_by', p_agent_id::text)
    FROM template.chat_sessions cs WHERE cs.id = p_session_id;

    RETURN QUERY SELECT true, NULL::text;
END;
$function$;

-- Auto-release stale takeovers
CREATE OR REPLACE FUNCTION template.auto_release_stale_takeovers(
    p_timeout_minutes integer DEFAULT 60
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_count integer;
BEGIN
    WITH stale AS (
        UPDATE template.chat_sessions
        SET mode = 'ai', mode_changed_at = now(), mode_changed_by = NULL
        WHERE mode = 'human'
        AND mode_changed_at < now() - (p_timeout_minutes || ' minutes')::interval
        RETURNING id, channel
    )
    INSERT INTO template.chat_messages (session_id, role, content, channel, metadata)
    SELECT s.id, 'system',
        '⏰ تم إعادة المحادثة تلقائياً للمساعد الذكي (انتهاء المهلة)',
        s.channel,
        jsonb_build_object('type', 'mode_change', 'new_mode', 'ai', 'reason', 'timeout')
    FROM stale s;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;

-- Get session mode (lightweight check for webhooks)
CREATE OR REPLACE FUNCTION template.get_session_mode(p_session_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE v_mode text;
BEGIN
    SELECT COALESCE(cs.mode, 'ai') INTO v_mode
    FROM template.chat_sessions cs WHERE cs.id = p_session_id;
    RETURN COALESCE(v_mode, 'ai');
END;
$function$;

-- =====================================================
-- 8. Conversation tags CRUD
-- =====================================================

CREATE OR REPLACE FUNCTION template.list_conversation_tags()
RETURNS TABLE(id uuid, name text, color text, sort_order integer, is_active boolean, usage_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT t.id, t.name::text, t.color::text, t.sort_order, t.is_active,
        (SELECT COUNT(*) FROM template.conversation_session_tags cst WHERE cst.tag_id = t.id) AS usage_count
    FROM template.conversation_tags t
    WHERE t.is_active = true
    ORDER BY t.sort_order, t.name;
END;
$function$;

CREATE OR REPLACE FUNCTION template.create_conversation_tag(p_name text, p_color text DEFAULT 'gray', p_sort_order integer DEFAULT 0)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_id uuid;
BEGIN
    INSERT INTO template.conversation_tags (name, color, sort_order)
    VALUES (p_name, p_color, p_sort_order)
    RETURNING template.conversation_tags.id INTO v_id;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION template.toggle_session_tag(p_session_id uuid, p_tag_id uuid, p_user_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_exists boolean;
BEGIN
    SELECT EXISTS(SELECT 1 FROM template.conversation_session_tags WHERE session_id = p_session_id AND tag_id = p_tag_id) INTO v_exists;
    IF v_exists THEN
        DELETE FROM template.conversation_session_tags WHERE session_id = p_session_id AND tag_id = p_tag_id;
        RETURN false; -- removed
    ELSE
        INSERT INTO template.conversation_session_tags (session_id, tag_id, tagged_by) VALUES (p_session_id, p_tag_id, p_user_id);
        RETURN true; -- added
    END IF;
END;
$function$;

-- =====================================================
-- 9. Messaging window status (standalone)
-- =====================================================

CREATE OR REPLACE FUNCTION template.get_messaging_window_status(p_session_id uuid)
RETURNS TABLE(
    channel text, last_user_message_at timestamptz, window_hours integer,
    window_expires_at timestamptz, is_window_open boolean, remaining_minutes integer,
    requires_paid_template boolean, extended_window_available boolean, extended_window_hours integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        uc.channel::text,
        uc.last_user_message_at,
        CASE WHEN uc.channel = 'telegram' THEN 0 ELSE 24 END AS window_hours,
        CASE
            WHEN uc.channel = 'telegram' THEN NULL
            WHEN uc.last_user_message_at IS NOT NULL THEN uc.last_user_message_at + interval '24 hours'
            ELSE NULL
        END AS window_expires_at,
        CASE
            WHEN uc.channel = 'telegram' THEN true
            WHEN uc.last_user_message_at IS NULL THEN false
            WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
            ELSE false
        END AS is_window_open,
        CASE
            WHEN uc.channel = 'telegram' THEN 999999
            WHEN uc.last_user_message_at IS NULL THEN 0
            ELSE GREATEST(0, EXTRACT(EPOCH FROM (uc.last_user_message_at + interval '24 hours' - now())) / 60)::integer
        END AS remaining_minutes,
        CASE
            WHEN uc.channel IN ('telegram') THEN false
            WHEN uc.last_user_message_at IS NULL THEN true
            WHEN uc.last_user_message_at <= now() - interval '24 hours' THEN true
            ELSE false
        END AS requires_paid_template,
        CASE WHEN uc.channel IN ('messenger', 'instagram') THEN true ELSE false END AS extended_window_available,
        CASE WHEN uc.channel IN ('messenger', 'instagram') THEN 168 ELSE 0 END AS extended_window_hours -- 7 days
    FROM template.unified_conversations uc
    WHERE uc.session_id = p_session_id;
END;
$function$;

-- Full-text message search
CREATE OR REPLACE FUNCTION template.search_conversation_messages(
    p_query text,
    p_channel text DEFAULT NULL,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    message_id uuid, session_id uuid, role text, content text, channel text,
    created_at timestamptz, contact_name text, platform_identifier text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT cm.id, cm.session_id, cm.role::text, cm.content, cm.channel::text,
           cm.created_at, uc.contact_name::text, uc.platform_identifier::text
    FROM template.chat_messages cm
    JOIN template.unified_conversations uc ON cm.session_id = uc.session_id
    WHERE cm.content ILIKE '%' || p_query || '%'
    AND (p_channel IS NULL OR cm.channel = p_channel)
    ORDER BY cm.created_at DESC
    LIMIT p_limit;
END;
$function$;

-- =====================================================
-- 10. PUBLIC SCHEMA WRAPPERS (new/updated)
-- =====================================================

-- Drop existing public wrappers that have changed signatures
DROP FUNCTION IF EXISTS public.get_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, integer, integer);
DROP FUNCTION IF EXISTS public.get_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, integer, integer, text, uuid);
DROP FUNCTION IF EXISTS public.get_conversation_detail(uuid, uuid);
DROP FUNCTION IF EXISTS public.count_unified_conversations(uuid, text, text, text, timestamptz, timestamptz);
DROP FUNCTION IF EXISTS public.count_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, text, uuid);

-- Updated: get_unified_conversations (new signature with mode, tag_id)
CREATE OR REPLACE FUNCTION public.get_unified_conversations(
    p_tenant_id uuid, p_channel text DEFAULT NULL, p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL, p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL, p_page integer DEFAULT 1, p_limit integer DEFAULT 50,
    p_mode text DEFAULT NULL, p_tag_id uuid DEFAULT NULL
)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, session_message_count bigint,
    last_message_content text, last_message_role text, is_active boolean,
    mode text, mode_changed_at timestamptz, mode_changed_by uuid,
    last_user_message_at timestamptz, window_open boolean, tags jsonb
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_unified_conversations($1,$2,$3,$4,$5,$6,$7,$8,$9)', v_schema
    ) USING p_channel, p_search, p_auth_status, p_date_from, p_date_to, p_page, p_limit, p_mode, p_tag_id;
END;
$function$;

-- Updated: count_unified_conversations (new signature with mode, tag_id)
CREATE OR REPLACE FUNCTION public.count_unified_conversations(
    p_tenant_id uuid, p_channel text DEFAULT NULL, p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL, p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL, p_mode text DEFAULT NULL, p_tag_id uuid DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count bigint;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.count_unified_conversations($1,$2,$3,$4,$5,$6,$7)', v_schema
    ) INTO v_count USING p_channel, p_search, p_auth_status, p_date_from, p_date_to, p_mode, p_tag_id;
    RETURN COALESCE(v_count, 0);
END;
$function$;

-- Updated: get_conversation_detail (new return columns)
CREATE OR REPLACE FUNCTION public.get_conversation_detail(p_tenant_id uuid, p_session_id uuid)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, contact_total_sessions integer,
    linked_user_name text, linked_user_email text, session_message_count bigint,
    is_active boolean,
    mode text, mode_changed_at timestamptz, mode_changed_by uuid, mode_agent_name text,
    last_user_message_at timestamptz, window_hours integer, window_expires_at timestamptz,
    window_open boolean, remaining_minutes integer, tags jsonb
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.get_conversation_detail($1)', v_schema) USING p_session_id;
END;
$function$;

-- New: takeover_conversation
CREATE OR REPLACE FUNCTION public.takeover_conversation(p_tenant_id uuid, p_session_id uuid, p_agent_id uuid, p_timeout_minutes integer DEFAULT 60)
RETURNS TABLE(success boolean, error_message text, current_mode text, current_agent_id uuid, current_agent_name text)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.takeover_conversation($1,$2,$3)', v_schema) USING p_session_id, p_agent_id, p_timeout_minutes;
END;
$function$;

-- New: release_conversation
CREATE OR REPLACE FUNCTION public.release_conversation(p_tenant_id uuid, p_session_id uuid, p_agent_id uuid)
RETURNS TABLE(success boolean, error_message text)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.release_conversation($1,$2)', v_schema) USING p_session_id, p_agent_id;
END;
$function$;

-- New: auto_release_stale_takeovers
CREATE OR REPLACE FUNCTION public.auto_release_stale_takeovers(p_tenant_id uuid, p_timeout_minutes integer DEFAULT 60)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count integer;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.auto_release_stale_takeovers($1)', v_schema) INTO v_count USING p_timeout_minutes;
    RETURN COALESCE(v_count, 0);
END;
$function$;

-- New: get_session_mode
CREATE OR REPLACE FUNCTION public.get_session_mode(p_tenant_id uuid, p_session_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_mode text;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.get_session_mode($1)', v_schema) INTO v_mode USING p_session_id;
    RETURN COALESCE(v_mode, 'ai');
END;
$function$;

-- New: list_conversation_tags
CREATE OR REPLACE FUNCTION public.list_conversation_tags(p_tenant_id uuid)
RETURNS TABLE(id uuid, name text, color text, sort_order integer, is_active boolean, usage_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.list_conversation_tags()', v_schema);
END;
$function$;

-- New: create_conversation_tag
CREATE OR REPLACE FUNCTION public.create_conversation_tag(p_tenant_id uuid, p_name text, p_color text DEFAULT 'gray', p_sort_order integer DEFAULT 0)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.create_conversation_tag($1,$2,$3)', v_schema) INTO v_id USING p_name, p_color, p_sort_order;
    RETURN v_id;
END;
$function$;

-- New: toggle_session_tag
CREATE OR REPLACE FUNCTION public.toggle_session_tag(p_tenant_id uuid, p_session_id uuid, p_tag_id uuid, p_user_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.toggle_session_tag($1,$2,$3)', v_schema) INTO v_result USING p_session_id, p_tag_id, p_user_id;
    RETURN v_result;
END;
$function$;

-- New: get_messaging_window_status
CREATE OR REPLACE FUNCTION public.get_messaging_window_status(p_tenant_id uuid, p_session_id uuid)
RETURNS TABLE(
    channel text, last_user_message_at timestamptz, window_hours integer,
    window_expires_at timestamptz, is_window_open boolean, remaining_minutes integer,
    requires_paid_template boolean, extended_window_available boolean, extended_window_hours integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.get_messaging_window_status($1)', v_schema) USING p_session_id;
END;
$function$;

-- New: search_conversation_messages
CREATE OR REPLACE FUNCTION public.search_conversation_messages(p_tenant_id uuid, p_query text, p_channel text DEFAULT NULL, p_limit integer DEFAULT 50)
RETURNS TABLE(message_id uuid, session_id uuid, role text, content text, channel text, created_at timestamptz, contact_name text, platform_identifier text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.search_conversation_messages($1,$2,$3)', v_schema) USING p_query, p_channel, p_limit;
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.get_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, integer, integer, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversation_detail(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.takeover_conversation(uuid, uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_conversation(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auto_release_stale_takeovers(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_session_mode(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_conversation_tags(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_conversation_tag(uuid, text, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.toggle_session_tag(uuid, uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_messaging_window_status(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_conversation_messages(uuid, text, text, integer) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  PHASE 7 CHAT ENHANCEMENTS CREATED SUCCESSFULLY             ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Columns Added:                                              ║';
    RAISE NOTICE '║    - chat_sessions.mode, mode_changed_at, mode_changed_by   ║';
    RAISE NOTICE '║    - last_user_message_at on all 5 contact tables           ║';
    RAISE NOTICE '║  Tables Created: conversation_tags, conversation_session_tags║';
    RAISE NOTICE '║  View Updated: unified_conversations (mode + window)        ║';
    RAISE NOTICE '║  RPCs Updated: get_unified_conversations, get_conv_detail   ║';
    RAISE NOTICE '║  RPCs Created: takeover_conversation, release_conversation, ║';
    RAISE NOTICE '║    auto_release_stale_takeovers, get_session_mode,          ║';
    RAISE NOTICE '║    list/create conversation_tags, toggle_session_tag,       ║';
    RAISE NOTICE '║    get_messaging_window_status, search_conversation_messages║';
    RAISE NOTICE '║  Public Wrappers: 11 new/updated                            ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
