-- =====================================================
-- WHATSAPP INTEGRATION - COMPREHENSIVE MIGRATION
-- =====================================================
-- Migration: 20260110000001_whatsapp_integration_schema.sql
-- Description: Complete schema for WhatsApp integration with:
--   - whatsapp_contacts table with auth modes
--   - Enhanced messaging_channels for provider abstraction
--   - Chat sessions with WhatsApp support
--   - Message deduplication
--   - Ticket source enhancement
--   - RPC functions for WhatsApp operations
-- =====================================================

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get all active tenant schemas
CREATE OR REPLACE FUNCTION public.get_tenant_schemas()
RETURNS TABLE(schema_name text) AS $$
BEGIN
  RETURN QUERY
  SELECT n.nspname::text
  FROM pg_catalog.pg_namespace n
  WHERE n.nspname LIKE 'tenant_%'
    AND n.nspname NOT LIKE 'tenant_template%'
  ORDER BY n.nspname;
END;
$$ LANGUAGE plpgsql STABLE;

-- =====================================================
-- APPLY TO TEMPLATE SCHEMA FIRST
-- =====================================================

-- 1. WHATSAPP CONTACTS TABLE
-- Track WhatsApp contacts per tenant with authentication status
CREATE TABLE IF NOT EXISTS tenant_template.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_number character varying(20) NOT NULL,   -- International format: +966XXXXXXXXX
  user_id uuid,                                  -- FK to users (NULL if unauthenticated)
  display_name character varying(100),           -- WhatsApp profile name
  
  -- Authentication Status
  auth_status character varying(20) NOT NULL DEFAULT 'unauthenticated'
    CHECK (auth_status IN (
      'unauthenticated',       -- Unknown customer, no account link
      'pending_verification',  -- Customer initiated linking, awaiting OTP
      'authenticated',         -- Phone verified and linked to user account
      'blocked'                -- Contact blocked from service
    )),
  
  -- Verification Fields
  verification_code character varying(10),       -- OTP for phone linking
  verification_expires_at timestamp with time zone,
  verification_attempts integer DEFAULT 0,
  pending_email character varying(255),          -- Email being verified for linking
  last_verified_at timestamp with time zone,
  
  -- Context Fields
  preferred_language character varying(10) DEFAULT 'ar',
  last_message_at timestamp with time zone,
  total_messages integer DEFAULT 0,
  total_sessions integer DEFAULT 0,
  current_session_id uuid,                       -- Active chat session
  
  -- Metadata
  metadata jsonb DEFAULT '{}'::jsonb,            -- WhatsApp profile info
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
  CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) 
    REFERENCES tenant_template.users(id) ON DELETE SET NULL
);

-- Indexes for whatsapp_contacts
CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_auth 
  ON tenant_template.whatsapp_contacts(auth_status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_user 
  ON tenant_template.whatsapp_contacts(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_phone 
  ON tenant_template.whatsapp_contacts(phone_number);

-- 2. PROCESSED WHATSAPP MESSAGES TABLE
-- For message deduplication
CREATE TABLE IF NOT EXISTS tenant_template.processed_whatsapp_messages (
  message_id character varying(100) NOT NULL,
  contact_id uuid,
  processed_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT processed_whatsapp_messages_pkey PRIMARY KEY (message_id),
  CONSTRAINT processed_whatsapp_messages_contact_fkey FOREIGN KEY (contact_id)
    REFERENCES tenant_template.whatsapp_contacts(id) ON DELETE SET NULL
);

-- Index for cleanup
CREATE INDEX IF NOT EXISTS idx_processed_whatsapp_messages_time 
  ON tenant_template.processed_whatsapp_messages(processed_at);

-- 3. WHATSAPP MESSAGE QUEUE TABLE
-- For reliable message delivery
CREATE TABLE IF NOT EXISTS tenant_template.whatsapp_message_queue (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_id uuid,                               -- Nullable for rate tracking entries
  phone_number character varying(20) NOT NULL,
  message_text text NOT NULL,
  message_type character varying(20) DEFAULT 'text'
    CHECK (message_type IN ('text', 'template', 'status_notification')),
  status character varying(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'delivered', 'read', 'failed')),
  external_message_id character varying(100),    -- Provider's message ID
  retry_count integer DEFAULT 0,
  max_retries integer DEFAULT 5,
  last_error text,
  scheduled_at timestamp with time zone DEFAULT now(),
  sent_at timestamp with time zone,
  delivered_at timestamp with time zone,
  read_at timestamp with time zone,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_message_queue_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_message_queue_contact_fkey FOREIGN KEY (contact_id)
    REFERENCES tenant_template.whatsapp_contacts(id) ON DELETE CASCADE
);

-- Indexes for queue processing
CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_status 
  ON tenant_template.whatsapp_message_queue(status) WHERE status IN ('pending', 'sending');
CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_scheduled 
  ON tenant_template.whatsapp_message_queue(scheduled_at) WHERE status = 'pending';

-- 4. ENHANCE MESSAGING CHANNELS TABLE
-- Add provider abstraction fields
ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS provider_type character varying(30) DEFAULT 'waha'
    CHECK (provider_type IN ('waha', 'meta_cloud', 'twilio', '360dialog', 'vonage'));

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS session_name character varying(100);

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS phone_number character varying(20);

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS session_status character varying(20) DEFAULT 'disconnected'
    CHECK (session_status IN ('connected', 'connecting', 'disconnected', 'qr_needed', 'error'));

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS last_connected_at timestamp with time zone;

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS auth_settings jsonb DEFAULT '{
    "allow_guest_tickets": true,
    "require_name_for_guest": true,
    "prompt_linking_after_messages": 5,
    "otp_expiry_minutes": 10,
    "max_otp_attempts": 3,
    "session_timeout_minutes": 30,
    "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟",
    "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟"
  }'::jsonb;

