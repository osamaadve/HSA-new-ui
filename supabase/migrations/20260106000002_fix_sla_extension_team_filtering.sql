-- ============================================================
-- Migration: 20260106000002_fix_sla_extension_team_filtering.sql
-- Purpose: Fix SLA extension requests to show only to agent's team manager
-- 
-- PROBLEM: Currently ALL managers see ALL extension requests
-- SOLUTION: Filter by team - only show requests to the requesting agent's team manager
-- ============================================================

-- ============================================================
-- FUNCTION 1: agent_request_sla_extension
-- FIX: Notify only the agent's team manager, not all managers
-- ============================================================

CREATE OR REPLACE FUNCTION public.agent_request_sla_extension(
    p_ticket_id uuid, 
    p_extension_type character varying, 
    p_extension_hours integer, 
    p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    v_max_extensions INTEGER := 3;
    v_agent_team_id UUID;
    v_team_manager_id UUID;
    v_team_name TEXT;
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
    IF p_extension_hours <= 0 OR p_extension_hours > 168 THEN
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

    -- Get user role and tenant-specific user ID
    EXECUTE format('SELECT id, role, team_id FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id, v_user_role, v_agent_team_id
    USING auth.uid();

    -- Only agents and managers can request extensions
    IF v_user_role NOT IN ('support_agent', 'support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied');
    END IF;

    -- ============================================================
    -- NEW: Verify agent belongs to a team
    -- ============================================================
    IF v_agent_team_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'You must belong to a team to request SLA extensions');
    END IF;

    -- ============================================================
    -- NEW: Get team manager
    -- ============================================================
    EXECUTE format('SELECT manager_id, name FROM %I.teams WHERE id = $1', v_schema_name)
    INTO v_team_manager_id, v_team_name
    USING v_agent_team_id;

    IF v_team_manager_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Your team does not have an assigned manager. Please contact an administrator.');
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

    -- Check max extensions per ticket limit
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

    -- ============================================================
    -- FIXED: Notify ONLY the team manager (and system admins)
    -- Previously: notified ALL managers
    -- Now: notifies only the requesting agent's team manager
    -- ============================================================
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
                   ''max_extensions'', $6,
                   ''team_name'', $7
               )
        FROM %I.users u
        WHERE (u.id = $8 OR u.role = ''system_admin'') AND u.is_active = true
    ', v_schema_name, v_schema_name)
    USING p_ticket_id, v_extension_id, p_extension_type, p_extension_hours, 
          v_approved_count + 1, v_max_extensions, v_team_name, v_team_manager_id;

    RETURN jsonb_build_object(
        'success', true,
        'extension_id', v_extension_id,
        'message', 'Extension request submitted successfully',
        'extensions_used', v_approved_count,
        'extensions_remaining', v_max_extensions - v_approved_count - 1,
        'notified_manager', v_team_manager_id
    );
END;
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.agent_request_sla_extension(UUID, VARCHAR, INTEGER, TEXT) TO authenticated;


