-- =====================================================
-- WHATSAPP PUBLIC WRAPPER FUNCTIONS (CORRECTED)
-- =====================================================
-- This file contains the PUBLIC wrapper functions that
-- route RPC calls to the correct tenant schema.
-- 
-- Run this AFTER the tenant-specific migration.
--
-- FIXES APPLIED:
--   - Ambiguous column references fixed (use table alias t.id)
-- =====================================================

-- =====================================================
-- 1. PUBLIC WRAPPER FUNCTIONS
-- =====================================================

-- resolve_whatsapp_contact (FIXED)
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
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.resolve_whatsapp_contact($1, $2)',
    v_schema
  ) USING p_phone_number, p_whatsapp_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- create_whatsapp_session (FIXED)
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
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.create_whatsapp_session($1, $2)',
    v_schema
  ) USING p_contact_id, p_session_timeout_minutes;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- check_message_processed (FIXED)
CREATE OR REPLACE FUNCTION public.check_message_processed(
  p_tenant_id UUID,
  p_message_id TEXT
) RETURNS BOOLEAN AS $$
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
  
  EXECUTE format('SELECT %I.check_message_processed($1)', v_schema)
  INTO v_result USING p_message_id;
  RETURN COALESCE(v_result, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- mark_message_processed (FIXED)
CREATE OR REPLACE FUNCTION public.mark_message_processed(
  p_tenant_id UUID,
  p_message_id TEXT,
  p_contact_id UUID DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;
  
  EXECUTE format('SELECT %I.mark_message_processed($1, $2)', v_schema)
  USING p_message_id, p_contact_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- get_whatsapp_config (FIXED)
CREATE OR REPLACE FUNCTION public.get_whatsapp_config(
  p_tenant_id UUID
) RETURNS TABLE (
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
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;
  
  RETURN QUERY EXECUTE format(
    'SELECT * FROM %I.get_whatsapp_config()',
    v_schema
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- update_whatsapp_config (FIXED)
CREATE OR REPLACE FUNCTION public.update_whatsapp_config(
  p_tenant_id UUID,
  p_provider_type TEXT DEFAULT NULL,
  p_is_enabled BOOLEAN DEFAULT NULL,
  p_session_name TEXT DEFAULT NULL,
  p_phone_number TEXT DEFAULT NULL,
  p_auth_settings JSONB DEFAULT NULL,
  p_rate_limits JSONB DEFAULT NULL,
  p_config JSONB DEFAULT NULL
) RETURNS BOOLEAN AS $$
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
    'SELECT %I.update_whatsapp_config($1, $2, $3, $4, $5, $6, $7)',
    v_schema
  ) INTO v_result
  USING p_provider_type, p_is_enabled, p_session_name, p_phone_number, 
        p_auth_settings, p_rate_limits, p_config;
  RETURN COALESCE(v_result, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- get_whatsapp_conversation (FIXED)
CREATE OR REPLACE FUNCTION public.get_whatsapp_conversation(
  p_tenant_id UUID,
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
    'SELECT * FROM %I.get_whatsapp_conversation($1, $2)',
    v_schema
  ) USING p_contact_id, p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- initiate_whatsapp_linking (for account linking flow)
CREATE OR REPLACE FUNCTION public.initiate_whatsapp_linking(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_email TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_found BOOLEAN,
  user_name TEXT,
  otp_sent BOOLEAN,
  error_message TEXT
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RETURN QUERY SELECT FALSE, FALSE, NULL::TEXT, FALSE, 'Tenant not found'::TEXT;
    RETURN;
  END IF;
  
  BEGIN
    RETURN QUERY EXECUTE format(
      'SELECT * FROM %I.initiate_whatsapp_linking($1, $2)',
      v_schema
    ) USING p_contact_id, p_email;
  EXCEPTION WHEN undefined_function THEN
    RETURN QUERY SELECT FALSE, FALSE, NULL::TEXT, FALSE, 'Function not implemented'::TEXT;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- verify_whatsapp_linking (for OTP verification)
CREATE OR REPLACE FUNCTION public.verify_whatsapp_linking(
  p_tenant_id UUID,
  p_contact_id UUID,
  p_otp TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_id UUID,
  customer_name TEXT,
  error_message TEXT
) AS $$
DECLARE
  v_schema TEXT;
BEGIN
  SELECT t.schema_name INTO v_schema 
  FROM public.tenants t 
  WHERE t.id = p_tenant_id;
  
  IF v_schema IS NULL THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Tenant not found'::TEXT;
    RETURN;
  END IF;
  
  BEGIN
    RETURN QUERY EXECUTE format(
      'SELECT * FROM %I.verify_whatsapp_linking($1, $2)',
      v_schema
    ) USING p_contact_id, p_otp;
  EXCEPTION WHEN undefined_function THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Function not implemented'::TEXT;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 2. GRANT PERMISSIONS
-- =====================================================
GRANT EXECUTE ON FUNCTION public.resolve_whatsapp_contact TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_whatsapp_session TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_message_processed TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_message_processed TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_config TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_whatsapp_config TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_conversation TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.initiate_whatsapp_linking TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_whatsapp_linking TO authenticated, service_role;

-- =====================================================
-- 3. VERIFICATION
-- =====================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p 
    JOIN pg_namespace n ON p.pronamespace = n.oid 
    WHERE n.nspname = 'public' AND p.proname = 'resolve_whatsapp_contact'
  ) THEN
    RAISE EXCEPTION 'public.resolve_whatsapp_contact not created';
  END IF;
  
  RAISE NOTICE 'WhatsApp public wrapper functions installed successfully';
END $$;

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON FUNCTION public.resolve_whatsapp_contact IS 'Resolves WhatsApp contact by phone, creates if new';
COMMENT ON FUNCTION public.create_whatsapp_session IS 'Creates or resumes WhatsApp chat session';
COMMENT ON FUNCTION public.get_whatsapp_config IS 'Gets WhatsApp channel configuration for tenant';
COMMENT ON FUNCTION public.update_whatsapp_config IS 'Updates WhatsApp channel configuration';
COMMENT ON FUNCTION public.get_whatsapp_conversation IS 'Gets conversation history for a contact';
