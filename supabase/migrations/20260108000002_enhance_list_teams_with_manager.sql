-- ============================================================
-- Migration: 20260108000002_enhance_list_teams_with_manager.sql
-- Purpose: Add manager info (id, name, email) to list_teams RPC
-- ============================================================

-- Drop and recreate with enhanced output
DROP FUNCTION IF EXISTS public.list_teams(UUID, JSONB, JSONB);

CREATE OR REPLACE FUNCTION public.list_teams(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    description TEXT,
    settings JSONB,
    is_active BOOLEAN,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    manager_id UUID,
    manager_name VARCHAR,
    manager_email VARCHAR,
    escalation_settings JSONB,
    member_count BIGINT,
    active_tickets_count BIGINT,
    total_count BIGINT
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
    v_is_active BOOLEAN;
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
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with dynamic filtering and sorting
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id,
            t.name,
            t.description,
            t.settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            t.manager_id,
            m.full_name as manager_name,
            m.email as manager_email,
            t.escalation_settings,
            COALESCE(member_counts.count, 0)::BIGINT as member_count,
            COALESCE(ticket_counts.count, 0)::BIGINT as active_tickets_count,
            COUNT(*) OVER()::BIGINT as total_count
        FROM %I.teams t
        LEFT JOIN %I.users m ON t.manager_id = m.id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.users
            WHERE is_active = true AND role = ''support_agent''
            GROUP BY team_id
        ) member_counts ON t.id = member_counts.team_id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY team_id
        ) ticket_counts ON t.id = ticket_counts.team_id
        WHERE ($1 IS NULL OR t.name ILIKE $1 OR t.description ILIKE $1)
          AND ($2 IS NULL OR t.is_active = $2)
        ORDER BY %I %s
        LIMIT $3 OFFSET $4
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING 
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_is_active,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$;

COMMENT ON FUNCTION public.list_teams(UUID, JSONB, JSONB) IS 
'Lists teams with manager info, member count, and ticket count for a tenant';
