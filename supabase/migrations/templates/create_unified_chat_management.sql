-- =====================================================
-- UNIFIED CHAT MANAGEMENT - TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for the Central Chat Management feature
-- that allows managers to monitor AI assistant conversations across all platforms
-- 
-- Platforms Supported:
--   - WhatsApp, Messenger, Instagram, Telegram, TikTok
-- 
-- Dependencies:
--   - chat_sessions table (with platform contact_id columns)
--   - chat_messages table (with channel column)
--   - Platform contact tables (whatsapp_contacts, messenger_contacts, etc.)
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA VIEW: unified_conversations
-- =====================================================

CREATE OR REPLACE VIEW template.unified_conversations AS
SELECT 
    cs.id AS session_id,
    cs.channel,
    cs.started_at,
    cs.last_message_at,
    cs.ended_at,
    cs.user_id AS session_user_id,
    cs.metadata AS session_metadata,
    -- Contact info (unified from all platforms)
    COALESCE(wc.id, mc.id, ic.id, tc.id, tkc.id) AS contact_id,
    COALESCE(
        wc.display_name, 
        mc.display_name, 
        ic.display_name, 
        tc.display_name, 
        tkc.display_name
    ) AS contact_name,
    COALESCE(
        wc.phone_number::text, 
        mc.psid::text, 
        ic.igsid::text, 
        tc.telegram_chat_id::text, 
        tkc.open_id::text
    ) AS platform_identifier,
    COALESCE(
        wc.auth_status, 
        mc.auth_status, 
        ic.auth_status, 
        tc.auth_status, 
        tkc.auth_status
    )::text AS auth_status,
    COALESCE(
        wc.user_id, 
        mc.user_id, 
        ic.user_id, 
        tc.user_id, 
        tkc.user_id
    ) AS linked_user_id,
    COALESCE(
        wc.total_messages, 
        mc.total_messages, 
        ic.total_messages, 
        tc.total_messages, 
        tkc.total_messages,
        0
    ) AS contact_total_messages,
    COALESCE(
        mc.profile_pic_url,
        ic.profile_pic_url,
        tc.profile_pic_url,
        tkc.avatar_url
    ) AS contact_avatar_url,
    -- Platform-specific username
    COALESCE(
        ic.username::text,
        tc.username::text,
        tkc.username::text
    ) AS contact_username
