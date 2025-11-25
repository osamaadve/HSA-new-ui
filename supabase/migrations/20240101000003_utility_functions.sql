-- =====================================================
-- HSA UTILITY FUNCTIONS
-- =====================================================
-- Additional utility functions for tenant and system management
-- =====================================================

-- Function to check if a schema exists
CREATE OR REPLACE FUNCTION check_schema_exists(schema_name TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 
        FROM information_schema.schemata 
        WHERE schema_name = check_schema_exists.schema_name
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get schema statistics
CREATE OR REPLACE FUNCTION get_schema_stats(schema_name_input TEXT)
RETURNS TABLE(
    schema_name TEXT,
    table_count BIGINT,
    total_size TEXT,
    user_count BIGINT,
    ticket_count BIGINT,
    active_tickets BIGINT
) AS $$
BEGIN
    -- Validate schema exists
    IF NOT check_schema_exists(schema_name_input) THEN
        RAISE EXCEPTION 'Schema % does not exist', schema_name_input;
    END IF;
    
    RETURN QUERY
    EXECUTE format('
        WITH schema_info AS (
            SELECT 
                %L as schema_name,
                COUNT(t.table_name) as table_count,
                pg_size_pretty(SUM(pg_total_relation_size(%L || ''.'' || t.table_name))::bigint) as total_size
            FROM information_schema.tables t
            WHERE t.table_schema = %L
            AND t.table_type = ''BASE TABLE''
        ),
        tenant_stats AS (
            SELECT 
                COUNT(*) FILTER (WHERE role != ''customer'') as user_count,
                COUNT(*) FILTER (WHERE 1=1) as ticket_count,
                COUNT(*) FILTER (WHERE status IN (''open'', ''in_progress'')) as active_tickets
            FROM %I.tickets
        )
        SELECT 
            si.schema_name,
            si.table_count,
            si.total_size,
            COALESCE(ts.user_count, 0) as user_count,
            COALESCE(ts.ticket_count, 0) as ticket_count,
            COALESCE(ts.active_tickets, 0) as active_tickets
        FROM schema_info si
        LEFT JOIN tenant_stats ts ON true
    ', schema_name_input, schema_name_input, schema_name_input, schema_name_input);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate tenant limits
CREATE OR REPLACE FUNCTION check_tenant_limits(
    tenant_id_input UUID,
    limit_type TEXT,
    current_usage INTEGER DEFAULT NULL
) RETURNS TABLE(
    within_limits BOOLEAN,
    current_limit INTEGER,
    current_usage_count INTEGER,
    message TEXT
) AS $$
DECLARE
    tenant_limits JSONB;
    limit_value INTEGER;
    usage_count INTEGER;
BEGIN
    -- Get tenant limits
    SELECT limits INTO tenant_limits
    FROM public.tenants
    WHERE id = tenant_id_input;
    
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 0, 0, 'Tenant not found'::TEXT;
        RETURN;
    END IF;
    
    -- Get the specific limit
    CASE limit_type
        WHEN 'users' THEN
            limit_value := (tenant_limits->>'max_users')::INTEGER;
        WHEN 'tickets' THEN
            limit_value := (tenant_limits->>'max_tickets_per_month')::INTEGER;
        WHEN 'storage' THEN
            limit_value := (tenant_limits->>'max_storage_gb')::INTEGER;
        ELSE
            RETURN QUERY SELECT false, 0, 0, 'Invalid limit type'::TEXT;
            RETURN;
    END CASE;
    
    -- Use provided usage or calculate it
    IF current_usage IS NOT NULL THEN
        usage_count := current_usage;
    ELSE
        -- Calculate current usage based on type
        -- Note: This would need actual implementation based on schema
        usage_count := 0;
    END IF;
    
    -- Check if within limits
    RETURN QUERY SELECT 
        (usage_count < limit_value) as within_limits,
        limit_value as current_limit,
        usage_count as current_usage_count,
        CASE 
            WHEN usage_count < limit_value THEN 'Within limits'
            ELSE 'Limit exceeded'
        END as message;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to archive old tickets
CREATE OR REPLACE FUNCTION archive_old_tickets(
    schema_name_input TEXT,
    days_old INTEGER DEFAULT 365
) RETURNS TABLE(
    archived_count INTEGER,
    message TEXT
) AS $$
DECLARE
    count_archived INTEGER;
BEGIN
    -- Validate schema exists
    IF NOT check_schema_exists(schema_name_input) THEN
        RETURN QUERY SELECT 0, format('Schema %s does not exist', schema_name_input)::TEXT;
        RETURN;
    END IF;
    
    -- Set search path
    EXECUTE format('SET search_path TO %I, public', schema_name_input);
    
    -- Archive old closed tickets by adding archive flag
    EXECUTE format('
        UPDATE tickets 
        SET metadata = metadata || ''{"archived": true, "archived_at": "%s"}''::jsonb
        WHERE status = ''closed'' 
        AND closed_at < NOW() - INTERVAL ''%s days''
        AND NOT (metadata ? ''archived'')
    ', NOW(), days_old);
    
    GET DIAGNOSTICS count_archived = ROW_COUNT;
    
    -- Reset search path
    SET search_path TO public;
    
    RETURN QUERY SELECT 
        count_archived as archived_count,
        format('Archived %s tickets older than %s days', count_archived, days_old)::TEXT as message;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tenant health status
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
    tenant_record RECORD;
    schema_stats RECORD;
    health_issues JSONB := '[]'::JSONB;
    health_recommendations JSONB := '[]'::JSONB;
    score INTEGER := 100;
BEGIN
    -- Get tenant info
    SELECT * INTO tenant_record
    FROM public.tenants t
    WHERE t.id = tenant_id_input;
    
    IF NOT FOUND THEN
        RETURN;
    END IF;
    
    -- Get schema statistics
    SELECT * INTO schema_stats
    FROM get_schema_stats(tenant_record.schema_name)
    LIMIT 1;
    
    -- Check for issues and calculate health score
    
    -- Check if schema exists
    IF NOT check_schema_exists(tenant_record.schema_name) THEN
        score := score - 50;
        health_issues := health_issues || '["Schema missing"]'::JSONB;
        health_recommendations := health_recommendations || '["Recreate tenant schema from template"]'::JSONB;
    END IF;
    
    -- Check for high ticket volume (example check)
    IF schema_stats.active_tickets > 100 THEN
        score := score - 10;
        health_issues := health_issues || '["High active ticket volume"]'::JSONB;
        health_recommendations := health_recommendations || '["Consider adding more support agents"]'::JSONB;
    END IF;
    
    -- Check for low activity (no tickets in 30 days)
    IF schema_stats.ticket_count = 0 THEN
        score := score - 5;
        health_issues := health_issues || '["No ticket activity"]'::JSONB;
        health_recommendations := health_recommendations || '["Check if tenant is actively using the system"]'::JSONB;
    END IF;
    
    RETURN QUERY SELECT 
        tenant_record.id,
        tenant_record.name,
        tenant_record.schema_name,
        tenant_record.status,
        GREATEST(score, 0) as health_score,
        health_issues as issues,
        health_recommendations as recommendations;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to migrate schema (for upgrades)
CREATE OR REPLACE FUNCTION migrate_tenant_schema(
    schema_name_input TEXT,
    migration_sql TEXT
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
BEGIN
    -- Validate schema exists
    IF NOT check_schema_exists(schema_name_input) THEN
        RETURN QUERY SELECT false, format('Schema %s does not exist', schema_name_input)::TEXT;
        RETURN;
    END IF;
    
    BEGIN
        -- Set search path
        EXECUTE format('SET search_path TO %I, public', schema_name_input);
        
        -- Execute migration
        EXECUTE migration_sql;
        
        -- Reset search path
        SET search_path TO public;
        
        RETURN QUERY SELECT true, 'Migration completed successfully'::TEXT;
        
    EXCEPTION WHEN OTHERS THEN
        -- Reset search path on error
        SET search_path TO public;
        
        RETURN QUERY SELECT false, SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to backup tenant data (metadata only)
CREATE OR REPLACE FUNCTION backup_tenant_metadata(tenant_id_input UUID)
RETURNS TABLE(
    backup_data JSONB
) AS $$
DECLARE
    tenant_record RECORD;
    backup_info JSONB;
BEGIN
    -- Get tenant info
    SELECT * INTO tenant_record
    FROM public.tenants t
    WHERE t.id = tenant_id_input;
    
    IF NOT FOUND THEN
        RETURN QUERY SELECT '{}'::JSONB;
        RETURN;
    END IF;
    
    -- Create backup metadata
    backup_info := jsonb_build_object(
        'tenant_id', tenant_record.id,
        'tenant_name', tenant_record.name,
        'subdomain', tenant_record.subdomain,
        'schema_name', tenant_record.schema_name,
        'mode', tenant_record.mode,
        'subscription_tier', tenant_record.subscription_tier,
        'settings', tenant_record.settings,
        'features', tenant_record.features,
        'limits', tenant_record.limits,
        'backup_timestamp', NOW(),
        'schema_stats', (
            SELECT to_jsonb(stats.*) 
            FROM get_schema_stats(tenant_record.schema_name) stats
            LIMIT 1
        )
    );
    
    RETURN QUERY SELECT backup_info;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
