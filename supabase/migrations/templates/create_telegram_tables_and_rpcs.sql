-- =====================================================
-- TELEGRAM TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for Telegram Bot integration
-- Reference: Messenger implementation (messenger_contacts, processed_messenger_messages)
-- 
-- Key Differences from Messenger:
--   - Uses telegram_chat_id (integer stored as varchar) instead of PSID
--   - Has username, first_name, last_name fields instead of just display_name
--   - No get_channel_by_page_id equivalent (tenant identified via webhook URL param)
--   - Deduplication keyed on update_id (Telegram Update ID)
--   - Message queue keyed on telegram_chat_id instead of psid
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- Create telegram_contacts table (mirrors messenger_contacts with Telegram-specific fields)
CREATE TABLE IF NOT EXISTS template.telegram_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    telegram_chat_id character varying(100) NOT NULL,  -- Telegram Chat ID (unique per bot)
    user_id uuid,                                       -- Link to users table when authenticated
    username character varying(100),                    -- Telegram @username (may be null)
    first_name character varying(100),                  -- Telegram first name
    last_name character varying(100),                   -- Telegram last name
    display_name character varying(200),                -- Computed: first_name + last_name
    profile_pic_url text,
    auth_status character varying(20) NOT NULL DEFAULT 'unauthenticated',
    verification_code character varying(10),
    verification_expires_at timestamp with time zone,
    verification_attempts integer DEFAULT 0,
    pending_email character varying(255),
    last_verified_at timestamp with time zone,
    preferred_language character varying(10) DEFAULT 'ar',
    last_message_at timestamp with time zone,
    total_messages integer DEFAULT 0,
    total_sessions integer DEFAULT 0,
    current_session_id uuid,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT telegram_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT telegram_contacts_chat_id_key UNIQUE (telegram_chat_id)
);

-- Indexes for telegram_contacts
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_chat_id ON template.telegram_contacts(telegram_chat_id);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_username ON template.telegram_contacts(username);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_user_id ON template.telegram_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_auth_status ON template.telegram_contacts(auth_status);

-- Helper function: set_updated_at (required by the trigger below)
CREATE OR REPLACE FUNCTION template.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- Trigger for updated_at on telegram_contacts
CREATE OR REPLACE TRIGGER set_telegram_contacts_updated_at
    BEFORE UPDATE ON template.telegram_contacts
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- Create processed_telegram_messages table (for deduplication, keyed on update_id)
CREATE TABLE IF NOT EXISTS template.processed_telegram_messages (
    message_id character varying(100) NOT NULL,  -- Telegram update_id as string
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_telegram_messages_pkey PRIMARY KEY (message_id)
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_processed_telegram_messages_processed_at 
    ON template.processed_telegram_messages(processed_at);

-- Create telegram_message_queue table (for reliable delivery with retries)
CREATE TABLE IF NOT EXISTS template.telegram_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    telegram_chat_id character varying(100) NOT NULL,
    message_text text NOT NULL,
    message_type character varying(20) DEFAULT 'text',
    status character varying(20) DEFAULT 'pending',
    external_message_id character varying(100),
    retry_count integer DEFAULT 0,
    max_retries integer DEFAULT 5,
    last_error text,
    scheduled_at timestamp with time zone DEFAULT now(),
    sent_at timestamp with time zone,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT telegram_message_queue_pkey PRIMARY KEY (id)
);

-- Indexes for message queue
CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_status ON template.telegram_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_scheduled_at ON template.telegram_message_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_chat_id ON template.telegram_message_queue(telegram_chat_id);

-- Add telegram_contact_id column to chat_sessions if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'chat_sessions' 
        AND column_name = 'telegram_contact_id'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN telegram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_telegram_contact_id 
            ON template.chat_sessions(telegram_contact_id);
    END IF;
END $$;

-- Add telegram_contact_id column to tickets if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'tickets' 
        AND column_name = 'telegram_contact_id'
    ) THEN
        ALTER TABLE template.tickets ADD COLUMN telegram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_tickets_telegram_contact_id 
            ON template.tickets(telegram_contact_id);
    END IF;
END $$;

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Template function for get_telegram_config
CREATE OR REPLACE FUNCTION template.get_telegram_config()
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    bot_token text,
    bot_username text,
    auth_settings jsonb,
    rate_limits jsonb,
    config jsonb,
    webhook_secret text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        mc.id,
        mc.provider_type::text,
        mc.is_enabled,
        (mc.config->>'bot_token')::text as bot_token,
        (mc.config->>'bot_username')::text as bot_username,
        mc.auth_settings,
        mc.rate_limits,
        mc.config,
        mc.webhook_secret::text
    FROM template.messaging_channels mc
    WHERE mc.channel_type = 'telegram'
    LIMIT 1;
