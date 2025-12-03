-- =====================================================
-- Fix list_tickets ambiguous column reference
-- =====================================================
-- Migration: 20241203100000_fix_list_tickets_ambiguous_id.sql
-- Purpose: Fix "column reference id is ambiguous" error in list_tickets function
-- Issue: RETURNS TABLE (id UUID, ...) creates a PL/pgSQL variable that conflicts with table columns
-- Fix: Rename output column from 'id' to 'ticket_id' to avoid ambiguity
-- =====================================================

-- Drop and recreate the function with renamed column
DROP FUNCTION IF EXISTS list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB);

CREATE OR REPLACE FUNCTION list_tickets(
    p_tenant_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    ticket_id UUID,  -- Renamed from 'id' to avoid ambiguity
    ticket_number INTEGER,
    subject VARCHAR,  -- Changed from 'title' to match schema
    description TEXT,
    status VARCHAR,
    source VARCHAR,
    tags TEXT[],
    metadata JSONB,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    sla_deadline TIMESTAMPTZ,
    due_date TIMESTAMPTZ,
    priority_id UUID,
    priority_name VARCHAR,
    priority_level INTEGER,
    priority_color VARCHAR,
    category_id UUID,
    category_name VARCHAR,
    assignee_id UUID,
    assignee_name VARCHAR,
    assignee_email VARCHAR,
    requester_id UUID,  -- Changed from 'customer_id' to match schema
    requester_name VARCHAR,
    requester_email VARCHAR,
    team_id UUID,
    team_name VARCHAR,
    message_count BIGINT,
    total_count BIGINT
) AS $$
#variable_conflict use_column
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
    -- IMPORTANT: All columns must use explicit aliases to avoid PL/pgSQL variable conflicts
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id::UUID as ticket_id,
            t.ticket_number::INTEGER as ticket_number,
            t.subject::VARCHAR as subject,
            t.description::TEXT as description,
            t.status::VARCHAR as status,
            t.source::VARCHAR as source,
            t.tags::TEXT[] as tags,
            t.metadata::JSONB as metadata,
            t.created_at::TIMESTAMPTZ as created_at,
            t.updated_at::TIMESTAMPTZ as updated_at,
            t.first_response_at::TIMESTAMPTZ as first_response_at,
            t.resolved_at::TIMESTAMPTZ as resolved_at,
            t.closed_at::TIMESTAMPTZ as closed_at,
            t.sla_deadline::TIMESTAMPTZ as sla_deadline,
            t.due_date::TIMESTAMPTZ as due_date,
            t.priority_id::UUID as priority_id,
            p.name::VARCHAR as priority_name,
            p.level::INTEGER as priority_level,
            p.color::VARCHAR as priority_color,
            t.category_id::UUID as category_id,
            c.name::VARCHAR as category_name,
            t.assignee_id::UUID as assignee_id,
            a.full_name::VARCHAR as assignee_name,
            a.email::VARCHAR as assignee_email,
            t.requester_id::UUID as requester_id,
            r.full_name::VARCHAR as requester_name,
            r.email::VARCHAR as requester_email,
            t.team_id::UUID as team_id,
            tm.name::VARCHAR as team_name,
            COALESCE(msg_count.count, 0)::BIGINT as message_count,
            COUNT(*) OVER()::BIGINT as total_count
        FROM %I.tickets t
        LEFT JOIN %I.ticket_priorities p ON t.priority_id = p.id
        LEFT JOIN %I.ticket_categories c ON t.category_id = c.id
        LEFT JOIN %I.users a ON t.assignee_id = a.id
        LEFT JOIN %I.users r ON t.requester_id = r.id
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

-- Grant permissions
GRANT EXECUTE ON FUNCTION list_tickets(UUID, UUID, VARCHAR, JSONB, JSONB) TO authenticated;

COMMENT ON FUNCTION list_tickets IS 'List tickets with role-based filtering and pagination (fixed ambiguous id)';
