-- =====================================================
-- HSA CLONE FUNCTIONS FIX MIGRATION
-- =====================================================
-- This migration fixes bugs in the clone_schema and 
-- check_schema_exists functions that prevent tenant creation
-- =====================================================

-- Fix the clone_schema function
DROP FUNCTION IF EXISTS clone_schema(TEXT, TEXT);

CREATE OR REPLACE FUNCTION clone_schema(
    source_schema TEXT,
    target_schema TEXT
) RETURNS void AS $$
DECLARE
    object_record RECORD;
    buffer TEXT;
    constraint_record RECORD;
BEGIN
    -- Validate inputs
    IF source_schema IS NULL OR target_schema IS NULL THEN
        RAISE EXCEPTION 'Source and target schema names cannot be null';
    END IF;
    
    -- Check if source schema exists (FIXED - was ambiguous before)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = source_schema
    ) THEN
        RAISE EXCEPTION 'Source schema % does not exist', source_schema;
    END IF;
    
    -- Create new schema
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', target_schema);
    
    -- Clone tables with structure
    FOR object_record IN
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = source_schema
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        -- Create table with full structure
        buffer := format('CREATE TABLE %I.%I (LIKE %I.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES)',
            target_schema, object_record.table_name,
            source_schema, object_record.table_name);
        EXECUTE buffer;
        
        -- Copy reference data for lookup tables
        IF object_record.table_name IN ('ticket_priorities', 'ticket_categories') THEN
            buffer := format('INSERT INTO %I.%I SELECT * FROM %I.%I',
                target_schema, object_record.table_name,
                source_schema, object_record.table_name);
            EXECUTE buffer;
        END IF;
    END LOOP;
    
    -- Recreate foreign key constraints (improved error handling)
    FOR constraint_record IN
        SELECT 
            tc.constraint_name,
            tc.table_name,
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name,
            COALESCE(rc.update_rule, 'NO ACTION') as update_rule,
            COALESCE(rc.delete_rule, 'NO ACTION') as delete_rule
        FROM information_schema.table_constraints AS tc 
        JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
        LEFT JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
        LEFT JOIN information_schema.referential_constraints AS rc
            ON tc.constraint_name = rc.constraint_name
            AND tc.table_schema = rc.constraint_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' 
        AND tc.table_schema = source_schema
    LOOP
        buffer := format('ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I(%I) ON UPDATE %s ON DELETE %s',
            target_schema, constraint_record.table_name, constraint_record.constraint_name,
            constraint_record.column_name, target_schema, constraint_record.foreign_table_name,
            constraint_record.foreign_column_name, constraint_record.update_rule, constraint_record.delete_rule);
        
        BEGIN
            EXECUTE buffer;
        EXCEPTION 
            WHEN duplicate_object THEN
                -- Constraint already exists, skip
                CONTINUE;
            WHEN OTHERS THEN
                -- Log error but continue with other constraints
                RAISE NOTICE 'Failed to create constraint %: %', constraint_record.constraint_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;
    
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Fix check_schema_exists function
-- =====================================================

DROP FUNCTION IF EXISTS check_schema_exists(TEXT);

CREATE OR REPLACE FUNCTION check_schema_exists(schema_name_param TEXT) 
RETURNS boolean AS $$
BEGIN
    RETURN EXISTS(
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = schema_name_param
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Fix get_tenant_by_subdomain return type mismatch
-- =====================================================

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
        t.id as tenant_id,
        t.name as tenant_name,
        t.mode as tenant_mode,
        t.subscription_tier,
        t.status,
        t.schema_name,
        t.settings,
        t.features
    FROM public.tenants t
    WHERE t.subdomain = subdomain_input
    AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- Fix list_active_tenants return type mismatch
-- =====================================================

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
        t.id as tenant_id,
        t.name as tenant_name,
        t.subdomain,
        t.mode as tenant_mode,
        t.subscription_tier,
        t.schema_name,
        t.created_at
    FROM public.tenants t
    WHERE t.status = 'active'
    ORDER BY t.created_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
