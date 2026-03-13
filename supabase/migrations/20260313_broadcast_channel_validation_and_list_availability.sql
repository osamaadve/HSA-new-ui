-- =====================================================
-- BROADCAST CHANNEL VALIDATION & CONTACT LIST AVAILABILITY
-- =====================================================
-- 
-- Purpose: 
--   1. Add channel availability counts to contact list queries
--   2. Prevent 0-recipient broadcasts from starting
--   3. Support channel/list compatibility validation in the UI
--
-- Created: 2026-03-13
-- =====================================================

-- =====================================================
-- APPLY TO ALL ACTIVE TENANT SCHEMAS
-- =====================================================

DO $$
DECLARE
    r RECORD;
    schema_name TEXT;
BEGIN
    FOR r IN
        SELECT t.schema_name AS sn
        FROM public.tenants t
        WHERE t.schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        schema_name := r.sn;

        -- =================================================
        -- 1. get_contact_lists_with_channels: Returns contact
        --    lists with per-channel member counts so the UI
        --    can warn about channel/list incompatibility.
        -- =================================================
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.get_contact_lists_with_channels(
                p_include_inactive boolean DEFAULT false
            )
            RETURNS TABLE(
                id uuid,
                name varchar,
                description text,
                list_type varchar,
                contact_count integer,
                is_active boolean,
                created_at timestamptz,
                updated_at timestamptz,
                whatsapp_count bigint,
                messenger_count bigint,
                instagram_count bigint,
                telegram_count bigint,
                email_count bigint,
                phone_count bigint
            )
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $body$
            BEGIN
                RETURN QUERY
                SELECT
                    cl.id,
                    cl.name,
                    cl.description,
                    cl.list_type,
                    cl.contact_count,
                    cl.is_active,
                    cl.created_at,
                    cl.updated_at,
                    COUNT(clm.id) FILTER (WHERE clm.whatsapp_contact_id IS NOT NULL OR clm.phone_number IS NOT NULL) AS whatsapp_count,
                    COUNT(clm.id) FILTER (WHERE clm.messenger_contact_id IS NOT NULL) AS messenger_count,
                    COUNT(clm.id) FILTER (WHERE clm.instagram_contact_id IS NOT NULL) AS instagram_count,
                    COUNT(clm.id) FILTER (WHERE clm.telegram_contact_id IS NOT NULL) AS telegram_count,
                    COUNT(clm.id) FILTER (WHERE clm.email IS NOT NULL) AS email_count,
                    COUNT(clm.id) FILTER (WHERE clm.phone_number IS NOT NULL) AS phone_count
                FROM %I.contact_lists cl
                LEFT JOIN %I.contact_list_members clm
                    ON clm.list_id = cl.id AND clm.is_subscribed = true
                WHERE (p_include_inactive OR cl.is_active = true)
                GROUP BY cl.id
                ORDER BY cl.created_at DESC;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name);

        -- =================================================
        -- 2. Update start_broadcast to add 0-recipient check
        --    AND platform filtering (matching public wrapper logic)
        -- =================================================
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.start_broadcast(p_broadcast_id uuid)
            RETURNS TABLE(success boolean, message text, recipient_count integer)
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            DECLARE
                v_broadcast RECORD;
                v_count INTEGER := 0;
                v_channels jsonb;
            BEGIN
                SELECT * INTO v_broadcast
                FROM %I.broadcasts
                WHERE id = p_broadcast_id;

                IF v_broadcast IS NULL THEN
                    RETURN QUERY SELECT false, 'Broadcast not found'::text, 0;
                    RETURN;
                END IF;

                IF v_broadcast.status NOT IN ('draft', 'scheduled', 'paused') THEN
                    RETURN QUERY SELECT false, ('Cannot start broadcast with status: ' || v_broadcast.status)::text, 0;
                    RETURN;
                END IF;

                v_channels := v_broadcast.channels;

                IF v_broadcast.status != 'paused' THEN
                    DELETE FROM %I.broadcast_recipients WHERE broadcast_id = p_broadcast_id;

                    IF v_broadcast.list_id IS NOT NULL THEN
                        INSERT INTO %I.broadcast_recipients (
                            broadcast_id, user_id, phone_number, email, display_name,
                            whatsapp_contact_id, messenger_contact_id, instagram_contact_id, telegram_contact_id
                        )
                        SELECT
                            p_broadcast_id, clm.user_id, clm.phone_number, clm.email, clm.display_name,
                            clm.whatsapp_contact_id, clm.messenger_contact_id,
                            clm.instagram_contact_id, clm.telegram_contact_id
                        FROM %I.contact_list_members clm
                        WHERE clm.list_id = v_broadcast.list_id
                        AND clm.is_subscribed = true
                        AND (
                            (v_channels ? 'whatsapp' AND clm.phone_number IS NOT NULL)
                            OR (v_channels ? 'messenger' AND clm.messenger_contact_id IS NOT NULL)
                            OR (v_channels ? 'instagram' AND clm.instagram_contact_id IS NOT NULL)
                            OR (v_channels ? 'telegram' AND clm.telegram_contact_id IS NOT NULL)
                            OR (v_channels ? 'email' AND clm.email IS NOT NULL)
                        );

                        GET DIAGNOSTICS v_count = ROW_COUNT;
                    END IF;

                    IF v_count = 0 THEN
                        RETURN QUERY SELECT false, 'لا يوجد مستلمون مشتركون في القائمة المحددة'::text, 0;
                        RETURN;
                    END IF;

                    UPDATE %I.broadcasts
                    SET total_recipients = v_count
                    WHERE id = p_broadcast_id;
                ELSE
                    SELECT COUNT(*) INTO v_count
                    FROM %I.broadcast_recipients
                    WHERE broadcast_id = p_broadcast_id AND status = 'pending';

                    IF v_count = 0 THEN
                        RETURN QUERY SELECT false, 'لا يوجد مستلمون معلقون لاستئناف الإرسال'::text, 0;
                        RETURN;
                    END IF;
                END IF;

                UPDATE %I.broadcasts
                SET
                    status = 'sending',
                    started_at = COALESCE(started_at, now()),
                    paused_at = NULL,
                    updated_at = now()
                WHERE id = p_broadcast_id;

                RETURN QUERY SELECT true, 'Broadcast started'::text, v_count;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

        RAISE NOTICE 'Applied broadcast channel validation to schema: %', schema_name;

    END LOOP;
