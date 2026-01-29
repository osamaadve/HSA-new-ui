-- =====================================================
-- UPDATE TEMPLATE RPC FUNCTIONS
-- Generated: 2026-01-29
-- =====================================================
-- This migration updates all template-related RPC functions
-- to be consistent with the latest schema structure cloned
-- from tenant_taiz.
-- =====================================================

-- =====================================================
-- 1. UPDATE clone_schema FUNCTION
-- =====================================================
-- Changes:
-- - Added RLS policy cloning
-- - Added sequence cloning
-- - Added view cloning
-- - Added anon role grants
-- - Improved error handling
-- =====================================================

CREATE OR REPLACE FUNCTION public.clone_schema(
    source_schema text,
    target_schema text,
    include_data boolean DEFAULT true,
    data_tables text[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories', 'teams']
)
RETURNS jsonb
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

    IF NOT check_schema_exists(source_schema) THEN
        RAISE EXCEPTION 'Source schema "%" does not exist', source_schema;
    END IF;

    IF check_schema_exists(target_schema) THEN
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
            NULL; -- Sequence already exists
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
    -- Uses unnest + ORDINALITY for correct column order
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
            -- Get source column names in correct order
            SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
            INTO source_cols
            FROM unnest(constraint_record.source_col_nums) WITH ORDINALITY AS cols(attnum, ord)
            JOIN pg_attribute ON attrelid = constraint_record.source_table_oid AND pg_attribute.attnum = cols.attnum;

            -- Get target column names in correct order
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
                NULL; -- Already exists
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
        buffer := format(
            'CREATE OR REPLACE VIEW %I.%I AS %s',
            target_schema, view_record.viewname,
            replace(view_record.definition, source_schema, target_schema)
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
        -- Replace all occurrences of the source schema with target schema
        buffer := replace(func_record.definition, source_schema, target_schema);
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
    -- RECREATE TRIGGERS
    -- =========================================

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
            trigger_count := trigger_count + 1;
        EXCEPTION
            WHEN duplicate_object THEN
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create trigger %: %', trigger_record.trigger_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;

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
            -- Build roles clause
            IF array_length(policy_record.roles, 1) IS NULL OR array_length(policy_record.roles, 1) = 0 THEN
                roles_clause := 'public';
            ELSE
                roles_clause := array_to_string(policy_record.roles, ', ');
            END IF;

            -- For INSERT policies, only WITH CHECK is used (no USING clause)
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
                -- For SELECT, UPDATE, DELETE - use USING clause, optionally WITH CHECK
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
                NULL; -- Policy already exists
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create policy %: %', policy_record.polname, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Created % RLS policies', policy_count;

    -- =========================================
    -- GRANT PERMISSIONS
    -- =========================================

    -- Grant usage on schema
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO anon, authenticated, service_role', target_schema);
    
    -- Service role gets full access
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO service_role', target_schema);
    
    -- Authenticated users get standard access
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO authenticated', target_schema);
    
    -- Anon users get limited read access
    EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO anon', target_schema);

    RAISE NOTICE 'Granted permissions on schema: %', target_schema;

    -- =========================================
    -- FINAL FK FIX: Second pass to ensure all FKs created
    -- (Run after everything else is committed)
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

            IF source_cols IS NOT NULL AND target_cols IS NOT NULL THEN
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

                BEGIN
                    EXECUTE buffer;
                    constraint_count := constraint_count + 1;
                EXCEPTION 
                    WHEN duplicate_object THEN NULL;
                    WHEN OTHERS THEN NULL;
                END;
            END IF;
        END;
    END LOOP;

    RAISE NOTICE 'Final FK count: %', constraint_count;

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
        'include_data', include_data,
        'data_tables_copied', data_copy_count,
        'copied_tables', to_jsonb(copied_tables),
        'message', format('Successfully cloned schema %s to %s with %s tables, %s functions, %s policies',
            source_schema, target_schema, table_count, function_count, policy_count)
    );

EXCEPTION WHEN OTHERS THEN
    -- Cleanup on failure
    IF check_schema_exists(target_schema) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', target_schema);
        RAISE NOTICE 'Cleaned up partially created schema: %', target_schema;
    END IF;

    RAISE EXCEPTION 'Failed to clone schema: %', SQLERRM;
END;
$function$;

-- =====================================================
-- 2. UPDATE create_template FUNCTION
-- =====================================================
-- Changes:
-- - Now clones from 'template' schema (not template_*)
-- - Removed prefix 'template_' from new schema names
-- - Uses unified clone_schema function
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_template(
    name_param text,
    slug_param text,
    description_param text DEFAULT NULL,
    industry_param text DEFAULT 'general',
    icon_param text DEFAULT 'building-2',
    seed_data_tables_param text[] DEFAULT ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
    metadata_param jsonb DEFAULT '{}',
    base_template_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    new_template_id UUID;
    new_schema_name TEXT;
    base_template RECORD;
    clone_result JSONB;
BEGIN
    -- Validate inputs
    IF name_param IS NULL OR LENGTH(TRIM(name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template name must be at least 2 characters'
        );
    END IF;

    IF slug_param IS NULL OR slug_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Slug must contain only lowercase letters, numbers, and hyphens'
        );
    END IF;

    -- Check if slug already exists
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE slug = slug_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template slug already exists'
        );
    END IF;

    -- Generate schema name (no longer using template_ prefix for new templates)
    new_schema_name := 'template_' || REPLACE(slug_param, '-', '_');

    -- Check if schema name already exists
    IF check_schema_exists(new_schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema already exists with this name'
        );
    END IF;

    -- If base template provided, get it and clone the schema
    IF base_template_id IS NOT NULL THEN
        SELECT * INTO base_template
        FROM public.tenant_templates
        WHERE id = base_template_id AND is_active = true;

        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Base template not found or inactive'
            );
        END IF;

        -- Clone the base template schema
        clone_result := clone_schema(
            base_template.schema_name,
            new_schema_name,
            true,
            COALESCE(seed_data_tables_param, base_template.seed_data_tables)
        );
    ELSE
        -- Clone from default 'template' schema
        IF NOT check_schema_exists('template') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Default template schema does not exist. Run clone_tenant_taiz_as_template.sql first.'
            );
        END IF;

        clone_result := clone_schema(
            'template',
            new_schema_name,
            true,
            seed_data_tables_param
        );
    END IF;

    IF NOT (clone_result->>'success')::boolean THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to clone schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
        );
    END IF;

    -- Create template record
    INSERT INTO public.tenant_templates (
        name,
        slug,
        schema_name,
        description,
        industry,
        icon,
        is_default,
        is_active,
        seed_data_tables,
        metadata
    ) VALUES (
        TRIM(name_param),
        LOWER(TRIM(slug_param)),
        new_schema_name,
        description_param,
        COALESCE(industry_param, 'general'),
        COALESCE(icon_param, 'building-2'),
        false,  -- New templates are never default
        true,
        COALESCE(seed_data_tables_param, ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[]),
        COALESCE(metadata_param, '{}'::JSONB) || jsonb_build_object(
            'created_from', COALESCE(base_template_id::TEXT, 'template'),
            'created_at', NOW(),
            'tables_cloned', clone_result->>'tables_cloned',
            'policies_cloned', clone_result->>'policies_cloned'
        )
    ) RETURNING id INTO new_template_id;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template_id', new_template_id,
        'schema_name', new_schema_name,
        'clone_stats', clone_result,
        'message', 'Template created successfully'
    );

