-- =====================================================
-- Migration: K2 - Create evaluate_auto_recognize RPC
-- Task: K2 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Evaluates auto-recognition rules for a contact.
-- If rules pass and contact is Layer 1, auto-adds to ai_recognized list.
-- Called by webhooks after each message if auto_recognize is enabled.
-- =====================================================

-- Template schema function
CREATE OR REPLACE FUNCTION template.evaluate_auto_recognize(
    p_platform text,
    p_contact_id uuid,
    p_config jsonb  -- the auto_conversion.auto_recognize config from channel auth_settings
)
RETURNS boolean  -- true if contact was auto-recognized
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_already_recognized boolean;
    v_rules jsonb;
    v_rule_logic text;
    v_min_messages integer;
    v_min_sessions integer;
    v_on_ticket_created boolean;
    v_require_name boolean;
    v_active_days integer;
    -- Contact data
    v_total_messages integer;
    v_total_sessions integer;
    v_display_name text;
    v_last_message_at timestamptz;
    v_has_tickets boolean;
    -- Rule results
    v_pass_messages boolean := false;
    v_pass_sessions boolean := false;
    v_pass_ticket boolean := false;
    v_pass_name boolean := false;
    v_pass_active boolean := false;
    v_passes integer := 0;
    v_total_rules integer := 0;
    v_should_recognize boolean := false;
    -- List
    v_list_id uuid;
    v_contact_col text;