FROM template.chat_sessions cs
LEFT JOIN template.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
LEFT JOIN template.messenger_contacts mc ON cs.messenger_contact_id = mc.id
LEFT JOIN template.instagram_contacts ic ON cs.instagram_contact_id = ic.id
LEFT JOIN template.telegram_contacts tc ON cs.telegram_contact_id = tc.id
LEFT JOIN template.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok');

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Function: Get unified conversations with pagination and filtering
CREATE OR REPLACE FUNCTION template.get_unified_conversations(
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    session_id uuid,
    channel text,
    started_at timestamptz,
    last_message_at timestamptz,
    ended_at timestamptz,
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
    is_active boolean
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
        (uc.ended_at IS NULL)::boolean AS is_active
    FROM template.unified_conversations uc
    WHERE 
        (p_channel IS NULL OR uc.channel = p_channel)
        AND (p_auth_status IS NULL OR uc.auth_status = p_auth_status)
        AND (p_date_from IS NULL OR uc.last_message_at >= p_date_from)
        AND (p_date_to IS NULL OR uc.last_message_at <= p_date_to)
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

-- Function: Count unified conversations (for pagination)
CREATE OR REPLACE FUNCTION template.count_unified_conversations(
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL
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
        AND (p_search IS NULL OR p_search = '' OR 
            uc.contact_name ILIKE '%' || p_search || '%' OR
            uc.platform_identifier ILIKE '%' || p_search || '%' OR
            uc.contact_username ILIKE '%' || p_search || '%'
        );
    
    RETURN v_count;
END;
$function$;

-- Function: Get conversation messages for a session
CREATE OR REPLACE FUNCTION template.get_conversation_messages(
    p_session_id uuid,
    p_limit integer DEFAULT 100,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    session_id uuid,
    role text,
    content text,
    channel text,
    delivery_status text,
    external_message_id text,
    agent_id uuid,
    sources jsonb,
    metadata jsonb,
    feedback text,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        cm.id,
        cm.session_id,
        cm.role::text,
        cm.content,
        cm.channel::text,
        cm.delivery_status::text,
        cm.external_message_id::text,
        cm.agent_id,
        cm.sources,
        cm.metadata,
        cm.feedback::text,
        cm.created_at
    FROM template.chat_messages cm
    WHERE cm.session_id = p_session_id
    ORDER BY cm.created_at ASC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$;

-- Function: Get conversation detail (session + contact info)
CREATE OR REPLACE FUNCTION template.get_conversation_detail(
    p_session_id uuid
)
RETURNS TABLE(
    session_id uuid,
    channel text,
    started_at timestamptz,
    last_message_at timestamptz,
    ended_at timestamptz,
    contact_id uuid,
    contact_name text,
    platform_identifier text,
    auth_status text,
    linked_user_id uuid,
    contact_total_messages integer,
    contact_avatar_url text,
    contact_username text,
    contact_total_sessions integer,
    linked_user_name text,
    linked_user_email text,
    session_message_count bigint,
    is_active boolean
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
        -- Get total sessions from the relevant contact table
        COALESCE(
            (SELECT wc.total_sessions FROM template.whatsapp_contacts wc WHERE wc.id = uc.contact_id),
            (SELECT mc2.total_sessions FROM template.messenger_contacts mc2 WHERE mc2.id = uc.contact_id),
            (SELECT ic2.total_sessions FROM template.instagram_contacts ic2 WHERE ic2.id = uc.contact_id),
            (SELECT tc2.total_sessions FROM template.telegram_contacts tc2 WHERE tc2.id = uc.contact_id),
            (SELECT tkc2.total_sessions FROM template.tiktok_contacts tkc2 WHERE tkc2.id = uc.contact_id),
            0
        )::integer AS contact_total_sessions,
        -- Linked user info
        u.full_name::text AS linked_user_name,
        u.email::text AS linked_user_email,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id) AS session_message_count,
        (uc.ended_at IS NULL)::boolean AS is_active
    FROM template.unified_conversations uc
    LEFT JOIN template.users u ON uc.linked_user_id = u.id
    WHERE uc.session_id = p_session_id;
END;
$function$;

-- Function: Add manager note to a conversation
CREATE OR REPLACE FUNCTION template.add_manager_note(
    p_session_id uuid,
    p_content text,
    p_manager_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_message_id uuid;
BEGIN
    INSERT INTO template.chat_messages (
        session_id, 
        role, 
        content, 
        channel,
        agent_id,
        metadata
    )
    SELECT
        p_session_id,
        'system',
        p_content,
        cs.channel,
        p_manager_id,
        jsonb_build_object(
            'type', 'manager_note',
            'is_internal', true,
            'manager_id', p_manager_id::text
        )
    FROM template.chat_sessions cs
    WHERE cs.id = p_session_id
    RETURNING id INTO v_message_id;

    RETURN v_message_id;
END;
$function$;

-- Function: Get channel statuses for all platforms
CREATE OR REPLACE FUNCTION template.get_all_channel_statuses()
RETURNS TABLE(
    channel_type text,
    is_enabled boolean,
    provider_type text,
    config jsonb,
    updated_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        mc.channel_type::text,
        mc.is_enabled,
        mc.provider_type::text,
        mc.config,
        mc.updated_at
    FROM template.messaging_channels mc
    WHERE mc.channel_type IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
    ORDER BY mc.channel_type;
END;
$function$;

-- Function: Get conversation analytics summary
CREATE OR REPLACE FUNCTION template.get_conversation_analytics(
    p_date_from timestamptz DEFAULT (now() - interval '7 days'),
    p_date_to timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_result jsonb;
    v_platform_stats jsonb;
    v_total_conversations bigint;
    v_total_messages bigint;
    v_active_sessions bigint;
    v_avg_messages_per_session numeric;
BEGIN
    -- Total conversations in range
    SELECT COUNT(DISTINCT cs.id)
    INTO v_total_conversations
    FROM template.chat_sessions cs
    WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
    AND cs.started_at >= p_date_from AND cs.started_at <= p_date_to;

    -- Total messages in range
    SELECT COUNT(*)
    INTO v_total_messages
    FROM template.chat_messages cm
    JOIN template.chat_sessions cs ON cm.session_id = cs.id
    WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
    AND cm.created_at >= p_date_from AND cm.created_at <= p_date_to;

    -- Active sessions (not ended)
    SELECT COUNT(*)
    INTO v_active_sessions
    FROM template.chat_sessions cs
    WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
    AND cs.ended_at IS NULL;

    -- Average messages per session
    SELECT COALESCE(AVG(msg_count), 0)
    INTO v_avg_messages_per_session
    FROM (
        SELECT COUNT(*) AS msg_count
        FROM template.chat_messages cm
        JOIN template.chat_sessions cs ON cm.session_id = cs.id
        WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
        AND cs.started_at >= p_date_from AND cs.started_at <= p_date_to
        GROUP BY cs.id
    ) sub;

    -- Per-platform stats
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'channel', ch.channel,
            'total_sessions', ch.total_sessions,
            'total_messages', ch.total_messages,
            'active_sessions', ch.active_sessions,
            'ai_messages', ch.ai_messages,
            'user_messages', ch.user_messages
        )
    ), '[]'::jsonb)
    INTO v_platform_stats
    FROM (
        SELECT 
            cs.channel::text AS channel,
            COUNT(DISTINCT cs.id) AS total_sessions,
            COUNT(cm.id) AS total_messages,
            COUNT(DISTINCT cs.id) FILTER (WHERE cs.ended_at IS NULL) AS active_sessions,
            COUNT(cm.id) FILTER (WHERE cm.role = 'assistant') AS ai_messages,
            COUNT(cm.id) FILTER (WHERE cm.role = 'user') AS user_messages
        FROM template.chat_sessions cs
        LEFT JOIN template.chat_messages cm ON cm.session_id = cs.id 
            AND cm.created_at >= p_date_from AND cm.created_at <= p_date_to
        WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
        AND cs.started_at >= p_date_from AND cs.started_at <= p_date_to
        GROUP BY cs.channel
    ) ch;

    -- Build result
    v_result := jsonb_build_object(
        'total_conversations', v_total_conversations,
        'total_messages', v_total_messages,
        'active_sessions', v_active_sessions,
        'avg_messages_per_session', ROUND(v_avg_messages_per_session, 1),
        'platform_stats', v_platform_stats,
        'date_from', p_date_from,
        'date_to', p_date_to
    );

    RETURN v_result;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: get_unified_conversations
CREATE OR REPLACE FUNCTION public.get_unified_conversations(
    p_tenant_id uuid,
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    session_id uuid,
    channel text,
    started_at timestamptz,
    last_message_at timestamptz,
    ended_at timestamptz,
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
    is_active boolean
)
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
        'SELECT * FROM %I.get_unified_conversations($1, $2, $3, $4, $5, $6, $7)',
        v_schema
    ) USING p_channel, p_search, p_auth_status, p_date_from, p_date_to, p_page, p_limit;
END;
$function$;

-- Public wrapper: count_unified_conversations
CREATE OR REPLACE FUNCTION public.count_unified_conversations(
    p_tenant_id uuid,
    p_channel text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_date_from timestamptz DEFAULT NULL,
    p_date_to timestamptz DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_count bigint;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.count_unified_conversations($1, $2, $3, $4, $5)',
        v_schema
    ) INTO v_count USING p_channel, p_search, p_auth_status, p_date_from, p_date_to;
    
    RETURN COALESCE(v_count, 0);
END;
$function$;

-- Public wrapper: get_conversation_messages
CREATE OR REPLACE FUNCTION public.get_conversation_messages(
    p_tenant_id uuid,
    p_session_id uuid,
    p_limit integer DEFAULT 100,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    session_id uuid,
    role text,
    content text,
    channel text,
    delivery_status text,
    external_message_id text,
    agent_id uuid,
    sources jsonb,
    metadata jsonb,
    feedback text,
    created_at timestamptz
)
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
        'SELECT * FROM %I.get_conversation_messages($1, $2, $3)',
        v_schema
    ) USING p_session_id, p_limit, p_offset;
END;
$function$;

-- Public wrapper: get_conversation_detail
CREATE OR REPLACE FUNCTION public.get_conversation_detail(
    p_tenant_id uuid,
    p_session_id uuid
)
RETURNS TABLE(
    session_id uuid,
    channel text,
    started_at timestamptz,
    last_message_at timestamptz,
    ended_at timestamptz,
    contact_id uuid,
    contact_name text,
    platform_identifier text,
    auth_status text,
    linked_user_id uuid,
    contact_total_messages integer,
    contact_avatar_url text,
    contact_username text,
    contact_total_sessions integer,
    linked_user_name text,
    linked_user_email text,
    session_message_count bigint,
    is_active boolean
)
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
        'SELECT * FROM %I.get_conversation_detail($1)',
        v_schema
    ) USING p_session_id;
