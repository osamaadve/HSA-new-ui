-- ============================================================
-- Migration: 20251222110000_max_extensions_per_ticket.sql
-- Purpose: Add max extensions per ticket limit to agent_request_sla_extension
-- ============================================================
-- This migration modifies the agent_request_sla_extension function to
-- enforce a maximum number of approved extensions per ticket (default: 3).
-- ============================================================

-- ============================================================
-- STEP 1: Update agent_request_sla_extension function
-- ============================================================
-- Add validation to check total approved extensions before allowing new request

CREATE OR REPLACE FUNCTION agent_request_sla_extension(
    p_ticket_id UUID,
    p_extension_type VARCHAR,
    p_extension_hours INTEGER,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_ticket RECORD;
    v_original_deadline TIMESTAMPTZ;
    v_requested_deadline TIMESTAMPTZ;
    v_request_number INTEGER;
    v_extension_id UUID;
    v_pending_count INTEGER;
    v_approved_count INTEGER;
    v_max_extensions INTEGER := 3;  -- Maximum approved extensions per ticket
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    -- Validate extension_type
    IF p_extension_type NOT IN ('response', 'resolution') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid extension_type. Must be response or resolution');
    END IF;

    -- Validate extension_hours
    IF p_extension_hours <= 0 OR p_extension_hours > 168 THEN -- Max 1 week
        RETURN jsonb_build_object('success', false, 'error', 'Extension hours must be between 1 and 168');
    END IF;

    -- Validate reason
    IF p_reason IS NULL OR trim(p_reason) = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Reason is required');
    END IF;

    -- Get tenant from user's JWT claim
    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    -- Get schema name
    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get user role
    EXECUTE format('SELECT role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_role
    USING v_user_id;

    -- Only agents and managers can request extensions
    IF v_user_role NOT IN ('support_agent', 'support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied');
    END IF;

    -- Get ticket and verify it exists
    EXECUTE format('
        SELECT id, status, response_due_at, resolution_due_at, assignee_id
        FROM %I.tickets 
        WHERE id = $1
    ', v_schema_name)
    INTO v_ticket
    USING p_ticket_id;

    IF v_ticket.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
    END IF;

    -- Verify ticket is not resolved/closed
    IF v_ticket.status IN ('resolved', 'closed') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot extend SLA for resolved/closed ticket');
    END IF;

    -- =========================================================
    -- NEW: Check max extensions per ticket limit
    -- =========================================================
    EXECUTE format('
        SELECT COUNT(*) FROM %I.sla_extension_requests
        WHERE ticket_id = $1 AND status = ''approved''
    ', v_schema_name)
    INTO v_approved_count
    USING p_ticket_id;

    IF v_approved_count >= v_max_extensions THEN
        RETURN jsonb_build_object(
            'success', false, 
            'error', format('Maximum extensions (%s) reached for this ticket', v_max_extensions),
            'code', 'MAX_EXTENSIONS_REACHED',
            'approved_count', v_approved_count,
            'max_extensions', v_max_extensions
        );
    END IF;
    -- =========================================================

    -- Get original deadline based on extension type
    IF p_extension_type = 'response' THEN
        v_original_deadline := v_ticket.response_due_at;
        IF v_original_deadline IS NULL THEN
            RETURN jsonb_build_object('success', false, 'error', 'No response deadline set for this ticket');
        END IF;
    ELSE
        v_original_deadline := v_ticket.resolution_due_at;
        IF v_original_deadline IS NULL THEN
            RETURN jsonb_build_object('success', false, 'error', 'No resolution deadline set for this ticket');
        END IF;
    END IF;

    -- Calculate requested deadline
    v_requested_deadline := v_original_deadline + (p_extension_hours || ' hours')::INTERVAL;

    -- Check for existing pending request of same type
    EXECUTE format('
        SELECT COUNT(*) FROM %I.sla_extension_requests
        WHERE ticket_id = $1 AND extension_type = $2 AND status = ''pending''
    ', v_schema_name)
    INTO v_pending_count
    USING p_ticket_id, p_extension_type;

    IF v_pending_count > 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'A pending extension request already exists for this SLA type');
    END IF;

    -- Get next request number for this ticket/type
    EXECUTE format('
        SELECT COALESCE(MAX(request_number), 0) + 1 FROM %I.sla_extension_requests
        WHERE ticket_id = $1 AND extension_type = $2
    ', v_schema_name)
    INTO v_request_number
    USING p_ticket_id, p_extension_type;

    -- Get user's tenant-specific ID
    EXECUTE format('SELECT id FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id
    USING auth.uid();

    -- Insert extension request
    EXECUTE format('
        INSERT INTO %I.sla_extension_requests (
            ticket_id, requested_by, extension_type, 
            original_deadline, requested_deadline, extension_hours,
            reason, request_number
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
    ', v_schema_name)
    INTO v_extension_id
    USING p_ticket_id, v_user_id, p_extension_type,
          v_original_deadline, v_requested_deadline, p_extension_hours,
          trim(p_reason), v_request_number;

    -- Create notification for managers
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        SELECT u.id, ''extension_requested'', 
               ''SLA Extension Request'',
               ''Agent requested '' || $3 || '' SLA extension for ticket'',
               ''high'',
               jsonb_build_object(
                   ''ticket_id'', $1,
                   ''extension_id'', $2,
                   ''extension_type'', $3,
                   ''extension_hours'', $4,
                   ''extensions_used'', $5,
                   ''max_extensions'', $6
               )
        FROM %I.users u
        WHERE u.role IN (''support_manager'', ''system_admin'') AND u.is_active = true
    ', v_schema_name, v_schema_name)
    USING p_ticket_id, v_extension_id, p_extension_type, p_extension_hours, 
          v_approved_count + 1, v_max_extensions;

    RETURN jsonb_build_object(
        'success', true,
        'extension_id', v_extension_id,
        'message', 'Extension request submitted successfully',
        'extensions_used', v_approved_count,
        'extensions_remaining', v_max_extensions - v_approved_count - 1
    );
END;
$$;

-- ============================================================
-- STEP 2: Log migration completion
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MAX EXTENSIONS PER TICKET MIGRATION COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated agent_request_sla_extension function:';
    RAISE NOTICE '  - Maximum 3 approved extensions per ticket';
    RAISE NOTICE '  - Returns extensions_used and extensions_remaining';
    RAISE NOTICE '  - Error code MAX_EXTENSIONS_REACHED when limit hit';
    RAISE NOTICE '=====================================================';
END $$;