ALTER TABLE tenant_template.messaging_channels 
  ADD COLUMN IF NOT EXISTS rate_limits jsonb DEFAULT '{
    "messages_per_minute": 30,
    "messages_per_hour": 500,
    "messages_per_day": 1000
  }'::jsonb;

-- 5. ENHANCE TICKETS TABLE - Add 'whatsapp' to source enum
-- First, drop the existing constraint
ALTER TABLE tenant_template.tickets 
  DROP CONSTRAINT IF EXISTS tickets_source_check;

-- Add new constraint with 'whatsapp'
ALTER TABLE tenant_template.tickets 
  ADD CONSTRAINT tickets_source_check 
  CHECK (source::text = ANY (ARRAY[
    'web'::character varying, 
    'email'::character varying, 
    'api'::character varying, 
    'chat'::character varying, 
    'phone'::character varying,
    'whatsapp'::character varying
  ]::text[]));

-- Add whatsapp_contact_id to tickets for direct linking
ALTER TABLE tenant_template.tickets 
  ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid;

-- Add index for ticket source filtering (performance)
CREATE INDEX IF NOT EXISTS idx_tickets_source 
  ON tenant_template.tickets(source);

-- 6. ENHANCE CHAT SESSIONS TABLE
-- Add whatsapp-specific fields
ALTER TABLE tenant_template.chat_sessions 
  ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid;

ALTER TABLE tenant_template.chat_sessions 
  ADD COLUMN IF NOT EXISTS external_id character varying(100);

-- Update channel constraint to include 'whatsapp'
ALTER TABLE tenant_template.chat_sessions 
  DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;

ALTER TABLE tenant_template.chat_sessions 
  ADD CONSTRAINT chat_sessions_channel_check 
  CHECK (channel::text = ANY (ARRAY[
    'web'::character varying,
    'whatsapp'::character varying,
    'telegram'::character varying,
    'sms'::character varying
  ]::text[]));

-- 7. ENHANCE CHAT MESSAGES TABLE
-- Add 'agent' role for agent replies
ALTER TABLE tenant_template.chat_messages 
  DROP CONSTRAINT IF EXISTS chat_messages_role_check;

ALTER TABLE tenant_template.chat_messages 
  ADD CONSTRAINT chat_messages_role_check 
  CHECK (role::text = ANY (ARRAY[
    'user'::character varying, 
    'assistant'::character varying, 
    'system'::character varying,
    'agent'::character varying
  ]::text[]));

-- Add agent_id for agent messages
ALTER TABLE tenant_template.chat_messages 
  ADD COLUMN IF NOT EXISTS agent_id uuid;

-- Add delivery status for WhatsApp
ALTER TABLE tenant_template.chat_messages 
  ADD COLUMN IF NOT EXISTS delivery_status character varying(20)
    CHECK (delivery_status IS NULL OR delivery_status IN ('sent', 'delivered', 'read', 'failed'));

ALTER TABLE tenant_template.chat_messages 
  ADD COLUMN IF NOT EXISTS external_message_id character varying(100);

-- =====================================================
-- RPC FUNCTIONS FOR WHATSAPP OPERATIONS
-- =====================================================

