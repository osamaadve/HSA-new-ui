-- =====================================================
-- Migration: Fix resolve_whatsapp_contact RPC
-- Task: B2 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Problem: The recent tickets query references t.number which doesn't exist.
-- The correct column is ticket_number.
-- Result: recent_tickets is always empty for authenticated WhatsApp contacts.
--
-- Fix: Change 'number' to 'ticket_number' in template + all tenant schemas.
-- =====================================================

-- Step 1: Fix template schema function
CREATE OR REPLACE FUNCTION template.resolve_whatsapp_contact(p_phone_number text, p_whatsapp_name text DEFAULT NULL::text)
 RETURNS TABLE(contact_id uuid, user_id uuid, auth_status text, customer_name text, customer_email text, recent_tickets jsonb, is_new_contact boolean, current_session_id uuid)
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
  -- Try to find existing contact
  SELECT wc.id, wc.user_id, wc.auth_status, wc.current_session_id
  INTO v_contact_id, v_user_id, v_auth_status, v_current_session
  FROM template.whatsapp_contacts wc
  WHERE wc.phone_number = p_phone_number;
  
  -- If not found, create new contact
  IF v_contact_id IS NULL THEN
    INSERT INTO template.whatsapp_contacts (phone_number, display_name)
    VALUES (p_phone_number, p_whatsapp_name)
    RETURNING 
      template.whatsapp_contacts.id,
      template.whatsapp_contacts.auth_status
    INTO v_contact_id, v_auth_status;
    
    v_is_new := TRUE;
  ELSE
    -- Update last message time and display name if provided
    UPDATE template.whatsapp_contacts wc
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
    FROM template.users u
    WHERE u.id = v_user_id;
    
    -- Get recent tickets (FIXED: ticket_number instead of number)
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'number', t.ticket_number,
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

-- Step 2: Fix all tenant schema functions
DO $$
DECLARE
    tenant RECORD;
BEGIN
    FOR tenant IN SELECT schema_name FROM public.tenants WHERE schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        EXECUTE format($fmt$
            CREATE OR REPLACE FUNCTION %I.resolve_whatsapp_contact(p_phone_number text, p_whatsapp_name text DEFAULT NULL::text)
             RETURNS TABLE(contact_id uuid, user_id uuid, auth_status text, customer_name text, customer_email text, recent_tickets jsonb, is_new_contact boolean, current_session_id uuid)
             LANGUAGE plpgsql
             SECURITY DEFINER
            AS $fn$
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
              FROM %I.whatsapp_contacts wc
              WHERE wc.phone_number = p_phone_number;
              
              -- If not found, create new contact
              IF v_contact_id IS NULL THEN
                INSERT INTO %I.whatsapp_contacts (phone_number, display_name)
                VALUES (p_phone_number, p_whatsapp_name)
                RETURNING 
                  %I.whatsapp_contacts.id,
                  %I.whatsapp_contacts.auth_status
                INTO v_contact_id, v_auth_status;
                
                v_is_new := TRUE;
              ELSE
                -- Update last message time and display name if provided
                UPDATE %I.whatsapp_contacts wc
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
                FROM %I.users u
                WHERE u.id = v_user_id;
                
                -- Get recent tickets (FIXED: ticket_number instead of number)
                SELECT COALESCE(jsonb_agg(
                  jsonb_build_object(
                    'id', t.id,
                    'number', t.ticket_number,
                    'subject', t.subject,
                    'status', t.status,
                    'created_at', t.created_at
                  ) ORDER BY t.created_at DESC
                ), '[]'::jsonb)
                INTO v_recent_tickets
                FROM (
                  SELECT id, ticket_number, subject, status, created_at
                  FROM %I.tickets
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
            $fn$;
        $fmt$,
            tenant.schema_name,  -- 1: function schema
            tenant.schema_name,  -- 2: whatsapp_contacts SELECT
            tenant.schema_name,  -- 3: whatsapp_contacts INSERT
            tenant.schema_name,  -- 4: RETURNING schema ref
            tenant.schema_name,  -- 5: RETURNING schema ref
            tenant.schema_name,  -- 6: whatsapp_contacts UPDATE
            tenant.schema_name,  -- 7: users SELECT
            tenant.schema_name   -- 8: tickets SELECT
        );
    END LOOP;
END;
$$;
