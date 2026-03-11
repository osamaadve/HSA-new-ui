-- =====================================================
-- MASS MESSAGING / BROADCASTING TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates all required database objects for Mass Messaging & Broadcasting
-- Reference: Existing message queue tables (whatsapp_message_queue, messenger_message_queue, etc.)
-- 
-- Features Supported:
--   - Contact lists (manual, dynamic, import)
--   - Multi-channel broadcasts (WhatsApp, Messenger, Instagram, Telegram, Email)
--   - Scheduled and immediate sending
--   - Rate limiting and quiet hours
--   - Delivery tracking and analytics
--   - Unsubscribe management
-- =====================================================
-- =====================================================
-- Template SCHEMA FUNCTIONS (UTILITY)
-- =====================================================

-- Utility function for updated_at triggers
CREATE OR REPLACE FUNCTION template.set_updated_at()
RETURNS TRIGGER 
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- =====================================================
-- Template SCHEMA TABLES
-- =====================================================

-- Contact Lists: Named groups of contacts for targeting
CREATE TABLE IF NOT EXISTS template.contact_lists (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(100) NOT NULL,
    description text,
    
    -- Type: manual (hand-picked), dynamic (filter-based), import (CSV upload)
    list_type character varying(20) DEFAULT 'manual'
        CHECK (list_type IN ('manual', 'dynamic', 'import')),
    
    -- For dynamic lists: filter criteria evaluated at send time
    filter_criteria jsonb DEFAULT '{}'::jsonb,
    -- Example: {"district_id": "uuid", "has_whatsapp": true, "last_active_days": 30}
    
    -- Cached stats
    contact_count integer DEFAULT 0,
    last_sync_at timestamp with time zone,
    
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT contact_lists_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_contact_lists_active ON template.contact_lists(is_active);
CREATE INDEX IF NOT EXISTS idx_contact_lists_type ON template.contact_lists(list_type);
CREATE INDEX IF NOT EXISTS idx_contact_lists_created_by ON template.contact_lists(created_by);

-- Trigger for updated_at on contact_lists
CREATE OR REPLACE TRIGGER set_contact_lists_updated_at
    BEFORE UPDATE ON template.contact_lists
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- Contact List Members: Individual contacts within a list
CREATE TABLE IF NOT EXISTS template.contact_list_members (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    list_id uuid NOT NULL,
    
    -- Contact identifiers (at least one should be provided)
    user_id uuid,
    phone_number character varying(20),
    email character varying(200),
    display_name character varying(200),
    
    -- Channel-specific contact IDs (resolved at send time if null)
    whatsapp_contact_id uuid,
    messenger_contact_id uuid,
    instagram_contact_id uuid,
    telegram_contact_id uuid,
    
    -- Subscription management
    is_subscribed boolean DEFAULT true,
    unsubscribed_at timestamp with time zone,
    
    -- Metadata
    tags jsonb DEFAULT '[]'::jsonb,
    custom_fields jsonb DEFAULT '{}'::jsonb,
    
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT contact_list_members_pkey PRIMARY KEY (id),
    CONSTRAINT contact_list_members_list_fk FOREIGN KEY (list_id) 
        REFERENCES template.contact_lists(id) ON DELETE CASCADE,
    -- Prevent duplicate phone in same list
    CONSTRAINT list_members_phone_unique UNIQUE (list_id, phone_number),
    -- Prevent duplicate email in same list
    CONSTRAINT list_members_email_unique UNIQUE (list_id, email),
    -- Prevent duplicate user in same list
    CONSTRAINT list_members_user_unique UNIQUE (list_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_list_members_list ON template.contact_list_members(list_id);
CREATE INDEX IF NOT EXISTS idx_contact_list_members_subscribed ON template.contact_list_members(list_id, is_subscribed);
CREATE INDEX IF NOT EXISTS idx_contact_list_members_phone ON template.contact_list_members(phone_number);
CREATE INDEX IF NOT EXISTS idx_contact_list_members_email ON template.contact_list_members(email);
CREATE INDEX IF NOT EXISTS idx_contact_list_members_user ON template.contact_list_members(user_id);

-- Broadcasts: Campaign definitions with scheduling and metrics
CREATE TABLE IF NOT EXISTS template.broadcasts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Identification
    name character varying(200) NOT NULL,
    description text,
    
    -- Target audience
    list_id uuid,
    audience_type character varying(20) DEFAULT 'list'
        CHECK (audience_type IN ('list', 'segment', 'all')),
    audience_filter jsonb DEFAULT '{}'::jsonb,
    
    -- Content
    subject text,                                    -- For email channel
    message_text text NOT NULL,
    message_template_id character varying(100),      -- WhatsApp template ID
    message_template_params jsonb DEFAULT '[]'::jsonb, -- Template variable values
    
    -- Channels to send on (array of channel names)
    channels jsonb NOT NULL DEFAULT '["whatsapp"]'::jsonb,
    -- Example: ["whatsapp", "email", "telegram"]
    
    -- Scheduling
    schedule_type character varying(20) DEFAULT 'immediate'
        CHECK (schedule_type IN ('immediate', 'scheduled')),
    scheduled_at timestamp with time zone,
    timezone character varying(50) DEFAULT 'Asia/Riyadh',
    
    -- Rate limiting
    messages_per_second integer DEFAULT 10,
    respect_quiet_hours boolean DEFAULT true,
    quiet_start_time time without time zone DEFAULT '21:00',
    quiet_end_time time without time zone DEFAULT '08:00',
    
    -- Status
    status character varying(20) DEFAULT 'draft'
        CHECK (status IN ('draft', 'scheduled', 'sending', 'paused', 'completed', 'cancelled', 'failed')),
    
    -- Metrics (updated in real-time by broadcast-sender)
    total_recipients integer DEFAULT 0,
    sent_count integer DEFAULT 0,
    delivered_count integer DEFAULT 0,
    read_count integer DEFAULT 0,
    failed_count integer DEFAULT 0,
    skipped_count integer DEFAULT 0,
    
    -- Timestamps
    started_at timestamp with time zone,
    paused_at timestamp with time zone,
    completed_at timestamp with time zone,
    
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT broadcasts_pkey PRIMARY KEY (id),
    CONSTRAINT broadcasts_list_fk FOREIGN KEY (list_id) 
        REFERENCES template.contact_lists(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_broadcasts_status ON template.broadcasts(status);
CREATE INDEX IF NOT EXISTS idx_broadcasts_scheduled ON template.broadcasts(status, scheduled_at)
    WHERE status IN ('scheduled', 'sending');
CREATE INDEX IF NOT EXISTS idx_broadcasts_list ON template.broadcasts(list_id);
CREATE INDEX IF NOT EXISTS idx_broadcasts_created_by ON template.broadcasts(created_by);
CREATE INDEX IF NOT EXISTS idx_broadcasts_created_at ON template.broadcasts(created_at DESC);

-- Trigger for updated_at on broadcasts
CREATE OR REPLACE TRIGGER set_broadcasts_updated_at
    BEFORE UPDATE ON template.broadcasts
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- Broadcast Recipients: Per-recipient delivery tracking
CREATE TABLE IF NOT EXISTS template.broadcast_recipients (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    broadcast_id uuid NOT NULL,
    
    -- Recipient identifiers
    user_id uuid,
    phone_number character varying(20),
    email character varying(200),
    display_name character varying(200),
    
    -- Channel-specific contact IDs
    whatsapp_contact_id uuid,
    messenger_contact_id uuid,
    instagram_contact_id uuid,
    telegram_contact_id uuid,
    
    -- Overall status
    status character varying(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'queued', 'sent', 'delivered', 'read', 'failed', 'skipped')),
    
    -- Per-channel delivery status
    channel_status jsonb DEFAULT '{}'::jsonb,
    -- Example: {"whatsapp": "delivered", "email": "sent", "telegram": "failed"}
    
    -- Timestamps
    sent_at timestamp with time zone,
    delivered_at timestamp with time zone,
    read_at timestamp with time zone,
    failed_at timestamp with time zone,
    
    -- Error tracking
    error_message text,
    retry_count integer DEFAULT 0,
    
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT broadcast_recipients_pkey PRIMARY KEY (id),
    CONSTRAINT broadcast_recipients_broadcast_fk FOREIGN KEY (broadcast_id) 
        REFERENCES template.broadcasts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_broadcast_recipients_broadcast ON template.broadcast_recipients(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_recipients_status ON template.broadcast_recipients(broadcast_id, status);
CREATE INDEX IF NOT EXISTS idx_broadcast_recipients_pending ON template.broadcast_recipients(broadcast_id, status)
    WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_broadcast_recipients_phone ON template.broadcast_recipients(phone_number);

-- Email Configuration: Provider credentials and settings
CREATE TABLE IF NOT EXISTS template.email_config (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Provider
    provider character varying(30) NOT NULL
        CHECK (provider IN ('sendgrid', 'resend', 'mailgun', 'ses', 'smtp')),
    
    -- Credentials (stored encrypted via Supabase vault or config jsonb)
    config jsonb DEFAULT '{}'::jsonb,
    -- SendGrid: {"api_key": "SG.xxx"}
    -- Resend: {"api_key": "re_xxx"}
    -- SMTP: {"host": "smtp.example.com", "port": 587, "username": "...", "password": "..."}
    
    -- Sender identity
    from_email character varying(200) NOT NULL,
    from_name character varying(100),
    reply_to character varying(200),
    
    -- Limits
    is_enabled boolean DEFAULT true,
    daily_limit integer DEFAULT 1000,
    rate_limit_per_second integer DEFAULT 10,
    
    -- Stats
    sent_today integer DEFAULT 0,
    last_sent_at timestamp with time zone,
    last_reset_at timestamp with time zone DEFAULT now(),
    
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT email_config_pkey PRIMARY KEY (id)
);

-- Trigger for updated_at on email_config
CREATE OR REPLACE TRIGGER set_email_config_updated_at
    BEFORE UPDATE ON template.email_config
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Create a new contact list
CREATE OR REPLACE FUNCTION template.create_contact_list(
    p_name text,
    p_description text DEFAULT NULL,
    p_list_type text DEFAULT 'manual',
    p_filter_criteria jsonb DEFAULT '{}'::jsonb,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_list_id UUID;
BEGIN
    INSERT INTO template.contact_lists (name, description, list_type, filter_criteria, created_by)
    VALUES (p_name, p_description, p_list_type, p_filter_criteria, p_created_by)
    RETURNING id INTO v_list_id;
    
    RETURN v_list_id;
END;
$function$;

-- Add members to a contact list (batch insert from JSON array)
CREATE OR REPLACE FUNCTION template.add_list_members(
    p_list_id uuid,
    p_members jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_added INTEGER := 0;
    v_skipped INTEGER := 0;
    v_member JSONB;
BEGIN
    FOR v_member IN SELECT * FROM jsonb_array_elements(p_members)
    LOOP
        BEGIN
            INSERT INTO template.contact_list_members (
                list_id, user_id, phone_number, email, display_name, tags, custom_fields
            ) VALUES (
                p_list_id,
                (v_member->>'user_id')::uuid,
                v_member->>'phone_number',
                v_member->>'email',
                v_member->>'display_name',
                COALESCE(v_member->'tags', '[]'::jsonb),
                COALESCE(v_member->'custom_fields', '{}'::jsonb)
            );
            v_added := v_added + 1;
        EXCEPTION WHEN unique_violation THEN
            v_skipped := v_skipped + 1;
        END;
    END LOOP;
    
    -- Update cached contact count
    UPDATE template.contact_lists
    SET contact_count = (
        SELECT COUNT(*) FROM template.contact_list_members
        WHERE list_id = p_list_id AND is_subscribed = true
    ), updated_at = now()
    WHERE id = p_list_id;
    
    RETURN QUERY SELECT v_added, v_skipped;
END;
$function$;

-- Remove members from a contact list
CREATE OR REPLACE FUNCTION template.remove_list_members(
    p_list_id uuid,
    p_member_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_deleted INTEGER;
BEGIN
    DELETE FROM template.contact_list_members
    WHERE list_id = p_list_id AND id = ANY(p_member_ids);
    
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    
    -- Update cached contact count
    UPDATE template.contact_lists
    SET contact_count = (
        SELECT COUNT(*) FROM template.contact_list_members
        WHERE list_id = p_list_id AND is_subscribed = true
    ), updated_at = now()
    WHERE id = p_list_id;
    
    RETURN v_deleted;
END;
$function$;

-- Get contact list with member count
CREATE OR REPLACE FUNCTION template.get_contact_lists(
    p_include_inactive boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    list_type character varying,
    filter_criteria jsonb,
    contact_count integer,
    last_sync_at timestamp with time zone,
    is_active boolean,
    created_by uuid,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        cl.id, cl.name, cl.description, cl.list_type,
        cl.filter_criteria, cl.contact_count, cl.last_sync_at,
        cl.is_active, cl.created_by, cl.created_at, cl.updated_at
    FROM template.contact_lists cl
    WHERE (p_include_inactive OR cl.is_active = true)
    ORDER BY cl.created_at DESC;
END;
$function$;

-- Get members of a contact list
CREATE OR REPLACE FUNCTION template.get_list_members(
    p_list_id uuid,
    p_limit integer DEFAULT 100,
    p_offset integer DEFAULT 0,
    p_subscribed_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    user_id uuid,
    phone_number character varying,
    email character varying,
    display_name character varying,
    is_subscribed boolean,
    tags jsonb,
    custom_fields jsonb,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        clm.id, clm.user_id, clm.phone_number, clm.email,
        clm.display_name, clm.is_subscribed, clm.tags,
        clm.custom_fields, clm.created_at
    FROM template.contact_list_members clm
    WHERE clm.list_id = p_list_id
    AND (NOT p_subscribed_only OR clm.is_subscribed = true)
    ORDER BY clm.created_at DESC
    LIMIT p_limit OFFSET p_offset;
END;
$function$;

-- Create a new broadcast
CREATE OR REPLACE FUNCTION template.create_broadcast(
    p_name text,
    p_message_text text,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_list_id uuid DEFAULT NULL,
    p_audience_type text DEFAULT 'list',
    p_audience_filter jsonb DEFAULT '{}'::jsonb,
    p_subject text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamp with time zone DEFAULT NULL,
    p_timezone text DEFAULT 'Asia/Riyadh',
    p_messages_per_second integer DEFAULT 10,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_description text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast_id UUID;
BEGIN
    INSERT INTO template.broadcasts (
        name, description, list_id, audience_type, audience_filter,
        subject, message_text, message_template_id, message_template_params,
        channels, schedule_type, scheduled_at, timezone,
        messages_per_second, respect_quiet_hours, quiet_start_time, quiet_end_time,
        status, created_by
    ) VALUES (
        p_name, p_description, p_list_id, p_audience_type, p_audience_filter,
        p_subject, p_message_text, p_message_template_id, p_message_template_params,
        p_channels, p_schedule_type, p_scheduled_at, p_timezone,
        p_messages_per_second, p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time,
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;
    
    RETURN v_broadcast_id;
END;
$function$;

-- Start a broadcast: populate recipients from list and set status to 'sending'
CREATE OR REPLACE FUNCTION template.start_broadcast(p_broadcast_id uuid)
RETURNS TABLE(success boolean, message text, recipient_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast RECORD;
    v_count INTEGER := 0;
BEGIN
    -- Get broadcast details
    SELECT * INTO v_broadcast
    FROM template.broadcasts
    WHERE id = p_broadcast_id;
    
    IF v_broadcast IS NULL THEN
        RETURN QUERY SELECT false, 'Broadcast not found'::text, 0;
        RETURN;
    END IF;
    
    IF v_broadcast.status NOT IN ('draft', 'scheduled', 'paused') THEN
        RETURN QUERY SELECT false, ('Cannot start broadcast with status: ' || v_broadcast.status)::text, 0;
        RETURN;
    END IF;
    
    -- Only populate recipients if not resuming (paused broadcasts already have recipients)
    IF v_broadcast.status != 'paused' THEN
        -- Clear any existing recipients (in case of re-start)
        DELETE FROM template.broadcast_recipients WHERE broadcast_id = p_broadcast_id;
        
        -- Populate recipients from contact list
        IF v_broadcast.list_id IS NOT NULL THEN
            INSERT INTO template.broadcast_recipients (
                broadcast_id, user_id, phone_number, email, display_name,
                whatsapp_contact_id, messenger_contact_id, instagram_contact_id, telegram_contact_id
            )
            SELECT 
                p_broadcast_id, clm.user_id, clm.phone_number, clm.email, clm.display_name,
                clm.whatsapp_contact_id, clm.messenger_contact_id, 
                clm.instagram_contact_id, clm.telegram_contact_id
            FROM template.contact_list_members clm
            WHERE clm.list_id = v_broadcast.list_id
            AND clm.is_subscribed = true;
            
            GET DIAGNOSTICS v_count = ROW_COUNT;
        END IF;
        
        -- Update total recipients count
        UPDATE template.broadcasts
        SET total_recipients = v_count
        WHERE id = p_broadcast_id;
    ELSE
        -- Resuming: count remaining pending
        SELECT COUNT(*) INTO v_count
        FROM template.broadcast_recipients
        WHERE broadcast_id = p_broadcast_id AND status = 'pending';
    END IF;
    
    -- Set broadcast to sending
    UPDATE template.broadcasts
    SET 
        status = 'sending',
        started_at = COALESCE(started_at, now()),
        paused_at = NULL,
        updated_at = now()
    WHERE id = p_broadcast_id;
    
    RETURN QUERY SELECT true, 'Broadcast started'::text, v_count;
END;
$function$;

-- Pause a broadcast
CREATE OR REPLACE FUNCTION template.pause_broadcast(p_broadcast_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.broadcasts
    SET status = 'paused', paused_at = now(), updated_at = now()
    WHERE id = p_broadcast_id AND status = 'sending';
    
    RETURN FOUND;
END;
$function$;

-- Cancel a broadcast
CREATE OR REPLACE FUNCTION template.cancel_broadcast(p_broadcast_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    -- Cancel the broadcast
    UPDATE template.broadcasts
    SET status = 'cancelled', updated_at = now()
    WHERE id = p_broadcast_id AND status IN ('draft', 'scheduled', 'sending', 'paused');
    
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;
    
    -- Mark remaining pending recipients as skipped
    UPDATE template.broadcast_recipients
    SET status = 'skipped'
    WHERE broadcast_id = p_broadcast_id AND status = 'pending';
    
    -- Update skipped count
    UPDATE template.broadcasts
    SET skipped_count = (
        SELECT COUNT(*) FROM template.broadcast_recipients
        WHERE broadcast_id = p_broadcast_id AND status = 'skipped'
    )
    WHERE id = p_broadcast_id;
    
    RETURN TRUE;
END;
$function$;

-- Get next batch of pending recipients for processing
CREATE OR REPLACE FUNCTION template.get_next_broadcast_batch(
    p_broadcast_id uuid,
    p_batch_size integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    user_id uuid,
    phone_number character varying,
    email character varying,
    display_name character varying,
    whatsapp_contact_id uuid,
    messenger_contact_id uuid,
    instagram_contact_id uuid,
    telegram_contact_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    -- Mark batch as queued and return them
    RETURN QUERY
    WITH batch AS (
        SELECT br.id
        FROM template.broadcast_recipients br
        WHERE br.broadcast_id = p_broadcast_id
        AND br.status = 'pending'
        ORDER BY br.created_at
        LIMIT p_batch_size
        FOR UPDATE SKIP LOCKED
    )
    UPDATE template.broadcast_recipients br
    SET status = 'queued'
    FROM batch
    WHERE br.id = batch.id
    RETURNING 
        br.id, br.user_id, br.phone_number, br.email, br.display_name,
        br.whatsapp_contact_id, br.messenger_contact_id,
        br.instagram_contact_id, br.telegram_contact_id;
END;
$function$;

-- Update a recipient's delivery status
CREATE OR REPLACE FUNCTION template.update_recipient_status(
    p_recipient_id uuid,
    p_status text,
    p_channel_status jsonb DEFAULT NULL,
    p_error_message text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.broadcast_recipients
    SET 
        status = p_status,
        channel_status = CASE 
            WHEN p_channel_status IS NOT NULL 
            THEN COALESCE(channel_status, '{}'::jsonb) || p_channel_status
            ELSE channel_status
        END,
        error_message = COALESCE(p_error_message, error_message),
        sent_at = CASE WHEN p_status = 'sent' THEN now() ELSE sent_at END,
        delivered_at = CASE WHEN p_status = 'delivered' THEN now() ELSE delivered_at END,
        read_at = CASE WHEN p_status = 'read' THEN now() ELSE read_at END,
        failed_at = CASE WHEN p_status = 'failed' THEN now() ELSE failed_at END,
        retry_count = CASE WHEN p_status = 'failed' THEN retry_count + 1 ELSE retry_count END
    WHERE id = p_recipient_id;
END;
$function$;

-- Increment a broadcast counter atomically
CREATE OR REPLACE FUNCTION template.increment_broadcast_counter(
    p_broadcast_id uuid,
    p_counter text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    EXECUTE format(
        'UPDATE template.broadcasts SET %I = %I + 1, updated_at = now() WHERE id = $1',
        p_counter, p_counter
    ) USING p_broadcast_id;
END;
$function$;

-- Get broadcast with aggregated stats
CREATE OR REPLACE FUNCTION template.get_broadcast_stats(p_broadcast_id uuid)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    status character varying,
    channels jsonb,
    total_recipients integer,
    sent_count integer,
    delivered_count integer,
    read_count integer,
    failed_count integer,
    skipped_count integer,
    progress_percent numeric,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        b.id, b.name, b.description, b.status, b.channels,
        b.total_recipients, b.sent_count, b.delivered_count,
        b.read_count, b.failed_count, b.skipped_count,
        CASE WHEN b.total_recipients > 0 
            THEN ROUND(((b.sent_count + b.failed_count + b.skipped_count)::numeric / b.total_recipients) * 100, 1)
            ELSE 0 
        END as progress_percent,
        b.started_at, b.completed_at, b.created_at
    FROM template.broadcasts b
    WHERE b.id = p_broadcast_id;
END;
$function$;

-- List broadcasts with pagination
CREATE OR REPLACE FUNCTION template.list_broadcasts(
    p_status text DEFAULT NULL,
    p_limit integer DEFAULT 20,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    status character varying,
    channels jsonb,
    audience_type character varying,
    total_recipients integer,
    sent_count integer,
    failed_count integer,
    schedule_type character varying,
    scheduled_at timestamp with time zone,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        b.id, b.name, b.description, b.status, b.channels,
        b.audience_type, b.total_recipients, b.sent_count, b.failed_count,
        b.schedule_type, b.scheduled_at, b.started_at, b.completed_at,
        b.created_by, b.created_at
    FROM template.broadcasts b
    WHERE (p_status IS NULL OR b.status = p_status)
    ORDER BY b.created_at DESC
    LIMIT p_limit OFFSET p_offset;
END;
$function$;

-- Check if broadcast is complete and finalize
CREATE OR REPLACE FUNCTION template.check_broadcast_complete(p_broadcast_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_pending INTEGER;
    v_queued INTEGER;
BEGIN
    SELECT 
        COUNT(*) FILTER (WHERE status = 'pending'),
        COUNT(*) FILTER (WHERE status = 'queued')
    INTO v_pending, v_queued
    FROM template.broadcast_recipients
    WHERE broadcast_id = p_broadcast_id;
    
    IF v_pending = 0 AND v_queued = 0 THEN
        UPDATE template.broadcasts
        SET 
            status = 'completed',
            completed_at = now(),
            updated_at = now()
        WHERE id = p_broadcast_id AND status = 'sending';
        
        RETURN TRUE;
    END IF;
    
    RETURN FALSE;
END;
$function$;

-- Get email configuration
CREATE OR REPLACE FUNCTION template.get_email_config()
RETURNS TABLE(
    id uuid,
    provider character varying,
    config jsonb,
    from_email character varying,
    from_name character varying,
    reply_to character varying,
    is_enabled boolean,
    daily_limit integer,
    rate_limit_per_second integer,
    sent_today integer,
    last_sent_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        ec.id, ec.provider, ec.config, ec.from_email, ec.from_name,
        ec.reply_to, ec.is_enabled, ec.daily_limit, ec.rate_limit_per_second,
        ec.sent_today, ec.last_sent_at
    FROM template.email_config ec
    WHERE ec.is_enabled = true
    LIMIT 1;
END;
$function$;

-- Update email configuration
CREATE OR REPLACE FUNCTION template.update_email_config(
    p_provider text DEFAULT NULL,
    p_config jsonb DEFAULT NULL,
    p_from_email text DEFAULT NULL,
    p_from_name text DEFAULT NULL,
    p_reply_to text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_daily_limit integer DEFAULT NULL,
    p_rate_limit_per_second integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_config_id UUID;
BEGIN
    SELECT id INTO v_config_id FROM template.email_config LIMIT 1;
    
    IF v_config_id IS NULL THEN
        -- Create new config
        INSERT INTO template.email_config (
            provider, config, from_email, from_name, reply_to,
            is_enabled, daily_limit, rate_limit_per_second
        ) VALUES (
            COALESCE(p_provider, 'sendgrid'),
            COALESCE(p_config, '{}'::jsonb),
            COALESCE(p_from_email, 'noreply@example.com'),
            p_from_name, p_reply_to,
            COALESCE(p_is_enabled, false),
            COALESCE(p_daily_limit, 1000),
            COALESCE(p_rate_limit_per_second, 10)
        );
    ELSE
        UPDATE template.email_config
        SET
            provider = COALESCE(p_provider, provider),
            config = CASE WHEN p_config IS NOT NULL THEN COALESCE(config, '{}'::jsonb) || p_config ELSE config END,
            from_email = COALESCE(p_from_email, from_email),
            from_name = COALESCE(p_from_name, from_name),
            reply_to = COALESCE(p_reply_to, reply_to),
            is_enabled = COALESCE(p_is_enabled, is_enabled),
            daily_limit = COALESCE(p_daily_limit, daily_limit),
            rate_limit_per_second = COALESCE(p_rate_limit_per_second, rate_limit_per_second),
            updated_at = now()
        WHERE id = v_config_id;
    END IF;
    
    RETURN TRUE;
END;
$function$;

-- Increment email sent_today counter (with daily reset)
CREATE OR REPLACE FUNCTION template.increment_email_sent()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_config RECORD;
BEGIN
    SELECT * INTO v_config FROM template.email_config WHERE is_enabled = true LIMIT 1;
    
    IF v_config IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Reset counter if new day
    IF v_config.last_reset_at::date < CURRENT_DATE THEN
        UPDATE template.email_config
        SET sent_today = 1, last_reset_at = now(), last_sent_at = now()
        WHERE id = v_config.id;
        RETURN TRUE;
    END IF;
    
    -- Check daily limit
    IF v_config.sent_today >= v_config.daily_limit THEN
        RETURN FALSE;
    END IF;
    
    UPDATE template.email_config
    SET sent_today = sent_today + 1, last_sent_at = now()
    WHERE id = v_config.id;
    
    RETURN TRUE;
END;
$function$;

-- Unsubscribe a contact from a list
CREATE OR REPLACE FUNCTION template.unsubscribe_list_member(
    p_list_id uuid,
    p_phone_number text DEFAULT NULL,
    p_email text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.contact_list_members
    SET is_subscribed = false, unsubscribed_at = now()
    WHERE list_id = p_list_id
    AND (
        (p_phone_number IS NOT NULL AND phone_number = p_phone_number)
        OR (p_email IS NOT NULL AND email = p_email)
    );
    
    IF FOUND THEN
        -- Update cached count
        UPDATE template.contact_lists
        SET contact_count = (
            SELECT COUNT(*) FROM template.contact_list_members
            WHERE list_id = p_list_id AND is_subscribed = true
        ), updated_at = now()
        WHERE id = p_list_id;
        
        RETURN TRUE;
    END IF;
    
    RETURN FALSE;
END;
$function$;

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

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper for create_contact_list
CREATE OR REPLACE FUNCTION public.create_contact_list(
    p_tenant_id uuid,
    p_name text,
    p_description text DEFAULT NULL,
    p_list_type text DEFAULT 'manual',
    p_filter_criteria jsonb DEFAULT '{}'::jsonb,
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.create_contact_list($1, $2, $3, $4, $5)',
        v_schema
    ) INTO v_result
    USING p_name, p_description, p_list_type, p_filter_criteria, p_created_by;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper for add_list_members
CREATE OR REPLACE FUNCTION public.add_list_members(
    p_tenant_id uuid,
    p_list_id uuid,
    p_members jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.add_list_members($1, $2)',
        v_schema
    ) USING p_list_id, p_members;
END;
$function$;

-- Public wrapper for remove_list_members (direct SQL for reliability)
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

-- Public wrapper for get_contact_lists
CREATE OR REPLACE FUNCTION public.get_contact_lists(
    p_tenant_id uuid,
    p_include_inactive boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    list_type character varying,
    filter_criteria jsonb,
    contact_count integer,
    last_sync_at timestamp with time zone,
    is_active boolean,
    created_by uuid,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_lists($1)',
        v_schema
    ) USING p_include_inactive;
END;
$function$;

-- Public wrapper for get_list_members
CREATE OR REPLACE FUNCTION public.get_list_members(
    p_tenant_id uuid,
    p_list_id uuid,
    p_limit integer DEFAULT 100,
    p_offset integer DEFAULT 0,
    p_subscribed_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    user_id uuid,
    phone_number character varying,
    email character varying,
    display_name character varying,
    is_subscribed boolean,
    tags jsonb,
    custom_fields jsonb,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_list_members($1, $2, $3, $4)',
        v_schema
    ) USING p_list_id, p_limit, p_offset, p_subscribed_only;
END;
$function$;

-- Public wrapper for create_broadcast
CREATE OR REPLACE FUNCTION public.create_broadcast(
    p_tenant_id uuid,
    p_name text,
    p_message_text text,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_list_id uuid DEFAULT NULL,
    p_audience_type text DEFAULT 'list',
    p_audience_filter jsonb DEFAULT '{}'::jsonb,
    p_subject text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamp with time zone DEFAULT NULL,
    p_timezone text DEFAULT 'Asia/Riyadh',
    p_messages_per_second integer DEFAULT 10,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_description text DEFAULT NULL,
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.create_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)',
        v_schema
    ) INTO v_result
    USING p_name, p_message_text, p_channels, p_list_id, p_audience_type,
          p_audience_filter, p_subject, p_message_template_id, p_message_template_params,
          p_schedule_type, p_scheduled_at, p_timezone, p_messages_per_second,
          p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_description, p_created_by;
    
    RETURN v_result;
END;
$function$;

-- Public wrapper for start_broadcast (direct SQL with platform filtering)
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

-- Public wrapper for pause_broadcast
CREATE OR REPLACE FUNCTION public.pause_broadcast(
    p_tenant_id uuid,
    p_broadcast_id uuid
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.pause_broadcast($1)',
        v_schema
    ) INTO v_result USING p_broadcast_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for cancel_broadcast
CREATE OR REPLACE FUNCTION public.cancel_broadcast(
    p_tenant_id uuid,
    p_broadcast_id uuid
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.cancel_broadcast($1)',
        v_schema
    ) INTO v_result USING p_broadcast_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for get_next_broadcast_batch
CREATE OR REPLACE FUNCTION public.get_next_broadcast_batch(
    p_tenant_id uuid,
    p_broadcast_id uuid,
    p_batch_size integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    user_id uuid,
    phone_number character varying,
    email character varying,
    display_name character varying,
    whatsapp_contact_id uuid,
    messenger_contact_id uuid,
    instagram_contact_id uuid,
    telegram_contact_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_next_broadcast_batch($1, $2)',
        v_schema
    ) USING p_broadcast_id, p_batch_size;
END;
$function$;

-- Public wrapper for update_recipient_status
CREATE OR REPLACE FUNCTION public.update_recipient_status(
    p_tenant_id uuid,
    p_recipient_id uuid,
    p_status text,
    p_channel_status jsonb DEFAULT NULL,
    p_error_message text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.update_recipient_status($1, $2, $3, $4)',
        v_schema
    ) USING p_recipient_id, p_status, p_channel_status, p_error_message;
END;
$function$;

-- Public wrapper for increment_broadcast_counter
CREATE OR REPLACE FUNCTION public.increment_broadcast_counter(
    p_tenant_id uuid,
    p_broadcast_id uuid,
    p_counter text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.increment_broadcast_counter($1, $2)',
        v_schema
    ) USING p_broadcast_id, p_counter;
END;
$function$;

-- Public wrapper for get_broadcast_stats
CREATE OR REPLACE FUNCTION public.get_broadcast_stats(
    p_tenant_id uuid,
    p_broadcast_id uuid
)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    status character varying,
    channels jsonb,
    total_recipients integer,
    sent_count integer,
    delivered_count integer,
    read_count integer,
    failed_count integer,
    skipped_count integer,
    progress_percent numeric,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_broadcast_stats($1)',
        v_schema
    ) USING p_broadcast_id;
END;
$function$;

-- Public wrapper for list_broadcasts
CREATE OR REPLACE FUNCTION public.list_broadcasts(
    p_tenant_id uuid,
    p_status text DEFAULT NULL,
    p_limit integer DEFAULT 20,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    name character varying,
    description text,
    status character varying,
    channels jsonb,
    audience_type character varying,
    total_recipients integer,
    sent_count integer,
    failed_count integer,
    schedule_type character varying,
    scheduled_at timestamp with time zone,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.list_broadcasts($1, $2, $3)',
        v_schema
    ) USING p_status, p_limit, p_offset;
END;
$function$;

-- Public wrapper for check_broadcast_complete
CREATE OR REPLACE FUNCTION public.check_broadcast_complete(
    p_tenant_id uuid,
    p_broadcast_id uuid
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.check_broadcast_complete($1)',
        v_schema
    ) INTO v_result USING p_broadcast_id;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for get_email_config
CREATE OR REPLACE FUNCTION public.get_email_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider character varying,
    config jsonb,
    from_email character varying,
    from_name character varying,
    reply_to character varying,
    is_enabled boolean,
    daily_limit integer,
    rate_limit_per_second integer,
    sent_today integer,
    last_sent_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_email_config()',
        v_schema
    );
END;
$function$;

-- Public wrapper for update_email_config
CREATE OR REPLACE FUNCTION public.update_email_config(
    p_tenant_id uuid,
    p_provider text DEFAULT NULL,
    p_config jsonb DEFAULT NULL,
    p_from_email text DEFAULT NULL,
    p_from_name text DEFAULT NULL,
    p_reply_to text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_daily_limit integer DEFAULT NULL,
    p_rate_limit_per_second integer DEFAULT NULL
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.update_email_config($1, $2, $3, $4, $5, $6, $7, $8)',
        v_schema
    ) INTO v_result
    USING p_provider, p_config, p_from_email, p_from_name, p_reply_to,
          p_is_enabled, p_daily_limit, p_rate_limit_per_second;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for increment_email_sent
CREATE OR REPLACE FUNCTION public.increment_email_sent(p_tenant_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result BOOLEAN;
BEGIN
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.increment_email_sent()',
        v_schema
    ) INTO v_result;
    
    RETURN COALESCE(v_result, FALSE);
END;
$function$;

-- Public wrapper for unsubscribe_list_member
CREATE OR REPLACE FUNCTION public.unsubscribe_list_member(
    p_tenant_id uuid,
    p_list_id uuid,
    p_phone_number text DEFAULT NULL,
    p_email text DEFAULT NULL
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
    FROM public.tenants t WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.unsubscribe_list_member($1, $2, $3)',
        v_schema
    ) INTO v_result
    USING p_list_id, p_phone_number, p_email;
    
    RETURN COALESCE(v_result, FALSE);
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




-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.create_contact_list(uuid, text, text, text, jsonb, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_list_members(uuid, uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_list_members(uuid, uuid, uuid[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_lists(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_list_members(uuid, uuid, integer, integer, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_broadcast(uuid, text, text, jsonb, uuid, text, jsonb, text, text, jsonb, text, timestamptz, text, integer, boolean, time, time, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.start_broadcast(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pause_broadcast(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_broadcast(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_next_broadcast_batch(uuid, uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_recipient_status(uuid, uuid, text, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_broadcast_counter(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_broadcast_stats(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_broadcasts(uuid, text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_broadcast_complete(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_email_config(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_email_config(uuid, text, jsonb, text, text, text, boolean, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_email_sent(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unsubscribe_list_member(uuid, uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_selected_social_contacts(uuid, uuid, jsonb) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║   MASS MESSAGING TABLES AND FUNCTIONS CREATED SUCCESSFULLY  ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables Created:                                            ║';
    RAISE NOTICE '║    - template.contact_lists                                 ║';
    RAISE NOTICE '║    - template.contact_list_members                          ║';
    RAISE NOTICE '║    - template.broadcasts                                    ║';
    RAISE NOTICE '║    - template.broadcast_recipients                          ║';
    RAISE NOTICE '║    - template.email_config                                  ║';
    RAISE NOTICE '║                                                             ║';
    RAISE NOTICE '║  Template Functions Created:                                ║';
    RAISE NOTICE '║    - create_contact_list, add_list_members                  ║';
    RAISE NOTICE '║    - remove_list_members, get_contact_lists                 ║';
    RAISE NOTICE '║    - get_list_members, create_broadcast                     ║';
    RAISE NOTICE '║    - start_broadcast, pause_broadcast, cancel_broadcast     ║';
    RAISE NOTICE '║    - get_next_broadcast_batch, update_recipient_status      ║';
    RAISE NOTICE '║    - increment_broadcast_counter, get_broadcast_stats       ║';
    RAISE NOTICE '║    - list_broadcasts, check_broadcast_complete              ║';
    RAISE NOTICE '║    - get_email_config, update_email_config                  ║';
    RAISE NOTICE '║    - increment_email_sent, unsubscribe_list_member          ║';
    RAISE NOTICE '║                                                             ║';
    RAISE NOTICE '║  Public Wrappers: All above with p_tenant_id routing        ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
