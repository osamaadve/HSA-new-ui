-- =====================================================
-- ROLE-BASED UI MISSING FUNCTIONS
-- =====================================================
-- Migration: 20241203000001_role_based_ui_missing_functions.sql
-- Purpose: Add missing database functions for Role-Based UI APIs
-- Dependencies: Core ticket functions, dashboard stats functions
-- =====================================================

-- =====================================================
-- 1. LIST TICKET MESSAGES
-- =====================================================
-- Returns messages for a ticket with role-based filtering
-- Customers don't see internal notes, agents/managers see all

CREATE OR REPLACE FUNCTION list_ticket_messages(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_user_id UUID,
  p_user_role VARCHAR,
  p_pagination JSONB DEFAULT '{}'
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
  v_include_internal BOOLEAN;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Determine if user can see internal notes
  v_include_internal := p_user_role IN ('system_admin', 'support_manager', 'support_agent');

  -- Execute in tenant schema
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.created_at ASC), ''[]''::json)
    FROM (
      SELECT 
        m.id,
        m.ticket_id,
        m.content,
        m.message_type,
        m.is_internal,
        m.created_at,
        json_build_object(
          ''id'', u.id,
          ''name'', COALESCE(u.full_name, u.email),
          ''email'', u.email,
          ''role'', u.role,
          ''avatar_url'', u.avatar_url
        ) as sender,
        CASE WHEN u.role = ''customer'' THEN true ELSE false END as is_from_customer
      FROM %I.ticket_messages m
      INNER JOIN %I.users u ON m.user_id = u.id
      WHERE m.ticket_id = $1
        AND ($2 = true OR m.is_internal = false)
      ORDER BY m.created_at ASC
      LIMIT $3 OFFSET $4
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING p_ticket_id, v_include_internal, v_limit, v_offset;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION list_ticket_messages(UUID, UUID, UUID, VARCHAR, JSONB) TO authenticated;
COMMENT ON FUNCTION list_ticket_messages IS 'List ticket messages with role-based filtering for internal notes';


-- =====================================================
-- 2. CREATE TICKET MESSAGE
-- =====================================================
-- Creates a new message on a ticket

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

  -- Insert message
  EXECUTE format('
    INSERT INTO %I.ticket_messages (
      id, ticket_id, user_id, content, message_type, is_internal, created_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
  ', v_schema_name)
  USING v_message_id, p_ticket_id, v_sender_id, v_content, v_message_type, v_is_internal;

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

  -- Return the created message with sender info
  EXECUTE format('
    SELECT json_build_object(
      ''id'', m.id,
      ''ticket_id'', m.ticket_id,
      ''content'', m.content,
      ''message_type'', m.message_type,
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
    INNER JOIN %I.users u ON m.user_id = u.id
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
      'is_internal', v_is_internal,
      'message_type', v_message_type
    );
  EXCEPTION WHEN OTHERS THEN
    -- Ignore audit log errors
    NULL;
  END;
  
  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION create_ticket_message(UUID, UUID, JSONB, UUID) TO authenticated;
COMMENT ON FUNCTION create_ticket_message IS 'Create a new message on a ticket';


-- =====================================================
-- 3. LIST TICKET CATEGORIES (For Customer Portal)
-- =====================================================
-- Returns active categories for customer ticket form

CREATE OR REPLACE FUNCTION list_ticket_categories(
  p_tenant_id UUID,
  p_filters JSONB DEFAULT '{}',
  p_pagination JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_is_active BOOLEAN;
  v_parent_id UUID;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::json;
  END IF;

  -- Parse filters
  v_is_active := COALESCE((p_filters->>'is_active')::BOOLEAN, NULL);
  v_parent_id := (p_filters->>'parent_id')::UUID;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        c.id,
        c.name,
        c.description,
        c.color,
        c.icon,
        c.parent_id,
        c.is_active,
        c.display_order,
        c.created_at,
        p.name as parent_name
      FROM %I.ticket_categories c
      LEFT JOIN %I.ticket_categories p ON c.parent_id = p.id
      WHERE ($1 IS NULL OR c.is_active = $1)
        AND ($2 IS NULL OR c.parent_id = $2 OR ($2::text = ''null'' AND c.parent_id IS NULL))
      ORDER BY c.display_order ASC, c.name ASC
      LIMIT $3 OFFSET $4
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING v_is_active, v_parent_id, v_limit, v_offset;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION list_ticket_categories(UUID, JSONB, JSONB) TO authenticated;
COMMENT ON FUNCTION list_ticket_categories IS 'List ticket categories for customer portal and ticket forms';


-- =====================================================
-- 4. LIST TICKET PRIORITIES (For Customer Portal)
-- =====================================================
-- Returns active priorities for customer ticket form

CREATE OR REPLACE FUNCTION list_ticket_priorities(
  p_tenant_id UUID,
  p_filters JSONB DEFAULT '{}',
  p_pagination JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_is_active BOOLEAN;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::json;
  END IF;

  -- Parse filters
  v_is_active := COALESCE((p_filters->>'is_active')::BOOLEAN, NULL);

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        id,
        name,
        level,
        color,
        description,
        sla_hours,
        response_time_hours,
        is_default,
        created_at
      FROM %I.ticket_priorities
      WHERE ($1 IS NULL OR is_active = $1 OR is_active IS NULL)
      ORDER BY level ASC
      LIMIT $2 OFFSET $3
    ) t
  ', v_schema_name)
  INTO v_result
  USING v_is_active, v_limit, v_offset;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION list_ticket_priorities(UUID, JSONB, JSONB) TO authenticated;
COMMENT ON FUNCTION list_ticket_priorities IS 'List ticket priorities for customer portal and ticket forms';


-- =====================================================
-- 5. LIST KNOWLEDGE ARTICLES (Placeholder)
-- =====================================================
-- Placeholder for future knowledge base feature
-- Returns empty array if knowledge_articles table doesn't exist

CREATE OR REPLACE FUNCTION list_knowledge_articles(
  p_tenant_id UUID,
  p_search TEXT DEFAULT NULL,
  p_pagination JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_table_exists BOOLEAN;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::json;
  END IF;

  -- Check if knowledge_articles table exists
  SELECT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = v_schema_name 
    AND table_name = 'knowledge_articles'
  ) INTO v_table_exists;

  IF NOT v_table_exists THEN
    -- Return empty array if table doesn't exist yet
    RETURN '[]'::json;
  END IF;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
  v_offset := (v_page - 1) * v_limit;

  -- Execute in tenant schema
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        a.id,
        a.title,
        LEFT(a.content, 200) as content_preview,
        a.views,
        a.helpful_votes,
        a.updated_at,
        json_build_object(
          ''id'', c.id,
          ''name'', c.name
        ) as category
      FROM %I.knowledge_articles a
      LEFT JOIN %I.knowledge_categories c ON a.category_id = c.id
      WHERE a.status = ''published''
        AND ($1 IS NULL OR a.title ILIKE $1 OR a.content ILIKE $1)
      ORDER BY a.views DESC, a.updated_at DESC
      LIMIT $2 OFFSET $3
    ) t
  ', v_schema_name, v_schema_name)
  INTO v_result
  USING 
    CASE WHEN p_search IS NOT NULL THEN '%' || p_search || '%' ELSE NULL END,
    v_limit, 
    v_offset;
  
  RETURN COALESCE(v_result, '[]'::json);

EXCEPTION 
  WHEN undefined_table THEN
    -- Table doesn't exist yet
    RETURN '[]'::json;
  WHEN OTHERS THEN
    -- Log error but don't fail
    RAISE WARNING 'Knowledge articles query failed: %', SQLERRM;
    RETURN '[]'::json;
END;
$$;

GRANT EXECUTE ON FUNCTION list_knowledge_articles(UUID, TEXT, JSONB) TO authenticated;
COMMENT ON FUNCTION list_knowledge_articles IS 'List knowledge base articles (placeholder for future feature)';


-- =====================================================
-- GRANT SUMMARY
-- =====================================================
-- All functions granted to authenticated role for Supabase RLS

-- =====================================================
-- VERIFICATION QUERIES (Run manually to verify)
-- =====================================================
-- SELECT proname FROM pg_proc WHERE proname IN (
--   'list_ticket_messages',
--   'create_ticket_message', 
--   'list_ticket_categories',
--   'list_ticket_priorities',
--   'list_knowledge_articles'
-- );
