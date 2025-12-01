-- =====================================================
-- ADMIN CROSS-SCHEMA TICKET MANAGEMENT FUNCTIONS
-- =====================================================
-- Allow system admins to manage tickets in tenant schemas
-- Phase 1.3: Ticket CRUD operations
-- =====================================================

-- =====================================================
-- Function: admin_get_tenant_tickets
-- Description: Get all tickets from a tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_tickets(
    tenant_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0,
    search_param TEXT DEFAULT NULL,
    status_filter TEXT DEFAULT NULL,
    priority_filter UUID DEFAULT NULL,
    category_filter UUID DEFAULT NULL,
    assignee_filter UUID DEFAULT NULL,
    team_filter UUID DEFAULT NULL,
    source_filter TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    where_clauses TEXT[] := ARRAY[]::TEXT[];
    where_clause TEXT := '';
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    -- Build WHERE clause dynamically
    IF search_param IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('(subject ILIKE %L OR description ILIKE %L OR ticket_number::TEXT ILIKE %L)', 
                '%' || search_param || '%', 
                '%' || search_param || '%',
                '%' || search_param || '%')
        );
    END IF;
    
    IF status_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('status = %L', status_filter)
        );
    END IF;
    
    IF priority_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('priority_id = %L', priority_filter)
        );
    END IF;
    
    IF category_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('category_id = %L', category_filter)
        );
    END IF;
    
    IF assignee_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('assignee_id = %L', assignee_filter)
        );
    END IF;
    
    IF team_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('team_id = %L', team_filter)
        );
    END IF;
    
    IF source_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses, 
            FORMAT('source = %L', source_filter)
        );
    END IF;
    
    IF array_length(where_clauses, 1) > 0 THEN
        where_clause := 'WHERE ' || array_to_string(where_clauses, ' AND ');
    END IF;
    
    -- Dynamic query to tenant's schema
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''tickets'', COALESCE((
                SELECT JSON_AGG(row_to_json(t))
                FROM (
                    SELECT 
                        tickets.id,
                        tickets.ticket_number,
                        tickets.subject,
                        tickets.description,
                        tickets.status,
                        tickets.priority_id,
                        tickets.category_id,
                        tickets.requester_id,
                        tickets.assignee_id,
                        tickets.team_id,
                        tickets.source,
                        tickets.tags,
                        tickets.metadata,
                        tickets.due_date,
                        tickets.first_response_at,
                        tickets.resolved_at,
                        tickets.closed_at,
                        tickets.sla_deadline,
                        tickets.created_at,
                        tickets.updated_at,
                        (SELECT name FROM %I.ticket_priorities WHERE id = tickets.priority_id) as priority_name,
                        (SELECT name FROM %I.ticket_categories WHERE id = tickets.category_id) as category_name,
                        (SELECT full_name FROM %I.users WHERE id = tickets.requester_id) as requester_name,
                        (SELECT email FROM %I.users WHERE id = tickets.requester_id) as requester_email,
                        (SELECT full_name FROM %I.users WHERE id = tickets.assignee_id) as assignee_name,
                        (SELECT email FROM %I.users WHERE id = tickets.assignee_id) as assignee_email,
                        (SELECT name FROM %I.teams WHERE id = tickets.team_id) as team_name,
                        (SELECT COUNT(*) FROM %I.ticket_messages WHERE ticket_id = tickets.id) as message_count,
                        (SELECT COUNT(*) FROM %I.attachments WHERE ticket_id = tickets.id) as attachment_count
                    FROM %I.tickets
                    %s
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                ) t
            ), ''[]''::json),
            ''total'', (SELECT COUNT(*) FROM %I.tickets %s),
            ''page'', %s,
            ''limit'', %s
        )',
        schema_name_var, schema_name_var, schema_name_var, schema_name_var,
        schema_name_var, schema_name_var, schema_name_var, schema_name_var,
        schema_name_var, schema_name_var,
        where_clause,
        limit_param,
        offset_param,
        schema_name_var,
        where_clause,
        (offset_param / limit_param) + 1,
        limit_param
    );
    
    EXECUTE query INTO result;
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to query tenant tickets: ' || SQLERRM
        );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_tickets TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_tickets IS 'System admin: Get tickets from tenant isolated schema with extensive filtering';

