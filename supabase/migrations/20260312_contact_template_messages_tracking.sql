-- =====================================================
-- CONTACT TEMPLATE MESSAGES TRACKING
-- =====================================================
-- 
-- Purpose: Track all template messages sent to contacts for better management.
-- Managers can view communication history with each contact, including:
--   - Broadcast template messages
--   - AI chat template messages (conversation reopen)
--   - Manual template sends
--
-- This provides visibility into:
--   - When was this contact last contacted?
--   - What type of messages were sent?
--   - Delivery status of template messages
--   - Marketing vs Utility template usage per contact
-- =====================================================

-- =====================================================
-- 1. TEMPLATE: Contact Template Messages Table
-- =====================================================

CREATE TABLE IF NOT EXISTS template.contact_template_messages (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Contact identification (at least one should be set)
    whatsapp_contact_id uuid,
    messenger_contact_id uuid,
    instagram_contact_id uuid,
    telegram_contact_id uuid,
    phone_number character varying(20),
    
    -- Channel and platform
    channel character varying(20) NOT NULL
        CHECK (channel IN ('whatsapp', 'messenger', 'instagram', 'telegram')),
    
    -- Template information
    template_name character varying(100) NOT NULL,
    template_language character varying(10) DEFAULT 'ar',
    template_category character varying(30),  -- MARKETING, UTILITY, AUTHENTICATION
    template_params jsonb DEFAULT '{}'::jsonb,
    
    -- Message context
    message_type character varying(30) NOT NULL
        CHECK (message_type IN ('broadcast', 'ai_chat_reopen', 'manual_send', 'automation', 'follow_up')),
    
    -- Source reference (one should be set based on message_type)
    broadcast_id uuid,
    broadcast_name character varying(200),
    chat_session_id uuid,
    automation_id uuid,
    
    -- Delivery tracking
    status character varying(20) DEFAULT 'pending'
        CHECK (status IN ('pending', 'sent', 'delivered', 'read', 'failed', 'rejected')),
    external_message_id character varying(100),  -- WhatsApp message ID from Meta
    
    -- Timestamps
    sent_at timestamp with time zone DEFAULT now(),
    delivered_at timestamp with time zone,
    read_at timestamp with time zone,
    failed_at timestamp with time zone,
    
    -- Error tracking
    error_code character varying(50),
    error_message text,
    
    -- Sent by (agent or system)
    sent_by_user_id uuid,
    sent_by_system boolean DEFAULT false,
    
    -- Metadata
    metadata jsonb DEFAULT '{}'::jsonb,
    
    created_at timestamp with time zone DEFAULT now(),
    
    CONSTRAINT contact_template_messages_pkey PRIMARY KEY (id)
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_ctm_whatsapp_contact 
    ON template.contact_template_messages(whatsapp_contact_id) 
    WHERE whatsapp_contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ctm_phone 
    ON template.contact_template_messages(phone_number) 
    WHERE phone_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ctm_channel 
    ON template.contact_template_messages(channel);

CREATE INDEX IF NOT EXISTS idx_ctm_message_type 
    ON template.contact_template_messages(message_type);

CREATE INDEX IF NOT EXISTS idx_ctm_template_name 
    ON template.contact_template_messages(template_name);

CREATE INDEX IF NOT EXISTS idx_ctm_template_category 
    ON template.contact_template_messages(template_category);

CREATE INDEX IF NOT EXISTS idx_ctm_broadcast 
    ON template.contact_template_messages(broadcast_id) 
    WHERE broadcast_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ctm_status 
    ON template.contact_template_messages(status);

CREATE INDEX IF NOT EXISTS idx_ctm_sent_at 
    ON template.contact_template_messages(sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctm_sent_by_user 
    ON template.contact_template_messages(sent_by_user_id) 
    WHERE sent_by_user_id IS NOT NULL;

-- Composite index for contact history lookup
CREATE INDEX IF NOT EXISTS idx_ctm_contact_history 
    ON template.contact_template_messages(phone_number, sent_at DESC);


-- =====================================================
-- 2. TEMPLATE: Log a template message sent to a contact
-- =====================================================

CREATE OR REPLACE FUNCTION template.log_contact_template_message(
    p_channel text,
    p_template_name text,
    p_template_language text DEFAULT 'ar',
    p_template_category text DEFAULT NULL,
    p_template_params jsonb DEFAULT '{}'::jsonb,
    p_message_type text DEFAULT 'broadcast',
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL,
    p_broadcast_id uuid DEFAULT NULL,
    p_broadcast_name text DEFAULT NULL,
    p_chat_session_id uuid DEFAULT NULL,
    p_external_message_id text DEFAULT NULL,
    p_status text DEFAULT 'sent',
    p_sent_by_user_id uuid DEFAULT NULL,
    p_sent_by_system boolean DEFAULT true,
    p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id uuid;
BEGIN
    INSERT INTO template.contact_template_messages (
        channel,
        template_name,
        template_language,
        template_category,
        template_params,
        message_type,
        phone_number,
        whatsapp_contact_id,
        broadcast_id,
        broadcast_name,
        chat_session_id,
        external_message_id,
        status,
        sent_by_user_id,
        sent_by_system,
        metadata,
        sent_at
    ) VALUES (
        p_channel,
        p_template_name,
        p_template_language,
        p_template_category,
        p_template_params,
        p_message_type,
        p_phone_number,
        p_whatsapp_contact_id,
        p_broadcast_id,
        p_broadcast_name,
        p_chat_session_id,
        p_external_message_id,
        p_status,
        p_sent_by_user_id,
        p_sent_by_system,
        p_metadata,
        now()
    )
    RETURNING id INTO v_id;
    
    RETURN v_id;
END;
$function$;


-- =====================================================
-- 3. TEMPLATE: Update template message delivery status
-- =====================================================

CREATE OR REPLACE FUNCTION template.update_template_message_status(
    p_external_message_id text,
    p_status text,
    p_error_code text DEFAULT NULL,
    p_error_message text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_updated boolean := false;
BEGIN
    UPDATE template.contact_template_messages
    SET 
        status = p_status,
        delivered_at = CASE WHEN p_status = 'delivered' THEN now() ELSE delivered_at END,
        read_at = CASE WHEN p_status = 'read' THEN now() ELSE read_at END,
        failed_at = CASE WHEN p_status IN ('failed', 'rejected') THEN now() ELSE failed_at END,
        error_code = COALESCE(p_error_code, error_code),
        error_message = COALESCE(p_error_message, error_message)
    WHERE external_message_id = p_external_message_id;
    
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated > 0;
END;
$function$;


-- =====================================================
-- 4. TEMPLATE: Get template message history for a contact
-- =====================================================

CREATE OR REPLACE FUNCTION template.get_contact_template_history(
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    channel text,
    template_name text,
    template_category text,
    message_type text,
    broadcast_name text,
    status text,
    sent_at timestamptz,
    delivered_at timestamptz,
    read_at timestamptz,
    error_message text,
    sent_by_user_id uuid,
    sent_by_system boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        ctm.id,
        ctm.channel::text,
        ctm.template_name::text,
        ctm.template_category::text,
        ctm.message_type::text,
        ctm.broadcast_name::text,
        ctm.status::text,
        ctm.sent_at,
        ctm.delivered_at,
        ctm.read_at,
        ctm.error_message::text,
        ctm.sent_by_user_id,
        ctm.sent_by_system
    FROM template.contact_template_messages ctm
    WHERE 
        (p_phone_number IS NOT NULL AND ctm.phone_number = p_phone_number)
        OR (p_whatsapp_contact_id IS NOT NULL AND ctm.whatsapp_contact_id = p_whatsapp_contact_id)
    ORDER BY ctm.sent_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$;


-- =====================================================
-- 5. TEMPLATE: Get template message stats for a contact
-- =====================================================

CREATE OR REPLACE FUNCTION template.get_contact_template_stats(
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL
)
RETURNS TABLE(
    total_messages integer,
    marketing_messages integer,
    utility_messages integer,
    broadcast_messages integer,
    ai_chat_messages integer,
    delivered_count integer,
    failed_count integer,
    last_template_sent_at timestamptz,
    last_marketing_sent_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::integer AS total_messages,
        COUNT(*) FILTER (WHERE ctm.template_category = 'MARKETING')::integer AS marketing_messages,
        COUNT(*) FILTER (WHERE ctm.template_category = 'UTILITY')::integer AS utility_messages,
        COUNT(*) FILTER (WHERE ctm.message_type = 'broadcast')::integer AS broadcast_messages,
        COUNT(*) FILTER (WHERE ctm.message_type = 'ai_chat_reopen')::integer AS ai_chat_messages,
        COUNT(*) FILTER (WHERE ctm.status = 'delivered')::integer AS delivered_count,
        COUNT(*) FILTER (WHERE ctm.status IN ('failed', 'rejected'))::integer AS failed_count,
        MAX(ctm.sent_at) AS last_template_sent_at,
        MAX(ctm.sent_at) FILTER (WHERE ctm.template_category = 'MARKETING') AS last_marketing_sent_at
    FROM template.contact_template_messages ctm
    WHERE 
        (p_phone_number IS NOT NULL AND ctm.phone_number = p_phone_number)
        OR (p_whatsapp_contact_id IS NOT NULL AND ctm.whatsapp_contact_id = p_whatsapp_contact_id);
END;
$function$;


-- =====================================================
-- 6. TEMPLATE: Get broadcast template analytics
-- =====================================================

CREATE OR REPLACE FUNCTION template.get_broadcast_template_analytics(
    p_broadcast_id uuid
)
RETURNS TABLE(
    total_sent integer,
    delivered integer,
    read_count integer,
    failed integer,
    pending integer,
    delivery_rate numeric,
    read_rate numeric
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::integer AS total_sent,
        COUNT(*) FILTER (WHERE ctm.status = 'delivered')::integer AS delivered,
        COUNT(*) FILTER (WHERE ctm.status = 'read')::integer AS read_count,
        COUNT(*) FILTER (WHERE ctm.status IN ('failed', 'rejected'))::integer AS failed,
        COUNT(*) FILTER (WHERE ctm.status = 'pending')::integer AS pending,
        ROUND(
            (COUNT(*) FILTER (WHERE ctm.status IN ('delivered', 'read'))::numeric / NULLIF(COUNT(*), 0)) * 100, 
            2
        ) AS delivery_rate,
        ROUND(
            (COUNT(*) FILTER (WHERE ctm.status = 'read')::numeric / NULLIF(COUNT(*) FILTER (WHERE ctm.status IN ('delivered', 'read')), 0)) * 100, 
            2
        ) AS read_rate
    FROM template.contact_template_messages ctm
    WHERE ctm.broadcast_id = p_broadcast_id;
END;
$function$;


-- =====================================================
-- 7. PUBLIC WRAPPERS
-- =====================================================

-- Log template message
CREATE OR REPLACE FUNCTION public.log_contact_template_message(
    p_tenant_id uuid,
    p_channel text,
    p_template_name text,
    p_template_language text DEFAULT 'ar',
    p_template_category text DEFAULT NULL,
    p_template_params jsonb DEFAULT '{}'::jsonb,
    p_message_type text DEFAULT 'broadcast',
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL,
    p_broadcast_id uuid DEFAULT NULL,
    p_broadcast_name text DEFAULT NULL,
    p_chat_session_id uuid DEFAULT NULL,
    p_external_message_id text DEFAULT NULL,
    p_status text DEFAULT 'sent',
    p_sent_by_user_id uuid DEFAULT NULL,
    p_sent_by_system boolean DEFAULT true,
    p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    
    EXECUTE format(
        'SELECT %I.log_contact_template_message($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)',
        v_schema
    ) INTO v_id
    USING p_channel, p_template_name, p_template_language, p_template_category, p_template_params,
          p_message_type, p_phone_number, p_whatsapp_contact_id, p_broadcast_id, p_broadcast_name,
          p_chat_session_id, p_external_message_id, p_status, p_sent_by_user_id, p_sent_by_system, p_metadata;
    
    RETURN v_id;
END;
$function$;

-- Update template message status
CREATE OR REPLACE FUNCTION public.update_template_message_status(
    p_tenant_id uuid,
    p_external_message_id text,
    p_status text,
    p_error_code text DEFAULT NULL,
    p_error_message text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    
    EXECUTE format(
        'SELECT %I.update_template_message_status($1,$2,$3,$4)',
        v_schema
    ) INTO v_result
    USING p_external_message_id, p_status, p_error_code, p_error_message;
    
    RETURN v_result;
END;
$function$;

-- Get contact template history
CREATE OR REPLACE FUNCTION public.get_contact_template_history(
    p_tenant_id uuid,
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    channel text,
    template_name text,
    template_category text,
    message_type text,
    broadcast_name text,
    status text,
    sent_at timestamptz,
    delivered_at timestamptz,
    read_at timestamptz,
    error_message text,
    sent_by_user_id uuid,
    sent_by_system boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_template_history($1,$2,$3,$4)',
        v_schema
    ) USING p_phone_number, p_whatsapp_contact_id, p_limit, p_offset;
END;
$function$;

-- Get contact template stats
CREATE OR REPLACE FUNCTION public.get_contact_template_stats(
    p_tenant_id uuid,
    p_phone_number text DEFAULT NULL,
    p_whatsapp_contact_id uuid DEFAULT NULL
)
RETURNS TABLE(
    total_messages integer,
    marketing_messages integer,
    utility_messages integer,
    broadcast_messages integer,
    ai_chat_messages integer,
    delivered_count integer,
    failed_count integer,
    last_template_sent_at timestamptz,
    last_marketing_sent_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_template_stats($1,$2)',
        v_schema
    ) USING p_phone_number, p_whatsapp_contact_id;
END;
$function$;

-- Get broadcast template analytics
CREATE OR REPLACE FUNCTION public.get_broadcast_template_analytics(
    p_tenant_id uuid,
    p_broadcast_id uuid
)
RETURNS TABLE(
    total_sent integer,
    delivered integer,
    read_count integer,
    failed integer,
    pending integer,
    delivery_rate numeric,
    read_rate numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_broadcast_template_analytics($1)',
        v_schema
    ) USING p_broadcast_id;
END;
$function$;


-- =====================================================
-- 8. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.log_contact_template_message(uuid, text, text, text, text, jsonb, text, text, uuid, uuid, text, uuid, text, text, uuid, boolean, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_template_message_status(uuid, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_template_history(uuid, text, uuid, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_template_stats(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_broadcast_template_analytics(uuid, uuid) TO authenticated, service_role;


-- =====================================================
-- 9. SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  CONTACT TEMPLATE MESSAGES TRACKING CREATED SUCCESSFULLY    ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Table Created:                                              ║';
    RAISE NOTICE '║    - contact_template_messages                              ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Template Functions:                                          ║';
    RAISE NOTICE '║    - log_contact_template_message()                         ║';
    RAISE NOTICE '║    - update_template_message_status()                       ║';
    RAISE NOTICE '║    - get_contact_template_history()                         ║';
    RAISE NOTICE '║    - get_contact_template_stats()                           ║';
    RAISE NOTICE '║    - get_broadcast_template_analytics()                     ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrappers: 5 (all with p_tenant_id routing)          ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
