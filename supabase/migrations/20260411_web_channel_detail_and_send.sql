-- =====================================================
-- Fix get_conversation_detail for web channel
-- + Create send_web_takeover_message RPC
-- =====================================================

-- =====================================================
-- 1. Update get_conversation_detail in template schema
--    Fix: window_hours/open/remaining/expires for web (like telegram)
--    Fix: contact_total_sessions for web (count from chat_sessions)
-- =====================================================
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
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
        uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
        uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
        uc.contact_avatar_url::text, uc.contact_username::text,
        -- contact_total_sessions: for web, count sessions by user_id or visitor_id
        COALESCE(
            (SELECT wc2.total_sessions FROM template.whatsapp_contacts wc2 WHERE wc2.id = uc.contact_id),
            (SELECT mc2.total_sessions FROM template.messenger_contacts mc2 WHERE mc2.id = uc.contact_id),
            (SELECT ic2.total_sessions FROM template.instagram_contacts ic2 WHERE ic2.id = uc.contact_id),
            (SELECT tc2.total_sessions FROM template.telegram_contacts tc2 WHERE tc2.id = uc.contact_id),
            (SELECT tkc2.total_sessions FROM template.tiktok_contacts tkc2 WHERE tkc2.id = uc.contact_id),
            CASE WHEN uc.channel = 'web' THEN
                (SELECT COUNT(*)::integer FROM template.chat_sessions cs2
                 WHERE cs2.channel = 'web'
                 AND (
                    (uc.linked_user_id IS NOT NULL AND cs2.user_id = uc.linked_user_id)
                    OR (uc.linked_user_id IS NULL AND cs2.metadata->>'visitor_id' = uc.session_metadata->>'visitor_id')
                 ))
            ELSE 0 END
        )::integer,
        usr.full_name::text, usr.email::text,
        (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id),
        (uc.ended_at IS NULL)::boolean,
        COALESCE(uc.mode, 'ai')::text, uc.mode_changed_at, uc.mode_changed_by,
        agent_usr.full_name::text,
        uc.last_user_message_at,
        -- window_hours: web and telegram have no window
        CASE WHEN uc.channel IN ('telegram', 'web') THEN 0 ELSE 24 END,
        -- window_expires_at: NULL for web/telegram
        CASE WHEN uc.channel IN ('telegram', 'web') THEN NULL
             WHEN uc.last_user_message_at IS NOT NULL THEN uc.last_user_message_at + interval '24 hours'
             ELSE NULL END,
        -- window_open: always true for web/telegram
        CASE WHEN uc.channel IN ('telegram', 'web') THEN true
             WHEN uc.last_user_message_at IS NULL THEN false
             WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
             ELSE false END,
        -- remaining_minutes: max for web/telegram
        CASE WHEN uc.channel IN ('telegram', 'web') THEN 999999
             WHEN uc.last_user_message_at IS NULL THEN 0
             ELSE GREATEST(0, EXTRACT(EPOCH FROM (uc.last_user_message_at + interval '24 hours' - now())) / 60)::integer END,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
            FROM template.conversation_session_tags cst
            JOIN template.conversation_tags t ON cst.tag_id = t.id
            WHERE cst.session_id = uc.session_id
        ), '[]'::jsonb),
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


