-- =====================================================
-- Fix tickets functions column name inconsistencies
-- =====================================================
-- Migration: 20241203100002_fix_tickets_functions_column_names.sql
-- Purpose: Fix column references to match actual template schema
-- 
-- FULL CONSISTENCY - Schema Column Names:
-- - ticket_priorities.response_time_hours
-- - tickets.subject
-- - tickets.requester_id
-- - users.full_name
-- - ticket_messages.sender_id
-- =====================================================

-- =====================================================
-- 1. FIX CREATE_TICKET FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS create_ticket(UUID, JSONB, UUID);

CREATE OR REPLACE FUNCTION create_ticket(
    p_tenant_id UUID,
    p_ticket_data JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_ticket_id UUID;
    v_subject VARCHAR;
    v_description TEXT;
    v_priority_id UUID;
    v_category_id UUID;
    v_requester_id UUID;
    v_assignee_id UUID;
    v_team_id UUID;
    v_source VARCHAR;
    v_ticket_number VARCHAR;
    v_response_time_hours INTEGER;
    v_result JSONB;
    v_category_exists BOOLEAN;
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

    -- Extract and validate data
    v_subject := TRIM(p_ticket_data->>'subject');
    v_description := p_ticket_data->>'description';
    v_priority_id := (p_ticket_data->>'priority_id')::UUID;
    v_category_id := (p_ticket_data->>'category_id')::UUID;
    v_requester_id := COALESCE((p_ticket_data->>'requester_id')::UUID, p_user_id);
    v_assignee_id := (p_ticket_data->>'assignee_id')::UUID;
    v_team_id := (p_ticket_data->>'team_id')::UUID;
    v_source := COALESCE(p_ticket_data->>'source', 'web');

    -- Validate subject
    IF v_subject IS NULL OR LENGTH(v_subject) < 5 THEN
        RAISE EXCEPTION 'Subject must be at least 5 characters long';
    END IF;

    -- Validate and get priority response_time_hours
    EXECUTE format('SELECT response_time_hours FROM %I.ticket_priorities WHERE id = $1', v_schema_name)
    INTO v_response_time_hours USING v_priority_id;
    
    IF v_response_time_hours IS NULL THEN
        RAISE EXCEPTION 'Invalid priority_id: %', v_priority_id;
    END IF;

    -- Validate category exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.ticket_categories WHERE id = $1 AND is_active = true)', v_schema_name)
    INTO v_category_exists USING v_category_id;
    
    IF NOT v_category_exists THEN
        RAISE EXCEPTION 'Invalid or inactive category_id';
    END IF;

    -- Generate ticket number
    EXECUTE format('
        SELECT ''TKT-'' || LPAD((COALESCE(MAX(ticket_number), 0) + 1)::TEXT, 6, ''0'')
        FROM %I.tickets
    ', v_schema_name) INTO v_ticket_number;

    -- Calculate SLA deadline
    v_ticket_id := gen_random_uuid();

    -- Insert ticket
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, ticket_number, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            sla_deadline, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, ''open'', $5, $6, $7, $8, $9, $10, $11, $12, NOW() + ($13 || '' hours'')::INTERVAL, NOW(), NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_number'', ticket_number,
            ''subject'', subject,
            ''description'', description,
            ''status'', status,
            ''priority_id'', priority_id,
            ''category_id'', category_id,
            ''requester_id'', requester_id,
            ''assignee_id'', assignee_id,
            ''team_id'', team_id,
            ''source'', source,
            ''sla_deadline'', sla_deadline,
            ''created_at'', created_at
        )
    ', v_schema_name)
    INTO v_result
    USING 
        v_ticket_id,
        v_ticket_number,
        v_subject,
        v_description,
        v_priority_id,
        v_category_id,
        v_requester_id,
        v_assignee_id,
        v_team_id,
        v_source,
        COALESCE(p_ticket_data->'tags', '[]'::JSONB),
        COALESCE(p_ticket_data->'metadata', '{}'::JSONB),
        v_response_time_hours;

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
        'CREATE_TICKET',
        'tickets',
        v_ticket_id,
        jsonb_build_object(
            'ticket_number', v_ticket_number,
            'subject', v_subject,
            'requester_id', v_requester_id
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION create_ticket(UUID, JSONB, UUID) TO authenticated;
COMMENT ON FUNCTION create_ticket IS 'Create a new ticket with validation and SLA calculation';


-- =====================================================
-- 2. FIX LIST_TICKETS FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB);

