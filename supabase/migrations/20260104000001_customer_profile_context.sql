-- P3-04: Customer Profile Context
-- Get customer's recent tickets for AI context

CREATE OR REPLACE FUNCTION public.get_customer_recent_tickets(
  p_tenant_id UUID,
  p_user_id UUID,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE(
  ticket_id UUID,
  ticket_number TEXT,
  subject TEXT,
  status TEXT,
  priority TEXT,
  category_name TEXT,
  created_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  days_ago INTEGER
)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE
  v_schema TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
  IF v_schema IS NULL THEN 
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Return recent tickets for this customer
  RETURN QUERY EXECUTE format('
    SELECT 
      t.id as ticket_id,
      t.ticket_number::TEXT,
      t.subject::TEXT,
      ts.name::TEXT as status,
      tp.name::TEXT as priority,
      COALESCE(tc.name, ''Uncategorized'')::TEXT as category_name,
      t.created_at,
      t.resolved_at,
      EXTRACT(DAY FROM (NOW() - t.created_at))::INTEGER as days_ago
    FROM %I.tickets t
    LEFT JOIN %I.ticket_statuses ts ON t.status_id = ts.id
    LEFT JOIN %I.ticket_priorities tp ON t.priority_id = tp.id
    LEFT JOIN %I.ticket_categories tc ON t.category_id = tc.id
    WHERE t.customer_id = $1
    ORDER BY t.created_at DESC
    LIMIT $2
  ', v_schema, v_schema, v_schema, v_schema)
  USING p_user_id, p_limit;
END;
$function$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_customer_recent_tickets(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_recent_tickets(UUID, UUID, INTEGER) TO service_role;

COMMENT ON FUNCTION public.get_customer_recent_tickets IS 'P3-04: Get customer recent tickets for AI context personalization';
