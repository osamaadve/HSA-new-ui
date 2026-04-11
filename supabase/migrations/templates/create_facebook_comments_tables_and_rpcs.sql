-- =====================================================
-- FACEBOOK COMMENTS TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for Facebook Comments integration
-- Reference: Instagram private replies implementation pattern
-- 
-- Features Supported:
--   - Receive and store Facebook page/post comments
--   - Reply to comments via Graph API
--   - Comment moderation (hide, ignore, reply)
--   - Ticket creation from comments
--   - AI auto-reply capability
--   - Deduplication of webhook events
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- Create facebook_comments table (stores all comments from page posts)
CREATE TABLE IF NOT EXISTS template.facebook_comments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    comment_id character varying(100) NOT NULL,      -- Facebook Comment ID
    post_id character varying(100) NOT NULL,         -- Facebook Post ID
    page_id character varying(100) NOT NULL,         -- Facebook Page ID
    from_user_id character varying(100),             -- Commenter's Facebook User ID
    from_user_name character varying(200),           -- Commenter's display name
    message text NOT NULL,                           -- Comment text content
    parent_comment_id character varying(100),        -- Parent comment ID (for replies/threads)
    attachment_url text,                             -- Media attachment if any
    attachment_type character varying(50),           -- photo, video, sticker, etc.
    permalink_url text,                              -- Direct link to comment
    is_hidden boolean DEFAULT false,                 -- Whether comment is hidden on Facebook
    status character varying(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'replied', 'ignored', 'hidden', 'ticket_created')),
    replied_at timestamp with time zone,
    reply_comment_id character varying(100),         -- ID of our reply comment
    reply_message text,                              -- Our reply text
    replied_by uuid,                                 -- Agent who replied
    ticket_id uuid,                                  -- Link to ticket if created
    ai_suggested_reply text,                         -- AI-generated reply suggestion
    ai_confidence numeric(3,2),                      -- AI confidence score (0.00-1.00)
    sentiment character varying(20),                 -- positive, negative, neutral, question
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT facebook_comments_pkey PRIMARY KEY (id),
    CONSTRAINT facebook_comments_comment_id_key UNIQUE (comment_id)
);

-- Indexes for facebook_comments
CREATE INDEX IF NOT EXISTS idx_facebook_comments_comment_id ON template.facebook_comments(comment_id);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_post_id ON template.facebook_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_page_id ON template.facebook_comments(page_id);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_status ON template.facebook_comments(status);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_from_user_id ON template.facebook_comments(from_user_id);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_parent_comment_id ON template.facebook_comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_created_at ON template.facebook_comments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_facebook_comments_ticket_id ON template.facebook_comments(ticket_id);

-- Create processed_facebook_comments table (for webhook deduplication)
CREATE TABLE IF NOT EXISTS template.processed_facebook_comments (
    comment_id character varying(100) NOT NULL,
    event_type character varying(50) DEFAULT 'comment',  -- comment, reply, edit, remove
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_facebook_comments_pkey PRIMARY KEY (comment_id)
);

-- Index for cleanup queries
CREATE INDEX IF NOT EXISTS idx_processed_facebook_comments_processed_at 
    ON template.processed_facebook_comments(processed_at);

-- Create facebook_comment_reply_queue table (for reliable delivery with retries)
CREATE TABLE IF NOT EXISTS template.facebook_comment_reply_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    comment_id character varying(100) NOT NULL,
    reply_text text NOT NULL,
    status character varying(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
    external_reply_id character varying(100),        -- Facebook's reply comment ID
    retry_count integer DEFAULT 0,
    max_retries integer DEFAULT 3,
    last_error text,
    scheduled_at timestamp with time zone DEFAULT now(),
    sent_at timestamp with time zone,
    created_by uuid,                                  -- Agent or system
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT facebook_comment_reply_queue_pkey PRIMARY KEY (id)
);

-- Indexes for reply queue
CREATE INDEX IF NOT EXISTS idx_facebook_comment_reply_queue_status ON template.facebook_comment_reply_queue(status);
CREATE INDEX IF NOT EXISTS idx_facebook_comment_reply_queue_scheduled_at ON template.facebook_comment_reply_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_facebook_comment_reply_queue_comment_id ON template.facebook_comment_reply_queue(comment_id);

