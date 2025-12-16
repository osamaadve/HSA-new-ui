-- =====================================================
-- FIX: get_single_message column name
-- =====================================================
-- Fixes a.file_type → a.mime_type in get_single_message function
-- Date: 2024-12-12
-- =====================================================

CREATE OR REPLACE FUNCTION get_single_message(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_message_id UUID,
  p_user_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN NULL;
  END IF;

  -- Get message with sender info
  EXECUTE format('
    SELECT json_build_object(
      ''id'', m.id,
      ''ticket_id'', m.ticket_id,
      ''content'', m.content,
      ''is_internal'', COALESCE(m.is_internal, false),
      ''sender_id'', m.sender_id,
      ''sender_name'', COALESCE(u.full_name, ''مستخدم غير معروف''),
      ''sender_role'', COALESCE(u.role, ''customer''),
      ''sender_avatar'', u.avatar_url,
      ''attachments'', COALESCE((
        SELECT json_agg(json_build_object(
          ''id'', a.id,
          ''file_name'', a.file_name,
          ''file_path'', a.file_path,
          ''mime_type'', a.mime_type
        ))
        FROM %I.attachments a
        WHERE a.message_id = m.id
      ), ''[]''::json),
      ''created_at'', m.created_at
    )
    FROM %I.ticket_messages m
    LEFT JOIN %I.users u ON m.sender_id = u.auth_user_id
    WHERE m.id = $1
      AND m.ticket_id = $2
  ', v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_message_id, p_ticket_id;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_single_message(UUID, UUID, UUID, UUID) TO authenticated;
COMMENT ON FUNCTION get_single_message IS 'Get a single message with sender info for real-time updates';
