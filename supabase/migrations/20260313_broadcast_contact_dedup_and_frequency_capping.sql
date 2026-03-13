-- =====================================================
-- BROADCAST CONTACT DEDUP & FREQUENCY CAPPING
-- =====================================================
-- 
-- Purpose:
--   1. Fix sync_contacts_to_list to merge platform IDs on conflict
--      instead of silently skipping duplicates
--   2. Fix template.import_selected_social_contacts to merge like the
--      public wrapper already does
--   3. Add broadcast_contact_history table for frequency capping
--   4. Add chat_storage_failed flag to broadcast_recipients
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
        -- 1. Fix sync_contacts_to_list: merge on conflict
        --    MUST DROP old function first because return type changes (3→4 cols)
        -- =================================================
        EXECUTE format(
            'DROP FUNCTION IF EXISTS %I.sync_contacts_to_list(uuid,text,integer,timestamptz,text)',
            schema_name
        );

        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.sync_contacts_to_list(
                p_list_id uuid,
                p_platform text DEFAULT NULL,
                p_min_messages integer DEFAULT 1,
                p_active_since timestamptz DEFAULT NULL,
                p_auth_status text DEFAULT NULL
            )
            RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            DECLARE
                v_added INTEGER := 0;
                v_skipped INTEGER := 0;
                v_merged INTEGER := 0;
                v_total INTEGER;
                v_contact RECORD;
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM %I.contact_lists WHERE id = p_list_id) THEN
                    RAISE EXCEPTION 'Contact list not found: %%', p_list_id;
                END IF;

                FOR v_contact IN
                    SELECT
                        sc.platform,
                        sc.contact_id,
                        sc.display_name,
                        sc.phone,
                        sc.email,
                        sc.user_id
                    FROM %I.social_contacts sc
                    WHERE
                        (p_platform IS NULL OR sc.platform = p_platform)
                        AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
                        AND (p_active_since IS NULL OR sc.last_message_at >= p_active_since)
                        AND (p_auth_status IS NULL OR sc.auth_status = p_auth_status)
                LOOP
                    BEGIN
                        INSERT INTO %I.contact_list_members (
                            list_id, user_id, phone_number, email, display_name,
                            whatsapp_contact_id, messenger_contact_id,
                            instagram_contact_id, telegram_contact_id,
                            tiktok_contact_id, source_platform
                        ) VALUES (
                            p_list_id, v_contact.user_id, v_contact.phone, v_contact.email,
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
                        -- Duplicate by phone/email/user_id — merge platform ID into existing member
                        BEGIN
                            UPDATE %I.contact_list_members
                            SET
                                whatsapp_contact_id = CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE whatsapp_contact_id END,
                                messenger_contact_id = CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE messenger_contact_id END,
                                instagram_contact_id = CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE instagram_contact_id END,
                                telegram_contact_id = CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE telegram_contact_id END,
                                tiktok_contact_id = CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE tiktok_contact_id END,
                                display_name = COALESCE(display_name, v_contact.display_name),
                                email = COALESCE(email, v_contact.email),
                                phone_number = COALESCE(phone_number, v_contact.phone),
                                user_id = COALESCE(user_id, v_contact.user_id)
                            WHERE list_id = p_list_id
                            AND (
                                (phone_number IS NOT NULL AND phone_number = v_contact.phone) OR
                                (email IS NOT NULL AND email = v_contact.email) OR
                                (user_id IS NOT NULL AND user_id = v_contact.user_id)
                            );
                            v_merged := v_merged + 1;
                        EXCEPTION WHEN OTHERS THEN
                            v_skipped := v_skipped + 1;
                        END;
                    END;
                END LOOP;

                SELECT COUNT(*) INTO v_total
                FROM %I.contact_list_members
                WHERE list_id = p_list_id AND is_subscribed = true;

                UPDATE %I.contact_lists
                SET contact_count = v_total, last_sync_at = now(), updated_at = now()
                WHERE id = p_list_id;

                RETURN QUERY SELECT v_added, v_skipped, v_merged, v_total;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

        -- =================================================
        -- 2. Fix import_selected_social_contacts: merge on conflict
        --    MUST DROP old function first because return type changes (3→4 cols)
        -- =================================================
        EXECUTE format(
            'DROP FUNCTION IF EXISTS %I.import_selected_social_contacts(uuid,jsonb)',
            schema_name
        );

        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.import_selected_social_contacts(
                p_list_id uuid,
                p_contacts jsonb
            )
            RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            DECLARE
                v_added INTEGER := 0;
                v_skipped INTEGER := 0;
                v_merged INTEGER := 0;
                v_total INTEGER;
                v_item RECORD;
                v_contact RECORD;
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM %I.contact_lists WHERE id = p_list_id) THEN
                    RAISE EXCEPTION 'Contact list not found: %%', p_list_id;
                END IF;

                FOR v_item IN SELECT * FROM jsonb_to_recordset(p_contacts) AS x(platform text, contact_id text)
                LOOP
                    SELECT sc.platform, sc.contact_id, sc.display_name, sc.phone, sc.email, sc.user_id
                    INTO v_contact
                    FROM %I.social_contacts sc
                    WHERE sc.platform = v_item.platform AND sc.contact_id::text = v_item.contact_id;

                    IF v_contact IS NOT NULL THEN
                        BEGIN
                            INSERT INTO %I.contact_list_members (
                                list_id, user_id, phone_number, email, display_name,
                                whatsapp_contact_id, messenger_contact_id, instagram_contact_id,
                                telegram_contact_id, tiktok_contact_id, source_platform
                            ) VALUES (
                                p_list_id, v_contact.user_id, v_contact.phone, v_contact.email,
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
                            -- Merge platform ID into existing member
                            BEGIN
                                UPDATE %I.contact_list_members
                                SET
                                    whatsapp_contact_id = CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE whatsapp_contact_id END,
                                    messenger_contact_id = CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE messenger_contact_id END,
                                    instagram_contact_id = CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE instagram_contact_id END,
                                    telegram_contact_id = CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE telegram_contact_id END,
                                    tiktok_contact_id = CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE tiktok_contact_id END,
                                    display_name = COALESCE(display_name, v_contact.display_name),
                                    email = COALESCE(email, v_contact.email),
                                    phone_number = COALESCE(phone_number, v_contact.phone),
                                    user_id = COALESCE(user_id, v_contact.user_id)
                                WHERE list_id = p_list_id
                                AND (
                                    (phone_number IS NOT NULL AND phone_number = v_contact.phone) OR
                                    (email IS NOT NULL AND email = v_contact.email) OR
                                    (user_id IS NOT NULL AND user_id = v_contact.user_id)
                                );
                                v_merged := v_merged + 1;
                            EXCEPTION WHEN OTHERS THEN
                                v_skipped := v_skipped + 1;
                            END;
                        END;
                    ELSE
                        v_skipped := v_skipped + 1;
                    END IF;
                END LOOP;

                SELECT COUNT(*) INTO v_total FROM %I.contact_list_members
                WHERE list_id = p_list_id AND is_subscribed = true;

                UPDATE %I.contact_lists
                SET contact_count = v_total, last_sync_at = now(), updated_at = now()
                WHERE id = p_list_id;

                RETURN QUERY SELECT v_added, v_skipped, v_merged, v_total;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

        -- =================================================
        -- 3. Broadcast contact history table for frequency capping
        -- =================================================
        EXECUTE format($fn$
            CREATE TABLE IF NOT EXISTS %I.broadcast_contact_history (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                contact_identifier text NOT NULL,
                broadcast_id uuid REFERENCES %I.broadcasts(id) ON DELETE SET NULL,
                channel text NOT NULL,
                sent_at timestamptz DEFAULT now()
            );
            CREATE INDEX IF NOT EXISTS idx_broadcast_contact_history_lookup
                ON %I.broadcast_contact_history(contact_identifier, sent_at DESC);
            CREATE INDEX IF NOT EXISTS idx_broadcast_contact_history_broadcast
                ON %I.broadcast_contact_history(broadcast_id);
        $fn$, schema_name, schema_name, schema_name, schema_name);

        -- =================================================
        -- 4. Add chat_storage_failed flag to broadcast_recipients
        -- =================================================
        EXECUTE format($fn$
            DO $inner$ BEGIN
                ALTER TABLE %I.broadcast_recipients
                    ADD COLUMN IF NOT EXISTS chat_storage_failed boolean DEFAULT false;
            EXCEPTION WHEN duplicate_column THEN NULL;
            END $inner$;
        $fn$, schema_name);

        -- =================================================
        -- 5. RPC: Record broadcast sends for frequency capping
        -- =================================================
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.record_broadcast_send(
                p_broadcast_id uuid,
                p_contact_identifier text,
                p_channel text
            )
            RETURNS void
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            BEGIN
                INSERT INTO %I.broadcast_contact_history (
                    broadcast_id, contact_identifier, channel
                ) VALUES (
                    p_broadcast_id, p_contact_identifier, p_channel
                );
            END;
            $body$;
        $fn$, schema_name, schema_name);

        -- =================================================
        -- 6. RPC: Check if contact was recently contacted
        -- =================================================
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.check_contact_frequency(
                p_contact_identifier text,
                p_within_days integer DEFAULT 7
            )
            RETURNS TABLE(
                last_sent_at timestamptz,
                send_count bigint,
                broadcasts_list text[]
            )
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $body$
            BEGIN
                RETURN QUERY
                SELECT
                    MAX(bch.sent_at) AS last_sent_at,
                    COUNT(*) AS send_count,
                    ARRAY_AGG(DISTINCT b.name ORDER BY b.name) FILTER (WHERE b.name IS NOT NULL) AS broadcasts_list
                FROM %I.broadcast_contact_history bch
                LEFT JOIN %I.broadcasts b ON b.id = bch.broadcast_id
                WHERE bch.contact_identifier = p_contact_identifier
                AND bch.sent_at >= NOW() - (p_within_days || ' days')::interval;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name);

        -- =================================================
        -- 7. RPC: Get recipients excluding recently contacted
        -- =================================================
        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.get_broadcast_recipients_with_frequency_filter(
                p_broadcast_id uuid,
                p_exclude_within_days integer DEFAULT NULL,
                p_batch_size integer DEFAULT 50
            )
            RETURNS TABLE(
                id uuid,
                user_id uuid,
                phone_number varchar,
                email varchar,
                display_name varchar,
                whatsapp_contact_id uuid,
                messenger_contact_id uuid,
                instagram_contact_id uuid,
                telegram_contact_id uuid
            )
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
            BEGIN
                IF p_exclude_within_days IS NULL THEN
                    -- No frequency filter — use standard batch
                    RETURN QUERY
                    WITH batch AS (
                        SELECT br.id
                        FROM %I.broadcast_recipients br
                        WHERE br.broadcast_id = p_broadcast_id
                        AND br.status = 'pending'
                        ORDER BY br.created_at
                        LIMIT p_batch_size
                        FOR UPDATE SKIP LOCKED
                    )
                    UPDATE %I.broadcast_recipients br
                    SET status = 'queued'
                    FROM batch
                    WHERE br.id = batch.id
                    RETURNING
                        br.id, br.user_id, br.phone_number, br.email, br.display_name,
                        br.whatsapp_contact_id, br.messenger_contact_id,
                        br.instagram_contact_id, br.telegram_contact_id;
                ELSE
                    -- With frequency filter — skip recently contacted
                    RETURN QUERY
                    WITH batch AS (
                        SELECT br.id
                        FROM %I.broadcast_recipients br
                        WHERE br.broadcast_id = p_broadcast_id
                        AND br.status = 'pending'
                        AND NOT EXISTS (
                            SELECT 1 FROM %I.broadcast_contact_history bch
                            WHERE bch.contact_identifier = COALESCE(br.phone_number, br.email)
                            AND bch.sent_at >= NOW() - (p_exclude_within_days || ' days')::interval
                        )
                        ORDER BY br.created_at
                        LIMIT p_batch_size
                        FOR UPDATE SKIP LOCKED
                    )
                    UPDATE %I.broadcast_recipients br
                    SET status = 'queued'
                    FROM batch
                    WHERE br.id = batch.id
                    RETURNING
                        br.id, br.user_id, br.phone_number, br.email, br.display_name,
                        br.whatsapp_contact_id, br.messenger_contact_id,
                        br.instagram_contact_id, br.telegram_contact_id;
                END IF;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

        RAISE NOTICE 'Applied contact dedup & frequency capping to schema: %', schema_name;

    END LOOP;