-- Function: resolve_whatsapp_contact
-- Finds or creates a WhatsApp contact and returns their context
CREATE OR REPLACE FUNCTION tenant_template.resolve_whatsapp_contact(
  p_phone_number TEXT,
  p_whatsapp_name TEXT DEFAULT NULL
) RETURNS TABLE(
  contact_id UUID,
  user_id UUID,
  auth_status TEXT,
  customer_name TEXT,
  customer_email TEXT,
  recent_tickets JSONB,
  is_new_contact BOOLEAN,
  current_session_id UUID
) AS $$
DECLARE
  v_contact_id UUID;
  v_user_id UUID;
  v_auth_status TEXT;
  v_session_id UUID;
  v_is_new BOOLEAN := FALSE;
BEGIN
  -- Try to find existing contact
  SELECT wc.id, wc.user_id, wc.auth_status, wc.current_session_id
  INTO v_contact_id, v_user_id, v_auth_status, v_session_id
  FROM tenant_template.whatsapp_contacts wc
  WHERE wc.phone_number = p_phone_number;
  
  -- Create new contact if not found
  IF v_contact_id IS NULL THEN
    INSERT INTO tenant_template.whatsapp_contacts (phone_number, display_name, auth_status)
    VALUES (p_phone_number, p_whatsapp_name, 'unauthenticated')
    RETURNING id, user_id, auth_status INTO v_contact_id, v_user_id, v_auth_status;
    v_is_new := TRUE;
  ELSE
    -- Update last message timestamp and display name
    UPDATE tenant_template.whatsapp_contacts
    SET last_message_at = NOW(),
        total_messages = total_messages + 1,
        display_name = COALESCE(p_whatsapp_name, display_name),
        updated_at = NOW()
    WHERE id = v_contact_id;
  END IF;
  
  -- Return contact info with user details if authenticated
  RETURN QUERY
  SELECT 
    v_contact_id,
    v_user_id,
    v_auth_status,
    u.full_name,
    u.email,
    CASE 
      WHEN v_user_id IS NOT NULL THEN (
        SELECT COALESCE(jsonb_agg(ticket_summary), '[]'::jsonb)
        FROM (
          SELECT jsonb_build_object(
            'id', t.id,
            'number', t.ticket_number,
            'subject', t.subject,
            'status', t.status,
            'created_at', t.created_at
          ) as ticket_summary
          FROM tenant_template.tickets t
          WHERE t.requester_id = v_user_id
          ORDER BY t.created_at DESC
          LIMIT 5
        ) recent
      )
      ELSE '[]'::jsonb
    END,
    v_is_new,
    v_session_id
  FROM tenant_template.users u
  WHERE u.id = v_user_id
  
  UNION ALL
  
  SELECT 
    v_contact_id,
    NULL::UUID,
    v_auth_status,
    NULL::TEXT,
    NULL::TEXT,
    '[]'::jsonb,
    v_is_new,
    v_session_id
  WHERE v_user_id IS NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: initiate_whatsapp_linking
-- Start the account linking process
CREATE OR REPLACE FUNCTION tenant_template.initiate_whatsapp_linking(
  p_contact_id UUID,
  p_email TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_found BOOLEAN,
  user_name TEXT,
  otp_code TEXT,
  error_message TEXT
) AS $$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_otp TEXT;
BEGIN
  -- Find user by email (customers only)
  SELECT id, full_name INTO v_user_id, v_user_name
  FROM tenant_template.users
  WHERE LOWER(email) = LOWER(TRIM(p_email))
    AND role = 'customer';
  
  IF v_user_id IS NULL THEN
    RETURN QUERY SELECT FALSE, FALSE, NULL::TEXT, NULL::TEXT, 'لم يتم العثور على حساب بهذا البريد الإلكتروني';
    RETURN;
  END IF;
  
  -- Check if phone is already linked to another user
  IF EXISTS (
    SELECT 1 FROM tenant_template.whatsapp_contacts 
    WHERE id = p_contact_id AND user_id IS NOT NULL AND user_id != v_user_id
  ) THEN
    RETURN QUERY SELECT FALSE, TRUE, NULL::TEXT, NULL::TEXT, 'هذا الرقم مرتبط بحساب آخر';
    RETURN;
  END IF;
  
  -- Generate 6-digit OTP
  v_otp := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  
  -- Store OTP in contact
  UPDATE tenant_template.whatsapp_contacts
  SET auth_status = 'pending_verification',
      verification_code = v_otp,
      verification_expires_at = NOW() + INTERVAL '10 minutes',
      verification_attempts = 0,
      pending_email = LOWER(TRIM(p_email)),
      updated_at = NOW()
  WHERE id = p_contact_id;
  
  RETURN QUERY SELECT TRUE, TRUE, v_user_name, v_otp, NULL::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: verify_whatsapp_linking
