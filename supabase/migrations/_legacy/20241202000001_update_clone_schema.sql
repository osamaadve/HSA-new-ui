-- =====================================================
-- UPDATE CLONE SCHEMA FUNCTION
-- =====================================================
-- This migration updates the clone_schema function to
-- support dynamic data_tables parameter instead of
-- hardcoded table names.
-- =====================================================

-- =====================================================
-- STEP 1: DROP EXISTING FUNCTION
-- =====================================================

DROP FUNCTION IF EXISTS clone_schema(TEXT, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS clone_schema(TEXT, TEXT, BOOLEAN, TEXT[]);

-- =====================================================
-- STEP 2: CREATE UPDATED CLONE SCHEMA FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION clone_schema(
    source_schema TEXT,
    target_schema TEXT,
    include_data BOOLEAN DEFAULT true,
    data_tables TEXT[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories']
) RETURNS JSONB AS $$
DECLARE
    object_record RECORD;
    constraint_record RECORD;
    trigger_record RECORD;
    buffer TEXT;
    table_count INTEGER := 0;
    index_count INTEGER := 0;
    constraint_count INTEGER := 0;
    data_copy_count INTEGER := 0;
    copied_tables TEXT[] := ARRAY[]::TEXT[];
BEGIN
    -- =========================================
    -- VALIDATION
    -- =========================================
    
    -- Validate inputs
    IF source_schema IS NULL OR source_schema = '' THEN
        RAISE EXCEPTION 'Source schema name cannot be null or empty';
    END IF;
    
    IF target_schema IS NULL OR target_schema = '' THEN
        RAISE EXCEPTION 'Target schema name cannot be null or empty';
    END IF;
    
    -- Check if source schema exists
    IF NOT check_schema_exists(source_schema) THEN
        RAISE EXCEPTION 'Source schema "%" does not exist', source_schema;
    END IF;
    
    -- Check if target schema already exists
    IF check_schema_exists(target_schema) THEN
        RAISE EXCEPTION 'Target schema "%" already exists. Cannot overwrite existing schema.', target_schema;
    END IF;
    
    -- =========================================
    -- CREATE TARGET SCHEMA
    -- =========================================
    
    EXECUTE format('CREATE SCHEMA %I', target_schema);
    
    RAISE NOTICE 'Created schema: %', target_schema;

    -- =========================================
    -- CLONE TABLES WITH STRUCTURE
    -- =========================================
    
    -- Clone tables in dependency order (tables without FKs first)
    FOR object_record IN
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = source_schema
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        -- Create table with full structure including defaults, constraints, and indexes
        buffer := format(
            'CREATE TABLE %I.%I (LIKE %I.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES INCLUDING COMMENTS)',
            target_schema, object_record.table_name,
            source_schema, object_record.table_name
        );
        
        BEGIN
            EXECUTE buffer;
            table_count := table_count + 1;
            RAISE NOTICE 'Created table: %.%', target_schema, object_record.table_name;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to create table %.%: %', target_schema, object_record.table_name, SQLERRM;
        END;
        
        -- Copy data for tables in the data_tables array if include_data is true
        IF include_data AND object_record.table_name = ANY(data_tables) THEN
            buffer := format(
                'INSERT INTO %I.%I SELECT * FROM %I.%I',
                target_schema, object_record.table_name,
                source_schema, object_record.table_name
            );
            
            BEGIN
                EXECUTE buffer;
                data_copy_count := data_copy_count + 1;
                copied_tables := array_append(copied_tables, object_record.table_name);
                RAISE NOTICE 'Copied data to: %.%', target_schema, object_record.table_name;
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'Failed to copy data to %.%: %', target_schema, object_record.table_name, SQLERRM;
            END;
        END IF;
    END LOOP;
    
    -- =========================================
    -- RECREATE FOREIGN KEY CONSTRAINTS
    -- =========================================
    
    -- Foreign keys need to be recreated to point to the new schema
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
        -- Build FK constraint with proper schema reference
        buffer := format(
            'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I(%I) ON UPDATE %s ON DELETE %s',
            target_schema, constraint_record.table_name, 
            constraint_record.constraint_name || '_' || target_schema,
            constraint_record.column_name, 
            target_schema, constraint_record.foreign_table_name,
            constraint_record.foreign_column_name, 
            constraint_record.update_rule, 
            constraint_record.delete_rule
        );
        
        BEGIN
            EXECUTE buffer;
            constraint_count := constraint_count + 1;
        EXCEPTION 
            WHEN duplicate_object THEN
                -- Constraint already exists (from LIKE INCLUDING CONSTRAINTS), skip
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create FK constraint %: %', constraint_record.constraint_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;

    -- =========================================
    -- RECREATE TRIGGERS
    -- =========================================
    
    -- Clone triggers from source schema
    FOR trigger_record IN
        SELECT 
            trigger_name,
            event_manipulation,
            event_object_table,
            action_timing,
            action_orientation,
            action_statement
        FROM information_schema.triggers
        WHERE trigger_schema = source_schema
    LOOP
        -- Create trigger in target schema
        -- Note: We use the same trigger function from public schema
        buffer := format(
            'CREATE TRIGGER %I %s %s ON %I.%I FOR EACH %s %s',
            trigger_record.trigger_name,
            trigger_record.action_timing,
            trigger_record.event_manipulation,
            target_schema,
            trigger_record.event_object_table,
            trigger_record.action_orientation,
            trigger_record.action_statement
        );
        
        BEGIN
            EXECUTE buffer;
            RAISE NOTICE 'Created trigger: % on %.%', trigger_record.trigger_name, target_schema, trigger_record.event_object_table;
        EXCEPTION 
            WHEN duplicate_object THEN
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create trigger %: %', trigger_record.trigger_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;
    
    -- =========================================
    -- GRANT PERMISSIONS
    -- =========================================
    
    -- Grant usage on schema to authenticated role
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO authenticated', target_schema);
    
    -- Grant to service_role as well
    EXECUTE format('GRANT ALL ON SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO service_role', target_schema);
    
    RAISE NOTICE 'Granted permissions on schema: %', target_schema;
    
    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================
    
    RETURN jsonb_build_object(
        'success', true,
        'source_schema', source_schema,
        'target_schema', target_schema,
        'tables_cloned', table_count,
        'constraints_created', constraint_count,
        'include_data', include_data,
        'data_tables_copied', data_copy_count,
        'copied_tables', to_jsonb(copied_tables),
        'message', format('Successfully cloned schema %s to %s with %s tables and %s data tables copied', 
            source_schema, target_schema, table_count, data_copy_count)
    );
    
EXCEPTION WHEN OTHERS THEN
    -- Cleanup on failure - drop the partially created schema
    IF check_schema_exists(target_schema) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', target_schema);
        RAISE NOTICE 'Cleaned up partially created schema: %', target_schema;
    END IF;
    
    RAISE EXCEPTION 'Failed to clone schema: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION clone_schema(TEXT, TEXT, BOOLEAN, TEXT[]) IS 'Clone a source schema to a new target schema, with configurable data tables to copy';

-- =====================================================
-- STEP 3: GRANT EXECUTE PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION clone_schema(TEXT, TEXT, BOOLEAN, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION clone_schema(TEXT, TEXT, BOOLEAN, TEXT[]) TO service_role;

-- =====================================================
-- STEP 4: VERIFICATION
-- =====================================================

DO $$
BEGIN
    -- Verify function exists with new signature
    IF EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE p.proname = 'clone_schema'
        AND n.nspname = 'public'
        AND p.pronargs = 4
    ) THEN
        RAISE NOTICE '✓ clone_schema function updated with data_tables parameter';
    ELSE
        RAISE WARNING '✗ clone_schema function update failed';
    END IF;
END $$;
