-- =====================================================
-- Migration: 20260103000002_fix_get_chat_history_ambiguous_id.sql
-- Purpose: Fix ambiguous "id" column reference in get_chat_history
-- =====================================================
-- The RETURNS TABLE(id uuid, ...) creates a variable "id" that conflicts
-- with the tenants.id column in the WHERE clause
-- =====================================================

-- Fix get_chat_history - qualify tenants.id to avoid ambiguity
DROP FUNCTION IF EXISTS public.get_chat_history(uuid, uuid, integer);

CREATE OR REPLACE FUNCTION public.get_chat_history(
    p_tenant_id uuid, 
    p_session_id uuid, 
    p_limit integer DEFAULT 10
)
RETURNS TABLE(
    id uuid, 
    role varchar, 
    content text, 
    sources jsonb, 
    created_at timestamptz
)
LANGUAGE plpgsql 
STABLE 
SECURITY DEFINER 
AS $function$
DECLARE 
    v_schema TEXT;
BEGIN
    -- Fix: Qualify tenants.id to avoid ambiguity with RETURNS TABLE id
    SELECT schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN 
        RAISE EXCEPTION 'Tenant not found'; 
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT cm.id, cm.role::varchar, cm.content, cm.sources, cm.created_at 
         FROM %I.chat_messages cm 
         WHERE cm.session_id = $1 
         ORDER BY cm.created_at DESC 
         LIMIT $2', 
        v_schema
    ) USING p_session_id, p_limit;
END; 
$function$;

GRANT EXECUTE ON FUNCTION public.get_chat_history(uuid, uuid, integer) TO authenticated, service_role;

-- Also fix store_chat_message if it has the same issue
DROP FUNCTION IF EXISTS public.store_chat_message(uuid, uuid, text, text, jsonb, jsonb);

CREATE OR REPLACE FUNCTION public.store_chat_message(
    p_tenant_id uuid, 
    p_session_id uuid, 
    p_role text, 
    p_content text, 
    p_sources jsonb DEFAULT NULL, 
    p_metadata jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql 
SECURITY DEFINER 
AS $function$
DECLARE 
    v_schema TEXT;
    v_message_id UUID;
BEGIN
    -- Fix: Qualify tenants.id
    SELECT schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN 
        RAISE EXCEPTION 'Tenant not found'; 
    END IF;
    
    EXECUTE format(
        'INSERT INTO %I.chat_messages (session_id, role, content, sources, metadata) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING id', 
        v_schema
    ) INTO v_message_id
    USING p_session_id, p_role, p_content, p_sources, p_metadata;
    
    RETURN jsonb_build_object('success', true, 'message_id', v_message_id);
END; 
$function$;

GRANT EXECUTE ON FUNCTION public.store_chat_message(uuid, uuid, text, text, jsonb, jsonb) TO authenticated, service_role;

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'FIXED: Ambiguous id column in chat history functions';
    RAISE NOTICE '=====================================================';
END $$;
