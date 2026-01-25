-- =====================================================
-- Phase 4: Update Ticket Listing Functions
-- Add district_id, district_name, service_catalog_id, service_name
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services district/service support to ticket queries
-- =====================================================

-- =====================================================
-- DROP existing functions to allow return type changes
-- =====================================================
DROP FUNCTION IF EXISTS public.list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.list_agent_tickets(UUID, UUID, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.get_ticket(UUID, UUID, UUID, VARCHAR);
DROP FUNCTION IF EXISTS public.get_queue_tickets(UUID, UUID, INTEGER);
DROP FUNCTION IF EXISTS public.get_queue_tickets(UUID, UUID, UUID, INTEGER);
DROP FUNCTION IF EXISTS public.get_customer_all_tickets(UUID, UUID, UUID, TEXT, JSONB);

-- =====================================================
-- 1. UPDATE list_tickets
-- =====================================================
CREATE OR REPLACE FUNCTION public.list_tickets(
    p_tenant_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
)
RETURNS TABLE (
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
    total_count BIGINT,
    -- NEW: District and Service fields
    district_id UUID,
    district_name VARCHAR,
    service_catalog_id UUID,
    service_name VARCHAR
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
    v_district UUID;  -- NEW: district filter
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
    v_district := (p_filters->>'district')::UUID;  -- NEW: district filter
    v_date_from := (p_filters->>'dateFrom')::TIMESTAMPTZ;
    v_date_to := (p_filters->>'dateTo')::TIMESTAMPTZ;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with role-based filtering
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
            COUNT(*) OVER()::BIGINT as total_count,
            -- NEW: District and Service fields
            t.district_id,
            d.name_ar::VARCHAR as district_name,
            t.service_catalog_id,
            sc.service_name_ar::VARCHAR as service_name
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users cu ON t.requester_id = cu.id
        LEFT JOIN %I.teams tm ON t.team_id = tm.id
        LEFT JOIN %I.districts d ON t.district_id = d.id
        LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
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
          AND ($15 IS NULL OR t.district_id = $15)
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
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, 
       v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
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
        v_offset,
        v_district;  -- NEW: $15

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$;

-- =====================================================
-- 2. UPDATE list_agent_tickets
-- =====================================================
CREATE OR REPLACE FUNCTION public.list_agent_tickets(
    p_tenant_id UUID,
    p_agent_id UUID,
    p_status TEXT DEFAULT NULL,
    p_pagination JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::JSON;
  END IF;

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
  v_offset := (v_page - 1) * v_limit;

  -- Get tickets assigned to agent (with district and service)
  IF p_status IS NOT NULL AND p_status != '' THEN
    EXECUTE format('
      SELECT COALESCE(json_agg(t ORDER BY t.updated_at DESC), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
          tk.subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.updated_at,
          tk.sla_deadline,
          json_build_object(
            ''id'', p.id,
            ''name'', p.name,
            ''level'', p.level,
            ''color'', p.color
          ) as priority,
          json_build_object(
            ''id'', c.id,
            ''name'', c.name
          ) as category,
          json_build_object(
            ''id'', u.id,
            ''full_name'', u.full_name,
            ''email'', u.email
          ) as requester,
          -- NEW: District and Service
          CASE WHEN tk.district_id IS NOT NULL THEN
            json_build_object(
              ''id'', d.id,
              ''name_ar'', d.name_ar,
              ''name_en'', d.name_en,
              ''code'', d.code
            )
          ELSE NULL END as district,
          CASE WHEN tk.service_catalog_id IS NOT NULL THEN
            json_build_object(
              ''id'', sc.id,
              ''service_name_ar'', sc.service_name_ar,
              ''section_code'', sc.section_code
            )
          ELSE NULL END as service
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.requester_id = u.id
        LEFT JOIN %I.districts d ON tk.district_id = d.id
        LEFT JOIN %I.service_catalog sc ON tk.service_catalog_id = sc.id
        WHERE tk.assignee_id = $1
          AND tk.status = $2
        ORDER BY tk.updated_at DESC
        LIMIT $3 OFFSET $4
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_agent_id, p_status, v_limit, v_offset;
  ELSE
    EXECUTE format('
      SELECT COALESCE(json_agg(t ORDER BY t.updated_at DESC), ''[]''::json)
      FROM (
        SELECT 
          tk.id,
          ''TKT-'' || LPAD(tk.ticket_number::TEXT, 6, ''0'') as ticket_number,
          tk.subject,
          tk.description,
          tk.status,
          tk.created_at,
          tk.updated_at,
          tk.sla_deadline,
          json_build_object(
            ''id'', p.id,
            ''name'', p.name,
            ''level'', p.level,
            ''color'', p.color
          ) as priority,
          json_build_object(
            ''id'', c.id,
            ''name'', c.name
          ) as category,
          json_build_object(
            ''id'', u.id,
            ''full_name'', u.full_name,
            ''email'', u.email
          ) as requester,
          -- NEW: District and Service
          CASE WHEN tk.district_id IS NOT NULL THEN
            json_build_object(
              ''id'', d.id,
              ''name_ar'', d.name_ar,
              ''name_en'', d.name_en,
              ''code'', d.code
            )
          ELSE NULL END as district,
          CASE WHEN tk.service_catalog_id IS NOT NULL THEN
            json_build_object(
              ''id'', sc.id,
              ''service_name_ar'', sc.service_name_ar,
              ''section_code'', sc.section_code
            )
          ELSE NULL END as service
        FROM %I.tickets tk
        LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
        LEFT JOIN %I.users u ON tk.requester_id = u.id
        LEFT JOIN %I.districts d ON tk.district_id = d.id
        LEFT JOIN %I.service_catalog sc ON tk.service_catalog_id = sc.id
        WHERE tk.assignee_id = $1
        ORDER BY tk.updated_at DESC
        LIMIT $2 OFFSET $3
      ) t
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_agent_id, v_limit, v_offset;
  END IF;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

-- =====================================================
-- 3. UPDATE get_ticket
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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

    -- Get ticket with full details including district and service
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
            ''response_due_at'', t.response_due_at,
            ''resolution_due_at'', t.resolution_due_at,
            ''team_id'', t.team_id,
            ''chat_session_id'', t.chat_session_id,
            ''priority'', CASE WHEN t.priority_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', p.id,
                    ''name'', p.name,
                    ''level'', p.level,
                    ''color'', p.color,
                    ''response_time_hours'', p.response_time_hours,
                    ''resolution_time_hours'', p.resolution_time_hours
                )
                ELSE NULL
            END,
            ''category'', CASE WHEN t.category_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', c.id,
                    ''name'', c.name,
                    ''description'', c.description
                )
                ELSE NULL
            END,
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
            END,
            -- NEW: District object
            ''district'', CASE WHEN t.district_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', d.id,
                    ''code'', d.code,
                    ''name_ar'', d.name_ar,
                    ''name_en'', d.name_en
                )
                ELSE NULL
            END,
            -- NEW: Service object
            ''service'', CASE WHEN t.service_catalog_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', sc.id,
                    ''service_name_ar'', sc.service_name_ar,
                    ''section_code'', sc.section_code,
                    ''section_name_ar'', sc.section_name_ar,
                    ''fees_text'', sc.fees_text,
                    ''duration_text'', sc.duration_text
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
        LEFT JOIN %I.districts d ON t.district_id = d.id
        LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, 
       v_schema_name, v_schema_name, v_schema_name, v_schema_name)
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
$$;

-- =====================================================
-- 4. UPDATE get_queue_tickets
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_queue_tickets(
    p_tenant_id UUID,
    p_team_id UUID DEFAULT NULL,
    p_district_id UUID DEFAULT NULL,  -- NEW: district filter
    p_limit INTEGER DEFAULT 50
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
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
    RETURN json_build_object('error', 'Invalid or inactive tenant');
  END IF;

  -- Execute query with optional team and district filters
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        tk.id,
        tk.ticket_number,
        tk.subject,
        tk.description,
        tk.status,
        tk.created_at,
        tk.sla_deadline,
        EXTRACT(EPOCH FROM (NOW() - tk.created_at)) / 60 as wait_time_minutes,
        json_build_object(
          ''id'', p.id,
          ''name'', p.name,
          ''level'', p.level,
          ''color'', p.color
        ) as priority,
        json_build_object(
          ''id'', c.id,
          ''name'', c.name
        ) as category,
        json_build_object(
          ''id'', u.id,
          ''name'', u.full_name,
          ''email'', u.email
        ) as customer,
        -- NEW: District and Service
        CASE WHEN tk.district_id IS NOT NULL THEN
          json_build_object(
            ''id'', d.id,
            ''name_ar'', d.name_ar,
            ''code'', d.code
          )
        ELSE NULL END as district,
        CASE WHEN tk.service_catalog_id IS NOT NULL THEN
          json_build_object(
            ''id'', sc.id,
            ''service_name_ar'', sc.service_name_ar
          )
        ELSE NULL END as service
      FROM %I.tickets tk
      LEFT JOIN %I.ticket_priorities p ON tk.priority_id = p.id
      LEFT JOIN %I.ticket_categories c ON tk.category_id = c.id
      LEFT JOIN %I.users u ON tk.requester_id = u.id
      LEFT JOIN %I.districts d ON tk.district_id = d.id
      LEFT JOIN %I.service_catalog sc ON tk.service_catalog_id = sc.id
      WHERE tk.status = ''open''
        AND tk.assignee_id IS NULL
        AND ($1 IS NULL OR tk.team_id = $1 OR tk.team_id IS NULL)
        AND ($2 IS NULL OR tk.district_id = $2)
      ORDER BY p.level DESC NULLS LAST, tk.created_at ASC
      LIMIT $3
    ) t
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_team_id, p_district_id, p_limit;
  
  RETURN COALESCE(v_result, '[]'::JSON);
END;
$$;

-- =====================================================
-- 5. UPDATE get_customer_all_tickets
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_customer_all_tickets(
    p_tenant_id UUID,
    p_customer_id UUID,
    p_requesting_user_id UUID,
    p_requesting_user_role TEXT,
    p_pagination JSONB DEFAULT '{}'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema TEXT;
  v_has_access BOOLEAN := false;
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
  v_total INTEGER;
  v_tickets JSONB;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
  IF v_schema IS NULL THEN 
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Permission check
  IF p_requesting_user_role IN ('system_admin', 'support_manager') THEN
    v_has_access := true;
  ELSIF p_requesting_user_role = 'support_agent' THEN
    EXECUTE format('
      SELECT EXISTS(
        SELECT 1 FROM %I.tickets 
        WHERE requester_id = $1 AND assignee_id = $2
      )
    ', v_schema) INTO v_has_access USING p_customer_id, p_requesting_user_id;
  END IF;
  
  IF NOT v_has_access THEN
    RAISE EXCEPTION 'Access denied: You do not have permission to view this customer tickets';
  END IF;
  
  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 10), 50);
  v_offset := (v_page - 1) * v_limit;
  
  -- Get total count
  EXECUTE format('SELECT COUNT(*) FROM %I.tickets WHERE requester_id = $1', v_schema)
  INTO v_total USING p_customer_id;
  
  -- Get paginated tickets with district and service
  EXECUTE format('
    SELECT COALESCE(jsonb_agg(ticket_row ORDER BY created_at DESC), ''[]''::jsonb)
    FROM (
      SELECT jsonb_build_object(
        ''id'', t.id,
        ''ticket_number'', t.ticket_number,
        ''subject'', t.subject,
        ''status'', t.status,
        ''priority'', jsonb_build_object(
          ''name'', COALESCE(tp.name, ''Medium''),
          ''color'', COALESCE(tp.color, ''#EAB308'')
        ),
        ''category'', jsonb_build_object(
          ''name'', COALESCE(tc.name, ''Uncategorized'')
        ),
        ''assignee'', CASE WHEN a.id IS NOT NULL THEN
          jsonb_build_object(
            ''id'', a.id,
            ''full_name'', a.full_name
          )
        ELSE NULL END,
        -- NEW: District object
        ''district'', CASE WHEN t.district_id IS NOT NULL THEN
          jsonb_build_object(
            ''id'', d.id,
            ''name_ar'', d.name_ar,
            ''code'', d.code
          )
        ELSE NULL END,
        -- NEW: Service object
        ''service'', CASE WHEN t.service_catalog_id IS NOT NULL THEN
          jsonb_build_object(
            ''id'', sc.id,
            ''service_name_ar'', sc.service_name_ar
          )
        ELSE NULL END,
        ''created_at'', t.created_at,
        ''resolved_at'', t.resolved_at,
        ''is_assigned_to_me'', (t.assignee_id = $3)
      ) as ticket_row,
      t.created_at
      FROM %I.tickets t
      LEFT JOIN %I.ticket_priorities tp ON t.priority_id = tp.id
      LEFT JOIN %I.ticket_categories tc ON t.category_id = tc.id
      LEFT JOIN %I.users a ON t.assignee_id = a.id
      LEFT JOIN %I.districts d ON t.district_id = d.id
      LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
      WHERE t.requester_id = $1
      ORDER BY t.created_at DESC
      LIMIT $4 OFFSET $5
    ) sub
  ', v_schema, v_schema, v_schema, v_schema, v_schema, v_schema)
  INTO v_tickets USING p_customer_id, p_requesting_user_id, p_requesting_user_id, v_limit, v_offset;
  
  RETURN jsonb_build_object(
    'tickets', v_tickets,
    'meta', jsonb_build_object(
      'total', v_total,
      'page', v_page,
      'limit', v_limit,
      'totalPages', CEIL(v_total::DECIMAL / v_limit)
    )
  );
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 5 ticket listing functions with district/service support:';
    RAISE NOTICE '   - list_tickets (added district filter + district_name, service_name columns)';
    RAISE NOTICE '   - list_agent_tickets (added district, service JSON objects)';
    RAISE NOTICE '   - get_ticket (added district, service JSON objects)';
    RAISE NOTICE '   - get_queue_tickets (added p_district_id filter + district, service objects)';
    RAISE NOTICE '   - get_customer_all_tickets (added district, service JSON objects)';
END $$;
