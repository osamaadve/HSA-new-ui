-- Create RPC functions for WhatsApp channel management
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

-- Function to get WhatsApp channel by session name
-- This function searches across all tenant schemas for a WhatsApp channel with the given session name
CREATE OR REPLACE FUNCTION public.get_whatsapp_channel_by_session(
    p_session_name TEXT DEFAULT 'default'
)
RETURNS TABLE (
    id UUID,
    channel_type TEXT,
    provider_type TEXT,
    session_name TEXT,
    is_enabled BOOLEAN,
    config JSONB,
    webhook_secret TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    tenant_id UUID,
    schema_name TEXT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    tenant_record RECORD;
    query TEXT;
BEGIN
    -- Loop through all tenant schemas
    FOR tenant_record IN 
        SELECT t.id, t.schema_name 
        FROM public.tenants t 
        WHERE t.schema_name IS NOT NULL
    LOOP
        -- Build dynamic query for each tenant schema
        query := format(
            'SELECT 
                mc.id,
                mc.channel_type,
                mc.provider_type,
                mc.session_name,
                mc.is_enabled,
                mc.config,
                mc.webhook_secret,
                mc.created_at,
                mc.updated_at,
                %L::uuid as tenant_id,
                %L::text as schema_name
            FROM %I.messaging_channels mc
            WHERE mc.channel_type = ''whatsapp''
            AND mc.session_name = %L',
            tenant_record.id,
            tenant_record.schema_name,
            tenant_record.schema_name,
            p_session_name
        );
        
        -- Execute and return results
        RETURN QUERY EXECUTE query;
    END LOOP;
    
    RETURN;
END;
$$;

-- Function to get WhatsApp channel by tenant ID
CREATE OR REPLACE FUNCTION public.get_whatsapp_channel_by_tenant(
    p_tenant_id UUID
)
RETURNS TABLE (
    id UUID,
    channel_type TEXT,
    provider_type TEXT,
    session_name TEXT,
    is_enabled BOOLEAN,
    config JSONB,
    webhook_secret TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    tenant_schema TEXT;
    query TEXT;
BEGIN
    -- Get the tenant's schema name
    SELECT schema_name INTO tenant_schema
    FROM public.tenants
    WHERE id = p_tenant_id;
    
    IF tenant_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    -- Build dynamic query
    query := format(
        'SELECT 
            id,
            channel_type,
            provider_type,
            session_name,
            is_enabled,
            config,
            webhook_secret,
            created_at,
            updated_at
        FROM %I.messaging_channels
        WHERE channel_type = ''whatsapp''',
        tenant_schema
    );
    
    -- Execute and return results
    RETURN QUERY EXECUTE query;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_session(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_tenant(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_channel_by_tenant(UUID) TO service_role;

-- Test the functions
SELECT * FROM public.get_whatsapp_channel_by_session('default');
SELECT * FROM public.get_whatsapp_channel_by_tenant('02ec7c54-2183-4f3a-9093-3e33383d834b');