END;
$function$;

-- Template function for resolve_telegram_contact
CREATE OR REPLACE FUNCTION template.resolve_telegram_contact(
    p_chat_id text,
    p_username text DEFAULT NULL,
    p_first_name text DEFAULT NULL,
    p_last_name text DEFAULT NULL
)
RETURNS TABLE(
    contact_id uuid,
    user_id uuid,
    auth_status text,
    customer_name text,
    customer_email text,
    recent_tickets jsonb,
    is_new_contact boolean,
    current_session_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_contact_id UUID;
    v_user_id UUID;
    v_auth_status TEXT;
    v_customer_name TEXT;
    v_customer_email TEXT;
    v_is_new BOOLEAN := FALSE;
    v_current_session UUID;
    v_recent_tickets JSONB;
    v_display_name TEXT;
BEGIN
    -- Build display name from first + last
    v_display_name := TRIM(COALESCE(p_first_name, '') || ' ' || COALESCE(p_last_name, ''));
    IF v_display_name = '' THEN
        v_display_name := p_username;
    END IF;

    -- Try to find existing contact by chat_id
    SELECT tc.id, tc.user_id, tc.auth_status, tc.current_session_id
    INTO v_contact_id, v_user_id, v_auth_status, v_current_session
    FROM template.telegram_contacts tc
    WHERE tc.telegram_chat_id = p_chat_id;
    
    -- If not found, create new contact
    IF v_contact_id IS NULL THEN
        INSERT INTO template.telegram_contacts (telegram_chat_id, username, first_name, last_name, display_name)
        VALUES (p_chat_id, p_username, p_first_name, p_last_name, v_display_name)
        RETURNING 
            template.telegram_contacts.id,
            template.telegram_contacts.auth_status
        INTO v_contact_id, v_auth_status;
        
        v_is_new := TRUE;
    ELSE
        -- Update last message time and profile info if provided
        UPDATE template.telegram_contacts tc
        SET 
            last_message_at = now(),
            total_messages = tc.total_messages + 1,
            username = COALESCE(p_username, tc.username),
            first_name = COALESCE(p_first_name, tc.first_name),
            last_name = COALESCE(p_last_name, tc.last_name),
            display_name = COALESCE(v_display_name, tc.display_name),
            updated_at = now()
        WHERE tc.id = v_contact_id;
    END IF;
    
    -- If authenticated, get user details and ticket history
    IF v_user_id IS NOT NULL THEN
        SELECT u.full_name, u.email
        INTO v_customer_name, v_customer_email
        FROM template.users u
        WHERE u.id = v_user_id;
        
        -- Get recent tickets
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'id', t.id,
                'ticket_number', t.ticket_number,
                'subject', t.subject,
                'status', t.status,
                'created_at', t.created_at
            ) ORDER BY t.created_at DESC
        ), '[]'::jsonb)
        INTO v_recent_tickets
        FROM (
            SELECT id, ticket_number, subject, status, created_at
            FROM template.tickets
            WHERE requester_id = v_user_id
            ORDER BY created_at DESC
            LIMIT 5
        ) t;
    ELSE
        v_recent_tickets := '[]'::jsonb;
    END IF;
    
    RETURN QUERY SELECT 
        v_contact_id,
        v_user_id,
        v_auth_status,
        v_customer_name,
        v_customer_email,
        v_recent_tickets,
        v_is_new,
        v_current_session;
END;
$function$;

