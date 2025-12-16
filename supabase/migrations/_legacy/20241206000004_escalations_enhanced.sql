-- =====================================================
-- ESCALATIONS ENHANCED FUNCTIONS
-- =====================================================
-- Migration: 20241206000004_escalations_enhanced.sql
-- Purpose: Add escalation columns and list_escalated_tickets function
-- =====================================================

-- =====================================================
-- 1. ADD ESCALATION COLUMNS TO TEMPLATE
-- =====================================================

ALTER TABLE template.tickets
ADD COLUMN IF NOT EXISTS escalation_reason TEXT,
ADD COLUMN IF NOT EXISTS escalation_type VARCHAR(20) DEFAULT 'auto',
ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;

COMMENT ON COLUMN template.tickets.escalation_reason IS 'Reason for escalation';
COMMENT ON COLUMN template.tickets.escalation_type IS 'Type of escalation: manual, sla_breach, auto';
COMMENT ON COLUMN template.tickets.escalated_at IS 'When the ticket was escalated';


-- =====================================================
-- 2. ADD COLUMNS TO EXISTING TENANT SCHEMAS
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        BEGIN
            EXECUTE format('
                ALTER TABLE %I.tickets
                ADD COLUMN IF NOT EXISTS escalation_reason TEXT,
                ADD COLUMN IF NOT EXISTS escalation_type VARCHAR(20) DEFAULT ''auto'',
                ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ
            ', tenant_record.schema_name);
            RAISE NOTICE 'Added escalation columns to %.tickets', tenant_record.schema_name;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Could not add columns to %.tickets: %', tenant_record.schema_name, SQLERRM;
        END;
    END LOOP;
END $$;


-- =====================================================
-- 2B. ADD COLUMNS TO INDUSTRY TEMPLATE SCHEMAS
-- =====================================================
-- Also update template_software, template_hotel, etc.

DO $$
DECLARE
    template_record RECORD;
BEGIN
    FOR template_record IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
        AND schema_name != 'template'
    LOOP
        BEGIN
            -- Check if tickets table exists in this schema
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = template_record.schema_name 
                AND table_name = 'tickets'
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.tickets
                    ADD COLUMN IF NOT EXISTS is_escalated BOOLEAN DEFAULT false,
                    ADD COLUMN IF NOT EXISTS escalation_reason TEXT,
                    ADD COLUMN IF NOT EXISTS escalation_type VARCHAR(20) DEFAULT ''auto'',
                    ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ
                ', template_record.schema_name);
                RAISE NOTICE 'Added escalation columns to %.tickets', template_record.schema_name;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Could not add columns to %.tickets: %', template_record.schema_name, SQLERRM;
        END;
    END LOOP;
END $$;


-- =====================================================
-- 3. CREATE list_escalated_tickets FUNCTION
-- =====================================================
-- Returns escalated tickets with all fields needed by UI

CREATE OR REPLACE FUNCTION list_escalated_tickets(
  p_tenant_id UUID,
  p_filters JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_status TEXT;
  v_type TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::JSON;
  END IF;

  -- Parse filters
  v_status := p_filters->>'status';
  v_type := p_filters->>'type';

  -- Get escalated tickets with all needed fields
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
        -- Escalation info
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
        -- SLA info
        tk.sla_deadline,
        CASE 
          WHEN tk.sla_deadline IS NULL THEN NULL
          ELSE ROUND(EXTRACT(EPOCH FROM (tk.sla_deadline - NOW())) / 3600, 1)
        END as sla_hours_remaining,
        -- Priority
        p.name as priority_name,
        p.level as priority_level,
        p.color as priority_color,
        -- Category
        c.name as category_name,
        -- Assignee
        tk.assignee_id,
        a.full_name as assignee_name,
        a.email as assignee_email,
        -- Requester
        tk.requester_id,
        r.full_name as requester_name,
        r.email as requester_email,
        -- Timestamps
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
$$;

GRANT EXECUTE ON FUNCTION list_escalated_tickets(UUID, JSONB) TO authenticated;
COMMENT ON FUNCTION list_escalated_tickets IS 'Returns escalated tickets with all fields needed by manager escalations UI';


-- =====================================================
-- 4. CREATE escalate_ticket FUNCTION
-- =====================================================
-- Function to escalate a ticket

CREATE OR REPLACE FUNCTION escalate_ticket(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_reason TEXT DEFAULT NULL,
  p_escalation_type VARCHAR(20) DEFAULT 'manual'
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
    RETURN json_build_object('success', false, 'error', 'Invalid tenant');
  END IF;

  -- Update ticket to escalated
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      is_escalated = true,
      escalation_reason = COALESCE($1, escalation_reason, ''تصعيد يدوي''),
      escalation_type = $2,
      escalated_at = COALESCE(escalated_at, NOW()),
      updated_at = NOW()
    WHERE id = $3
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
      ''is_escalated'', is_escalated,
      ''escalation_reason'', escalation_reason,
      ''escalated_at'', escalated_at
    )
  ', v_schema_name)
  INTO v_result
  USING p_reason, p_escalation_type, p_ticket_id;
  
  IF v_result IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  RETURN json_build_object('success', true, 'ticket', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION escalate_ticket(UUID, UUID, TEXT, VARCHAR) TO authenticated;
COMMENT ON FUNCTION escalate_ticket IS 'Escalates a ticket to manager attention';


-- =====================================================
-- 5. CREATE de_escalate_ticket FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION de_escalate_ticket(
  p_tenant_id UUID,
  p_ticket_id UUID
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
    RETURN json_build_object('success', false, 'error', 'Invalid tenant');
  END IF;

  -- Update ticket to de-escalated
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      is_escalated = false,
      updated_at = NOW()
    WHERE id = $1
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
      ''is_escalated'', is_escalated
    )
  ', v_schema_name)
  INTO v_result
  USING p_ticket_id;
  
  IF v_result IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  RETURN json_build_object('success', true, 'ticket', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION de_escalate_ticket(UUID, UUID) TO authenticated;
COMMENT ON FUNCTION de_escalate_ticket IS 'Removes escalation status from a ticket';