CREATE OR REPLACE FUNCTION list_tickets(
    p_tenant_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    ticket_id UUID,
    ticket_number VARCHAR,
    subject VARCHAR,
    description TEXT,
    status VARCHAR,
    source VARCHAR,
    tags TEXT[],
    metadata JSONB,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    assigned_at TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    sla_deadline TIMESTAMPTZ,
    priority_id UUID,
    priority_name VARCHAR,
    priority_level INTEGER,
    priority_color VARCHAR,
    category_id UUID,
    category_name VARCHAR,
    assignee_id UUID,
    assignee_name VARCHAR,
    assignee_email VARCHAR,
    requester_id UUID,
    requester_name VARCHAR,
    requester_email VARCHAR,
    team_id UUID,
    team_name VARCHAR,
    message_count BIGINT,
    total_count BIGINT
) AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_status TEXT;
    v_priority TEXT;
    v_category TEXT;
    v_assignee UUID;
    v_team UUID;
    v_date_from TIMESTAMPTZ;
    v_date_to TIMESTAMPTZ;
    v_sort_by TEXT;
    v_sort_order TEXT;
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

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_status := p_filters->>'status';
    v_priority := p_filters->>'priority';
    v_category := p_filters->>'category';
    v_assignee := (p_filters->>'assignee')::UUID;
    v_team := (p_filters->>'team')::UUID;
    v_date_from := (p_filters->>'dateFrom')::TIMESTAMPTZ;
    v_date_to := (p_filters->>'dateTo')::TIMESTAMPTZ;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with role-based filtering
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id as ticket_id,
            t.ticket_number::VARCHAR,
            t.subject,
            t.description,
            t.status::VARCHAR,
            t.source::VARCHAR,
            t.tags,
            t.metadata,
            t.created_at,
            t.updated_at,
            NULL::TIMESTAMPTZ as assigned_at,
            t.first_response_at,
            t.resolved_at,
            t.closed_at,
            t.sla_deadline,
            t.priority_id,
            p.name::VARCHAR as priority_name,
            p.level as priority_level,
            p.color::VARCHAR as priority_color,
            t.category_id,
            c.name::VARCHAR as category_name,
            t.assignee_id,
            a.full_name::VARCHAR as assignee_name,
            a.email::VARCHAR as assignee_email,
            t.requester_id,
            cu.full_name::VARCHAR as requester_name,
            cu.email::VARCHAR as requester_email,
            t.team_id,
            tm.name::VARCHAR as team_name,
            COALESCE(msg_count.count, 0)::BIGINT as message_count,
            COUNT(*) OVER()::BIGINT as total_count
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users cu ON t.requester_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        LEFT JOIN (
            SELECT ticket_id, COUNT(*) as count
            FROM %I.ticket_messages
            GROUP BY ticket_id
        ) msg_count ON t.id = msg_count.ticket_id
        WHERE ($1 IS NULL OR t.subject ILIKE $1 OR t.description ILIKE $1 OR t.ticket_number::TEXT ILIKE $1)
          AND ($2 IS NULL OR t.status = $2)
          AND ($3 IS NULL OR p.id::TEXT = $3)
          AND ($4 IS NULL OR c.id::TEXT = $4)
          AND ($5 IS NULL OR t.assignee_id = $5)
          AND ($6 IS NULL OR t.team_id = $6)
          AND ($7 IS NULL OR t.created_at >= $7)
          AND ($8 IS NULL OR t.created_at <= $8)
          AND (
            -- Role-based filtering
            $9 = ''system_admin'' OR
            $9 = ''support_manager'' OR
            ($9 = ''support_agent'' AND (t.assignee_id = $10 OR t.team_id IN (SELECT team_id FROM %I.users WHERE id = $10))) OR
            ($9 = ''customer'' AND t.requester_id = $10)
          )
        ORDER BY 
            CASE WHEN $12 = ''asc'' THEN
                CASE $11
                    WHEN ''created_at'' THEN t.created_at
                    WHEN ''updated_at'' THEN t.updated_at
                    WHEN ''priority'' THEN NULL
                END
            END ASC,
            CASE WHEN $12 = ''desc'' THEN
                CASE $11
                    WHEN ''created_at'' THEN t.created_at
                    WHEN ''updated_at'' THEN t.updated_at
                    WHEN ''priority'' THEN NULL
                END
            END DESC,
            CASE WHEN $11 = ''priority'' AND $12 = ''desc'' THEN p.level END DESC,
            CASE WHEN $11 = ''priority'' AND $12 = ''asc'' THEN p.level END ASC
        LIMIT $13 OFFSET $14
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    USING 
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_status,
        v_priority,
        v_category,
        v_assignee,
        v_team,
        v_date_from,
        v_date_to,
        p_user_role,
        p_user_id,
        v_sort_by,
        v_sort_order,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB) TO authenticated;