BEGIN
    -- Check if already recognized
    SELECT EXISTS(
        SELECT 1 FROM template.contact_list_members clm
        JOIN template.contact_lists cl ON clm.list_id = cl.id
        WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
        AND (
            (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
            (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
            (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
            (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
            (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
        )
    ) INTO v_already_recognized;

    IF v_already_recognized THEN
        RETURN false;  -- Already Layer 2
    END IF;

    -- Parse config
    v_rules := p_config->'rules';
    v_rule_logic := COALESCE(p_config->>'rule_logic', 'conservative');
    v_min_messages := COALESCE((v_rules->>'min_messages')::integer, 5);
    v_min_sessions := COALESCE((v_rules->>'min_sessions')::integer, 3);
    v_on_ticket_created := COALESCE((v_rules->>'on_ticket_created')::boolean, true);
    v_require_name := COALESCE((v_rules->>'require_name')::boolean, true);
    v_active_days := COALESCE((v_rules->>'active_days')::integer, 7);

    -- Get contact data from social_contacts view
    SELECT sc.total_messages, sc.total_sessions, sc.display_name, sc.last_message_at
    INTO v_total_messages, v_total_sessions, v_display_name, v_last_message_at
    FROM template.social_contacts sc
    WHERE sc.contact_id = p_contact_id AND sc.platform = p_platform;

    IF v_total_messages IS NULL THEN
        RETURN false;  -- Contact not found
    END IF;

    -- Check if has tickets
    v_contact_col := p_platform || '_contact_id';
    EXECUTE format(
        'SELECT EXISTS(SELECT 1 FROM template.tickets WHERE %I = $1)',
        v_contact_col
    ) INTO v_has_tickets USING p_contact_id;

    -- Evaluate rules
    -- AR-1: min messages
    v_pass_messages := v_total_messages >= v_min_messages;
    v_total_rules := v_total_rules + 1;
    IF v_pass_messages THEN v_passes := v_passes + 1; END IF;

    -- AR-2: min sessions
    v_pass_sessions := COALESCE(v_total_sessions, 0) >= v_min_sessions;
    v_total_rules := v_total_rules + 1;
    IF v_pass_sessions THEN v_passes := v_passes + 1; END IF;

    -- AR-3: on ticket created
    IF v_on_ticket_created THEN
        v_pass_ticket := v_has_tickets;
        v_total_rules := v_total_rules + 1;
        IF v_pass_ticket THEN v_passes := v_passes + 1; END IF;
    END IF;

    -- AR-4: require name
    IF v_require_name THEN
        v_pass_name := v_display_name IS NOT NULL AND LENGTH(TRIM(v_display_name)) > 0;
        v_total_rules := v_total_rules + 1;
        IF v_pass_name THEN v_passes := v_passes + 1; END IF;
    END IF;

    -- AR-5: active within N days
    v_pass_active := v_last_message_at > NOW() - (v_active_days || ' days')::interval;
    v_total_rules := v_total_rules + 1;
    IF v_pass_active THEN v_passes := v_passes + 1; END IF;

    -- Apply logic
    CASE v_rule_logic
        WHEN 'conservative' THEN
            v_should_recognize := (v_passes = v_total_rules);  -- AND: all must pass
        WHEN 'moderate' THEN
            v_should_recognize := (v_passes >= CEIL(v_total_rules::numeric / 2));  -- majority
        WHEN 'aggressive' THEN
            v_should_recognize := (v_passes >= 1);  -- OR: any one passes
        ELSE
            v_should_recognize := (v_passes = v_total_rules);  -- default conservative
    END CASE;

    IF NOT v_should_recognize THEN
        RETURN false;
    END IF;

    -- Add to ai_recognized list
    SELECT cl.id INTO v_list_id
    FROM template.contact_lists cl
    WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true
    LIMIT 1;

    IF v_list_id IS NULL THEN
        RETURN false;  -- No list found
    END IF;

    -- Insert member
    EXECUTE format(
        'INSERT INTO template.contact_list_members (list_id, %I, source_platform, is_subscribed, tags)
         VALUES ($1, $2, $3, true, ''["auto_recognized"]''::jsonb)
         ON CONFLICT DO NOTHING',
        p_platform || '_contact_id'
    ) USING v_list_id, p_contact_id, p_platform;

    RAISE NOTICE 'Auto-recognized contact % on % after % messages', p_contact_id, p_platform, v_total_messages;
    RETURN true;
END;
$function$;

-- Step 2: Tenant schema functions
DO $$
DECLARE
    v_schema TEXT;
    v_schemas TEXT[] := ARRAY['tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr'];
BEGIN
    FOREACH v_schema IN ARRAY v_schemas
    LOOP
        EXECUTE format($fmt$
            CREATE OR REPLACE FUNCTION %I.evaluate_auto_recognize(
                p_platform text,
                p_contact_id uuid,
                p_config jsonb
            )
            RETURNS boolean
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $fn$
            DECLARE
                v_already_recognized boolean;
                v_rules jsonb;
                v_rule_logic text;
                v_min_messages integer;
                v_min_sessions integer;
                v_on_ticket_created boolean;
                v_require_name boolean;
                v_active_days integer;
                v_total_messages integer;
                v_total_sessions integer;
                v_display_name text;
                v_last_message_at timestamptz;
                v_has_tickets boolean;
                v_pass_messages boolean := false;
                v_pass_sessions boolean := false;
                v_pass_ticket boolean := false;
                v_pass_name boolean := false;
                v_pass_active boolean := false;
                v_passes integer := 0;
                v_total_rules integer := 0;
                v_should_recognize boolean := false;
                v_list_id uuid;
                v_contact_col text;
            BEGIN
                -- Check if already recognized
                SELECT EXISTS(
                    SELECT 1 FROM %I.contact_list_members clm
                    JOIN %I.contact_lists cl ON clm.list_id = cl.id
                    WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true AND clm.is_subscribed = true
                    AND (
                        (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
                        (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
                        (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
                        (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
                        (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
                    )
                ) INTO v_already_recognized;

                IF v_already_recognized THEN
                    RETURN false;
                END IF;

                -- Parse config
                v_rules := p_config->'rules';
                v_rule_logic := COALESCE(p_config->>'rule_logic', 'conservative');
                v_min_messages := COALESCE((v_rules->>'min_messages')::integer, 5);
                v_min_sessions := COALESCE((v_rules->>'min_sessions')::integer, 3);
                v_on_ticket_created := COALESCE((v_rules->>'on_ticket_created')::boolean, true);
                v_require_name := COALESCE((v_rules->>'require_name')::boolean, true);
                v_active_days := COALESCE((v_rules->>'active_days')::integer, 7);

                -- Get contact data
                SELECT sc.total_messages, sc.total_sessions, sc.display_name, sc.last_message_at
                INTO v_total_messages, v_total_sessions, v_display_name, v_last_message_at
                FROM %I.social_contacts sc
                WHERE sc.contact_id = p_contact_id AND sc.platform = p_platform;

                IF v_total_messages IS NULL THEN
                    RETURN false;
                END IF;

                -- Check if has tickets
                v_contact_col := p_platform || '_contact_id';
                EXECUTE format(
                    'SELECT EXISTS(SELECT 1 FROM %5$I.tickets WHERE %%I = $1)',
                    v_contact_col
                ) INTO v_has_tickets USING p_contact_id;

                -- Evaluate rules
                v_pass_messages := v_total_messages >= v_min_messages;
                v_total_rules := v_total_rules + 1;
                IF v_pass_messages THEN v_passes := v_passes + 1; END IF;

                v_pass_sessions := COALESCE(v_total_sessions, 0) >= v_min_sessions;
                v_total_rules := v_total_rules + 1;
                IF v_pass_sessions THEN v_passes := v_passes + 1; END IF;

                IF v_on_ticket_created THEN
                    v_pass_ticket := v_has_tickets;
                    v_total_rules := v_total_rules + 1;
                    IF v_pass_ticket THEN v_passes := v_passes + 1; END IF;
                END IF;

                IF v_require_name THEN
                    v_pass_name := v_display_name IS NOT NULL AND LENGTH(TRIM(v_display_name)) > 0;
                    v_total_rules := v_total_rules + 1;
                    IF v_pass_name THEN v_passes := v_passes + 1; END IF;
                END IF;

                v_pass_active := v_last_message_at > NOW() - (v_active_days || ' days')::interval;
                v_total_rules := v_total_rules + 1;
                IF v_pass_active THEN v_passes := v_passes + 1; END IF;

                -- Apply logic
                CASE v_rule_logic
                    WHEN 'conservative' THEN
                        v_should_recognize := (v_passes = v_total_rules);
                    WHEN 'moderate' THEN
                        v_should_recognize := (v_passes >= CEIL(v_total_rules::numeric / 2));
                    WHEN 'aggressive' THEN
                        v_should_recognize := (v_passes >= 1);
                    ELSE
                        v_should_recognize := (v_passes = v_total_rules);
                END CASE;

                IF NOT v_should_recognize THEN
                    RETURN false;
                END IF;

                -- Add to ai_recognized list
                SELECT cl.id INTO v_list_id
                FROM %I.contact_lists cl
                WHERE cl.purpose = 'ai_recognized' AND cl.is_active = true
                LIMIT 1;

                IF v_list_id IS NULL THEN
                    RETURN false;
                END IF;

                EXECUTE format(
                    'INSERT INTO %5$I.contact_list_members (list_id, %%I, source_platform, is_subscribed, tags)
                     VALUES ($1, $2, $3, true, ''["auto_recognized"]''::jsonb)
                     ON CONFLICT DO NOTHING',
                    p_platform || '_contact_id'
                ) USING v_list_id, p_contact_id, p_platform;

                RAISE NOTICE 'Auto-recognized contact %% on %% after %% messages', p_contact_id, p_platform, v_total_messages;
                RETURN true;
            END;
            $fn$;
        $fmt$,
            v_schema,   -- 1: function schema
            v_schema,   -- 2: contact_list_members (already recognized check)
            v_schema,   -- 3: contact_lists (already recognized check)
            v_schema,   -- 4: social_contacts
            v_schema,   -- 5: tickets + contact_list_members (inner format uses positional %5$I)
            v_schema    -- 6: contact_lists (list lookup)
        );

        RAISE NOTICE 'Created evaluate_auto_recognize in %', v_schema;
    END LOOP;
END $$;

-- Step 3: Public wrapper
CREATE OR REPLACE FUNCTION public.evaluate_auto_recognize(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid,
    p_config jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result boolean;
BEGIN
    SELECT schema_name INTO v_schema
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    EXECUTE format(
        'SELECT %I.evaluate_auto_recognize($1, $2, $3)',
        v_schema
    ) INTO v_result USING p_platform, p_contact_id, p_config;

    RETURN v_result;
END;
$function$;
