-- =====================================================
-- Migration: Unified Customer Management RPC Updates
-- Date: 2026-03-16
-- Gaps: G11, G31, G32, G33, G34
-- =====================================================
-- Changes:
--   1. get_unified_customers: Add phone, username, tier counts (G31, G32)
--   2. get_unified_conversations: Add contact_tier field (G34)
--   3. get_conversation_detail: Add contact_tier field (G34)
--   4. list_tickets: Add contact_display_name fallback (G11)
--   5. get_customer_detail: NEW RPC for detail panel (G33)
--
-- Strategy:
--   - DROP old signatures (different return types require DROP+CREATE)
--   - CREATE in template schema
--   - CREATE public schema routers
--   - Loop through active tenants to apply template functions
-- =====================================================

-- =========================================================
-- STEP 1: DROP old function signatures in PUBLIC schema
--         (return type changes require DROP first)
-- =========================================================

DROP FUNCTION IF EXISTS public.get_unified_customers(uuid, text, text, text, boolean, integer, integer, integer);
DROP FUNCTION IF EXISTS public.get_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, integer, integer, text, uuid);
DROP FUNCTION IF EXISTS public.get_conversation_detail(uuid, uuid);
DROP FUNCTION IF EXISTS public.list_tickets(uuid, uuid, text, jsonb, jsonb);

-- =========================================================
-- STEP 2: DROP old function signatures in TEMPLATE schema
-- =========================================================

DROP FUNCTION IF EXISTS template.get_unified_customers(text, text, text, boolean, integer, integer, integer);
DROP FUNCTION IF EXISTS template.get_unified_conversations(text, text, text, timestamptz, timestamptz, integer, integer, text, uuid);
DROP FUNCTION IF EXISTS template.get_conversation_detail(uuid);

-- =========================================================
-- STEP 3: CREATE functions in TEMPLATE schema
-- =========================================================

