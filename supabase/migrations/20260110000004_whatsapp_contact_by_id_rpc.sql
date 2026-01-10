-- =====================================================
-- Migration: 20260110000004_whatsapp_contact_by_id_rpc.sql
-- Purpose: Add get_whatsapp_contact_by_id RPC function
-- =====================================================
-- Used by the admin panel conversation view to fetch contact
-- details when only the contact_id is available.
-- =====================================================

-- =====================================================
-- Tenant-specific function template (for tenant_nojomarwa)
-- =====================================================

CREATE OR REPLACE FUNCTION tenant_nojomarwa.get_whatsapp_contact_by_id(
    p_contact_id UUID
)
RETURNS TABLE (
    id UUID,
    phone_number VARCHAR(20),
    display_name VARCHAR(255),
    auth_status VARCHAR(50),
    user_id UUID,
    customer_name VARCHAR(255),
    customer_email VARCHAR(255),
    last_message_at TIMESTAMPTZ,
    current_session_id UUID,
    total_messages INTEGER,
    total_sessions INTEGER
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = tenant_nojomarwa
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        wc.id,
        wc.phone_number,
        wc.display_name,
        wc.auth_status,
        wc.user_id,
        COALESCE(u.full_name, wc.display_name) as customer_name,
        u.email as customer_email,
        wc.last_message_at,
        wc.current_session_id,
        wc.total_messages,
        wc.total_sessions
    FROM tenant_nojomarwa.whatsapp_contacts wc
    LEFT JOIN tenant_nojomarwa.users u ON wc.user_id = u.id
    WHERE wc.id = p_contact_id;
END;
$$;

-- =====================================================
-- Public wrapper function (routes to correct tenant schema)
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_whatsapp_contact_by_id(
    p_tenant_id UUID,
    p_contact_id UUID
)
RETURNS TABLE (
    id UUID,
    phone_number VARCHAR(20),
    display_name VARCHAR(255),
    auth_status VARCHAR(50),
    user_id UUID,
    customer_name VARCHAR(255),
    customer_email VARCHAR(255),
    last_message_at TIMESTAMPTZ,
    current_session_id UUID,
    total_messages INTEGER,
    total_sessions INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_sql TEXT;
BEGIN
    -- Get schema for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    -- Build and execute dynamic query
    v_sql := format('
        SELECT 
            wc.id,
            wc.phone_number,
            wc.display_name,
            wc.auth_status,
            wc.user_id,
            COALESCE(u.full_name, wc.display_name) as customer_name,
            u.email as customer_email,
            wc.last_message_at,
            wc.current_session_id,
            wc.total_messages,
            wc.total_sessions
        FROM %I.whatsapp_contacts wc
        LEFT JOIN %I.users u ON wc.user_id = u.id
        WHERE wc.id = $1
    ', v_schema_name, v_schema_name);
    
    RETURN QUERY EXECUTE v_sql USING p_contact_id;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_whatsapp_contact_by_id(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_contact_by_id(UUID, UUID) TO service_role;

-- =====================================================
-- Verification
-- =====================================================

DO $$
BEGIN
    -- Check public function exists
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = 'get_whatsapp_contact_by_id'
    ) THEN
        RAISE NOTICE '✅ public.get_whatsapp_contact_by_id created successfully';
    ELSE
        RAISE WARNING '❌ public.get_whatsapp_contact_by_id NOT found';
    END IF;
    
    -- Check tenant function exists
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'tenant_nojomarwa' AND p.proname = 'get_whatsapp_contact_by_id'
    ) THEN
        RAISE NOTICE '✅ tenant_nojomarwa.get_whatsapp_contact_by_id created successfully';
    ELSE
        RAISE WARNING '❌ tenant_nojomarwa.get_whatsapp_contact_by_id NOT found';
    END IF;
END $$;
