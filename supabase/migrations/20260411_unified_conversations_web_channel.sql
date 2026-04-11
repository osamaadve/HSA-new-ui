-- =====================================================
-- Add web channel to unified_conversations view
-- and update get_unified_conversations RPC
-- =====================================================
-- The unified_conversations view excluded 'web' from its
-- WHERE clause and only JOINed social contact tables.
-- This migration adds a UNION ALL for web sessions and
-- fixes the window_open CASE in get_unified_conversations.
-- count_unified_conversations needs NO changes (queries the view).
-- =====================================================

-- =====================================================
-- 1. Recreate unified_conversations VIEW in template schema
-- =====================================================
CREATE OR REPLACE VIEW template.unified_conversations AS
-- Social media channels (existing)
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
    COALESCE(wc.last_user_message_at, mc.last_user_message_at, ic.last_user_message_at, tc.last_user_message_at, tkc.last_user_message_at) AS last_user_message_at
FROM template.chat_sessions cs
    LEFT JOIN template.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
    LEFT JOIN template.messenger_contacts mc ON cs.messenger_contact_id = mc.id
    LEFT JOIN template.instagram_contacts ic ON cs.instagram_contact_id = ic.id
    LEFT JOIN template.telegram_contacts tc ON cs.telegram_contact_id = tc.id
    LEFT JOIN template.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
WHERE cs.channel::text = ANY (ARRAY['whatsapp','messenger','instagram','telegram','tiktok']::text[])

UNION ALL

-- Web channel sessions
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
    -- No external contact table for web; use session id as contact_id surrogate
    cs.id AS contact_id,
    -- contact_name: authenticated user's full_name, or 'زائر ويب' for visitors
    COALESCE(u.full_name, 'زائر ويب')::text AS contact_name,
    -- platform_identifier: user email or visitor_id from metadata
    COALESCE(u.email, cs.metadata->>'visitor_id', cs.id::text)::text AS platform_identifier,
    -- auth_status: derived from user_id presence
    (CASE WHEN cs.user_id IS NOT NULL THEN 'authenticated' ELSE 'visitor' END)::text AS auth_status,
    -- linked_user_id: directly from session
    cs.user_id AS linked_user_id,
    -- no contact-level total_messages for web
    0 AS contact_total_messages,
    -- avatar from users table if authenticated
    u.avatar_url AS contact_avatar_url,
    -- username: user email or visitor_id
    COALESCE(u.email, cs.metadata->>'visitor_id')::text AS contact_username,
    -- last_user_message_at: use session's last_message_at
    cs.last_message_at AS last_user_message_at
FROM template.chat_sessions cs
    LEFT JOIN template.users u ON cs.user_id = u.id
WHERE cs.channel = 'web';