COMMENT ON FUNCTION list_tickets IS 'List tickets with role-based filtering and pagination';


-- =====================================================
-- 3. FIX GET_TICKET FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS get_ticket(UUID, UUID, UUID, VARCHAR);

CREATE OR REPLACE FUNCTION get_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_requester_id UUID;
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

    -- Get ticket with full details
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', t.id,
            ''ticket_number'', t.ticket_number,
            ''subject'', t.subject,
            ''description'', t.description,
            ''status'', t.status,
            ''source'', t.source,
            ''tags'', t.tags,
            ''metadata'', t.metadata,
            ''created_at'', t.created_at,
            ''updated_at'', t.updated_at,
            ''first_response_at'', t.first_response_at,
            ''resolved_at'', t.resolved_at,
            ''closed_at'', t.closed_at,
            ''sla_deadline'', t.sla_deadline,
            ''priority'', jsonb_build_object(
                ''id'', p.id,
                ''name'', p.name,
                ''level'', p.level,
                ''color'', p.color,
                ''response_time_hours'', p.response_time_hours
            ),
            ''category'', jsonb_build_object(
                ''id'', c.id,
                ''name'', c.name,
                ''description'', c.description
            ),
            ''assignee'', CASE WHEN t.assignee_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', a.id,
                    ''full_name'', a.full_name,
                    ''email'', a.email,
                    ''avatar_url'', a.avatar_url
                )
                ELSE NULL
            END,
            ''requester'', jsonb_build_object(
                ''id'', cu.id,
                ''full_name'', cu.full_name,
                ''email'', cu.email,
                ''avatar_url'', cu.avatar_url
            ),
            ''team'', CASE WHEN t.team_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', tm.id,
                    ''name'', tm.name
                )
                ELSE NULL
            END
        )
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users cu ON t.requester_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_ticket_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    -- Check permissions
    v_requester_id := (v_result->'requester'->>'id')::UUID;
    IF p_user_role = 'customer' AND v_requester_id != p_user_id THEN
        RAISE EXCEPTION 'Access denied: Not your ticket';
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_ticket(UUID, UUID, UUID, VARCHAR) TO authenticated;
COMMENT ON FUNCTION get_ticket IS 'Get single ticket with full details and permission check';


-- =====================================================
-- 4. FIX UPDATE_TICKET FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS update_ticket(UUID, UUID, JSONB, UUID);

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
    v_new_status := COALESCE(p_updates->>'status', v_old_status);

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
            tags = COALESCE($1->''tags'', tags),
            metadata = COALESCE($1->''metadata'', metadata),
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

GRANT EXECUTE ON FUNCTION update_ticket(UUID, UUID, JSONB, UUID) TO authenticated;
COMMENT ON FUNCTION update_ticket IS 'Update ticket with audit logging and status tracking';


-- =====================================================
-- 5. FIX ADD_TICKET_MESSAGE FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS add_ticket_message(UUID, UUID, JSONB, UUID);

