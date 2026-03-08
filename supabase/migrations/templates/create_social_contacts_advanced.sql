-- =====================================================
-- SOCIAL CONTACTS ADVANCED - MERGING, SCORING & TOOLS
-- =====================================================
-- 
-- Purpose: Advanced features for social contacts management:
--   1. Cross-platform contact merging (link same person across platforms)
--   2. Contact engagement scoring
--   3. Bulk export helper
--   4. Enhanced dynamic list filters (interest-based, user-based)
--
-- Migration D of the Social Contacts & Broadcast Integration Plan.
--
-- Dependencies:
--   - create_social_contacts_integration.sql (social_contacts view)
--   - create_contact_user_conversion.sql (_link_contact_to_user)
--   - create_social_catalog_integration.sql (contact_interests)
-- =====================================================

-- =====================================================
-- 1. CROSS-PLATFORM CONTACT MERGING
-- =====================================================

-- Table: Track which contacts belong to the same person
CREATE TABLE IF NOT EXISTS template.contact_merge_groups (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    primary_email character varying(255),
    primary_phone character varying(20),
    primary_user_id uuid,
    contact_count integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT contact_merge_groups_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_merge_groups_email
    ON template.contact_merge_groups(primary_email) WHERE primary_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_merge_groups_phone
    ON template.contact_merge_groups(primary_phone) WHERE primary_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_merge_groups_user
    ON template.contact_merge_groups(primary_user_id) WHERE primary_user_id IS NOT NULL;

-- Table: Map platform contacts to merge groups
CREATE TABLE IF NOT EXISTS template.contact_merge_members (
    merge_group_id uuid NOT NULL REFERENCES template.contact_merge_groups(id) ON DELETE CASCADE,
    platform character varying(20) NOT NULL,
    contact_id uuid NOT NULL,
    added_at timestamp with time zone DEFAULT now(),
    CONSTRAINT contact_merge_members_pkey PRIMARY KEY (merge_group_id, platform, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_merge_members_contact
    ON template.contact_merge_members(platform, contact_id);

-- Function: Find and merge contacts that share the same email or phone
CREATE OR REPLACE FUNCTION template.discover_mergeable_contacts()
RETURNS TABLE(
    merge_key text,
    match_type text,
    platforms text[],
    contact_ids uuid[],
    display_names text[],
    total_messages bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    -- Find contacts sharing the same user_id (already linked)
    RETURN QUERY
    SELECT
        'user:' || sc.user_id::text AS merge_key,
        'user_id'::text AS match_type,
        array_agg(DISTINCT sc.platform) AS platforms,
        array_agg(sc.contact_id) AS contact_ids,
        array_agg(sc.display_name) AS display_names,
        SUM(sc.total_messages)::bigint AS total_messages
    FROM template.social_contacts sc
    WHERE sc.user_id IS NOT NULL
    GROUP BY sc.user_id
    HAVING COUNT(DISTINCT sc.platform) > 1

    UNION ALL

    -- Find WhatsApp contacts that share phone with pending_email matches on other platforms
    SELECT
        'phone:' || wc.phone_number::text AS merge_key,
        'phone'::text AS match_type,
        array_agg(DISTINCT p.platform) AS platforms,
        array_agg(p.contact_id) AS contact_ids,
        array_agg(p.display_name) AS display_names,
        SUM(p.total_messages)::bigint AS total_messages
    FROM template.whatsapp_contacts wc
    JOIN template.social_contacts p ON (
        (p.platform = 'messenger' AND EXISTS(
            SELECT 1 FROM template.messenger_contacts mc WHERE mc.id = p.contact_id AND mc.pending_email IS NOT NULL
            AND mc.pending_email IN (SELECT u.email FROM template.users u WHERE u.id = wc.user_id)
        ))
        OR (p.platform = 'telegram' AND EXISTS(
            SELECT 1 FROM template.telegram_contacts tc WHERE tc.id = p.contact_id AND tc.pending_email IS NOT NULL
            AND tc.pending_email IN (SELECT u.email FROM template.users u WHERE u.id = wc.user_id)
        ))
    )
    WHERE wc.user_id IS NOT NULL
    GROUP BY wc.phone_number
    HAVING COUNT(DISTINCT p.platform) >= 1;
END;
$function$;

-- Function: Merge specific contacts into a group
CREATE OR REPLACE FUNCTION template.merge_contacts(
    p_contacts jsonb  -- [{"platform": "whatsapp", "contact_id": "uuid"}, ...]
)
RETURNS TABLE(success boolean, merge_group_id uuid, merged_count integer, error_message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_group_id uuid;
    v_entry jsonb;
    v_user_id uuid;
    v_email text;
    v_phone text;
    v_count integer := 0;
BEGIN
    IF jsonb_array_length(p_contacts) < 2 THEN
        RETURN QUERY SELECT false, NULL::uuid, 0, 'Need at least 2 contacts to merge'::text;
        RETURN;
    END IF;

    -- Collect the primary identifiers from the first contact with them
    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_contacts)
    LOOP
        IF v_user_id IS NULL THEN
            SELECT sc.user_id INTO v_user_id
            FROM template.social_contacts sc
            WHERE sc.platform = v_entry->>'platform' AND sc.contact_id = (v_entry->>'contact_id')::uuid
            AND sc.user_id IS NOT NULL;
        END IF;
        IF v_phone IS NULL THEN
            SELECT sc.phone INTO v_phone
            FROM template.social_contacts sc
            WHERE sc.platform = v_entry->>'platform' AND sc.contact_id = (v_entry->>'contact_id')::uuid
            AND sc.phone IS NOT NULL;
        END IF;
    END LOOP;

    -- Create merge group
    INSERT INTO template.contact_merge_groups (primary_user_id, primary_phone, contact_count)
    VALUES (v_user_id, v_phone, jsonb_array_length(p_contacts))
    RETURNING id INTO v_group_id;

    -- Add members
    FOR v_entry IN SELECT * FROM jsonb_array_elements(p_contacts)
    LOOP
        BEGIN
            INSERT INTO template.contact_merge_members (merge_group_id, platform, contact_id)
            VALUES (v_group_id, v_entry->>'platform', (v_entry->>'contact_id')::uuid);
            v_count := v_count + 1;

            -- If we have a user_id, link all contacts to the same user
            IF v_user_id IS NOT NULL THEN
                PERFORM template._link_contact_to_user(
                    v_entry->>'platform',
                    (v_entry->>'contact_id')::uuid,
                    v_user_id
                );
            END IF;
        EXCEPTION WHEN unique_violation THEN
            NULL; -- Already in a group
        END;
    END LOOP;

    RETURN QUERY SELECT true, v_group_id, v_count, NULL::text;
END;
$function$;

-- Function: Get merge group for a contact
CREATE OR REPLACE FUNCTION template.get_contact_merge_group(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(
    merge_group_id uuid,
    primary_user_id uuid,
    members jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        mg.id AS merge_group_id,
        mg.primary_user_id,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'platform', mm.platform,
                'contact_id', mm.contact_id,
                'display_name', sc.display_name,
                'total_messages', sc.total_messages,
                'last_message_at', sc.last_message_at
            ))
            FROM template.contact_merge_members mm
            JOIN template.social_contacts sc ON sc.platform = mm.platform AND sc.contact_id = mm.contact_id
            WHERE mm.merge_group_id = mg.id
        ), '[]'::jsonb) AS members
    FROM template.contact_merge_members cmm
    JOIN template.contact_merge_groups mg ON mg.id = cmm.merge_group_id
    WHERE cmm.platform = p_platform AND cmm.contact_id = p_contact_id;
END;
$function$;

-- =====================================================
-- 2. ENGAGEMENT SCORING
-- =====================================================

-- Function: Calculate engagement score for a contact (0-100)
CREATE OR REPLACE FUNCTION template.calculate_engagement_score(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(
    score integer,
    recency_score integer,
    frequency_score integer,
    depth_score integer,
    interest_score integer,
    details jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_contact RECORD;
    v_recency integer := 0;
    v_frequency integer := 0;
    v_depth integer := 0;
    v_interest integer := 0;
    v_total integer;
    v_interest_count integer;
    v_days_since_last numeric;
BEGIN
    -- Get contact data
    SELECT * INTO v_contact
    FROM template.social_contacts sc
    WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id;

    IF v_contact IS NULL THEN
        RETURN QUERY SELECT 0, 0, 0, 0, 0, '{}'::jsonb;
        RETURN;
    END IF;

    -- Recency score (0-30): How recently they messaged
    IF v_contact.last_message_at IS NOT NULL THEN
        v_days_since_last := EXTRACT(EPOCH FROM (now() - v_contact.last_message_at)) / 86400;
        v_recency := CASE
            WHEN v_days_since_last < 1 THEN 30
            WHEN v_days_since_last < 3 THEN 25
            WHEN v_days_since_last < 7 THEN 20
            WHEN v_days_since_last < 14 THEN 15
            WHEN v_days_since_last < 30 THEN 10
            WHEN v_days_since_last < 60 THEN 5
            ELSE 0
        END;
    END IF;

    -- Frequency score (0-30): Total message count
    v_frequency := CASE
        WHEN v_contact.total_messages >= 50 THEN 30
        WHEN v_contact.total_messages >= 20 THEN 25
        WHEN v_contact.total_messages >= 10 THEN 20
        WHEN v_contact.total_messages >= 5 THEN 15
        WHEN v_contact.total_messages >= 3 THEN 10
        WHEN v_contact.total_messages >= 1 THEN 5
        ELSE 0
    END;

    -- Depth score (0-20): Session count + auth status
    v_depth := LEAST(v_contact.total_sessions * 3, 12);
    IF v_contact.user_id IS NOT NULL THEN
        v_depth := v_depth + 8; -- Bonus for being a registered user
    ELSIF v_contact.auth_status = 'authenticated' THEN
        v_depth := v_depth + 4;
    END IF;
    v_depth := LEAST(v_depth, 20);

    -- Interest score (0-20): Number of tagged interests
    SELECT COUNT(*) INTO v_interest_count
    FROM template.contact_interests ci
    WHERE ci.platform = p_platform AND ci.contact_id = p_contact_id;

    v_interest := LEAST(v_interest_count * 4, 20);

    v_total := v_recency + v_frequency + v_depth + v_interest;

    RETURN QUERY SELECT
        v_total,
        v_recency,
        v_frequency,
        v_depth,
        v_interest,
        jsonb_build_object(
            'days_since_last_message', ROUND(COALESCE(v_days_since_last, -1)::numeric, 1),
            'total_messages', v_contact.total_messages,
            'total_sessions', v_contact.total_sessions,
            'has_user_account', v_contact.user_id IS NOT NULL,
            'interest_count', v_interest_count,
            'auth_status', v_contact.auth_status
        );
END;
$function$;

-- Function: Get top engaged contacts
CREATE OR REPLACE FUNCTION template.get_top_engaged_contacts(
    p_platform text DEFAULT NULL,
    p_min_score integer DEFAULT 20,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    platform text,
    contact_id uuid,
    display_name text,
    total_messages integer,
    last_message_at timestamptz,
    user_id uuid,
    engagement_score integer,
    recency_score integer,
    frequency_score integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        sc.platform::text,
        sc.contact_id,
        sc.display_name::text,
        sc.total_messages,
        sc.last_message_at,
        sc.user_id,
        es.score AS engagement_score,
        es.recency_score,
        es.frequency_score
    FROM template.social_contacts sc
    CROSS JOIN LATERAL template.calculate_engagement_score(sc.platform, sc.contact_id) es
    WHERE (p_platform IS NULL OR sc.platform = p_platform)
    AND es.score >= p_min_score
    ORDER BY es.score DESC
    LIMIT p_limit;
END;
$function$;

-- =====================================================
-- 3. BULK EXPORT HELPER
-- =====================================================

-- Function: Export social contacts as flat rows (for CSV generation)
CREATE OR REPLACE FUNCTION template.export_social_contacts(
    p_platform text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL,
    p_limit integer DEFAULT 10000
)
RETURNS TABLE(
    platform text,
    display_name text,
    platform_identifier text,
    phone text,
    email text,
    username text,
    auth_status text,
    total_messages integer,
    total_sessions integer,
    last_message_at timestamptz,
    created_at timestamptz,
    linked_user_name text,
    linked_user_email text,
    has_user_account boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        sc.platform::text,
        sc.display_name::text,
        sc.platform_identifier::text,
        sc.phone::text,
        sc.email::text,
        sc.username::text,
        sc.auth_status::text,
        sc.total_messages,
        sc.total_sessions,
        sc.last_message_at,
        sc.created_at,
        u.full_name::text AS linked_user_name,
        u.email::text AS linked_user_email,
        (sc.user_id IS NOT NULL) AS has_user_account
    FROM template.social_contacts sc
    LEFT JOIN template.users u ON sc.user_id = u.id
    WHERE
        (p_platform IS NULL OR sc.platform = p_platform)
        AND (p_auth_status IS NULL OR sc.auth_status = p_auth_status)
        AND (p_has_user IS NULL OR (p_has_user = true AND sc.user_id IS NOT NULL) OR (p_has_user = false AND sc.user_id IS NULL))
        AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
        AND (p_active_since IS NULL OR sc.last_message_at >= p_active_since)
    ORDER BY sc.last_message_at DESC NULLS LAST
    LIMIT p_limit;
END;
$function$;

-- =====================================================
-- 4. PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION public.discover_mergeable_contacts(p_tenant_id uuid)
RETURNS TABLE(merge_key text, match_type text, platforms text[], contact_ids uuid[], display_names text[], total_messages bigint)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.discover_mergeable_contacts()', v_schema);
END;
$function$;

CREATE OR REPLACE FUNCTION public.merge_contacts(p_tenant_id uuid, p_contacts jsonb)
RETURNS TABLE(success boolean, merge_group_id uuid, merged_count integer, error_message text)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.merge_contacts($1)', v_schema) USING p_contacts;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_contact_merge_group(p_tenant_id uuid, p_platform text, p_contact_id uuid)
RETURNS TABLE(merge_group_id uuid, primary_user_id uuid, members jsonb)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.get_contact_merge_group($1,$2)', v_schema) USING p_platform, p_contact_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.calculate_engagement_score(p_tenant_id uuid, p_platform text, p_contact_id uuid)
RETURNS TABLE(score integer, recency_score integer, frequency_score integer, depth_score integer, interest_score integer, details jsonb)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.calculate_engagement_score($1,$2)', v_schema) USING p_platform, p_contact_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_top_engaged_contacts(p_tenant_id uuid, p_platform text DEFAULT NULL, p_min_score integer DEFAULT 20, p_limit integer DEFAULT 50)
RETURNS TABLE(platform text, contact_id uuid, display_name text, total_messages integer, last_message_at timestamptz, user_id uuid, engagement_score integer, recency_score integer, frequency_score integer)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.get_top_engaged_contacts($1,$2,$3)', v_schema) USING p_platform, p_min_score, p_limit;
END;
$function$;

CREATE OR REPLACE FUNCTION public.export_social_contacts(
    p_tenant_id uuid, p_platform text DEFAULT NULL, p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL, p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL, p_limit integer DEFAULT 10000
)
RETURNS TABLE(
    platform text, display_name text, platform_identifier text, phone text, email text,
    username text, auth_status text, total_messages integer, total_sessions integer,
    last_message_at timestamptz, created_at timestamptz, linked_user_name text,
    linked_user_email text, has_user_account boolean
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.export_social_contacts($1,$2,$3,$4,$5,$6)', v_schema
    ) USING p_platform, p_auth_status, p_has_user, p_min_messages, p_active_since, p_limit;
END;
$function$;

-- =====================================================
-- 5. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.discover_mergeable_contacts(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.merge_contacts(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_merge_group(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_engagement_score(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_top_engaged_contacts(uuid, text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.export_social_contacts(uuid, text, text, boolean, integer, timestamptz, integer) TO authenticated, service_role;

-- =====================================================
-- 6. SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  SOCIAL CONTACTS ADVANCED CREATED SUCCESSFULLY              ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                             ║';
    RAISE NOTICE '║    - contact_merge_groups                                   ║';
    RAISE NOTICE '║    - contact_merge_members                                  ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Template Functions Created:                                  ║';
    RAISE NOTICE '║    - discover_mergeable_contacts()                           ║';
    RAISE NOTICE '║    - merge_contacts(contacts_json)                          ║';
    RAISE NOTICE '║    - get_contact_merge_group(platform, contact_id)          ║';
    RAISE NOTICE '║    - calculate_engagement_score(platform, contact_id)       ║';
    RAISE NOTICE '║    - get_top_engaged_contacts(platform, min_score, limit)   ║';
    RAISE NOTICE '║    - export_social_contacts(filters...)                     ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrappers: 6 (all with p_tenant_id routing)          ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
