-- =====================================================
-- TIKTOK TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for TikTok Business API integration
-- Reference: Telegram/Instagram implementation patterns
-- 
-- TikTok-Specific Notes:
--   - Uses open_id (unique per TikTok app) as primary identifier
--   - OAuth 2.0 authentication with refresh tokens
--   - Supports DMs (when API approved) and comment responses
--   - union_id available for cross-app user identification
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- Create tiktok_contacts table (mirrors telegram_contacts with TikTok-specific fields)
CREATE TABLE IF NOT EXISTS template.tiktok_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    open_id character varying(100) NOT NULL,        -- TikTok Open ID (unique per app)
    union_id character varying(100),                 -- TikTok Union ID (cross-app identifier)
    user_id uuid,                                    -- Link to users table when authenticated
    username character varying(100),                 -- TikTok @username (unique_id)
    display_name character varying(200),             -- TikTok display name
    avatar_url text,                                 -- Profile picture URL
    avatar_url_100 text,                             -- 100x100 avatar
    bio_description text,                            -- User bio
    profile_deep_link text,                          -- Deep link to TikTok profile
    is_verified boolean DEFAULT false,               -- Blue checkmark status
    follower_count integer DEFAULT 0,
    following_count integer DEFAULT 0,
    likes_count integer DEFAULT 0,
    video_count integer DEFAULT 0,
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
    CONSTRAINT tiktok_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT tiktok_contacts_open_id_key UNIQUE (open_id)
);

-- Indexes for tiktok_contacts
CREATE INDEX IF NOT EXISTS idx_tiktok_contacts_open_id ON template.tiktok_contacts(open_id);
CREATE INDEX IF NOT EXISTS idx_tiktok_contacts_union_id ON template.tiktok_contacts(union_id);
CREATE INDEX IF NOT EXISTS idx_tiktok_contacts_username ON template.tiktok_contacts(username);
CREATE INDEX IF NOT EXISTS idx_tiktok_contacts_user_id ON template.tiktok_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_tiktok_contacts_auth_status ON template.tiktok_contacts(auth_status);

-- Trigger for updated_at on tiktok_contacts
CREATE OR REPLACE TRIGGER set_tiktok_contacts_updated_at
    BEFORE UPDATE ON template.tiktok_contacts
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- Create processed_tiktok_messages table (for deduplication)
CREATE TABLE IF NOT EXISTS template.processed_tiktok_messages (
    message_id character varying(100) NOT NULL,  -- TikTok message/event ID
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_tiktok_messages_pkey PRIMARY KEY (message_id)
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_processed_tiktok_messages_processed_at 
    ON template.processed_tiktok_messages(processed_at);

-- Create tiktok_message_queue table (for reliable delivery with retries)
CREATE TABLE IF NOT EXISTS template.tiktok_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    open_id character varying(100) NOT NULL,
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
    CONSTRAINT tiktok_message_queue_pkey PRIMARY KEY (id)
);

-- Indexes for message queue
CREATE INDEX IF NOT EXISTS idx_tiktok_message_queue_status ON template.tiktok_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_tiktok_message_queue_scheduled_at ON template.tiktok_message_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_tiktok_message_queue_open_id ON template.tiktok_message_queue(open_id);

-- Create tiktok_comments table (for tracking comment interactions)
CREATE TABLE IF NOT EXISTS template.tiktok_comments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    comment_id character varying(100) NOT NULL UNIQUE,
    video_id character varying(100) NOT NULL,
    parent_comment_id character varying(100),        -- For reply threads
    from_open_id character varying(100),
    from_username character varying(100),
    from_display_name character varying(200),
    message text NOT NULL,
    replied_at timestamp with time zone,
    reply_message text,
    reply_comment_id character varying(100),
    status character varying(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'replied', 'ignored', 'hidden')),
    ticket_id uuid,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now()
);

