create table public.landing_page_configs (
id uuid not null default gen_random_uuid (),
tenant_id uuid not null,
logo_url text null,
logo_position character varying(20) null default 'header'::character varying,
color_primary character varying(7) null default '#3B82F6'::character varying,
color_secondary character varying(7) null default '#1E40AF'::character varying,
color_accent character varying(7) null default '#F59E0B'::character varying,
color_background character varying(7) null default '#FFFFFF'::character varying,
font_family character varying(100) null default 'Inter'::character varying,
page_title character varying(200) null,
meta_description text null,
meta_keywords text[] null,
cta_enabled boolean null default true,
cta_text character varying(100) null default 'ابدأ الآن'::character varying,
cta_url text null,
cta_style character varying(20) null default 'primary'::character varying,
cta_size character varying(20) null default 'default'::character varying,
status character varying(20) null default 'draft'::character varying,
published_at timestamp with time zone null,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
theme_settings jsonb null default '{"mode": "light", "style": {"cardStyle": "elevated", "borderRadius": "md", "shadowIntensity": "medium"}, "colors": {"border": "#E5E5E5", "textMuted": "#737373", "textPrimary": null, "textSecondary": null, "cardBackground": "#FFFFFF"}, "spacing": {"containerWidth": "default", "sectionPadding": "normal"}, "animations": {"type": "fade", "speed": "normal", "enabled": true}, "typography": {"bodyFont": null, "lineHeight": "normal", "headingFont": null, "baseFontSize": 16, "headingWeight": 700}}'::jsonb,
header_settings jsonb null default '{"style": "solid", "height": "normal", "layout": "logo-right", "sticky": true, "showCta": true, "navItems": [], "showLogo": true, "showEmail": false, "showPhone": false, "socialLinks": [], "showTenantName": true, "showThemeToggle": false, "availableLanguages": ["ar"], "showLanguageSelector": false, "autoGenerateSectionLinks": true}'::jsonb,
footer_settings jsonb null default '{"style": "simple", "columns": [], "showLogo": true, "textColor": null, "socialLinks": [], "copyrightText": null, "showCopyright": true, "backgroundColor": null, "showContactInfo": true, "showSocialLinks": true}'::jsonb,
banner_settings jsonb null,
auth_settings jsonb null default '{"allow_login": true, "allow_signup": false, "login_methods": ["email"], "login_button_text": null, "signup_button_text": null, "phone_country_codes": ["+966", "+967", "+971"], "signup_default_role": "customer", "redirect_after_login": "auto", "signup_requires_approval": false}'::jsonb,
constraint landing_page_configs_pkey primary key (id),
constraint unique_tenant_landing_page unique (tenant_id),
constraint landing_page_configs_tenant_fkey foreign KEY (tenant_id) references tenants (id) on delete CASCADE,
constraint landing_page_configs_color_secondary_check check (
(
(color_secondary)::text ~ '^#[0-9A-Fa-f]{6}$'::text
    )
  ),
  constraint landing_page_configs_cta_size_check check (
    (
      (cta_size)::text = any (
        (
          array[
            'sm'::character varying,
            'default'::character varying,
            'lg'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint landing_page_configs_color_accent_check check (
    ((color_accent)::text ~ '^#[0-9A-Fa-f]{6}$'::text)
),
constraint landing_page_configs_logo_position_check check (
(
(logo_position)::text = any (
(
array[
'header'::character varying,
'hero'::character varying,
'footer'::character varying,
'none'::character varying
]
)::text[]
)
)
),
constraint landing_page_configs_status_check check (
(
(status)::text = any (
(
array[
'draft'::character varying,
'published'::character varying
]
)::text[]
)
)
),
constraint landing_page_configs_cta_style_check check (
(
(cta_style)::text = any (
(
array[
'primary'::character varying,
'secondary'::character varying,
'outline'::character varying,
'ghost'::character varying
]
)::text[]
)
)
),
constraint landing_page_configs_color_background_check check (
(
(color_background)::text ~ '^#[0-9A-Fa-f]{6}$'::text
    )
  ),
  constraint landing_page_configs_color_primary_check check (
    ((color_primary)::text ~ '^#[0-9A-Fa-f]{6}$'::text)
)
) TABLESPACE pg_default;

create index IF not exists idx_landing_page_configs_tenant on public.landing_page_configs using btree (tenant_id) TABLESPACE pg_default;

create index IF not exists idx_landing_page_configs_status on public.landing_page_configs using btree (status) TABLESPACE pg_default
where
((status)::text = 'published'::text);

create index IF not exists idx_landing_page_configs_theme_settings on public.landing_page_configs using gin (theme_settings) TABLESPACE pg_default;

create index IF not exists idx_landing_page_configs_tenant_status on public.landing_page_configs using btree (tenant_id, status) TABLESPACE pg_default;

create trigger landing_page_configs_updated_at BEFORE
update on landing_page_configs for EACH row
execute FUNCTION update_landing_page_updated_at ();

create table template.messaging_channels (
id uuid not null default gen_random_uuid (),
channel_type character varying(30) not null,
provider character varying(30) not null,
is_enabled boolean null default false,
config jsonb null default '{}'::jsonb,
webhook_secret text null,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
provider_type character varying(30) null default 'waha'::character varying,
session_name character varying(100) null,
phone_number character varying(20) null,
session_status character varying(20) null default 'disconnected'::character varying,
last_connected_at timestamp with time zone null,
auth_settings jsonb null default '{"max_otp_attempts": 3, "otp_expiry_minutes": 10, "allow_guest_tickets": true, "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟", "require_name_for_guest": true, "session_timeout_minutes": 30, "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟", "prompt_linking_after_messages": 5}'::jsonb,
rate_limits jsonb null default '{"messages_per_day": 1000, "messages_per_hour": 500, "messages_per_minute": 30}'::jsonb
) TABLESPACE pg_default;

create unique INDEX IF not exists messaging_channels_pkey on template.messaging_channels using btree (id) TABLESPACE pg_default;

create table template.chat_sessions (
id uuid not null default gen_random_uuid (),
user_id uuid null,
ticket_id uuid null,
title character varying(255) null,
metadata jsonb null default '{}'::jsonb,
started_at timestamp with time zone null default now(),
ended_at timestamp with time zone null,
last_message_at timestamp with time zone null default now(),
channel character varying(30) null default 'web'::character varying,
whatsapp_contact_id uuid null,
external_id character varying(100) null,
messenger_contact_id uuid null,
telegram_contact_id uuid null,
instagram_contact_id uuid null,
tiktok_contact_id uuid null,
mode character varying(20) null default 'ai'::character varying,
mode_changed_at timestamp with time zone null,
mode_changed_by uuid null,
last_template_sent_at timestamp with time zone null,
constraint chat_sessions_pkey_template primary key (id),
constraint chat_sessions_ticket_id_fkey foreign KEY (ticket_id) references template.tickets (id) on delete set null,
constraint chat_sessions_user_id_fkey foreign KEY (user_id) references template.users (id) on delete set null,
constraint chat_sessions_channel_check check (
(
(channel)::text = any (
(
array[
'web'::character varying,
'whatsapp'::character varying,
'telegram'::character varying,
'sms'::character varying,
'messenger'::character varying,
'instagram'::character varying,
'tiktok'::character varying
]
)::text[]
)
)
),
constraint chat_sessions_mode_check check (
(
(mode)::text = any (
(
array[
'ai'::character varying,
'human'::character varying,
'paused'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_messenger_contact_id on template.chat_sessions using btree (messenger_contact_id) TABLESPACE pg_default;

create unique INDEX IF not exists chat_sessions_pkey on template.chat_sessions using btree (id) TABLESPACE pg_default;

create index IF not exists idx_nojomarwa_cs_user on template.chat_sessions using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_telegram_contact_id on template.chat_sessions using btree (telegram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_instagram_contact_id on template.chat_sessions using btree (instagram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_tiktok_contact_id on template.chat_sessions using btree (tiktok_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_mode on template.chat_sessions using btree (mode) TABLESPACE pg_default;

create trigger trg_notify_mode_change
after
update OF mode on template.chat_sessions for EACH row
execute FUNCTION template.notify_mode_change ();

| function_name            | ddl_to_run                                                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| create_instagram_session | CREATE OR REPLACE FUNCTION public.create_instagram_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30) |

RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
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
        'SELECT * FROM %I.create_instagram_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;

END;
$function$
; |
| create_messenger_session | CREATE OR REPLACE FUNCTION public.create_messenger_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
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
        'SELECT * FROM %I.create_messenger_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;

END;
$function$
; |
| create_telegram_session | CREATE OR REPLACE FUNCTION public.create_telegram_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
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
        'SELECT * FROM %I.create_telegram_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;

END;
$function$
; |
| create_tiktok_session | CREATE OR REPLACE FUNCTION public.create_tiktok_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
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
        'SELECT * FROM %I.create_tiktok_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;

END;
$function$
; |
| create_whatsapp_session | CREATE OR REPLACE FUNCTION public.create_whatsapp_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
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
'SELECT \* FROM %I.create_whatsapp_session($1, $2)',
    v_schema
  ) USING p_contact_id, p_session_timeout_minutes;
END;
$function$
; |

| function_name            | ddl_to_run                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| create_instagram_session | CREATE OR REPLACE FUNCTION template.create_instagram_session(p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30) |

RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_is_new BOOLEAN := FALSE;
v_user_id UUID;
v_current_session UUID;
v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
-- Get contact info
SELECT ic.current_session_id, ic.user_id
INTO v_current_session, v_user_id
FROM template.instagram_contacts ic
WHERE ic.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Session timeout check
        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE template.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;

            v_current_session := NULL;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            instagram_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'instagram',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'instagram', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.instagram_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;

END;
$function$
; |
| create_messenger_session | CREATE OR REPLACE FUNCTION template.create_messenger_session(p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_is_new BOOLEAN := FALSE;
v_user_id UUID;
v_current_session UUID;
v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
-- Get contact info
SELECT mc.current_session_id, mc.user_id
INTO v_current_session, v_user_id
FROM template.messenger_contacts mc
WHERE mc.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Session timeout check
        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE template.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;

            v_current_session := NULL;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            messenger_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'messenger',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'messenger', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.messenger_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;

END;
$function$
; |
| create_telegram_session | CREATE OR REPLACE FUNCTION template.create_telegram_session(p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_is_new BOOLEAN := FALSE;
v_user_id UUID;
v_current_session UUID;
v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
-- Get contact info
SELECT tc.current_session_id, tc.user_id
INTO v_current_session, v_user_id
FROM template.telegram_contacts tc
WHERE tc.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Session timeout check
        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE template.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;

            v_current_session := NULL;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            telegram_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'telegram',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'telegram', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.telegram_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;

END;
$function$
; |
| create_tiktok_session | CREATE OR REPLACE FUNCTION template.create_tiktok_session(p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_is_new BOOLEAN := FALSE;
v_user_id UUID;
v_current_session UUID;
v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
-- Get contact info
SELECT tc.current_session_id, tc.user_id
INTO v_current_session, v_user_id
FROM template.tiktok_contacts tc
WHERE tc.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Session timeout check
        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE template.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;

            v_current_session := NULL;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            tiktok_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'tiktok',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'tiktok', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.tiktok_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;

END;
$function$
; |
| create_whatsapp_session | CREATE OR REPLACE FUNCTION template.create_whatsapp_session(p_contact_id uuid, p_session_timeout_minutes integer DEFAULT 30)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_session_id UUID;
v_is_new BOOLEAN := FALSE;
v_user_id UUID;
v_current_session UUID;
v_last_activity TIMESTAMP WITH TIME ZONE;
v_last_template_sent TIMESTAMP WITH TIME ZONE;
v_ended_at TIMESTAMP WITH TIME ZONE;
v_template_session UUID;
BEGIN
-- Get contact info
SELECT wc.current_session_id, wc.user_id
INTO v_current_session, v_user_id
FROM template.whatsapp_contacts wc
WHERE wc.id = p_contact_id;

    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at, cs.last_template_sent_at, cs.ended_at
        INTO v_last_activity, v_last_template_sent, v_ended_at
        FROM template.chat_sessions cs
        WHERE cs.id = v_current_session;

        -- Case 1: Session still within timeout — reuse directly
        IF v_last_activity IS NOT NULL AND v_ended_at IS NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            UPDATE template.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;

            v_session_id := v_current_session;

        -- Case 2: Current session has a recent template — reopen it
        ELSIF v_last_template_sent IS NOT NULL AND
              v_last_template_sent > (now() - interval '48 hours') THEN
            UPDATE template.chat_sessions
            SET ended_at = NULL,
                last_message_at = now(),
                metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                    'reopened_after_template', true,
                    'reopened_at', now()::text,
                    'template_sent_at', v_last_template_sent::text
                )
            WHERE id = v_current_session;

            v_session_id := v_current_session;
            v_is_new := FALSE;

        ELSE
            -- Session truly expired — end it if not already ended
            IF v_ended_at IS NULL THEN
                UPDATE template.chat_sessions
                SET ended_at = now()
                WHERE id = v_current_session;
            END IF;

            -- Case 3 FALLBACK: current_session_id might not match the session where
            -- the template was sent (agent sends template from UI into an old session,
            -- but current_session_id was already changed to a different session).
            -- Search for ANY session for this contact with a recent template send.
            SELECT cs.id INTO v_template_session
            FROM template.chat_sessions cs
            WHERE cs.whatsapp_contact_id = p_contact_id
              AND cs.last_template_sent_at IS NOT NULL
              AND cs.last_template_sent_at > (now() - interval '48 hours')
              AND cs.id != v_current_session
            ORDER BY cs.last_template_sent_at DESC
            LIMIT 1;

            IF v_template_session IS NOT NULL THEN
                -- Reopen this template session
                UPDATE template.chat_sessions
                SET ended_at = NULL,
                    last_message_at = now(),
                    metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
                        'reopened_after_template', true,
                        'reopened_at', now()::text
                    )
                WHERE id = v_template_session;

                -- Point current_session_id to the reopened session
                UPDATE template.whatsapp_contacts
                SET current_session_id = v_template_session, updated_at = now()
                WHERE id = p_contact_id;

                v_session_id := v_template_session;
                v_is_new := FALSE;
            ELSE
                v_current_session := NULL;
            END IF;
        END IF;
    END IF;

    -- Create new session if needed
    IF v_current_session IS NULL AND v_session_id IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id,
            channel,
            whatsapp_contact_id,
            started_at,
            last_message_at,
            metadata
        ) VALUES (
            v_user_id,
            'whatsapp',
            p_contact_id,
            now(),
            now(),
            jsonb_build_object('source', 'whatsapp', 'contact_id', p_contact_id::text)
        )
        RETURNING id INTO v_session_id;

        -- Update contact with new session
        UPDATE template.whatsapp_contacts
        SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1,
            updated_at = now()
        WHERE id = p_contact_id;

        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;

END;
$function$
; |




















| function_name | ddl_to_run  
| get_unified_conversations | CREATE OR REPLACE FUNCTION public.get_unified_conversations(p_tenant_id uuid, p_channel text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_auth_status text DEFAULT NULL::text, p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_page integer DEFAULT 1, p_limit integer DEFAULT 50, p_mode text DEFAULT NULL::text, p_tag_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(session_id uuid, channel text, started_at timestamp with time zone, last_message_at timestamp with time zone, ended_at timestamp with time zone, contact_id uuid, contact_name text, platform_identifier text, auth_status text, linked_user_id uuid, contact_total_messages integer, contact_avatar_url text, contact_username text, session_message_count bigint, last_message_content text, last_message_role text, is_active boolean, mode text, mode_changed_at timestamp with time zone, mode_changed_by uuid, last_user_message_at timestamp with time zone, window_open boolean, tags jsonb, contact_tier text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
RETURN QUERY EXECUTE format(
'SELECT \* FROM %I.get_unified_conversations($1,$2,$3,$4,$5,$6,$7,$8,$9)', v_schema
    ) USING p_channel, p_search, p_auth_status, p_date_from, p_date_to, p_page, p_limit, p_mode, p_tag_id;
END;
$function$
; |

| function_name | ddl_to_run  
| get_unified_conversations | CREATE OR REPLACE FUNCTION template.get_unified_conversations(p_channel text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_auth_status text DEFAULT NULL::text, p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_page integer DEFAULT 1, p_limit integer DEFAULT 50, p_mode text DEFAULT NULL::text, p_tag_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(session_id uuid, channel text, started_at timestamp with time zone, last_message_at timestamp with time zone, ended_at timestamp with time zone, contact_id uuid, contact_name text, platform_identifier text, auth_status text, linked_user_id uuid, contact_total_messages integer, contact_avatar_url text, contact_username text, session_message_count bigint, last_message_content text, last_message_role text, is_active boolean, mode text, mode_changed_at timestamp with time zone, mode_changed_by uuid, last_user_message_at timestamp with time zone, window_open boolean, tags jsonb, contact_tier text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE v_offset integer;
BEGIN
v_offset := (GREATEST(p_page, 1) - 1) _ p_limit;
RETURN QUERY
SELECT
uc.session_id, uc.channel::text, uc.started_at, uc.last_message_at, uc.ended_at,
uc.contact_id, uc.contact_name::text, uc.platform_identifier::text,
uc.auth_status::text, uc.linked_user_id, uc.contact_total_messages::integer,
uc.contact_avatar_url::text, uc.contact_username::text,
(SELECT COUNT(_) FROM template.chat_messages cm WHERE cm.session_id = uc.session_id),
(SELECT cm.content FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
(SELECT cm.role::text FROM template.chat_messages cm WHERE cm.session_id = uc.session_id ORDER BY cm.created_at DESC LIMIT 1),
(uc.ended_at IS NULL)::boolean,
COALESCE(uc.mode, 'ai')::text,
uc.mode_changed_at, uc.mode_changed_by, uc.last_user_message_at,
CASE
WHEN uc.channel = 'telegram' THEN true
WHEN uc.last_user_message_at IS NULL THEN false
WHEN uc.last_user_message_at > now() - interval '24 hours' THEN true
ELSE false
END,
COALESCE((
SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color))
FROM template.conversation_session_tags cst
JOIN template.conversation_tags t ON cst.tag_id = t.id
WHERE cst.session_id = uc.session_id
), '[]'::jsonb),
-- NEW: contact_tier (G34)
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
WHERE (p_channel IS NULL OR uc.channel = p_channel)
AND (p_auth_status IS NULL OR uc.auth_status = p_auth_status)
AND (p_date_from IS NULL OR uc.last_message_at >= p_date_from)
AND (p_date_to IS NULL OR uc.last_message_at <= p_date_to)
AND (p_mode IS NULL OR COALESCE(uc.mode, 'ai') = p_mode)
AND (p_tag_id IS NULL OR EXISTS (
SELECT 1 FROM template.conversation_session_tags cst WHERE cst.session_id = uc.session_id AND cst.tag_id = p_tag_id
))
AND (p_search IS NULL OR p_search = '' OR
uc.contact_name ILIKE '%' || p_search || '%' OR
uc.platform_identifier ILIKE '%' || p_search || '%' OR
uc.contact_username ILIKE '%' || p_search || '%'
)
ORDER BY uc.last_message_at DESC NULLS LAST
LIMIT p_limit OFFSET v_offset;
END;
$function$
; |


|  SELECT cs.id AS session_id,
    cs.channel,
    cs.started_at,
    cs.last_message_at,
    cs.ended_at,
    cs.user_id AS session_user_id,
    cs.metadata AS session_metadata,
    cs.mode,
    cs.mode_changed_at,
    cs.mode_changed_by,
    COALESCE(wc.id, mc.id, ic.id, tc.id, tkc.id) AS contact_id,
    COALESCE(wc.display_name, mc.display_name, ic.display_name, tc.display_name, tkc.display_name) AS contact_name,
    COALESCE(wc.phone_number::text, mc.psid::text, ic.igsid::text, tc.telegram_chat_id::text, tkc.open_id::text) AS platform_identifier,
    COALESCE(wc.auth_status, mc.auth_status, ic.auth_status, tc.auth_status, tkc.auth_status)::text AS auth_status,
    COALESCE(wc.user_id, mc.user_id, ic.user_id, tc.user_id, tkc.user_id) AS linked_user_id,
    COALESCE(wc.total_messages, mc.total_messages, ic.total_messages, tc.total_messages, tkc.total_messages, 0) AS contact_total_messages,
    COALESCE(mc.profile_pic_url, ic.profile_pic_url, tc.profile_pic_url, tkc.avatar_url) AS contact_avatar_url,
    COALESCE(ic.username::text, tc.username::text, tkc.username::text) AS contact_username,
    COALESCE(wc.last_user_message_at, mc.last_user_message_at, ic.last_user_message_at, tc.last_user_message_at, tkc.last_user_message_at) AS last_user_message_at
   FROM template.chat_sessions cs
     LEFT JOIN template.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
     LEFT JOIN template.messenger_contacts mc ON cs.messenger_contact_id = mc.id
     LEFT JOIN template.instagram_contacts ic ON cs.instagram_contact_id = ic.id
     LEFT JOIN template.telegram_contacts tc ON cs.telegram_contact_id = tc.id
     LEFT JOIN template.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
  WHERE cs.channel::text = ANY (ARRAY['whatsapp'::character varying, 'messenger'::character varying, 'instagram'::character varying, 'telegram'::character varying, 'tiktok'::character varying]::text[]); |