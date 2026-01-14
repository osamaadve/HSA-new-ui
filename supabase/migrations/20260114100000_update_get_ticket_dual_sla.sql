-- =====================================================
-- Migration: Update get_ticket RPC to include dual SLA deadlines
-- Purpose: Add response_due_at and resolution_due_at to ticket detail response
-- =====================================================

-- Drop existing function
DROP FUNCTION IF EXISTS public.get_ticket(UUID, UUID, UUID, VARCHAR);

-- Recreate with dual SLA fields
CREATE OR REPLACE FUNCTION public.get_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,
    p_user_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

    -- Get ticket with full details (format ticket_number as TKT-XXXXXX)
    -- Now includes response_due_at and resolution_due_at for dual SLA support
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
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_ticket(UUID, UUID, UUID, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ticket(UUID, UUID, UUID, VARCHAR) TO service_role;

-- Add comment
COMMENT ON FUNCTION public.get_ticket(UUID, UUID, UUID, VARCHAR) IS 
'Get single ticket with full details including dual SLA deadlines (response_due_at, resolution_due_at)';

-- Completion message
DO $$
BEGIN
    RAISE NOTICE '✓ get_ticket RPC updated with dual SLA fields (response_due_at, resolution_due_at)';
END $$;
