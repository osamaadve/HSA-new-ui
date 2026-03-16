-- =====================================================
-- UPDATE clone_schema FUNCTION - SEED DEFAULT CONTACT LIST
-- =====================================================
-- Adds automatic seeding of the "العملاء المعتمدون" (AI Recognized Customers)
-- contact list for each new tenant during schema cloning.
-- =====================================================

CREATE OR REPLACE FUNCTION public.clone_schema(
    source_schema TEXT,
    target_schema TEXT,
    include_data BOOLEAN DEFAULT false,
    data_tables TEXT[] DEFAULT ARRAY[]::TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    object_record RECORD;
    constraint_record RECORD;
    trigger_record RECORD;
    seq_record RECORD;
    view_record RECORD;
    policy_record RECORD;
    func_record RECORD;
    buffer TEXT;
    table_count INTEGER := 0;
    index_count INTEGER := 0;
    constraint_count INTEGER := 0;
    data_copy_count INTEGER := 0;
    sequence_count INTEGER := 0;
    view_count INTEGER := 0;
    policy_count INTEGER := 0;
    function_count INTEGER := 0;
    trigger_count INTEGER := 0;
    realtime_table_count INTEGER := 0;
    copied_tables TEXT[] := ARRAY[]::TEXT[];
BEGIN
    -- =========================================
    -- VALIDATION
    -- =========================================

    IF source_schema IS NULL OR source_schema = '' THEN
        RAISE EXCEPTION 'Source schema name cannot be null or empty';
    END IF;

    IF target_schema IS NULL OR target_schema = '' THEN
        RAISE EXCEPTION 'Target schema name cannot be null or empty';
    END IF;

    IF NOT public.check_schema_exists(source_schema) THEN
        RAISE EXCEPTION 'Source schema "%" does not exist', source_schema;
    END IF;

    IF public.check_schema_exists(target_schema) THEN
        RAISE EXCEPTION 'Target schema "%" already exists. Cannot overwrite existing schema.', target_schema;
    END IF;

    -- =========================================
    -- CREATE TARGET SCHEMA
    -- =========================================

    EXECUTE format('CREATE SCHEMA %I', target_schema);
    RAISE NOTICE 'Created schema: %', target_schema;

    -- =========================================
    -- CLONE SEQUENCES FIRST
    -- =========================================

    FOR seq_record IN
        SELECT 
            sequencename,
            COALESCE(start_value, 1) as start_value,
            COALESCE(min_value, 1) as min_value,
            COALESCE(max_value, 9223372036854775807) as max_value,
            COALESCE(increment_by, 1) as increment_by,
            COALESCE(cache_size, 1) as cache_size
        FROM pg_sequences
        WHERE schemaname = source_schema
    LOOP
        buffer := format(
            'CREATE SEQUENCE IF NOT EXISTS %I.%I INCREMENT BY %s MINVALUE %s MAXVALUE %s START WITH %s CACHE %s',
            target_schema, seq_record.sequencename, 
            seq_record.increment_by, seq_record.min_value, 
            seq_record.max_value, seq_record.start_value, seq_record.cache_size
        );
        BEGIN
            EXECUTE buffer;
            sequence_count := sequence_count + 1;
        EXCEPTION WHEN duplicate_table THEN
            NULL;
        END;
    END LOOP;

    RAISE NOTICE 'Created % sequences', sequence_count;

    -- =========================================
    -- CLONE TABLES WITH STRUCTURE
    -- =========================================

    FOR object_record IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = source_schema
        AND tablename NOT LIKE 'pg_%'
        ORDER BY tablename
    LOOP
        buffer := format(
            'CREATE TABLE %I.%I (LIKE %I.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES INCLUDING COMMENTS)',
            target_schema, object_record.tablename,
            source_schema, object_record.tablename
        );

        BEGIN
            EXECUTE buffer;
            table_count := table_count + 1;
            RAISE NOTICE 'Created table: %.%', target_schema, object_record.tablename;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to create table %.%: %', target_schema, object_record.tablename, SQLERRM;
        END;

        -- Fix sequence defaults to point to new schema
        FOR constraint_record IN
            SELECT column_name, column_default
            FROM information_schema.columns
            WHERE table_schema = target_schema
                AND table_name = object_record.tablename
                AND column_default IS NOT NULL
                AND column_default LIKE '%' || source_schema || '%'
        LOOP
            buffer := replace(constraint_record.column_default, source_schema, target_schema);
            EXECUTE format(
                'ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT %s',
                target_schema, object_record.tablename, constraint_record.column_name, buffer
            );
        END LOOP;

        -- Copy data for tables in the data_tables array if include_data is true
        IF include_data AND object_record.tablename = ANY(data_tables) THEN
            buffer := format(
                'INSERT INTO %I.%I SELECT * FROM %I.%I',
                target_schema, object_record.tablename,
                source_schema, object_record.tablename
            );

            BEGIN
                EXECUTE buffer;
                data_copy_count := data_copy_count + 1;
                copied_tables := array_append(copied_tables, object_record.tablename);
                RAISE NOTICE 'Copied data to: %.%', target_schema, object_record.tablename;
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'Failed to copy data to %.%: %', target_schema, object_record.tablename, SQLERRM;
            END;
        END IF;
    END LOOP;

    -- =========================================
    -- RECREATE FOREIGN KEY CONSTRAINTS
    -- =========================================

    FOR constraint_record IN
        SELECT
            con.conname AS constraint_name,
            src_cl.relname AS source_table,
            tgt_cl.relname AS target_table,
            con.conkey AS source_col_nums,
            con.confkey AS target_col_nums,
            CASE con.confupdtype
                WHEN 'a' THEN 'NO ACTION'
                WHEN 'r' THEN 'RESTRICT'
                WHEN 'c' THEN 'CASCADE'
                WHEN 'n' THEN 'SET NULL'
                WHEN 'd' THEN 'SET DEFAULT'
                ELSE 'NO ACTION'
            END AS on_update,
            CASE con.confdeltype
                WHEN 'a' THEN 'NO ACTION'
                WHEN 'r' THEN 'RESTRICT'
                WHEN 'c' THEN 'CASCADE'
                WHEN 'n' THEN 'SET NULL'
                WHEN 'd' THEN 'SET DEFAULT'
                ELSE 'NO ACTION'
            END AS on_delete,
            src_cl.oid AS source_table_oid,
            tgt_cl.oid AS target_table_oid
        FROM pg_constraint con
        JOIN pg_class src_cl ON con.conrelid = src_cl.oid
        JOIN pg_namespace src_ns ON src_cl.relnamespace = src_ns.oid
        JOIN pg_class tgt_cl ON con.confrelid = tgt_cl.oid
        WHERE con.contype = 'f'
            AND src_ns.nspname = source_schema
        ORDER BY src_cl.relname, con.conname
    LOOP
        DECLARE
            source_cols TEXT;
            target_cols TEXT;
        BEGIN
            SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
            INTO source_cols
            FROM unnest(constraint_record.source_col_nums) WITH ORDINALITY AS cols(attnum, ord)
            JOIN pg_attribute ON attrelid = constraint_record.source_table_oid AND pg_attribute.attnum = cols.attnum;

            SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
            INTO target_cols
            FROM unnest(constraint_record.target_col_nums) WITH ORDINALITY AS cols(attnum, ord)
            JOIN pg_attribute ON attrelid = constraint_record.target_table_oid AND pg_attribute.attnum = cols.attnum;

            buffer := format(
                'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%s) REFERENCES %I.%I(%s) ON UPDATE %s ON DELETE %s',
                target_schema, constraint_record.source_table,
                constraint_record.constraint_name,
                source_cols,
                target_schema, constraint_record.target_table,
                target_cols,
                constraint_record.on_update,
                constraint_record.on_delete
            );

            EXECUTE buffer;
            constraint_count := constraint_count + 1;
        EXCEPTION
            WHEN duplicate_object THEN
                NULL;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create FK constraint %: %', constraint_record.constraint_name, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Created % foreign key constraints', constraint_count;

    -- =========================================
    -- CLONE VIEWS
    -- =========================================

    FOR view_record IN
        SELECT viewname, definition
        FROM pg_views
        WHERE schemaname = source_schema
    LOOP
        -- Only replace schema-qualified references, not all occurrences of schema name
        buffer := view_record.definition;
        buffer := replace(buffer, source_schema || '.', target_schema || '.');
        buffer := replace(buffer, '"' || source_schema || '"', '"' || target_schema || '"');
        
        buffer := format(
            'CREATE OR REPLACE VIEW %I.%I AS %s',
            target_schema, view_record.viewname,
            buffer
        );
        BEGIN
            EXECUTE buffer;
            view_count := view_count + 1;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Failed to create view %: %', view_record.viewname, SQLERRM;
        END;
    END LOOP;

    -- =========================================
    -- CLONE SCHEMA-LEVEL FUNCTIONS (RPC)
    -- =========================================

    FOR func_record IN
        SELECT 
            p.proname AS function_name,
            pg_get_functiondef(p.oid) AS definition
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = source_schema
        ORDER BY p.proname
    LOOP
        -- IMPORTANT: Only replace schema-qualified references (schema.object), not all occurrences
        -- This prevents corrupting function names that contain the source schema name
        -- e.g., "create_conversation_template" should NOT become "create_conversation_tenant_xyz"
        buffer := func_record.definition;
        
        -- Replace "schema." references (schema-qualified identifiers)
        buffer := replace(buffer, source_schema || '.', target_schema || '.');
        
        -- Replace quoted schema references: "schema" -> "target"
        buffer := replace(buffer, '"' || source_schema || '"', '"' || target_schema || '"');
        
        -- Replace CREATE FUNCTION schema.func_name - need to update the schema part only
        -- The function name in CREATE FUNCTION statement appears as: CREATE ... FUNCTION schema.name(
        buffer := regexp_replace(
            buffer,
            'FUNCTION ' || source_schema || '\.([a-z_][a-z0-9_]*)',
            'FUNCTION ' || target_schema || '.\1',
            'gi'
        );
        
        BEGIN
            EXECUTE buffer;
            function_count := function_count + 1;
            RAISE NOTICE 'Created function: %.%', target_schema, func_record.function_name;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Failed to create function %: %', func_record.function_name, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Created % functions', function_count;

    -- =========================================
    -- RECREATE TRIGGERS (*** FIXED ***)
    -- =========================================
    -- BUG FIX: Replace source_schema with target_schema in action_statement
    -- This ensures triggers call functions in the TARGET schema, not SOURCE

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
        -- *** THE FIX: Replace source schema with target schema in action_statement ***
        buffer := format(
            'CREATE TRIGGER %I %s %s ON %I.%I FOR EACH %s %s',
            trigger_record.trigger_name,
            trigger_record.action_timing,
            trigger_record.event_manipulation,
            target_schema,
            trigger_record.event_object_table,
            trigger_record.action_orientation,
            replace(trigger_record.action_statement, source_schema || '.', target_schema || '.')
        );

        BEGIN
            EXECUTE buffer;
            trigger_count := trigger_count + 1;
            RAISE NOTICE 'Created trigger: % on %.%', trigger_record.trigger_name, target_schema, trigger_record.event_object_table;
        EXCEPTION
            WHEN duplicate_object THEN
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create trigger %: %', trigger_record.trigger_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;

    RAISE NOTICE 'Created % triggers', trigger_count;

    -- =========================================
    -- ENABLE RLS ON ALL TABLES
    -- =========================================

    FOR object_record IN
        SELECT tablename FROM pg_tables WHERE schemaname = target_schema
    LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', target_schema, object_record.tablename);
    END LOOP;

    -- =========================================
    -- CLONE RLS POLICIES
    -- =========================================

    FOR policy_record IN
        SELECT 
            p.polname,
            c.relname AS tablename,
            CASE p.polcmd 
                WHEN 'r' THEN 'SELECT'
                WHEN 'a' THEN 'INSERT'
                WHEN 'w' THEN 'UPDATE'
                WHEN 'd' THEN 'DELETE'
                WHEN '*' THEN 'ALL'
            END AS command,
            CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS policy_type,
            pg_get_expr(p.polqual, p.polrelid) AS qual,
            pg_get_expr(p.polwithcheck, p.polrelid) AS with_check,
            ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(p.polroles)) AS roles
        FROM pg_policy p
        JOIN pg_class c ON p.polrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = source_schema
    LOOP
        DECLARE
            qual_clause TEXT;
            with_check_clause TEXT;
            roles_clause TEXT;
        BEGIN
            IF array_length(policy_record.roles, 1) IS NULL OR array_length(policy_record.roles, 1) = 0 THEN
                roles_clause := 'public';
            ELSE
                roles_clause := array_to_string(policy_record.roles, ', ');
            END IF;

            IF policy_record.command = 'INSERT' THEN
                with_check_clause := COALESCE(replace(policy_record.with_check, source_schema, target_schema), 'true');
                buffer := format(
                    'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s WITH CHECK (%s)',
                    policy_record.polname,
                    target_schema, policy_record.tablename,
                    policy_record.policy_type,
                    policy_record.command,
                    roles_clause,
                    with_check_clause
                );
            ELSE
                qual_clause := COALESCE(replace(policy_record.qual, source_schema, target_schema), 'true');
                
                with_check_clause := '';
                IF policy_record.with_check IS NOT NULL THEN
                    with_check_clause := ' WITH CHECK (' || replace(policy_record.with_check, source_schema, target_schema) || ')';
                END IF;
                
                buffer := format(
                    'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s USING (%s)%s',
                    policy_record.polname,
                    target_schema, policy_record.tablename,
                    policy_record.policy_type,
                    policy_record.command,
                    roles_clause,
                    qual_clause,
                    with_check_clause
                );
            END IF;
            
            EXECUTE buffer;
            policy_count := policy_count + 1;
        EXCEPTION 
            WHEN duplicate_object THEN
                NULL;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create policy %: %', policy_record.polname, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Created % RLS policies', policy_count;

    -- =========================================
    -- ENABLE SUPABASE REALTIME (PUBLICATIONS)
    -- =========================================
    
    FOR object_record IN
        SELECT c.relname
        FROM pg_publication_rel pr
        JOIN pg_class c ON pr.prrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_publication p ON p.oid = pr.prpubid
        WHERE p.pubname = 'supabase_realtime' AND n.nspname = source_schema
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.%I', target_schema, object_record.relname);
            realtime_table_count := realtime_table_count + 1;
        EXCEPTION 
            WHEN duplicate_object THEN NULL;
            WHEN undefined_object THEN NULL;
            WHEN OTHERS THEN 
                RAISE WARNING 'Failed to add %.% to realtime publication: %', target_schema, object_record.relname, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE 'Added % tables to supabase_realtime publication', realtime_table_count;

    -- =========================================
    -- GRANT PERMISSIONS
    -- =========================================

    EXECUTE format('GRANT USAGE ON SCHEMA %I TO anon, authenticated, service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO anon', target_schema);

    RAISE NOTICE 'Granted permissions on schema: %', target_schema;

    -- =========================================
    -- SEED DEFAULT DATA FOR NEW TENANT
    -- =========================================
    -- Insert AI Recognized Customers contact list
    
    BEGIN
        EXECUTE format(
            'INSERT INTO %I.contact_lists (name, description, list_type, purpose, is_active)
             VALUES (
                 ''العملاء المعتمدون'',
                 ''العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً'',
                 ''manual'',
                 ''ai_recognized'',
                 true
             )
             ON CONFLICT DO NOTHING',
            target_schema
        );
        RAISE NOTICE 'Seeded AI recognized customers contact list for schema: %', target_schema;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Failed to seed contact_lists for %: %', target_schema, SQLERRM;
    END;

    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================

    RETURN jsonb_build_object(
        'success', true,
        'source_schema', source_schema,
        'target_schema', target_schema,
        'tables_cloned', table_count,
        'sequences_cloned', sequence_count,
        'functions_cloned', function_count,
        'views_cloned', view_count,
        'triggers_cloned', trigger_count,
        'constraints_created', constraint_count,
        'policies_cloned', policy_count,
        'realtime_tables_enabled', realtime_table_count,
        'include_data', include_data,
        'data_tables_copied', data_copy_count,
        'copied_tables', to_jsonb(copied_tables),
        'message', format('Successfully cloned schema %s to %s with %s tables, %s functions, %s triggers, %s policies',
            source_schema, target_schema, table_count, function_count, trigger_count, policy_count)
    );

EXCEPTION WHEN OTHERS THEN
    IF public.check_schema_exists(target_schema) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', target_schema);
        RAISE NOTICE 'Cleaned up partially created schema: %', target_schema;
    END IF;

    RAISE EXCEPTION 'Failed to clone schema: %', SQLERRM;
END;
$function$;

COMMENT ON FUNCTION public.clone_schema(TEXT, TEXT, BOOLEAN, TEXT[]) IS 
'Clones a PostgreSQL schema including tables, sequences, functions, triggers, views, policies, and realtime configuration. 
FIXED: Now correctly replaces source schema references in trigger action_statements.
FIXED: Only replaces schema-qualified references (schema.object), not all occurrences of schema name - prevents corrupting function/view names containing "template".
NEW: Seeds default AI recognized customers contact list for each new tenant.';
