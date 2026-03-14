-- =====================================================
-- Migration: Fix check_similar_tickets RPC
-- Task: B1 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Problem: This RPC is completely broken for ALL users:
-- 1. References t.customer_id (doesn't exist) instead of t.requester_id
-- 2. JOINs ticket_statuses table (doesn't exist) - tickets uses status varchar
-- 3. Uses ts.name for status (broken due to #2)
--
-- Fix: Use correct column names and remove invalid JOIN.
-- =====================================================

CREATE OR REPLACE FUNCTION public.check_similar_tickets(
    p_tenant_id uuid, 
    p_user_id uuid, 
    p_subject text, 
    p_category_id uuid DEFAULT NULL::uuid, 
    p_hours_back integer DEFAULT 24
)
RETURNS TABLE(
    ticket_id uuid, 
    ticket_number text, 
    subject text, 
    status text, 
    category_name text, 
    created_at timestamp with time zone, 
    similarity_score double precision
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
  v_schema TEXT;
  v_subject_lower TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
  IF v_schema IS NULL THEN 
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Normalize subject for comparison
  v_subject_lower := LOWER(TRIM(p_subject));
  
  -- Find similar tickets from same user in the time window
  RETURN QUERY EXECUTE format('
    SELECT 
      t.id as ticket_id,
      t.ticket_number::TEXT,
      t.subject::TEXT,
      t.status::TEXT as status,
      COALESCE(tc.name, ''Uncategorized'')::TEXT as category_name,
      t.created_at,
      -- Calculate similarity score based on:
      -- 1. Word overlap (Jaccard-like)
      -- 2. Same category bonus
      -- 3. Recency bonus
      (
        -- Word overlap score (0.0 to 0.5)
        COALESCE(
          (
            SELECT COUNT(*)::FLOAT / GREATEST(
              array_length(regexp_split_to_array(LOWER(t.subject), ''\s+''), 1),
              array_length(regexp_split_to_array($2, ''\s+''), 1),
              1
            ) * 0.5
            FROM unnest(regexp_split_to_array(LOWER(t.subject), ''\s+'')) AS word
            WHERE word = ANY(regexp_split_to_array($2, ''\s+''))
          ),
          0
        ) +
        -- Same category bonus (0.0 or 0.3)
        CASE WHEN t.category_id = $3 THEN 0.3 ELSE 0.0 END +
        -- Recency bonus (0.0 to 0.2) - more recent = higher score
        (1.0 - EXTRACT(EPOCH FROM (NOW() - t.created_at)) / ($4 * 3600.0)) * 0.2
      )::FLOAT as similarity_score
    FROM %I.tickets t
    LEFT JOIN %I.ticket_categories tc ON t.category_id = tc.id
    WHERE t.requester_id = $1
      AND t.created_at > NOW() - ($4 || '' hours'')::INTERVAL
      AND (
        -- Subject contains similar words
        LOWER(t.subject) LIKE ''%%'' || $2 || ''%%''
        OR $2 LIKE ''%%'' || LOWER(t.subject) || ''%%''
        -- Or same category
        OR ($3 IS NOT NULL AND t.category_id = $3)
        -- Or any ticket in last 2 hours (spam prevention)
        OR t.created_at > NOW() - INTERVAL ''2 hours''
      )
    ORDER BY similarity_score DESC, t.created_at DESC
    LIMIT 5
  ', v_schema, v_schema)
  USING p_user_id, v_subject_lower, p_category_id, p_hours_back;
END;
$function$;
