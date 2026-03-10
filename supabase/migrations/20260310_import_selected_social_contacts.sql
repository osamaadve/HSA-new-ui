-- Migration: Fix contact list management and broadcast platform filtering
-- Date: 2026-03-10
-- 
-- Fixes:
-- 1. import_selected_social_contacts - NEW function to import only selected contacts
-- 2. remove_list_members - fix deletion not working (direct SQL in public wrapper)
-- 3. start_broadcast - filter recipients by selected channels/platforms
--
-- Pattern: Public wrappers do work directly with dynamic SQL for reliability
-- (tenant schema functions may have hardcoded template references)

-- =====================================================
-- 1. IMPORT SELECTED SOCIAL CONTACTS (NEW)
-- =====================================================

-- Template function (for reference/future tenant provisioning)
CREATE OR REPLACE FUNCTION template.import_selected_social_contacts(
    p_list_id uuid,
    p_contacts jsonb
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

-- Public wrapper (does work directly for reliability)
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

    -- Verify list exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.contact_lists WHERE id = $1)', v_schema) 
        INTO v_exists USING p_list_id;
    IF NOT v_exists THEN
        RAISE EXCEPTION 'Contact list not found: %', p_list_id;
    END IF;

    -- Iterate through selected contacts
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
                        -- Try to update existing member to add this platform contact ID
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

GRANT EXECUTE ON FUNCTION public.import_selected_social_contacts(uuid, uuid, jsonb) TO authenticated, service_role;

-- =====================================================
-- 2. FIX REMOVE_LIST_MEMBERS (direct SQL for reliability)
-- =====================================================

CREATE OR REPLACE FUNCTION public.remove_list_members(
    p_tenant_id uuid,
    p_list_id uuid,
    p_member_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_deleted INTEGER;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    -- Delete members directly using dynamic SQL
    EXECUTE format('
        DELETE FROM %I.contact_list_members
        WHERE list_id = $1 AND id = ANY($2)
    ', v_schema) USING p_list_id, p_member_ids;
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    
    -- Update cached contact count
    EXECUTE format('
        UPDATE %I.contact_lists
        SET contact_count = (
            SELECT COUNT(*) FROM %I.contact_list_members
            WHERE list_id = $1 AND is_subscribed = true
        ), updated_at = now()
        WHERE id = $1
    ', v_schema, v_schema) USING p_list_id;
    
    RETURN COALESCE(v_deleted, 0);
END;
$function$;

-- =====================================================
-- 3. FIX START_BROADCAST - FILTER BY PLATFORM
-- =====================================================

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
    
    -- Get broadcast details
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
    
    -- Only populate recipients if not resuming
    IF v_broadcast.status != 'paused' THEN
        -- Clear any existing recipients
        EXECUTE format('DELETE FROM %I.broadcast_recipients WHERE broadcast_id = $1', v_schema) 
            USING p_broadcast_id;
        
        -- Populate recipients from contact list with platform filtering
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
                    -- Filter: contact must have required field for at least one selected channel
                    ($3 ? ''whatsapp'' AND clm.phone_number IS NOT NULL)
                    OR ($3 ? ''messenger'' AND clm.messenger_contact_id IS NOT NULL)
                    OR ($3 ? ''instagram'' AND clm.instagram_contact_id IS NOT NULL)
                    OR ($3 ? ''telegram'' AND clm.telegram_contact_id IS NOT NULL)
                    OR ($3 ? ''email'' AND clm.email IS NOT NULL)
                )
            ', v_schema, v_schema) USING p_broadcast_id, v_broadcast.list_id, v_channels;
            
            GET DIAGNOSTICS v_count = ROW_COUNT;
        END IF;
        
        -- Update total recipients count
        EXECUTE format('UPDATE %I.broadcasts SET total_recipients = $1 WHERE id = $2', v_schema) 
            USING v_count, p_broadcast_id;
    ELSE
        -- Resuming: count remaining pending
        EXECUTE format('
            SELECT COUNT(*) FROM %I.broadcast_recipients
            WHERE broadcast_id = $1 AND status = ''pending''
        ', v_schema) INTO v_count USING p_broadcast_id;
    END IF;
    
    -- Set broadcast to sending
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
