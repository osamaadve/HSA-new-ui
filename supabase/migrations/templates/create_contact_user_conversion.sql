-- =====================================================
-- CONTACT → USER CONVERSION - RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for converting social media contacts
-- into authenticated system users. The conversion creates records in
-- tenant.users and links back to the platform contact.
--
-- Migration B of the Social Contacts & Broadcast Integration Plan.
--
-- NOTE: The auth.users record and public.user_tenant_mapping record
-- are created by the convert-contact-to-user edge function (not SQL),
-- since they require the Supabase Admin API. The edge function calls
-- these RPCs AFTER creating the auth account + mapping.
--
-- Dependencies:
--   - template.users table
--   - template.*_contacts tables (whatsapp, messenger, instagram, telegram, tiktok)
--   - public.user_tenant_mapping table
--   - create_social_contacts_integration.sql (social_contacts view)
--
-- Flow (orchestrated by edge function):
--   1. Edge fn: supabase.auth.admin.createUser() → auth_user_id
--   2. Edge fn: INSERT public.user_tenant_mapping
--   3. This RPC: INSERT tenant.users + UPDATE *_contacts.user_id
--   4. Edge fn: optionally send welcome via *-send
-- =====================================================

-- =====================================================
-- 1. TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Function: Create tenant user from a social contact and link them
-- Called by the edge function AFTER auth.users + user_tenant_mapping are created
CREATE OR REPLACE FUNCTION template.create_user_from_contact(
    p_auth_user_id uuid,           -- from auth.users (created by edge function)
    p_platform text,               -- 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok'
    p_contact_id uuid,             -- platform contact ID
    p_email text,                  -- required
    p_full_name text DEFAULT NULL,
    p_district_id uuid DEFAULT NULL,
    p_created_by uuid DEFAULT NULL -- manager who initiated conversion
)
RETURNS TABLE(
    success boolean,
    user_id uuid,
    error_message text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_user_id UUID;
    v_contact_exists BOOLEAN;
    v_existing_user_id UUID;
    v_display_name TEXT;
BEGIN
    -- 1. Validate contact exists
    SELECT EXISTS(
        SELECT 1 FROM template.social_contacts sc
        WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id
    ) INTO v_contact_exists;

    IF NOT v_contact_exists THEN
        RETURN QUERY SELECT false, NULL::uuid, 'Contact not found'::text;
        RETURN;
    END IF;

    -- 2. Check if contact already has a user_id
    SELECT sc.user_id INTO v_existing_user_id
    FROM template.social_contacts sc
    WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id;

    IF v_existing_user_id IS NOT NULL THEN
        RETURN QUERY SELECT false, v_existing_user_id, 'Contact already linked to a user'::text;
        RETURN;
    END IF;

    -- 3. Check email isn't already used by another user in this tenant
    IF EXISTS (SELECT 1 FROM template.users u WHERE u.email = p_email) THEN
        -- Email exists — link to the existing user instead of creating a new one
        SELECT u.id INTO v_user_id FROM template.users u WHERE u.email = p_email;

        -- Link the contact to the existing user
        PERFORM template._link_contact_to_user(p_platform, p_contact_id, v_user_id);

        RETURN QUERY SELECT true, v_user_id, 'Linked to existing user with same email'::text;
        RETURN;
    END IF;

    -- 4. Get display name from contact if not provided
    IF p_full_name IS NULL THEN
        SELECT sc.display_name INTO v_display_name
        FROM template.social_contacts sc
        WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id;
        p_full_name := v_display_name;
    END IF;

    -- 5. Create tenant.users record
    INSERT INTO template.users (
        auth_user_id,
        email,
        full_name,
        role,
        district_id,
        is_active,
        created_at,
        updated_at
    ) VALUES (
        p_auth_user_id,
        p_email,
        COALESCE(p_full_name, p_email),
        'customer',
        p_district_id,
        true,
        now(),
        now()
    )
    RETURNING id INTO v_user_id;

    -- 6. Link the contact to the new user
    PERFORM template._link_contact_to_user(p_platform, p_contact_id, v_user_id);

    -- 7. Try to link other platform contacts with the same phone/email
    PERFORM template._cross_link_contacts(p_platform, p_contact_id, v_user_id, p_email);

    RETURN QUERY SELECT true, v_user_id, NULL::text;
END;
$function$;

-- Internal helper: Link a specific platform contact to a user
CREATE OR REPLACE FUNCTION template._link_contact_to_user(
    p_platform text,
    p_contact_id uuid,
    p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    CASE p_platform
        WHEN 'whatsapp' THEN
            UPDATE template.whatsapp_contacts
            SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
            WHERE id = p_contact_id;
        WHEN 'messenger' THEN
            UPDATE template.messenger_contacts
            SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
            WHERE id = p_contact_id;
        WHEN 'instagram' THEN
            UPDATE template.instagram_contacts
            SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
            WHERE id = p_contact_id;
        WHEN 'telegram' THEN
            UPDATE template.telegram_contacts
            SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
            WHERE id = p_contact_id;
        WHEN 'tiktok' THEN
            UPDATE template.tiktok_contacts
            SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
            WHERE id = p_contact_id;
        ELSE
            RAISE WARNING 'Unknown platform: %', p_platform;
    END CASE;
END;
$function$;

-- Internal helper: Try to cross-link contacts on other platforms by phone/email
CREATE OR REPLACE FUNCTION template._cross_link_contacts(
    p_source_platform text,
    p_source_contact_id uuid,
    p_user_id uuid,
    p_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_phone text;
BEGIN
    -- Get phone from source contact (if whatsapp)
    IF p_source_platform = 'whatsapp' THEN
        SELECT wc.phone_number::text INTO v_phone
        FROM template.whatsapp_contacts wc WHERE wc.id = p_source_contact_id;
    END IF;

    -- Try to match other contacts by pending_email matching the conversion email
    -- WhatsApp contacts with same phone (if we have a phone from another platform)
    IF p_source_platform != 'whatsapp' AND v_phone IS NOT NULL THEN
        UPDATE template.whatsapp_contacts
        SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
        WHERE user_id IS NULL AND phone_number = v_phone;
    END IF;

    -- Match messenger contacts by pending_email
    IF p_source_platform != 'messenger' THEN
        UPDATE template.messenger_contacts
        SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
        WHERE user_id IS NULL AND pending_email = p_email;
    END IF;

    -- Match instagram contacts by pending_email
    IF p_source_platform != 'instagram' THEN
        UPDATE template.instagram_contacts
        SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
        WHERE user_id IS NULL AND pending_email = p_email;
    END IF;

    -- Match telegram contacts by pending_email
    IF p_source_platform != 'telegram' THEN
        UPDATE template.telegram_contacts
        SET user_id = p_user_id, auth_status = 'authenticated', updated_at = now()
        WHERE user_id IS NULL AND pending_email = p_email;
    END IF;
END;
$function$;

-- Function: Link an existing contact to an existing user (manual linking by manager)
CREATE OR REPLACE FUNCTION template.link_contact_to_existing_user(
    p_platform text,
    p_contact_id uuid,
    p_user_id uuid
)
RETURNS TABLE(success boolean, error_message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_contact_exists BOOLEAN;
    v_user_exists BOOLEAN;
    v_current_user_id UUID;
BEGIN
    -- Validate contact exists
    SELECT EXISTS(
        SELECT 1 FROM template.social_contacts sc
        WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id
    ) INTO v_contact_exists;

    IF NOT v_contact_exists THEN
        RETURN QUERY SELECT false, 'Contact not found'::text;
        RETURN;
    END IF;

    -- Validate user exists
    SELECT EXISTS(
        SELECT 1 FROM template.users u WHERE u.id = p_user_id
    ) INTO v_user_exists;

    IF NOT v_user_exists THEN
        RETURN QUERY SELECT false, 'User not found'::text;
        RETURN;
    END IF;

    -- Check if already linked to a different user
    SELECT sc.user_id INTO v_current_user_id
    FROM template.social_contacts sc
    WHERE sc.platform = p_platform AND sc.contact_id = p_contact_id;

    IF v_current_user_id IS NOT NULL AND v_current_user_id != p_user_id THEN
        RETURN QUERY SELECT false, ('Contact already linked to user: ' || v_current_user_id::text)::text;
        RETURN;
    END IF;

    -- Link
    PERFORM template._link_contact_to_user(p_platform, p_contact_id, p_user_id);

    RETURN QUERY SELECT true, NULL::text;
END;
$function$;

-- Function: Get conversion candidates (contacts that could be converted)
CREATE OR REPLACE FUNCTION template.get_conversion_candidates(
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 3,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    platform text,
    contact_id uuid,
    platform_identifier text,
    display_name text,
    total_messages integer,
    total_sessions integer,
    last_message_at timestamptz,
    created_at timestamptz,
    has_pending_email boolean,
    pending_email text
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
        sc.total_messages,
        sc.total_sessions,
        sc.last_message_at,
        sc.created_at,
        -- Check if contact has a pending_email (from verification attempts)
        CASE sc.platform
            WHEN 'messenger' THEN EXISTS(SELECT 1 FROM template.messenger_contacts mc WHERE mc.id = sc.contact_id AND mc.pending_email IS NOT NULL)
            WHEN 'instagram' THEN EXISTS(SELECT 1 FROM template.instagram_contacts ic WHERE ic.id = sc.contact_id AND ic.pending_email IS NOT NULL)
            WHEN 'telegram' THEN EXISTS(SELECT 1 FROM template.telegram_contacts tc WHERE tc.id = sc.contact_id AND tc.pending_email IS NOT NULL)
            ELSE false
        END AS has_pending_email,
        CASE sc.platform
            WHEN 'messenger' THEN (SELECT mc.pending_email FROM template.messenger_contacts mc WHERE mc.id = sc.contact_id)
            WHEN 'instagram' THEN (SELECT ic.pending_email FROM template.instagram_contacts ic WHERE ic.id = sc.contact_id)
            WHEN 'telegram' THEN (SELECT tc.pending_email FROM template.telegram_contacts tc WHERE tc.id = sc.contact_id)
            ELSE NULL
        END AS pending_email
    FROM template.social_contacts sc
    WHERE sc.user_id IS NULL
    AND sc.auth_status = 'unauthenticated'
    AND (p_platform IS NULL OR sc.platform = p_platform)
    AND (p_min_messages IS NULL OR sc.total_messages >= p_min_messages)
    ORDER BY sc.total_messages DESC, sc.last_message_at DESC
    LIMIT p_limit;
END;
$function$;

-- =====================================================
-- 2. PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: create_user_from_contact
CREATE OR REPLACE FUNCTION public.create_user_from_contact(
    p_tenant_id uuid,
    p_auth_user_id uuid,
    p_platform text,
    p_contact_id uuid,
    p_email text,
    p_full_name text DEFAULT NULL,
    p_district_id uuid DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS TABLE(success boolean, user_id uuid, error_message text)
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
        'SELECT * FROM %I.create_user_from_contact($1,$2,$3,$4,$5,$6,$7)',
        v_schema
    ) USING p_auth_user_id, p_platform, p_contact_id, p_email, p_full_name, p_district_id, p_created_by;
END;
$function$;

-- Public wrapper: link_contact_to_existing_user
CREATE OR REPLACE FUNCTION public.link_contact_to_existing_user(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid,
    p_user_id uuid
)
RETURNS TABLE(success boolean, error_message text)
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
        'SELECT * FROM %I.link_contact_to_existing_user($1,$2,$3)',
        v_schema
    ) USING p_platform, p_contact_id, p_user_id;
END;
$function$;

-- Public wrapper: get_conversion_candidates
CREATE OR REPLACE FUNCTION public.get_conversion_candidates(
    p_tenant_id uuid,
    p_platform text DEFAULT NULL,
    p_min_messages integer DEFAULT 3,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    platform text, contact_id uuid, platform_identifier text,
    display_name text, total_messages integer, total_sessions integer,
    last_message_at timestamptz, created_at timestamptz,
    has_pending_email boolean, pending_email text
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
        'SELECT * FROM %I.get_conversion_candidates($1,$2,$3)',
        v_schema
    ) USING p_platform, p_min_messages, p_limit;
END;
$function$;

-- =====================================================
-- 3. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.create_user_from_contact(uuid, uuid, text, uuid, text, text, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.link_contact_to_existing_user(uuid, text, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversion_candidates(uuid, text, integer, integer) TO authenticated, service_role;

-- =====================================================
-- 4. SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  CONTACT → USER CONVERSION CREATED SUCCESSFULLY             ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Template Functions Created:                                  ║';
    RAISE NOTICE '║    - create_user_from_contact(auth_id, platform, ...)       ║';
    RAISE NOTICE '║    - _link_contact_to_user(platform, contact_id, user_id)  ║';
    RAISE NOTICE '║    - _cross_link_contacts(platform, contact_id, ...)       ║';
    RAISE NOTICE '║    - link_contact_to_existing_user(platform, contact, user)║';
    RAISE NOTICE '║    - get_conversion_candidates(platform, min_msgs, limit)  ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrappers: 3 (with p_tenant_id routing)              ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  NOTE: auth.users + user_tenant_mapping creation is         ║';
    RAISE NOTICE '║  handled by the convert-contact-to-user edge function.      ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