END;
$$;

-- =================================================
-- CRITICAL: Update public.start_broadcast
-- The public wrapper has its OWN full implementation
-- (not a pass-through). Must add 0-recipient check here.
-- =================================================
CREATE OR REPLACE FUNCTION public.start_broadcast(
    p_tenant_id uuid,
    p_broadcast_id uuid
)
RETURNS TABLE(success boolean, message text, recipient_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_broadcast RECORD;
    v_count INTEGER := 0;
    v_channels jsonb;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN QUERY SELECT false, 'Tenant not found'::text, 0;
        RETURN;
    END IF;

    EXECUTE format('SELECT * FROM %I.broadcasts WHERE id = $1', v_schema)
        INTO v_broadcast USING p_broadcast_id;

    IF v_broadcast IS NULL THEN
        RETURN QUERY SELECT false, 'Broadcast not found'::text, 0;
        RETURN;
    END IF;

    IF v_broadcast.status NOT IN ('draft', 'scheduled', 'paused') THEN
        RETURN QUERY SELECT false, ('Cannot start broadcast with status: ' || v_broadcast.status)::text, 0;
        RETURN;
    END IF;

    v_channels := v_broadcast.channels;

    IF v_broadcast.status != 'paused' THEN
        EXECUTE format('DELETE FROM %I.broadcast_recipients WHERE broadcast_id = $1', v_schema)
            USING p_broadcast_id;

        IF v_broadcast.list_id IS NOT NULL THEN
            EXECUTE format('
                INSERT INTO %I.broadcast_recipients (
                    broadcast_id, user_id, phone_number, email, display_name,
                    whatsapp_contact_id, messenger_contact_id, instagram_contact_id, telegram_contact_id
                )
                SELECT
                    $1, clm.user_id, clm.phone_number, clm.email, clm.display_name,
                    clm.whatsapp_contact_id, clm.messenger_contact_id,
                    clm.instagram_contact_id, clm.telegram_contact_id
                FROM %I.contact_list_members clm
                WHERE clm.list_id = $2
                AND clm.is_subscribed = true
                AND (
                    ($3 ? ''whatsapp'' AND clm.phone_number IS NOT NULL)
                    OR ($3 ? ''messenger'' AND clm.messenger_contact_id IS NOT NULL)
                    OR ($3 ? ''instagram'' AND clm.instagram_contact_id IS NOT NULL)
                    OR ($3 ? ''telegram'' AND clm.telegram_contact_id IS NOT NULL)
                    OR ($3 ? ''email'' AND clm.email IS NOT NULL)
                )
            ', v_schema, v_schema) USING p_broadcast_id, v_broadcast.list_id, v_channels;

            GET DIAGNOSTICS v_count = ROW_COUNT;
        END IF;

        -- Reject if no recipients populated
        IF v_count = 0 THEN
            RETURN QUERY SELECT false, 'لا يوجد مستلمون مشتركون في القائمة المحددة'::text, 0;
            RETURN;
        END IF;

        EXECUTE format('UPDATE %I.broadcasts SET total_recipients = $1 WHERE id = $2', v_schema)
            USING v_count, p_broadcast_id;
    ELSE
        EXECUTE format('
            SELECT COUNT(*) FROM %I.broadcast_recipients
            WHERE broadcast_id = $1 AND status = ''pending''
        ', v_schema) INTO v_count USING p_broadcast_id;

        IF v_count = 0 THEN
            RETURN QUERY SELECT false, 'لا يوجد مستلمون معلقون لاستئناف الإرسال'::text, 0;
            RETURN;
        END IF;
    END IF;

    EXECUTE format('
        UPDATE %I.broadcasts
        SET
            status = ''sending'',
            started_at = COALESCE(started_at, now()),
            paused_at = NULL,
            updated_at = now()
        WHERE id = $1
    ', v_schema) USING p_broadcast_id;

    RETURN QUERY SELECT true, 'Broadcast started'::text, v_count;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPERS
-- =====================================================

-- Wrapper for get_contact_lists_with_channels
CREATE OR REPLACE FUNCTION public.get_contact_lists_with_channels(
    p_tenant_id uuid,
    p_include_inactive boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    name varchar,
    description text,
    list_type varchar,
    contact_count integer,
    is_active boolean,
    created_at timestamptz,
    updated_at timestamptz,
    whatsapp_count bigint,
    messenger_count bigint,
    instagram_count bigint,
    telegram_count bigint,
    email_count bigint,
    phone_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_lists_with_channels($1)',
        v_schema
    ) USING p_include_inactive;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_contact_lists_with_channels(uuid, boolean) TO authenticated, service_role;

-- =====================================================
-- UPDATE TEMPLATE SCHEMA (for new tenant provisioning)
-- =====================================================

CREATE OR REPLACE FUNCTION template.get_contact_lists_with_channels(
    p_include_inactive boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    name varchar,
    description text,
    list_type varchar,
    contact_count integer,
    is_active boolean,
    created_at timestamptz,
    updated_at timestamptz,
    whatsapp_count bigint,
    messenger_count bigint,
    instagram_count bigint,
    telegram_count bigint,
    email_count bigint,
    phone_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $body$
BEGIN
    RETURN QUERY
    SELECT
        cl.id,
        cl.name,
        cl.description,
        cl.list_type,
        cl.contact_count,
        cl.is_active,
        cl.created_at,
        cl.updated_at,
        COUNT(clm.id) FILTER (WHERE clm.whatsapp_contact_id IS NOT NULL OR clm.phone_number IS NOT NULL) AS whatsapp_count,
        COUNT(clm.id) FILTER (WHERE clm.messenger_contact_id IS NOT NULL) AS messenger_count,
        COUNT(clm.id) FILTER (WHERE clm.instagram_contact_id IS NOT NULL) AS instagram_count,
        COUNT(clm.id) FILTER (WHERE clm.telegram_contact_id IS NOT NULL) AS telegram_count,
        COUNT(clm.id) FILTER (WHERE clm.email IS NOT NULL) AS email_count,
        COUNT(clm.id) FILTER (WHERE clm.phone_number IS NOT NULL) AS phone_count
    FROM template.contact_lists cl
    LEFT JOIN template.contact_list_members clm
        ON clm.list_id = cl.id AND clm.is_subscribed = true
    WHERE (p_include_inactive OR cl.is_active = true)
    GROUP BY cl.id
    ORDER BY cl.created_at DESC;
END;
$body$;

-- Update template.start_broadcast with platform filtering + 0-recipient check
CREATE OR REPLACE FUNCTION template.start_broadcast(p_broadcast_id uuid)
RETURNS TABLE(success boolean, message text, recipient_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
    v_broadcast RECORD;
    v_count INTEGER := 0;
    v_channels jsonb;
BEGIN
    SELECT * INTO v_broadcast
    FROM template.broadcasts
    WHERE id = p_broadcast_id;

    IF v_broadcast IS NULL THEN
        RETURN QUERY SELECT false, 'Broadcast not found'::text, 0;
        RETURN;
    END IF;

    IF v_broadcast.status NOT IN ('draft', 'scheduled', 'paused') THEN
        RETURN QUERY SELECT false, ('Cannot start broadcast with status: ' || v_broadcast.status)::text, 0;
        RETURN;
    END IF;

    v_channels := v_broadcast.channels;

    IF v_broadcast.status != 'paused' THEN
        DELETE FROM template.broadcast_recipients WHERE broadcast_id = p_broadcast_id;

        IF v_broadcast.list_id IS NOT NULL THEN
            INSERT INTO template.broadcast_recipients (
                broadcast_id, user_id, phone_number, email, display_name,
                whatsapp_contact_id, messenger_contact_id, instagram_contact_id, telegram_contact_id
            )
            SELECT
                p_broadcast_id, clm.user_id, clm.phone_number, clm.email, clm.display_name,
                clm.whatsapp_contact_id, clm.messenger_contact_id,
                clm.instagram_contact_id, clm.telegram_contact_id
            FROM template.contact_list_members clm
            WHERE clm.list_id = v_broadcast.list_id
            AND clm.is_subscribed = true
            AND (
                (v_channels ? 'whatsapp' AND clm.phone_number IS NOT NULL)
                OR (v_channels ? 'messenger' AND clm.messenger_contact_id IS NOT NULL)
                OR (v_channels ? 'instagram' AND clm.instagram_contact_id IS NOT NULL)
                OR (v_channels ? 'telegram' AND clm.telegram_contact_id IS NOT NULL)
                OR (v_channels ? 'email' AND clm.email IS NOT NULL)
            );

            GET DIAGNOSTICS v_count = ROW_COUNT;
        END IF;

        IF v_count = 0 THEN
            RETURN QUERY SELECT false, 'لا يوجد مستلمون مشتركون في القائمة المحددة'::text, 0;
            RETURN;
        END IF;

        UPDATE template.broadcasts
        SET total_recipients = v_count
        WHERE id = p_broadcast_id;
    ELSE
        SELECT COUNT(*) INTO v_count
        FROM template.broadcast_recipients
        WHERE broadcast_id = p_broadcast_id AND status = 'pending';

        IF v_count = 0 THEN
            RETURN QUERY SELECT false, 'لا يوجد مستلمون معلقون لاستئناف الإرسال'::text, 0;
            RETURN;
        END IF;
    END IF;

    UPDATE template.broadcasts
    SET
        status = 'sending',
        started_at = COALESCE(started_at, now()),
        paused_at = NULL,
        updated_at = now()
    WHERE id = p_broadcast_id;

    RETURN QUERY SELECT true, 'Broadcast started'::text, v_count;
END;
$body$;

-- =====================================================
-- 3. Add message_template_language column to broadcasts
--    Caches the resolved template language at creation time
--    so broadcast-sender doesn't need per-send DB lookups.
-- =====================================================

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT t.schema_name AS sn
        FROM public.tenants t
        WHERE t.schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        -- Add column if not exists
        EXECUTE format($col$
            DO $inner$ BEGIN
                ALTER TABLE %I.broadcasts
                    ADD COLUMN IF NOT EXISTS message_template_language varchar(10) DEFAULT NULL;
            EXCEPTION WHEN duplicate_column THEN NULL;
            END $inner$;
        $col$, r.sn);

        -- Drop old create_broadcast signature (18 params, without p_message_template_language)
        EXECUTE format(
            'DROP FUNCTION IF EXISTS %I.create_broadcast(text,text,jsonb,uuid,text,jsonb,text,text,jsonb,text,timestamptz,text,integer,boolean,time,time,text,uuid)',
            r.sn
        );

        -- Update create_broadcast to accept template language (now 19 params)
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.create_broadcast(
                p_name text,
                p_message_text text,
                p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
                p_list_id uuid DEFAULT NULL,
                p_audience_type text DEFAULT 'list',
                p_audience_filter jsonb DEFAULT '{}'::jsonb,
                p_subject text DEFAULT NULL,
                p_message_template_id text DEFAULT NULL,
                p_message_template_params jsonb DEFAULT '[]'::jsonb,
                p_schedule_type text DEFAULT 'immediate',
                p_scheduled_at timestamp with time zone DEFAULT NULL,
                p_timezone text DEFAULT 'Asia/Riyadh',
                p_messages_per_second integer DEFAULT 10,
                p_respect_quiet_hours boolean DEFAULT true,
                p_quiet_start_time time DEFAULT '21:00',
                p_quiet_end_time time DEFAULT '08:00',
                p_description text DEFAULT NULL,
                p_created_by uuid DEFAULT NULL,
                p_message_template_language text DEFAULT NULL
            )
            RETURNS uuid
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            DECLARE
                v_broadcast_id UUID;
            BEGIN
                INSERT INTO %I.broadcasts (
                    name, description, list_id, audience_type, audience_filter,
                    subject, message_text, message_template_id, message_template_params,
                    message_template_language,
                    channels, schedule_type, scheduled_at, timezone,
                    messages_per_second, respect_quiet_hours, quiet_start_time, quiet_end_time,
                    status, created_by
                ) VALUES (
                    p_name, p_description, p_list_id, p_audience_type, p_audience_filter,
                    p_subject, p_message_text, p_message_template_id, p_message_template_params,
                    p_message_template_language,
                    p_channels, p_schedule_type, p_scheduled_at, p_timezone,
                    p_messages_per_second, p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time,
                    CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
                    p_created_by
                )
                RETURNING id INTO v_broadcast_id;

                RETURN v_broadcast_id;
            END;
            $body$;
        $fn$, r.sn, r.sn);

    END LOOP;
END;
$$;

-- Template schema: add column
DO $$ BEGIN
    ALTER TABLE template.broadcasts
        ADD COLUMN IF NOT EXISTS message_template_language varchar(10) DEFAULT NULL;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

-- Drop old template.create_broadcast (18 params, without p_message_template_language)
DROP FUNCTION IF EXISTS template.create_broadcast(text,text,jsonb,uuid,text,jsonb,text,text,jsonb,text,timestamptz,text,integer,boolean,time,time,text,uuid);

-- Template schema: update create_broadcast (now 19 params)
CREATE OR REPLACE FUNCTION template.create_broadcast(
    p_name text,
    p_message_text text,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_list_id uuid DEFAULT NULL,
    p_audience_type text DEFAULT 'list',
    p_audience_filter jsonb DEFAULT '{}'::jsonb,
    p_subject text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamp with time zone DEFAULT NULL,
    p_timezone text DEFAULT 'Asia/Riyadh',
    p_messages_per_second integer DEFAULT 10,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_description text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
    v_broadcast_id UUID;
BEGIN
    INSERT INTO template.broadcasts (
        name, description, list_id, audience_type, audience_filter,
        subject, message_text, message_template_id, message_template_params,
        message_template_language,
        channels, schedule_type, scheduled_at, timezone,
        messages_per_second, respect_quiet_hours, quiet_start_time, quiet_end_time,
        status, created_by
    ) VALUES (
        p_name, p_description, p_list_id, p_audience_type, p_audience_filter,
        p_subject, p_message_text, p_message_template_id, p_message_template_params,
        p_message_template_language,
        p_channels, p_schedule_type, p_scheduled_at, p_timezone,
        p_messages_per_second, p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time,
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$body$;

-- Drop old public.create_broadcast (19 params, without p_message_template_language)
DROP FUNCTION IF EXISTS public.create_broadcast(uuid,text,text,jsonb,uuid,text,jsonb,text,text,jsonb,text,timestamptz,text,integer,boolean,time,time,text,uuid);

-- Update public wrapper for create_broadcast (now 20 params)
CREATE OR REPLACE FUNCTION public.create_broadcast(
    p_tenant_id uuid,
    p_name text,
    p_message_text text,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_list_id uuid DEFAULT NULL,
    p_audience_type text DEFAULT 'list',
    p_audience_filter jsonb DEFAULT '{}'::jsonb,
    p_subject text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamp with time zone DEFAULT NULL,
    p_timezone text DEFAULT 'Asia/Riyadh',
    p_messages_per_second integer DEFAULT 10,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_description text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result UUID;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    EXECUTE format(
        'SELECT %I.create_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)',
        v_schema
    ) INTO v_result
    USING p_name, p_message_text, p_channels, p_list_id, p_audience_type,
          p_audience_filter, p_subject, p_message_template_id, p_message_template_params,
          p_schedule_type, p_scheduled_at, p_timezone, p_messages_per_second,
          p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time,
          p_description, p_created_by, p_message_template_language;

    RETURN v_result;
END;
$function$;

DO $$ BEGIN RAISE NOTICE '✅ Broadcast channel validation & contact list availability migration complete'; END $$;