-- Indexes for tiktok_comments
CREATE INDEX IF NOT EXISTS idx_tiktok_comments_comment_id ON template.tiktok_comments(comment_id);
CREATE INDEX IF NOT EXISTS idx_tiktok_comments_video_id ON template.tiktok_comments(video_id);
CREATE INDEX IF NOT EXISTS idx_tiktok_comments_status ON template.tiktok_comments(status);
CREATE INDEX IF NOT EXISTS idx_tiktok_comments_from_open_id ON template.tiktok_comments(from_open_id);

-- Add tiktok_contact_id column to chat_sessions if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'chat_sessions' 
        AND column_name = 'tiktok_contact_id'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN tiktok_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_tiktok_contact_id 
            ON template.chat_sessions(tiktok_contact_id);
    END IF;
END $$;

-- Add tiktok_contact_id column to tickets if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'tickets' 
        AND column_name = 'tiktok_contact_id'
    ) THEN
        ALTER TABLE template.tickets ADD COLUMN tiktok_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_tickets_tiktok_contact_id 
            ON template.tickets(tiktok_contact_id);
    END IF;
END $$;

-- Update chat_sessions channel constraint to include 'tiktok' (if not already)
DO $$
BEGIN
    -- Drop existing constraint if exists
    ALTER TABLE template.chat_sessions DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;
    
    -- Add updated constraint with tiktok
    ALTER TABLE template.chat_sessions 
        ADD CONSTRAINT chat_sessions_channel_check 
        CHECK (channel IN ('web', 'whatsapp', 'telegram', 'sms', 'messenger', 'instagram', 'tiktok'));
EXCEPTION
    WHEN OTHERS THEN
        -- Constraint may not exist in all schemas, ignore errors
        NULL;
END $$;

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Template function for get_tiktok_config
CREATE OR REPLACE FUNCTION template.get_tiktok_config()
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    client_key text,
    business_id text,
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
        (mc.config->>'client_key')::text as client_key,
        (mc.config->>'business_id')::text as business_id,
        mc.auth_settings,
        mc.rate_limits,
        mc.config,
        mc.webhook_secret::text
    FROM template.messaging_channels mc
    WHERE mc.channel_type = 'tiktok'
    LIMIT 1;
END;
$function$;