-- ---------------------------------------------------------
-- 3a. template.get_unified_customers (G31 + G32)
--     Added: phone, username, anonymous_count, recognized_count, authenticated_count
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION template.get_unified_customers(
    p_tier text DEFAULT NULL,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_has_tickets boolean DEFAULT NULL,
    p_active_days integer DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    customer_id text,
    display_name text,
    platform text,
    platform_identifier text,
    avatar_url text,
    tier text,
    auth_status text,
    contact_id uuid,
    user_id uuid,
    total_messages integer,
    total_sessions integer,
    total_tickets bigint,
    last_message_at timestamptz,
    last_activity_at timestamptz,
    created_at timestamptz,
    recognized_list_name text,
    user_email text,
    user_role text,
    total_count bigint,
    phone text,
    username text,
    anonymous_count bigint,
    recognized_count bigint,
    authenticated_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_offset integer;
    v_total bigint;
    v_anonymous bigint := 0;
    v_recognized bigint := 0;
    v_authenticated bigint := 0;
BEGIN
    v_offset := (GREATEST(p_page, 1) - 1) * p_limit;

    -- Count total + tier breakdown (G32)
    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE tv = 'anonymous'),
        COUNT(*) FILTER (WHERE tv = 'recognized'),
        COUNT(*) FILTER (WHERE tv = 'authenticated')
    INTO v_total, v_anonymous, v_recognized, v_authenticated
    FROM (
        SELECT
            CASE
                WHEN b.uid IS NOT NULL THEN 'authenticated'
                WHEN EXISTS (
                    SELECT 1 FROM template.contact_list_members clm
                    JOIN template.contact_lists cl ON clm.list_id = cl.id
                    WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
                    AND (
                        (b.plt = 'whatsapp' AND clm.whatsapp_contact_id = b.cid) OR
                        (b.plt = 'messenger' AND clm.messenger_contact_id = b.cid) OR
                        (b.plt = 'instagram' AND clm.instagram_contact_id = b.cid) OR
                        (b.plt = 'telegram' AND clm.telegram_contact_id = b.cid) OR
                        (b.plt = 'tiktok' AND clm.tiktok_contact_id = b.cid)
                    )
                ) THEN 'recognized'
                ELSE 'anonymous'
            END AS tv
        FROM (
            SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt
            FROM template.social_contacts sc
            WHERE (p_platform IS NULL OR sc.platform = p_platform)
              AND (p_search IS NULL OR (
                  sc.display_name ILIKE '%' || p_search || '%' OR
                  sc.platform_identifier ILIKE '%' || p_search || '%' OR
                  sc.phone ILIKE '%' || p_search || '%' OR
                  sc.email ILIKE '%' || p_search || '%' OR
                  sc.username ILIKE '%' || p_search || '%'
              ))
              AND (p_active_days IS NULL OR sc.last_message_at > NOW() - (p_active_days || ' days')::interval)
            UNION ALL
            SELECT NULL, u.id, 'portal'
            FROM template.users u
            WHERE u.role = 'customer'
              AND u.id NOT IN (SELECT sc2.user_id FROM template.social_contacts sc2 WHERE sc2.user_id IS NOT NULL)
              AND (p_platform IS NULL OR p_platform = 'portal')
              AND (p_search IS NULL OR (
                  u.full_name ILIKE '%' || p_search || '%' OR
                  u.email ILIKE '%' || p_search || '%'
              ))
        ) b
    ) tc
    WHERE (p_tier IS NULL OR tc.tv = p_tier);

    -- Paginated results
    RETURN QUERY
    SELECT
        CASE WHEN base.uid IS NOT NULL THEN 'u:' || base.uid::text ELSE 'c:' || base.cid::text END,
        base.dname::text,
        base.plt::text,
        base.pident::text,
        base.avatar::text,
        CASE
            WHEN base.uid IS NOT NULL THEN 'authenticated'
            WHEN EXISTS (
                SELECT 1 FROM template.contact_list_members clm
                JOIN template.contact_lists cl ON clm.list_id = cl.id
                WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
                AND (
                    (base.plt = 'whatsapp' AND clm.whatsapp_contact_id = base.cid) OR
                    (base.plt = 'messenger' AND clm.messenger_contact_id = base.cid) OR
                    (base.plt = 'instagram' AND clm.instagram_contact_id = base.cid) OR
                    (base.plt = 'telegram' AND clm.telegram_contact_id = base.cid) OR
                    (base.plt = 'tiktok' AND clm.tiktok_contact_id = base.cid)
                )
            ) THEN 'recognized'
            ELSE 'anonymous'
        END::text,
        base.astatus::text,
        base.cid,
        base.uid,
        base.tmsg,
        base.tsess,
        COALESCE(tkt.ticket_count, 0),
        base.lma,
        GREATEST(base.lma, base.ca),
        base.ca,
        rec_list.list_name,
        usr.email::text,
        usr.role::text,
        v_total,
        base.ph::text,
        base.uname::text,
        v_anonymous,
        v_recognized,
        v_authenticated
    FROM (
        SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt,
               sc.display_name AS dname, sc.platform_identifier AS pident,
               sc.profile_pic_url AS avatar,
               sc.total_messages AS tmsg, sc.total_sessions AS tsess,
               sc.last_message_at AS lma, sc.created_at AS ca,
               sc.auth_status AS astatus,
               sc.phone AS ph, sc.username AS uname
        FROM template.social_contacts sc
        WHERE (p_platform IS NULL OR sc.platform = p_platform)
          AND (p_search IS NULL OR (
              sc.display_name ILIKE '%' || p_search || '%' OR
              sc.platform_identifier ILIKE '%' || p_search || '%' OR
              sc.phone ILIKE '%' || p_search || '%' OR
              sc.email ILIKE '%' || p_search || '%' OR
              sc.username ILIKE '%' || p_search || '%'
          ))
          AND (p_active_days IS NULL OR sc.last_message_at > NOW() - (p_active_days || ' days')::interval)
        UNION ALL
        SELECT NULL, u.id, 'portal', u.full_name, u.email, NULL,
               0, 0, NULL, u.created_at, 'authenticated', NULL, NULL
        FROM template.users u
        WHERE u.role = 'customer'
          AND u.id NOT IN (SELECT sc2.user_id FROM template.social_contacts sc2 WHERE sc2.user_id IS NOT NULL)
          AND (p_platform IS NULL OR p_platform = 'portal')
          AND (p_search IS NULL OR (
              u.full_name ILIKE '%' || p_search || '%' OR
              u.email ILIKE '%' || p_search || '%'
          ))
    ) base
    LEFT JOIN LATERAL (
        SELECT COUNT(*)::bigint AS ticket_count
        FROM template.tickets t
        WHERE (t.requester_id = base.uid AND base.uid IS NOT NULL)
           OR (base.plt = 'whatsapp' AND t.whatsapp_contact_id = base.cid)
           OR (base.plt = 'messenger' AND t.messenger_contact_id = base.cid)
           OR (base.plt = 'instagram' AND t.instagram_contact_id = base.cid)
           OR (base.plt = 'telegram' AND t.telegram_contact_id = base.cid)
           OR (base.plt = 'tiktok' AND t.tiktok_contact_id = base.cid)
    ) tkt ON true
    LEFT JOIN LATERAL (
        SELECT cl.name::text AS list_name
        FROM template.contact_list_members clm
        JOIN template.contact_lists cl ON clm.list_id = cl.id
        WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
        AND (
            (base.plt = 'whatsapp' AND clm.whatsapp_contact_id = base.cid) OR
            (base.plt = 'messenger' AND clm.messenger_contact_id = base.cid) OR
            (base.plt = 'instagram' AND clm.instagram_contact_id = base.cid) OR
            (base.plt = 'telegram' AND clm.telegram_contact_id = base.cid) OR
            (base.plt = 'tiktok' AND clm.tiktok_contact_id = base.cid)
        )
        LIMIT 1
    ) rec_list ON true
    LEFT JOIN template.users usr ON base.uid = usr.id
    WHERE (p_tier IS NULL OR (
        CASE
            WHEN base.uid IS NOT NULL THEN 'authenticated'
            WHEN rec_list.list_name IS NOT NULL THEN 'recognized'
            ELSE 'anonymous'
        END = p_tier
    ))
    AND (p_has_tickets IS NULL OR (
        (p_has_tickets = true AND COALESCE(tkt.ticket_count, 0) > 0) OR
        (p_has_tickets = false AND COALESCE(tkt.ticket_count, 0) = 0)
    ))
    ORDER BY GREATEST(base.lma, base.ca) DESC NULLS LAST
    LIMIT p_limit OFFSET v_offset;
