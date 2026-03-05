-- =====================================================
-- Fix: Add channel parameter to store_chat_message RPC
-- Problem: WhatsApp messages stored with channel='web'
-- because store_chat_message never sets the channel column
-- =====================================================

-- 1. Update public.store_chat_message to accept p_channel parameter
CREATE OR REPLACE FUNCTION public.store_chat_message(
    p_tenant_id UUID,
    p_session_id UUID,
    p_role TEXT,
    p_content TEXT,
    p_sources JSONB DEFAULT NULL,
    p_metadata JSONB DEFAULT NULL,
    p_channel TEXT DEFAULT 'web'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE 
    v_schema TEXT;
    v_message_id UUID;
BEGIN
    SELECT schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN 
        RAISE EXCEPTION 'Tenant not found'; 
    END IF;
    
    EXECUTE format(
        'INSERT INTO %I.chat_messages (session_id, role, content, sources, metadata, channel) 
         VALUES ($1, $2, $3, $4, $5, $6) 
         RETURNING id', 
        v_schema
    ) INTO v_message_id
    USING p_session_id, p_role, p_content, p_sources, p_metadata, p_channel;
    
    RETURN jsonb_build_object('success', true, 'message_id', v_message_id);
END;
$$;
