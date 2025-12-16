-- =====================================================
-- Fix ticket_number SERIAL handling
-- =====================================================
-- Migration: 20241203100003_fix_ticket_number_serial.sql
-- Purpose: Fix create_ticket to let SERIAL auto-generate ticket_number
-- The ticket_number column is SERIAL (integer), not VARCHAR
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
    v_response_time_hours INTEGER;
    v_result JSONB;
    v_category_exists BOOLEAN;
    v_ticket_number INTEGER;
    v_user_exists BOOLEAN;
    v_auth_user_email VARCHAR;
    v_auth_user_name VARCHAR;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO v_schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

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

    -- Auto-sync requester to tenant users table if not exists
    -- Use auth_user_id AS the id for consistency (same ID in auth.users and tenant.users)
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.users WHERE id = $1)', v_schema_name)
    INTO v_user_exists USING v_requester_id;

    IF NOT v_user_exists THEN
        -- Get user info from auth.users
        SELECT email, COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', email)
        INTO v_auth_user_email, v_auth_user_name
        FROM auth.users WHERE id = v_requester_id;

        IF v_auth_user_email IS NOT NULL THEN
            -- Create user in tenant schema using auth_user_id as the id (CONSISTENCY FIX)
            EXECUTE format('
                INSERT INTO %I.users (id, auth_user_id, email, full_name, role, is_active, created_at, updated_at)
                VALUES ($1, $1, $2, $3, ''customer'', true, NOW(), NOW())
            ', v_schema_name)
            USING v_requester_id, v_auth_user_email, v_auth_user_name;

            -- Also ensure user_tenant_mapping exists
            INSERT INTO public.user_tenant_mapping (id, user_id, tenant_id, role, is_active, joined_at, created_at, updated_at)
            VALUES (gen_random_uuid(), v_requester_id, p_tenant_id, 'customer', true, NOW(), NOW(), NOW())
            ON CONFLICT (user_id, tenant_id) DO NOTHING;
        ELSE
            RAISE EXCEPTION 'User not found in auth.users: %', v_requester_id;
        END IF;
    END IF;

    -- requester_id is now directly the auth_user_id (no need to look up tenant user id)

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

    -- Generate ticket ID
    v_ticket_id := gen_random_uuid();

    -- Insert ticket (ticket_number is SERIAL, auto-generated)
    -- tags is TEXT[], metadata is JSONB
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            sla_deadline, created_at, updated_at
        )
        VALUES ($1, $2, $3, ''open'', $4, $5, $6, $7, $8, $9, 
            COALESCE(ARRAY(SELECT jsonb_array_elements_text($10)), ARRAY[]::TEXT[]),
            COALESCE($11, ''{}''::JSONB), 
            NOW() + ($12 || '' hours'')::INTERVAL, NOW(), NOW())
        RETURNING ticket_number
    ', v_schema_name)
    INTO v_ticket_number
    USING 
        v_ticket_id,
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

    -- Build result with formatted ticket_number (TKT-000001 format)
    v_result := jsonb_build_object(
        'id', v_ticket_id,
        'ticket_number', 'TKT-' || LPAD(v_ticket_number::TEXT, 6, '0'),
        'subject', v_subject,
        'description', v_description,
        'status', 'open',
        'priority_id', v_priority_id,
        'category_id', v_category_id,
        'requester_id', v_requester_id,
        'assignee_id', v_assignee_id,
        'team_id', v_team_id,
        'source', v_source
    );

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
-- 2. FIX LIST_TICKETS to format ticket_number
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
    ticket_status VARCHAR,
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
    SELECT t.schema_name INTO v_schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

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
    -- ticket_number is INTEGER (SERIAL), format as 'TKT-XXXXXX'
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id as ticket_id,
            (''TKT-'' || LPAD(t.ticket_number::TEXT, 6, ''0''))::VARCHAR as ticket_number,
            t.subject,
            t.description,
            t.status::VARCHAR as ticket_status,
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
-- 3. FIX GET_TICKET to format ticket_number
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
    SELECT t.schema_name INTO v_schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get ticket with full details (format ticket_number as TKT-XXXXXX)
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', t.id,
            ''ticket_number'', ''TKT-'' || LPAD(t.ticket_number::TEXT, 6, ''0''),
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
-- 4. FIX UPDATE_TICKET - tags type and ticket_number format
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
    v_ticket_number INTEGER;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO v_schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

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

    -- Build update query with proper type casting
    -- tags is TEXT[] - convert from JSONB array if provided
    -- ticket_number is INTEGER - format as TKT-XXXXXX in response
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
                WHEN $1 ? ''tags'' THEN COALESCE(ARRAY(SELECT jsonb_array_elements_text($1->''tags'')), ARRAY[]::TEXT[])
                ELSE tags
            END,
            metadata = COALESCE($1->''metadata'', metadata),
            resolved_at = CASE 
                WHEN $1->>''status'' = ''resolved'' AND status != ''resolved'' THEN NOW()
                ELSE resolved_at
            END,
            closed_at = CASE 
                WHEN $1->>''status'' = ''closed'' AND status != ''closed'' THEN NOW()
                ELSE closed_at
            END,
            first_response_at = COALESCE(($1->>''first_response_at'')::TIMESTAMPTZ, first_response_at),
            updated_at = NOW()
        WHERE id = $2
        RETURNING ticket_number
    ', v_schema_name)
    INTO v_ticket_number
    USING p_updates, p_ticket_id;

    -- Build result with formatted ticket_number
    v_result := jsonb_build_object(
        'id', p_ticket_id,
        'ticket_number', 'TKT-' || LPAD(v_ticket_number::TEXT, 6, '0'),
        'status', v_new_status,
        'updated_at', NOW()
    );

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
COMMENT ON FUNCTION update_ticket IS 'Update ticket with proper type casting for tags and formatted ticket_number';