-- Complete the account linking with OTP verification
CREATE OR REPLACE FUNCTION tenant_template.verify_whatsapp_linking(
  p_contact_id UUID,
  p_otp TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_id UUID,
  user_name TEXT,
  error_message TEXT,
  attempts_remaining INTEGER
) AS $$
DECLARE
  v_contact RECORD;
  v_user_id UUID;
  v_user_name TEXT;
BEGIN
  -- Get contact verification data
  SELECT * INTO v_contact
  FROM tenant_template.whatsapp_contacts
  WHERE id = p_contact_id;
  
  IF v_contact IS NULL THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'جهة الاتصال غير موجودة', 0;
    RETURN;
  END IF;
  
  -- Check if verification is pending
  IF v_contact.auth_status != 'pending_verification' THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'لم يتم طلب ربط الحساب', 0;
    RETURN;
  END IF;
  
  -- Check expiry
  IF v_contact.verification_expires_at < NOW() THEN
    UPDATE tenant_template.whatsapp_contacts
    SET auth_status = 'unauthenticated',
        verification_code = NULL,
        pending_email = NULL,
        updated_at = NOW()
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'انتهت صلاحية رمز التحقق', 0;
    RETURN;
  END IF;
  
  -- Check attempts
  IF v_contact.verification_attempts >= 3 THEN
    UPDATE tenant_template.whatsapp_contacts
    SET auth_status = 'unauthenticated',
        verification_code = NULL,
        pending_email = NULL,
        updated_at = NOW()
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'تم تجاوز عدد المحاولات المسموح', 0;
    RETURN;
  END IF;
  
  -- Verify OTP
  IF v_contact.verification_code != p_otp THEN
    UPDATE tenant_template.whatsapp_contacts
    SET verification_attempts = verification_attempts + 1,
        updated_at = NOW()
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 
      'رمز التحقق غير صحيح', 3 - v_contact.verification_attempts - 1;
    RETURN;
  END IF;
  
  -- Find the user we're linking to
  SELECT u.id, u.full_name INTO v_user_id, v_user_name
  FROM tenant_template.users u
  WHERE LOWER(u.email) = v_contact.pending_email;
  
  IF v_user_id IS NULL THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'خطأ في ربط الحساب', 0;
    RETURN;
  END IF;
  
  -- Complete linking
  UPDATE tenant_template.whatsapp_contacts
  SET auth_status = 'authenticated',
      user_id = v_user_id,
      verification_code = NULL,
      verification_expires_at = NULL,
      verification_attempts = 0,
      pending_email = NULL,
      last_verified_at = NOW(),
      updated_at = NOW()
  WHERE id = p_contact_id;
  
  RETURN QUERY SELECT TRUE, v_user_id, v_user_name, NULL::TEXT, 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: create_whatsapp_session
-- Create or get active chat session for WhatsApp contact
CREATE OR REPLACE FUNCTION tenant_template.create_whatsapp_session(
  p_contact_id UUID,
  p_session_timeout_minutes INTEGER DEFAULT 30
) RETURNS TABLE(
  session_id UUID,
  is_new_session BOOLEAN,
  user_id UUID
) AS $$
DECLARE
  v_contact RECORD;
  v_session_id UUID;
  v_is_new BOOLEAN := FALSE;
BEGIN
  -- Get contact
  SELECT * INTO v_contact
  FROM tenant_template.whatsapp_contacts
  WHERE id = p_contact_id;
  
  IF v_contact IS NULL THEN
    RAISE EXCEPTION 'Contact not found';
  END IF;
  
  -- Check for existing active session
  IF v_contact.current_session_id IS NOT NULL THEN
    -- Check if session is still active (within timeout)
    SELECT cs.id INTO v_session_id
    FROM tenant_template.chat_sessions cs
    WHERE cs.id = v_contact.current_session_id
      AND cs.ended_at IS NULL
      AND cs.last_message_at > NOW() - (p_session_timeout_minutes || ' minutes')::interval;
    
    IF v_session_id IS NOT NULL THEN
      -- Update last message time
      UPDATE tenant_template.chat_sessions
      SET last_message_at = NOW()
      WHERE id = v_session_id;
      
      RETURN QUERY SELECT v_session_id, FALSE, v_contact.user_id;
      RETURN;
    END IF;
    
    -- Close expired session
    UPDATE tenant_template.chat_sessions
    SET ended_at = NOW()
    WHERE id = v_contact.current_session_id AND ended_at IS NULL;
  END IF;
  
  -- Create new session
  INSERT INTO tenant_template.chat_sessions (
    user_id,
    channel,
    whatsapp_contact_id,
    title,
    metadata,
    started_at,
    last_message_at
  ) VALUES (
    v_contact.user_id,
    'whatsapp',
    p_contact_id,
    'WhatsApp Chat - ' || COALESCE(v_contact.display_name, v_contact.phone_number),
    jsonb_build_object(
      'phone_number', v_contact.phone_number,
      'auth_status', v_contact.auth_status
    ),
    NOW(),
    NOW()
  ) RETURNING id INTO v_session_id;
  
  -- Update contact with new session
  UPDATE tenant_template.whatsapp_contacts
  SET current_session_id = v_session_id,
      total_sessions = total_sessions + 1,
      updated_at = NOW()
  WHERE id = p_contact_id;
  
  RETURN QUERY SELECT v_session_id, TRUE, v_contact.user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: check_message_processed
