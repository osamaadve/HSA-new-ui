-- =====================================================
-- INSTAGRAM TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for Instagram DM integration
-- Reference: Messenger implementation (messenger_contacts, processed_messenger_messages)
-- 
-- Features Supported:
--   - Instagram DM messaging
--   - Story mentions and replies
--   - Private replies to comments (one message per comment)
--   - Comment webhook tracking
-- =====================================================

-- =====================================================
-- TENANT_TAIZ SCHEMA TABLES
-- =====================================================

-- Create instagram_contacts table (mirrors messenger_contacts with Instagram-specific fields)
CREATE TABLE IF NOT EXISTS tenant_taiz.instagram_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    igsid character varying(100) NOT NULL,  -- Instagram-Scoped User ID (unique per IG Business Account)
    user_id uuid,                            -- Link to users table when authenticated
    username character varying(100),         -- Instagram username (may be null if not provided)
    display_name character varying(100),     -- Display name from profile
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
    CONSTRAINT instagram_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT instagram_contacts_igsid_key UNIQUE (igsid)
);

-- Indexes for instagram_contacts
CREATE INDEX IF NOT EXISTS idx_instagram_contacts_igsid ON tenant_taiz.instagram_contacts(igsid);
CREATE INDEX IF NOT EXISTS idx_instagram_contacts_username ON tenant_taiz.instagram_contacts(username);
CREATE INDEX IF NOT EXISTS idx_instagram_contacts_user_id ON tenant_taiz.instagram_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_instagram_contacts_auth_status ON tenant_taiz.instagram_contacts(auth_status);

-- Create processed_instagram_messages table (for deduplication)
CREATE TABLE IF NOT EXISTS tenant_taiz.processed_instagram_messages (
    message_id character varying(100) NOT NULL,
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_instagram_messages_pkey PRIMARY KEY (message_id)
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_processed_instagram_messages_processed_at 
    ON tenant_taiz.processed_instagram_messages(processed_at);

-- Create instagram_private_replies table (track one message per comment)
CREATE TABLE IF NOT EXISTS tenant_taiz.instagram_private_replies (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    comment_id character varying(100) NOT NULL,
    media_id character varying(100),
    contact_id uuid,
    message_id character varying(100),
    replied_at timestamp with time zone DEFAULT now(),
    CONSTRAINT instagram_private_replies_pkey PRIMARY KEY (id),
    CONSTRAINT instagram_private_replies_comment_key UNIQUE (comment_id)
);

-- Index for private replies lookup
CREATE INDEX IF NOT EXISTS idx_instagram_private_replies_comment_id 
    ON tenant_taiz.instagram_private_replies(comment_id);

-- Create instagram_message_queue table (for reliable delivery with retries)
CREATE TABLE IF NOT EXISTS tenant_taiz.instagram_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    igsid character varying(100) NOT NULL,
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
    CONSTRAINT instagram_message_queue_pkey PRIMARY KEY (id)
);

-- Indexes for message queue
CREATE INDEX IF NOT EXISTS idx_instagram_message_queue_status ON tenant_taiz.instagram_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_instagram_message_queue_scheduled_at ON tenant_taiz.instagram_message_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_instagram_message_queue_igsid ON tenant_taiz.instagram_message_queue(igsid);

-- Add instagram_contact_id column to chat_sessions if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'chat_sessions' 
        AND column_name = 'instagram_contact_id'
    ) THEN
        ALTER TABLE tenant_taiz.chat_sessions ADD COLUMN instagram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_instagram_contact_id 
            ON tenant_taiz.chat_sessions(instagram_contact_id);
    END IF;
END $$;

-- Add instagram_contact_id column to tickets if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'tickets' 
        AND column_name = 'instagram_contact_id'
    ) THEN
        ALTER TABLE tenant_taiz.tickets ADD COLUMN instagram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_tickets_instagram_contact_id 
            ON tenant_taiz.tickets(instagram_contact_id);
    END IF;
END $$;

-- Update chat_sessions channel constraint to include 'instagram'
DO $$
BEGIN
    -- Drop existing constraint if exists
    ALTER TABLE tenant_taiz.chat_sessions DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;
    
    -- Add updated constraint with instagram
    ALTER TABLE tenant_taiz.chat_sessions 
        ADD CONSTRAINT chat_sessions_channel_check 
        CHECK (channel IN ('web', 'whatsapp', 'telegram', 'sms', 'messenger', 'instagram', 'tiktok'));