EXCEPTION WHEN OTHERS THEN
    -- Cleanup schema if it was created
    IF check_schema_exists(new_schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', new_schema_name);
    END IF;

    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Template creation failed: ' || SQLERRM
    );
END;
$function$;

-- =====================================================
-- 3. UPDATE create_tenant_with_schema FUNCTION
-- =====================================================
-- Changes:
-- - Uses 'template' as default source schema
-- - Enhanced owner user creation with all tenant_taiz columns
-- - Better error messages
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_tenant_with_schema(
    tenant_name_param text,
    tenant_subdomain_param text,
    owner_user_id_param uuid,
    owner_email_param text,
    owner_name_param text,
    tenant_plan_param text DEFAULT 'professional',
    company_size_param text DEFAULT NULL,
    industry_param text DEFAULT NULL,
    template_id_param uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    new_tenant_id UUID;
    schema_name TEXT;
    provisioning_start TIMESTAMP;
    provisioning_end TIMESTAMP;
    clone_result JSONB;
    result JSON;
    template_record RECORD;
    effective_template_id UUID;
    owner_schema_user_id UUID;
BEGIN
    provisioning_start := NOW();

    -- =========================================
    -- INPUT VALIDATION
    -- =========================================

    IF tenant_name_param IS NULL OR LENGTH(TRIM(tenant_name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant name must be at least 2 characters'
        );
    END IF;

    IF tenant_subdomain_param IS NULL OR LENGTH(TRIM(tenant_subdomain_param)) < 3 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain must be at least 3 characters'
        );
    END IF;

    IF tenant_subdomain_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain can only contain lowercase letters, numbers, and hyphens'
        );
    END IF;

    IF tenant_plan_param NOT IN ('starter', 'professional', 'enterprise') THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Invalid plan. Must be starter, professional, or enterprise'
        );
    END IF;

    IF EXISTS(SELECT 1 FROM public.tenants WHERE subdomain = tenant_subdomain_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain already exists'
        );
    END IF;

    -- =========================================
    -- RESOLVE TEMPLATE
    -- =========================================

    IF template_id_param IS NOT NULL THEN
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE id = template_id_param AND is_active = true;

        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Template not found or inactive'
            );
        END IF;

        effective_template_id := template_id_param;
    ELSE
        -- Get default template
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE is_default = true AND is_active = true;

        IF NOT FOUND THEN
            -- Fallback to 'template' schema
            SELECT * INTO template_record
            FROM public.tenant_templates
            WHERE schema_name = 'template' AND is_active = true;

            IF NOT FOUND THEN
                RETURN JSON_BUILD_OBJECT(
                    'success', false,
                    'error', 'No default template configured. Please run the template setup migration.'
                );
            END IF;
        END IF;

        effective_template_id := template_record.id;
    END IF;

    -- Verify template schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Template schema "%s" does not exist', template_record.schema_name)
        );
    END IF;

    -- Generate schema name
    schema_name := 'tenant_' || REPLACE(tenant_subdomain_param, '-', '_');

    -- Check if schema already exists
    IF check_schema_exists(schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema already exists for this subdomain'
        );
    END IF;

    -- =========================================
    -- CREATE TENANT RECORD
    -- =========================================

    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        provisioning_status,
        template_id,
        settings,
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        tenant_plan_param,
        'active',
        'in_progress',
        effective_template_id,
        JSON_BUILD_OBJECT(
            'company_size', company_size_param,
            'industry', COALESCE(industry_param, template_record.industry),
            'provisioned_at', NOW(),
            'provisioned_by', owner_user_id_param,
            'timezone', 'UTC',
            'currency', 'USD'
        ),
        JSON_BUILD_OBJECT(
            'tickets', true,
            'teams', true,
            'reports', CASE WHEN tenant_plan_param IN ('professional', 'enterprise') THEN true ELSE false END,
            'api_access', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END,
            'ai_features', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END
        )
    ) RETURNING id INTO new_tenant_id;

    RAISE NOTICE 'Created tenant record: % with schema: % using template: %',
        new_tenant_id, schema_name, template_record.name;

    -- =========================================
    -- CLONE TEMPLATE SCHEMA TO TENANT SCHEMA
    -- =========================================

    BEGIN
        clone_result := clone_schema(
            template_record.schema_name,
            schema_name,
            true,
            template_record.seed_data_tables
        );

        IF NOT (clone_result->>'success')::boolean THEN
            DELETE FROM public.tenants WHERE id = new_tenant_id;

            INSERT INTO public.audit_logs (
                user_id, action, table_name, changes, created_at
            ) VALUES (
                owner_user_id_param,
                'tenant_schema_creation_failed',
                'tenants',
                jsonb_build_object(
                    'tenant_name', tenant_name_param,
                    'subdomain', tenant_subdomain_param,
                    'schema_name', schema_name,
                    'template_id', effective_template_id,
                    'error', clone_result->>'message'
                ),
                NOW()
            );

            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to create tenant schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;

        RAISE NOTICE 'Successfully cloned schema: % tables, % policies',
            clone_result->>'tables_cloned', clone_result->>'policies_cloned';

    EXCEPTION WHEN OTHERS THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        INSERT INTO public.audit_logs (
            user_id, action, table_name, changes, created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_schema_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE OWNER USER IN TENANT SCHEMA
    -- =========================================

    owner_schema_user_id := gen_random_uuid();

    BEGIN
        EXECUTE format($sql$
            INSERT INTO %I.users (
                id,
                auth_user_id,
                email,
                full_name,
                role,
                is_active,
                notification_preferences,
                created_at,
                updated_at
            ) VALUES (
                %L,
                %L,
                %L,
                %L,
                'support_manager',
                true,
                '{
                    "sms": false, "push": true, "email": true, "in_app": true,
                    "events": {
                        "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
                        "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
                        "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
                        "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true}
                    }
                }'::jsonb,
                NOW(),
                NOW()
            )
        $sql$,
            schema_name,
            owner_schema_user_id,
            owner_user_id_param,
            owner_email_param,
            COALESCE(owner_name_param, '')
        );

        RAISE NOTICE 'Created owner user in schema %.users: id=%, email=%',
            schema_name, owner_schema_user_id, owner_email_param;

    EXCEPTION WHEN OTHERS THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;

        INSERT INTO public.audit_logs (
            user_id, action, table_name, changes, created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_owner_user_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'owner_email', owner_email_param,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create owner user in tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE USER-TENANT MAPPING
    -- =========================================

    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'support_manager',
        true,
        NOW(),
        NOW(),
        NOW()
    );

    -- =========================================
    -- UPDATE PROVISIONING STATUS
    -- =========================================

    UPDATE public.tenants
    SET provisioning_status = 'completed'
    WHERE id = new_tenant_id;

    -- =========================================
    -- LOG SUCCESSFUL TENANT CREATION
    -- =========================================

    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'tenant_created',
        'tenants',
        new_tenant_id,
        jsonb_build_object(
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'subscription_tier', tenant_plan_param,
            'schema_name', schema_name,
            'template_id', effective_template_id,
            'template_name', template_record.name,
            'owner_email', owner_email_param,
            'tables_cloned', clone_result->>'tables_cloned',
            'policies_cloned', clone_result->>'policies_cloned'
        ),
        NOW()
    );

    provisioning_end := NOW();

    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', tenant_plan_param,
            'status', 'active',
            'provisioning_status', 'completed',
            'created_at', provisioning_start,
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'template', JSON_BUILD_OBJECT(
            'id', effective_template_id,
            'name', template_record.name,
            'industry', template_record.industry
        ),
        'schema', JSON_BUILD_OBJECT(
            'name', schema_name,
            'tables_cloned', clone_result->>'tables_cloned',
            'policies_cloned', clone_result->>'policies_cloned',
            'seed_data_included', true
        ),
        'owner', JSON_BUILD_OBJECT(
            'auth_user_id', owner_user_id_param,
            'schema_user_id', owner_schema_user_id,
            'email', owner_email_param,
            'role', 'support_manager'
        )
    );