CREATE OR REPLACE FUNCTION add_ticket_message(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_message_data JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_message_id UUID;
    v_content TEXT;
    v_is_internal BOOLEAN;
    v_result JSONB;
    v_first_response TIMESTAMPTZ;
    v_ticket_exists BOOLEAN;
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

    -- Validate ticket exists
    EXECUTE format('SELECT first_response_at, true FROM %I.tickets WHERE id = $1', v_schema_name)
    INTO v_first_response, v_ticket_exists USING p_ticket_id;

    IF NOT COALESCE(v_ticket_exists, false) THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    -- Extract data
    v_content := TRIM(p_message_data->>'content');
    v_is_internal := COALESCE((p_message_data->>'is_internal')::BOOLEAN, false);

    IF v_content IS NULL OR LENGTH(v_content) < 1 THEN
        RAISE EXCEPTION 'Message content is required';
    END IF;

    v_message_id := gen_random_uuid();

    -- Insert message
    EXECUTE format('
        INSERT INTO %I.ticket_messages (
            id, ticket_id, sender_id, content, is_internal, created_at
        )
        VALUES ($1, $2, $3, $4, $5, NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_id'', ticket_id,
            ''sender_id'', sender_id,
            ''content'', content,
            ''is_internal'', is_internal,
            ''created_at'', created_at
        )
    ', v_schema_name)
    INTO v_result
    USING v_message_id, p_ticket_id, p_user_id, v_content, v_is_internal;

    -- Update first_response_at if this is the first response
    IF v_first_response IS NULL THEN
        EXECUTE format('
            UPDATE %I.tickets 
            SET first_response_at = NOW(), updated_at = NOW()
            WHERE id = $1
        ', v_schema_name) USING p_ticket_id;
    ELSE
        -- Just update the ticket's updated_at
        EXECUTE format('
            UPDATE %I.tickets SET updated_at = NOW() WHERE id = $1
        ', v_schema_name) USING p_ticket_id;
    END IF;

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
        'ADD_TICKET_MESSAGE',
        'ticket_messages',
        v_message_id,
        jsonb_build_object(
            'ticket_id', p_ticket_id,
            'is_internal', v_is_internal
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION add_ticket_message(UUID, UUID, JSONB, UUID) TO authenticated;
COMMENT ON FUNCTION add_ticket_message IS 'Add message/comment to ticket';


-- =====================================================
-- 6. FIX GET_TICKET_MESSAGES FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS get_ticket_messages(UUID, UUID, VARCHAR, BOOLEAN);

CREATE OR REPLACE FUNCTION get_ticket_messages(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_role VARCHAR,
    p_include_internal BOOLEAN DEFAULT false
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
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

    -- Get messages
    EXECUTE format('
        SELECT jsonb_agg(
            jsonb_build_object(
                ''id'', m.id,
                ''ticket_id'', m.ticket_id,
                ''sender_id'', m.sender_id,
                ''content'', m.content,
                ''is_internal'', m.is_internal,
                ''created_at'', m.created_at,
                ''sender'', jsonb_build_object(
                    ''id'', u.id,
                    ''full_name'', u.full_name,
                    ''email'', u.email,
                    ''avatar_url'', u.avatar_url,
                    ''role'', u.role
                )
            )
            ORDER BY m.created_at ASC
        )
        FROM %I.ticket_messages m
        INNER JOIN %I.users u ON m.sender_id = u.id
        WHERE m.ticket_id = $1
          AND ($2 = true OR m.is_internal = false OR $3 IN (''system_admin'', ''support_manager'', ''support_agent''))
    ', v_schema_name, v_schema_name)
    INTO v_result
    USING p_ticket_id, p_include_internal, p_user_role;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN COALESCE(v_result, '[]'::JSONB);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_ticket_messages(UUID, UUID, VARCHAR, BOOLEAN) TO authenticated;
COMMENT ON FUNCTION get_ticket_messages IS 'Get all messages for a ticket with internal filtering';


-- =====================================================
-- 7. FIX CUSTOMER STATS FUNCTION
-- =====================================================
DROP FUNCTION IF EXISTS get_customer_ticket_stats(UUID, UUID);

CREATE OR REPLACE FUNCTION get_customer_ticket_stats(
    p_tenant_id UUID,
    p_customer_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN '{}'::JSONB;
    END IF;

    -- Get customer stats (use requester_id)
    EXECUTE format('
        SELECT jsonb_build_object(
            ''total'', COUNT(*),
            ''open'', COUNT(*) FILTER (WHERE status = ''open''),
            ''in_progress'', COUNT(*) FILTER (WHERE status = ''in_progress''),
            ''pending'', COUNT(*) FILTER (WHERE status = ''pending''),
            ''resolved'', COUNT(*) FILTER (WHERE status = ''resolved''),
            ''closed'', COUNT(*) FILTER (WHERE status = ''closed'')
        )
        FROM %I.tickets
        WHERE requester_id = $1
    ', v_schema_name)
    INTO v_result
    USING p_customer_id;

    RETURN COALESCE(v_result, '{}'::JSONB);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_customer_ticket_stats(UUID, UUID) TO authenticated;
COMMENT ON FUNCTION get_customer_ticket_stats IS 'Get ticket statistics for a customer';


-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'Tickets functions fixed for FULL CONSISTENCY with schema:';
    RAISE NOTICE '  - ticket_priorities.response_time_hours';
    RAISE NOTICE '  - tickets.subject';
    RAISE NOTICE '  - tickets.requester_id';
    RAISE NOTICE '  - users.full_name';
    RAISE NOTICE '  - ticket_messages.sender_id';
END $$;
