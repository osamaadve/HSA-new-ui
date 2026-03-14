-- =====================================================
-- Migration: Fix list_tickets RPC - add source filter + missing fields
-- =====================================================
-- Adds:
-- 1. Source filter ($16) for filtering tickets by platform source
-- 2. is_escalated, escalation_count in output for table row highlighting
-- 3. response_due_at, resolution_due_at for dual SLA display
-- 4. chat_session_id for linked conversation feature
-- =====================================================

CREATE OR REPLACE FUNCTION public.list_tickets(
    p_tenant_id uuid,
    p_user_id uuid,
    p_user_role text,
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_pagination jsonb DEFAULT '{"page":1,"limit":50}'::jsonb
)
RETURNS TABLE(
    ticket_id uuid,
    ticket_number varchar,
    subject varchar(255),
    description text,
    ticket_status varchar,
    source varchar,
    tags text[],
    metadata jsonb,
    created_at timestamptz,
    updated_at timestamptz,
    assigned_at timestamptz,
    first_response_at timestamptz,
    resolved_at timestamptz,
    closed_at timestamptz,
    sla_deadline timestamptz,
    priority_id uuid,
    priority_name varchar,
    priority_level integer,
    priority_color varchar,
    category_id uuid,
    category_name varchar,
    assignee_id uuid,
    assignee_name varchar,
    assignee_email varchar,
    requester_id uuid,
    requester_name varchar,
    requester_email varchar,
    team_id uuid,
    team_name varchar,
    message_count bigint,
    total_count bigint,
    district_id uuid,
    district_name varchar,
    service_catalog_id uuid,
    service_name varchar,
    -- NEW fields
    is_escalated boolean,
    escalation_count integer,
    response_due_at timestamptz,
    resolution_due_at timestamptz,
    chat_session_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    v_district UUID;
    v_source TEXT;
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
    v_district := (p_filters->>'district')::UUID;
    v_source := p_filters->>'source';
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
            -- District and Service fields
            t.district_id,
            d.name_ar::VARCHAR as district_name,
            t.service_catalog_id,
            sc.service_name_ar::VARCHAR as service_name,
            -- NEW: Escalation + SLA + Session fields
            t.is_escalated,
            t.escalation_count,
            t.response_due_at,
            t.resolution_due_at,
            t.chat_session_id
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
          AND ($16 IS NULL OR t.source = $16)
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
        v_district,
        v_source;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$function$;
