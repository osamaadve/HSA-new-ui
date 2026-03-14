-- =====================================================
-- Migration: Fix list_escalated_tickets to include source field
-- =====================================================

CREATE OR REPLACE FUNCTION public.list_escalated_tickets(
    p_tenant_id uuid,
    p_filters jsonb DEFAULT '{}'::jsonb
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_status TEXT;
  v_type TEXT;
BEGIN
  SELECT schema_name INTO v_schema_name
  FROM tenants WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::JSON;
  END IF;

  v_status := p_filters->>'status';
  v_type := p_filters->>'type';

  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.escalated_at DESC NULLS LAST, t.sla_deadline ASC NULLS LAST), ''[]''::json)
    FROM (
      SELECT 
        tk.id,
        tk.id as ticket_id,
        ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
        tk.subject,
        tk.description,
        tk.status,
        tk.source,
        COALESCE(tk.escalation_type, 
          CASE 
            WHEN tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW() THEN ''sla_breach''
            ELSE ''auto''
          END
        ) as type,
        COALESCE(tk.escalation_reason, 
          CASE 
            WHEN tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW() THEN ''خرق SLA - تجاوز الموعد النهائي''
            ELSE ''تصعيد تلقائي''
          END
        ) as reason,
        tk.escalated_at,
        tk.is_escalated,
        tk.escalation_count,
        tk.sla_deadline,
        tk.response_due_at,
        tk.resolution_due_at,
        tk.chat_session_id,
        CASE 
          WHEN tk.sla_deadline IS NULL THEN NULL
          ELSE ROUND(EXTRACT(EPOCH FROM (tk.sla_deadline - NOW())) / 3600, 1)
        END as sla_hours_remaining,
        p.name as priority_name,
        p.level as priority_level,
        p.color as priority_color,
        c.name as category_name,
        tk.assignee_id,
        a.full_name as assignee_name,
        a.email as assignee_email,
        tk.requester_id,
        r.full_name as requester_name,
        r.email as requester_email,
        tk.created_at,
        tk.updated_at
      FROM %I.tickets tk
      LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
      LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
      LEFT JOIN %I.users a ON tk.assignee_id = a.id
      LEFT JOIN %I.users r ON tk.requester_id = r.id
      WHERE tk.is_escalated = true
        AND ($1 IS NULL OR tk.status = $1)
        AND ($2 IS NULL OR 
          ($2 = ''sla_breach'' AND tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW()) OR
          ($2 = ''manual'' AND COALESCE(tk.escalation_type, ''auto'') = ''manual'') OR
          ($2 = ''auto'' AND COALESCE(tk.escalation_type, ''auto'') = ''auto'')
        )
      ORDER BY 
        CASE WHEN tk.sla_deadline IS NOT NULL AND tk.sla_deadline < NOW() THEN 0 ELSE 1 END,
        tk.sla_deadline ASC NULLS LAST,
        tk.escalated_at DESC NULLS LAST
      LIMIT 100
    ) t
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING v_status, v_type;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$function$;