EXCEPTION
    WHEN OTHERS THEN
        -- Constraint may not exist in all schemas, ignore errors
        NULL;
END $$;

-- =====================================================
-- TENANT_TAIZ SCHEMA FUNCTIONS
-- =====================================================

-- Template function for get_instagram_config
CREATE OR REPLACE FUNCTION tenant_taiz.get_instagram_config()
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    instagram_business_account_id text,
    instagram_username text,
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
        (mc.config->>'instagram_business_account_id')::text,
        (mc.config->>'instagram_username')::text,
        mc.auth_settings,
        mc.rate_limits,
        mc.config,
        mc.webhook_secret::text
    FROM tenant_taiz.messaging_channels mc
    WHERE mc.channel_type = 'instagram'
    LIMIT 1;
END;
$function$;

-- Template function for resolve_instagram_contact
CREATE OR REPLACE FUNCTION tenant_taiz.resolve_instagram_contact(
    p_igsid text,
    p_username text DEFAULT NULL,
    p_display_name text DEFAULT NULL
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
BEGIN
    -- Try to find existing contact by IGSID
    SELECT ic.id, ic.user_id, ic.auth_status, ic.current_session_id
    INTO v_contact_id, v_user_id, v_auth_status, v_current_session
    FROM tenant_taiz.instagram_contacts ic
    WHERE ic.igsid = p_igsid;
    
    -- If not found, create new contact
    IF v_contact_id IS NULL THEN
        INSERT INTO tenant_taiz.instagram_contacts (igsid, username, display_name)
        VALUES (p_igsid, p_username, p_display_name)
        RETURNING 
            tenant_taiz.instagram_contacts.id,
            tenant_taiz.instagram_contacts.auth_status
        INTO v_contact_id, v_auth_status;
        
        v_is_new := TRUE;
    ELSE
        -- Update last message time and username if provided
        UPDATE tenant_taiz.instagram_contacts ic
        SET 
            last_message_at = now(),
            total_messages = ic.total_messages + 1,
            username = COALESCE(p_username, ic.username),
            display_name = COALESCE(p_display_name, ic.display_name),
            updated_at = now()
        WHERE ic.id = v_contact_id;
    END IF;
    
    -- If authenticated, get user details and ticket history
    IF v_user_id IS NOT NULL THEN
        SELECT u.full_name, u.email
        INTO v_customer_name, v_customer_email
        FROM tenant_taiz.users u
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
            FROM tenant_taiz.tickets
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

-- Template function for update_instagram_config
CREATE OR REPLACE FUNCTION tenant_taiz.update_instagram_config(
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_instagram_business_account_id text DEFAULT NULL,
    p_instagram_username text DEFAULT NULL,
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
    FROM tenant_taiz.messaging_channels
    WHERE channel_type = 'instagram'
    LIMIT 1;
    
    IF v_channel_id IS NULL THEN
        -- Create new instagram channel config
        INSERT INTO tenant_taiz.messaging_channels (
            channel_type,
            provider,
            provider_type,
            is_enabled,
            auth_settings,
            rate_limits,
            config,
            webhook_secret
        ) VALUES (
            'instagram',
            'meta_instagram',
            COALESCE(p_provider_type, 'meta_instagram'),
            COALESCE(p_is_enabled, false),
            COALESCE(p_auth_settings, '{"allow_guest_tickets": true, "session_timeout_minutes": 30}'::jsonb),
            COALESCE(p_rate_limits, '{"messages_per_second": 100, "media_per_second": 10}'::jsonb),
            COALESCE(p_config, jsonb_build_object(
                'instagram_business_account_id', p_instagram_business_account_id,
                'instagram_username', p_instagram_username,
                'page_access_token', p_page_access_token
            )),
            p_webhook_secret
        );
    ELSE
        -- Build updated config
        v_current_config := COALESCE(v_current_config, '{}'::jsonb);
        IF p_instagram_business_account_id IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('instagram_business_account_id', p_instagram_business_account_id);
        END IF;
        IF p_instagram_username IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('instagram_username', p_instagram_username);
        END IF;
        IF p_page_access_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('page_access_token', p_page_access_token);
        END IF;
        IF p_config IS NOT NULL THEN
            v_current_config := v_current_config || p_config;
        END IF;
        
        -- Update existing config
        UPDATE tenant_taiz.messaging_channels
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

-- Template function for check_instagram_processed (deduplication)
CREATE OR REPLACE FUNCTION tenant_taiz.check_instagram_processed(p_message_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM tenant_taiz.processed_instagram_messages
        WHERE message_id = p_message_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_instagram_processed
CREATE OR REPLACE FUNCTION tenant_taiz.mark_instagram_processed(
    p_message_id text,
    p_contact_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO tenant_taiz.processed_instagram_messages (message_id, contact_id)
    VALUES (p_message_id, p_contact_id)
    ON CONFLICT (message_id) DO NOTHING;
END;
$function$;

-- Template function for cleanup_processed_instagram_messages
CREATE OR REPLACE FUNCTION tenant_taiz.cleanup_processed_instagram_messages()
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM tenant_taiz.processed_instagram_messages
    WHERE processed_at < now() - interval '24 hours';
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Template function for check_private_reply_sent (prevent duplicate private replies)
CREATE OR REPLACE FUNCTION tenant_taiz.check_private_reply_sent(p_comment_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM tenant_taiz.instagram_private_replies
        WHERE comment_id = p_comment_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_private_reply_sent
CREATE OR REPLACE FUNCTION tenant_taiz.mark_private_reply_sent(
    p_comment_id text,
    p_media_id text,
    p_contact_id uuid,
    p_message_id text
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO tenant_taiz.instagram_private_replies (comment_id, media_id, contact_id, message_id)
    VALUES (p_comment_id, p_media_id, p_contact_id, p_message_id)
    ON CONFLICT (comment_id) DO NOTHING;
END;
$function$;

-- Template function for create_instagram_session
CREATE OR REPLACE FUNCTION tenant_taiz.create_instagram_session(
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
    SELECT ic.current_session_id, ic.user_id
    INTO v_current_session, v_user_id
    FROM tenant_taiz.instagram_contacts ic
    WHERE ic.id = p_contact_id;
    
    -- Check if current session is still valid
    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM tenant_taiz.chat_sessions cs
        WHERE cs.id = v_current_session;
        
        -- Session timeout check
        IF v_last_activity IS NOT NULL AND 
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            -- Session still valid, update timestamp
            UPDATE tenant_taiz.chat_sessions
            SET last_message_at = now()
            WHERE id = v_current_session;
            
            v_session_id := v_current_session;
        ELSE
            -- Session expired, end it
            UPDATE tenant_taiz.chat_sessions
            SET ended_at = now()
            WHERE id = v_current_session;
            
            v_current_session := NULL;
        END IF;
    END IF;
    
    -- Create new session if needed
    IF v_current_session IS NULL THEN
        INSERT INTO tenant_taiz.chat_sessions (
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
        UPDATE tenant_taiz.instagram_contacts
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

-- Template function for get_instagram_contact_by_id
CREATE OR REPLACE FUNCTION tenant_taiz.get_instagram_contact_by_id(p_contact_id uuid)
RETURNS TABLE(
    id uuid,
    igsid character varying,
    username character varying,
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
SET search_path TO 'tenant_taiz'
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        ic.id,
        ic.igsid,
        ic.username,
        ic.display_name,
        ic.auth_status,
        ic.user_id,
        COALESCE(u.full_name, ic.display_name) as customer_name,
        u.email as customer_email,
        ic.last_message_at,
        ic.current_session_id,
        ic.total_messages,
        ic.total_sessions
    FROM tenant_taiz.instagram_contacts ic
    LEFT JOIN tenant_taiz.users u ON ic.user_id = u.id
    WHERE ic.id = p_contact_id;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper for get_instagram_config
CREATE OR REPLACE FUNCTION public.get_instagram_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    instagram_business_account_id text,
    instagram_username text,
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
            (mc.config->>''instagram_business_account_id'')::text,
            (mc.config->>''instagram_username'')::text,
            mc.auth_settings,
            mc.rate_limits,
            mc.config,
            mc.webhook_secret::text,
            %L::text as tenant_schema_name
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = ''instagram''
         LIMIT 1',
        v_schema, v_schema
    );
END;
$function$;

-- Public function to get instagram channel by business account ID (searches all tenants)
CREATE OR REPLACE FUNCTION public.get_instagram_channel_by_account_id(p_instagram_business_account_id text)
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
             WHERE mc.channel_type = ''instagram'' 
             AND mc.config->>''instagram_business_account_id'' = $1
             LIMIT 1',
            v_tenant.schema_name
        );
        
        -- Execute query and check if channel exists
        BEGIN
            EXECUTE v_query INTO v_channel USING p_instagram_business_account_id;
            
            IF v_channel IS NOT NULL THEN
                -- Found a matching channel, return it
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := COALESCE(v_channel.provider_type, 'meta_instagram');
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

-- Public wrapper for resolve_instagram_contact
CREATE OR REPLACE FUNCTION public.resolve_instagram_contact(
    p_tenant_id uuid,
    p_igsid text,
    p_username text DEFAULT NULL,
    p_display_name text DEFAULT NULL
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
        'SELECT * FROM %I.resolve_instagram_contact($1, $2, $3)',
        v_schema
    ) USING p_igsid, p_username, p_display_name;
END;
$function$;

-- Public wrapper for update_instagram_config
CREATE OR REPLACE FUNCTION public.update_instagram_config(
    p_tenant_id uuid,
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_instagram_business_account_id text DEFAULT NULL,
    p_instagram_username text DEFAULT NULL,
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
        'SELECT %I.update_instagram_config($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        v_schema
    ) INTO v_result
    USING p_provider_type, p_is_enabled, p_instagram_business_account_id, p_instagram_username, 
          p_page_access_token, p_auth_settings, p_rate_limits, p_config, p_webhook_secret;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for check_instagram_processed
CREATE OR REPLACE FUNCTION public.check_instagram_processed(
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
        'SELECT %I.check_instagram_processed($1)',
        v_schema
    ) INTO v_result USING p_message_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_instagram_processed
CREATE OR REPLACE FUNCTION public.mark_instagram_processed(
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
        'SELECT %I.mark_instagram_processed($1, $2)',
        v_schema
    ) USING p_message_id, p_contact_id;
END;
$function$;

-- Public wrapper for check_private_reply_sent
CREATE OR REPLACE FUNCTION public.check_private_reply_sent(
    p_tenant_id uuid,
    p_comment_id text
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
        'SELECT %I.check_private_reply_sent($1)',
        v_schema
    ) INTO v_result USING p_comment_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_private_reply_sent
CREATE OR REPLACE FUNCTION public.mark_private_reply_sent(
    p_tenant_id uuid,
    p_comment_id text,
    p_media_id text,
    p_contact_id uuid,
    p_message_id text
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
        'SELECT %I.mark_private_reply_sent($1, $2, $3, $4)',
        v_schema
    ) USING p_comment_id, p_media_id, p_contact_id, p_message_id;
END;
$function$;

-- Public wrapper for create_instagram_session
CREATE OR REPLACE FUNCTION public.create_instagram_session(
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
        'SELECT * FROM %I.create_instagram_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;
END;
$function$;

-- Public wrapper for get_instagram_contact_by_id
CREATE OR REPLACE FUNCTION public.get_instagram_contact_by_id(
    p_tenant_id uuid,
    p_contact_id uuid
)
RETURNS TABLE(
    id uuid,
    igsid character varying,
    username character varying,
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
        'SELECT * FROM %I.get_instagram_contact_by_id($1)',
        v_schema
    ) USING p_contact_id;
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant execute permissions on public functions
GRANT EXECUTE ON FUNCTION public.get_instagram_config(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_instagram_channel_by_account_id(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_instagram_contact(uuid, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_instagram_config(uuid, text, boolean, text, text, text, jsonb, jsonb, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_instagram_processed(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_instagram_processed(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_private_reply_sent(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_private_reply_sent(uuid, text, text, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_instagram_session(uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_instagram_contact_by_id(uuid, uuid) TO authenticated, service_role;

-- =====================================================
-- END OF INSTAGRAM TABLES AND RPC FUNCTIONS
-- =====================================================