-- ============================================================
-- FUNCTION 2: get_extension_requests
-- FIX: Filter requests by manager's managed teams
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_extension_requests(
    p_ticket_id uuid DEFAULT NULL::uuid, 
    p_status character varying DEFAULT NULL::character varying, 
    p_limit integer DEFAULT 50, 
    p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_requests JSONB;
    v_total_count INTEGER;
    v_where_clause TEXT := 'WHERE 1=1';
    v_managed_team_ids UUID[];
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

    -- Get user role and tenant-specific user ID
    EXECUTE format('SELECT id, role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id, v_user_role
    USING auth.uid();

    -- ============================================================
    -- NEW: Get teams managed by current user
    -- ============================================================
    IF v_user_role = 'support_manager' THEN
        EXECUTE format('
            SELECT array_agg(id) 
            FROM %I.teams 
            WHERE manager_id = $1
        ', v_schema_name)
        INTO v_managed_team_ids
        USING v_user_id;

        -- If manager has no managed teams, return empty
        IF v_managed_team_ids IS NULL OR array_length(v_managed_team_ids, 1) IS NULL THEN
            RETURN jsonb_build_object(
                'success', true,
                'requests', '[]'::jsonb,
                'total_count', 0,
                'limit', p_limit,
                'offset', p_offset
            );
        END IF;

        -- No additional filter needed - we'll use parameterized query below
    END IF;
    -- System admins see all requests (no additional filter)

    -- Build where clause
    IF p_ticket_id IS NOT NULL THEN
        v_where_clause := v_where_clause || format(' AND er.ticket_id = %L', p_ticket_id);
    END IF;
    
    IF p_status IS NOT NULL THEN
        v_where_clause := v_where_clause || format(' AND er.status = %L', p_status);
    END IF;

    -- Get total count
    IF v_user_role = 'support_manager' AND v_managed_team_ids IS NOT NULL THEN
        EXECUTE format('
            SELECT COUNT(*) 
            FROM %I.sla_extension_requests er
            JOIN %I.users req ON er.requested_by = req.id
            ' || v_where_clause || ' AND req.team_id = ANY($1)', v_schema_name, v_schema_name)
        INTO v_total_count
        USING v_managed_team_ids;
    ELSE
        -- System admin or no filter
        EXECUTE format('
            SELECT COUNT(*) 
            FROM %I.sla_extension_requests er
            JOIN %I.users req ON er.requested_by = req.id
            ' || v_where_clause, v_schema_name, v_schema_name)
        INTO v_total_count;
    END IF;

    -- Get requests with related data
    IF v_user_role = 'support_manager' AND v_managed_team_ids IS NOT NULL THEN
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
                        ''email'', req.email,
                        ''team_id'', req.team_id
                    ),
                    ''requester_team'', jsonb_build_object(
                        ''id'', req_team.id,
                        ''name'', req_team.name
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
            JOIN %I.teams req_team ON req.team_id = req_team.id
            LEFT JOIN %I.users rev ON er.reviewed_by = rev.id
            ' || v_where_clause || ' AND req.team_id = ANY($1)
            LIMIT $2 OFFSET $3
        ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
        INTO v_requests
        USING v_managed_team_ids, p_limit, p_offset;
    ELSE
        -- System admin sees all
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
                        ''email'', req.email,
                        ''team_id'', req.team_id
                    ),
                    ''requester_team'', jsonb_build_object(
                        ''id'', req_team.id,
                        ''name'', req_team.name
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
            JOIN %I.teams req_team ON req.team_id = req_team.id
            LEFT JOIN %I.users rev ON er.reviewed_by = rev.id
            ' || v_where_clause || '
            LIMIT $1 OFFSET $2
        ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
        INTO v_requests
        USING p_limit, p_offset;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'requests', v_requests,
        'total_count', v_total_count,
        'limit', p_limit,
        'offset', p_offset
    );
END;
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_extension_requests(UUID, VARCHAR, INTEGER, INTEGER) TO authenticated;


-- ============================================================
-- FUNCTION 3: get_pending_extension_count
-- FIX: Count only requests from managed teams
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_pending_extension_count()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_pending_count INTEGER;
    v_managed_team_ids UUID[];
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

    -- Get user role and tenant-specific ID
    EXECUTE format('SELECT id, role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id, v_user_role
    USING auth.uid();

    -- Only managers see this count
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', true, 'count', 0);
    END IF;

    -- ============================================================
    -- NEW: Get managed teams and filter count
    -- ============================================================
    IF v_user_role = 'support_manager' THEN
        -- Get teams managed by this manager
        EXECUTE format('
            SELECT array_agg(id) 
            FROM %I.teams 
            WHERE manager_id = $1
        ', v_schema_name)
        INTO v_managed_team_ids
        USING v_user_id;

        -- Count pending requests from managed teams only
        EXECUTE format('
            SELECT COUNT(*)
            FROM %I.sla_extension_requests er
            JOIN %I.users req ON er.requested_by = req.id
            WHERE er.status = ''pending''
              AND req.team_id = ANY($1)
        ', v_schema_name, v_schema_name)
        INTO v_pending_count
        USING v_managed_team_ids;
    ELSE
        -- System admins see all pending
        EXECUTE format('
            SELECT COUNT(*) FROM %I.sla_extension_requests
            WHERE status = ''pending''
        ', v_schema_name)
        INTO v_pending_count;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'count', COALESCE(v_pending_count, 0)
    );
END;
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_pending_extension_count() TO authenticated;


-- ============================================================
-- FUNCTION 4: manager_approve_extension
-- FIX: Add authorization check - verify manager manages requester's team
-- ============================================================

CREATE OR REPLACE FUNCTION public.manager_approve_extension(
    p_extension_id uuid, 
    p_review_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_request RECORD;
    v_ticket_id UUID;
    v_requester_user_id UUID;
    v_requester_team_id UUID;
    v_is_authorized BOOLEAN;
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

    -- Get user role and tenant-specific ID
    EXECUTE format('SELECT id, role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id, v_user_role
    USING auth.uid();

    -- Only managers can approve
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only managers can approve extensions.');
    END IF;

    -- Get extension request with requester's team
    EXECUTE format('
        SELECT er.id, er.ticket_id, er.extension_type, er.requested_deadline, 
               er.extension_hours, er.status, er.requested_by, req.team_id as requester_team_id
        FROM %I.sla_extension_requests er
        JOIN %I.users req ON er.requested_by = req.id
        WHERE er.id = $1
    ', v_schema_name, v_schema_name)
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
    v_requester_team_id := v_request.requester_team_id;

    -- ============================================================
    -- NEW: Authorization check - verify manager manages requester's team
    -- ============================================================
    IF v_user_role = 'support_manager' THEN
        EXECUTE format('
            SELECT EXISTS(
                SELECT 1 FROM %I.teams 
                WHERE id = $1 AND manager_id = $2
            )
        ', v_schema_name)
        INTO v_is_authorized
        USING v_requester_team_id, v_user_id;

        IF NOT v_is_authorized THEN
            RETURN jsonb_build_object(
                'success', false, 
                'error', 'You can only approve extension requests from your own team members'
            );
        END IF;
    END IF;
    -- System admins can approve any request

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
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.manager_approve_extension(UUID, TEXT) TO authenticated;


-- ============================================================
-- FUNCTION 5: manager_reject_extension
-- FIX: Add authorization check - verify manager manages requester's team
-- ============================================================

CREATE OR REPLACE FUNCTION public.manager_reject_extension(
    p_extension_id uuid, 
    p_review_notes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_request RECORD;
    v_requester_user_id UUID;
    v_requester_team_id UUID;
    v_is_authorized BOOLEAN;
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

    -- Get user role and tenant-specific ID
    EXECUTE format('SELECT id, role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_id, v_user_role
    USING auth.uid();

    -- Only managers can reject
    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied. Only managers can reject extensions.');
    END IF;

    -- Get extension request with requester's team
    EXECUTE format('
        SELECT er.id, er.ticket_id, er.extension_type, er.status, er.requested_by,
               req.team_id as requester_team_id
        FROM %I.sla_extension_requests er
        JOIN %I.users req ON er.requested_by = req.id
        WHERE er.id = $1
    ', v_schema_name, v_schema_name)
    INTO v_request
    USING p_extension_id;

    IF v_request.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request not found');
    END IF;

    IF v_request.status != 'pending' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Extension request is not pending. Current status: ' || v_request.status);
    END IF;

    v_requester_user_id := v_request.requested_by;
    v_requester_team_id := v_request.requester_team_id;

    -- ============================================================
    -- NEW: Authorization check - verify manager manages requester's team
    -- ============================================================
    IF v_user_role = 'support_manager' THEN
        EXECUTE format('
            SELECT EXISTS(
                SELECT 1 FROM %I.teams 
                WHERE id = $1 AND manager_id = $2
            )
        ', v_schema_name)
        INTO v_is_authorized
        USING v_requester_team_id, v_user_id;

        IF NOT v_is_authorized THEN
            RETURN jsonb_build_object(
                'success', false, 
                'error', 'You can only reject extension requests from your own team members'
            );
        END IF;
    END IF;
    -- System admins can reject any request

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
$function$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.manager_reject_extension(UUID, TEXT) TO authenticated;


-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '============================================';
    RAISE NOTICE 'SLA EXTENSION TEAM FILTERING COMPLETE';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'Fixed 5 RPC functions:';
    RAISE NOTICE '  ✅ agent_request_sla_extension - notifies only team manager';
    RAISE NOTICE '  ✅ get_extension_requests - filters by managed teams';
    RAISE NOTICE '  ✅ get_pending_extension_count - counts only managed teams';
    RAISE NOTICE '  ✅ manager_approve_extension - authorization check added';
    RAISE NOTICE '  ✅ manager_reject_extension - authorization check added';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'Managers now see only requests from their team members';
    RAISE NOTICE '============================================';
END $$;
