-- =====================================================
-- HSA SCHEMA MANAGEMENT FUNCTIONS
-- =====================================================
-- This migration creates all the functions needed for
-- schema cloning, tenant provisioning, and management
-- =====================================================

-- =====================================================
-- SCHEMA CLONING FUNCTION (Enhanced)
-- =====================================================

CREATE OR REPLACE FUNCTION clone_schema(
    source_schema TEXT,
    target_schema TEXT
) RETURNS void AS $$
DECLARE
    object_record RECORD;
    buffer TEXT;
    constraint_record RECORD;
    index_record RECORD;
BEGIN
    -- Validate inputs
    IF source_schema IS NULL OR target_schema IS NULL THEN
        RAISE EXCEPTION 'Source and target schema names cannot be null';
    END IF;
    
    -- Check if source schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = source_schema) THEN
        RAISE EXCEPTION 'Source schema % does not exist', source_schema;
    END IF;
    
    -- Create new schema
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', target_schema);
    
    -- Set search path for the new schema
    EXECUTE format('SET search_path TO %I, public', target_schema);
    
    -- Clone tables with structure only
    FOR object_record IN
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = source_schema
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        -- Create table with columns, defaults, and check constraints
        buffer := format('CREATE TABLE %I.%I (LIKE %I.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES)',
            target_schema, object_record.table_name,
            source_schema, object_record.table_name);
        EXECUTE buffer;
        
        -- Copy data from reference tables (priorities, categories)
        IF object_record.table_name IN ('ticket_priorities', 'ticket_categories') THEN
            buffer := format('INSERT INTO %I.%I SELECT * FROM %I.%I',
                target_schema, object_record.table_name,
                source_schema, object_record.table_name);
            EXECUTE buffer;
        END IF;
    END LOOP;
    
    -- Recreate foreign key constraints
    FOR constraint_record IN
        SELECT 
            tc.constraint_name,
            tc.table_name,
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name,
            rc.update_rule,
            rc.delete_rule
        FROM information_schema.table_constraints AS tc 
        JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
        JOIN information_schema.referential_constraints AS rc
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
        EXCEPTION WHEN duplicate_object THEN
            -- Constraint already exists, skip
            CONTINUE;
        END;
    END LOOP;
    
    -- Clone functions
    FOR object_record IN
        SELECT 
            p.proname as function_name,
            pg_get_functiondef(p.oid) as function_def
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = source_schema
        AND p.proname NOT LIKE 'pg_%'
    LOOP
        -- Replace schema references in function definition
        buffer := replace(object_record.function_def, source_schema || '.', target_schema || '.');
        
        BEGIN
            EXECUTE buffer;
        EXCEPTION WHEN duplicate_function THEN
            -- Function already exists, skip
            CONTINUE;
        END;
    END LOOP;
    
    -- Clone triggers
    FOR object_record IN
        SELECT DISTINCT
            t.trigger_name,
            t.event_object_table,
            t.action_timing,
            t.event_manipulation,
            p.proname as function_name
        FROM information_schema.triggers t
        JOIN pg_trigger pt ON pt.tgname = t.trigger_name
        JOIN pg_proc p ON p.oid = pt.tgfoid
        WHERE t.trigger_schema = source_schema
        AND t.trigger_name NOT LIKE 'pg_%'
    LOOP
        buffer := format('CREATE TRIGGER %I %s %s ON %I.%I FOR EACH ROW EXECUTE FUNCTION %s()',
            object_record.trigger_name,
            object_record.action_timing,
            object_record.event_manipulation,
            target_schema,
            object_record.event_object_table,
            object_record.function_name);
        
        BEGIN
            EXECUTE buffer;
        EXCEPTION WHEN duplicate_object THEN
            -- Trigger already exists, skip
            CONTINUE;
        END;
    END LOOP;
    
    -- Reset search path
    SET search_path TO public;
    
    RAISE NOTICE 'Schema % successfully cloned to %', source_schema, target_schema;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- TENANT MANAGEMENT FUNCTIONS
-- =====================================================

