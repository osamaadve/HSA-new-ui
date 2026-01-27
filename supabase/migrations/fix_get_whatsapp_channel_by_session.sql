-- Fix get_whatsapp_channel_by_session to work with ALL tenants, not just tenant_nojomarwa
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

CREATE OR REPLACE FUNCTION public.get_whatsapp_channel_by_session(
    p_session_name TEXT DEFAULT 'default'
)
RETURNS TABLE (
    tenant_id UUID,
    tenant_schema_name TEXT,
    channel_id UUID,
    provider_type TEXT,
    config JSONB,
    session_name TEXT,
    webhook_secret TEXT,
    auth_settings JSONB,
    is_enabled BOOLEAN
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tenant RECORD;
    v_channel RECORD;
    v_query TEXT;
BEGIN
    -- Loop through ALL tenants
    FOR v_tenant IN 
        SELECT id, schema_name 
        FROM public.tenants 
        WHERE schema_name IS NOT NULL
    LOOP
        -- Build dynamic query for each tenant schema
        v_query := format(
            'SELECT 
                mc.id,
                mc.channel_type,
                mc.is_enabled,
                mc.session_name,
                mc.provider_type,
                mc.config,
                mc.webhook_secret,
                mc.auth_settings
            FROM %I.messaging_channels mc
            WHERE mc.channel_type = ''whatsapp'' 
            AND (mc.session_name = $1 OR mc.config->>''waha_session_name'' = $1)
            LIMIT 1',
            v_tenant.schema_name
        );
        
        -- Execute query and check if channel exists
        BEGIN
            EXECUTE v_query INTO v_channel USING p_session_name;
            
            IF v_channel IS NOT NULL THEN
                -- Found a matching channel, return it
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := COALESCE(v_channel.provider_type, 'waha');
                config := v_channel.config;
                session_name := v_channel.session_name;
                webhook_secret := v_channel.webhook_secret;
                auth_settings := v_channel.auth_settings;
                is_enabled := v_channel.is_enabled;
                RETURN NEXT;
                RETURN; -- Return first match found
            END IF;
        EXCEPTION
            WHEN OTHERS THEN
                -- Skip tenants where messaging_channels table doesn't exist
                CONTINUE;
        END;
    END LOOP;
    
    -- No matching channel found in any tenant
    RETURN;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO anon;

-- Test the function - should now find tenant_taiz
SELECT 
    tenant_schema_name,
    session_name,
    is_enabled,
    config->>'waha_server_url' as waha_url
FROM public.get_whatsapp_channel_by_session('default');
