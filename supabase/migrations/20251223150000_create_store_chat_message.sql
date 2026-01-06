-- =====================================================
-- MIGRATION: Create store_chat_message function
-- This is the function the ai-chat-rag edge function actually uses
-- =====================================================

-- Create store_chat_message (used by ai-chat-rag edge function)
CREATE OR REPLACE FUNCTION public.store_chat_message(
    p_tenant_id uuid,
    p_session_id uuid,
    p_role text,
    p_content text,
    p_sources jsonb DEFAULT NULL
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
        INSERT INTO %I.chat_messages (session_id, role, content, sources)
        VALUES ($1, $2, $3, $4)
        RETURNING id
    ', v_schema)
    INTO v_message_id
    USING p_session_id, p_role, p_content, p_sources;

    -- Update session's updated_at timestamp
    EXECUTE format('
        UPDATE %I.chat_sessions SET updated_at = NOW() WHERE chat_sessions.id = $1
    ', v_schema) USING p_session_id;

    RETURN v_message_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.store_chat_message(uuid, uuid, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.store_chat_message(uuid, uuid, text, text, jsonb) TO service_role;

-- Also check create_chat_session parameters match what edge function expects
-- Edge function calls: create_chat_session(p_tenant_id, p_user_id, p_ticket_id)
-- Let's check if it exists with correct signature and fix if needed

-- First, drop existing if wrong signature
DROP FUNCTION IF EXISTS public.create_chat_session(uuid, uuid, uuid);

CREATE OR REPLACE FUNCTION public.create_chat_session(
    p_tenant_id uuid,
    p_user_id uuid DEFAULT NULL,
    p_ticket_id uuid DEFAULT NULL,
    p_channel text DEFAULT 'web'
)
RETURNS TABLE(session_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_session_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE tenants.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    EXECUTE format('
        INSERT INTO %I.chat_sessions (user_id, ticket_id, channel, status)
        VALUES ($1, $2, $3, ''active'')
        RETURNING id
    ', v_schema)
    INTO v_session_id
    USING p_user_id, p_ticket_id, p_channel;

    RETURN QUERY SELECT v_session_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.create_chat_session(uuid, uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_chat_session(uuid, uuid, uuid, text) TO service_role;

-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Created/Updated functions:';
    RAISE NOTICE '  - store_chat_message (for ai-chat-rag edge function)';
    RAISE NOTICE '  - create_chat_session (corrected signature)';
END $$;
