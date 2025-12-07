-- =====================================================
-- MANAGER ESCALATION ACTIONS
-- =====================================================
-- Migration: 20241207000003_manager_actions.sql
-- Purpose: Add functions for SLA override and force reassign
-- =====================================================

-- =====================================================
-- 1. OVERRIDE SLA FUNCTION
-- =====================================================
-- Allows managers to extend or change SLA deadline

CREATE OR REPLACE FUNCTION override_sla(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_new_deadline TIMESTAMPTZ,
  p_reason TEXT,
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
  v_old_deadline TIMESTAMPTZ;
  v_ticket_number TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or inactive tenant');
  END IF;

  -- Validate new deadline
  IF p_new_deadline IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'New deadline is required');
  END IF;

  -- Get current ticket info
  EXECUTE format('
    SELECT sla_deadline, ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0'')
    FROM %I.tickets 
    WHERE id = $1
  ', v_schema_name)
  INTO v_old_deadline, v_ticket_number
  USING p_ticket_id;
  
  IF v_ticket_number IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  -- Update SLA deadline
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      sla_deadline = $1,
      metadata = COALESCE(metadata, ''{}''::jsonb) || jsonb_build_object(
        ''sla_overridden'', true,
        ''sla_override_reason'', $2,
        ''sla_override_by'', $3,
        ''sla_override_at'', NOW(),
        ''sla_previous_deadline'', $4
      ),
      updated_at = NOW()
    WHERE id = $5
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
      ''sla_deadline'', sla_deadline,
      ''status'', status
    )
  ', v_schema_name)
  INTO v_result
  USING p_new_deadline, p_reason, p_user_id, v_old_deadline, p_ticket_id;

  -- Audit log
  INSERT INTO public.audit_logs (
    tenant_id, user_id, action, table_name, record_id, changes
  ) VALUES (
    p_tenant_id, p_user_id, 'SLA_OVERRIDE', 'tickets', p_ticket_id,
    jsonb_build_object(
      'old_deadline', v_old_deadline,
      'new_deadline', p_new_deadline,
      'reason', p_reason
    )
  );

  RETURN json_build_object(
    'success', true,
    'message', 'تم تعديل الموعد النهائي لـ SLA بنجاح',
    'ticket', v_result
  );
END;
$$;

-- =====================================================
-- 2. FORCE REASSIGN FUNCTION
-- =====================================================
-- Allows managers to immediately reassign a ticket

CREATE OR REPLACE FUNCTION force_reassign(
  p_tenant_id UUID,
  p_ticket_id UUID,
  p_new_assignee_id UUID,
  p_reason TEXT,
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
  v_old_assignee_id UUID;
  v_old_assignee_name TEXT;
  v_new_assignee_name TEXT;
  v_ticket_number TEXT;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or inactive tenant');
  END IF;

  -- Validate new assignee exists and is active
  EXECUTE format('
    SELECT full_name FROM %I.users 
    WHERE id = $1 AND is_active = true AND role IN (''support_agent'', ''support_manager'')
  ', v_schema_name)
  INTO v_new_assignee_name
  USING p_new_assignee_id;
  
  IF v_new_assignee_name IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or inactive assignee');
  END IF;

  -- Get current ticket info
  EXECUTE format('
    SELECT t.assignee_id, u.full_name, ''TKT-'' || LPAD(t.ticket_number::TEXT, 6, ''0'')
    FROM %I.tickets t
    LEFT JOIN %I.users u ON t.assignee_id = u.id
    WHERE t.id = $1
  ', v_schema_name, v_schema_name)
  INTO v_old_assignee_id, v_old_assignee_name, v_ticket_number
  USING p_ticket_id;
  
  IF v_ticket_number IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  -- Update assignee
  EXECUTE format('
    UPDATE %I.tickets 
    SET 
      assignee_id = $1,
      status = CASE WHEN status = ''open'' THEN ''in_progress'' ELSE status END,
      metadata = COALESCE(metadata, ''{}''::jsonb) || jsonb_build_object(
        ''force_reassigned'', true,
        ''reassign_reason'', $2,
        ''reassign_by'', $3,
        ''reassign_at'', NOW(),
        ''previous_assignee_id'', $4
      ),
      updated_at = NOW()
    WHERE id = $5
    RETURNING json_build_object(
      ''id'', id,
      ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
      ''assignee_id'', assignee_id,
      ''status'', status
    )
  ', v_schema_name)
  INTO v_result
  USING p_new_assignee_id, p_reason, p_user_id, v_old_assignee_id, p_ticket_id;

  -- Audit log
  INSERT INTO public.audit_logs (
    tenant_id, user_id, action, table_name, record_id, changes
  ) VALUES (
    p_tenant_id, p_user_id, 'FORCE_REASSIGN', 'tickets', p_ticket_id,
    jsonb_build_object(
      'old_assignee_id', v_old_assignee_id,
      'old_assignee_name', v_old_assignee_name,
      'new_assignee_id', p_new_assignee_id,
      'new_assignee_name', v_new_assignee_name,
      'reason', p_reason
    )
  );

  RETURN json_build_object(
    'success', true,
    'message', 'تم إعادة إسناد التذكرة بنجاح إلى ' || v_new_assignee_name,
    'ticket', v_result
  );
END;
$$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION override_sla(UUID, UUID, TIMESTAMPTZ, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION force_reassign(UUID, UUID, UUID, TEXT, UUID) TO authenticated;

COMMENT ON FUNCTION override_sla IS 'Allows managers to override SLA deadline with reason';
COMMENT ON FUNCTION force_reassign IS 'Allows managers to immediately reassign a ticket to another agent';
