-- =====================================================
-- WHATSAPP INTEGRATION - tenant_nojomarwa COMPLETE
-- =====================================================
-- This is the CONSOLIDATED migration file with ALL FIXES APPLIED
-- Run this to set up WhatsApp for tenant_nojomarwa
-- 
-- This file includes:
--   1. Tables (whatsapp_contacts, processed_messages, queue)
--   2. Column alterations (messaging_channels, tickets, chat_sessions, chat_messages)
--   3. Tenant RPC functions (8 functions) - WITH BUG FIXES
--   4. Verification
-- =====================================================

SET search_path TO tenant_nojomarwa, public;

-- =====================================================
-- 1. WHATSAPP CONTACTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS tenant_nojomarwa.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_number character varying(20) NOT NULL,
  user_id uuid,
  display_name character varying(100),
  
  -- Authentication Status
  auth_status character varying(20) NOT NULL DEFAULT 'unauthenticated'
    CHECK (auth_status IN (
      'unauthenticated',
      'pending_verification',
      'authenticated',
      'blocked'
    )),
  
  -- Verification Fields
  verification_code character varying(10),
  verification_expires_at timestamp with time zone,
  verification_attempts integer DEFAULT 0,
  pending_email character varying(255),
  last_verified_at timestamp with time zone,
  
  -- Context Fields
  preferred_language character varying(10) DEFAULT 'ar',
  last_message_at timestamp with time zone,
  total_messages integer DEFAULT 0,
  total_sessions integer DEFAULT 0,
  current_session_id uuid,
  
  -- Metadata
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
  CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) 
    REFERENCES tenant_nojomarwa.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_auth 
  ON tenant_nojomarwa.whatsapp_contacts(auth_status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_user 
  ON tenant_nojomarwa.whatsapp_contacts(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_phone 
  ON tenant_nojomarwa.whatsapp_contacts(phone_number);

-- =====================================================
-- 2. PROCESSED WHATSAPP MESSAGES (Deduplication)
-- =====================================================
CREATE TABLE IF NOT EXISTS tenant_nojomarwa.processed_whatsapp_messages (
  message_id character varying(100) NOT NULL,
  contact_id uuid,
  processed_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT processed_whatsapp_messages_pkey PRIMARY KEY (message_id),
  CONSTRAINT processed_whatsapp_messages_contact_fkey FOREIGN KEY (contact_id)
    REFERENCES tenant_nojomarwa.whatsapp_contacts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_processed_whatsapp_messages_time 
  ON tenant_nojomarwa.processed_whatsapp_messages(processed_at);

-- =====================================================
-- 3. WHATSAPP MESSAGE QUEUE
-- =====================================================
CREATE TABLE IF NOT EXISTS tenant_nojomarwa.whatsapp_message_queue (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_id uuid,
  phone_number character varying(20) NOT NULL,
  message_text text NOT NULL,
  message_type character varying(20) DEFAULT 'text'
    CHECK (message_type IN ('text', 'template', 'status_notification')),
  status character varying(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'delivered', 'read', 'failed')),
  external_message_id character varying(100),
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
    REFERENCES tenant_nojomarwa.whatsapp_contacts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_status 
  ON tenant_nojomarwa.whatsapp_message_queue(status) WHERE status IN ('pending', 'sending');
CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_scheduled 
  ON tenant_nojomarwa.whatsapp_message_queue(scheduled_at) WHERE status = 'pending';

-- =====================================================
-- 4. ALTER MESSAGING CHANNELS
-- =====================================================
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS provider_type character varying(30) DEFAULT 'waha';
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS session_name character varying(100);
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS phone_number character varying(20);
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS session_status character varying(20) DEFAULT 'disconnected';
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS last_connected_at timestamp with time zone;
ALTER TABLE tenant_nojomarwa.messaging_channels 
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
ALTER TABLE tenant_nojomarwa.messaging_channels 
  ADD COLUMN IF NOT EXISTS rate_limits jsonb DEFAULT '{
    "messages_per_minute": 30,
    "messages_per_hour": 500,
    "messages_per_day": 1000
  }'::jsonb;

-- =====================================================
-- 5. ALTER TICKETS - Add 'whatsapp' source
-- =====================================================
ALTER TABLE tenant_nojomarwa.tickets 
  DROP CONSTRAINT IF EXISTS tickets_source_check;
ALTER TABLE tenant_nojomarwa.tickets 
  ADD CONSTRAINT tickets_source_check 
  CHECK (source::text = ANY (ARRAY['web', 'email', 'api', 'chat', 'phone', 'whatsapp']::text[]));
ALTER TABLE tenant_nojomarwa.tickets 
  ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid;
CREATE INDEX IF NOT EXISTS idx_tickets_source 
  ON tenant_nojomarwa.tickets(source);

-- =====================================================
-- 6. ALTER CHAT SESSIONS
-- =====================================================
ALTER TABLE tenant_nojomarwa.chat_sessions 
  ADD COLUMN IF NOT EXISTS whatsapp_contact_id uuid;
ALTER TABLE tenant_nojomarwa.chat_sessions 
  ADD COLUMN IF NOT EXISTS external_id character varying(100);
ALTER TABLE tenant_nojomarwa.chat_sessions 
  DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;
ALTER TABLE tenant_nojomarwa.chat_sessions 
  ADD CONSTRAINT chat_sessions_channel_check 
  CHECK (channel::text = ANY (ARRAY['web', 'whatsapp', 'telegram', 'sms']::text[]));

-- =====================================================
-- 7. ALTER CHAT MESSAGES - Add 'agent' role
-- =====================================================
ALTER TABLE tenant_nojomarwa.chat_messages 
  DROP CONSTRAINT IF EXISTS chat_messages_role_check;
ALTER TABLE tenant_nojomarwa.chat_messages 
  ADD CONSTRAINT chat_messages_role_check 
  CHECK (role::text = ANY (ARRAY['user', 'assistant', 'system', 'agent']::text[]));
ALTER TABLE tenant_nojomarwa.chat_messages 
  ADD COLUMN IF NOT EXISTS agent_id uuid;
ALTER TABLE tenant_nojomarwa.chat_messages 
  ADD COLUMN IF NOT EXISTS delivery_status character varying(20);
ALTER TABLE tenant_nojomarwa.chat_messages 
  ADD COLUMN IF NOT EXISTS external_message_id character varying(100);

-- =====================================================
-- 8. RPC FUNCTIONS (WITH BUG FIXES APPLIED)
-- =====================================================

-- resolve_whatsapp_contact (FIXED: ambiguous auth_status)
CREATE OR REPLACE FUNCTION tenant_nojomarwa.resolve_whatsapp_contact(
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
  v_customer_name TEXT;
  v_customer_email TEXT;
  v_is_new BOOLEAN := FALSE;
  v_current_session UUID;
  v_recent_tickets JSONB;
BEGIN
  -- Try to find existing contact
  SELECT wc.id, wc.user_id, wc.auth_status, wc.current_session_id
  INTO v_contact_id, v_user_id, v_auth_status, v_current_session
  FROM tenant_nojomarwa.whatsapp_contacts wc
  WHERE wc.phone_number = p_phone_number;
  
  -- If not found, create new contact (FIX: avoid ambiguous column names)
  IF v_contact_id IS NULL THEN
    INSERT INTO tenant_nojomarwa.whatsapp_contacts (phone_number, display_name)
    VALUES (p_phone_number, p_whatsapp_name)
    RETURNING 
      tenant_nojomarwa.whatsapp_contacts.id,
      tenant_nojomarwa.whatsapp_contacts.auth_status
    INTO v_contact_id, v_auth_status;
    
    v_is_new := TRUE;
  ELSE
    -- Update last message time and display name if provided
    UPDATE tenant_nojomarwa.whatsapp_contacts wc
    SET 
      last_message_at = now(),
      total_messages = wc.total_messages + 1,
      display_name = COALESCE(p_whatsapp_name, wc.display_name),
      updated_at = now()
    WHERE wc.id = v_contact_id;
  END IF;
  
  -- If authenticated, get user details and ticket history
  IF v_user_id IS NOT NULL THEN
    SELECT u.full_name, u.email
    INTO v_customer_name, v_customer_email
    FROM tenant_nojomarwa.users u
    WHERE u.id = v_user_id;
    
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'number', t.number,
        'subject', t.subject,
        'status', t.status,
        'created_at', t.created_at
      ) ORDER BY t.created_at DESC
    ), '[]'::jsonb)
    INTO v_recent_tickets
    FROM (
      SELECT id, number, subject, status, created_at
      FROM tenant_nojomarwa.tickets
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- create_whatsapp_session
CREATE OR REPLACE FUNCTION tenant_nojomarwa.create_whatsapp_session(
  p_contact_id UUID,
  p_session_timeout_minutes INTEGER DEFAULT 30
) RETURNS TABLE(
  session_id UUID,
  is_new_session BOOLEAN,
  user_id UUID
) AS $$
DECLARE
  v_session_id UUID;
  v_is_new BOOLEAN := FALSE;
  v_user_id UUID;
  v_current_session UUID;
  v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
  SELECT wc.current_session_id, wc.user_id
  INTO v_current_session, v_user_id
  FROM tenant_nojomarwa.whatsapp_contacts wc
  WHERE wc.id = p_contact_id;
  
  IF v_current_session IS NOT NULL THEN
    SELECT cs.updated_at INTO v_last_activity
    FROM tenant_nojomarwa.chat_sessions cs
    WHERE cs.id = v_current_session;
    
    IF v_last_activity IS NOT NULL AND 
       v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
      UPDATE tenant_nojomarwa.chat_sessions
      SET updated_at = now()
      WHERE id = v_current_session;
      
      v_session_id := v_current_session;
    ELSE
      UPDATE tenant_nojomarwa.chat_sessions
      SET ended_at = now()
      WHERE id = v_current_session;
      
      v_current_session := NULL;
    END IF;
  END IF;
  
  IF v_current_session IS NULL THEN
    INSERT INTO tenant_nojomarwa.chat_sessions (
      user_id,
      channel,
      whatsapp_contact_id,
      started_at,
      context
    ) VALUES (
      v_user_id,
      'whatsapp',
      p_contact_id,
      now(),
      jsonb_build_object('source', 'whatsapp', 'contact_id', p_contact_id::text)
    )
    RETURNING id INTO v_session_id;
    
    UPDATE tenant_nojomarwa.whatsapp_contacts
    SET 
      current_session_id = v_session_id,
      total_sessions = total_sessions + 1,
      updated_at = now()
    WHERE id = p_contact_id;
    
    v_is_new := TRUE;
  END IF;
  
  RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- check_message_processed
CREATE OR REPLACE FUNCTION tenant_nojomarwa.check_message_processed(
  p_message_id TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM tenant_nojomarwa.processed_whatsapp_messages
    WHERE message_id = p_message_id
  );
END;
$$ LANGUAGE plpgsql STABLE;

-- mark_message_processed
CREATE OR REPLACE FUNCTION tenant_nojomarwa.mark_message_processed(
  p_message_id TEXT,
  p_contact_id UUID DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  INSERT INTO tenant_nojomarwa.processed_whatsapp_messages (message_id, contact_id)
  VALUES (p_message_id, p_contact_id)
  ON CONFLICT (message_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- get_whatsapp_config
CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_whatsapp_config()
RETURNS TABLE (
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
    mc.provider_type::text,
    mc.is_enabled,
    mc.session_name::text,
    mc.phone_number::text,
    mc.session_status::text,
    mc.auth_settings,
    mc.rate_limits,
    mc.config
  FROM tenant_nojomarwa.messaging_channels mc
  WHERE mc.channel_type = 'whatsapp'
  LIMIT 1;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- update_whatsapp_config
CREATE OR REPLACE FUNCTION tenant_nojomarwa.update_whatsapp_config(
  p_provider_type TEXT DEFAULT NULL,
  p_is_enabled BOOLEAN DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL,
  p_phone_number TEXT DEFAULT NULL,
  p_auth_settings JSONB DEFAULT NULL,
  p_rate_limits JSONB DEFAULT NULL,
  p_config JSONB DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
  v_channel_id UUID;
BEGIN
  SELECT mc.id INTO v_channel_id
  FROM tenant_nojomarwa.messaging_channels mc
  WHERE mc.channel_type = 'whatsapp'
  LIMIT 1;
  
  IF v_channel_id IS NULL THEN
    INSERT INTO tenant_nojomarwa.messaging_channels (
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
      COALESCE(p_is_enabled, false),
      p_session_name,
      p_phone_number,
      COALESCE(p_auth_settings, '{"allow_guest_tickets": true}'::jsonb),
      COALESCE(p_rate_limits, '{"messages_per_minute": 30}'::jsonb),
      COALESCE(p_config, '{}'::jsonb)
    );
  ELSE
    UPDATE tenant_nojomarwa.messaging_channels mc
    SET
      provider_type = COALESCE(p_provider_type, mc.provider_type),
      is_enabled = COALESCE(p_is_enabled, mc.is_enabled),
      session_name = COALESCE(p_session_name, mc.session_name),
      phone_number = COALESCE(p_phone_number, mc.phone_number),
      auth_settings = COALESCE(p_auth_settings, mc.auth_settings),
      rate_limits = COALESCE(p_rate_limits, mc.rate_limits),
      config = COALESCE(p_config, mc.config),
      updated_at = now()
    WHERE mc.id = v_channel_id;
  END IF;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- get_whatsapp_conversation
CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_whatsapp_conversation(
  p_contact_id UUID,
  p_limit INTEGER DEFAULT 50
) RETURNS TABLE (
  id UUID,
  session_id UUID,
  role TEXT,
  content TEXT,
  agent_id UUID,
  delivery_status TEXT,
  external_message_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cm.id,
    cm.session_id,
    cm.role::text,
    cm.content,
    cm.agent_id,
    cm.delivery_status::text,
    cm.external_message_id::text,
    cm.created_at
  FROM tenant_nojomarwa.chat_messages cm
  JOIN tenant_nojomarwa.chat_sessions cs ON cs.id = cm.session_id
  WHERE cs.whatsapp_contact_id = p_contact_id
  ORDER BY cm.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- cleanup_processed_whatsapp_messages
CREATE OR REPLACE FUNCTION tenant_nojomarwa.cleanup_processed_whatsapp_messages()
RETURNS INTEGER AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  DELETE FROM tenant_nojomarwa.processed_whatsapp_messages
  WHERE processed_at < now() - interval '24 hours';
  
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 9. VERIFICATION
-- =====================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'tenant_nojomarwa' AND tablename = 'whatsapp_contacts') THEN
    RAISE EXCEPTION 'whatsapp_contacts table not created';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'tenant_nojomarwa' AND tablename = 'processed_whatsapp_messages') THEN
    RAISE EXCEPTION 'processed_whatsapp_messages table not created';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'tenant_nojomarwa' AND tablename = 'whatsapp_message_queue') THEN
    RAISE EXCEPTION 'whatsapp_message_queue table not created';
  END IF;
  
  RAISE NOTICE 'WhatsApp schema applied successfully to tenant_nojomarwa';
END $$;

COMMENT ON TABLE tenant_nojomarwa.whatsapp_contacts IS 'WhatsApp contacts with authentication status';
COMMENT ON TABLE tenant_nojomarwa.processed_whatsapp_messages IS 'Message deduplication tracking';
COMMENT ON TABLE tenant_nojomarwa.whatsapp_message_queue IS 'Reliable message delivery queue';
