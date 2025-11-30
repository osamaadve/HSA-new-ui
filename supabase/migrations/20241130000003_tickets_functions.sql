-- =====================================================
-- Tickets Management Functions
-- =====================================================
-- Migration: 20241130000003_tickets_functions.sql
-- Purpose: Create database functions for tickets CRUD operations
-- Dependencies: template schema (tickets, ticket_messages, ticket_priorities, ticket_categories)
-- =====================================================

-- =====================================================
-- 1. LIST TICKETS
-- =====================================================
-- List tickets with role-based filtering and pagination
CREATE OR REPLACE FUNCTION list_tickets(
    p_tenant_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    id UUID,
    ticket_number VARCHAR,
    title VARCHAR,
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
    customer_id UUID,
    customer_name VARCHAR,
    customer_email VARCHAR,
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
            t.id,
            t.ticket_number,
            t.title,
            t.description,
            t.status,
            t.source,
            t.tags,
            t.metadata,
            t.created_at,
            t.updated_at,
            t.assigned_at,
            t.first_response_at,
            t.resolved_at,
            t.closed_at,
            t.sla_deadline,
            t.priority_id,
            p.name as priority_name,
            p.level as priority_level,
            p.color as priority_color,
            t.category_id,
            c.name as category_name,
            t.assignee_id,
            a.name as assignee_name,
            a.email as assignee_email,
            t.customer_id,
            cu.name as customer_name,
            cu.email as customer_email,
            t.team_id,
            tm.name as team_name,
            COALESCE(msg_count.count, 0) as message_count,
            COUNT(*) OVER() as total_count
        FROM %I.tickets t
        INNER JOIN %I.ticket_priorities p ON t.priority_id = p.id
        INNER JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users cu ON t.customer_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        LEFT JOIN (
            SELECT ticket_id, COUNT(*) as count
            FROM %I.ticket_messages
            GROUP BY ticket_id
        ) msg_count ON t.id = msg_count.ticket_id
        WHERE ($1 IS NULL OR t.title ILIKE $1 OR t.description ILIKE $1 OR t.ticket_number ILIKE $1)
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
            ($9 = ''customer'' AND t.customer_id = $10)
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
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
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

-- =====================================================
-- 2. CREATE TICKET
-- =====================================================
-- Create a new ticket with validation
CREATE OR REPLACE FUNCTION create_ticket(
    p_tenant_id UUID,
    p_ticket_data JSONB,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_ticket_id UUID;
    v_title VARCHAR;
    v_description TEXT;
    v_priority_id UUID;
    v_category_id UUID;
    v_customer_id UUID;
    v_assignee_id UUID;
    v_team_id UUID;
    v_source VARCHAR;
    v_ticket_number VARCHAR;
    v_sla_hours INTEGER;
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

    -- Extract and validate data
    v_title := TRIM(p_ticket_data->>'title');
    v_description := p_ticket_data->>'description';
    v_priority_id := (p_ticket_data->>'priority_id')::UUID;
    v_category_id := (p_ticket_data->>'category_id')::UUID;
    v_customer_id := COALESCE((p_ticket_data->>'customer_id')::UUID, p_user_id);
    v_assignee_id := (p_ticket_data->>'assignee_id')::UUID;
    v_team_id := (p_ticket_data->>'team_id')::UUID;
    v_source := COALESCE(p_ticket_data->>'source', 'web');

    -- Validate title
    IF v_title IS NULL OR LENGTH(v_title) < 5 THEN
        RAISE EXCEPTION 'Title must be at least 5 characters long';
    END IF;

    -- Validate priority exists
    EXECUTE format('SELECT sla_hours FROM %I.ticket_priorities WHERE id = $1', v_schema_name)
    INTO v_sla_hours USING v_priority_id;
    
    IF v_sla_hours IS NULL THEN
        RAISE EXCEPTION 'Invalid priority_id: %', v_priority_id;
    END IF;

    -- Validate category exists
    EXECUTE format('SELECT 1 FROM %I.ticket_categories WHERE id = $1 AND is_active = true', v_schema_name)
    INTO v_category_id USING v_category_id;
    
    IF v_category_id IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive category_id';
    END IF;

    -- Generate ticket number
    EXECUTE format('
        SELECT ''TKT-'' || LPAD(COALESCE(MAX(SUBSTRING(ticket_number FROM 5)::INTEGER), 0) + 1::TEXT, 6, ''0'')
        FROM %I.tickets
    ', v_schema_name) INTO v_ticket_number;

    -- Calculate SLA deadline
    v_ticket_id := gen_random_uuid();

    -- Insert ticket
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, ticket_number, title, description, status, priority_id, category_id,
            customer_id, assignee_id, team_id, source, tags, metadata,
            sla_deadline, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, ''open'', $5, $6, $7, $8, $9, $10, $11, $12, NOW() + ($13 || '' hours'')::INTERVAL, NOW(), NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_number'', ticket_number,
            ''title'', title,
            ''description'', description,
            ''status'', status,
            ''priority_id'', priority_id,
            ''category_id'', category_id,
            ''customer_id'', customer_id,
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
        v_title,
        v_description,
        v_priority_id,
        v_category_id,
        v_customer_id,
        v_assignee_id,
        v_team_id,
        v_source,
        COALESCE(p_ticket_data->'tags', '[]'::JSONB),
        COALESCE(p_ticket_data->'metadata', '{}'::JSONB),
        v_sla_hours;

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
            'title', v_title,
            'customer_id', v_customer_id
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. GET TICKET
-- =====================================================
-- Get single ticket with full details
CREATE OR REPLACE FUNCTION get_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_customer_id UUID;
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
            ''title'', t.title,
            ''description'', t.description,
            ''status'', t.status,
            ''source'', t.source,
            ''tags'', t.tags,
            ''metadata'', t.metadata,
            ''created_at'', t.created_at,
            ''updated_at'', t.updated_at,
            ''assigned_at'', t.assigned_at,
            ''first_response_at'', t.first_response_at,
            ''resolved_at'', t.resolved_at,
            ''closed_at'', t.closed_at,
            ''sla_deadline'', t.sla_deadline,
            ''priority'', jsonb_build_object(
                ''id'', p.id,
                ''name'', p.name,
                ''level'', p.level,
                ''color'', p.color,
                ''sla_hours'', p.sla_hours
            ),
            ''category'', jsonb_build_object(
                ''id'', c.id,
                ''name'', c.name,
                ''description'', c.description,
                ''color'', c.color
            ),
            ''assignee'', CASE WHEN t.assignee_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', a.id,
                    ''name'', a.name,
                    ''email'', a.email,
                    ''avatar_url'', a.avatar_url
                )
                ELSE NULL
            END,
            ''customer'', jsonb_build_object(
                ''id'', cu.id,
                ''name'', cu.name,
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
        INNER JOIN %I.ticket_priorities p ON t.priority_id = p.id
        INNER JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        INNER JOIN %I.users cu ON t.customer_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_ticket_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    -- Check permissions
    v_customer_id := (v_result->>'customer'->'id')::UUID;
    IF p_user_role = 'customer' AND v_customer_id != p_user_id THEN
        RAISE EXCEPTION 'Access denied: Not your ticket';
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. UPDATE TICKET
-- =====================================================
-- Update ticket with validation and audit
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
            ''title'', title,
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
            title = COALESCE($1->>''title'', title),
            description = COALESCE($1->>''description'', description),
            status = COALESCE($1->>''status'', status),
            priority_id = COALESCE(($1->>''priority_id'')::UUID, priority_id),
            category_id = COALESCE(($1->>''category_id'')::UUID, category_id),
            assignee_id = COALESCE(($1->>''assignee_id'')::UUID, assignee_id),
            team_id = COALESCE(($1->>''team_id'')::UUID, team_id),
            tags = COALESCE($1->''tags'', tags),
            metadata = COALESCE($1->''metadata'', metadata),
            assigned_at = CASE 
                WHEN $1->>''assignee_id'' IS NOT NULL AND assignee_id IS NULL THEN NOW()
                ELSE assigned_at
            END,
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
            ''title'', title,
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

-- =====================================================
-- 5. DELETE TICKET (Soft Delete)
-- =====================================================
-- Mark ticket as closed/deleted
CREATE OR REPLACE FUNCTION delete_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_ticket_number VARCHAR;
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

    -- Get ticket number
    EXECUTE format('SELECT ticket_number FROM %I.tickets WHERE id = $1', v_schema_name)
    INTO v_ticket_number USING p_ticket_id;

    IF v_ticket_number IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    -- Soft delete (mark as closed)
    EXECUTE format('
        UPDATE %I.tickets 
        SET status = ''closed'', closed_at = NOW(), updated_at = NOW()
        WHERE id = $1
    ', v_schema_name) USING p_ticket_id;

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
        'DELETE_TICKET',
        'tickets',
        p_ticket_id,
        jsonb_build_object('ticket_number', v_ticket_number)
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Ticket closed successfully',
        'ticket_id', p_ticket_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. ASSIGN TICKET
-- =====================================================
-- Assign ticket to user/team
CREATE OR REPLACE FUNCTION assign_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_assignee_id UUID,
    p_team_id UUID,
    p_user_id UUID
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

    -- Update assignment
    EXECUTE format('
        UPDATE %I.tickets
        SET 
            assignee_id = $1,
            team_id = $2,
            assigned_at = CASE WHEN assignee_id IS NULL THEN NOW() ELSE assigned_at END,
            updated_at = NOW()
        WHERE id = $3
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_number'', ticket_number,
            ''assignee_id'', assignee_id,
            ''team_id'', team_id,
            ''assigned_at'', assigned_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_assignee_id, p_team_id, p_ticket_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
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
        'ASSIGN_TICKET',
        'tickets',
        p_ticket_id,
        jsonb_build_object(
            'assignee_id', p_assignee_id,
            'team_id', p_team_id
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 7. ADD TICKET MESSAGE
-- =====================================================
-- Add message/comment to ticket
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
    EXECUTE format('SELECT first_response_at FROM %I.tickets WHERE id = $1', v_schema_name)
    INTO v_first_response USING p_ticket_id;

    IF v_first_response IS NULL AND NOT FOUND THEN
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
            id, ticket_id, user_id, content, is_internal, created_at
        )
        VALUES ($1, $2, $3, $4, $5, NOW())
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_id'', ticket_id,
            ''user_id'', user_id,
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

-- =====================================================
-- 8. GET TICKET MESSAGES
-- =====================================================
-- Get all messages for a ticket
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
                ''content'', m.content,
                ''is_internal'', m.is_internal,
                ''created_at'', m.created_at,
                ''user'', jsonb_build_object(
                    ''id'', u.id,
                    ''name'', u.name,
                    ''email'', u.email,
                    ''avatar_url'', u.avatar_url,
                    ''role'', u.role
                )
            )
            ORDER BY m.created_at ASC
        )
        FROM %I.ticket_messages m
        INNER JOIN %I.users u ON m.user_id = u.id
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

-- =====================================================
-- Grant execute permissions
-- =====================================================
GRANT EXECUTE ON FUNCTION list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION create_ticket(UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_ticket(UUID, UUID, UUID, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION update_ticket(UUID, UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_ticket(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION assign_ticket(UUID, UUID, UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION add_ticket_message(UUID, UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_ticket_messages(UUID, UUID, VARCHAR, BOOLEAN) TO authenticated;

-- =====================================================
-- Comments for documentation
-- =====================================================
COMMENT ON FUNCTION list_tickets IS 'List tickets with role-based filtering and pagination';
COMMENT ON FUNCTION create_ticket IS 'Create a new ticket with validation and SLA calculation';
COMMENT ON FUNCTION get_ticket IS 'Get single ticket with full details and permission check';
COMMENT ON FUNCTION update_ticket IS 'Update ticket with audit logging and status tracking';
COMMENT ON FUNCTION delete_ticket IS 'Soft delete ticket (mark as closed)';
COMMENT ON FUNCTION assign_ticket IS 'Assign ticket to user and/or team';
COMMENT ON FUNCTION add_ticket_message IS 'Add message/comment to ticket';
COMMENT ON FUNCTION get_ticket_messages IS 'Get all messages for a ticket with internal filtering';