-- Function to create a new tenant with complete setup
CREATE OR REPLACE FUNCTION create_tenant(
    tenant_name TEXT,
    subdomain_input TEXT,
    tenant_mode TEXT DEFAULT 'single',
    subscription_tier_input TEXT DEFAULT 'basic'
) RETURNS TABLE(
    tenant_id UUID,
    schema_name TEXT,
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    new_tenant_id UUID;
    schema_name_generated TEXT;
    tenant_record RECORD;
BEGIN
    -- Validate inputs
    IF tenant_name IS NULL OR LENGTH(tenant_name) < 2 THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Tenant name must be at least 2 characters'::TEXT;
        RETURN;
    END IF;
    
    IF subdomain_input IS NULL OR subdomain_input !~ '^[a-z0-9]+([a-z0-9\-]*[a-z0-9])?$' THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Invalid subdomain format'::TEXT;
        RETURN;
    END IF;
    
    -- Check if subdomain already exists
    IF EXISTS (SELECT 1 FROM public.tenants WHERE subdomain = subdomain_input) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Subdomain already exists'::TEXT;
        RETURN;
    END IF;
    
    -- Generate schema name
    schema_name_generated := 'tenant_' || replace(subdomain_input, '-', '_');
    
    -- Check if schema already exists
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schemata.schema_name = schema_name_generated) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Schema already exists'::TEXT;
        RETURN;
    END IF;
    
    BEGIN
        -- Create tenant record
        INSERT INTO public.tenants (name, subdomain, schema_name, mode, subscription_tier)
        VALUES (tenant_name, subdomain_input, schema_name_generated, tenant_mode, subscription_tier_input)
        RETURNING id INTO new_tenant_id;
        
        -- Clone template schema
        PERFORM clone_schema('template', schema_name_generated);
        
        -- Add multi-tenant support if needed
        IF tenant_mode = 'multi' THEN
            PERFORM add_multi_tenant_support(schema_name_generated);
        END IF;
        
        -- Return success
        RETURN QUERY SELECT new_tenant_id, schema_name_generated, true, 'Tenant created successfully'::TEXT;
        
    EXCEPTION WHEN OTHERS THEN
        -- Rollback on error
        DELETE FROM public.tenants WHERE id = new_tenant_id;
        PERFORM drop_schema_cascade(schema_name_generated);
        
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Function to safely delete a tenant and its schema
CREATE OR REPLACE FUNCTION delete_tenant(tenant_id_input UUID)
RETURNS TABLE(success BOOLEAN, message TEXT) AS $$
DECLARE
    tenant_record RECORD;
BEGIN
    -- Get tenant info
    SELECT * INTO tenant_record FROM public.tenants WHERE id = tenant_id_input;
    
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Tenant not found'::TEXT;
        RETURN;
    END IF;
    
    BEGIN
        -- Drop the schema
        EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', tenant_record.schema_name);
        
        -- Delete tenant record
        DELETE FROM public.tenants WHERE id = tenant_id_input;
        
        RETURN QUERY SELECT true, 'Tenant deleted successfully'::TEXT;
        
    EXCEPTION WHEN OTHERS THEN
        RETURN QUERY SELECT false, SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Function to add multi-tenant support (locations table)
CREATE OR REPLACE FUNCTION add_multi_tenant_support(schema_name_input TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format('SET search_path TO %I, public', schema_name_input);
    
    -- Create locations table
    EXECUTE '
        CREATE TABLE IF NOT EXISTS locations (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR(255) NOT NULL CHECK (LENGTH(name) >= 2),
            code VARCHAR(50) UNIQUE,
            address TEXT,
            settings JSONB DEFAULT ''{}'' NOT NULL,
            is_active BOOLEAN DEFAULT true NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
            updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
        )';
    
    -- Add location references to existing tables
    EXECUTE 'ALTER TABLE tickets ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES locations(id) ON DELETE SET NULL';
    EXECUTE 'ALTER TABLE users ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES locations(id) ON DELETE SET NULL';
    
    -- Create indexes
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_tickets_location ON tickets(location_id)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_users_location ON users(location_id)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_locations_code ON locations(code)';
    
    -- Add updated_at trigger
    EXECUTE 'CREATE TRIGGER update_locations_updated_at BEFORE UPDATE ON locations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()';
    
    SET search_path TO public;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- UTILITY FUNCTIONS
-- =====================================================

-- Function to set tenant context (for use in applications)
CREATE OR REPLACE FUNCTION set_tenant_context(tenant_schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Validate schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = tenant_schema_name) THEN
        RAISE EXCEPTION 'Schema % does not exist', tenant_schema_name;
    END IF;
    
    -- Set config for the session
    PERFORM set_config('app.current_tenant', tenant_schema_name, true);
    EXECUTE format('SET search_path TO %I, public', tenant_schema_name);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tenant info by subdomain
CREATE OR REPLACE FUNCTION get_tenant_by_subdomain(subdomain_input TEXT)
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    tenant_mode TEXT,
    status TEXT,
    subscription_tier TEXT,
    settings JSONB,
    features JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id, 
        t.name, 
        t.schema_name, 
        t.mode, 
        t.status,
        t.subscription_tier,
        t.settings,
        t.features
    FROM public.tenants t
    WHERE t.subdomain = subdomain_input
    AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to list all active tenants
CREATE OR REPLACE FUNCTION list_active_tenants()
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    subdomain TEXT,
    schema_name TEXT,
    tenant_mode TEXT,
    subscription_tier TEXT,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id, 
        t.name, 
        t.subdomain,
        t.schema_name, 
        t.mode, 
        t.subscription_tier,
        t.created_at
    FROM public.tenants t
    WHERE t.status = 'active'
    ORDER BY t.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to safely drop a schema
CREATE OR REPLACE FUNCTION drop_schema_cascade(schema_name_input TEXT) 
RETURNS void AS $$
BEGIN
    EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', schema_name_input);
END;
$$ LANGUAGE plpgsql;
