-- =====================================================
-- SOCIAL CONTACTS INTEGRATION - VIEWS, TABLES & RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for the Social Contacts Integration feature
-- that unifies platform contacts into a single queryable layer, auto-syncs
-- contacts to broadcast lists, and evaluates dynamic list filters.
--
-- Migration A of the Social Contacts & Broadcast Integration Plan.
--
-- Dependencies:
--   - whatsapp_contacts, messenger_contacts, instagram_contacts,
--     telegram_contacts, tiktok_contacts tables
--   - contact_lists, contact_list_members tables (from create_mass_messaging_tables_and_rpcs.sql)
--
-- Features Supported:
--   - Unified social contacts view across 5 platforms
--   - Paginated, filterable contact queries
--   - Auto-sync platform contacts to broadcast lists
--   - Auto-add new contacts to configured lists (called by webhooks)
--   - Dynamic list filter evaluation
--   - Contact platform detail lookup
-- =====================================================

-- =====================================================
-- 1. ALTER EXISTING TABLES: Add new columns
-- =====================================================

-- contact_lists: auto-capture configuration
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'contact_lists' AND column_name = 'auto_capture_config'
    ) THEN
        ALTER TABLE template.contact_lists ADD COLUMN auto_capture_config jsonb DEFAULT NULL;
        -- Example: {"enabled": true, "platforms": ["whatsapp", "messenger"], "min_messages": 1}
    END IF;
END $$;

-- contact_list_members: add source_platform for tracking where the member came from
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'contact_list_members' AND column_name = 'source_platform'
    ) THEN
        ALTER TABLE template.contact_list_members ADD COLUMN source_platform character varying(20);
    END IF;
END $$;

-- contact_list_members: add tiktok_contact_id (currently missing from the original schema)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template' AND table_name = 'contact_list_members' AND column_name = 'tiktok_contact_id'
    ) THEN
        ALTER TABLE template.contact_list_members ADD COLUMN tiktok_contact_id uuid;
    END IF;
END $$;

-- =====================================================
-- 2. CREATE VIEW: social_contacts (unified across all platforms)
-- =====================================================

CREATE OR REPLACE VIEW template.social_contacts AS
SELECT
    'whatsapp'::text AS platform,
    wc.id AS contact_id,
    wc.phone_number::text AS platform_identifier,
    wc.display_name::text AS display_name,
    wc.user_id,
    wc.auth_status::text AS auth_status,
    wc.total_messages,
    wc.total_sessions,
    wc.last_message_at,
    wc.last_user_message_at,
    NULL::text AS profile_pic_url,
    NULL::text AS username,
    wc.phone_number::text AS phone,
    NULL::text AS email,
    wc.metadata,
    wc.created_at
FROM template.whatsapp_contacts wc

UNION ALL

SELECT
    'messenger'::text,
    mc.id,
    mc.psid::text,
    mc.display_name::text,
    mc.user_id,
    mc.auth_status::text,
    mc.total_messages,
    mc.total_sessions,
    mc.last_message_at,
    mc.last_user_message_at,
    mc.profile_pic_url::text,
    NULL::text,
    NULL::text,
    NULL::text,
    mc.metadata,
    mc.created_at
FROM template.messenger_contacts mc

UNION ALL

SELECT
    'instagram'::text,
    ic.id,
    ic.igsid::text,
    ic.display_name::text,
    ic.user_id,
    ic.auth_status::text,
    ic.total_messages,
    ic.total_sessions,
    ic.last_message_at,
    ic.last_user_message_at,
    ic.profile_pic_url::text,
    ic.username::text,
    NULL::text,
    NULL::text,
    ic.metadata,
    ic.created_at
FROM template.instagram_contacts ic

UNION ALL

SELECT
    'telegram'::text,
    tc.id,
    tc.telegram_chat_id::text,
    tc.display_name::text,
    tc.user_id,
    tc.auth_status::text,
    tc.total_messages,
    tc.total_sessions,
    tc.last_message_at,
    tc.last_user_message_at,
    tc.profile_pic_url::text,
    tc.username::text,
    NULL::text,
    NULL::text,
    tc.metadata,
    tc.created_at
FROM template.telegram_contacts tc

UNION ALL