-- =====================================================
-- Function: admin_get_tenant_ticket_by_id
-- Description: Get single ticket details from tenant schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_ticket_by_id(
    tenant_id_param UUID,
    ticket_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''ticket'', row_to_json(t.*)
        )
        FROM (
            SELECT 
                tickets.*,
                (SELECT row_to_json(p) FROM (SELECT * FROM %I.ticket_priorities WHERE id = tickets.priority_id) p) as priority,
                (SELECT row_to_json(c) FROM (SELECT * FROM %I.ticket_categories WHERE id = tickets.category_id) c) as category,
                (SELECT row_to_json(r) FROM (SELECT id, email, full_name, role FROM %I.users WHERE id = tickets.requester_id) r) as requester,
                (SELECT row_to_json(a) FROM (SELECT id, email, full_name, role FROM %I.users WHERE id = tickets.assignee_id) a) as assignee,
                (SELECT row_to_json(tm) FROM (SELECT id, name FROM %I.teams WHERE id = tickets.team_id) tm) as team,
                (SELECT JSON_AGG(row_to_json(m)) FROM (
                    SELECT 
                        messages.id,
                        messages.content,
                        messages.is_internal,
                        messages.created_at,
                        (SELECT row_to_json(s) FROM (SELECT id, email, full_name FROM %I.users WHERE id = messages.sender_id) s) as sender
                    FROM %I.ticket_messages messages
                    WHERE messages.ticket_id = tickets.id
                    ORDER BY messages.created_at ASC
                ) m) as messages,
                (SELECT JSON_AGG(row_to_json(att)) FROM (
                    SELECT * FROM %I.attachments WHERE ticket_id = tickets.id ORDER BY created_at DESC
                ) att) as attachments
            FROM %I.tickets
            WHERE tickets.id = %L
        ) t',
        schema_name_var, schema_name_var, schema_name_var, schema_name_var,
        schema_name_var, schema_name_var, schema_name_var, schema_name_var,
        schema_name_var, ticket_id_param
    );
    
    EXECUTE query INTO result;
    
    IF result IS NULL OR result->>'success' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Ticket not found');
    END IF;
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_ticket_by_id TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_ticket_by_id IS 'System admin: Get single ticket with full details including messages and attachments';