END;
$function$;

-- ---------------------------------------------------------
-- 3b. template.get_unified_conversations (G34)
--     Added: contact_tier
-- ---------------------------------------------------------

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
    last_user_message_at timestamptz, window_open boolean, tags jsonb,
    contact_tier text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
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
        CASE
            WHEN uc.channel = 'telegram' THEN true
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
        -- NEW: contact_tier (G34)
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

-- ---------------------------------------------------------
-- 3c. template.get_conversation_detail (G34)
--     Added: contact_tier
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION template.get_conversation_detail(p_session_id uuid)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, contact_total_sessions integer,
    linked_user_name text, linked_user_email text, session_message_count bigint,
    is_active boolean, mode text, mode_changed_at timestamptz, mode_changed_by uuid,
    mode_agent_name text, last_user_message_at timestamptz, window_hours integer,
    window_expires_at timestamptz, window_open boolean, remaining_minutes integer,
    tags jsonb, contact_tier text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
        uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
        uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
        uc.contact_avatar_url::text, uc.contact_username::text,
        COALESCE(
            (SELECT wc2.total_sessions FROM template.whatsapp_contacts wc2 WHERE wc2.id = uc.contact_id),
            (SELECT mc2.total_sessions FROM template.messenger_contacts mc2 WHERE mc2.id = uc.contact_id),
            (SELECT ic2.total_sessions FROM template.instagram_contacts ic2 WHERE ic2.id = uc.contact_id),
            (SELECT tc2.total_sessions FROM template.telegram_contacts tc2 WHERE tc2.id = uc.contact_id),
            (SELECT tkc2.total_sessions FROM template.tiktok_contacts tkc2 WHERE tkc2.id = uc.contact_id),
            0
        )::integer,
        usr.full_name::text, usr.email::text,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id),
        (uc.ended_at IS NULL)::boolean,
        COALESCE(uc.mode, 'ai')::text, uc.mode_changed_at, uc.mode_changed_by,
        agent_usr.full_name::text,
        uc.last_user_message_at,
        CASE WHEN uc.channel = 'telegram' THEN 0 ELSE 24 END,
        CASE WHEN uc.channel = 'telegram' THEN NULL
             WHEN uc.last_user_message_at IS NOT NULL THEN uc.last_user_message_at + interval '24 hours'
             ELSE NULL END,
        CASE WHEN uc.channel = 'telegram' THEN true
             WHEN uc.last_user_message_at IS NULL THEN false
             WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
             ELSE false END,
        CASE WHEN uc.channel = 'telegram' THEN 999999
             WHEN uc.last_user_message_at IS NULL THEN 0
             ELSE GREATEST(0, EXTRACT(EPOCH FROM (uc.last_user_message_at + interval '24 hours' - now())) / 60)::integer END,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
            FROM template.conversation_session_tags cst
            JOIN template.conversation_tags t ON cst.tag_id = t.id
            WHERE cst.session_id = uc.session_id
        ), '[]'::jsonb),
        -- NEW: contact_tier (G34)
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
    LEFT JOIN template.users usr ON uc.linked_user_id = usr.id
    LEFT JOIN template.users agent_usr ON uc.mode_changed_by = agent_usr.id
    WHERE uc.session_id = p_session_id;
