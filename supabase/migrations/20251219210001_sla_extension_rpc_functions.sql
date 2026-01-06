-- =====================================================
-- SLA EXTENSION REQUEST RPC FUNCTIONS
-- Task 2.2: Create RPC functions for extension workflow
-- =====================================================
-- Functions:
-- 1. agent_request_sla_extension - Agent submits extension request
-- 2. manager_approve_extension - Manager approves request
-- 3. manager_reject_extension - Manager rejects request
-- 4. agent_cancel_extension - Agent cancels pending request
-- 5. get_extension_requests - List extension requests
-- 6. get_pending_extension_count - Count pending requests for manager
-- =====================================================

-- =====================================================
-- 1. AGENT REQUEST SLA EXTENSION
-- =====================================================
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
                   ''extension_hours'', $4
               )
        FROM %I.users u
        WHERE u.role IN (''support_manager'', ''system_admin'') AND u.is_active = true
    ', v_schema_name, v_schema_name)
    USING p_ticket_id, v_extension_id, p_extension_type, p_extension_hours;

    RETURN jsonb_build_object(
        'success', true,
        'extension_id', v_extension_id,
        'message', 'Extension request submitted successfully'
    );
END;
$$;

-- =====================================================
-- 2. MANAGER APPROVE EXTENSION
-- =====================================================
CREATE OR REPLACE FUNCTION manager_approve_extension(
    p_extension_id UUID,
    p_review_notes TEXT DEFAULT NULL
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
    v_request RECORD;
    v_ticket_id UUID;
    v_requester_user_id UUID;
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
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

    -- Only managers can approve
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only managers can approve extensions.');
    END IF;

    -- Get extension request
    EXECUTE format('
        SELECT id, ticket_id, extension_type, requested_deadline, extension_hours, status, requested_by
        FROM %I.sla_extension_requests
        WHERE id = $1
    ', v_schema_name)
    INTO v_request
    USING p_extension_id;

    IF v_request.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request not found');
    END IF;

    IF v_request.status != 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request is not pending. Current status: ' || v_request.status);
    END IF;

    v_ticket_id := v_request.ticket_id;
    v_requester_user_id := v_request.requested_by;

    -- Get reviewer's tenant-specific user ID
    EXECUTE format('SELECT id FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id
    USING auth.uid();

    -- Update extension request status
    EXECUTE format('
        UPDATE %I.sla_extension_requests
        SET status = ''approved'',
            reviewed_by = $1,
            review_notes = $2,
            reviewed_at = now()
        WHERE id = $3
    ', v_schema_name)
    USING v_user_id, p_review_notes, p_extension_id;

    -- Update ticket deadline based on extension type
    IF v_request.extension_type = 'response' THEN
        EXECUTE format('
            UPDATE %I.tickets
            SET response_due_at = $1,
                updated_at = now()
            WHERE id = $2
        ', v_schema_name)
        USING v_request.requested_deadline, v_ticket_id;
    ELSE
        EXECUTE format('
            UPDATE %I.tickets
            SET resolution_due_at = $1,
                sla_deadline = $1,
                updated_at = now()
            WHERE id = $2
        ', v_schema_name)
        USING v_request.requested_deadline, v_ticket_id;
    END IF;

    -- Create notification for requester
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES ($1, ''extension_approved'', 
               ''SLA Extension Approved'',
               ''Your '' || $3 || '' SLA extension request has been approved'',
               ''medium'',
               jsonb_build_object(
                   ''ticket_id'', $2,
                   ''extension_id'', $4,
                   ''extension_hours'', $5
               ))
    ', v_schema_name)
    USING v_requester_user_id, v_ticket_id, v_request.extension_type, p_extension_id, v_request.extension_hours;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Extension approved. Deadline updated.',
        'new_deadline', v_request.requested_deadline
    );
END;
$$;

-- =====================================================
-- 3. MANAGER REJECT EXTENSION
-- =====================================================
CREATE OR REPLACE FUNCTION manager_reject_extension(
    p_extension_id UUID,
    p_review_notes TEXT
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
    v_request RECORD;
    v_requester_user_id UUID;
BEGIN
    -- Validate review notes (required for rejection)
    IF p_review_notes IS NULL OR trim(p_review_notes) = '' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Review notes are required for rejection');
    END IF;

    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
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

    -- Only managers can reject
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only managers can reject extensions.');
    END IF;

    -- Get extension request
    EXECUTE format('
        SELECT id, ticket_id, extension_type, status, requested_by
        FROM %I.sla_extension_requests
        WHERE id = $1
    ', v_schema_name)
    INTO v_request
    USING p_extension_id;

    IF v_request.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request not found');
    END IF;

    IF v_request.status != 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request is not pending. Current status: ' || v_request.status);
    END IF;

    v_requester_user_id := v_request.requested_by;

    -- Get reviewer's tenant-specific user ID
    EXECUTE format('SELECT id FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id
    USING auth.uid();

    -- Update extension request status
    EXECUTE format('
        UPDATE %I.sla_extension_requests
        SET status = ''rejected'',
            reviewed_by = $1,
            review_notes = $2,
            reviewed_at = now()
        WHERE id = $3
    ', v_schema_name)
    USING v_user_id, trim(p_review_notes), p_extension_id;

    -- Create notification for requester
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES ($1, ''extension_rejected'', 
               ''SLA Extension Rejected'',
               ''Your '' || $3 || '' SLA extension request has been rejected'',
               ''high'',
               jsonb_build_object(
                   ''ticket_id'', $2,
                   ''extension_id'', $4,
                   ''reason'', $5
               ))
    ', v_schema_name)
    USING v_requester_user_id, v_request.ticket_id, v_request.extension_type, p_extension_id, p_review_notes;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Extension request rejected.'
    );
END;
$$;

-- =====================================================
-- 4. AGENT CANCEL EXTENSION
-- =====================================================
CREATE OR REPLACE FUNCTION agent_cancel_extension(
    p_extension_id UUID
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
    v_tenant_user_id UUID;
    v_request RECORD;
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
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

    -- Get user's tenant-specific ID
    EXECUTE format('SELECT id FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_tenant_user_id
    USING v_user_id;

    -- Get extension request
    EXECUTE format('
        SELECT id, status, requested_by
        FROM %I.sla_extension_requests
        WHERE id = $1
    ', v_schema_name)
    INTO v_request
    USING p_extension_id;

    IF v_request.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request not found');
    END IF;

    IF v_request.status != 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only pending requests can be cancelled. Current status: ' || v_request.status);
    END IF;

    -- Verify requester is cancelling their own request
    IF v_request.requested_by != v_tenant_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'You can only cancel your own extension requests');
    END IF;

    -- Update extension request status
    EXECUTE format('
        UPDATE %I.sla_extension_requests
        SET status = ''cancelled''
        WHERE id = $1
    ', v_schema_name)
    USING p_extension_id;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Extension request cancelled.'
    );
END;
$$;

-- =====================================================
-- 5. GET EXTENSION REQUESTS (for ticket or all pending)
-- =====================================================
CREATE OR REPLACE FUNCTION get_extension_requests(
    p_ticket_id UUID DEFAULT NULL,
    p_status VARCHAR DEFAULT NULL,
    p_limit INTEGER DEFAULT 50,
    p_offset INTEGER DEFAULT 0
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
    v_requests JSONB;
    v_total_count INTEGER;
    v_where_clause TEXT := 'WHERE 1=1';
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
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

    -- Build where clause
    IF p_ticket_id IS NOT NULL THEN
        v_where_clause := v_where_clause || format(' AND er.ticket_id = %L', p_ticket_id);
    END IF;
    
    IF p_status IS NOT NULL THEN
        v_where_clause := v_where_clause || format(' AND er.status = %L', p_status);
    END IF;

    -- Get total count
    EXECUTE format('
        SELECT COUNT(*) FROM %I.sla_extension_requests er
        ' || v_where_clause, v_schema_name)
    INTO v_total_count;

    -- Get requests with related data
    EXECUTE format('
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                ''id'', er.id,
                ''ticket_id'', er.ticket_id,
                ''ticket_subject'', t.subject,
                ''ticket_number'', t.ticket_number,
                ''extension_type'', er.extension_type,
                ''original_deadline'', er.original_deadline,
                ''requested_deadline'', er.requested_deadline,
                ''extension_hours'', er.extension_hours,
                ''reason'', er.reason,
                ''status'', er.status,
                ''request_number'', er.request_number,
                ''created_at'', er.created_at,
                ''requester'', jsonb_build_object(
                    ''id'', req.id,
                    ''full_name'', req.full_name,
                    ''email'', req.email
                ),
                ''reviewer'', CASE WHEN rev.id IS NOT NULL THEN
                    jsonb_build_object(
                        ''id'', rev.id,
                        ''full_name'', rev.full_name,
                        ''email'', rev.email
                    )
                ELSE NULL END,
                ''review_notes'', er.review_notes,
                ''reviewed_at'', er.reviewed_at
            ) ORDER BY er.created_at DESC
        ), ''[]''::jsonb)
        FROM %I.sla_extension_requests er
        JOIN %I.tickets t ON er.ticket_id = t.id
        JOIN %I.users req ON er.requested_by = req.id
        LEFT JOIN %I.users rev ON er.reviewed_by = rev.id
        ' || v_where_clause || '
        LIMIT $1 OFFSET $2
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_requests
    USING p_limit, p_offset;

    RETURN jsonb_build_object(
        'success', true,
        'requests', v_requests,
        'total_count', v_total_count,
        'limit', p_limit,
        'offset', p_offset
    );
END;
$$;

-- =====================================================
-- 6. GET PENDING EXTENSION COUNT
-- =====================================================
CREATE OR REPLACE FUNCTION get_pending_extension_count()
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
    v_pending_count INTEGER;
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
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

    -- Only managers see this count
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', true, 'count', 0);
    END IF;

    -- Get pending count
    EXECUTE format('
        SELECT COUNT(*) FROM %I.sla_extension_requests
        WHERE status = ''pending''
    ', v_schema_name)
    INTO v_pending_count;

    RETURN jsonb_build_object(
        'success', true,
        'count', v_pending_count
    );
END;
$$;

-- =====================================================
-- Grant execute permissions
-- =====================================================
GRANT EXECUTE ON FUNCTION agent_request_sla_extension(UUID, VARCHAR, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION manager_approve_extension(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION manager_reject_extension(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION agent_cancel_extension(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_extension_requests(UUID, VARCHAR, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_pending_extension_count() TO authenticated;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA Extension RPC Functions Created';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Functions available:';
    RAISE NOTICE '  - agent_request_sla_extension(ticket_id, type, hours, reason)';
    RAISE NOTICE '  - manager_approve_extension(extension_id, notes)';
    RAISE NOTICE '  - manager_reject_extension(extension_id, notes)';
    RAISE NOTICE '  - agent_cancel_extension(extension_id)';
    RAISE NOTICE '  - get_extension_requests(ticket_id, status, limit, offset)';
    RAISE NOTICE '  - get_pending_extension_count()';
    RAISE NOTICE '=====================================================';
END $$;