-- =====================================================
-- Function: admin_create_tenant_ticket
-- Description: Create a new ticket in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_create_tenant_ticket(
    tenant_id_param UUID,
    ticket_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_ticket_id UUID;
BEGIN
    -- Get schema name
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF ticket_data->>'subject' IS NULL OR ticket_data->>'subject' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Subject is required');
    END IF;
    
    IF ticket_data->>'requester_id' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Requester is required');
    END IF;
    
    -- Generate new ticket ID
    new_ticket_id := gen_random_uuid();
    
    -- Insert into tenant schema
    query := FORMAT('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            due_date, sla_deadline
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(tickets.*)',
        schema_name_var,
        new_ticket_id,
        ticket_data->>'subject',
        COALESCE(ticket_data->>'description', ''),
        COALESCE(ticket_data->>'status', 'open'),
        (ticket_data->>'priority_id')::UUID,
        (ticket_data->>'category_id')::UUID,
        (ticket_data->>'requester_id')::UUID,
        (ticket_data->>'assignee_id')::UUID,
        (ticket_data->>'team_id')::UUID,
        COALESCE(ticket_data->>'source', 'web'),
        COALESCE((ticket_data->'tags')::TEXT[], ARRAY[]::TEXT[]),
        COALESCE((ticket_data->'metadata')::JSONB, '{}'::JSONB),
        (ticket_data->>'due_date')::TIMESTAMPTZ,
        (ticket_data->>'sla_deadline')::TIMESTAMPTZ
    );
    
    EXECUTE query INTO result;
    
    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), 
        tenant_id_param, 
        'admin_create_tenant_ticket',
        schema_name_var || '.tickets', 
        new_ticket_id,
        JSON_BUILD_OBJECT(
            'created_ticket', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'ticket', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create ticket: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_ticket TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_ticket IS 'System admin: Create ticket in tenant isolated schema';

-- =====================================================
-- Function: admin_update_tenant_ticket
-- Description: Update ticket in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_ticket(
    tenant_id_param UUID,
    ticket_id_param UUID,
    ticket_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    old_data JSON;
    set_clauses TEXT[] := ARRAY[]::TEXT[];
    set_clause TEXT;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get old data for audit
    query := FORMAT('SELECT row_to_json(tickets.*) FROM %I.tickets WHERE id = %L',
        schema_name_var, ticket_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Ticket not found');
    END IF;
    
    -- Build SET clause dynamically (only update provided fields)
    IF ticket_data ? 'subject' THEN
        set_clauses := array_append(set_clauses, FORMAT('subject = %L', ticket_data->>'subject'));
    END IF;
    
    IF ticket_data ? 'description' THEN
        set_clauses := array_append(set_clauses, FORMAT('description = %L', ticket_data->>'description'));
    END IF;
    
    IF ticket_data ? 'status' THEN
        set_clauses := array_append(set_clauses, FORMAT('status = %L', ticket_data->>'status'));
        -- Auto-set timestamps based on status changes
        IF ticket_data->>'status' = 'resolved' THEN
            set_clauses := array_append(set_clauses, 'resolved_at = NOW()');
        ELSIF ticket_data->>'status' = 'closed' THEN
            set_clauses := array_append(set_clauses, 'closed_at = NOW()');
        END IF;
    END IF;
    
    IF ticket_data ? 'priority_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('priority_id = %L::UUID', ticket_data->>'priority_id'));
    END IF;
    
    IF ticket_data ? 'category_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('category_id = %L::UUID', ticket_data->>'category_id'));
    END IF;
    
    IF ticket_data ? 'assignee_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('assignee_id = %L::UUID', ticket_data->>'assignee_id'));
        -- Set first response time if this is first assignment
        IF old_data->>'assignee_id' IS NULL THEN
            set_clauses := array_append(set_clauses, 'first_response_at = NOW()');
        END IF;
    END IF;
    
    IF ticket_data ? 'team_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('team_id = %L::UUID', ticket_data->>'team_id'));
    END IF;
    
    IF ticket_data ? 'tags' THEN
        set_clauses := array_append(set_clauses, FORMAT('tags = %L::TEXT[]', (ticket_data->'tags')::TEXT[]));
    END IF;
    
    IF ticket_data ? 'metadata' THEN
        set_clauses := array_append(set_clauses, FORMAT('metadata = %L::JSONB', ticket_data->>'metadata'));
    END IF;
    
    IF ticket_data ? 'due_date' THEN
        set_clauses := array_append(set_clauses, FORMAT('due_date = %L::TIMESTAMPTZ', ticket_data->>'due_date'));
    END IF;
    
    IF ticket_data ? 'sla_deadline' THEN
        set_clauses := array_append(set_clauses, FORMAT('sla_deadline = %L::TIMESTAMPTZ', ticket_data->>'sla_deadline'));
    END IF;
    
    -- Always update updated_at
    set_clauses := array_append(set_clauses, 'updated_at = NOW()');
    
    IF array_length(set_clauses, 1) = 1 THEN -- Only updated_at
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;
    
    set_clause := array_to_string(set_clauses, ', ');
    
    -- Update ticket
    query := FORMAT('
        UPDATE %I.tickets SET %s
        WHERE id = %L
        RETURNING row_to_json(tickets.*)',
        schema_name_var,
        set_clause,
        ticket_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_ticket',
        schema_name_var || '.tickets', ticket_id_param,
        JSON_BUILD_OBJECT(
            'old', old_data, 
            'new', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'ticket', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update ticket: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_update_tenant_ticket TO authenticated;
COMMENT ON FUNCTION admin_update_tenant_ticket IS 'System admin: Update ticket in tenant isolated schema with auto timestamps';

-- =====================================================
-- Function: admin_delete_tenant_ticket  
-- Description: Delete ticket from tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_delete_tenant_ticket(
    tenant_id_param UUID,
    ticket_id_param UUID,
    hard_delete BOOLEAN DEFAULT false
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    query TEXT;
    old_data JSON;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get data for audit before deletion
    query := FORMAT('SELECT row_to_json(tickets.*) FROM %I.tickets WHERE id = %L',
        schema_name_var, ticket_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Ticket not found');
    END IF;
    
    IF hard_delete THEN
        -- Hard delete (permanent) - cascades to messages and attachments
        query := FORMAT('DELETE FROM %I.tickets WHERE id = %L', 
            schema_name_var, ticket_id_param);
        EXECUTE query;
        
        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_hard_delete_tenant_ticket',
            schema_name_var || '.tickets', ticket_id_param,
            JSON_BUILD_OBJECT(
                'deleted_ticket', old_data,
                'hard_delete', true,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Ticket permanently deleted');
    ELSE
        -- Soft delete (set status to closed)
        query := FORMAT('
            UPDATE %I.tickets 
            SET status = ''closed'', closed_at = NOW(), updated_at = NOW()
            WHERE id = %L',
            schema_name_var, ticket_id_param
        );
        EXECUTE query;
        
        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_soft_delete_tenant_ticket',
            schema_name_var || '.tickets', ticket_id_param,
            JSON_BUILD_OBJECT(
                'closed_ticket', old_data,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
        
        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Ticket closed');
    END IF;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete ticket: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_tenant_ticket TO authenticated;
COMMENT ON FUNCTION admin_delete_tenant_ticket IS 'System admin: Soft or hard delete ticket in tenant isolated schema';
