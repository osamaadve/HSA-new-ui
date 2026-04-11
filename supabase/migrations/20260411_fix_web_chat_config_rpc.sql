-- =====================================================
-- Fix get_web_chat_config RPC
-- =====================================================
-- The previous version required both messaging_channels.is_enabled
-- AND tenant_ai_channel_settings.ai_enabled to be true for the
-- widget to work. But the landing page widget renders based on
-- landing_page_configs.web_chat_settings->>'enabled', creating a
-- mismatch: the widget shows but the API rejects messages with 403.
--
-- Fix: Use web_chat_settings->>'enabled' from landing_page_configs
-- as the primary enablement flag. The channel/AI flags are kept as
-- informational fields for the admin panel but no longer gate the
-- public chat endpoint.
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_web_chat_config(
    p_tenant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_result jsonb;
    v_channel_enabled BOOLEAN := FALSE;
    v_ai_enabled BOOLEAN := FALSE;
    v_widget_enabled BOOLEAN := FALSE;
    v_chat_settings jsonb := '{}'::jsonb;
    v_auth_settings jsonb := '{}'::jsonb;
    v_rate_limits jsonb := '{}'::jsonb;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('enabled', false, 'error', 'Tenant not found');
    END IF;

    -- Get chat widget settings from public.landing_page_configs
    -- This is the PRIMARY enablement flag (what the admin toggles in the landing page editor)
    SELECT
        COALESCE(lpc.web_chat_settings, '{}'::jsonb),
        COALESCE((lpc.web_chat_settings->>'enabled')::boolean, false)
    INTO v_chat_settings, v_widget_enabled
    FROM public.landing_page_configs lpc
    WHERE lpc.tenant_id = p_tenant_id
    LIMIT 1;

    -- Check if web channel exists in messaging_channels (informational)
    BEGIN
        EXECUTE format(
            'SELECT mc.is_enabled, mc.auth_settings, mc.rate_limits
             FROM %I.messaging_channels mc
             WHERE mc.channel_type = $1
             LIMIT 1',
            v_schema
        ) INTO v_channel_enabled, v_auth_settings, v_rate_limits
        USING 'web';
    EXCEPTION WHEN OTHERS THEN
        -- Table or column might not exist yet; keep defaults
        NULL;
    END;

    -- Check if AI is enabled for web channel (informational)
    SELECT tacs.ai_enabled INTO v_ai_enabled
    FROM public.tenant_ai_channel_settings tacs
    WHERE tacs.tenant_id = p_tenant_id AND tacs.channel_type = 'web'
    LIMIT 1;

    -- enabled = widget enabled in landing page config
    -- This aligns with the client-side check in LandingChatWidget
    v_result := jsonb_build_object(
        'enabled', COALESCE(v_widget_enabled, false),
        'channel_enabled', COALESCE(v_channel_enabled, false),
        'ai_enabled', COALESCE(v_ai_enabled, false),
        'chat_settings', COALESCE(v_chat_settings, '{}'::jsonb),
        'auth_settings', COALESCE(v_auth_settings, '{}'::jsonb),
        'rate_limits', COALESCE(v_rate_limits, '{}'::jsonb)
    );

    RETURN v_result;
END;
$function$;

-- Grant execute to service_role (used by Next.js API routes via admin client)
GRANT EXECUTE ON FUNCTION public.get_web_chat_config(uuid) TO service_role;
-- Also grant to authenticated for admin panel usage
GRANT EXECUTE ON FUNCTION public.get_web_chat_config(uuid) TO authenticated;