-- Template function for resolve_tiktok_contact
CREATE OR REPLACE FUNCTION template.resolve_tiktok_contact(
    p_open_id text,
    p_username text DEFAULT NULL,
    p_display_name text DEFAULT NULL,
    p_union_id text DEFAULT NULL,
    p_avatar_url text DEFAULT NULL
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
    -- Build display name
    v_display_name := COALESCE(p_display_name, p_username, 'TikTok User');

    -- Try to find existing contact by open_id
    SELECT tc.id, tc.user_id, tc.auth_status, tc.current_session_id
    INTO v_contact_id, v_user_id, v_auth_status, v_current_session
    FROM template.tiktok_contacts tc
    WHERE tc.open_id = p_open_id;
    
    -- If not found, create new contact
    IF v_contact_id IS NULL THEN
        INSERT INTO template.tiktok_contacts (open_id, union_id, username, display_name, avatar_url)
        VALUES (p_open_id, p_union_id, p_username, v_display_name, p_avatar_url)
        RETURNING 
            template.tiktok_contacts.id,
            template.tiktok_contacts.auth_status
        INTO v_contact_id, v_auth_status;
        
        v_is_new := TRUE;
    ELSE
        -- Update last message time and profile info if provided
        UPDATE template.tiktok_contacts tc
        SET 
            last_message_at = now(),
            total_messages = tc.total_messages + 1,
            username = COALESCE(p_username, tc.username),
            display_name = COALESCE(p_display_name, tc.display_name),
            union_id = COALESCE(p_union_id, tc.union_id),
            avatar_url = COALESCE(p_avatar_url, tc.avatar_url),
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

-- Template function for update_tiktok_config
CREATE OR REPLACE FUNCTION template.update_tiktok_config(
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_client_key text DEFAULT NULL,
    p_client_secret text DEFAULT NULL,
    p_business_id text DEFAULT NULL,
    p_access_token text DEFAULT NULL,
    p_refresh_token text DEFAULT NULL,
    p_token_expires_at timestamp with time zone DEFAULT NULL,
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
    WHERE channel_type = 'tiktok'
    LIMIT 1;
    
    IF v_channel_id IS NULL THEN
        -- Create new tiktok channel config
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
            'tiktok',
            'tiktok_business',
            COALESCE(p_provider_type, 'tiktok_business'),
            COALESCE(p_is_enabled, false),
            COALESCE(p_auth_settings, '{"allow_guest_tickets": true, "session_timeout_minutes": 30}'::jsonb),
            COALESCE(p_rate_limits, '{"messages_per_second": 10, "requests_per_minute": 600}'::jsonb),
            COALESCE(p_config, jsonb_build_object(
                'client_key', p_client_key,
                'client_secret', p_client_secret,
                'business_id', p_business_id,
                'access_token', p_access_token,
                'refresh_token', p_refresh_token,
                'token_expires_at', p_token_expires_at
            )),
            p_webhook_secret
        );
    ELSE
        -- Build updated config
        v_current_config := COALESCE(v_current_config, '{}'::jsonb);
        IF p_client_key IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('client_key', p_client_key);
        END IF;
        IF p_client_secret IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('client_secret', p_client_secret);
        END IF;
        IF p_business_id IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('business_id', p_business_id);
        END IF;
        IF p_access_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('access_token', p_access_token);
        END IF;
        IF p_refresh_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('refresh_token', p_refresh_token);
        END IF;
        IF p_token_expires_at IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('token_expires_at', p_token_expires_at);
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

-- Template function for check_tiktok_processed (deduplication)
CREATE OR REPLACE FUNCTION template.check_tiktok_processed(p_message_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM template.processed_tiktok_messages
        WHERE message_id = p_message_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_tiktok_processed
CREATE OR REPLACE FUNCTION template.mark_tiktok_processed(
    p_message_id text,
    p_contact_id uuid
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO template.processed_tiktok_messages (message_id, contact_id)
    VALUES (p_message_id, p_contact_id)
    ON CONFLICT (message_id) DO NOTHING;
END;
$function$;

-- Template function for cleanup_processed_tiktok_messages
CREATE OR REPLACE FUNCTION template.cleanup_processed_tiktok_messages()
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM template.processed_tiktok_messages
    WHERE processed_at < now() - interval '24 hours';
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Template function for create_tiktok_session
CREATE OR REPLACE FUNCTION template.create_tiktok_session(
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
$function$;

-- Template function for get_tiktok_contact_by_id
CREATE OR REPLACE FUNCTION template.get_tiktok_contact_by_id(p_contact_id uuid)
RETURNS TABLE(
    id uuid,
    open_id character varying,
    union_id character varying,
    username character varying,
    display_name character varying,
    avatar_url text,
    is_verified boolean,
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
        tc.open_id,
        tc.union_id,
        tc.username,
        tc.display_name,
        tc.avatar_url,
        tc.is_verified,
        tc.auth_status,
        tc.user_id,
        COALESCE(u.full_name, tc.display_name) as customer_name,
        u.email as customer_email,
        tc.last_message_at,
        tc.current_session_id,
        tc.total_messages,
        tc.total_sessions
    FROM template.tiktok_contacts tc
    LEFT JOIN template.users u ON tc.user_id = u.id
    WHERE tc.id = p_contact_id;
END;
$function$;

-- Template function for list_tiktok_contacts
CREATE OR REPLACE FUNCTION template.list_tiktok_contacts(
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    open_id character varying,
    username character varying,
    display_name character varying,
    avatar_url text,
    is_verified boolean,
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
        tc.open_id,
        tc.username,
        tc.display_name,
        tc.avatar_url,
        tc.is_verified,
        tc.auth_status,
        tc.last_message_at,
        tc.total_messages,
        tc.user_id
    FROM template.tiktok_contacts tc
    WHERE tc.total_messages > 0
    ORDER BY tc.last_message_at DESC NULLS LAST
    LIMIT p_limit;
END;
$function$;

-- Template function for get_tiktok_conversation
CREATE OR REPLACE FUNCTION template.get_tiktok_conversation(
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
    WHERE cs.tiktok_contact_id = p_contact_id
    ORDER BY cm.created_at ASC
    LIMIT p_limit;
END;
$function$;

-- Template function for upsert_tiktok_comment
CREATE OR REPLACE FUNCTION template.upsert_tiktok_comment(
    p_comment_id text,
    p_video_id text,
    p_from_open_id text,
    p_from_username text,
    p_from_display_name text,
    p_message text,
    p_parent_comment_id text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id UUID;
BEGIN
    INSERT INTO template.tiktok_comments (
        comment_id, video_id, from_open_id, from_username, 
        from_display_name, message, parent_comment_id
    ) VALUES (
        p_comment_id, p_video_id, p_from_open_id, p_from_username,
        p_from_display_name, p_message, p_parent_comment_id
    )
    ON CONFLICT (comment_id) DO UPDATE SET
        message = EXCLUDED.message,
        from_display_name = COALESCE(EXCLUDED.from_display_name, template.tiktok_comments.from_display_name)
    RETURNING id INTO v_id;
    
    RETURN v_id;
END;
$function$;

-- Template function for update_tiktok_comment_reply
CREATE OR REPLACE FUNCTION template.update_tiktok_comment_reply(
    p_comment_id text,
    p_reply_message text,
    p_reply_comment_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.tiktok_comments
    SET 
        replied_at = now(),
        reply_message = p_reply_message,
        reply_comment_id = p_reply_comment_id,
        status = 'replied'
    WHERE comment_id = p_comment_id;
    
    RETURN FOUND;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper for get_tiktok_config
CREATE OR REPLACE FUNCTION public.get_tiktok_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    client_key text,
    business_id text,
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
            (mc.config->>''client_key'')::text as client_key,
            (mc.config->>''business_id'')::text as business_id,
            mc.auth_settings,
            mc.rate_limits,
            mc.config,
            mc.webhook_secret::text,
            %L::text as tenant_schema_name
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = ''tiktok''
         LIMIT 1',
        v_schema, v_schema
    );
END;
$function$;

-- Public function to get tiktok channel by business_id (searches all tenants)
CREATE OR REPLACE FUNCTION public.get_tiktok_channel_by_business_id(p_business_id text)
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
             WHERE mc.channel_type = ''tiktok'' 
             AND mc.config->>''business_id'' = $1
             LIMIT 1',
            v_tenant.schema_name
        );
        
        -- Execute query and check if channel exists
        BEGIN
            EXECUTE v_query INTO v_channel USING p_business_id;
            
            IF v_channel IS NOT NULL THEN
                -- Found a matching channel, return it
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := COALESCE(v_channel.provider_type, 'tiktok_business');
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

-- Public wrapper for resolve_tiktok_contact
CREATE OR REPLACE FUNCTION public.resolve_tiktok_contact(
    p_tenant_id uuid,
    p_open_id text,
    p_username text DEFAULT NULL,
    p_display_name text DEFAULT NULL,
    p_union_id text DEFAULT NULL,
    p_avatar_url text DEFAULT NULL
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
        'SELECT * FROM %I.resolve_tiktok_contact($1, $2, $3, $4, $5)',
        v_schema
    ) USING p_open_id, p_username, p_display_name, p_union_id, p_avatar_url;
END;
$function$;

-- Public wrapper for update_tiktok_config
CREATE OR REPLACE FUNCTION public.update_tiktok_config(
    p_tenant_id uuid,
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_client_key text DEFAULT NULL,
    p_client_secret text DEFAULT NULL,
    p_business_id text DEFAULT NULL,
    p_access_token text DEFAULT NULL,
    p_refresh_token text DEFAULT NULL,
    p_token_expires_at timestamp with time zone DEFAULT NULL,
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
        'SELECT %I.update_tiktok_config($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)',
        v_schema
    ) INTO v_result
    USING p_provider_type, p_is_enabled, p_client_key, p_client_secret, p_business_id,
          p_access_token, p_refresh_token, p_token_expires_at, p_auth_settings, 
          p_rate_limits, p_config, p_webhook_secret;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for check_tiktok_processed
CREATE OR REPLACE FUNCTION public.check_tiktok_processed(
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
        'SELECT %I.check_tiktok_processed($1)',
        v_schema
    ) INTO v_result USING p_message_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_tiktok_processed
CREATE OR REPLACE FUNCTION public.mark_tiktok_processed(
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
        'SELECT %I.mark_tiktok_processed($1, $2)',
        v_schema
    ) USING p_message_id, p_contact_id;
END;
$function$;

-- Public wrapper for cleanup_processed_tiktok_messages
CREATE OR REPLACE FUNCTION public.cleanup_processed_tiktok_messages(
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
        'SELECT %I.cleanup_processed_tiktok_messages()',
        v_schema
    ) INTO v_result;
    
    RETURN COALESCE(v_result, 0);
END;
$function$;

-- Public wrapper for create_tiktok_session
CREATE OR REPLACE FUNCTION public.create_tiktok_session(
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
        'SELECT * FROM %I.create_tiktok_session($1, $2)',
        v_schema
    ) USING p_contact_id, p_session_timeout_minutes;
END;
$function$;

-- Public wrapper for get_tiktok_contact_by_id
CREATE OR REPLACE FUNCTION public.get_tiktok_contact_by_id(
    p_tenant_id uuid,
    p_contact_id uuid
)
RETURNS TABLE(
    id uuid,
    open_id character varying,
    union_id character varying,
    username character varying,
    display_name character varying,
    avatar_url text,
    is_verified boolean,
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
        'SELECT * FROM %I.get_tiktok_contact_by_id($1)',
        v_schema_name
    ) USING p_contact_id;
END;
$function$;

-- Public wrapper for list_tiktok_contacts
CREATE OR REPLACE FUNCTION public.list_tiktok_contacts(
    p_tenant_id uuid,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    open_id character varying,
    username character varying,
    display_name character varying,
    avatar_url text,
    is_verified boolean,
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
        'SELECT * FROM %I.list_tiktok_contacts($1)',
        v_schema
    ) USING p_limit;
END;
$function$;

-- Public wrapper for get_tiktok_conversation
CREATE OR REPLACE FUNCTION public.get_tiktok_conversation(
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
        'SELECT * FROM %I.get_tiktok_conversation($1, $2)',
        v_schema
    ) USING p_contact_id, p_limit;
END;
$function$;

-- Public wrapper for upsert_tiktok_comment
CREATE OR REPLACE FUNCTION public.upsert_tiktok_comment(
    p_tenant_id uuid,
    p_comment_id text,
    p_video_id text,
    p_from_open_id text,
    p_from_username text,
    p_from_display_name text,
    p_message text,
    p_parent_comment_id text DEFAULT NULL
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
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.upsert_tiktok_comment($1, $2, $3, $4, $5, $6, $7)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_video_id, p_from_open_id, p_from_username, 
          p_from_display_name, p_message, p_parent_comment_id;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper for update_tiktok_comment_reply
CREATE OR REPLACE FUNCTION public.update_tiktok_comment_reply(
    p_tenant_id uuid,
    p_comment_id text,
    p_reply_message text,
    p_reply_comment_id text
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
        'SELECT %I.update_tiktok_comment_reply($1, $2, $3)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_reply_message, p_reply_comment_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant execute permissions on public functions
GRANT EXECUTE ON FUNCTION public.get_tiktok_config(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tiktok_channel_by_business_id(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_tiktok_contact(uuid, text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_tiktok_config(uuid, text, boolean, text, text, text, text, text, timestamp with time zone, jsonb, jsonb, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_tiktok_processed(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_tiktok_processed(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_processed_tiktok_messages(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_tiktok_session(uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tiktok_contact_by_id(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_tiktok_contacts(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tiktok_conversation(uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.upsert_tiktok_comment(uuid, text, text, text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_tiktok_comment_reply(uuid, text, text, text) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║       TIKTOK TABLES AND FUNCTIONS CREATED SUCCESSFULLY       ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                             ║';
    RAISE NOTICE '║    - template.tiktok_contacts                                ║';
    RAISE NOTICE '║    - template.processed_tiktok_messages                      ║';
    RAISE NOTICE '║    - template.tiktok_message_queue                           ║';
    RAISE NOTICE '║    - template.tiktok_comments                                ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Columns Added:                                              ║';
    RAISE NOTICE '║    - template.chat_sessions.tiktok_contact_id                ║';
    RAISE NOTICE '║    - template.tickets.tiktok_contact_id                      ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Functions Created (template schema):                        ║';
    RAISE NOTICE '║    - get_tiktok_config()                                     ║';
    RAISE NOTICE '║    - resolve_tiktok_contact(...)                             ║';
    RAISE NOTICE '║    - update_tiktok_config(...)                               ║';
    RAISE NOTICE '║    - check_tiktok_processed(message_id)                      ║';
    RAISE NOTICE '║    - mark_tiktok_processed(message_id, contact_id)           ║';
    RAISE NOTICE '║    - cleanup_processed_tiktok_messages()                     ║';
    RAISE NOTICE '║    - create_tiktok_session(contact_id, timeout)              ║';
    RAISE NOTICE '║    - get_tiktok_contact_by_id(contact_id)                    ║';
    RAISE NOTICE '║    - list_tiktok_contacts(limit)                             ║';
    RAISE NOTICE '║    - get_tiktok_conversation(contact_id, limit)              ║';
    RAISE NOTICE '║    - upsert_tiktok_comment(...)                              ║';
    RAISE NOTICE '║    - update_tiktok_comment_reply(...)                        ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Functions Created (public schema wrappers):                 ║';
    RAISE NOTICE '║    - get_tiktok_config(tenant_id)                            ║';
    RAISE NOTICE '║    - get_tiktok_channel_by_business_id(business_id)          ║';
    RAISE NOTICE '║    - resolve_tiktok_contact(tenant_id, ...)                  ║';
    RAISE NOTICE '║    - update_tiktok_config(tenant_id, ...)                    ║';
    RAISE NOTICE '║    - check_tiktok_processed(tenant_id, message_id)           ║';
    RAISE NOTICE '║    - mark_tiktok_processed(tenant_id, message_id, ...)       ║';
    RAISE NOTICE '║    - cleanup_processed_tiktok_messages(tenant_id)            ║';
    RAISE NOTICE '║    - create_tiktok_session(tenant_id, contact_id, ...)       ║';
    RAISE NOTICE '║    - get_tiktok_contact_by_id(tenant_id, contact_id)         ║';
    RAISE NOTICE '║    - list_tiktok_contacts(tenant_id, limit)                  ║';
    RAISE NOTICE '║    - get_tiktok_conversation(tenant_id, contact_id, ...)     ║';
    RAISE NOTICE '║    - upsert_tiktok_comment(tenant_id, ...)                   ║';
    RAISE NOTICE '║    - update_tiktok_comment_reply(tenant_id, ...)             ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
