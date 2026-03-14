-- =====================================================
-- Migration: B3 - Create get_contact_recent_tickets RPC
-- Task: B3 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Returns recent tickets for a contact by platform contact_id.
-- Used by ai-chat-rag to provide ticket history for Layer 2 contacts
-- who don't have a user_id but do have platform contact linkage.
-- Applied to template + all tenant schemas + public wrapper.
-- =====================================================

-- 1. Template schema function
CREATE OR REPLACE FUNCTION template.get_contact_recent_tickets(
    p_platform text,
    p_contact_id uuid,
    p_limit integer DEFAULT 5
)
RETURNS TABLE(
    ticket_id uuid, ticket_number text, subject text,
    status text, priority text, category_name text,
    created_at timestamptz, resolved_at timestamptz, days_ago integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        t.id AS ticket_id,
        t.ticket_number::text,
        t.subject::text,
        t.status::text,
        COALESCE(tp.name, 'Medium')::text AS priority,
        COALESCE(tc.name, 'Uncategorized')::text AS category_name,
        t.created_at,
        t.resolved_at,
        EXTRACT(DAY FROM (NOW() - t.created_at))::integer AS days_ago
    FROM template.tickets t
    LEFT JOIN template.ticket_priorities tp ON t.priority_id = tp.id
    LEFT JOIN template.ticket_categories tc ON t.category_id = tc.id
    WHERE (
        (p_platform = 'whatsapp' AND t.whatsapp_contact_id = p_contact_id) OR
        (p_platform = 'messenger' AND t.messenger_contact_id = p_contact_id) OR
        (p_platform = 'instagram' AND t.instagram_contact_id = p_contact_id) OR
        (p_platform = 'telegram' AND t.telegram_contact_id = p_contact_id) OR
        (p_platform = 'tiktok' AND t.tiktok_contact_id = p_contact_id)
    )
    ORDER BY t.created_at DESC
    LIMIT p_limit;
END;
$function$;

-- 2. Tenant schema functions
DO $$
DECLARE
    v_schema TEXT;
    v_schemas TEXT[] := ARRAY['tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr'];
BEGIN
    FOREACH v_schema IN ARRAY v_schemas
    LOOP
        EXECUTE format('
            CREATE OR REPLACE FUNCTION %I.get_contact_recent_tickets(
                p_platform text,
                p_contact_id uuid,
                p_limit integer DEFAULT 5
            )
            RETURNS TABLE(
                ticket_id uuid, ticket_number text, subject text,
                status text, priority text, category_name text,
                created_at timestamptz, resolved_at timestamptz, days_ago integer
            )
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $fn$
            BEGIN
                RETURN QUERY
                SELECT
                    t.id AS ticket_id,
                    t.ticket_number::text,
                    t.subject::text,
                    t.status::text,
                    COALESCE(tp.name, ''Medium'')::text AS priority,
                    COALESCE(tc.name, ''Uncategorized'')::text AS category_name,
                    t.created_at,
                    t.resolved_at,
                    EXTRACT(DAY FROM (NOW() - t.created_at))::integer AS days_ago
                FROM %I.tickets t
                LEFT JOIN %I.ticket_priorities tp ON t.priority_id = tp.id
                LEFT JOIN %I.ticket_categories tc ON t.category_id = tc.id
                WHERE (
                    (p_platform = ''whatsapp'' AND t.whatsapp_contact_id = p_contact_id) OR
                    (p_platform = ''messenger'' AND t.messenger_contact_id = p_contact_id) OR
                    (p_platform = ''instagram'' AND t.instagram_contact_id = p_contact_id) OR
                    (p_platform = ''telegram'' AND t.telegram_contact_id = p_contact_id) OR
                    (p_platform = ''tiktok'' AND t.tiktok_contact_id = p_contact_id)
                )
                ORDER BY t.created_at DESC
                LIMIT p_limit;
            END;
            $fn$;
        ', v_schema, v_schema, v_schema, v_schema);

        RAISE NOTICE 'Created get_contact_recent_tickets in %', v_schema;
    END LOOP;
END $$;

-- 3. Public wrapper
CREATE OR REPLACE FUNCTION public.get_contact_recent_tickets(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid,
    p_limit integer DEFAULT 5
)
RETURNS TABLE(
    ticket_id uuid, ticket_number text, subject text,
    status text, priority text, category_name text,
    created_at timestamptz, resolved_at timestamptz, days_ago integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema
    FROM public.tenants
    WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_recent_tickets($1, $2, $3)',
        v_schema
    ) USING p_platform, p_contact_id, p_limit;
END;
$function$;