-- Template function for update_telegram_config
CREATE OR REPLACE FUNCTION template.update_telegram_config(
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_bot_token text DEFAULT NULL,
    p_bot_username text DEFAULT NULL,
    p_auth_settings jsonb DEFAULT NULL,
    p_rate_limits jsonb DEFAULT NULL,
    p_config jsonb DEFAULT NULL,
    p_webhook_secret text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_channel_id UUID;
    v_current_config JSONB;
BEGIN
    SELECT id, config INTO v_channel_id, v_current_config
    FROM template.messaging_channels
    WHERE channel_type = 'telegram'
    LIMIT 1;
    
    IF v_channel_id IS NULL THEN
        -- Create new telegram channel config
        INSERT INTO template.messaging_channels (
            channel_type,
            provider,
            provider_type,
            is_enabled,
            auth_settings,
            rate_limits,
            config,
            webhook_secret
        ) VALUES (
            'telegram',
            'telegram_bot',
            COALESCE(p_provider_type, 'telegram_bot'),
            COALESCE(p_is_enabled, false),
            COALESCE(p_auth_settings, '{"allow_guest_tickets": true, "session_timeout_minutes": 30}'::jsonb),
            COALESCE(p_rate_limits, '{"messages_per_second": 30, "messages_per_chat_per_second": 1}'::jsonb),
            COALESCE(p_config, jsonb_build_object(
                'bot_token', p_bot_token,
                'bot_username', p_bot_username
            )),
            p_webhook_secret
        );
    ELSE
        -- Build updated config
        v_current_config := COALESCE(v_current_config, '{}'::jsonb);
        IF p_bot_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('bot_token', p_bot_token);
        END IF;
        IF p_bot_username IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('bot_username', p_bot_username);
        END IF;
        IF p_config IS NOT NULL THEN
            v_current_config := v_current_config || p_config;
        END IF;
        
        -- Update existing config
        UPDATE template.messaging_channels
        SET
            provider_type = COALESCE(p_provider_type, provider_type),
            is_enabled = COALESCE(p_is_enabled, is_enabled),
            auth_settings = COALESCE(p_auth_settings, auth_settings),
            rate_limits = COALESCE(p_rate_limits, rate_limits),
            config = v_current_config,
            webhook_secret = COALESCE(p_webhook_secret, webhook_secret),
            updated_at = now()
        WHERE id = v_channel_id;
    END IF;
    
    RETURN TRUE;
END;
$function$;

-- Template function for check_telegram_processed (deduplication)
CREATE OR REPLACE FUNCTION template.check_telegram_processed(p_message_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM template.processed_telegram_messages
        WHERE message_id = p_message_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_telegram_processed
CREATE OR REPLACE FUNCTION template.mark_telegram_processed(
    p_message_id text,
    p_contact_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO template.processed_telegram_messages (message_id, contact_id)
    VALUES (p_message_id, p_contact_id)
    ON CONFLICT (message_id) DO NOTHING;
END;
$function$;

-- Template function for cleanup_processed_telegram_messages
CREATE OR REPLACE FUNCTION template.cleanup_processed_telegram_messages()
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM template.processed_telegram_messages
    WHERE processed_at < now() - interval '24 hours';
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Template function for create_telegram_session
CREATE OR REPLACE FUNCTION template.create_telegram_session(
    p_contact_id uuid,
    p_session_timeout_minutes integer DEFAULT 30
)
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
$function$;

-- Template function for get_telegram_contact_by_id
CREATE OR REPLACE FUNCTION template.get_telegram_contact_by_id(p_contact_id uuid)
RETURNS TABLE(
    id uuid,
    telegram_chat_id character varying,
    username character varying,
    first_name character varying,
    last_name character varying,
    display_name character varying,
    auth_status character varying,
    user_id uuid,
    customer_name character varying,
    customer_email character varying,
    last_message_at timestamp with time zone,
    current_session_id uuid,
    total_messages integer,
    total_sessions integer
)
LANGUAGE plpgsql
SET search_path TO 'template'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        tc.id,
        tc.telegram_chat_id,
        tc.username,
        tc.first_name,
        tc.last_name,
        tc.display_name,
        tc.auth_status,
        tc.user_id,
        COALESCE(u.full_name, tc.display_name) as customer_name,
        u.email as customer_email,
        tc.last_message_at,
        tc.current_session_id,
        tc.total_messages,
        tc.total_sessions
    FROM template.telegram_contacts tc
    LEFT JOIN template.users u ON tc.user_id = u.id
    WHERE tc.id = p_contact_id;
END;
$function$;

-- Template function for list_telegram_contacts
CREATE OR REPLACE FUNCTION template.list_telegram_contacts(
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    telegram_chat_id character varying,
    username character varying,
    first_name character varying,
    last_name character varying,
    display_name character varying,
    auth_status character varying,
    last_message_at timestamp with time zone,
    total_messages integer,
    user_id uuid
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'template'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        tc.id,
        tc.telegram_chat_id,
        tc.username,
        tc.first_name,
        tc.last_name,
        tc.display_name,
        tc.auth_status,
        tc.last_message_at,
        tc.total_messages,
        tc.user_id
    FROM template.telegram_contacts tc
    WHERE tc.total_messages > 0
    ORDER BY tc.last_message_at DESC NULLS LAST
    LIMIT p_limit;
END;
$function$;

-- Template function for get_telegram_conversation
CREATE OR REPLACE FUNCTION template.get_telegram_conversation(
    p_contact_id uuid,
    p_limit integer DEFAULT 100
)
RETURNS TABLE(
    id uuid,
    session_id uuid,
    role character varying,
    content text,
    delivery_status character varying,
    created_at timestamp with time zone,
    agent_id uuid
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'template'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        cm.id,
        cm.session_id,
        cm.role,
        cm.content,
        cm.delivery_status,
        cm.created_at,
        cm.agent_id
    FROM template.chat_messages cm
    INNER JOIN template.chat_sessions cs ON cm.session_id = cs.id
    WHERE cs.telegram_contact_id = p_contact_id
    ORDER BY cm.created_at ASC
    LIMIT p_limit;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper for get_telegram_config
CREATE OR REPLACE FUNCTION public.get_telegram_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    bot_token text,
    bot_username text,
    auth_settings jsonb,
    rate_limits jsonb,
    config jsonb,
    webhook_secret text,
    tenant_schema_name text
)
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
        'SELECT 
            mc.id,
            mc.provider_type::text,
            mc.is_enabled,
            (mc.config->>''bot_token'')::text as bot_token,
            (mc.config->>''bot_username'')::text as bot_username,
            mc.auth_settings,
            mc.rate_limits,
            mc.config,
            mc.webhook_secret::text,
            %L::text as tenant_schema_name
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = ''telegram''
         LIMIT 1',
        v_schema, v_schema
    );
END;
$function$;

-- NOTE: Telegram does NOT need a get_telegram_channel_by_bot_token function
-- (equivalent of get_messenger_channel_by_page_id) because Telegram webhooks
-- use a URL query parameter (?tenant_id=<UUID>) for tenant identification.
-- The tenant_id is embedded in the webhook URL when calling setWebhook.

-- Public wrapper for resolve_telegram_contact
CREATE OR REPLACE FUNCTION public.resolve_telegram_contact(
    p_tenant_id uuid,
    p_chat_id text,
    p_username text DEFAULT NULL,
    p_first_name text DEFAULT NULL,
    p_last_name text DEFAULT NULL
)
RETURNS TABLE(
    contact_id uuid,
    user_id uuid,
    auth_status text,
    customer_name text,
    customer_email text,
    recent_tickets jsonb,
    is_new_contact boolean,
    current_session_id uuid
)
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
        'SELECT * FROM %I.resolve_telegram_contact($1, $2, $3, $4)',
        v_schema
    ) USING p_chat_id, p_username, p_first_name, p_last_name;
END;
$function$;

-- Public wrapper for update_telegram_config
CREATE OR REPLACE FUNCTION public.update_telegram_config(
    p_tenant_id uuid,
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_bot_token text DEFAULT NULL,
    p_bot_username text DEFAULT NULL,
    p_auth_settings jsonb DEFAULT NULL,
    p_rate_limits jsonb DEFAULT NULL,
    p_config jsonb DEFAULT NULL,
    p_webhook_secret text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result BOOLEAN;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.update_telegram_config($1, $2, $3, $4, $5, $6, $7, $8)',
        v_schema
    ) INTO v_result
    USING p_provider_type, p_is_enabled, p_bot_token, p_bot_username, 
          p_auth_settings, p_rate_limits, p_config, p_webhook_secret;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for check_telegram_processed
CREATE OR REPLACE FUNCTION public.check_telegram_processed(
    p_tenant_id uuid,
    p_message_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result BOOLEAN;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.check_telegram_processed($1)',
        v_schema
    ) INTO v_result USING p_message_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_telegram_processed
CREATE OR REPLACE FUNCTION public.mark_telegram_processed(
    p_tenant_id uuid,
    p_message_id text,
    p_contact_id uuid
)
RETURNS void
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
    
    EXECUTE format(
        'SELECT %I.mark_telegram_processed($1, $2)',
        v_schema
    ) USING p_message_id, p_contact_id;
END;
$function$;

-- Public wrapper for cleanup_processed_telegram_messages
CREATE OR REPLACE FUNCTION public.cleanup_processed_telegram_messages(
    p_tenant_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result INTEGER;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.cleanup_processed_telegram_messages()',
        v_schema
    ) INTO v_result;
    
    RETURN COALESCE(v_result, 0);
END;
$function$;

-- Public wrapper for create_telegram_session
CREATE OR REPLACE FUNCTION public.create_telegram_session(
    p_tenant_id uuid,
    p_contact_id uuid,
    p_session_timeout_minutes integer DEFAULT 30
)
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
$function$;

-- Public wrapper for get_telegram_contact_by_id
CREATE OR REPLACE FUNCTION public.get_telegram_contact_by_id(
    p_tenant_id uuid,
    p_contact_id uuid
)
RETURNS TABLE(
    id uuid,
    telegram_chat_id character varying,
    username character varying,
    first_name character varying,
    last_name character varying,
    display_name character varying,
    auth_status character varying,
    user_id uuid,
    customer_name character varying,
    customer_email character varying,
    last_message_at timestamp with time zone,
    current_session_id uuid,
    total_messages integer,
    total_sessions integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_schema_name TEXT;
BEGIN
    -- Get schema for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_telegram_contact_by_id($1)',
        v_schema_name
    ) USING p_contact_id;
END;
$function$;

-- Public wrapper for list_telegram_contacts
CREATE OR REPLACE FUNCTION public.list_telegram_contacts(
    p_tenant_id uuid,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    telegram_chat_id character varying,
    username character varying,
    first_name character varying,
    last_name character varying,
    display_name character varying,
    auth_status character varying,
    last_message_at timestamp with time zone,
    total_messages integer,
    user_id uuid
)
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
        'SELECT * FROM %I.list_telegram_contacts($1)',
        v_schema
    ) USING p_limit;
END;
$function$;

-- Public wrapper for get_telegram_conversation
CREATE OR REPLACE FUNCTION public.get_telegram_conversation(
    p_tenant_id uuid,
    p_contact_id uuid,
    p_limit integer DEFAULT 100
)
RETURNS TABLE(
    id uuid,
    session_id uuid,
    role character varying,
    content text,
    delivery_status character varying,
    created_at timestamp with time zone,
    agent_id uuid
)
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
        'SELECT * FROM %I.get_telegram_conversation($1, $2)',
        v_schema
    ) USING p_contact_id, p_limit;
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant execute permissions on public functions
GRANT EXECUTE ON FUNCTION public.get_telegram_config(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_telegram_contact(uuid, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_telegram_config(uuid, text, boolean, text, text, jsonb, jsonb, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_telegram_processed(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_telegram_processed(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_processed_telegram_messages(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_telegram_session(uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_telegram_contact_by_id(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_telegram_contacts(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_telegram_conversation(uuid, uuid, integer) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║     TELEGRAM TABLES AND FUNCTIONS CREATED SUCCESSFULLY      ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                            ║';
    RAISE NOTICE '║    - template.telegram_contacts                             ║';
    RAISE NOTICE '║    - template.processed_telegram_messages                   ║';
    RAISE NOTICE '║    - template.telegram_message_queue                        ║';
    RAISE NOTICE '║                                                             ║';
    RAISE NOTICE '║  Columns Added:                                             ║';
    RAISE NOTICE '║    - template.chat_sessions.telegram_contact_id             ║';
    RAISE NOTICE '║    - template.tickets.telegram_contact_id                   ║';
    RAISE NOTICE '║                                                             ║';
    RAISE NOTICE '║  Functions Created (template schema):                       ║';
    RAISE NOTICE '║    - get_telegram_config()                                  ║';
    RAISE NOTICE '║    - resolve_telegram_contact(chat_id, username, ...)       ║';
    RAISE NOTICE '║    - update_telegram_config(...)                            ║';
    RAISE NOTICE '║    - check_telegram_processed(message_id)                   ║';
    RAISE NOTICE '║    - mark_telegram_processed(message_id, contact_id)        ║';
    RAISE NOTICE '║    - cleanup_processed_telegram_messages()                  ║';
    RAISE NOTICE '║    - create_telegram_session(contact_id, timeout)           ║';
    RAISE NOTICE '║    - get_telegram_contact_by_id(contact_id)                 ║';
    RAISE NOTICE '║    - list_telegram_contacts(limit)                          ║';
    RAISE NOTICE '║    - get_telegram_conversation(contact_id, limit)           ║';
    RAISE NOTICE '║                                                             ║';
    RAISE NOTICE '║  Functions Created (public schema wrappers):                ║';
    RAISE NOTICE '║    - get_telegram_config(tenant_id)                         ║';
    RAISE NOTICE '║    - resolve_telegram_contact(tenant_id, chat_id, ...)      ║';
    RAISE NOTICE '║    - update_telegram_config(tenant_id, ...)                 ║';
    RAISE NOTICE '║    - check_telegram_processed(tenant_id, message_id)        ║';
    RAISE NOTICE '║    - mark_telegram_processed(tenant_id, message_id, ...)    ║';
    RAISE NOTICE '║    - cleanup_processed_telegram_messages(tenant_id)         ║';
    RAISE NOTICE '║    - create_telegram_session(tenant_id, contact_id, ...)    ║';
    RAISE NOTICE '║    - get_telegram_contact_by_id(tenant_id, contact_id)      ║';
    RAISE NOTICE '║    - list_telegram_contacts(tenant_id, limit)               ║';
    RAISE NOTICE '║    - get_telegram_conversation(tenant_id, contact_id, ...)  ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
