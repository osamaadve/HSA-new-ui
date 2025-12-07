-- =====================================================
-- FIX: list_ticket_messages - Use LEFT JOIN instead of INNER JOIN
-- =====================================================
-- Migration: 20241207000004_fix_list_messages_join.sql
-- Purpose: Fix messages not showing when sender_id doesn't match users
-- The function was using INNER JOIN which filters out messages where
-- the sender user is not found. Changed to LEFT JOIN.
-- =====================================================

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
            ''id'', COALESCE(u.id, m.sender_id),
            ''name'', COALESCE(u.full_name, u.email, ''مستخدم غير معروف''),
            ''email'', COALESCE(u.email, ''''),
            ''avatar_url'', u.avatar_url,
            ''role'', COALESCE(u.role, ''customer'')
          ) as sender,
          CASE WHEN COALESCE(u.role, ''customer'') = ''customer'' THEN true ELSE false END as is_from_customer
        FROM %I.ticket_messages m
        LEFT JOIN %I.users u ON m.sender_id = u.id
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
            ''id'', COALESCE(u.id, m.sender_id),
            ''name'', COALESCE(u.full_name, u.email, ''مستخدم غير معروف''),
            ''email'', COALESCE(u.email, ''''),
            ''avatar_url'', u.avatar_url,
            ''role'', COALESCE(u.role, ''customer'')
          ) as sender,
          CASE WHEN COALESCE(u.role, ''customer'') = ''customer'' THEN true ELSE false END as is_from_customer
        FROM %I.ticket_messages m
        LEFT JOIN %I.users u ON m.sender_id = u.id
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
COMMENT ON FUNCTION list_ticket_messages IS 'List messages for a ticket (fixed LEFT JOIN to show messages even if sender not found)';