-- Create facebook_posts table (cache of posts for context)
CREATE TABLE IF NOT EXISTS template.facebook_posts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    post_id character varying(100) NOT NULL,
    page_id character varying(100) NOT NULL,
    message text,
    permalink_url text,
    post_type character varying(50),                  -- status, photo, video, link, etc.
    created_time timestamp with time zone,
    total_comments integer DEFAULT 0,
    total_pending_comments integer DEFAULT 0,
    last_comment_at timestamp with time zone,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT facebook_posts_pkey PRIMARY KEY (id),
    CONSTRAINT facebook_posts_post_id_key UNIQUE (post_id)
);

-- Indexes for facebook_posts
CREATE INDEX IF NOT EXISTS idx_facebook_posts_post_id ON template.facebook_posts(post_id);
CREATE INDEX IF NOT EXISTS idx_facebook_posts_page_id ON template.facebook_posts(page_id);
CREATE INDEX IF NOT EXISTS idx_facebook_posts_last_comment_at ON template.facebook_posts(last_comment_at DESC);

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Template function for get_facebook_comments_config
CREATE OR REPLACE FUNCTION template.get_facebook_comments_config()
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    page_id text,
    page_name text,
    comments_enabled boolean,
    auto_reply_enabled boolean,
    auto_hide_negative boolean,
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
        COALESCE((mc.config->>'comments_enabled')::boolean, false) as comments_enabled,
        COALESCE((mc.config->>'auto_reply_comments')::boolean, false) as auto_reply_enabled,
        COALESCE((mc.config->>'auto_hide_negative')::boolean, false) as auto_hide_negative,
        mc.auth_settings,
        mc.rate_limits,
        mc.config,
        mc.webhook_secret::text
    FROM template.messaging_channels mc
    WHERE mc.channel_type = 'messenger'  -- Comments use same channel config as Messenger
    LIMIT 1;
END;
$function$;

