-- =====================================================
-- FIX: ticket_messages column naming inconsistency
-- The table uses 'sender_id' but create_ticket_message uses 'user_id'
-- =====================================================

-- =====================================================
-- FIX create_ticket_message FUNCTION
-- =====================================================
-- Update to use sender_id instead of user_id

DROP FUNCTION IF EXISTS create_ticket_message(UUID, UUID, JSONB, UUID);

CREATE OR REPLACE FUNCTION create_ticket_message(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_message_data JSONB,
  p_user_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_message_id UUID;
  v_content TEXT;
  v_message_type TEXT;
  v_is_internal BOOLEAN;
  v_sender_id UUID;
  v_result JSON;
  v_first_response TIMESTAMPTZ;
  v_user_role TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Extract data
  v_content := TRIM(p_message_data->>'content');
  v_message_type := COALESCE(p_message_data->>'message_type', 'reply');
  v_is_internal := COALESCE((p_message_data->>'is_internal')::BOOLEAN, false);
  v_sender_id := COALESCE((p_message_data->>'sender_id')::UUID, p_user_id);

  -- Validate content
  IF v_content IS NULL OR LENGTH(v_content) < 1 THEN
    RETURN json_build_object('error', 'Message content is required');
  END IF;

  -- Check ticket exists and get first_response_at
  EXECUTE format('SELECT first_response_at FROM %I.tickets WHERE id = $1', v_schema_name)
  INTO v_first_response USING p_ticket_id;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Ticket not found');
  END IF;

  -- Get user role for response
  EXECUTE format('SELECT role FROM %I.users WHERE id = $1', v_schema_name)
  INTO v_user_role USING v_sender_id;

  v_message_id := gen_random_uuid();

  -- Insert message (FIXED: use sender_id instead of user_id)
  EXECUTE format('
    INSERT INTO %I.ticket_messages (
      id, ticket_id, sender_id, content, is_internal, created_at
    )
    VALUES ($1, $2, $3, $4, $5, NOW())
  ', v_schema_name)
  USING v_message_id, p_ticket_id, v_sender_id, v_content, v_is_internal;

  -- Update first_response_at if this is first agent response (non-internal)
  IF v_first_response IS NULL AND NOT v_is_internal AND v_user_role IN ('support_agent', 'support_manager') THEN
    EXECUTE format('
      UPDATE %I.tickets 
      SET first_response_at = NOW(), updated_at = NOW()
      WHERE id = $1
    ', v_schema_name) USING p_ticket_id;
  ELSE
    -- Just update the ticket's updated_at
    EXECUTE format('
      UPDATE %I.tickets SET updated_at = NOW() WHERE id = $1
    ', v_schema_name) USING p_ticket_id;
  END IF;

  -- Return the created message with sender info (FIXED: use sender_id)
  EXECUTE format('
    SELECT json_build_object(
      ''id'', m.id,
      ''ticket_id'', m.ticket_id,
      ''content'', m.content,
      ''is_internal'', m.is_internal,
      ''created_at'', m.created_at,
      ''sender'', json_build_object(
        ''id'', u.id,
        ''name'', COALESCE(u.full_name, u.email),
        ''email'', u.email,
        ''role'', u.role,
        ''avatar_url'', u.avatar_url
      ),
      ''is_from_customer'', CASE WHEN u.role = ''customer'' THEN true ELSE false END
    )
    FROM %I.ticket_messages m
    INNER JOIN %I.users u ON m.sender_id = u.id
    WHERE m.id = $1
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING v_message_id;

  -- Audit log
  BEGIN
    EXECUTE format('
      INSERT INTO %I.audit_logs (action, resource_type, resource_id, user_id, details)
      VALUES (''message_created'', ''ticket_message'', $1, $2, $3)
    ', v_schema_name)
    USING v_message_id, p_user_id, json_build_object(
      'ticket_id', p_ticket_id,
      'is_internal', v_is_internal
    );
  EXCEPTION WHEN OTHERS THEN
    -- Ignore audit log errors
    NULL;
  END;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION create_ticket_message(UUID, UUID, JSONB, UUID) TO authenticated;
COMMENT ON FUNCTION create_ticket_message IS 'Create a new message on a ticket (fixed to use sender_id)';


-- =====================================================
-- FIX list_ticket_messages FUNCTION
-- =====================================================
-- Ensure it also uses sender_id

DROP FUNCTION IF EXISTS list_ticket_messages(UUID, UUID, UUID, VARCHAR, JSONB);

CREATE OR REPLACE FUNCTION list_ticket_messages(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_user_id UUID,
  p_user_role VARCHAR,
  p_pagination JSONB DEFAULT '{"page": 1, "limit": 100}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::JSON;
  END IF;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Get messages (filter internal notes for customers)
  IF p_user_role = 'customer' THEN
    EXECUTE format('
      SELECT COALESCE(json_agg(msg ORDER BY msg.created_at ASC), ''[]''::json)
      FROM (
        SELECT 
          m.id,
          m.ticket_id,
          m.content,
          m.is_internal,
          m.created_at,
          json_build_object(
            ''id'', u.id,
            ''name'', COALESCE(u.full_name, u.email),
            ''email'', u.email,
            ''avatar_url'', u.avatar_url,
            ''role'', u.role
          ) as sender,
          CASE WHEN u.role = ''customer'' THEN true ELSE false END as is_from_customer
        FROM %I.ticket_messages m
        INNER JOIN %I.users u ON m.sender_id = u.id
        WHERE m.ticket_id = $1
          AND m.is_internal = false
        ORDER BY m.created_at ASC
        LIMIT $2 OFFSET $3
      ) msg
    ', v_schema_name, v_schema_name)
    INTO v_result
    USING p_ticket_id, v_limit, v_offset;
  ELSE
    -- Agents and managers see all messages including internal notes
    EXECUTE format('
      SELECT COALESCE(json_agg(msg ORDER BY msg.created_at ASC), ''[]''::json)
      FROM (
        SELECT 
          m.id,
          m.ticket_id,
          m.content,
          m.is_internal,
          m.created_at,
          json_build_object(
            ''id'', u.id,
            ''name'', COALESCE(u.full_name, u.email),
            ''email'', u.email,
            ''avatar_url'', u.avatar_url,
            ''role'', u.role
          ) as sender,
          CASE WHEN u.role = ''customer'' THEN true ELSE false END as is_from_customer
        FROM %I.ticket_messages m
        INNER JOIN %I.users u ON m.sender_id = u.id
        WHERE m.ticket_id = $1
        ORDER BY m.created_at ASC
        LIMIT $2 OFFSET $3
      ) msg
    ', v_schema_name, v_schema_name)
    INTO v_result
    USING p_ticket_id, v_limit, v_offset;
  END IF;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

GRANT EXECUTE ON FUNCTION list_ticket_messages(UUID, UUID, UUID, VARCHAR, JSONB) TO authenticated;
COMMENT ON FUNCTION list_ticket_messages IS 'List messages for a ticket (fixed to use sender_id)';
