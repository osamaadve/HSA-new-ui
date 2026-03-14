-- =====================================================
-- Migration: G3 - Create get_unified_customers RPC
-- Task: G3 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Merges social_contacts view + users table + contact_list_members
-- (for tier detection) + ticket counts into a single paginated result.
-- Applied to template + all tenant schemas + public wrapper.
-- =====================================================

-- 1. Template schema function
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
    total_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_offset integer;
    v_total bigint;
BEGIN
    v_offset := (GREATEST(p_page, 1) - 1) * p_limit;

    -- Count total matching records
    SELECT COUNT(*) INTO v_total
    FROM (
        -- Social contacts
        SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt,
               sc.display_name AS dname, sc.platform_identifier AS pident,
               sc.total_messages AS tmsg, sc.last_message_at AS lma, sc.created_at AS ca,
               sc.auth_status AS astatus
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

        -- Portal-only users (no social contact)
        SELECT NULL, u.id, 'portal', u.full_name, u.email,
               0, NULL, u.created_at, 'authenticated'
        FROM template.users u
        WHERE u.role = 'customer'
          AND u.id NOT IN (SELECT sc2.user_id FROM template.social_contacts sc2 WHERE sc2.user_id IS NOT NULL)
          AND (p_platform IS NULL OR p_platform = 'portal')
          AND (p_search IS NULL OR (
              u.full_name ILIKE '%' || p_search || '%' OR
              u.email ILIKE '%' || p_search || '%'
          ))
    ) base
    WHERE (p_tier IS NULL OR (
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
        END = p_tier
    ));

    -- Return paginated results
    RETURN QUERY
    SELECT
        CASE WHEN base.uid IS NOT NULL THEN 'u:' || base.uid::text ELSE 'c:' || base.cid::text END AS customer_id,
        base.dname::text AS display_name,
        base.plt::text AS platform,
        base.pident::text AS platform_identifier,
        base.avatar::text AS avatar_url,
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
        END::text AS tier,
        base.astatus::text AS auth_status,
        base.cid AS contact_id,
        base.uid AS user_id,
        base.tmsg AS total_messages,
        base.tsess AS total_sessions,
        COALESCE(tkt.ticket_count, 0) AS total_tickets,
        base.lma AS last_message_at,
        GREATEST(base.lma, base.ca) AS last_activity_at,
        base.ca AS created_at,
        rec_list.list_name AS recognized_list_name,
        usr.email AS user_email,
        usr.role AS user_role,
        v_total AS total_count
    FROM (
        SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt,
               sc.display_name AS dname, sc.platform_identifier AS pident,
               sc.profile_pic_url AS avatar,
               sc.total_messages AS tmsg, sc.total_sessions AS tsess,
               sc.last_message_at AS lma, sc.created_at AS ca,
               sc.auth_status AS astatus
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
               0, 0, NULL, u.created_at, 'authenticated'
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
    LIMIT p_limit
    OFFSET v_offset;
END;
$function$;

-- 2. Tenant schema functions
DO $$
DECLARE
    v_schema TEXT;
    v_schemas TEXT[] := ARRAY['tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr'];
BEGIN
    FOREACH v_schema IN ARRAY v_schemas
    LOOP
        EXECUTE format($fmt$
            CREATE OR REPLACE FUNCTION %I.get_unified_customers(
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
                total_count bigint
            )
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $fn$
            DECLARE
                v_offset integer;
                v_total bigint;
            BEGIN
                v_offset := (GREATEST(p_page, 1) - 1) * p_limit;

                -- Count total matching records
                SELECT COUNT(*) INTO v_total
                FROM (
                    SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt,
                           sc.display_name AS dname, sc.platform_identifier AS pident,
                           sc.total_messages AS tmsg, sc.last_message_at AS lma, sc.created_at AS ca,
                           sc.auth_status AS astatus
                    FROM %I.social_contacts sc
                    WHERE (p_platform IS NULL OR sc.platform = p_platform)
                      AND (p_search IS NULL OR (
                          sc.display_name ILIKE '%%' || p_search || '%%' OR
                          sc.platform_identifier ILIKE '%%' || p_search || '%%' OR
                          sc.phone ILIKE '%%' || p_search || '%%' OR
                          sc.email ILIKE '%%' || p_search || '%%' OR
                          sc.username ILIKE '%%' || p_search || '%%'
                      ))
                      AND (p_active_days IS NULL OR sc.last_message_at > NOW() - (p_active_days || ' days')::interval)

                    UNION ALL

                    SELECT NULL, u.id, 'portal', u.full_name, u.email,
                           0, NULL, u.created_at, 'authenticated'
                    FROM %I.users u
                    WHERE u.role = 'customer'
                      AND u.id NOT IN (SELECT sc2.user_id FROM %I.social_contacts sc2 WHERE sc2.user_id IS NOT NULL)
                      AND (p_platform IS NULL OR p_platform = 'portal')
                      AND (p_search IS NULL OR (
                          u.full_name ILIKE '%%' || p_search || '%%' OR
                          u.email ILIKE '%%' || p_search || '%%'
                      ))
                ) base
                WHERE (p_tier IS NULL OR (
                    CASE
                        WHEN base.uid IS NOT NULL THEN 'authenticated'
                        WHEN EXISTS (
                            SELECT 1 FROM %I.contact_list_members clm
                            JOIN %I.contact_lists cl ON clm.list_id = cl.id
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
                    END = p_tier
                ));

                -- Return paginated results
                RETURN QUERY
                SELECT
                    CASE WHEN base.uid IS NOT NULL THEN 'u:' || base.uid::text ELSE 'c:' || base.cid::text END AS customer_id,
                    base.dname::text AS display_name,
                    base.plt::text AS platform,
                    base.pident::text AS platform_identifier,
                    base.avatar::text AS avatar_url,
                    CASE
                        WHEN base.uid IS NOT NULL THEN 'authenticated'
                        WHEN rec_list.list_name IS NOT NULL THEN 'recognized'
                        ELSE 'anonymous'
                    END::text AS tier,
                    base.astatus::text AS auth_status,
                    base.cid AS contact_id,
                    base.uid AS user_id,
                    base.tmsg AS total_messages,
                    base.tsess AS total_sessions,
                    COALESCE(tkt.ticket_count, 0) AS total_tickets,
                    base.lma AS last_message_at,
                    GREATEST(base.lma, base.ca) AS last_activity_at,
                    base.ca AS created_at,
                    rec_list.list_name AS recognized_list_name,
                    usr.email AS user_email,
                    usr.role AS user_role,
                    v_total AS total_count
                FROM (
                    SELECT sc.contact_id AS cid, sc.user_id AS uid, sc.platform AS plt,
                           sc.display_name AS dname, sc.platform_identifier AS pident,
                           sc.profile_pic_url AS avatar,
                           sc.total_messages AS tmsg, sc.total_sessions AS tsess,
                           sc.last_message_at AS lma, sc.created_at AS ca,
                           sc.auth_status AS astatus
                    FROM %I.social_contacts sc
                    WHERE (p_platform IS NULL OR sc.platform = p_platform)
                      AND (p_search IS NULL OR (
                          sc.display_name ILIKE '%%' || p_search || '%%' OR
                          sc.platform_identifier ILIKE '%%' || p_search || '%%' OR
                          sc.phone ILIKE '%%' || p_search || '%%' OR
                          sc.email ILIKE '%%' || p_search || '%%' OR
                          sc.username ILIKE '%%' || p_search || '%%'
                      ))
                      AND (p_active_days IS NULL OR sc.last_message_at > NOW() - (p_active_days || ' days')::interval)

                    UNION ALL

                    SELECT NULL, u.id, 'portal', u.full_name, u.email, NULL,
                           0, 0, NULL, u.created_at, 'authenticated'
                    FROM %I.users u
                    WHERE u.role = 'customer'
                      AND u.id NOT IN (SELECT sc2.user_id FROM %I.social_contacts sc2 WHERE sc2.user_id IS NOT NULL)
                      AND (p_platform IS NULL OR p_platform = 'portal')
                      AND (p_search IS NULL OR (
                          u.full_name ILIKE '%%' || p_search || '%%' OR
                          u.email ILIKE '%%' || p_search || '%%'
                      ))
                ) base
                LEFT JOIN LATERAL (
                    SELECT COUNT(*)::bigint AS ticket_count
                    FROM %I.tickets t
                    WHERE (t.requester_id = base.uid AND base.uid IS NOT NULL)
                       OR (base.plt = 'whatsapp' AND t.whatsapp_contact_id = base.cid)
                       OR (base.plt = 'messenger' AND t.messenger_contact_id = base.cid)
                       OR (base.plt = 'instagram' AND t.instagram_contact_id = base.cid)
                       OR (base.plt = 'telegram' AND t.telegram_contact_id = base.cid)
                       OR (base.plt = 'tiktok' AND t.tiktok_contact_id = base.cid)
                ) tkt ON true
                LEFT JOIN LATERAL (
                    SELECT cl.name::text AS list_name
                    FROM %I.contact_list_members clm
                    JOIN %I.contact_lists cl ON clm.list_id = cl.id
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
                LEFT JOIN %I.users usr ON base.uid = usr.id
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
                LIMIT p_limit
                OFFSET v_offset;
            END;
            $fn$;
        $fmt$,
            v_schema,   -- 1: function schema
            v_schema,   -- 2: social_contacts (count subquery)
            v_schema,   -- 3: users (count subquery)
            v_schema,   -- 4: social_contacts (count subquery portal exclusion)
            v_schema,   -- 5: contact_list_members (count tier check)
            v_schema,   -- 6: contact_lists (count tier check)
            v_schema,   -- 7: social_contacts (main query)
            v_schema,   -- 8: users (main query)
            v_schema,   -- 9: social_contacts (portal exclusion)
            v_schema,   -- 10: tickets (lateral tkt)
            v_schema,   -- 11: contact_list_members (lateral rec_list)
            v_schema,   -- 12: contact_lists (lateral rec_list)
            v_schema    -- 13: users (LEFT JOIN usr)
        );

        RAISE NOTICE 'Created get_unified_customers in %', v_schema;
    END LOOP;
END $$;

-- 3. Public wrapper
CREATE OR REPLACE FUNCTION public.get_unified_customers(
    p_tenant_id uuid,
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
    total_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_unified_customers($1, $2, $3, $4, $5, $6, $7)',
        v_schema
    ) USING p_tier, p_platform, p_search, p_has_tickets, p_active_days, p_page, p_limit;
END;
$function$;