END;
$function$;

-- Public wrapper: add_manager_note
CREATE OR REPLACE FUNCTION public.add_manager_note(
    p_tenant_id uuid,
    p_session_id uuid,
    p_content text,
    p_manager_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result uuid;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.add_manager_note($1, $2, $3)',
        v_schema
    ) INTO v_result USING p_session_id, p_content, p_manager_id;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper: get_all_channel_statuses
CREATE OR REPLACE FUNCTION public.get_all_channel_statuses(
    p_tenant_id uuid
)
RETURNS TABLE(
    channel_type text,
    is_enabled boolean,
    provider_type text,
    config jsonb,
    updated_at timestamptz
)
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
        'SELECT * FROM %I.get_all_channel_statuses()',
        v_schema
    );
END;
$function$;

-- Public wrapper: get_conversation_analytics
CREATE OR REPLACE FUNCTION public.get_conversation_analytics(
    p_tenant_id uuid,
    p_date_from timestamptz DEFAULT (now() - interval '7 days'),
    p_date_to timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result jsonb;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.get_conversation_analytics($1, $2)',
        v_schema
    ) INTO v_result USING p_date_from, p_date_to;
    
    RETURN COALESCE(v_result, '{}'::jsonb);
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.get_unified_conversations(uuid, text, text, text, timestamptz, timestamptz, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_unified_conversations(uuid, text, text, text, timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversation_messages(uuid, uuid, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversation_detail(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_manager_note(uuid, uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_all_channel_statuses(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversation_analytics(uuid, timestamptz, timestamptz) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  UNIFIED CHAT MANAGEMENT CREATED SUCCESSFULLY               ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  View Created:                                              ║';
    RAISE NOTICE '║    - template.unified_conversations                         ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Template Functions Created:                                 ║';
    RAISE NOTICE '║    - get_unified_conversations(...)                          ║';
    RAISE NOTICE '║    - count_unified_conversations(...)                        ║';
    RAISE NOTICE '║    - get_conversation_messages(session_id, limit, offset)    ║';
    RAISE NOTICE '║    - get_conversation_detail(session_id)                     ║';
    RAISE NOTICE '║    - add_manager_note(session_id, content, manager_id)       ║';
    RAISE NOTICE '║    - get_all_channel_statuses()                              ║';
    RAISE NOTICE '║    - get_conversation_analytics(date_from, date_to)          ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrapper Functions Created:                           ║';
    RAISE NOTICE '║    - All above with p_tenant_id parameter                    ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