SELECT
    'tiktok'::text,
    tkc.id,
    tkc.open_id::text,
    tkc.display_name::text,
    tkc.user_id,
    tkc.auth_status::text,
    tkc.total_messages,
    tkc.total_sessions,
    tkc.last_message_at,
    tkc.last_user_message_at,
    tkc.avatar_url::text,
    tkc.username::text,
    NULL::text,
    NULL::text,
    tkc.metadata,
    tkc.created_at
FROM template.tiktok_contacts tkc;

-- =====================================================
-- 3. TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Function: Get unified social contacts with pagination and filtering
CREATE OR REPLACE FUNCTION template.get_social_contacts(
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50,
    p_sort_by text DEFAULT 'last_message_at',
    p_sort_dir text DEFAULT 'desc'
)
RETURNS TABLE(
    platform text,
    contact_id uuid,
    platform_identifier text,
    display_name text,
    user_id uuid,
    auth_status text,
    total_messages integer,
    total_sessions integer,
    last_message_at timestamptz,
    last_user_message_at timestamptz,
    profile_pic_url text,
    username text,
    phone text,
    email text,
    created_at timestamptz,
    linked_user_name text,
    linked_user_email text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_offset integer;
    v_order_clause text;
BEGIN
    v_offset := (GREATEST(p_page, 1) - 1) * p_limit;

    -- Build safe order clause
    v_order_clause := CASE p_sort_by
        WHEN 'last_message_at' THEN 'sc.last_message_at'
        WHEN 'created_at' THEN 'sc.created_at'
        WHEN 'total_messages' THEN 'sc.total_messages'
        WHEN 'display_name' THEN 'sc.display_name'
        WHEN 'platform' THEN 'sc.platform'
        ELSE 'sc.last_message_at'
    END || CASE WHEN p_sort_dir = 'asc' THEN ' ASC NULLS LAST' ELSE ' DESC NULLS LAST' END;

    RETURN QUERY EXECUTE format(
        'SELECT
            sc.platform,
            sc.contact_id,
            sc.platform_identifier,
            sc.display_name,
            sc.user_id,
            sc.auth_status,
            sc.total_messages,
            sc.total_sessions,
            sc.last_message_at,
            sc.last_user_message_at,
            sc.profile_pic_url,
            sc.username,
            sc.phone,
            sc.email,
            sc.created_at,
            u.full_name::text AS linked_user_name,
            u.email::text AS linked_user_email
        FROM template.social_contacts sc
        LEFT JOIN template.users u ON sc.user_id = u.id
        WHERE
            ($1 IS NULL OR sc.platform = $1)
            AND ($2 IS NULL OR sc.auth_status = $2)
            AND ($3 IS NULL OR ($3 = true AND sc.user_id IS NOT NULL) OR ($3 = false AND sc.user_id IS NULL))
            AND ($4 IS NULL OR sc.total_messages >= $4)
            AND ($5 IS NULL OR sc.last_message_at >= $5)
            AND ($6 IS NULL OR $6 = '''' OR
                sc.display_name ILIKE ''%%'' || $6 || ''%%'' OR
                sc.platform_identifier ILIKE ''%%'' || $6 || ''%%'' OR
                sc.username ILIKE ''%%'' || $6 || ''%%'' OR
                sc.phone ILIKE ''%%'' || $6 || ''%%'' OR
                u.full_name ILIKE ''%%'' || $6 || ''%%'' OR
                u.email ILIKE ''%%'' || $6 || ''%%''
            )
        ORDER BY %s
        LIMIT $7 OFFSET $8',
        v_order_clause
    )
    USING p_platform, p_auth_status, p_has_user, p_min_messages, p_active_since, p_search, p_limit, v_offset;
END;
$function$;

-- Function: Count social contacts (for pagination)
CREATE OR REPLACE FUNCTION template.count_social_contacts(
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL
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
    FROM template.social_contacts sc
    LEFT JOIN template.users u ON sc.user_id = u.id
    WHERE
        (p_platform IS NULL OR sc.platform = p_platform)
        AND (p_auth_status IS NULL OR sc.auth_status = p_auth_status)
        AND (p_has_user IS NULL OR (p_has_user = true AND sc.user_id IS NOT NULL) OR (p_has_user = false AND sc.user_id IS NULL))
        AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
        AND (p_active_since IS NULL OR sc.last_message_at >= p_active_since)
        AND (p_search IS NULL OR p_search = '' OR
            sc.display_name ILIKE '%' || p_search || '%' OR
            sc.platform_identifier ILIKE '%' || p_search || '%' OR
            sc.username ILIKE '%' || p_search || '%' OR
            sc.phone ILIKE '%' || p_search || '%' OR
            u.full_name ILIKE '%' || p_search || '%' OR
            u.email ILIKE '%' || p_search || '%'
        );

    RETURN v_count;
END;
$function$;

-- Function: Get contact detail for a specific platform contact
CREATE OR REPLACE FUNCTION template.get_social_contact_detail(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(
    platform text,
    contact_id uuid,
    platform_identifier text,
    display_name text,
    user_id uuid,
    auth_status text,
    total_messages integer,
    total_sessions integer,
    last_message_at timestamptz,
    last_user_message_at timestamptz,
    profile_pic_url text,
    username text,
    phone text,
    email text,
    metadata jsonb,
    created_at timestamptz,
    linked_user_name text,
    linked_user_email text,
    linked_user_role text,
    linked_user_district_id uuid,
    active_sessions bigint,
    recent_session_ids uuid[]
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        sc.platform,
        sc.contact_id,
        sc.platform_identifier,
        sc.display_name,
        sc.user_id,
        sc.auth_status,
        sc.total_messages,
        sc.total_sessions,
        sc.last_message_at,
        sc.last_user_message_at,
        sc.profile_pic_url,
        sc.username,
        sc.phone,
        sc.email,
        sc.metadata,
        sc.created_at,
        u.full_name::text AS linked_user_name,
        u.email::text AS linked_user_email,
        u.role::text AS linked_user_role,
        u.district_id AS linked_user_district_id,
        (SELECT COUNT(*) FROM template.chat_sessions cs
         WHERE cs.ended_at IS NULL
         AND cs.channel = p_platform
         AND (
            (p_platform = 'whatsapp' AND cs.whatsapp_contact_id = p_contact_id) OR
            (p_platform = 'messenger' AND cs.messenger_contact_id = p_contact_id) OR
            (p_platform = 'instagram' AND cs.instagram_contact_id = p_contact_id) OR
            (p_platform = 'telegram' AND cs.telegram_contact_id = p_contact_id) OR
            (p_platform = 'tiktok' AND cs.tiktok_contact_id = p_contact_id)
         )
        ) AS active_sessions,
        (SELECT ARRAY_AGG(cs2.id ORDER BY cs2.last_message_at DESC)
         FROM (
            SELECT cs.id, cs.last_message_at FROM template.chat_sessions cs
            WHERE cs.channel = p_platform
            AND (
                (p_platform = 'whatsapp' AND cs.whatsapp_contact_id = p_contact_id) OR
                (p_platform = 'messenger' AND cs.messenger_contact_id = p_contact_id) OR
                (p_platform = 'instagram' AND cs.instagram_contact_id = p_contact_id) OR
                (p_platform = 'telegram' AND cs.telegram_contact_id = p_contact_id) OR
                (p_platform = 'tiktok' AND cs.tiktok_contact_id = p_contact_id)
            )
            ORDER BY cs.last_message_at DESC
            LIMIT 10
         ) cs2
        ) AS recent_session_ids
    FROM template.social_contacts sc
    LEFT JOIN template.users u ON sc.user_id = u.id
    WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id;
END;
$function$;

-- Function: Sync platform contacts into a contact list
CREATE OR REPLACE FUNCTION template.sync_contacts_to_list(
    p_list_id uuid,
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 1,
    p_active_since timestamptz DEFAULT NULL,
    p_auth_status text DEFAULT NULL
)
RETURNS TABLE(added_count integer, skipped_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_total INTEGER;
    v_contact RECORD;
BEGIN
    -- Verify list exists
    IF NOT EXISTS (SELECT 1 FROM template.contact_lists WHERE id = p_list_id) THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    -- Iterate through matching social contacts
    FOR v_contact IN
        SELECT
            sc.platform,
            sc.contact_id,
            sc.display_name,
            sc.phone,
            sc.email,
            sc.user_id
        FROM template.social_contacts sc
        WHERE
            (p_platform IS NULL OR sc.platform = p_platform)
            AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
            AND (p_active_since IS NULL OR sc.last_message_at >= p_active_since)
            AND (p_auth_status IS NULL OR sc.auth_status = p_auth_status)
    LOOP
        BEGIN
            INSERT INTO template.contact_list_members (
                list_id,
                user_id,
                phone_number,
                email,
                display_name,
                whatsapp_contact_id,
                messenger_contact_id,
                instagram_contact_id,
                telegram_contact_id,
                tiktok_contact_id,
                source_platform
            ) VALUES (
                p_list_id,
                v_contact.user_id,
                v_contact.phone,
                v_contact.email,
                v_contact.display_name,
                CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE NULL END,
                v_contact.platform
            );
            v_added := v_added + 1;
        EXCEPTION WHEN unique_violation THEN
            v_skipped := v_skipped + 1;
        END;
    END LOOP;

    -- Update cached contact count
    SELECT COUNT(*) INTO v_total
    FROM template.contact_list_members
    WHERE list_id = p_list_id AND is_subscribed = true;

    UPDATE template.contact_lists
    SET contact_count = v_total, last_sync_at = now(), updated_at = now()
    WHERE id = p_list_id;

    RETURN QUERY SELECT v_added, v_skipped, v_total;
END;
$function$;

-- Function: Import specific selected social contacts to a contact list
CREATE OR REPLACE FUNCTION template.import_selected_social_contacts(
    p_list_id uuid,
    p_contacts jsonb  -- Array of {platform, contact_id}
)
RETURNS TABLE(added_count integer, skipped_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_total INTEGER;
    v_item RECORD;
    v_contact RECORD;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM template.contact_lists WHERE id = p_list_id) THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    FOR v_item IN SELECT * FROM jsonb_to_recordset(p_contacts) AS x(platform text, contact_id text)
    LOOP
        SELECT sc.platform, sc.contact_id, sc.display_name, sc.phone, sc.email, sc.user_id
        INTO v_contact
        FROM template.social_contacts sc
        WHERE sc.platform = v_item.platform AND sc.contact_id::text = v_item.contact_id;

        IF v_contact IS NOT NULL THEN
            BEGIN
                INSERT INTO template.contact_list_members (
                    list_id, user_id, phone_number, email, display_name,
                    whatsapp_contact_id, messenger_contact_id, instagram_contact_id,
                    telegram_contact_id, tiktok_contact_id, source_platform
                ) VALUES (
                    p_list_id, v_contact.user_id, v_contact.phone, v_contact.email, v_contact.display_name,
                    CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE NULL END,
                    CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE NULL END,
                    CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE NULL END,
                    CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE NULL END,
                    CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE NULL END,
                    v_contact.platform
                );
                v_added := v_added + 1;
            EXCEPTION WHEN unique_violation THEN
                v_skipped := v_skipped + 1;
            END;
        ELSE
            v_skipped := v_skipped + 1;
        END IF;
    END LOOP;

    SELECT COUNT(*) INTO v_total FROM template.contact_list_members 
    WHERE list_id = p_list_id AND is_subscribed = true;
    
    UPDATE template.contact_lists 
    SET contact_count = v_total, last_sync_at = now(), updated_at = now() 
    WHERE id = p_list_id;

    RETURN QUERY SELECT v_added, v_skipped, v_total;
END;
$function$;

-- Function: Auto-add a new contact to all configured auto-capture lists
CREATE OR REPLACE FUNCTION template.auto_add_contact_to_lists(
    p_platform text,
    p_contact_id uuid,
    p_phone_number text DEFAULT NULL,
    p_email text DEFAULT NULL,
    p_display_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_list RECORD;
    v_added INTEGER := 0;
    v_config jsonb;
    v_platforms jsonb;
BEGIN
    -- Find all active lists with auto_capture_config enabled
    FOR v_list IN
        SELECT cl.id, cl.auto_capture_config
        FROM template.contact_lists cl
        WHERE cl.is_active = true
        AND cl.auto_capture_config IS NOT NULL
        AND (cl.auto_capture_config->>'enabled')::boolean = true
    LOOP
        v_config := v_list.auto_capture_config;

        -- Check if this platform is in the allowed platforms list
        v_platforms := v_config->'platforms';
        IF v_platforms IS NOT NULL AND jsonb_array_length(v_platforms) > 0 THEN
            IF NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements_text(v_platforms) AS p
                WHERE p = p_platform
            ) THEN
                CONTINUE; -- Skip this list, platform not allowed
            END IF;
        END IF;

        -- Try to insert the contact as a member
        BEGIN
            INSERT INTO template.contact_list_members (
                list_id,
                phone_number,
                email,
                display_name,
                whatsapp_contact_id,
                messenger_contact_id,
                instagram_contact_id,
                telegram_contact_id,
                tiktok_contact_id,
                source_platform
            ) VALUES (
                v_list.id,
                p_phone_number,
                p_email,
                p_display_name,
                CASE WHEN p_platform = 'whatsapp' THEN p_contact_id ELSE NULL END,
                CASE WHEN p_platform = 'messenger' THEN p_contact_id ELSE NULL END,
                CASE WHEN p_platform = 'instagram' THEN p_contact_id ELSE NULL END,
                CASE WHEN p_platform = 'telegram' THEN p_contact_id ELSE NULL END,
                CASE WHEN p_platform = 'tiktok' THEN p_contact_id ELSE NULL END,
                p_platform
            );

            -- Update cached count
            UPDATE template.contact_lists
            SET contact_count = contact_count + 1, updated_at = now()
            WHERE id = v_list.id;

            v_added := v_added + 1;
        EXCEPTION WHEN unique_violation THEN
            -- Already in this list, skip
            NULL;
        END;
    END LOOP;

    RETURN v_added;
END;
$function$;

-- Function: Evaluate a dynamic list's filter_criteria and populate members
CREATE OR REPLACE FUNCTION template.evaluate_dynamic_list(p_list_id uuid)
RETURNS TABLE(added_count integer, removed_count integer, total_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_list RECORD;
    v_criteria jsonb;
    v_added INTEGER := 0;
    v_removed INTEGER := 0;
    v_total INTEGER;
    v_platform text;
    v_min_messages integer;
    v_active_since_days integer;
    v_active_since timestamptz;
    v_auth_status text;
    v_has_user boolean;
    v_contact RECORD;
BEGIN
    -- Get list and validate it's dynamic
    SELECT * INTO v_list
    FROM template.contact_lists
    WHERE id = p_list_id;

    IF v_list IS NULL THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    IF v_list.list_type != 'dynamic' THEN
        RAISE EXCEPTION 'List is not dynamic (type=%)', v_list.list_type;
    END IF;

    v_criteria := COALESCE(v_list.filter_criteria, '{}'::jsonb);

    -- Parse filter criteria
    v_platform := v_criteria->>'platform';
    v_min_messages := (v_criteria->>'min_messages')::integer;
    v_active_since_days := (v_criteria->>'active_since_days')::integer;
    v_auth_status := v_criteria->>'auth_status';
    v_has_user := (v_criteria->>'has_user_id')::boolean;

    IF v_active_since_days IS NOT NULL THEN
        v_active_since := now() - (v_active_since_days || ' days')::interval;
    END IF;

    -- Remove members that no longer match the criteria
    -- (only remove auto-synced members, not manually added ones)
    DELETE FROM template.contact_list_members clm
    WHERE clm.list_id = p_list_id
    AND clm.source_platform IS NOT NULL
    AND NOT EXISTS (
        SELECT 1 FROM template.social_contacts sc
        WHERE (
            (sc.platform = 'whatsapp' AND sc.contact_id = clm.whatsapp_contact_id) OR
            (sc.platform = 'messenger' AND sc.contact_id = clm.messenger_contact_id) OR
            (sc.platform = 'instagram' AND sc.contact_id = clm.instagram_contact_id) OR
            (sc.platform = 'telegram' AND sc.contact_id = clm.telegram_contact_id) OR
            (sc.platform = 'tiktok' AND sc.contact_id = clm.tiktok_contact_id)
        )
        AND (v_platform IS NULL OR sc.platform = v_platform)
        AND (v_min_messages IS NULL OR sc.total_messages >= v_min_messages)
        AND (v_active_since IS NULL OR sc.last_message_at >= v_active_since)
        AND (v_auth_status IS NULL OR sc.auth_status = v_auth_status)
        AND (v_has_user IS NULL OR (v_has_user = true AND sc.user_id IS NOT NULL) OR (v_has_user = false AND sc.user_id IS NULL))
    );
    GET DIAGNOSTICS v_removed = ROW_COUNT;

    -- Add new matching contacts
    FOR v_contact IN
        SELECT
            sc.platform,
            sc.contact_id,
            sc.display_name,
            sc.phone,
            sc.email,
            sc.user_id
        FROM template.social_contacts sc
        WHERE
            (v_platform IS NULL OR sc.platform = v_platform)
            AND (v_min_messages IS NULL OR sc.total_messages >= v_min_messages)
            AND (v_active_since IS NULL OR sc.last_message_at >= v_active_since)
            AND (v_auth_status IS NULL OR sc.auth_status = v_auth_status)
            AND (v_has_user IS NULL OR (v_has_user = true AND sc.user_id IS NOT NULL) OR (v_has_user = false AND sc.user_id IS NULL))
    LOOP
        BEGIN
            INSERT INTO template.contact_list_members (
                list_id, user_id, phone_number, email, display_name,
                whatsapp_contact_id, messenger_contact_id,
                instagram_contact_id, telegram_contact_id, tiktok_contact_id,
                source_platform
            ) VALUES (
                p_list_id, v_contact.user_id, v_contact.phone, v_contact.email, v_contact.display_name,
                CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE NULL END,
                CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE NULL END,
                v_contact.platform
            );
            v_added := v_added + 1;
        EXCEPTION WHEN unique_violation THEN
            -- Already exists
            NULL;
        END;
    END LOOP;

    -- Update cached count
    SELECT COUNT(*) INTO v_total
    FROM template.contact_list_members
    WHERE list_id = p_list_id AND is_subscribed = true;

    UPDATE template.contact_lists
    SET contact_count = v_total, last_sync_at = now(), updated_at = now()
    WHERE id = p_list_id;

    RETURN QUERY SELECT v_added, v_removed, v_total;
END;
$function$;

-- Function: Get platform-specific counts (for dashboard stats)
CREATE OR REPLACE FUNCTION template.get_social_contact_stats()
RETURNS TABLE(
    platform text,
    total_contacts bigint,
    authenticated_contacts bigint,
    active_last_7_days bigint,
    active_last_30_days bigint,
    with_user_account bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        sc.platform,
        COUNT(*)::bigint AS total_contacts,
        COUNT(*) FILTER (WHERE sc.auth_status = 'authenticated')::bigint AS authenticated_contacts,
        COUNT(*) FILTER (WHERE sc.last_message_at >= now() - interval '7 days')::bigint AS active_last_7_days,
        COUNT(*) FILTER (WHERE sc.last_message_at >= now() - interval '30 days')::bigint AS active_last_30_days,
        COUNT(*) FILTER (WHERE sc.user_id IS NOT NULL)::bigint AS with_user_account
    FROM template.social_contacts sc
    GROUP BY sc.platform
    ORDER BY total_contacts DESC;
END;
$function$;

-- =====================================================
-- 4. PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: get_social_contacts
CREATE OR REPLACE FUNCTION public.get_social_contacts(
    p_tenant_id uuid,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50,
    p_sort_by text DEFAULT 'last_message_at',
    p_sort_dir text DEFAULT 'desc'
)
RETURNS TABLE(
    platform text, contact_id uuid, platform_identifier text,
    display_name text, user_id uuid, auth_status text,
    total_messages integer, total_sessions integer,
    last_message_at timestamptz, last_user_message_at timestamptz,
    profile_pic_url text, username text, phone text, email text,
    created_at timestamptz, linked_user_name text, linked_user_email text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_social_contacts($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        v_schema
    ) USING p_platform, p_search, p_auth_status, p_has_user, p_min_messages,
            p_active_since, p_page, p_limit, p_sort_by, p_sort_dir;
END;
$function$;

-- Public wrapper: count_social_contacts
CREATE OR REPLACE FUNCTION public.count_social_contacts(
    p_tenant_id uuid,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    EXECUTE format(
        'SELECT %I.count_social_contacts($1,$2,$3,$4,$5,$6)',
        v_schema
    ) INTO v_count
    USING p_platform, p_search, p_auth_status, p_has_user, p_min_messages, p_active_since;

    RETURN COALESCE(v_count, 0);
END;
$function$;

-- Public wrapper: get_social_contact_detail
CREATE OR REPLACE FUNCTION public.get_social_contact_detail(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(
    platform text, contact_id uuid, platform_identifier text,
    display_name text, user_id uuid, auth_status text,
    total_messages integer, total_sessions integer,
    last_message_at timestamptz, last_user_message_at timestamptz,
    profile_pic_url text, username text, phone text, email text,
    metadata jsonb, created_at timestamptz,
    linked_user_name text, linked_user_email text,
    linked_user_role text, linked_user_district_id uuid,
    active_sessions bigint, recent_session_ids uuid[]
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_social_contact_detail($1,$2)',
        v_schema
    ) USING p_platform, p_contact_id;
END;
$function$;

-- Public wrapper: sync_contacts_to_list
CREATE OR REPLACE FUNCTION public.sync_contacts_to_list(
    p_tenant_id uuid,
    p_list_id uuid,
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 1,
    p_active_since timestamptz DEFAULT NULL,
    p_auth_status text DEFAULT NULL
)
RETURNS TABLE(added_count integer, skipped_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.sync_contacts_to_list($1,$2,$3,$4,$5)',
        v_schema
    ) USING p_list_id, p_platform, p_min_messages, p_active_since, p_auth_status;
END;
$function$;

-- Public wrapper: import_selected_social_contacts (direct SQL for reliability)
CREATE OR REPLACE FUNCTION public.import_selected_social_contacts(
    p_tenant_id uuid,
    p_list_id uuid,
    p_contacts jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_total INTEGER;
    v_item RECORD;
    v_contact RECORD;
    v_exists BOOLEAN;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.contact_lists WHERE id = $1)', v_schema) 
        INTO v_exists USING p_list_id;
    IF NOT v_exists THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    FOR v_item IN SELECT * FROM jsonb_to_recordset(p_contacts) AS x(platform text, contact_id text)
    LOOP
        -- Lookup contact in social_contacts view
        EXECUTE format('
            SELECT sc.platform, sc.contact_id, sc.display_name, sc.phone, sc.email, sc.user_id
            FROM %I.social_contacts sc
            WHERE sc.platform = $1 AND sc.contact_id::text = $2
        ', v_schema) INTO v_contact USING v_item.platform, v_item.contact_id;

        IF v_contact IS NOT NULL THEN
            -- Check if already exists by platform-specific contact ID
            EXECUTE format('
                SELECT EXISTS(
                    SELECT 1 FROM %I.contact_list_members 
                    WHERE list_id = $1 AND (
                        ($2 = ''whatsapp'' AND whatsapp_contact_id = $3::uuid) OR
                        ($2 = ''messenger'' AND messenger_contact_id = $3::uuid) OR
                        ($2 = ''instagram'' AND instagram_contact_id = $3::uuid) OR
                        ($2 = ''telegram'' AND telegram_contact_id = $3::uuid) OR
                        ($2 = ''tiktok'' AND tiktok_contact_id = $3::uuid)
                    )
                )
            ', v_schema) INTO v_exists USING p_list_id, v_contact.platform, v_contact.contact_id::text;

            IF v_exists THEN
                v_skipped := v_skipped + 1;
            ELSE
                BEGIN
                    EXECUTE format('
                        INSERT INTO %I.contact_list_members (
                            list_id, user_id, phone_number, email, display_name,
                            whatsapp_contact_id, messenger_contact_id, instagram_contact_id,
                            telegram_contact_id, tiktok_contact_id, source_platform
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                    ', v_schema) USING
                        p_list_id, v_contact.user_id, v_contact.phone, v_contact.email, v_contact.display_name,
                        CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE NULL END,
                        CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE NULL END,
                        CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE NULL END,
                        CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE NULL END,
                        CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE NULL END,
                        v_contact.platform;
                    v_added := v_added + 1;
                EXCEPTION WHEN unique_violation THEN
                    -- Conflict on phone/email/user_id - update existing member to add this platform
                    BEGIN
                        EXECUTE format('
                            UPDATE %I.contact_list_members 
                            SET 
                                whatsapp_contact_id = CASE WHEN $2 = ''whatsapp'' THEN $3::uuid ELSE whatsapp_contact_id END,
                                messenger_contact_id = CASE WHEN $2 = ''messenger'' THEN $3::uuid ELSE messenger_contact_id END,
                                instagram_contact_id = CASE WHEN $2 = ''instagram'' THEN $3::uuid ELSE instagram_contact_id END,
                                telegram_contact_id = CASE WHEN $2 = ''telegram'' THEN $3::uuid ELSE telegram_contact_id END,
                                tiktok_contact_id = CASE WHEN $2 = ''tiktok'' THEN $3::uuid ELSE tiktok_contact_id END,
                                display_name = COALESCE(display_name, $4)
                            WHERE list_id = $1 
                            AND (phone_number = $5 OR email = $6 OR user_id = $7)
                        ', v_schema) USING 
                            p_list_id, v_contact.platform, v_contact.contact_id::text,
                            v_contact.display_name, v_contact.phone, v_contact.email, v_contact.user_id;
                        v_added := v_added + 1;
                    EXCEPTION WHEN OTHERS THEN
                        v_skipped := v_skipped + 1;
                    END;
                END;
            END IF;
        ELSE
            v_skipped := v_skipped + 1;
        END IF;
    END LOOP;

    EXECUTE format('SELECT COUNT(*) FROM %I.contact_list_members WHERE list_id = $1 AND is_subscribed = true', v_schema) 
        INTO v_total USING p_list_id;
    
    EXECUTE format('UPDATE %I.contact_lists SET contact_count = $1, last_sync_at = now(), updated_at = now() WHERE id = $2', v_schema) 
        USING v_total, p_list_id;

    RETURN QUERY SELECT v_added, v_skipped, v_total;
END;
$function$;

-- Public wrapper: auto_add_contact_to_lists
CREATE OR REPLACE FUNCTION public.auto_add_contact_to_lists(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid,
    p_phone_number text DEFAULT NULL,
    p_email text DEFAULT NULL,
    p_display_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_count integer;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    EXECUTE format(
        'SELECT %I.auto_add_contact_to_lists($1,$2,$3,$4,$5)',
        v_schema
    ) INTO v_count
    USING p_platform, p_contact_id, p_phone_number, p_email, p_display_name;

    RETURN COALESCE(v_count, 0);
END;
$function$;

-- Public wrapper: evaluate_dynamic_list
CREATE OR REPLACE FUNCTION public.evaluate_dynamic_list(
    p_tenant_id uuid,
    p_list_id uuid
)
RETURNS TABLE(added_count integer, removed_count integer, total_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.evaluate_dynamic_list($1)',
        v_schema
    ) USING p_list_id;
END;
$function$;

-- Public wrapper: get_social_contact_stats
CREATE OR REPLACE FUNCTION public.get_social_contact_stats(p_tenant_id uuid)
RETURNS TABLE(
    platform text, total_contacts bigint, authenticated_contacts bigint,
    active_last_7_days bigint, active_last_30_days bigint, with_user_account bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_social_contact_stats()',
        v_schema
    );
END;
$function$;

-- =====================================================
-- 5. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.get_social_contacts(uuid, text, text, text, boolean, integer, timestamptz, integer, integer, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_social_contacts(uuid, text, text, text, boolean, integer, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_social_contact_detail(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_contacts_to_list(uuid, uuid, text, integer, timestamptz, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_selected_social_contacts(uuid, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.auto_add_contact_to_lists(uuid, text, uuid, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.evaluate_dynamic_list(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_social_contact_stats(uuid) TO authenticated, service_role;

-- =====================================================
-- 6. SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  SOCIAL CONTACTS INTEGRATION CREATED SUCCESSFULLY           ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Columns Added:                                              ║';
    RAISE NOTICE '║    - contact_lists.auto_capture_config (jsonb)              ║';
    RAISE NOTICE '║    - contact_list_members.source_platform (varchar)         ║';
    RAISE NOTICE '║    - contact_list_members.tiktok_contact_id (uuid)         ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  View Created:                                               ║';
    RAISE NOTICE '║    - template.social_contacts (unified 5-platform view)     ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Template Functions Created:                                  ║';
    RAISE NOTICE '║    - get_social_contacts(...)                                ║';
    RAISE NOTICE '║    - count_social_contacts(...)                              ║';
    RAISE NOTICE '║    - get_social_contact_detail(platform, contact_id)        ║';
    RAISE NOTICE '║    - sync_contacts_to_list(list_id, filters...)            ║';
    RAISE NOTICE '║    - import_selected_social_contacts(list_id, contacts)    ║';
    RAISE NOTICE '║    - auto_add_contact_to_lists(platform, contact_id, ...)  ║';
    RAISE NOTICE '║    - evaluate_dynamic_list(list_id)                         ║';
    RAISE NOTICE '║    - get_social_contact_stats()                              ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrappers: 7 (all with p_tenant_id routing)          ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
