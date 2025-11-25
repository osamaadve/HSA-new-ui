-- =====================================================
-- HSA FINAL FUNCTION FIXES MIGRATION
-- =====================================================
-- This migration consolidates all the function fixes
-- applied during development to ensure production consistency
-- =====================================================

-- Fix list_active_tenants with proper type casting
DROP FUNCTION IF EXISTS list_active_tenants();

CREATE OR REPLACE FUNCTION list_active_tenants()
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    subdomain TEXT,
    tenant_mode TEXT,
    subscription_tier TEXT,
    schema_name TEXT,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name::TEXT,
        t.subdomain::TEXT,
        t.mode::TEXT,
        t.subscription_tier::TEXT,
        t.schema_name::TEXT,
        t.created_at
    FROM public.tenants t
    WHERE t.status = 'active'
    ORDER BY t.created_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix get_tenant_by_subdomain with proper type casting
DROP FUNCTION IF EXISTS get_tenant_by_subdomain(TEXT);

CREATE OR REPLACE FUNCTION get_tenant_by_subdomain(subdomain_input TEXT)
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    tenant_mode TEXT,
    subscription_tier TEXT,
    status TEXT,
    schema_name TEXT,
    settings JSONB,
    features JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name::TEXT,
        t.mode::TEXT,
        t.subscription_tier::TEXT,
        t.status::TEXT,
        t.schema_name::TEXT,
        t.settings,
        t.features
    FROM public.tenants t
    WHERE t.subdomain = subdomain_input
    AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix get_schema_stats with robust error handling
DROP FUNCTION IF EXISTS get_schema_stats(TEXT);

CREATE OR REPLACE FUNCTION get_schema_stats(schema_name_input TEXT)
RETURNS TABLE(
    schema_name TEXT,
    table_count BIGINT,
    user_count BIGINT,
    ticket_count BIGINT,
    active_tickets BIGINT,
    total_size TEXT
) AS $$
DECLARE
    table_count_val BIGINT;
    user_count_val BIGINT;
    ticket_count_val BIGINT;
    active_tickets_val BIGINT;
    total_size_val TEXT;
    table_exists_check INTEGER;
BEGIN
    -- Check if schema exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.schemata 
        WHERE schemata.schema_name = schema_name_input
    ) THEN
        RETURN QUERY SELECT 
            schema_name_input,
            0::BIGINT,
            0::BIGINT,
            0::BIGINT,
            0::BIGINT,
            '0 bytes'::TEXT;
        RETURN;
    END IF;
    
    -- Get table count
    SELECT COUNT(*)
    INTO table_count_val
    FROM information_schema.tables 
    WHERE table_schema = schema_name_input
    AND table_type = 'BASE TABLE';
    
    -- Check if users table exists and get count
    SELECT COUNT(*)
    INTO table_exists_check
    FROM information_schema.tables 
    WHERE table_schema = schema_name_input 
    AND table_name = 'users';
    
    IF table_exists_check > 0 THEN
        EXECUTE format('SELECT COUNT(*) FROM %I.users', schema_name_input)
        INTO user_count_val;
    ELSE
        user_count_val := 0;
    END IF;
    
    -- Check if tickets table exists and get count
    SELECT COUNT(*)
    INTO table_exists_check
    FROM information_schema.tables 
    WHERE table_schema = schema_name_input 
    AND table_name = 'tickets';
    
    IF table_exists_check > 0 THEN
        EXECUTE format('SELECT COUNT(*) FROM %I.tickets', schema_name_input)
        INTO ticket_count_val;
        
        EXECUTE format('SELECT COUNT(*) FROM %I.tickets WHERE status IN (''open'', ''in_progress'')', schema_name_input)
        INTO active_tickets_val;
    ELSE
        ticket_count_val := 0;
        active_tickets_val := 0;
    END IF;
    
    -- Get schema size
    SELECT COALESCE(pg_size_pretty(
        SUM(pg_total_relation_size(quote_ident(schemaname)||'.'||quote_ident(tablename)))
    ), '0 bytes')
    INTO total_size_val
    FROM pg_tables 
    WHERE schemaname = schema_name_input;
    
    RETURN QUERY SELECT 
        schema_name_input,
        table_count_val,
        user_count_val,
        ticket_count_val,
        active_tickets_val,
        total_size_val;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix get_tenant_health with proper type casting
DROP FUNCTION IF EXISTS get_tenant_health(UUID);

CREATE OR REPLACE FUNCTION get_tenant_health(tenant_id_input UUID)
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    status TEXT,
    health_score INTEGER,
    issues JSONB,
    recommendations JSONB
) AS $$
DECLARE
    t_record RECORD;
    health_score_val INTEGER := 100;
    issues_val JSONB := '[]'::JSONB;
    recommendations_val JSONB := '[]'::JSONB;
BEGIN
    -- Get tenant with proper casting
    SELECT 
        t.id, 
        t.name::TEXT as name, 
        t.schema_name::TEXT as schema_name, 
        t.status::TEXT as status
    INTO t_record
    FROM public.tenants t
    WHERE t.id = tenant_id_input;
    
    IF NOT FOUND THEN
        RETURN;
    END IF;
    
    RETURN QUERY SELECT 
        t_record.id,
        t_record.name,
        t_record.schema_name,
        t_record.status,
        health_score_val,
        issues_val,
        recommendations_val;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
