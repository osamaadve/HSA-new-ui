-- Update list_ticket_priorities to include resolution_time_hours

-- Drop existing functions to avoid overload ambiguity
DROP FUNCTION IF EXISTS public.list_ticket_priorities(UUID, JSON, JSON);
DROP FUNCTION IF EXISTS public.list_ticket_priorities(UUID, JSONB, JSONB);

CREATE OR REPLACE FUNCTION public.list_ticket_priorities(
    p_tenant_id UUID,
    p_filters JSON DEFAULT '{}'::json,
    p_pagination JSON DEFAULT '{"page": 1, "limit": 100}'::json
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
        resolution_time_hours,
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
