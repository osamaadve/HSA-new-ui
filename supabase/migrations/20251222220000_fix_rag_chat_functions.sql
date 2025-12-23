-- =====================================================
-- MIGRATION: Create Missing RAG Chat Functions
-- Fixes: add_chat_message, find_session_by_external_id
-- Also: get_suggested_questions fix for ambiguous column
-- =====================================================

-- =====================================================
-- 1. Fix get_suggested_questions ambiguous column
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_suggested_questions(
    p_tenant_id uuid, 
    p_category character varying DEFAULT NULL::character varying, 
    p_limit integer DEFAULT 5
)
RETURNS TABLE(id uuid, question text, category character varying, display_order integer)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT 
            sq.id::uuid AS id, 
            sq.question::text AS question, 
            sq.category::varchar AS category, 
            sq.display_order::integer AS display_order
        FROM %I.suggested_questions sq
        WHERE sq.is_active = true
          AND ($1 IS NULL OR sq.category = $1)
        ORDER BY sq.display_order ASC, sq.created_at DESC
        LIMIT $2
    ', v_schema) USING p_category, p_limit;
END;
$function$;

-- =====================================================
-- 2. Create add_chat_message function
-- Used by messaging router for multi-channel support
-- =====================================================
CREATE OR REPLACE FUNCTION public.add_chat_message(
    p_tenant_id uuid,
    p_session_id uuid,
    p_role text,
    p_content text,
    p_sources jsonb DEFAULT NULL,
    p_feedback text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_message_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    EXECUTE format('
        INSERT INTO %I.chat_messages (session_id, role, content, sources, feedback)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
    ', v_schema)
    INTO v_message_id
    USING p_session_id, p_role, p_content, p_sources, p_feedback;

    -- Update session's updated_at timestamp
    EXECUTE format('
        UPDATE %I.chat_sessions SET updated_at = NOW() WHERE id = $1
    ', v_schema) USING p_session_id;

    RETURN v_message_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.add_chat_message(uuid, uuid, text, text, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_chat_message(uuid, uuid, text, text, jsonb, text) TO service_role;

-- =====================================================
-- 3. Create find_session_by_external_id function
-- Used by messaging router to find existing sessions
-- =====================================================
CREATE OR REPLACE FUNCTION public.find_session_by_external_id(
    p_tenant_id uuid,
    p_external_id text,
    p_channel text
)
RETURNS TABLE(id uuid, status text, created_at timestamptz)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT cs.id, cs.status, cs.created_at
        FROM %I.chat_sessions cs
        WHERE cs.external_id = $1
          AND cs.channel = $2
          AND cs.status = ''active''
        ORDER BY cs.created_at DESC
        LIMIT 1
    ', v_schema) USING p_external_id, p_channel;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.find_session_by_external_id(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_session_by_external_id(uuid, text, text) TO service_role;

-- =====================================================
-- 4. Create end_chat_session function (optional but useful)
-- =====================================================
CREATE OR REPLACE FUNCTION public.end_chat_session(
    p_tenant_id uuid,
    p_session_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    EXECUTE format('
        UPDATE %I.chat_sessions 
        SET status = ''closed'', ended_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND status = ''active''
    ', v_schema) USING p_session_id;
    
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    
    RETURN v_updated > 0;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.end_chat_session(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_chat_session(uuid, uuid) TO service_role;

-- =====================================================
-- 5. Create get_session_messages function (optional but useful)
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_session_messages(
    p_tenant_id uuid,
    p_session_id uuid,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    role text,
    content text,
    sources jsonb,
    feedback text,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT 
            cm.id::uuid,
            cm.role::text,
            cm.content::text,
            cm.sources::jsonb,
            cm.feedback::text,
            cm.created_at::timestamptz
        FROM %I.chat_messages cm
        WHERE cm.session_id = $1
        ORDER BY cm.created_at ASC
        LIMIT $2
    ', v_schema) USING p_session_id, p_limit;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_session_messages(uuid, uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_session_messages(uuid, uuid, integer) TO service_role;

-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Created/Updated functions:';
    RAISE NOTICE '  - get_suggested_questions (fixed)';
    RAISE NOTICE '  - add_chat_message (new)';
    RAISE NOTICE '  - find_session_by_external_id (new)';
    RAISE NOTICE '  - end_chat_session (new)';
    RAISE NOTICE '  - get_session_messages (new)';
END $$;
