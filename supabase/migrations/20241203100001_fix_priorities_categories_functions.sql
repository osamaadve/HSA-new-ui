-- =====================================================
-- Fix priorities and categories functions
-- =====================================================
-- Migration: 20241203100001_fix_priorities_categories_functions.sql
-- Purpose: Fix column references to match actual schema
-- =====================================================

-- Fix list_ticket_categories to match actual schema
-- Actual columns: id, name, description, parent_id, is_active, created_at
DROP FUNCTION IF EXISTS list_ticket_categories(UUID, JSONB, JSONB);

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

  -- Execute in tenant schema (using actual columns)
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        c.id,
        c.name,
        c.description,
        c.parent_id,
        c.is_active,
        c.created_at,
        p.name as parent_name
      FROM %I.ticket_categories c
      LEFT JOIN %I.ticket_categories p ON c.parent_id = p.id
      WHERE ($1 IS NULL OR c.is_active = $1)
        AND ($2 IS NULL OR c.parent_id = $2 OR ($2::text = ''null'' AND c.parent_id IS NULL))
      ORDER BY c.name ASC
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


-- Fix list_ticket_priorities to match actual schema
-- Actual columns: id, name, level, color, response_time_hours, is_default, created_at
DROP FUNCTION IF EXISTS list_ticket_priorities(UUID, JSONB, JSONB);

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

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Execute in tenant schema (using actual columns)
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        id,
        name,
        level,
        color,
        response_time_hours,
        is_default,
        created_at
      FROM %I.ticket_priorities
      ORDER BY level ASC
      LIMIT $1 OFFSET $2
    ) t
  ', v_schema_name)
  INTO v_result
  USING v_limit, v_offset;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

GRANT EXECUTE ON FUNCTION list_ticket_priorities(UUID, JSONB, JSONB) TO authenticated;
COMMENT ON FUNCTION list_ticket_priorities IS 'List ticket priorities for customer portal and ticket forms';
