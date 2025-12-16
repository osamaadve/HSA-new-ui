-- =====================================================
-- STATUS TRANSITION VALIDATION
-- =====================================================
-- Migration: 20241207000002_status_transitions.sql
-- Purpose: Add validation to prevent invalid status transitions
-- 
-- Valid Transitions:
-- open        → in_progress, pending, resolved, closed
-- in_progress → pending, resolved, closed
-- pending     → in_progress, resolved, closed  
-- resolved    → closed, in_progress (reopen by staff)
-- closed      → (none - terminal state)
-- =====================================================

-- Create helper function for status validation
CREATE OR REPLACE FUNCTION validate_status_transition(
  p_old_status VARCHAR,
  p_new_status VARCHAR
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  -- If status hasn't changed, it's valid
  IF p_old_status = p_new_status OR p_new_status IS NULL THEN
    RETURN true;
  END IF;
  
  -- Closed tickets cannot be modified
  IF p_old_status = 'closed' THEN
    RETURN false;
  END IF;
  
  -- Define valid transitions
  CASE p_old_status
    WHEN 'open' THEN
      RETURN p_new_status IN ('in_progress', 'pending', 'resolved', 'closed');
    WHEN 'in_progress' THEN
      RETURN p_new_status IN ('open', 'pending', 'resolved', 'closed');
    WHEN 'pending' THEN
      RETURN p_new_status IN ('open', 'in_progress', 'resolved', 'closed');
    WHEN 'resolved' THEN
      RETURN p_new_status IN ('in_progress', 'closed'); -- Can reopen or close
    ELSE
      RETURN true; -- Unknown status, allow (shouldn't happen)
  END CASE;
END;
$$;

-- Updated update_ticket function with status validation
CREATE OR REPLACE FUNCTION update_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_updates JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_old_values JSONB;
    v_new_status VARCHAR;
    v_old_status VARCHAR;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get old values for audit
    EXECUTE format('
        SELECT jsonb_build_object(
            ''subject'', subject,
            ''description'', description,
            ''status'', status,
            ''priority_id'', priority_id,
            ''category_id'', category_id,
            ''assignee_id'', assignee_id,
            ''team_id'', team_id
        )
        FROM %I.tickets WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_ticket_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    v_old_status := v_old_values->>'status';
    v_new_status := p_updates->>'status';

    -- Validate status transition
    IF v_new_status IS NOT NULL AND v_new_status != v_old_status THEN
        IF NOT validate_status_transition(v_old_status, v_new_status) THEN
            RAISE EXCEPTION 'Invalid status transition from % to %', v_old_status, v_new_status;
        END IF;
    END IF;

    -- Build update query
    EXECUTE format('
        UPDATE %I.tickets
        SET 
            subject = COALESCE($1->>''subject'', subject),
            description = COALESCE($1->>''description'', description),
            status = COALESCE($1->>''status'', status),
            priority_id = COALESCE(($1->>''priority_id'')::UUID, priority_id),
            category_id = COALESCE(($1->>''category_id'')::UUID, category_id),
            assignee_id = COALESCE(($1->>''assignee_id'')::UUID, assignee_id),
            team_id = COALESCE(($1->>''team_id'')::UUID, team_id),
            tags = CASE 
                WHEN $1 ? ''tags'' THEN ARRAY(SELECT jsonb_array_elements_text($1->''tags''))
                ELSE tags
            END,
            metadata = CASE 
                WHEN $1 ? ''metadata'' THEN metadata || ($1->''metadata'')
                ELSE metadata
            END,
            first_response_at = COALESCE(($1->>''first_response_at'')::TIMESTAMPTZ, first_response_at),
            resolved_at = CASE 
                WHEN $1->>''status'' = ''resolved'' AND status != ''resolved'' THEN NOW()
                ELSE resolved_at
            END,
            closed_at = CASE 
                WHEN $1->>''status'' = ''closed'' AND status != ''closed'' THEN NOW()
                ELSE closed_at
            END,
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_number'', ticket_number,
            ''subject'', subject,
            ''status'', status,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_ticket_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'UPDATE_TICKET',
        'tickets',
        p_ticket_id,
        jsonb_build_object(
            'old', v_old_values,
            'new', p_updates
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION validate_status_transition(VARCHAR, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION update_ticket(UUID, UUID, JSONB, UUID) TO authenticated;

COMMENT ON FUNCTION validate_status_transition IS 'Validates ticket status transitions';
COMMENT ON FUNCTION update_ticket IS 'Update ticket with status transition validation and audit logging';