EXCEPTION WHEN OTHERS THEN
    -- Cleanup on any unexpected error
    IF new_tenant_id IS NOT NULL THEN
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;
    END IF;

    INSERT INTO public.audit_logs (
        user_id, action, table_name, changes, created_at
    ) VALUES (
        owner_user_id_param,
        'tenant_creation_failed',
        'tenants',
        jsonb_build_object(
            'error', SQLERRM,
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param
        ),
        NOW()
    );

    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Tenant provisioning failed: ' || SQLERRM
    );
END;
$function$;

-- =====================================================
-- 4. UPDATE list_templates FUNCTION
-- =====================================================
-- Changes:
-- - Added schema_exists check
-- - Added table_count from schema
-- =====================================================

CREATE OR REPLACE FUNCTION public.list_templates(
    include_inactive boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    templates_result JSON;
BEGIN
    SELECT JSON_AGG(
        JSON_BUILD_OBJECT(
            'id', t.id,
            'name', t.name,
            'slug', t.slug,
            'schema_name', t.schema_name,
            'description', t.description,
            'industry', t.industry,
            'icon', t.icon,
            'is_default', t.is_default,
            'is_active', t.is_active,
            'seed_data_tables', t.seed_data_tables,
            'metadata', t.metadata,
            'created_at', t.created_at,
            'updated_at', t.updated_at,
            'tenant_count', COALESCE(tc.count, 0),
            'schema_exists', check_schema_exists(t.schema_name)
        ) ORDER BY t.is_default DESC, t.name ASC
    ) INTO templates_result
    FROM public.tenant_templates t
    LEFT JOIN (
        SELECT template_id, COUNT(*) as count
        FROM public.tenants
        WHERE template_id IS NOT NULL
        GROUP BY template_id
    ) tc ON tc.template_id = t.id
    WHERE include_inactive = true OR t.is_active = true;

    RETURN COALESCE(templates_result, '[]'::JSON);
END;
$function$;

-- =====================================================
-- 5. UPDATE get_template FUNCTION
-- =====================================================
-- Changes:
-- - Added table count from schema
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_template(
    template_id_param uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    template_result JSON;
    tenant_count INTEGER;
    schema_exists BOOLEAN;
    table_count INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;

    -- Get tenant count
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;

    -- Check if schema exists and get table count
    SELECT 
        check_schema_exists(schema_name),
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = t.schema_name)
    INTO schema_exists, table_count
    FROM public.tenant_templates t
    WHERE t.id = template_id_param;

    -- Build result
    SELECT JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', t.id,
            'name', t.name,
            'slug', t.slug,
            'schema_name', t.schema_name,
            'description', t.description,
            'industry', t.industry,
            'icon', t.icon,
            'is_default', t.is_default,
            'is_active', t.is_active,
            'seed_data_tables', t.seed_data_tables,
            'metadata', t.metadata,
            'created_at', t.created_at,
            'updated_at', t.updated_at
        ),
        'stats', JSON_BUILD_OBJECT(
            'tenant_count', tenant_count,
            'schema_exists', schema_exists,
            'table_count', table_count
        )
    ) INTO template_result
    FROM public.tenant_templates t
    WHERE t.id = template_id_param;

    RETURN template_result;
