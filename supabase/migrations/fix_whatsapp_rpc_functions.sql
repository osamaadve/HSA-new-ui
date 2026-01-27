-- =====================================================
-- FIX WHATSAPP RPC FUNCTIONS
-- Adds missing public wrappers and tenant implementations
-- Run this migration to complete WhatsApp RPC function suite
-- =====================================================

-- =====================================================
-- PART 1: PUBLIC SCHEMA FUNCTIONS (Wrappers)
-- =====================================================

-- Drop existing functions to ensure clean replacement
DROP FUNCTION IF EXISTS public.check_message_processed(UUID, TEXT);
DROP FUNCTION IF EXISTS public.mark_message_processed(UUID, TEXT, UUID);

-- Public wrapper for check_message_processed
CREATE OR REPLACE FUNCTION public.check_message_processed(
    p_tenant_id UUID,
    p_message_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
    'SELECT %I.check_message_processed($1)',
    v_schema
  ) INTO v_result USING p_message_id;
  
  RETURN COALESCE(v_result, FALSE);
END;
$$;

-- Public wrapper for mark_message_processed
CREATE OR REPLACE FUNCTION public.mark_message_processed(
    p_tenant_id UUID,
    p_message_id TEXT,
    p_contact_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
    'SELECT %I.mark_message_processed($1, $2)',
    v_schema
  ) USING p_message_id, p_contact_id;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.check_message_processed(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_message_processed(UUID, TEXT, UUID) TO service_role;

COMMENT ON FUNCTION public.check_message_processed IS 'Check if a WhatsApp message has been processed (deduplication)';
COMMENT ON FUNCTION public.mark_message_processed IS 'Mark a WhatsApp message as processed to prevent duplicates';

-- =====================================================
-- PART 2: TENANT-SPECIFIC FUNCTION TEMPLATES
-- These will be applied to each tenant schema via script
-- =====================================================

-- NOTE: The following functions are templates
-- They need to be created in each tenant schema
-- Use the accompanying apply_whatsapp_functions.sql script

/*
-- Template for check_message_processed
CREATE OR REPLACE FUNCTION {schema}.check_message_processed(
    p_message_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_exists BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM {schema}.processed_whatsapp_messages
    WHERE message_id = p_message_id
  ) INTO v_exists;
  
  RETURN v_exists;
END;
$$;

-- Template for mark_message_processed
CREATE OR REPLACE FUNCTION {schema}.mark_message_processed(
    p_message_id TEXT,
    p_contact_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO {schema}.processed_whatsapp_messages (message_id, contact_id)
  VALUES (p_message_id, p_contact_id)
  ON CONFLICT (message_id) DO NOTHING;
END;
$$;

-- Template for initiate_whatsapp_linking
CREATE OR REPLACE FUNCTION {schema}.initiate_whatsapp_linking(
    p_contact_id UUID,
    p_email TEXT
)
RETURNS TABLE (
    success BOOLEAN,
    user_exists BOOLEAN,
    verification_code TEXT,
    code_sent BOOLEAN,
    message TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_id UUID;
    v_otp TEXT;
    v_existing_auth_status TEXT;
BEGIN
    -- Generate 6-digit OTP
    v_otp := LPAD(FLOOR(random() * 1000000)::TEXT, 6, '0');
    
    -- Check if user exists
    SELECT id INTO v_user_id FROM {schema}.users WHERE email = p_email;
    
    -- Check if contact is already linked
    SELECT auth_status INTO v_existing_auth_status 
    FROM {schema}.whatsapp_contacts 
    WHERE id = p_contact_id;
    
    IF v_existing_auth_status = 'authenticated' THEN
        RETURN QUERY SELECT FALSE, TRUE, NULL::TEXT, FALSE, 'Contact already linked'::TEXT;
        RETURN;
    END IF;
    
    -- Update contact with verification code
    UPDATE {schema}.whatsapp_contacts
    SET 
        verification_code = v_otp,
        verification_expires_at = now() + interval '10 minutes',
        verification_attempts = 0,
        pending_email = p_email,
        auth_status = 'pending_verification',
        updated_at = now()
    WHERE id = p_contact_id;
    
    -- Return code for email sending (implement email service separately)
    RETURN QUERY SELECT 
        TRUE,
        (v_user_id IS NOT NULL),
        v_otp,
        TRUE,
        'Verification code generated'::TEXT;
END;
$$;

-- Template for verify_whatsapp_linking
CREATE OR REPLACE FUNCTION {schema}.verify_whatsapp_linking(
    p_contact_id UUID,
    p_otp TEXT
)
RETURNS TABLE (
    success BOOLEAN,
    user_id UUID,
    user_email TEXT,
    message TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_contact RECORD;
    v_user_id UUID;
    v_user_email TEXT;
BEGIN
    -- Get contact with verification info
    SELECT * INTO v_contact
    FROM {schema}.whatsapp_contacts
    WHERE id = p_contact_id;
    
    IF v_contact IS NULL THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Contact not found'::TEXT;
        RETURN;
    END IF;
    
    -- Check if OTP expired
    IF v_contact.verification_expires_at < now() THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Verification code expired'::TEXT;
        RETURN;
    END IF;
    
    -- Check OTP attempts
    IF v_contact.verification_attempts >= 3 THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Too many attempts'::TEXT;
        RETURN;
    END IF;
    
    -- Verify OTP
    IF v_contact.verification_code = p_otp THEN
        -- Get or create user
        SELECT id, email INTO v_user_id, v_user_email
        FROM {schema}.users
        WHERE email = v_contact.pending_email;
        
        IF v_user_id IS NULL THEN
            -- Create new customer user
            INSERT INTO {schema}.users (email, role, status)
            VALUES (v_contact.pending_email, 'customer', 'active')
            RETURNING id, email INTO v_user_id, v_user_email;
        END IF;
        
        -- Link contact to user
        UPDATE {schema}.whatsapp_contacts
        SET 
            user_id = v_user_id,
            auth_status = 'authenticated',
            verification_code = NULL,
            verification_expires_at = NULL,
            verification_attempts = 0,
            pending_email = NULL,
            last_verified_at = now(),
            updated_at = now()
        WHERE id = p_contact_id;
        
        RETURN QUERY SELECT TRUE, v_user_id, v_user_email, 'Successfully linked'::TEXT;
    ELSE
        -- Increment attempts
        UPDATE {schema}.whatsapp_contacts
        SET verification_attempts = verification_attempts + 1
        WHERE id = p_contact_id;
        
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Invalid verification code'::TEXT;
    END IF;
END;
$$;
*/

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- List all public wrapper functions
SELECT 
    p.proname as function_name,
    pg_get_functiondef(p.oid) as definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND p.proname LIKE '%whatsapp%'
ORDER BY p.proname;

-- Check which tenant schemas exist
SELECT schema_name 
FROM information_schema.schemata 
WHERE schema_name LIKE 'tenant_%'
ORDER BY schema_name;