-- Template function for resolve_facebook_comment (create or update comment)
CREATE OR REPLACE FUNCTION template.resolve_facebook_comment(
    p_comment_id text,
    p_post_id text,
    p_page_id text,
    p_from_user_id text DEFAULT NULL,
    p_from_user_name text DEFAULT NULL,
    p_message text DEFAULT NULL,
    p_parent_comment_id text DEFAULT NULL,
    p_attachment_url text DEFAULT NULL,
    p_attachment_type text DEFAULT NULL,
    p_permalink_url text DEFAULT NULL
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    is_new_comment boolean,
    status character varying,
    post_id character varying,
    parent_comment_id character varying
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id UUID;
    v_is_new BOOLEAN := FALSE;
    v_status VARCHAR(20);
BEGIN
    -- Try to find existing comment
    SELECT fc.id, fc.status
    INTO v_id, v_status
    FROM template.facebook_comments fc
    WHERE fc.comment_id = p_comment_id;
    
    -- If not found, create new comment
    IF v_id IS NULL THEN
        INSERT INTO template.facebook_comments (
            comment_id, post_id, page_id, from_user_id, from_user_name,
            message, parent_comment_id, attachment_url, attachment_type, permalink_url
        )
        VALUES (
            p_comment_id, p_post_id, p_page_id, p_from_user_id, p_from_user_name,
            p_message, p_parent_comment_id, p_attachment_url, p_attachment_type, p_permalink_url
        )
        RETURNING 
            template.facebook_comments.id,
            template.facebook_comments.status
        INTO v_id, v_status;
        
        v_is_new := TRUE;
        
        -- Update post comment counts
        INSERT INTO template.facebook_posts (post_id, page_id, total_comments, total_pending_comments, last_comment_at)
        VALUES (p_post_id, p_page_id, 1, 1, now())
        ON CONFLICT (post_id) DO UPDATE SET
            total_comments = template.facebook_posts.total_comments + 1,
            total_pending_comments = template.facebook_posts.total_pending_comments + 1,
            last_comment_at = now(),
            updated_at = now();
    ELSE
        -- Update existing comment if message changed (edit event)
        UPDATE template.facebook_comments fc
        SET 
            message = COALESCE(p_message, fc.message),
            from_user_name = COALESCE(p_from_user_name, fc.from_user_name),
            attachment_url = COALESCE(p_attachment_url, fc.attachment_url),
            attachment_type = COALESCE(p_attachment_type, fc.attachment_type),
            updated_at = now()
        WHERE fc.id = v_id;
    END IF;
    
    RETURN QUERY SELECT 
        v_id,
        p_comment_id::character varying,
        v_is_new,
        v_status,
        p_post_id::character varying,
        p_parent_comment_id::character varying;
END;
$function$;

-- Template function for mark_comment_replied
CREATE OR REPLACE FUNCTION template.mark_comment_replied(
    p_comment_id text,
    p_reply_message text,
    p_reply_comment_id text,
    p_replied_by uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_post_id VARCHAR(100);
BEGIN
    -- Update the comment
    UPDATE template.facebook_comments fc
    SET 
        status = 'replied',
        replied_at = now(),
        reply_message = p_reply_message,
        reply_comment_id = p_reply_comment_id,
        replied_by = p_replied_by,
        updated_at = now()
    WHERE fc.comment_id = p_comment_id
    RETURNING fc.post_id INTO v_post_id;
    
    IF v_post_id IS NOT NULL THEN
        -- Decrement pending count on post
        UPDATE template.facebook_posts
        SET total_pending_comments = GREATEST(0, total_pending_comments - 1),
            updated_at = now()
        WHERE post_id = v_post_id;
        
        RETURN TRUE;
    END IF;
    
    RETURN FALSE;
END;
$function$;

-- Template function for update_comment_status
CREATE OR REPLACE FUNCTION template.update_comment_status(
    p_comment_id text,
    p_status text,
    p_is_hidden boolean DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_post_id VARCHAR(100);
    v_old_status VARCHAR(20);
BEGIN
    -- Get current status
    SELECT fc.status, fc.post_id
    INTO v_old_status, v_post_id
    FROM template.facebook_comments fc
    WHERE fc.comment_id = p_comment_id;
    
    IF v_post_id IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Update the comment
    UPDATE template.facebook_comments fc
    SET 
        status = p_status,
        is_hidden = COALESCE(p_is_hidden, fc.is_hidden),
        updated_at = now()
    WHERE fc.comment_id = p_comment_id;
    
    -- Update pending count if status changed from pending
    IF v_old_status = 'pending' AND p_status != 'pending' THEN
        UPDATE template.facebook_posts
        SET total_pending_comments = GREATEST(0, total_pending_comments - 1),
            updated_at = now()
        WHERE post_id = v_post_id;
    END IF;
    
    RETURN TRUE;
END;
$function$;

-- Template function for get_pending_comments
CREATE OR REPLACE FUNCTION template.get_pending_comments(
    p_page_id text DEFAULT NULL,
    p_post_id text DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    post_id character varying,
    page_id character varying,
    from_user_id character varying,
    from_user_name character varying,
    message text,
    parent_comment_id character varying,
    attachment_url text,
    permalink_url text,
    status character varying,
    ai_suggested_reply text,
    ai_confidence numeric,
    sentiment character varying,
    created_at timestamp with time zone,
    post_message text,
    post_permalink text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        fc.id,
        fc.comment_id,
        fc.post_id,
        fc.page_id,
        fc.from_user_id,
        fc.from_user_name,
        fc.message,
        fc.parent_comment_id,
        fc.attachment_url,
        fc.permalink_url,
        fc.status,
        fc.ai_suggested_reply,
        fc.ai_confidence,
        fc.sentiment,
        fc.created_at,
        fp.message as post_message,
        fp.permalink_url as post_permalink
    FROM template.facebook_comments fc
    LEFT JOIN template.facebook_posts fp ON fc.post_id = fp.post_id
    WHERE fc.status = 'pending'
      AND (p_page_id IS NULL OR fc.page_id = p_page_id)
      AND (p_post_id IS NULL OR fc.post_id = p_post_id)
    ORDER BY fc.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$;

-- Template function for get_comment_by_id
CREATE OR REPLACE FUNCTION template.get_comment_by_id(p_comment_id text)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    post_id character varying,
    page_id character varying,
    from_user_id character varying,
    from_user_name character varying,
    message text,
    parent_comment_id character varying,
    attachment_url text,
    permalink_url text,
    is_hidden boolean,
    status character varying,
    replied_at timestamp with time zone,
    reply_comment_id character varying,
    reply_message text,
    replied_by uuid,
    ticket_id uuid,
    ai_suggested_reply text,
    sentiment character varying,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        fc.id,
        fc.comment_id,
        fc.post_id,
        fc.page_id,
        fc.from_user_id,
        fc.from_user_name,
        fc.message,
        fc.parent_comment_id,
        fc.attachment_url,
        fc.permalink_url,
        fc.is_hidden,
        fc.status,
        fc.replied_at,
        fc.reply_comment_id,
        fc.reply_message,
        fc.replied_by,
        fc.ticket_id,
        fc.ai_suggested_reply,
        fc.sentiment,
        fc.created_at
    FROM template.facebook_comments fc
    WHERE fc.comment_id = p_comment_id;
END;
$function$;

-- Template function for check_facebook_comment_processed (deduplication)
CREATE OR REPLACE FUNCTION template.check_facebook_comment_processed(p_comment_id text)
RETURNS boolean
LANGUAGE plpgsql
AS $function$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(
        SELECT 1 FROM template.processed_facebook_comments
        WHERE comment_id = p_comment_id
    ) INTO v_exists;
    
    RETURN v_exists;
END;
$function$;

-- Template function for mark_facebook_comment_processed
CREATE OR REPLACE FUNCTION template.mark_facebook_comment_processed(
    p_comment_id text,
    p_event_type text DEFAULT 'comment'
)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO template.processed_facebook_comments (comment_id, event_type)
    VALUES (p_comment_id, p_event_type)
    ON CONFLICT (comment_id) DO NOTHING;
END;
$function$;

-- Template function for cleanup_processed_facebook_comments
CREATE OR REPLACE FUNCTION template.cleanup_processed_facebook_comments()
RETURNS integer
LANGUAGE plpgsql
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM template.processed_facebook_comments
    WHERE processed_at < now() - interval '7 days';
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Template function for create_ticket_from_comment
-- FIXED: Uses correct column names (priority_id, source, team_id)
-- FIXED: ticket_number is auto-generated by sequence (not manual TEXT)
-- FIXED: Resolves priority name to priority_id UUID
CREATE OR REPLACE FUNCTION template.create_ticket_from_comment(
    p_comment_id text,
    p_subject text DEFAULT NULL,
    p_priority text DEFAULT 'medium',
    p_assigned_team_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_comment RECORD;
    v_ticket_id UUID;
    v_subject TEXT;
    v_priority_id UUID;
BEGIN
    -- Get comment details
    SELECT * INTO v_comment
    FROM template.facebook_comments fc
    WHERE fc.comment_id = p_comment_id;
    
    IF v_comment IS NULL THEN
        RAISE EXCEPTION 'Comment not found: %', p_comment_id;
    END IF;
    
    -- Resolve priority name to priority_id
    SELECT id INTO v_priority_id
    FROM template.ticket_priorities
    WHERE LOWER(name) = LOWER(p_priority)
    LIMIT 1;
    
    -- Fallback to default priority if not found
    IF v_priority_id IS NULL THEN
        SELECT id INTO v_priority_id
        FROM template.ticket_priorities
        WHERE is_default = true
        LIMIT 1;
    END IF;
    
    -- Build subject
    v_subject := COALESCE(p_subject, 'Facebook Comment: ' || LEFT(v_comment.message, 50) || 
                 CASE WHEN LENGTH(v_comment.message) > 50 THEN '...' ELSE '' END);
    
    -- Create ticket (ticket_number auto-generated by sequence)
    INSERT INTO template.tickets (
        subject,
        description,
        status,
        priority_id,
        source,
        team_id,
        metadata
    ) VALUES (
        v_subject,
        v_comment.message,
        'open',
        v_priority_id,
        'web',
        p_assigned_team_id,
        jsonb_build_object(
            'comment_id', p_comment_id,
            'post_id', v_comment.post_id,
            'page_id', v_comment.page_id,
            'from_user_id', v_comment.from_user_id,
            'from_user_name', v_comment.from_user_name,
            'permalink_url', v_comment.permalink_url,
            'created_from', 'facebook_comment'
        )
    )
    RETURNING id INTO v_ticket_id;
    
    -- Update comment with ticket reference
    UPDATE template.facebook_comments
    SET 
        ticket_id = v_ticket_id,
        status = 'ticket_created',
        updated_at = now()
    WHERE comment_id = p_comment_id;
    
    -- Update post pending count
    UPDATE template.facebook_posts
    SET total_pending_comments = GREATEST(0, total_pending_comments - 1),
        updated_at = now()
    WHERE post_id = v_comment.post_id;
    
    RETURN v_ticket_id;
END;
$function$;

-- Template function for get_comments_stats
CREATE OR REPLACE FUNCTION template.get_comments_stats(
    p_page_id text DEFAULT NULL,
    p_days integer DEFAULT 7
)
RETURNS TABLE(
    total_comments bigint,
    pending_comments bigint,
    replied_comments bigint,
    ignored_comments bigint,
    hidden_comments bigint,
    tickets_created bigint,
    avg_response_time_minutes numeric
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::bigint as total_comments,
        COUNT(*) FILTER (WHERE fc.status = 'pending')::bigint as pending_comments,
        COUNT(*) FILTER (WHERE fc.status = 'replied')::bigint as replied_comments,
        COUNT(*) FILTER (WHERE fc.status = 'ignored')::bigint as ignored_comments,
        COUNT(*) FILTER (WHERE fc.status = 'hidden')::bigint as hidden_comments,
        COUNT(*) FILTER (WHERE fc.status = 'ticket_created')::bigint as tickets_created,
        ROUND(AVG(
            EXTRACT(EPOCH FROM (fc.replied_at - fc.created_at)) / 60
        ) FILTER (WHERE fc.replied_at IS NOT NULL), 2) as avg_response_time_minutes
    FROM template.facebook_comments fc
    WHERE (p_page_id IS NULL OR fc.page_id = p_page_id)
      AND fc.created_at >= now() - (p_days || ' days')::interval;
END;
$function$;

-- Template function for queue_comment_reply
CREATE OR REPLACE FUNCTION template.queue_comment_reply(
    p_comment_id text,
    p_reply_text text,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_queue_id UUID;
BEGIN
    INSERT INTO template.facebook_comment_reply_queue (
        comment_id,
        reply_text,
        created_by
    ) VALUES (
        p_comment_id,
        p_reply_text,
        p_created_by
    )
    RETURNING id INTO v_queue_id;
    
    RETURN v_queue_id;
END;
$function$;

-- Template function for get_pending_replies
CREATE OR REPLACE FUNCTION template.get_pending_comment_replies(
    p_limit integer DEFAULT 10
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    reply_text text,
    retry_count integer,
    scheduled_at timestamp with time zone,
    created_by uuid
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        q.id,
        q.comment_id::character varying,
        q.reply_text,
        q.retry_count,
        q.scheduled_at,
        q.created_by
    FROM template.facebook_comment_reply_queue q
    WHERE q.status = 'pending'
      AND q.scheduled_at <= now()
      AND q.retry_count < q.max_retries
    ORDER BY q.scheduled_at ASC
    LIMIT p_limit;
END;
$function$;

-- Template function for update_reply_status
CREATE OR REPLACE FUNCTION template.update_comment_reply_status(
    p_queue_id uuid,
    p_status text,
    p_external_reply_id text DEFAULT NULL,
    p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.facebook_comment_reply_queue
    SET 
        status = p_status,
        external_reply_id = COALESCE(p_external_reply_id, external_reply_id),
        last_error = p_error,
        sent_at = CASE WHEN p_status = 'sent' THEN now() ELSE sent_at END,
        retry_count = CASE WHEN p_status = 'failed' THEN retry_count + 1 ELSE retry_count END
    WHERE id = p_queue_id;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper for get_facebook_comments_config
CREATE OR REPLACE FUNCTION public.get_facebook_comments_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    page_id text,
    page_name text,
    comments_enabled boolean,
    auto_reply_enabled boolean,
    auto_hide_negative boolean,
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
            COALESCE((mc.config->>''comments_enabled'')::boolean, false) as comments_enabled,
            COALESCE((mc.config->>''auto_reply_comments'')::boolean, false) as auto_reply_enabled,
            COALESCE((mc.config->>''auto_hide_negative'')::boolean, false) as auto_hide_negative,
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

-- Public wrapper for resolve_facebook_comment
CREATE OR REPLACE FUNCTION public.resolve_facebook_comment(
    p_tenant_id uuid,
    p_comment_id text,
    p_post_id text,
    p_page_id text,
    p_from_user_id text DEFAULT NULL,
    p_from_user_name text DEFAULT NULL,
    p_message text DEFAULT NULL,
    p_parent_comment_id text DEFAULT NULL,
    p_attachment_url text DEFAULT NULL,
    p_attachment_type text DEFAULT NULL,
    p_permalink_url text DEFAULT NULL
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    is_new_comment boolean,
    status character varying,
    post_id character varying,
    parent_comment_id character varying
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
        'SELECT * FROM %I.resolve_facebook_comment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
        v_schema
    ) USING p_comment_id, p_post_id, p_page_id, p_from_user_id, p_from_user_name,
            p_message, p_parent_comment_id, p_attachment_url, p_attachment_type, p_permalink_url;
END;
$function$;

-- Public wrapper for mark_comment_replied
CREATE OR REPLACE FUNCTION public.mark_comment_replied(
    p_tenant_id uuid,
    p_comment_id text,
    p_reply_message text,
    p_reply_comment_id text,
    p_replied_by uuid DEFAULT NULL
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
        'SELECT %I.mark_comment_replied($1, $2, $3, $4)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_reply_message, p_reply_comment_id, p_replied_by;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for update_comment_status
CREATE OR REPLACE FUNCTION public.update_comment_status(
    p_tenant_id uuid,
    p_comment_id text,
    p_status text,
    p_is_hidden boolean DEFAULT NULL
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
        'SELECT %I.update_comment_status($1, $2, $3)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_status, p_is_hidden;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for get_pending_comments
CREATE OR REPLACE FUNCTION public.get_pending_comments(
    p_tenant_id uuid,
    p_page_id text DEFAULT NULL,
    p_post_id text DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    post_id character varying,
    page_id character varying,
    from_user_id character varying,
    from_user_name character varying,
    message text,
    parent_comment_id character varying,
    attachment_url text,
    permalink_url text,
    status character varying,
    ai_suggested_reply text,
    ai_confidence numeric,
    sentiment character varying,
    created_at timestamp with time zone,
    post_message text,
    post_permalink text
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
        'SELECT * FROM %I.get_pending_comments($1, $2, $3, $4)',
        v_schema
    ) USING p_page_id, p_post_id, p_limit, p_offset;
END;
$function$;

-- Public wrapper for get_comment_by_id
CREATE OR REPLACE FUNCTION public.get_comment_by_id(
    p_tenant_id uuid,
    p_comment_id text
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    post_id character varying,
    page_id character varying,
    from_user_id character varying,
    from_user_name character varying,
    message text,
    parent_comment_id character varying,
    attachment_url text,
    permalink_url text,
    is_hidden boolean,
    status character varying,
    replied_at timestamp with time zone,
    reply_comment_id character varying,
    reply_message text,
    replied_by uuid,
    ticket_id uuid,
    ai_suggested_reply text,
    sentiment character varying,
    created_at timestamp with time zone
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
        'SELECT * FROM %I.get_comment_by_id($1)',
        v_schema
    ) USING p_comment_id;
END;
$function$;

-- Public wrapper for check_facebook_comment_processed
CREATE OR REPLACE FUNCTION public.check_facebook_comment_processed(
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
        'SELECT %I.check_facebook_comment_processed($1)',
        v_schema
    ) INTO v_result USING p_comment_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for mark_facebook_comment_processed
CREATE OR REPLACE FUNCTION public.mark_facebook_comment_processed(
    p_tenant_id uuid,
    p_comment_id text,
    p_event_type text DEFAULT 'comment'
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
        'SELECT %I.mark_facebook_comment_processed($1, $2)',
        v_schema
    ) USING p_comment_id, p_event_type;
END;
$function$;

-- Public wrapper for create_ticket_from_comment
CREATE OR REPLACE FUNCTION public.create_ticket_from_comment(
    p_tenant_id uuid,
    p_comment_id text,
    p_subject text DEFAULT NULL,
    p_priority text DEFAULT 'medium',
    p_assigned_team_id uuid DEFAULT NULL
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
        'SELECT %I.create_ticket_from_comment($1, $2, $3, $4)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_subject, p_priority, p_assigned_team_id;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper for get_comments_stats
CREATE OR REPLACE FUNCTION public.get_comments_stats(
    p_tenant_id uuid,
    p_page_id text DEFAULT NULL,
    p_days integer DEFAULT 7
)
RETURNS TABLE(
    total_comments bigint,
    pending_comments bigint,
    replied_comments bigint,
    ignored_comments bigint,
    hidden_comments bigint,
    tickets_created bigint,
    avg_response_time_minutes numeric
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
        'SELECT * FROM %I.get_comments_stats($1, $2)',
        v_schema
    ) USING p_page_id, p_days;
END;
$function$;

-- Public wrapper for queue_comment_reply
CREATE OR REPLACE FUNCTION public.queue_comment_reply(
    p_tenant_id uuid,
    p_comment_id text,
    p_reply_text text,
    p_created_by uuid DEFAULT NULL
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
        'SELECT %I.queue_comment_reply($1, $2, $3)',
        v_schema
    ) INTO v_result
    USING p_comment_id, p_reply_text, p_created_by;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper for get_pending_comment_replies
CREATE OR REPLACE FUNCTION public.get_pending_comment_replies(
    p_tenant_id uuid,
    p_limit integer DEFAULT 10
)
RETURNS TABLE(
    id uuid,
    comment_id character varying,
    reply_text text,
    retry_count integer,
    scheduled_at timestamp with time zone,
    created_by uuid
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
        'SELECT * FROM %I.get_pending_comment_replies($1)',
        v_schema
    ) USING p_limit;
END;
$function$;

-- Public wrapper for update_comment_reply_status
CREATE OR REPLACE FUNCTION public.update_comment_reply_status(
    p_tenant_id uuid,
    p_queue_id uuid,
    p_status text,
    p_external_reply_id text DEFAULT NULL,
    p_error text DEFAULT NULL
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
        'SELECT %I.update_comment_reply_status($1, $2, $3, $4)',
        v_schema
    ) USING p_queue_id, p_status, p_external_reply_id, p_error;
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.get_facebook_comments_config(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_facebook_comment(uuid, text, text, text, text, text, text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_comment_replied(uuid, text, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_comment_status(uuid, text, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_pending_comments(uuid, text, text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_comment_by_id(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_facebook_comment_processed(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_facebook_comment_processed(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_ticket_from_comment(uuid, text, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_comments_stats(uuid, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.queue_comment_reply(uuid, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_pending_comment_replies(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_comment_reply_status(uuid, uuid, text, text, text) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║   FACEBOOK COMMENTS TABLES AND FUNCTIONS CREATED SUCCESSFULLY ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                              ║';
    RAISE NOTICE '║    - template.facebook_comments                               ║';
    RAISE NOTICE '║    - template.processed_facebook_comments                     ║';
    RAISE NOTICE '║    - template.facebook_comment_reply_queue                    ║';
    RAISE NOTICE '║    - template.facebook_posts                                  ║';
    RAISE NOTICE '║                                                               ║';
    RAISE NOTICE '║  Template Functions Created:                                  ║';
    RAISE NOTICE '║    - get_facebook_comments_config()                           ║';
    RAISE NOTICE '║    - resolve_facebook_comment(...)                            ║';
    RAISE NOTICE '║    - mark_comment_replied(...)                                ║';
    RAISE NOTICE '║    - update_comment_status(...)                               ║';
    RAISE NOTICE '║    - get_pending_comments(...)                                ║';
    RAISE NOTICE '║    - get_comment_by_id(...)                                   ║';
    RAISE NOTICE '║    - check_facebook_comment_processed(...)                    ║';
    RAISE NOTICE '║    - mark_facebook_comment_processed(...)                     ║';
    RAISE NOTICE '║    - cleanup_processed_facebook_comments()                    ║';
    RAISE NOTICE '║    - create_ticket_from_comment(...)                          ║';
    RAISE NOTICE '║    - get_comments_stats(...)                                  ║';
    RAISE NOTICE '║    - queue_comment_reply(...)                                 ║';
    RAISE NOTICE '║    - get_pending_comment_replies(...)                         ║';
    RAISE NOTICE '║    - update_comment_reply_status(...)                         ║';
    RAISE NOTICE '║                                                               ║';
    RAISE NOTICE '║  Public Wrapper Functions: 13 functions                       ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