-- =====================================================
-- 5. FIX ADMIN_CREATE_TENANT_USER - Use auth_user_id as id for consistency
-- =====================================================
DROP FUNCTION IF EXISTS admin_create_tenant_user(UUID, JSONB);

CREATE OR REPLACE FUNCTION admin_create_tenant_user(
    tenant_id_param UUID,
    user_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    auth_user_id_var UUID;
    mapping_id UUID;
    user_exists_count INTEGER;
BEGIN
    -- Get schema name
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF user_data->>'email' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Email is required');
    END IF;
    
    IF user_data->>'auth_user_id' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Auth user ID is required');
    END IF;
    
    auth_user_id_var := (user_data->>'auth_user_id')::UUID;
    
    -- Validate role (only allow tenant roles, not system_admin)
    IF user_data->>'role' = 'system_admin' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Cannot create system admin from tenant users');
    END IF;
    
    -- Check if user already exists in this schema (by id = auth_user_id)
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE id = %L', 
        schema_name_var, auth_user_id_var);
    EXECUTE query INTO user_exists_count;
    
    IF user_exists_count > 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User already exists in tenant');
    END IF;
    
    -- Also check by email
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE email = %L', 
        schema_name_var, user_data->>'email');
    EXECUTE query INTO user_exists_count;
    
    IF user_exists_count > 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User with this email already exists in tenant');
    END IF;
    
    -- Insert into tenant schema - USE auth_user_id AS the id FOR CONSISTENCY
    query := FORMAT('
        INSERT INTO %I.users (
            id, auth_user_id, email, full_name, role, team_id, avatar_url, is_active, created_at, updated_at
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L, NOW(), NOW()
        ) RETURNING row_to_json(users.*)',
        schema_name_var,
        auth_user_id_var,  -- id = auth_user_id (CONSISTENCY FIX)
        auth_user_id_var,  -- auth_user_id
        user_data->>'email',
        COALESCE(user_data->>'full_name', ''),
        COALESCE(user_data->>'role', 'customer'),
        (user_data->>'team_id')::UUID,
        user_data->>'avatar_url',
        COALESCE((user_data->>'is_active')::BOOLEAN, true)
    );
    
    EXECUTE query INTO result;
    
    -- Create entry in public.user_tenant_mapping
    INSERT INTO public.user_tenant_mapping (
        id,
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        auth_user_id_var,
        tenant_id_param,
        COALESCE(user_data->>'role', 'customer'),
        COALESCE((user_data->>'is_active')::BOOLEAN, true),
        NOW(),
        NOW(),
        NOW()
    )
    ON CONFLICT (user_id, tenant_id) DO UPDATE
    SET 
        role = EXCLUDED.role,
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
    RETURNING id INTO mapping_id;
    
    -- Create audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), 
        tenant_id_param, 
        'admin_create_tenant_user',
        schema_name_var || '.users', 
        auth_user_id_var,
        JSON_BUILD_OBJECT(
            'created_user', result,
            'mapping_id', mapping_id,
            'admin_user_id', auth.uid(),
            'note', 'id = auth_user_id for consistency'
        )::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT(
        'success', true, 
        'user', result,
        'mapping_id', mapping_id
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create user: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_user TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_user IS 
'Create user in tenant schema with id = auth_user_id for consistency. Also creates mapping in public.user_tenant_mapping.';


-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'Fixed all functions for full schema consistency:';
    RAISE NOTICE '  - ticket_number: SERIAL (INTEGER) formatted as TKT-XXXXXX';
    RAISE NOTICE '  - tags: TEXT[] (converted from JSONB input)';
    RAISE NOTICE '  - metadata: JSONB';
    RAISE NOTICE '  - User IDs: tenant.users.id = auth.users.id for consistency';
    RAISE NOTICE '  - All column names use schema-consistent naming';
END $$;
