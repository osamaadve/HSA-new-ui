-- =====================================================
-- Migration: G2 - Create get_contact_ai_tier RPC
-- Task: G2 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Checks if a contact is in any ai_recognized list (Layer 2).
-- Returns tier info if found, empty if anonymous (Layer 1).
-- Layer 3 (authenticated) is determined by webhook when user_id exists.
-- Applied to template + all tenant schemas + public wrapper.
-- =====================================================

-- 1. Template schema function
CREATE OR REPLACE FUNCTION template.get_contact_ai_tier(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(tier text, list_id uuid, list_name text, member_tags jsonb, custom_fields jsonb)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        'recognized'::text AS tier,
        cl.id AS list_id,
        cl.name::text AS list_name,
        clm.tags AS member_tags,
        clm.custom_fields
    FROM template.contact_list_members clm
    JOIN template.contact_lists cl ON clm.list_id = cl.id
    WHERE cl.purpose = 'ai_recognized'
      AND cl.is_active = true
      AND clm.is_subscribed = true
      AND (
          (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
          (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
          (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
          (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
          (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
      )
    LIMIT 1;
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
            CREATE OR REPLACE FUNCTION %I.get_contact_ai_tier(
                p_platform text,
                p_contact_id uuid
            )
            RETURNS TABLE(tier text, list_id uuid, list_name text, member_tags jsonb, custom_fields jsonb)
            LANGUAGE plpgsql
            STABLE SECURITY DEFINER
            AS $fn$
            BEGIN
                RETURN QUERY
                SELECT
                    ''recognized''::text AS tier,
                    cl.id AS list_id,
                    cl.name::text AS list_name,
                    clm.tags AS member_tags,
                    clm.custom_fields
                FROM %I.contact_list_members clm
                JOIN %I.contact_lists cl ON clm.list_id = cl.id
                WHERE cl.purpose = ''ai_recognized''
                  AND cl.is_active = true
                  AND clm.is_subscribed = true
                  AND (
                      (p_platform = ''whatsapp'' AND clm.whatsapp_contact_id = p_contact_id) OR
                      (p_platform = ''messenger'' AND clm.messenger_contact_id = p_contact_id) OR
                      (p_platform = ''instagram'' AND clm.instagram_contact_id = p_contact_id) OR
                      (p_platform = ''telegram'' AND clm.telegram_contact_id = p_contact_id) OR
                      (p_platform = ''tiktok'' AND clm.tiktok_contact_id = p_contact_id)
                  )
                LIMIT 1;
            END;
            $fn$;
        ', v_schema, v_schema, v_schema);

        RAISE NOTICE 'Created get_contact_ai_tier in %', v_schema;
    END LOOP;
END $$;

-- 3. Public wrapper
CREATE OR REPLACE FUNCTION public.get_contact_ai_tier(
    p_tenant_id uuid,
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(tier text, list_id uuid, list_name text, member_tags jsonb, custom_fields jsonb)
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
        'SELECT * FROM %I.get_contact_ai_tier($1, $2)',
        v_schema
    ) USING p_platform, p_contact_id;
END;
$function$;