-- Check if a message has already been processed (deduplication)
CREATE OR REPLACE FUNCTION tenant_template.check_message_processed(
  p_message_id TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_exists BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM tenant_template.processed_whatsapp_messages
    WHERE message_id = p_message_id
  ) INTO v_exists;
  
  RETURN v_exists;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function: mark_message_processed
-- Mark a message as processed
CREATE OR REPLACE FUNCTION tenant_template.mark_message_processed(
  p_message_id TEXT,
  p_contact_id UUID DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  INSERT INTO tenant_template.processed_whatsapp_messages (message_id, contact_id)
  VALUES (p_message_id, p_contact_id)
  ON CONFLICT (message_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- Function: get_whatsapp_config
-- Get WhatsApp configuration for tenant
CREATE OR REPLACE FUNCTION tenant_template.get_whatsapp_config()
RETURNS TABLE(
  id UUID,
  provider_type TEXT,
  is_enabled BOOLEAN,
  session_name TEXT,
  phone_number TEXT,
  session_status TEXT,
  auth_settings JSONB,
  rate_limits JSONB,
  config JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    mc.id,
    mc.provider_type::TEXT,
    mc.is_enabled,
    mc.session_name::TEXT,
    mc.phone_number::TEXT,
    mc.session_status::TEXT,
    mc.auth_settings,
    mc.rate_limits,
    mc.config
  FROM tenant_template.messaging_channels mc
  WHERE mc.channel_type = 'whatsapp'
  LIMIT 1;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Function: update_whatsapp_config
-- Update WhatsApp configuration
CREATE OR REPLACE FUNCTION tenant_template.update_whatsapp_config(
  p_provider_type TEXT DEFAULT NULL,
  p_is_enabled BOOLEAN DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL,
  p_phone_number TEXT DEFAULT NULL,
  p_auth_settings JSONB DEFAULT NULL,
  p_rate_limits JSONB DEFAULT NULL,
  p_config JSONB DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_channel_id UUID;
BEGIN
  -- Get or create WhatsApp channel
  SELECT id INTO v_channel_id
  FROM tenant_template.messaging_channels
  WHERE channel_type = 'whatsapp'
  LIMIT 1;
  
  IF v_channel_id IS NULL THEN
    -- Create new channel
    INSERT INTO tenant_template.messaging_channels (
      channel_type,
      provider,
      provider_type,
      is_enabled,
      session_name,
      phone_number,
      auth_settings,
      rate_limits,
      config
    ) VALUES (
      'whatsapp',
      COALESCE(p_provider_type, 'waha'),
      COALESCE(p_provider_type, 'waha'),
      COALESCE(p_is_enabled, FALSE),
      p_session_name,
      p_phone_number,
      COALESCE(p_auth_settings, '{}'::jsonb),
      COALESCE(p_rate_limits, '{}'::jsonb),
      COALESCE(p_config, '{}'::jsonb)
    ) RETURNING id INTO v_channel_id;
  ELSE
    -- Update existing channel
    UPDATE tenant_template.messaging_channels
    SET 
      provider_type = COALESCE(p_provider_type, provider_type),
      provider = COALESCE(p_provider_type, provider),
      is_enabled = COALESCE(p_is_enabled, is_enabled),
      session_name = COALESCE(p_session_name, session_name),
      phone_number = COALESCE(p_phone_number, phone_number),
      auth_settings = COALESCE(p_auth_settings, auth_settings),
      rate_limits = COALESCE(p_rate_limits, rate_limits),
      config = COALESCE(p_config, config),
      updated_at = NOW()
    WHERE id = v_channel_id;
  END IF;
  
  RETURN v_channel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: get_whatsapp_conversation
-- Get WhatsApp conversation history for a contact
CREATE OR REPLACE FUNCTION tenant_template.get_whatsapp_conversation(
  p_contact_id UUID,
  p_limit INTEGER DEFAULT 50
) RETURNS TABLE(
  message_id UUID,
  session_id UUID,
  role TEXT,
  content TEXT,
  agent_id UUID,
  agent_name TEXT,
  delivery_status TEXT,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cm.id,
    cm.session_id,
    cm.role::TEXT,
    cm.content,
    cm.agent_id,
    u.full_name,
    cm.delivery_status::TEXT,
    cm.created_at
  FROM tenant_template.chat_messages cm
  JOIN tenant_template.chat_sessions cs ON cs.id = cm.session_id
  LEFT JOIN tenant_template.users u ON u.id = cm.agent_id
  WHERE cs.whatsapp_contact_id = p_contact_id
  ORDER BY cm.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Function: cleanup_processed_messages
-- Cleanup old processed message records (call daily)
CREATE OR REPLACE FUNCTION tenant_template.cleanup_processed_messages()
RETURNS INTEGER AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  DELETE FROM tenant_template.processed_whatsapp_messages
  WHERE processed_at < NOW() - INTERVAL '24 hours';
  
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PUBLIC WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: resolve_whatsapp_contact
CREATE OR REPLACE FUNCTION public.resolve_whatsapp_contact(
  p_tenant_id UUID,
  p_phone_number TEXT,
  p_whatsapp_name TEXT DEFAULT NULL
) RETURNS TABLE(
  contact_id UUID,
  user_id UUID,
  auth_status TEXT,
  customer_name TEXT,
  customer_email TEXT,
  recent_tickets JSONB,
  is_new_contact BOOLEAN,
  current_session_id UUID
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.resolve_whatsapp_contact($1, $2)',
    v_schema
  ) USING p_phone_number, p_whatsapp_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: create_whatsapp_session
CREATE OR REPLACE FUNCTION public.create_whatsapp_session(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_session_timeout_minutes INTEGER DEFAULT 30
) RETURNS TABLE(
  session_id UUID,
  is_new_session BOOLEAN,
  user_id UUID
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.create_whatsapp_session($1, $2)',
    v_schema
  ) USING p_contact_id, p_session_timeout_minutes;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: check_message_processed
CREATE OR REPLACE FUNCTION public.check_message_processed(
  p_tenant_id UUID,
  p_message_id TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_schema TEXT;
  v_result BOOLEAN;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  EXECUTE format(
    'SELECT %I.check_message_processed($1)',
    v_schema
  ) INTO v_result USING p_message_id;
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: mark_message_processed
CREATE OR REPLACE FUNCTION public.mark_message_processed(
  p_tenant_id UUID,
  p_message_id TEXT,
  p_contact_id UUID DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  EXECUTE format(
    'SELECT %I.mark_message_processed($1, $2)',
    v_schema
  ) USING p_message_id, p_contact_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: get_whatsapp_config
CREATE OR REPLACE FUNCTION public.get_whatsapp_config(
  p_tenant_id UUID
) RETURNS TABLE(
  id UUID,
  provider_type TEXT,
  is_enabled BOOLEAN,
  session_name TEXT,
  phone_number TEXT,
  session_status TEXT,
  auth_settings JSONB,
  rate_limits JSONB,
  config JSONB
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.get_whatsapp_config()',
    v_schema
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: initiate_whatsapp_linking
CREATE OR REPLACE FUNCTION public.initiate_whatsapp_linking(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_email TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_found BOOLEAN,
  user_name TEXT,
  otp_code TEXT,
  error_message TEXT
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.initiate_whatsapp_linking($1, $2)',
    v_schema
  ) USING p_contact_id, p_email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: verify_whatsapp_linking
CREATE OR REPLACE FUNCTION public.verify_whatsapp_linking(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_otp TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_id UUID,
  user_name TEXT,
  error_message TEXT,
  attempts_remaining INTEGER
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.verify_whatsapp_linking($1, $2)',
    v_schema
  ) USING p_contact_id, p_otp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: update_whatsapp_config
CREATE OR REPLACE FUNCTION public.update_whatsapp_config(
  p_tenant_id UUID,
  p_provider_type TEXT DEFAULT NULL,
  p_is_enabled BOOLEAN DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL,
  p_phone_number TEXT DEFAULT NULL,
  p_auth_settings JSONB DEFAULT NULL,
  p_rate_limits JSONB DEFAULT NULL,
  p_config JSONB DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_schema TEXT;
  v_result UUID;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  EXECUTE format(
    'SELECT %I.update_whatsapp_config($1, $2, $3, $4, $5, $6, $7)',
    v_schema
  ) INTO v_result USING p_provider_type, p_is_enabled, p_session_name, 
    p_phone_number, p_auth_settings, p_rate_limits, p_config;
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Public wrapper: get_whatsapp_conversation
CREATE OR REPLACE FUNCTION public.get_whatsapp_conversation(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_limit INTEGER DEFAULT 50
) RETURNS TABLE(
  message_id UUID,
  session_id UUID,
  role TEXT,
  content TEXT,
  agent_id UUID,
  agent_name TEXT,
  delivery_status TEXT,
  created_at TIMESTAMPTZ
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT schema_name INTO v_schema
  FROM public.tenants
  WHERE id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.get_whatsapp_conversation($1, $2)',
    v_schema
  ) USING p_contact_id, p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute on new public wrapper functions
GRANT EXECUTE ON FUNCTION public.initiate_whatsapp_linking(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_whatsapp_linking(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_whatsapp_config(UUID, TEXT, BOOLEAN, TEXT, TEXT, JSONB, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_conversation(UUID, UUID, INTEGER) TO authenticated;

-- =====================================================
-- APPLY TO ALL EXISTING TENANT SCHEMAS
-- =====================================================


DO $$
DECLARE
  tenant_schema TEXT;
  sql_cmd TEXT;
BEGIN
  FOR tenant_schema IN SELECT schema_name FROM public.get_tenant_schemas()
  LOOP
    RAISE NOTICE 'Applying WhatsApp schema to: %', tenant_schema;
    
    -- Create whatsapp_contacts table
    sql_cmd := format('
      CREATE TABLE IF NOT EXISTS %I.whatsapp_contacts (
        id uuid NOT NULL DEFAULT gen_random_uuid(),
        phone_number character varying(20) NOT NULL,
        user_id uuid,
        display_name character varying(100),
        auth_status character varying(20) NOT NULL DEFAULT ''unauthenticated''
          CHECK (auth_status IN (''unauthenticated'', ''pending_verification'', ''authenticated'', ''blocked'')),
        verification_code character varying(10),
        verification_expires_at timestamp with time zone,
        verification_attempts integer DEFAULT 0,
        pending_email character varying(255),
        last_verified_at timestamp with time zone,
        preferred_language character varying(10) DEFAULT ''ar'',
        last_message_at timestamp with time zone,
        total_messages integer DEFAULT 0,
        total_sessions integer DEFAULT 0,
        current_session_id uuid,
        metadata jsonb DEFAULT ''{}''::jsonb,
        created_at timestamp with time zone DEFAULT now(),
        updated_at timestamp with time zone DEFAULT now(),
        CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
        CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
        CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) 
          REFERENCES %I.users(id) ON DELETE SET NULL
      )', tenant_schema, tenant_schema);
    EXECUTE sql_cmd;
    
    -- Create indexes
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_auth ON %I.whatsapp_contacts(auth_status)', tenant_schema);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_user ON %I.whatsapp_contacts(user_id) WHERE user_id IS NOT NULL', tenant_schema);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_phone ON %I.whatsapp_contacts(phone_number)', tenant_schema);
    
    -- Create processed_whatsapp_messages table
    sql_cmd := format('
      CREATE TABLE IF NOT EXISTS %I.processed_whatsapp_messages (
        message_id character varying(100) NOT NULL,
        contact_id uuid,
        processed_at timestamp with time zone DEFAULT now(),
        CONSTRAINT processed_whatsapp_messages_pkey PRIMARY KEY (message_id),
        CONSTRAINT processed_whatsapp_messages_contact_fkey FOREIGN KEY (contact_id)
          REFERENCES %I.whatsapp_contacts(id) ON DELETE SET NULL
      )', tenant_schema, tenant_schema);
    EXECUTE sql_cmd;
    
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_processed_whatsapp_messages_time ON %I.processed_whatsapp_messages(processed_at)', tenant_schema);
    
    -- Create whatsapp_message_queue table
    sql_cmd := format('
      CREATE TABLE IF NOT EXISTS %I.whatsapp_message_queue (
        id uuid NOT NULL DEFAULT gen_random_uuid(),
        contact_id uuid NOT NULL,
        phone_number character varying(20) NOT NULL,
        message_text text NOT NULL,
        message_type character varying(20) DEFAULT ''text''
          CHECK (message_type IN (''text'', ''template'', ''status_notification'')),
        status character varying(20) DEFAULT ''pending''
          CHECK (status IN (''pending'', ''sending'', ''sent'', ''delivered'', ''read'', ''failed'')),
        external_message_id character varying(100),
        retry_count integer DEFAULT 0,
        max_retries integer DEFAULT 5,
        last_error text,
        scheduled_at timestamp with time zone DEFAULT now(),
        sent_at timestamp with time zone,
        delivered_at timestamp with time zone,
        read_at timestamp with time zone,
        metadata jsonb DEFAULT ''{}''::jsonb,
        created_at timestamp with time zone DEFAULT now(),
        updated_at timestamp with time zone DEFAULT now(),
        CONSTRAINT whatsapp_message_queue_pkey PRIMARY KEY (id),
        CONSTRAINT whatsapp_message_queue_contact_fkey FOREIGN KEY (contact_id)
          REFERENCES %I.whatsapp_contacts(id) ON DELETE CASCADE
      )', tenant_schema, tenant_schema);
    EXECUTE sql_cmd;
    
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_status ON %I.whatsapp_message_queue(status) WHERE status IN (''pending'', ''sending'')', tenant_schema);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_scheduled ON %I.whatsapp_message_queue(scheduled_at) WHERE status = ''pending''', tenant_schema);
    
    -- Alter messaging_channels
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS provider_type character varying(30) DEFAULT ''waha''', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS session_name character varying(100)', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS phone_number character varying(20)', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS session_status character varying(20) DEFAULT ''disconnected''', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS last_connected_at timestamp with time zone', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS auth_settings jsonb DEFAULT ''{"allow_guest_tickets": true, "require_name_for_guest": true, "prompt_linking_after_messages": 5, "otp_expiry_minutes": 10, "max_otp_attempts": 3, "session_timeout_minutes": 30}''::jsonb', tenant_schema);
    EXECUTE format('ALTER TABLE %I.messaging_channels ADD COLUMN IF NOT EXISTS rate_limits jsonb DEFAULT ''{"messages_per_minute": 30, "messages_per_hour": 500, "messages_per_day": 1000}''::jsonb', tenant_schema);
    
    -- Alter tickets - update source constraint
    EXECUTE format('ALTER TABLE %I.tickets DROP CONSTRAINT IF EXISTS tickets_source_check', tenant_schema);
    EXECUTE format('ALTER TABLE %I.tickets ADD CONSTRAINT tickets_source_check CHECK (source::text = ANY (ARRAY[''web'', ''email'', ''api'', ''chat'', ''phone'', ''whatsapp'']::text[]))', tenant_schema);
    EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid', tenant_schema);
    
    -- Alter chat_sessions
    EXECUTE format('ALTER TABLE %I.chat_sessions ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid', tenant_schema);
    EXECUTE format('ALTER TABLE %I.chat_sessions ADD COLUMN IF NOT EXISTS external_id character varying(100)', tenant_schema);
    
    -- Alter chat_messages - update role constraint
    EXECUTE format('ALTER TABLE %I.chat_messages DROP CONSTRAINT IF EXISTS chat_messages_role_check', tenant_schema);
    EXECUTE format('ALTER TABLE %I.chat_messages ADD CONSTRAINT chat_messages_role_check CHECK (role::text = ANY (ARRAY[''user'', ''assistant'', ''system'', ''agent'']::text[]))', tenant_schema);
    EXECUTE format('ALTER TABLE %I.chat_messages ADD COLUMN IF NOT EXISTS agent_id uuid', tenant_schema);
    EXECUTE format('ALTER TABLE %I.chat_messages ADD COLUMN IF NOT EXISTS delivery_status character varying(20)', tenant_schema);
    EXECUTE format('ALTER TABLE %I.chat_messages ADD COLUMN IF NOT EXISTS external_message_id character varying(100)', tenant_schema);
    
    RAISE NOTICE 'Completed WhatsApp schema for: %', tenant_schema;
  END LOOP;
END $$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant execute on public wrapper functions
GRANT EXECUTE ON FUNCTION public.resolve_whatsapp_contact(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_whatsapp_session(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_message_processed(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_message_processed(UUID, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_config(UUID) TO authenticated;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

COMMENT ON TABLE tenant_template.whatsapp_contacts IS 'WhatsApp contacts with authentication status and linking capability';
COMMENT ON TABLE tenant_template.processed_whatsapp_messages IS 'Message deduplication tracking - cleaned up daily';
COMMENT ON TABLE tenant_template.whatsapp_message_queue IS 'Reliable message delivery queue with retry logic';
