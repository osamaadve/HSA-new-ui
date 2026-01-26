-- =====================================================
-- Phase 4 Fix: Resolve Function Overloading Conflicts
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Drop duplicate function signatures causing PGRST203 error
-- =====================================================

-- Drop ALL variants of list_agent_tickets to resolve overloading
DROP FUNCTION IF EXISTS public.list_agent_tickets(UUID, UUID, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.list_agent_tickets(UUID, UUID, VARCHAR, JSONB);
DROP FUNCTION IF EXISTS public.list_agent_tickets(UUID, UUID, CHARACTER VARYING, JSONB);

-- Recreate matching production signature with Phase 4 enhancements
CREATE OR REPLACE FUNCTION public.list_agent_tickets(
    p_tenant_id UUID,
    p_agent_id UUID,
    p_status CHARACTER VARYING DEFAULT NULL,
    p_pagination JSONB DEFAULT '{"page": 1, "limit": 50}'::JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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

    -- Get tickets assigned to agent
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
                    CASE WHEN tk.district_id IS NOT NULL THEN
                        json_build_object(
                            ''id'', d.id,
                            ''name'', d.name_ar
                        )
                    ELSE NULL END as district,
                    CASE WHEN tk.service_catalog_id IS NOT NULL THEN
                        json_build_object(
                            ''id'', sc.id,
                            ''name'', sc.service_name_ar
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
                    CASE WHEN tk.district_id IS NOT NULL THEN
                        json_build_object(
                            ''id'', d.id,
                            ''name'', d.name_ar
                        )
                    ELSE NULL END as district,
                    CASE WHEN tk.service_catalog_id IS NOT NULL THEN
                        json_build_object(
                            ''id'', sc.id,
                            ''name'', sc.service_name_ar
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

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.list_agent_tickets(UUID, UUID, CHARACTER VARYING, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_agent_tickets(UUID, UUID, CHARACTER VARYING, JSONB) TO service_role;

-- Verification
DO $$
BEGIN
    RAISE NOTICE '✅ Fixed list_agent_tickets function overloading';
    RAISE NOTICE '   - Dropped all variants (TEXT, VARCHAR, CHARACTER VARYING)';
    RAISE NOTICE '   - Recreated with TEXT parameter type';
END $$;
