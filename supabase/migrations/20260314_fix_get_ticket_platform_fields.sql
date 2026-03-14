-- =====================================================
-- Migration: Fix get_ticket RPC to return platform contact_ids + escalation fields
-- =====================================================
-- The get_ticket RPC is missing platform contact_ids, escalation fields,
-- and response/resolution SLA fields that the frontend now expects.
-- This adds them to the jsonb_build_object output.
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_ticket(
    p_tenant_id uuid,
    p_ticket_id uuid,
    p_user_id uuid,
    p_user_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

    -- Get ticket with full details including district, service, platform contact_ids, escalation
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
            -- Escalation fields
            ''is_escalated'', t.is_escalated,
            ''escalation_reason'', t.escalation_reason,
            ''escalation_type'', t.escalation_type,
            ''escalated_at'', t.escalated_at,
            ''escalation_count'', t.escalation_count,
            ''needs_manager_review'', t.needs_manager_review,
            ''manager_review_reason'', t.manager_review_reason,
            -- Platform contact IDs (for AI tiered access)
            ''whatsapp_contact_id'', t.whatsapp_contact_id,
            ''messenger_contact_id'', t.messenger_contact_id,
            ''instagram_contact_id'', t.instagram_contact_id,
            ''telegram_contact_id'', t.telegram_contact_id,
            ''tiktok_contact_id'', t.tiktok_contact_id,
            -- Priority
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
            -- Category
            ''category'', CASE WHEN t.category_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', c.id,
                    ''name'', c.name,
                    ''description'', c.description
                )
                ELSE NULL
            END,
            -- Assignee
            ''assignee'', CASE WHEN t.assignee_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', a.id,
                    ''full_name'', a.full_name,
                    ''email'', a.email,
                    ''avatar_url'', a.avatar_url
                )
                ELSE NULL
            END,
            -- Requester
            ''requester'', jsonb_build_object(
                ''id'', cu.id,
                ''full_name'', cu.full_name,
                ''email'', cu.email,
                ''avatar_url'', cu.avatar_url
            ),
            -- Team
            ''team'', CASE WHEN t.team_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', tm.id,
                    ''name'', tm.name
                )
                ELSE NULL
            END,
            -- District
            ''district'', CASE WHEN t.district_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', d.id,
                    ''code'', d.code,
                    ''name_ar'', d.name_ar,
                    ''name_en'', d.name_en
                )
                ELSE NULL
            END,
            -- Service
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
$function$;
