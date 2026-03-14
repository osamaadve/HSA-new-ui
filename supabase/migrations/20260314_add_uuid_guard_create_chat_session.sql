-- =====================================================
-- Migration: Add UUID validation guard to create_chat_session
-- Task: B4 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Problem: If ai-chat-rag is called directly with a p_user_id that
-- doesn't exist in auth.users, the INSERT fails due to FK constraint
-- on chat_sessions.user_id.
--
-- Fix: Validate p_user_id exists in auth.users. If not, use NULL.
-- This allows Layer 1/2 contacts (no real user) to have chat sessions.
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_chat_session(
    p_tenant_id uuid, 
    p_user_id uuid DEFAULT NULL::uuid, 
    p_ticket_id uuid DEFAULT NULL::uuid, 
    p_channel text DEFAULT 'web'::text, 
    p_title text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE 
    v_schema TEXT; 
    v_session_id uuid;
    v_validated_user_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN 
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); 
    END IF;
    
    -- Validate user_id exists in auth.users (guard against invalid UUIDs)
    IF p_user_id IS NOT NULL THEN
        SELECT id INTO v_validated_user_id 
        FROM auth.users 
        WHERE id = p_user_id;
        -- If not found, v_validated_user_id remains NULL
    END IF;
    
    EXECUTE format(
        'INSERT INTO %I.chat_sessions (user_id, ticket_id, channel, title, started_at, last_message_at) 
         VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING id', 
        v_schema
    )
    INTO v_session_id 
    USING v_validated_user_id, p_ticket_id, p_channel, p_title;
    
    RETURN jsonb_build_object('success', true, 'session_id', v_session_id);
EXCEPTION WHEN OTHERS THEN 
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; 
$function$;