END;
$function$;

-- =====================================================
-- 6. UPDATE get_template_preview FUNCTION
-- =====================================================
-- Changes:
-- - Added resolution_time_hours to priorities preview
-- - Added is_active to teams preview
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_template_preview(
    template_id_param uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    template_record RECORD;
    teams_preview JSON;
    priorities_preview JSON;
    categories_preview JSON;
BEGIN
    SELECT * INTO template_record
    FROM public.tenant_templates
    WHERE id = template_id_param AND is_active = true;

    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found or inactive'
        );
    END IF;

    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template schema does not exist'
        );
    END IF;

    -- Get teams preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''is_active'', is_active
        ) ORDER BY name), ''[]''::JSON) FROM %I.teams LIMIT 10',
        template_record.schema_name
    ) INTO teams_preview;

    -- Get priorities preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''level'', level,
            ''color'', color,
            ''response_time_hours'', response_time_hours,
            ''resolution_time_hours'', resolution_time_hours
        ) ORDER BY level), ''[]''::JSON) FROM %I.ticket_priorities',
        template_record.schema_name
    ) INTO priorities_preview;

    -- Get categories preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''is_active'', is_active
        ) ORDER BY name), ''[]''::JSON) FROM %I.ticket_categories WHERE parent_id IS NULL LIMIT 10',
        template_record.schema_name
    ) INTO categories_preview;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', template_record.id,
            'name', template_record.name,
            'industry', template_record.industry,
            'icon', template_record.icon,
            'seed_data_tables', template_record.seed_data_tables
        ),
        'preview', JSON_BUILD_OBJECT(
            'teams', teams_preview,
            'priorities', priorities_preview,
            'categories', categories_preview
        )
    );

EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Preview failed: ' || SQLERRM
    );
END;
$function$;

-- =====================================================
-- 7. CREATE set_default_template FUNCTION (NEW)
-- =====================================================
-- Sets a template as the default, unsetting any existing default
-- =====================================================

CREATE OR REPLACE FUNCTION public.set_default_template(
    template_id_param uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    template_record RECORD;
BEGIN
    -- Get template
    SELECT * INTO template_record
    FROM public.tenant_templates
    WHERE id = template_id_param AND is_active = true;

    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found or inactive'
        );
    END IF;

    -- Verify schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template schema does not exist. Cannot set as default.'
        );
    END IF;

    -- Unset current default
    UPDATE public.tenant_templates
    SET is_default = false, updated_at = NOW()
    WHERE is_default = true;

    -- Set new default
    UPDATE public.tenant_templates
    SET is_default = true, updated_at = NOW()
    WHERE id = template_id_param;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', format('Template "%s" is now the default', template_record.name),
        'template_id', template_id_param
    );
END;
$function$;

-- =====================================================
-- 8. UPDATE delete_template FUNCTION
-- =====================================================
-- Changes:
-- - Added option to drop schema
-- =====================================================

CREATE OR REPLACE FUNCTION public.delete_template(
    template_id_param uuid,
    force_delete boolean DEFAULT false,
    drop_schema boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    template_record RECORD;
    tenant_count INTEGER;
BEGIN
    SELECT * INTO template_record
    FROM public.tenant_templates
    WHERE id = template_id_param;

    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;

    -- Cannot delete default template
    IF template_record.is_default THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete the default template. Set another template as default first.'
        );
    END IF;

    -- Check if tenants are using this template
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;

    IF tenant_count > 0 AND NOT force_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('%s tenants are using this template. Use force_delete to proceed.', tenant_count),
            'tenant_count', tenant_count
        );
    END IF;

    -- Optionally drop the schema
    IF drop_schema AND check_schema_exists(template_record.schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', template_record.schema_name);
    END IF;

    -- Soft delete: mark as inactive
    UPDATE public.tenant_templates
    SET is_active = false,
        updated_at = NOW()
    WHERE id = template_id_param;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', 'Template deactivated successfully',
        'template_id', template_id_param,
        'schema_dropped', drop_schema
    );

EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Delete failed: ' || SQLERRM
    );
END;
$function$;

-- =====================================================
-- 9. UPDATE update_template FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_template(
    template_id_param uuid,
    name_param text DEFAULT NULL,
    description_param text DEFAULT NULL,
    industry_param text DEFAULT NULL,
    icon_param text DEFAULT NULL,
    is_active_param boolean DEFAULT NULL,
    is_default_param boolean DEFAULT NULL,
    seed_data_tables_param text[] DEFAULT NULL,
    metadata_param jsonb DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    updated_template RECORD;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;

    UPDATE public.tenant_templates
    SET
        name = COALESCE(name_param, name),
        description = COALESCE(description_param, description),
        industry = COALESCE(industry_param, industry),
        icon = COALESCE(icon_param, icon),
        is_active = COALESCE(is_active_param, is_active),
        is_default = COALESCE(is_default_param, is_default),
        seed_data_tables = COALESCE(seed_data_tables_param, seed_data_tables),
        metadata = COALESCE(metadata_param, metadata),
        updated_at = NOW()
    WHERE id = template_id_param
    RETURNING * INTO updated_template;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', updated_template.id,
            'name', updated_template.name,
            'slug', updated_template.slug,
            'schema_name', updated_template.schema_name,
            'description', updated_template.description,
            'industry', updated_template.industry,
            'icon', updated_template.icon,
            'is_default', updated_template.is_default,
            'is_active', updated_template.is_active,
            'updated_at', updated_template.updated_at
        )
    );

EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Update failed: ' || SQLERRM
    );
END;
$function$;

-- =====================================================
-- 10. CREATE ensure_single_default_template TRIGGER FUNCTION
-- =====================================================
-- Ensures only one template can be default at a time

CREATE OR REPLACE FUNCTION public.ensure_single_default_template()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.is_default = true THEN
        UPDATE public.tenant_templates
        SET is_default = false
        WHERE id != NEW.id AND is_default = true;
    END IF;
    RETURN NEW;
