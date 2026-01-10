-- =====================================================
-- Migration: 20260110000006_get_whatsapp_channel_by_session.sql
-- Purpose: RPC to get WhatsApp channel by session name
-- =====================================================
-- This is needed by the whatsapp-webhook edge function
-- to resolve tenant from session name
-- =====================================================

-- Drop if exists and recreate
DROP FUNCTION IF EXISTS public.get_whatsapp_channel_by_session(TEXT);

-- Create the public wrapper function
-- Currently only supports tenant_nojomarwa (the only tenant with WhatsApp integration)
CREATE OR REPLACE FUNCTION public.get_whatsapp_channel_by_session(
    p_session_name TEXT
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
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_channel RECORD;
BEGIN
    -- Get tenant_nojomarwa ID
    SELECT id INTO v_tenant_id FROM public.tenants WHERE schema_name = 'tenant_nojomarwa';
    
    IF v_tenant_id IS NULL THEN
        RETURN;
    END IF;
    
    -- Check for matching WhatsApp channel in tenant_nojomarwa
    SELECT 
        mc.id,
        mc.channel_type,
        mc.is_enabled,
        mc.session_name,
        mc.config,
        mc.auth_settings
    INTO v_channel
    FROM tenant_nojomarwa.messaging_channels mc
    WHERE mc.channel_type = 'whatsapp' 
      AND (mc.session_name = p_session_name OR mc.config->>'waha_session_name' = p_session_name)
    LIMIT 1;
    
    IF v_channel IS NOT NULL THEN
        tenant_id := v_tenant_id;
        tenant_schema_name := 'tenant_nojomarwa';
        channel_id := v_channel.id;
        provider_type := 'waha';  -- Default provider type
        config := v_channel.config;
        session_name := v_channel.session_name;
        webhook_secret := NULL;  -- Can be added if needed
        auth_settings := v_channel.auth_settings;
        is_enabled := v_channel.is_enabled;
        RETURN NEXT;
        RETURN;
    END IF;
    
    -- No matching channel found
    RETURN;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO service_role;

-- Add comment
COMMENT ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) IS 
'Finds WhatsApp messaging channel by session name. Currently supports tenant_nojomarwa only.';

-- =====================================================
-- Verification
-- =====================================================

DO $$
DECLARE
    v_result RECORD;
BEGIN
    SELECT * INTO v_result FROM public.get_whatsapp_channel_by_session('default');
    
    IF v_result.tenant_id IS NOT NULL THEN
        RAISE NOTICE '✅ Function works! Found tenant: % with schema: %', v_result.tenant_id, v_result.tenant_schema_name;
    ELSE
        RAISE WARNING '⚠️ No tenant found for session "default". Make sure messaging_channels has a WhatsApp record.';
    END IF;
END $$;