-- =====================================================
-- 2. Create send_web_takeover_message RPC (template)
--    Inserts a message from an agent during takeover
--    and updates session last_message_at.
-- =====================================================
CREATE OR REPLACE FUNCTION template.send_web_takeover_message(
    p_session_id uuid,
    p_agent_id uuid,
    p_content text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_session RECORD;
    v_message_id uuid;
BEGIN
    -- Verify session exists, is web channel, and is in human mode
    SELECT id, channel, mode, ended_at
    INTO v_session
    FROM template.chat_sessions
    WHERE id = p_session_id;

    IF v_session IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Session not found');
    END IF;

    IF v_session.channel != 'web' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not a web channel session');
    END IF;

    IF v_session.mode != 'human' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Session is not in takeover mode');
    END IF;

    IF v_session.ended_at IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Session has ended');
    END IF;

    -- Insert the agent message
    INSERT INTO template.chat_messages (
        session_id, role, content, channel, agent_id, delivery_status, metadata
    ) VALUES (
        p_session_id, 'assistant', p_content, 'web', p_agent_id, 'delivered',
        jsonb_build_object('source', 'takeover', 'agent_id', p_agent_id)
    )
    RETURNING id INTO v_message_id;

    -- Update session last_message_at
    UPDATE template.chat_sessions
    SET last_message_at = now()
    WHERE id = p_session_id;

    RETURN jsonb_build_object(
        'success', true,
        'message_id', v_message_id
    );
END;
$function$;


-- =====================================================
-- 3. Create public wrapper for send_web_takeover_message
-- =====================================================
CREATE OR REPLACE FUNCTION public.send_web_takeover_message(
    p_tenant_id uuid,
    p_session_id uuid,
    p_agent_id uuid,
    p_content text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result jsonb;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format(
        'SELECT %I.send_web_takeover_message($1, $2, $3)', v_schema
    ) INTO v_result
    USING p_session_id, p_agent_id, p_content;

    RETURN COALESCE(v_result, jsonb_build_object('success', false, 'error', 'Unknown error'));
END;
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.send_web_takeover_message TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_web_takeover_message TO service_role;


-- =====================================================
-- 4. Apply get_conversation_detail to existing tenant schemas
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
        -- Check if this tenant schema has chat_sessions
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = v_schema AND table_name = 'chat_sessions'
        ) INTO v_has_tables;

        IF NOT v_has_tables THEN
            RAISE NOTICE 'Skipping schema % — missing chat_sessions', v_schema;
            CONTINUE;
        END IF;

        -- 4a. Update get_conversation_detail
        EXECUTE format($func$
            CREATE OR REPLACE FUNCTION %I.get_conversation_detail(p_session_id uuid)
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
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $inner$
            BEGIN
                RETURN QUERY
                SELECT
                    uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
                    uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
                    uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
                    uc.contact_avatar_url::text, uc.contact_username::text,
                    COALESCE(
                        (SELECT wc2.total_sessions FROM %I.whatsapp_contacts wc2 WHERE wc2.id = uc.contact_id),
                        (SELECT mc2.total_sessions FROM %I.messenger_contacts mc2 WHERE mc2.id = uc.contact_id),
                        (SELECT ic2.total_sessions FROM %I.instagram_contacts ic2 WHERE ic2.id = uc.contact_id),
                        (SELECT tc2.total_sessions FROM %I.telegram_contacts tc2 WHERE tc2.id = uc.contact_id),
                        (SELECT tkc2.total_sessions FROM %I.tiktok_contacts tkc2 WHERE tkc2.id = uc.contact_id),
                        CASE WHEN uc.channel = 'web' THEN
                            (SELECT COUNT(*)::integer FROM %I.chat_sessions cs2
                             WHERE cs2.channel = 'web'
                             AND (
                                (uc.linked_user_id IS NOT NULL AND cs2.user_id = uc.linked_user_id)
                                OR (uc.linked_user_id IS NULL AND cs2.metadata->>'visitor_id' = uc.session_metadata->>'visitor_id')
                             ))
                        ELSE 0 END
                    )::integer,
                    usr.full_name::text, usr.email::text,
                    (SELECT COUNT(*) FROM %I.chat_messages cm WHERE cm.session_id = uc.session_id),
                    (uc.ended_at IS NULL)::boolean,
                    COALESCE(uc.mode, 'ai')::text, uc.mode_changed_at, uc.mode_changed_by,
                    agent_usr.full_name::text,
                    uc.last_user_message_at,
                    CASE WHEN uc.channel IN ('telegram', 'web') THEN 0 ELSE 24 END,
                    CASE WHEN uc.channel IN ('telegram', 'web') THEN NULL
                         WHEN uc.last_user_message_at IS NOT NULL THEN uc.last_user_message_at + interval '24 hours'
                         ELSE NULL END,
                    CASE WHEN uc.channel IN ('telegram', 'web') THEN true
                         WHEN uc.last_user_message_at IS NULL THEN false
                         WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
                         ELSE false END,
                    CASE WHEN uc.channel IN ('telegram', 'web') THEN 999999
                         WHEN uc.last_user_message_at IS NULL THEN 0
                         ELSE GREATEST(0, EXTRACT(EPOCH FROM (uc.last_user_message_at + interval '24 hours' - now())) / 60)::integer END,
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
                LEFT JOIN %I.users usr ON uc.linked_user_id = usr.id
                LEFT JOIN %I.users agent_usr ON uc.mode_changed_by = agent_usr.id
                WHERE uc.session_id = p_session_id;
            END;
            $inner$
        $func$,
            v_schema,
            v_schema, v_schema, v_schema, v_schema, v_schema, v_schema,
            v_schema,
            v_schema, v_schema,
            v_schema, v_schema,
            v_schema, v_schema, v_schema
        );

        -- 4b. Create send_web_takeover_message in tenant schema
        EXECUTE format($func$
            CREATE OR REPLACE FUNCTION %I.send_web_takeover_message(
                p_session_id uuid,
                p_agent_id uuid,
                p_content text
            )
            RETURNS jsonb
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $inner$
            DECLARE
                v_session RECORD;
                v_message_id uuid;
            BEGIN
                SELECT id, channel, mode, ended_at
                INTO v_session
                FROM %I.chat_sessions
                WHERE id = p_session_id;

                IF v_session IS NULL THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Session not found');
                END IF;
                IF v_session.channel != 'web' THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Not a web channel session');
                END IF;
                IF v_session.mode != 'human' THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Session is not in takeover mode');
                END IF;
                IF v_session.ended_at IS NOT NULL THEN
                    RETURN jsonb_build_object('success', false, 'error', 'Session has ended');
                END IF;

                INSERT INTO %I.chat_messages (
                    session_id, role, content, channel, agent_id, delivery_status, metadata
                ) VALUES (
                    p_session_id, 'assistant', p_content, 'web', p_agent_id, 'delivered',
                    jsonb_build_object('source', 'takeover', 'agent_id', p_agent_id)
                )
                RETURNING id INTO v_message_id;

                UPDATE %I.chat_sessions
                SET last_message_at = now()
                WHERE id = p_session_id;

                RETURN jsonb_build_object('success', true, 'message_id', v_message_id);
            END;
            $inner$
        $func$,
            v_schema,
            v_schema,
            v_schema,
            v_schema
        );

        RAISE NOTICE 'Updated get_conversation_detail and send_web_takeover_message for schema: %', v_schema;

        EXCEPTION WHEN undefined_table OR OTHERS THEN
            RAISE NOTICE 'Skipping schema % — error: %', v_schema, SQLERRM;
        END;
    END LOOP;
END;
$$;
