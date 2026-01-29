-- =====================================================
-- ADD MESSENGER CONFIG UPDATE FUNCTION
-- RPC function for updating Messenger channel settings
-- Following the same pattern as update_whatsapp_config
-- =====================================================

-- Drop existing function for clean replacement
DROP FUNCTION IF EXISTS public.update_messenger_config(UUID, BOOLEAN, JSONB, JSONB, JSONB);

-- Create update function
CREATE OR REPLACE FUNCTION public.update_messenger_config(
    p_tenant_id UUID,
    p_is_enabled BOOLEAN,
    p_auth_settings JSONB DEFAULT NULL,
    p_rate_limits JSONB DEFAULT NULL,
    p_config JSONB DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema VARCHAR;
    v_channel_id UUID;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    -- Check if channel exists
    EXECUTE format($q$
        SELECT id FROM %I.messaging_channels
        WHERE channel_type = 'messenger'
        LIMIT 1
    $q$, v_schema) INTO v_channel_id;

    IF v_channel_id IS NULL THEN
        -- Create new channel
        EXECUTE format($q$
            INSERT INTO %I.messaging_channels (
                channel_type,
                provider_type,
                is_enabled,
                auth_settings,
                rate_limits,
                config,
                created_at,
                updated_at
            ) VALUES (
                'messenger',
                'meta_messenger',
                $1,
                COALESCE($2, '{}'::jsonb),
                COALESCE($3, '{}'::jsonb),
                COALESCE($4, '{}'::jsonb),
                NOW(),
                NOW()
            )
        $q$, v_schema)
        USING p_is_enabled, p_auth_settings, p_rate_limits, p_config;
    ELSE
        -- Update existing channel
        EXECUTE format($q$
            UPDATE %I.messaging_channels
            SET 
                is_enabled = COALESCE($1, is_enabled),
                auth_settings = CASE 
                    WHEN $2 IS NOT NULL THEN auth_settings || $2
                    ELSE auth_settings
                END,
                rate_limits = CASE 
                    WHEN $3 IS NOT NULL THEN rate_limits || $3
                    ELSE rate_limits
                END,
                config = CASE 
                    WHEN $4 IS NOT NULL THEN config || $4
                    ELSE config
                END,
                updated_at = NOW()
            WHERE channel_type = 'messenger'
        $q$, v_schema)
        USING p_is_enabled, p_auth_settings, p_rate_limits, p_config;
    END IF;

    RETURN TRUE;
END;
$$;

-- Grant permission
GRANT EXECUTE ON FUNCTION public.update_messenger_config(UUID, BOOLEAN, JSONB, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_messenger_config(UUID, BOOLEAN, JSONB, JSONB, JSONB) TO service_role;

COMMENT ON FUNCTION public.update_messenger_config IS 'Update or create Messenger channel configuration for a tenant';

-- =====================================================
-- ADD list_messenger_contacts FUNCTION
-- For listing contacts in the conversation panel
-- =====================================================

DROP FUNCTION IF EXISTS public.list_messenger_contacts(UUID, INTEGER);

CREATE OR REPLACE FUNCTION public.list_messenger_contacts(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
    id UUID,
    psid VARCHAR,
    display_name VARCHAR,
    first_name VARCHAR,
    last_name VARCHAR,
    profile_pic_url VARCHAR,
    auth_status VARCHAR,
    last_message_at TIMESTAMPTZ,
    total_messages INTEGER,
    user_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema VARCHAR;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    -- Return contacts
    RETURN QUERY EXECUTE format($q$
        SELECT 
            mc.id,
            mc.psid,
            mc.display_name,
            mc.first_name,
            mc.last_name,
            mc.profile_pic_url,
            mc.auth_status,
            mc.last_message_at,
            mc.total_messages,
            mc.user_id
        FROM %I.messenger_contacts mc
        WHERE mc.is_blocked = FALSE
        ORDER BY mc.last_message_at DESC NULLS LAST
        LIMIT $1
    $q$, v_schema)
    USING p_limit;
END;
$$;

-- Grant permission
GRANT EXECUTE ON FUNCTION public.list_messenger_contacts(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_messenger_contacts(UUID, INTEGER) TO service_role;

COMMENT ON FUNCTION public.list_messenger_contacts IS 'List Messenger contacts for a tenant';

-- =====================================================
-- ADD get_messenger_conversation FUNCTION
-- For fetching chat history
-- =====================================================

DROP FUNCTION IF EXISTS public.get_messenger_conversation(UUID, UUID, INTEGER);

CREATE OR REPLACE FUNCTION public.get_messenger_conversation(
    p_tenant_id UUID,
    p_contact_id UUID,
    p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
    id UUID,
    session_id UUID,
    role VARCHAR,
    content TEXT,
    delivery_status VARCHAR,
    created_at TIMESTAMPTZ,
    agent_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema VARCHAR;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    -- Return messages from sessions associated with this contact
    RETURN QUERY EXECUTE format($q$
        SELECT 
            cm.id,
            cm.session_id,
            cm.role::VARCHAR,
            cm.content,
            cm.delivery_status,
            cm.created_at,
            cm.agent_id
        FROM %I.chat_messages cm
        JOIN %I.chat_sessions cs ON cm.session_id = cs.id
        WHERE cs.messenger_contact_id = $1
        OR cs.metadata->>'messenger_contact_id' = $1::text
        ORDER BY cm.created_at ASC
        LIMIT $2
    $q$, v_schema, v_schema)
    USING p_contact_id, p_limit;
END;
$$;

-- Grant permission
GRANT EXECUTE ON FUNCTION public.get_messenger_conversation(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_messenger_conversation(UUID, UUID, INTEGER) TO service_role;

COMMENT ON FUNCTION public.get_messenger_conversation IS 'Get chat messages for a Messenger contact';

-- =====================================================
-- VERIFICATION
-- =====================================================

SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%messenger%'
ORDER BY routine_name;