END;
$$;

-- =====================================================
-- TEMPLATE SCHEMA UPDATES
-- =====================================================

-- Drop old template functions (return type changes from 3→4 cols, cannot use CREATE OR REPLACE)
DROP FUNCTION IF EXISTS template.sync_contacts_to_list(uuid,text,integer,timestamptz,text);

-- Template: sync_contacts_to_list with merge
CREATE OR REPLACE FUNCTION template.sync_contacts_to_list(
    p_list_id uuid,
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 1,
    p_active_since timestamptz DEFAULT NULL,
    p_auth_status text DEFAULT NULL
)
RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_merged INTEGER := 0;
    v_total INTEGER;
    v_contact RECORD;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM template.contact_lists WHERE id = p_list_id) THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    FOR v_contact IN
        SELECT sc.platform, sc.contact_id, sc.display_name, sc.phone, sc.email, sc.user_id
        FROM template.social_contacts sc
        WHERE (p_platform IS NULL OR sc.platform = p_platform)
        AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
        AND (p_active_since IS NULL OR sc.last_message_at >= p_active_since)
        AND (p_auth_status IS NULL OR sc.auth_status = p_auth_status)
    LOOP
        BEGIN
            INSERT INTO template.contact_list_members (
                list_id, user_id, phone_number, email, display_name,
                whatsapp_contact_id, messenger_contact_id,
                instagram_contact_id, telegram_contact_id,
                tiktok_contact_id, source_platform
            ) VALUES (
                p_list_id, v_contact.user_id, v_contact.phone, v_contact.email,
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
            BEGIN
                UPDATE template.contact_list_members
                SET
                    whatsapp_contact_id = CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE whatsapp_contact_id END,
                    messenger_contact_id = CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE messenger_contact_id END,
                    instagram_contact_id = CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE instagram_contact_id END,
                    telegram_contact_id = CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE telegram_contact_id END,
                    tiktok_contact_id = CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE tiktok_contact_id END,
                    display_name = COALESCE(display_name, v_contact.display_name),
                    email = COALESCE(email, v_contact.email),
                    phone_number = COALESCE(phone_number, v_contact.phone),
                    user_id = COALESCE(user_id, v_contact.user_id)
                WHERE list_id = p_list_id
                AND (
                    (phone_number IS NOT NULL AND phone_number = v_contact.phone) OR
                    (email IS NOT NULL AND email = v_contact.email) OR
                    (user_id IS NOT NULL AND user_id = v_contact.user_id)
                );
                v_merged := v_merged + 1;
            EXCEPTION WHEN OTHERS THEN
                v_skipped := v_skipped + 1;
            END;
        END;
    END LOOP;

    SELECT COUNT(*) INTO v_total FROM template.contact_list_members
    WHERE list_id = p_list_id AND is_subscribed = true;

    UPDATE template.contact_lists
    SET contact_count = v_total, last_sync_at = now(), updated_at = now()
    WHERE id = p_list_id;

    RETURN QUERY SELECT v_added, v_skipped, v_merged, v_total;
END;
$body$;

DROP FUNCTION IF EXISTS template.import_selected_social_contacts(uuid,jsonb);

-- Template: import_selected_social_contacts with merge
CREATE OR REPLACE FUNCTION template.import_selected_social_contacts(
    p_list_id uuid,
    p_contacts jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_merged INTEGER := 0;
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
                    p_list_id, v_contact.user_id, v_contact.phone, v_contact.email,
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
                BEGIN
                    UPDATE template.contact_list_members
                    SET
                        whatsapp_contact_id = CASE WHEN v_contact.platform = 'whatsapp' THEN v_contact.contact_id ELSE whatsapp_contact_id END,
                        messenger_contact_id = CASE WHEN v_contact.platform = 'messenger' THEN v_contact.contact_id ELSE messenger_contact_id END,
                        instagram_contact_id = CASE WHEN v_contact.platform = 'instagram' THEN v_contact.contact_id ELSE instagram_contact_id END,
                        telegram_contact_id = CASE WHEN v_contact.platform = 'telegram' THEN v_contact.contact_id ELSE telegram_contact_id END,
                        tiktok_contact_id = CASE WHEN v_contact.platform = 'tiktok' THEN v_contact.contact_id ELSE tiktok_contact_id END,
                        display_name = COALESCE(display_name, v_contact.display_name),
                        email = COALESCE(email, v_contact.email),
                        phone_number = COALESCE(phone_number, v_contact.phone),
                        user_id = COALESCE(user_id, v_contact.user_id)
                    WHERE list_id = p_list_id
                    AND (
                        (phone_number IS NOT NULL AND phone_number = v_contact.phone) OR
                        (email IS NOT NULL AND email = v_contact.email) OR
                        (user_id IS NOT NULL AND user_id = v_contact.user_id)
                    );
                    v_merged := v_merged + 1;
                EXCEPTION WHEN OTHERS THEN
                    v_skipped := v_skipped + 1;
                END;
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

    RETURN QUERY SELECT v_added, v_skipped, v_merged, v_total;
END;
$body$;

-- Template: broadcast_contact_history table
CREATE TABLE IF NOT EXISTS template.broadcast_contact_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_identifier text NOT NULL,
    broadcast_id uuid REFERENCES template.broadcasts(id) ON DELETE SET NULL,
    channel text NOT NULL,
    sent_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_broadcast_contact_history_lookup
    ON template.broadcast_contact_history(contact_identifier, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_broadcast_contact_history_broadcast
    ON template.broadcast_contact_history(broadcast_id);

-- Template: chat_storage_failed flag
DO $$ BEGIN
    ALTER TABLE template.broadcast_recipients
        ADD COLUMN IF NOT EXISTS chat_storage_failed boolean DEFAULT false;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

-- Template: record_broadcast_send
CREATE OR REPLACE FUNCTION template.record_broadcast_send(
    p_broadcast_id uuid,
    p_contact_identifier text,
    p_channel text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
BEGIN
    INSERT INTO template.broadcast_contact_history (
        broadcast_id, contact_identifier, channel
    ) VALUES (
        p_broadcast_id, p_contact_identifier, p_channel
    );
END;
$body$;

-- Template: check_contact_frequency
CREATE OR REPLACE FUNCTION template.check_contact_frequency(
    p_contact_identifier text,
    p_within_days integer DEFAULT 7
)
RETURNS TABLE(
    last_sent_at timestamptz,
    send_count bigint,
    broadcasts_list text[]
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $body$
BEGIN
    RETURN QUERY
    SELECT
        MAX(bch.sent_at) AS last_sent_at,
        COUNT(*) AS send_count,
        ARRAY_AGG(DISTINCT b.name ORDER BY b.name) FILTER (WHERE b.name IS NOT NULL) AS broadcasts_list
    FROM template.broadcast_contact_history bch
    LEFT JOIN template.broadcasts b ON b.id = bch.broadcast_id
    WHERE bch.contact_identifier = p_contact_identifier
    AND bch.sent_at >= NOW() - (p_within_days || ' days')::interval;
END;
$body$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPERS
-- =====================================================

-- CRITICAL: Must DROP old public functions because return type changes (3→4 cols)
DROP FUNCTION IF EXISTS public.sync_contacts_to_list(uuid,uuid,text,integer,timestamptz,text);
DROP FUNCTION IF EXISTS public.import_selected_social_contacts(uuid,uuid,jsonb);

-- Recreate public.sync_contacts_to_list with new 4-column return type
CREATE OR REPLACE FUNCTION public.sync_contacts_to_list(
    p_tenant_id uuid,
    p_list_id uuid,
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 1,
    p_active_since timestamptz DEFAULT NULL,
    p_auth_status text DEFAULT NULL
)
RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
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

GRANT EXECUTE ON FUNCTION public.sync_contacts_to_list(uuid, uuid, text, integer, timestamptz, text) TO authenticated, service_role;

-- CRITICAL: Update public.import_selected_social_contacts
-- The public wrapper has its own full implementation with debug_log.
-- We preserve the existing merge logic but update return type to include merged_count.
-- NOTE: We keep the public wrapper's OWN implementation (it already has merge logic)
-- but change return type from (added, skipped, total) to (added, skipped, merged, total).
CREATE OR REPLACE FUNCTION public.import_selected_social_contacts(
    p_tenant_id uuid,
    p_list_id uuid,
    p_contacts jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer, merged_count integer, total_in_list integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_merged INTEGER := 0;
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

        IF v_contact IS NULL THEN
            v_skipped := v_skipped + 1;
        ELSE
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
                    -- Conflict on phone/email/user_id — merge platform ID into existing member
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
                        v_merged := v_merged + 1;
                    EXCEPTION WHEN OTHERS THEN
                        v_skipped := v_skipped + 1;
                    END;
                WHEN OTHERS THEN
                    v_skipped := v_skipped + 1;
                END;
            END IF;
        END IF;
    END LOOP;

    EXECUTE format('SELECT COUNT(*) FROM %I.contact_list_members WHERE list_id = $1 AND is_subscribed = true', v_schema)
        INTO v_total USING p_list_id;

    EXECUTE format('UPDATE %I.contact_lists SET contact_count = $1, last_sync_at = now(), updated_at = now() WHERE id = $2', v_schema)
        USING v_total, p_list_id;

    RETURN QUERY SELECT v_added, v_skipped, v_merged, v_total;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.import_selected_social_contacts(uuid, uuid, jsonb) TO authenticated, service_role;

-- Public wrapper: record_broadcast_send
CREATE OR REPLACE FUNCTION public.record_broadcast_send(
    p_tenant_id uuid,
    p_broadcast_id uuid,
    p_contact_identifier text,
    p_channel text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id AND t.status = 'active';
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    EXECUTE format('SELECT %I.record_broadcast_send($1, $2, $3)', v_schema)
    USING p_broadcast_id, p_contact_identifier, p_channel;
END;
$function$;

-- Public wrapper: check_contact_frequency
CREATE OR REPLACE FUNCTION public.check_contact_frequency(
    p_tenant_id uuid,
    p_contact_identifier text,
    p_within_days integer DEFAULT 7
)
RETURNS TABLE(last_sent_at timestamptz, send_count bigint, broadcasts_list text[])
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id AND t.status = 'active';
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;

    RETURN QUERY EXECUTE format('SELECT * FROM %I.check_contact_frequency($1, $2)', v_schema)
    USING p_contact_identifier, p_within_days;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.record_broadcast_send(uuid, uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_contact_frequency(uuid, text, integer) TO authenticated, service_role;

DO $$ BEGIN RAISE NOTICE '✅ Contact dedup merge & frequency capping migration complete'; END $$;
