-- =====================================================
-- MESSENGER TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for Facebook Messenger integration
-- Reference: WhatsApp implementation (whatsapp_contacts, processed_whatsapp_messages)
-- 
-- Gaps Addressed:
--   C1: get_messenger_config RPC
--   C2: get_messenger_channel_by_page_id RPC
--   C3: resolve_messenger_contact RPC
--   C4: messenger_contacts table
--   C5: update_messenger_config RPC
--   C7: Message deduplication table (processed_messenger_messages)
--   M1: messenger_contact_id column in chat_sessions
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- C4: Create messenger_contacts table (mirrors whatsapp_contacts)
CREATE TABLE IF NOT EXISTS template.messenger_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    psid character varying(100) NOT NULL,  -- Page-Scoped User ID (unique per page)
    user_id uuid,                           -- Link to users table when authenticated
    display_name character varying(100),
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
    CONSTRAINT messenger_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT messenger_contacts_psid_key UNIQUE (psid)
);

-- Indexes for messenger_contacts
CREATE INDEX IF NOT EXISTS idx_messenger_contacts_psid ON template.messenger_contacts(psid);
CREATE INDEX IF NOT EXISTS idx_messenger_contacts_user_id ON template.messenger_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_messenger_contacts_auth_status ON template.messenger_contacts(auth_status);

-- C7: Create processed_messenger_messages table (for deduplication)
CREATE TABLE IF NOT EXISTS template.processed_messenger_messages (
    message_id character varying(100) NOT NULL,
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_messenger_messages_pkey PRIMARY KEY (message_id)
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_processed_messenger_messages_processed_at 
    ON template.processed_messenger_messages(processed_at);

-- M5: Create messenger_message_queue table (for reliable delivery with retries)
CREATE TABLE IF NOT EXISTS template.messenger_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    psid character varying(100) NOT NULL,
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
    CONSTRAINT messenger_message_queue_pkey PRIMARY KEY (id)
);

-- Indexes for message queue
CREATE INDEX IF NOT EXISTS idx_messenger_message_queue_status ON template.messenger_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_messenger_message_queue_scheduled_at ON template.messenger_message_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_messenger_message_queue_psid ON template.messenger_message_queue(psid);

-- M8: Add channel column to chat_messages if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'chat_messages' 
        AND column_name = 'channel'
    ) THEN
        ALTER TABLE template.chat_messages ADD COLUMN channel character varying(30) DEFAULT 'web';
        CREATE INDEX IF NOT EXISTS idx_chat_messages_channel ON template.chat_messages(channel);
    END IF;
END $$;

-- M1: Add messenger_contact_id column to chat_sessions if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'chat_sessions' 
        AND column_name = 'messenger_contact_id'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN messenger_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_messenger_contact_id 
            ON template.chat_sessions(messenger_contact_id);
    END IF;
END $$;

-- M7: Add messenger_contact_id column to tickets if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'tickets' 
        AND column_name = 'messenger_contact_id'
    ) THEN
        ALTER TABLE template.tickets ADD COLUMN messenger_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_tickets_messenger_contact_id 
            ON template.tickets(messenger_contact_id);
    END IF;
END $$;

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- C1: Template function for get_messenger_config
CREATE OR REPLACE FUNCTION template.get_messenger_config()
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    page_id text,
    page_name text,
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
        (mc.config->>'page_id')::text as page_id,
        (mc.config->>'page_name')::text as page_name,
        mc.auth_settings,
        mc.rate_limits,
        mc.config,
        mc.webhook_secret::text
    FROM template.messaging_channels mc
    WHERE mc.channel_type = 'messenger'
    LIMIT 1;
END;
$function$;