END;
$function$;

-- ---------------------------------------------------------
-- 3d. template.get_customer_detail (G33) — NEW RPC
--     Returns everything needed for the customer detail panel
--     in a single call: contact info, tier, stats, interests,
--     template history summary, recent tickets, list membership.
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION template.get_customer_detail(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(
    -- Identity
    contact_id uuid,
    display_name text,
    platform text,
    platform_identifier text,
    avatar_url text,
    phone text,
    username text,
    email text,
    -- Tier
    tier text,
    auth_status text,
    user_id uuid,
    user_name text,
    user_email text,
    user_role text,
    -- Recognized info
    recognized_list_id uuid,
    recognized_list_name text,
    recognized_tags jsonb,
    -- Stats
    total_messages integer,
    total_sessions integer,
    total_tickets bigint,
    last_message_at timestamptz,
    created_at timestamptz,
    -- Interests
    interests jsonb,
    -- Template message summary
    template_total integer,
    template_delivered integer,
    template_marketing integer,
    template_failed integer,
    -- Contact list memberships (non-system lists)
    list_memberships jsonb,
    -- Recent tickets (last 5)
    recent_tickets jsonb,
    -- Recent conversations (last 5)
    recent_conversations jsonb
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_contact RECORD;
    v_user_id uuid;
    v_tier text;
    v_rec_list_id uuid;
    v_rec_list_name text;
    v_rec_tags jsonb;
BEGIN
    -- Get contact from social_contacts view
    SELECT sc.* INTO v_contact
    FROM template.social_contacts sc
    WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id
    LIMIT 1;

    IF v_contact IS NULL THEN RETURN; END IF;

    v_user_id := v_contact.user_id;

    -- Determine tier
    IF v_user_id IS NOT NULL THEN
        v_tier := 'authenticated';
    ELSE
        SELECT cl.id, cl.name::text, clm.tags
        INTO v_rec_list_id, v_rec_list_name, v_rec_tags
        FROM template.contact_list_members clm
        JOIN template.contact_lists cl ON clm.list_id = cl.id
        WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
        AND (
            (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
            (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
            (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
            (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
            (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
        )
        LIMIT 1;

        IF v_rec_list_id IS NOT NULL THEN
            v_tier := 'recognized';
        ELSE
            v_tier := 'anonymous';
        END IF;
    END IF;

    RETURN QUERY
    SELECT
        v_contact.contact_id,
        v_contact.display_name::text,
        v_contact.platform::text,
        v_contact.platform_identifier::text,
        v_contact.profile_pic_url::text,
        v_contact.phone::text,
        v_contact.username::text,
        v_contact.email::text,
        v_tier,
        v_contact.auth_status::text,
        v_user_id,
        u.full_name::text,
        u.email::text,
        u.role::text,
        v_rec_list_id,
        v_rec_list_name,
        v_rec_tags,
        v_contact.total_messages,
        v_contact.total_sessions,
        -- Ticket count
        (SELECT COUNT(*)::bigint FROM template.tickets t
         WHERE (t.requester_id = v_user_id AND v_user_id IS NOT NULL)
            OR (p_platform = 'whatsapp' AND t.whatsapp_contact_id = p_contact_id)
            OR (p_platform = 'messenger' AND t.messenger_contact_id = p_contact_id)
            OR (p_platform = 'instagram' AND t.instagram_contact_id = p_contact_id)
            OR (p_platform = 'telegram' AND t.telegram_contact_id = p_contact_id)
            OR (p_platform = 'tiktok' AND t.tiktok_contact_id = p_contact_id)
        ),
        v_contact.last_message_at,
        v_contact.created_at,
        -- Interests
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'interest_type', ci.interest_type,
                'reference_name', ci.reference_name,
                'score', ci.score
            ))
            FROM template.contact_interests ci
            WHERE ci.contact_id = p_contact_id AND ci.platform = p_platform
        ), '[]'::jsonb),
        -- Template message stats
        COALESCE((SELECT COUNT(*)::integer FROM template.template_message_log tml
                  WHERE tml.contact_id = p_contact_id), 0),
        COALESCE((SELECT COUNT(*)::integer FROM template.template_message_log tml
                  WHERE tml.contact_id = p_contact_id AND tml.status IN ('delivered', 'read')), 0),
        COALESCE((SELECT COUNT(*)::integer FROM template.template_message_log tml
                  WHERE tml.contact_id = p_contact_id AND tml.template_category = 'MARKETING'), 0),
        COALESCE((SELECT COUNT(*)::integer FROM template.template_message_log tml
                  WHERE tml.contact_id = p_contact_id AND tml.status = 'failed'), 0),
        -- List memberships (non-system lists)
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', cl.id, 'name', cl.name, 'purpose', cl.purpose))
            FROM template.contact_list_members clm
            JOIN template.contact_lists cl ON clm.list_id = cl.id
            WHERE cl.is_active = true AND clm.is_subscribed = true
            AND (
                (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
                (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
                (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
                (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
                (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
            )
        ), '[]'::jsonb),
        -- Recent tickets (last 5)
        COALESCE((
            SELECT jsonb_agg(tk ORDER BY tk->>'created_at' DESC)
            FROM (
                SELECT jsonb_build_object(
                    'id', t.id, 'ticket_number', 'TKT-' || LPAD(t.ticket_number::text, 6, '0'),
                    'subject', t.subject, 'status', t.status,
                    'created_at', t.created_at, 'resolved_at', t.resolved_at
                ) AS tk
                FROM template.tickets t
                WHERE (t.requester_id = v_user_id AND v_user_id IS NOT NULL)
                   OR (p_platform = 'whatsapp' AND t.whatsapp_contact_id = p_contact_id)
                   OR (p_platform = 'messenger' AND t.messenger_contact_id = p_contact_id)
                   OR (p_platform = 'instagram' AND t.instagram_contact_id = p_contact_id)
                   OR (p_platform = 'telegram' AND t.telegram_contact_id = p_contact_id)
                   OR (p_platform = 'tiktok' AND t.tiktok_contact_id = p_contact_id)
                ORDER BY t.created_at DESC LIMIT 5
            ) sub
        ), '[]'::jsonb),
        -- Recent conversations (last 5)
        COALESCE((
            SELECT jsonb_agg(cv ORDER BY cv->>'last_message_at' DESC)
            FROM (
                SELECT jsonb_build_object(
                    'session_id', cs.id, 'channel', cs.channel,
                    'last_message_at', cs.last_message_at,
                    'message_count', (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = cs.id),
                    'ended_at', cs.ended_at
                ) AS cv
                FROM template.chat_sessions cs
                WHERE (
                    (p_platform = 'whatsapp' AND cs.whatsapp_contact_id = p_contact_id) OR
                    (p_platform = 'messenger' AND cs.messenger_contact_id = p_contact_id) OR
                    (p_platform = 'instagram' AND cs.instagram_contact_id = p_contact_id) OR
                    (p_platform = 'telegram' AND cs.telegram_contact_id = p_contact_id) OR
                    (p_platform = 'tiktok' AND cs.tiktok_contact_id = p_contact_id)
                )
                ORDER BY cs.last_message_at DESC NULLS LAST LIMIT 5
            ) sub
        ), '[]'::jsonb)
    FROM (SELECT 1) dummy
    LEFT JOIN template.users u ON v_user_id = u.id;
END;
$function$;


-- =========================================================
-- STEP 4: CREATE public schema router functions
-- =========================================================

-- 4a. Public router: get_unified_customers
CREATE OR REPLACE FUNCTION public.get_unified_customers(
    p_tenant_id uuid, p_tier text DEFAULT NULL, p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL, p_has_tickets boolean DEFAULT NULL,
    p_active_days integer DEFAULT NULL, p_page integer DEFAULT 1, p_limit integer DEFAULT 50
)
RETURNS TABLE(
    customer_id text, display_name text, platform text, platform_identifier text,
    avatar_url text, tier text, auth_status text, contact_id uuid, user_id uuid,
    total_messages integer, total_sessions integer, total_tickets bigint,
    last_message_at timestamptz, last_activity_at timestamptz, created_at timestamptz,
    recognized_list_name text, user_email text, user_role text, total_count bigint,
    phone text, username text,
    anonymous_count bigint, recognized_count bigint, authenticated_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_unified_customers($1,$2,$3,$4,$5,$6,$7)', v_schema
    ) USING p_tier, p_platform, p_search, p_has_tickets, p_active_days, p_page, p_limit;
END;
$function$;

-- 4b. Public router: get_unified_conversations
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
    last_user_message_at timestamptz, window_open boolean, tags jsonb,
    contact_tier text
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

-- 4c. Public router: get_conversation_detail
CREATE OR REPLACE FUNCTION public.get_conversation_detail(p_tenant_id uuid, p_session_id uuid)
RETURNS TABLE(
    session_id uuid, channel text, started_at timestamptz, last_message_at timestamptz,
    ended_at timestamptz, contact_id uuid, contact_name text, platform_identifier text,
    auth_status text, linked_user_id uuid, contact_total_messages integer,
    contact_avatar_url text, contact_username text, contact_total_sessions integer,
    linked_user_name text, linked_user_email text, session_message_count bigint,
    is_active boolean, mode text, mode_changed_at timestamptz, mode_changed_by uuid,
    mode_agent_name text, last_user_message_at timestamptz, window_hours integer,
    window_expires_at timestamptz, window_open boolean, remaining_minutes integer,
    tags jsonb, contact_tier text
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

-- 4d. Public router: get_customer_detail (NEW - G33)
CREATE OR REPLACE FUNCTION public.get_customer_detail(
    p_tenant_id uuid, p_platform text, p_contact_id uuid
)
RETURNS TABLE(
    contact_id uuid, display_name text, platform text, platform_identifier text,
    avatar_url text, phone text, username text, email text,
    tier text, auth_status text, user_id uuid, user_name text, user_email text, user_role text,
    recognized_list_id uuid, recognized_list_name text, recognized_tags jsonb,
    total_messages integer, total_sessions integer, total_tickets bigint,
    last_message_at timestamptz, created_at timestamptz,
    interests jsonb,
    template_total integer, template_delivered integer, template_marketing integer, template_failed integer,
    list_memberships jsonb, recent_tickets jsonb, recent_conversations jsonb
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_customer_detail($1, $2)', v_schema
    ) USING p_platform, p_contact_id;
END;
$function$;

-- 4e. Public: list_tickets (G11 - contact_display_name fallback)
CREATE OR REPLACE FUNCTION public.list_tickets(
    p_tenant_id uuid, p_user_id uuid, p_user_role text,
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_pagination jsonb DEFAULT '{"page": 1, "limit": 50}'::jsonb
)
RETURNS TABLE(
    ticket_id uuid, ticket_number varchar, subject varchar, description text,
    ticket_status varchar, source varchar, tags text[], metadata jsonb,
    created_at timestamptz, updated_at timestamptz, assigned_at timestamptz,
    first_response_at timestamptz, resolved_at timestamptz, closed_at timestamptz,
    sla_deadline timestamptz, priority_id uuid, priority_name varchar,
    priority_level integer, priority_color varchar, category_id uuid, category_name varchar,
    assignee_id uuid, assignee_name varchar, assignee_email varchar,
    requester_id uuid, requester_name varchar, requester_email varchar,
    team_id uuid, team_name varchar, message_count bigint, total_count bigint,
    district_id uuid, district_name varchar, service_catalog_id uuid, service_name varchar,
    is_escalated boolean, escalation_count integer,
    response_due_at timestamptz, resolution_due_at timestamptz, chat_session_id uuid,
    contact_display_name varchar, contact_platform varchar
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER; v_limit INTEGER; v_offset INTEGER;
    v_search TEXT; v_status TEXT; v_priority TEXT; v_category TEXT;
    v_assignee UUID; v_team UUID; v_district UUID; v_source TEXT;
    v_date_from TIMESTAMPTZ; v_date_to TIMESTAMPTZ;
    v_sort_by TEXT; v_sort_order TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema_name FROM public.tenants t WHERE t.id = p_tenant_id AND t.status = 'active';
    IF v_schema_name IS NULL THEN RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id; END IF;
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;
    v_search := p_filters->>'search'; v_status := p_filters->>'status';
    v_priority := p_filters->>'priority'; v_category := p_filters->>'category';
    v_assignee := (p_filters->>'assignee')::UUID; v_team := (p_filters->>'team')::UUID;
    v_district := (p_filters->>'district')::UUID; v_source := p_filters->>'source';
    v_date_from := (p_filters->>'dateFrom')::TIMESTAMPTZ; v_date_to := (p_filters->>'dateTo')::TIMESTAMPTZ;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    RETURN QUERY EXECUTE format('
        SELECT
            t.id as ticket_id,
            (''TKT-'' || LPAD(t.ticket_number::TEXT, 6, ''0''))::VARCHAR as ticket_number,
            t.subject, t.description, t.status::VARCHAR as ticket_status,
            t.source::VARCHAR, t.tags, t.metadata,
            t.created_at, t.updated_at, NULL::TIMESTAMPTZ as assigned_at,
            t.first_response_at, t.resolved_at, t.closed_at, t.sla_deadline,
            t.priority_id, p.name::VARCHAR, p.level, p.color::VARCHAR,
            t.category_id, c.name::VARCHAR,
            t.assignee_id, a.full_name::VARCHAR, a.email::VARCHAR,
            t.requester_id,
            COALESCE(cu.full_name, sc_fb.display_name)::VARCHAR as requester_name,
            COALESCE(cu.email, sc_fb.platform_identifier)::VARCHAR as requester_email,
            t.team_id, tm.name::VARCHAR,
            COALESCE(msg_count.count, 0)::BIGINT, COUNT(*) OVER()::BIGINT,
            t.district_id, d.name_ar::VARCHAR,
            t.service_catalog_id, sc_cat.service_name_ar::VARCHAR,
            t.is_escalated, t.escalation_count,
            t.response_due_at, t.resolution_due_at, t.chat_session_id,
            sc_fb.display_name::VARCHAR as contact_display_name,
            sc_fb.platform::VARCHAR as contact_platform
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users cu ON t.requester_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        LEFT JOIN %I.districts d ON t.district_id = d.id
        LEFT JOIN %I.service_catalog sc_cat ON t.service_catalog_id = sc_cat.id
        LEFT JOIN (SELECT ticket_id, COUNT(*) as count FROM %I.ticket_messages GROUP BY ticket_id) msg_count ON t.id = msg_count.ticket_id
        LEFT JOIN LATERAL (
            SELECT sc.display_name::text, sc.platform_identifier::text, sc.platform::text
            FROM %I.social_contacts sc
            WHERE (t.whatsapp_contact_id IS NOT NULL AND sc.platform = ''whatsapp'' AND sc.contact_id = t.whatsapp_contact_id)
               OR (t.messenger_contact_id IS NOT NULL AND sc.platform = ''messenger'' AND sc.contact_id = t.messenger_contact_id)
               OR (t.instagram_contact_id IS NOT NULL AND sc.platform = ''instagram'' AND sc.contact_id = t.instagram_contact_id)
               OR (t.telegram_contact_id IS NOT NULL AND sc.platform = ''telegram'' AND sc.contact_id = t.telegram_contact_id)
               OR (t.tiktok_contact_id IS NOT NULL AND sc.platform = ''tiktok'' AND sc.contact_id = t.tiktok_contact_id)
            LIMIT 1
        ) sc_fb ON t.requester_id IS NULL
        WHERE ($1 IS NULL OR t.subject ILIKE $1 OR t.description ILIKE $1 OR t.ticket_number::TEXT ILIKE $1)
          AND ($2 IS NULL OR t.status = $2)
          AND ($3 IS NULL OR p.id::TEXT = $3)
          AND ($4 IS NULL OR c.id::TEXT = $4)
          AND ($5 IS NULL OR t.assignee_id = $5)
          AND ($6 IS NULL OR t.team_id = $6)
          AND ($7 IS NULL OR t.created_at >= $7)
          AND ($8 IS NULL OR t.created_at <= $8)
          AND ($15 IS NULL OR t.district_id = $15)
          AND ($16 IS NULL OR t.source = $16)
          AND (
            $9 = ''system_admin'' OR $9 = ''support_manager'' OR
            ($9 = ''support_agent'' AND (t.assignee_id = $10 OR t.team_id IN (SELECT team_id FROM %I.users WHERE id = $10))) OR
            ($9 = ''customer'' AND t.requester_id = $10)
          )
        ORDER BY
            CASE WHEN $12 = ''asc'' THEN CASE $11 WHEN ''created_at'' THEN t.created_at WHEN ''updated_at'' THEN t.updated_at WHEN ''priority'' THEN NULL END END ASC,
            CASE WHEN $12 = ''desc'' THEN CASE $11 WHEN ''created_at'' THEN t.created_at WHEN ''updated_at'' THEN t.updated_at WHEN ''priority'' THEN NULL END END DESC,
            CASE WHEN $11 = ''priority'' AND $12 = ''desc'' THEN p.level END DESC,
            CASE WHEN $11 = ''priority'' AND $12 = ''asc'' THEN p.level END ASC
        LIMIT $13 OFFSET $14
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name,
       v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name,
       v_schema_name, v_schema_name)
    USING
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_status, v_priority, v_category, v_assignee, v_team,
        v_date_from, v_date_to, p_user_role, p_user_id,
        v_sort_by, v_sort_order, v_limit, v_offset, v_district, v_source;

    PERFORM clear_tenant_context();
END;
$function$;


-- =========================================================
-- STEP 5: APPLY TEMPLATE FUNCTIONS TO EXISTING TENANT SCHEMAS
-- Loop through all active tenants and recreate the functions
-- =========================================================

DO $$
DECLARE
    r RECORD;
    sn TEXT;
BEGIN
    FOR r IN
        SELECT t.schema_name AS sn
        FROM public.tenants t
        WHERE t.schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        sn := r.sn;

        -- Drop old signatures in tenant schema
        EXECUTE format('DROP FUNCTION IF EXISTS %I.get_unified_customers(text, text, text, boolean, integer, integer, integer)', sn);
        EXECUTE format('DROP FUNCTION IF EXISTS %I.get_unified_conversations(text, text, text, timestamptz, timestamptz, integer, integer, text, uuid)', sn);
        EXECUTE format('DROP FUNCTION IF EXISTS %I.get_conversation_detail(uuid)', sn);

        -- Recreate get_unified_customers in tenant schema
        EXECUTE replace(
            pg_get_functiondef((SELECT oid FROM pg_proc WHERE proname = 'get_unified_customers' AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'template'))),
            'template.', sn || '.'
        );

        -- Recreate get_unified_conversations in tenant schema
        EXECUTE replace(
            pg_get_functiondef((SELECT oid FROM pg_proc WHERE proname = 'get_unified_conversations' AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'template'))),
            'template.', sn || '.'
        );

        -- Recreate get_conversation_detail in tenant schema
        EXECUTE replace(
            pg_get_functiondef((SELECT oid FROM pg_proc WHERE proname = 'get_conversation_detail' AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'template'))),
            'template.', sn || '.'
        );

        -- Recreate get_customer_detail in tenant schema (new)
        EXECUTE replace(
            pg_get_functiondef((SELECT oid FROM pg_proc WHERE proname = 'get_customer_detail' AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'template'))),
            'template.', sn || '.'
        );

        RAISE NOTICE 'Applied RPC updates to schema: %', sn;
    END LOOP;
END;
$$;

-- =========================================================
-- SUMMARY
-- =========================================================
-- get_unified_customers (template + public + tenants):
--   + phone, username (G31)
--   + anonymous_count, recognized_count, authenticated_count (G32)
--
-- get_unified_conversations (template + public + tenants):
--   + contact_tier text (G34)
--
-- get_conversation_detail (template + public + tenants):
--   + contact_tier text (G34)
--
-- get_customer_detail (template + public + tenants): NEW (G33)
--   Single-call RPC for detail panel: identity, tier, stats,
--   interests, template history, list memberships, recent tickets,
--   recent conversations.
--
-- list_tickets (public only — no tenant schema version):
--   + contact_display_name, contact_platform (G11)
--   * requester_name falls back to social contact display_name
--   * requester_email falls back to platform_identifier
-- =========================================================