-- =====================================================
-- 2. Update get_unified_conversations in template schema
--    Fix: window_open CASE should treat web like telegram (always open)
-- =====================================================
CREATE OR REPLACE FUNCTION template.get_unified_conversations(
    p_channel text DEFAULT NULL::text,
    p_search text DEFAULT NULL::text,
    p_auth_status text DEFAULT NULL::text,
    p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone,
    p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50,
    p_mode text DEFAULT NULL::text,
    p_tag_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(
    session_id uuid,
    channel text,
    started_at timestamp with time zone,
    last_message_at timestamp with time zone,
    ended_at timestamp with time zone,
    contact_id uuid,
    contact_name text,
    platform_identifier text,
    auth_status text,
    linked_user_id uuid,
    contact_total_messages integer,
    contact_avatar_url text,
    contact_username text,
    session_message_count bigint,
    last_message_content text,
    last_message_role text,
    is_active boolean,
    mode text,
    mode_changed_at timestamp with time zone,
    mode_changed_by uuid,
    last_user_message_at timestamp with time zone,
    window_open boolean,
    tags jsonb,
    contact_tier text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE v_offset integer;
BEGIN
    v_offset := (GREATEST(p_page, 1) - 1) * p_limit;
    RETURN QUERY
    SELECT
        uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
        uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
        uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
        uc.contact_avatar_url::text, uc.contact_username::text,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id),
        (SELECT cm.content FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
        (SELECT cm.role::text FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
        (uc.ended_at IS NULL)::boolean,
        COALESCE(uc.mode, 'ai')::text,
        uc.mode_changed_at, uc.mode_changed_by, uc.last_user_message_at,
        -- window_open: web and telegram always open, others use 24h rule
        CASE
            WHEN uc.channel IN ('telegram', 'web') THEN true
            WHEN uc.last_user_message_at IS NULL THEN false
            WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
            ELSE false
        END,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
            FROM template.conversation_session_tags cst
            JOIN template.conversation_tags t ON cst.tag_id = t.id
            WHERE cst.session_id = uc.session_id
        ), '[]'::jsonb),
        -- contact_tier: authenticated if linked_user_id, check recognized list, else anonymous
        CASE
            WHEN uc.linked_user_id IS NOT NULL THEN 'authenticated'
            WHEN EXISTS (
                SELECT 1 FROM template.contact_list_members clm
                JOIN template.contact_lists cl ON clm.list_id = cl.id
                WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
                AND (
                    (uc.channel = 'whatsapp' AND clm.whatsapp_contact_id = uc.contact_id) OR
                    (uc.channel = 'messenger' AND clm.messenger_contact_id = uc.contact_id) OR
                    (uc.channel = 'instagram' AND clm.instagram_contact_id = uc.contact_id) OR
                    (uc.channel = 'telegram' AND clm.telegram_contact_id = uc.contact_id) OR
                    (uc.channel = 'tiktok' AND clm.tiktok_contact_id = uc.contact_id)
                )
            ) THEN 'recognized'
            ELSE 'anonymous'
        END::text
    FROM template.unified_conversations uc
    WHERE (p_channel IS NULL OR uc.channel = p_channel)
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
    LIMIT p_limit OFFSET v_offset;
END;
$function$;


-- =====================================================
-- 3. Apply to ALL existing tenant schemas
-- =====================================================
DO $$
DECLARE
    v_schema TEXT;
    v_has_tables BOOLEAN;
BEGIN
    FOR v_schema IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        BEGIN
        -- Check if this tenant schema has the required tables
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = v_schema AND table_name = 'chat_sessions'
        ) INTO v_has_tables;

        IF NOT v_has_tables THEN
            RAISE NOTICE 'Skipping schema % — missing chat_sessions table', v_schema;
            CONTINUE;
        END IF;

        -- 3a. Recreate unified_conversations view in tenant schema
        EXECUTE format($view$
            CREATE OR REPLACE VIEW %I.unified_conversations AS
            -- Social media channels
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
                COALESCE(wc.last_user_message_at, mc.last_user_message_at, ic.last_user_message_at, tc.last_user_message_at, tkc.last_user_message_at) AS last_user_message_at
            FROM %I.chat_sessions cs
                LEFT JOIN %I.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
                LEFT JOIN %I.messenger_contacts mc ON cs.messenger_contact_id = mc.id
                LEFT JOIN %I.instagram_contacts ic ON cs.instagram_contact_id = ic.id
                LEFT JOIN %I.telegram_contacts tc ON cs.telegram_contact_id = tc.id
                LEFT JOIN %I.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
            WHERE cs.channel::text = ANY (ARRAY['whatsapp','messenger','instagram','telegram','tiktok']::text[])

            UNION ALL

            -- Web channel sessions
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
                cs.id AS contact_id,
                COALESCE(u.full_name, 'زائر ويب')::text AS contact_name,
                COALESCE(u.email, cs.metadata->>'visitor_id', cs.id::text)::text AS platform_identifier,
                (CASE WHEN cs.user_id IS NOT NULL THEN 'authenticated' ELSE 'visitor' END)::text AS auth_status,
                cs.user_id AS linked_user_id,
                0 AS contact_total_messages,
                u.avatar_url AS contact_avatar_url,
                COALESCE(u.email, cs.metadata->>'visitor_id')::text AS contact_username,
                cs.last_message_at AS last_user_message_at
            FROM %I.chat_sessions cs
                LEFT JOIN %I.users u ON cs.user_id = u.id
            WHERE cs.channel = 'web'
        $view$,
            v_schema,
            v_schema, v_schema, v_schema, v_schema, v_schema, v_schema,
            v_schema, v_schema
        );

        -- 3b. Recreate get_unified_conversations in tenant schema
        EXECUTE format($func$
            CREATE OR REPLACE FUNCTION %I.get_unified_conversations(
                p_channel text DEFAULT NULL::text,
                p_search text DEFAULT NULL::text,
                p_auth_status text DEFAULT NULL::text,
                p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone,
                p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone,
                p_page integer DEFAULT 1,
                p_limit integer DEFAULT 50,
                p_mode text DEFAULT NULL::text,
                p_tag_id uuid DEFAULT NULL::uuid
            )
            RETURNS TABLE(
                session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
                ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
                auth_status text, linked_user_id uuid, contact_total_messages integer,
                contact_avatar_url text, contact_username text, session_message_count bigint,
                last_message_content text, last_message_role text, is_active boolean,
                mode text, mode_changed_at timestamptz, mode_changed_by uuid,
                last_user_message_at timestamptz, window_open boolean, tags jsonb, contact_tier text
            )
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $inner$
            DECLARE v_offset integer;
            BEGIN
                v_offset := (GREATEST(p_page, 1) - 1) * p_limit;
                RETURN QUERY
                SELECT
                    uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
                    uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
                    uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
                    uc.contact_avatar_url::text, uc.contact_username::text,
                    (SELECT COUNT(*) FROM %I.chat_messages cm WHERE cm.session_id = uc.session_id),
                    (SELECT cm.content FROM %I.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
                    (SELECT cm.role::text FROM %I.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
                    (uc.ended_at IS NULL)::boolean,
                    COALESCE(uc.mode, 'ai')::text,
                    uc.mode_changed_at, uc.mode_changed_by, uc.last_user_message_at,
                    CASE
                        WHEN uc.channel IN ('telegram', 'web') THEN true
                        WHEN uc.last_user_message_at IS NULL THEN false
                        WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
                        ELSE false
                    END,
                    COALESCE((
                        SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
                        FROM %I.conversation_session_tags cst
                        JOIN %I.conversation_tags t ON cst.tag_id = t.id
                        WHERE cst.session_id = uc.session_id
                    ), '[]'::jsonb),
                    CASE
                        WHEN uc.linked_user_id IS NOT NULL THEN 'authenticated'
                        WHEN EXISTS (
                            SELECT 1 FROM %I.contact_list_members clm
                            JOIN %I.contact_lists cl ON clm.list_id = cl.id
                            WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
                            AND (
                                (uc.channel = 'whatsapp' AND clm.whatsapp_contact_id = uc.contact_id) OR
                                (uc.channel = 'messenger' AND clm.messenger_contact_id = uc.contact_id) OR
                                (uc.channel = 'instagram' AND clm.instagram_contact_id = uc.contact_id) OR
                                (uc.channel = 'telegram' AND clm.telegram_contact_id = uc.contact_id) OR
                                (uc.channel = 'tiktok' AND clm.tiktok_contact_id = uc.contact_id)
                            )
                        ) THEN 'recognized'
                        ELSE 'anonymous'
                    END::text
                FROM %I.unified_conversations uc
                WHERE (p_channel IS NULL OR uc.channel = p_channel)
                    AND (p_auth_status IS NULL OR uc.auth_status = p_auth_status)
                    AND (p_date_from IS NULL OR uc.last_message_at >= p_date_from)
                    AND (p_date_to IS NULL OR uc.last_message_at <= p_date_to)
                    AND (p_mode IS NULL OR COALESCE(uc.mode, 'ai') = p_mode)
                    AND (p_tag_id IS NULL OR EXISTS (
                        SELECT 1 FROM %I.conversation_session_tags cst WHERE cst.session_id = uc.session_id AND cst.tag_id = p_tag_id
                    ))
                    AND (p_search IS NULL OR p_search = '' OR
                        uc.contact_name ILIKE '%%' || p_search || '%%' OR
                        uc.platform_identifier ILIKE '%%' || p_search || '%%' OR
                        uc.contact_username ILIKE '%%' || p_search || '%%'
                    )
                ORDER BY uc.last_message_at DESC NULLS LAST
                LIMIT p_limit OFFSET v_offset;
            END;
            $inner$
        $func$,
            v_schema,
            v_schema, v_schema, v_schema,
            v_schema, v_schema,
            v_schema, v_schema,
            v_schema,
            v_schema
        );

        RAISE NOTICE 'Updated unified_conversations view and get_unified_conversations RPC for schema: %', v_schema;

        EXCEPTION WHEN undefined_table OR OTHERS THEN
            RAISE NOTICE 'Skipping schema % — error: %', v_schema, SQLERRM;
        END;
    END LOOP;
END;
$$;