-- C3: Template function for resolve_messenger_contact
CREATE OR REPLACE FUNCTION template.resolve_messenger_contact(
    p_psid text,
    p_display_name text DEFAULT NULL
)
RETURNS TABLE(
    contact_id uuid,
    user_id uuid,
    auth_status text,
    display_name text,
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
    v_display_name TEXT;
    v_customer_name TEXT;
    v_customer_email TEXT;
    v_is_new BOOLEAN := FALSE;
    v_current_session UUID;
    v_recent_tickets JSONB;
BEGIN
    -- Try to find existing contact by PSID
    SELECT mc.id, mc.user_id, mc.auth_status, mc.current_session_id, mc.display_name
    INTO v_contact_id, v_user_id, v_auth_status, v_current_session, v_display_name
    FROM template.messenger_contacts mc
    WHERE mc.psid = p_psid;
    
    -- If not found, create new contact
    IF v_contact_id IS NULL THEN
        INSERT INTO template.messenger_contacts (psid, display_name)
        VALUES (p_psid, p_display_name)
        RETURNING 
            template.messenger_contacts.id,
            template.messenger_contacts.auth_status,
            template.messenger_contacts.display_name
        INTO v_contact_id, v_auth_status, v_display_name;
        
        v_is_new := TRUE;
    ELSE
        -- Update last message time and display name if provided
        UPDATE template.messenger_contacts mc
        SET 
            last_message_at = now(),
            total_messages = mc.total_messages + 1,
            display_name = COALESCE(p_display_name, mc.display_name),
            updated_at = now()
        WHERE mc.id = v_contact_id
        RETURNING mc.display_name INTO v_display_name;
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
        v_display_name,
        v_customer_name,
        v_customer_email,
        v_recent_tickets,
        v_is_new,
        v_current_session;
END;
$function$;

-- C5: Template function for update_messenger_config
CREATE OR REPLACE FUNCTION template.update_messenger_config(
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_page_id text DEFAULT NULL,
    p_page_name text DEFAULT NULL,
    p_page_access_token text DEFAULT NULL,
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
    WHERE channel_type = 'messenger'
    LIMIT 1;
    
    IF v_channel_id IS NULL THEN
        -- Create new messenger channel config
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
            'messenger',
            'meta_messenger',
            COALESCE(p_provider_type, 'meta_messenger'),
            COALESCE(p_is_enabled, false),
            COALESCE(p_auth_settings, '{"allow_guest_tickets": true, "session_timeout_minutes": 30}'::jsonb),
            COALESCE(p_rate_limits, '{"messages_per_minute": 30, "messages_per_hour": 500}'::jsonb),
            COALESCE(p_config, jsonb_build_object(
                'page_id', p_page_id,
                'page_name', p_page_name,
                'page_access_token', p_page_access_token
            )),
            p_webhook_secret
        );
    ELSE
        -- Build updated config
        v_current_config := COALESCE(v_current_config, '{}'::jsonb);
        IF p_page_id IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('page_id', p_page_id);
        END IF;
        IF p_page_name IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('page_name', p_page_name);
        END IF;
        IF p_page_access_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('page_access_token', p_page_access_token);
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

-- Template function for check_messenger_processed (deduplication)
CREATE OR REPLACE FUNCTION template.check_messenger_processed(p_message_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM template.processed_messenger_messages
        WHERE message_id = p_message_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_messenger_processed
CREATE OR REPLACE FUNCTION template.mark_messenger_processed(
    p_message_id text,
    p_contact_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO template.processed_messenger_messages (message_id, contact_id)
    VALUES (p_message_id, p_contact_id)
    ON CONFLICT (message_id) DO NOTHING;
END;
$function$;

-- Template function for cleanup_processed_messenger_messages
CREATE OR REPLACE FUNCTION template.cleanup_processed_messenger_messages()
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM template.processed_messenger_messages
    WHERE processed_at < now() - interval '24 hours';
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Template function for create_messenger_session
CREATE OR REPLACE FUNCTION template.create_messenger_session(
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
$function$;

-- Template function for get_messenger_contact_by_id
CREATE OR REPLACE FUNCTION template.get_messenger_contact_by_id(p_contact_id uuid)
RETURNS TABLE(
    id uuid,
    psid character varying,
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
        mc.id,
        mc.psid,
        mc.display_name,
        mc.auth_status,
        mc.user_id,
        COALESCE(u.full_name, mc.display_name) as customer_name,
        u.email as customer_email,
        mc.last_message_at,
        mc.current_session_id,
        mc.total_messages,
        mc.total_sessions
    FROM template.messenger_contacts mc
    LEFT JOIN template.users u ON mc.user_id = u.id
    WHERE mc.id = p_contact_id;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- C1: Public wrapper for get_messenger_config
CREATE OR REPLACE FUNCTION public.get_messenger_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    page_id text,
    page_name text,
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
            (mc.config->>''page_id'')::text as page_id,
            (mc.config->>''page_name'')::text as page_name,
            mc.auth_settings,
            mc.rate_limits,
            mc.config,
            mc.webhook_secret::text,
            %L::text as tenant_schema_name
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = ''messenger''
         LIMIT 1',
        v_schema, v_schema
    );
END;
$function$;

-- C2: Public function to get messenger channel by page_id (searches all tenants)
CREATE OR REPLACE FUNCTION public.get_messenger_channel_by_page_id(p_page_id text)
RETURNS TABLE(
    tenant_id uuid,
    tenant_schema_name text,
    channel_id uuid,
    provider_type text,
    config jsonb,
    webhook_secret text,
    auth_settings jsonb,
    is_enabled boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_tenant RECORD;
    v_channel RECORD;
    v_query TEXT;
BEGIN
    -- Loop through ALL active tenants
    FOR v_tenant IN 
        SELECT id, schema_name 
        FROM public.tenants 
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        -- Build dynamic query for each tenant schema
        v_query := format(
            'SELECT 
                mc.id,
                mc.provider_type,
                mc.config,
                mc.webhook_secret,
                mc.auth_settings,
                mc.is_enabled
             FROM %I.messaging_channels mc
             WHERE mc.channel_type = ''messenger'' 
             AND mc.config->>''page_id'' = $1
             LIMIT 1',
            v_tenant.schema_name
        );
        
        -- Execute query and check if channel exists
        BEGIN
            EXECUTE v_query INTO v_channel USING p_page_id;
            
            IF v_channel IS NOT NULL THEN
                -- Found a matching channel, return it
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := COALESCE(v_channel.provider_type, 'meta_messenger');
                config := v_channel.config;
                webhook_secret := v_channel.webhook_secret;
                auth_settings := v_channel.auth_settings;
                is_enabled := v_channel.is_enabled;
                RETURN NEXT;
                RETURN; -- Return first match found
            END IF;
        EXCEPTION
            WHEN OTHERS THEN
                -- Skip tenants where messaging_channels table doesn't exist
                CONTINUE;
        END;
    END LOOP;
    
    -- No matching channel found in any tenant
    RETURN;
END;
$function$;

-- C3: Public wrapper for resolve_messenger_contact
CREATE OR REPLACE FUNCTION public.resolve_messenger_contact(
    p_tenant_id uuid,
    p_psid text,
    p_display_name text DEFAULT NULL
)
RETURNS TABLE(
    contact_id uuid,
    user_id uuid,
    auth_status text,
    display_name text,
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
        'SELECT * FROM %I.resolve_messenger_contact($1, $2)',
        v_schema
    ) USING p_psid, p_display_name;
END;
$function$;

-- C5: Public wrapper for update_messenger_config
CREATE OR REPLACE FUNCTION public.update_messenger_config(
    p_tenant_id uuid,
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_page_id text DEFAULT NULL,
    p_page_name text DEFAULT NULL,
    p_page_access_token text DEFAULT NULL,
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
        'SELECT %I.update_messenger_config($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        v_schema
    ) INTO v_result
    USING p_provider_type, p_is_enabled, p_page_id, p_page_name, 
          p_page_access_token, p_auth_settings, p_rate_limits, p_config, p_webhook_secret;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for check_messenger_processed
CREATE OR REPLACE FUNCTION public.check_messenger_processed(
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
        'SELECT %I.check_messenger_processed($1)',
        v_schema
    ) INTO v_result USING p_message_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_messenger_processed
CREATE OR REPLACE FUNCTION public.mark_messenger_processed(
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
        'SELECT %I.mark_messenger_processed($1, $2)',
        v_schema
    ) USING p_message_id, p_contact_id;
END;
$function$;

-- Public wrapper for create_messenger_session
CREATE OR REPLACE FUNCTION public.create_messenger_session(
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
        'SELECT * FROM %I.create_messenger_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;
END;
$function$;

-- Public wrapper for get_messenger_contact_by_id
CREATE OR REPLACE FUNCTION public.get_messenger_contact_by_id(
    p_tenant_id uuid,
    p_contact_id uuid
)
RETURNS TABLE(
    id uuid,
    psid character varying,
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
        'SELECT * FROM %I.get_messenger_contact_by_id($1)',
        v_schema_name
    ) USING p_contact_id;
END;
$function$;

-- =====================================================
-- DOCUMENTATION
-- =====================================================

COMMENT ON FUNCTION template.update_messenger_config IS 
'Updates Messenger channel configuration.
Supports dual-token architecture:
- page_access_token: Required for NPE (New Pages Experience) pages
- system_user_access_token: Passed via p_config, used for Classic Pages or to auto-generate page_access_token

The p_config parameter can contain:
- system_user_access_token: System User Access Token from Meta Business Suite
- app_secret: Facebook App Secret for webhook signature verification
- verify_token: Webhook verification token
- Any other custom configuration fields';

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║     MESSENGER TABLES AND FUNCTIONS CREATED SUCCESSFULLY      ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                             ║';
    RAISE NOTICE '║    - template.messenger_contacts                             ║';
    RAISE NOTICE '║    - template.processed_messenger_messages                   ║';
    RAISE NOTICE '║    - template.messenger_message_queue                        ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Columns Added:                                              ║';
    RAISE NOTICE '║    - template.chat_sessions.messenger_contact_id             ║';
    RAISE NOTICE '║    - template.tickets.messenger_contact_id                   ║';
    RAISE NOTICE '║    - template.chat_messages.channel (if missing)             ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Functions Created (template schema):                        ║';
    RAISE NOTICE '║    - get_messenger_config()                                  ║';
    RAISE NOTICE '║    - resolve_messenger_contact(psid, display_name)           ║';
    RAISE NOTICE '║    - update_messenger_config(...)                            ║';
    RAISE NOTICE '║    - check_messenger_processed(message_id)                   ║';
    RAISE NOTICE '║    - mark_messenger_processed(message_id, contact_id)        ║';
    RAISE NOTICE '║    - cleanup_processed_messenger_messages()                  ║';
    RAISE NOTICE '║    - create_messenger_session(contact_id, timeout)           ║';
    RAISE NOTICE '║    - get_messenger_contact_by_id(contact_id)                 ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Functions Created (public schema wrappers):                 ║';
    RAISE NOTICE '║    - get_messenger_config(tenant_id)                         ║';
    RAISE NOTICE '║    - get_messenger_channel_by_page_id(page_id)               ║';
    RAISE NOTICE '║    - resolve_messenger_contact(tenant_id, psid, name)        ║';
    RAISE NOTICE '║    - update_messenger_config(tenant_id, ...)                 ║';
    RAISE NOTICE '║    - check_messenger_processed(tenant_id, message_id)        ║';
    RAISE NOTICE '║    - mark_messenger_processed(tenant_id, message_id, ...)    ║';
    RAISE NOTICE '║    - create_messenger_session(tenant_id, contact_id, ...)    ║';
    RAISE NOTICE '║    - get_messenger_contact_by_id(tenant_id, contact_id)      ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