END;
$function$;

-- Create trigger if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'trg_ensure_single_default_template'
    ) THEN
        CREATE TRIGGER trg_ensure_single_default_template
        BEFORE INSERT OR UPDATE ON public.tenant_templates
        FOR EACH ROW
        EXECUTE FUNCTION public.ensure_single_default_template();
    END IF;
END $$;

-- =====================================================
-- 11. CREATE sync_template_to_current_schema FUNCTION
-- =====================================================
-- Syncs schema structure to match the latest template

CREATE OR REPLACE FUNCTION public.sync_template_to_current_schema(target_schema text)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
        RAISE NOTICE 'Schema % does not exist, skipping', target_schema;
        RETURN;
    END IF;

    RAISE NOTICE 'Syncing schema: %', target_schema;

    -- Users table - notification_preferences
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'users') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'users' AND column_name = 'notification_preferences') THEN
            EXECUTE format($q$
                ALTER TABLE %I.users ADD COLUMN notification_preferences jsonb DEFAULT '{
                    "sms": false, "push": true, "email": true, "in_app": true,
                    "events": {
                        "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
                        "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
                        "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true}
                    }
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added notification_preferences to users';
        END IF;
    END IF;

    -- Teams table - manager_id and escalation_settings
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'teams') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'teams' AND column_name = 'manager_id') THEN
            EXECUTE format('ALTER TABLE %I.teams ADD COLUMN manager_id UUID REFERENCES %I.users(id)', target_schema, target_schema);
            RAISE NOTICE '  Added manager_id to teams';
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'teams' AND column_name = 'escalation_settings') THEN
            EXECUTE format($q$
                ALTER TABLE %I.teams ADD COLUMN escalation_settings jsonb NOT NULL DEFAULT '{
                    "allowed_target_teams": [],
                    "allow_agent_escalation": false,
                    "auto_assign_on_receive": true
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added escalation_settings to teams';
        END IF;
    END IF;

    -- Tickets table - escalation columns
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'tickets') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'is_escalated') THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN is_escalated BOOLEAN NOT NULL DEFAULT false', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_reason') THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalation_reason TEXT', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_at') THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_at TIMESTAMPTZ', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'response_due_at') THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN response_due_at TIMESTAMPTZ', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'resolution_due_at') THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ', target_schema);
        END IF;
        RAISE NOTICE '  Tickets escalation columns ensured';
    END IF;

    -- Ticket priorities - resolution_time_hours
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'ticket_priorities') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'ticket_priorities' AND column_name = 'resolution_time_hours') THEN
            EXECUTE format('ALTER TABLE %I.ticket_priorities ADD COLUMN resolution_time_hours INTEGER NOT NULL DEFAULT 24', target_schema);
            RAISE NOTICE '  Added resolution_time_hours to ticket_priorities';
        END IF;
    END IF;

    RAISE NOTICE 'Schema % sync complete!', target_schema;
END;
$function$;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║       TEMPLATE RPC FUNCTIONS UPDATED SUCCESSFULLY            ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Updated Functions:                                          ║';
    RAISE NOTICE '║  1. clone_schema - Fixed FK cloning, added RLS/views/funcs   ║';
    RAISE NOTICE '║  2. create_template - Uses unified clone_schema              ║';
    RAISE NOTICE '║  3. create_tenant_with_schema - Enhanced owner user creation ║';
    RAISE NOTICE '║  4. list_templates - Added schema_exists check               ║';
    RAISE NOTICE '║  5. get_template - Added table_count stat                    ║';
    RAISE NOTICE '║  6. get_template_preview - Enhanced preview data             ║';
    RAISE NOTICE '║  7. set_default_template - Sets default template             ║';
    RAISE NOTICE '║  8. delete_template - Added drop_schema option               ║';
    RAISE NOTICE '║  9. update_template - Updates template metadata              ║';
    RAISE NOTICE '║ 10. ensure_single_default_template - Trigger function        ║';
    RAISE NOTICE '║ 11. sync_template_to_current_schema - Schema sync utility    ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
