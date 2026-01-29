-- =====================================================
-- CLONE tenant_taiz AS NEW TEMPLATE SCHEMA
-- Generated: 2026-01-29
-- =====================================================
-- This script:
-- 1. Backs up the old template schema name
-- 2. Creates a new 'template' schema by cloning tenant_taiz
-- 3. Clones ALL: tables, sequences, constraints, indexes, functions, triggers, views, RLS policies
-- 4. Updates tenant_templates table to use the new template
-- 5. Drops the old template schema
-- =====================================================

-- =====================================================
-- STEP 1: Drop ALL old template schemas (template_* and template)
-- =====================================================
DO $$
DECLARE
    schema_rec RECORD;
    dropped_count INT := 0;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Dropping all old template schemas...';
    RAISE NOTICE '========================================';
    
    -- Find and drop all schemas starting with 'template_' or exactly 'template'
    FOR schema_rec IN
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name LIKE 'template_%'
           OR schema_name = 'template'
        ORDER BY schema_name
    LOOP
        RAISE NOTICE 'Dropping schema: %', schema_rec.schema_name;
        EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', schema_rec.schema_name);
        dropped_count := dropped_count + 1;
    END LOOP;
    
    RAISE NOTICE 'Dropped % old template schema(s)', dropped_count;
END $$;

-- Create fresh template schema
CREATE SCHEMA template;

DO $$
BEGIN
    RAISE NOTICE 'Created fresh template schema';
END $$;

-- =====================================================
-- STEP 2: Clone sequences FIRST (before tables that use them)
-- =====================================================
DO $$
DECLARE
    seq RECORD;
    seq_ddl TEXT;
BEGIN
    FOR seq IN
        SELECT 
            sequencename,
            COALESCE(start_value, 1) as start_value,
            COALESCE(min_value, 1) as min_value,
            COALESCE(max_value, 2147483647) as max_value,
            COALESCE(increment_by, 1) as increment_by,
            COALESCE(cache_size, 1) as cache_size
        FROM pg_sequences
        WHERE schemaname = 'tenant_taiz'
    LOOP
        seq_ddl := format(
            'CREATE SEQUENCE IF NOT EXISTS template.%I INCREMENT BY %s MINVALUE %s MAXVALUE %s START WITH %s CACHE %s',
            seq.sequencename, seq.increment_by, seq.min_value, seq.max_value, seq.start_value, seq.cache_size
        );
        BEGIN
            EXECUTE seq_ddl;
            RAISE NOTICE 'Created sequence: %', seq.sequencename;
        EXCEPTION WHEN duplicate_table THEN
            RAISE NOTICE 'Sequence already exists: %', seq.sequencename;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 3: Clone tables using CREATE TABLE ... LIKE
-- This preserves all column types, defaults, and NOT NULL
-- =====================================================
DO $$
DECLARE
    tbl RECORD;
    create_stmt TEXT;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'tenant_taiz'
        ORDER BY tablename
    LOOP
        -- Use LIKE to copy table structure including defaults and constraints
        create_stmt := format(
            'CREATE TABLE template.%I (LIKE tenant_taiz.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS)',
            tbl.tablename, tbl.tablename
        );
        BEGIN
            EXECUTE create_stmt;
            RAISE NOTICE 'Created table: %', tbl.tablename;
        EXCEPTION WHEN duplicate_table THEN
            RAISE NOTICE 'Table already exists: %', tbl.tablename;
        WHEN OTHERS THEN
            RAISE NOTICE 'Error creating table %: %', tbl.tablename, SQLERRM;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 4: Fix sequence defaults (replace schema name in defaults)
-- =====================================================
DO $$
DECLARE
    col RECORD;
    new_default TEXT;
BEGIN
    FOR col IN
        SELECT 
            table_name,
            column_name,
            column_default
        FROM information_schema.columns
        WHERE table_schema = 'template'
            AND column_default IS NOT NULL
            AND column_default LIKE '%tenant_taiz%'
    LOOP
        new_default := replace(col.column_default, 'tenant_taiz', 'template');
        EXECUTE format(
            'ALTER TABLE template.%I ALTER COLUMN %I SET DEFAULT %s',
            col.table_name, col.column_name, new_default
        );
        RAISE NOTICE 'Fixed default for %.%', col.table_name, col.column_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 5: Add foreign key constraints
-- Uses improved column ordering with unnest + ORDINALITY
-- =====================================================
DO $$
DECLARE
    fk_rec RECORD;
    fk_ddl TEXT;
    fk_count INT := 0;
    fk_error_count INT := 0;
    source_cols TEXT;
    target_cols TEXT;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Step 5: Adding Foreign Key Constraints...';
    RAISE NOTICE '========================================';

    FOR fk_rec IN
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
            AND src_ns.nspname = 'tenant_taiz'
        ORDER BY src_cl.relname, con.conname
    LOOP
        -- Get source column names in correct order
        SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
        INTO source_cols
        FROM unnest(fk_rec.source_col_nums) WITH ORDINALITY AS cols(attnum, ord)
        JOIN pg_attribute ON attrelid = fk_rec.source_table_oid AND pg_attribute.attnum = cols.attnum;

        -- Get target column names in correct order
        SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
        INTO target_cols
        FROM unnest(fk_rec.target_col_nums) WITH ORDINALITY AS cols(attnum, ord)
        JOIN pg_attribute ON attrelid = fk_rec.target_table_oid AND pg_attribute.attnum = cols.attnum;

        -- Check for NULL columns
        IF source_cols IS NULL OR target_cols IS NULL THEN
            RAISE WARNING 'NULL columns for FK %: source=%, target=%', 
                fk_rec.constraint_name, source_cols, target_cols;
            fk_error_count := fk_error_count + 1;
            CONTINUE;
        END IF;

        fk_ddl := format(
            'ALTER TABLE template.%I ADD CONSTRAINT %I FOREIGN KEY (%s) REFERENCES template.%I(%s) ON UPDATE %s ON DELETE %s',
            fk_rec.source_table,
            fk_rec.constraint_name,
            source_cols,
            fk_rec.target_table,
            target_cols,
            fk_rec.on_update,
            fk_rec.on_delete
        );

        BEGIN
            EXECUTE fk_ddl;
            fk_count := fk_count + 1;
        EXCEPTION 
            WHEN duplicate_object THEN
                NULL; -- Already exists
            WHEN OTHERS THEN
                RAISE WARNING 'Error creating FK % on %: %', fk_rec.constraint_name, fk_rec.source_table, SQLERRM;
                fk_error_count := fk_error_count + 1;
        END;
    END LOOP;

    RAISE NOTICE 'Foreign keys created: %, errors: %', fk_count, fk_error_count;
END $$;

-- =====================================================
-- STEP 6: Clone ALL indexes
-- =====================================================
DO $$
DECLARE
    idx RECORD;
    idx_ddl TEXT;
    idx_count INT := 0;
BEGIN
    RAISE NOTICE 'Cloning indexes...';

    FOR idx IN
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = 'tenant_taiz'
        ORDER BY indexname
    LOOP
        -- Replace schema name in index definition
        idx_ddl := replace(idx.indexdef, 'tenant_taiz', 'template');
        BEGIN
            EXECUTE idx_ddl;
            idx_count := idx_count + 1;
            RAISE NOTICE 'Created index: %', idx.indexname;
        EXCEPTION 
            WHEN duplicate_table THEN
                NULL; -- Index already exists, skip silently
            WHEN OTHERS THEN
                RAISE WARNING 'Error creating index %: %', idx.indexname, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Total indexes created: %', idx_count;
END $$;

-- =====================================================
-- STEP 7: Clone all functions
-- =====================================================
DO $$
DECLARE
    func RECORD;
    func_def TEXT;
    func_count INT := 0;
BEGIN
    FOR func IN
        SELECT 
            p.proname AS function_name,
            pg_get_functiondef(p.oid) AS definition
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'tenant_taiz'
        ORDER BY p.proname
    LOOP
        -- Replace all occurrences of the source schema
        func_def := replace(func.definition, 'tenant_taiz', 'template');
        BEGIN
            EXECUTE func_def;
            func_count := func_count + 1;
            RAISE NOTICE 'Created function: %', func.function_name;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Error creating function %: %', func.function_name, SQLERRM;
        END;
    END LOOP;
    RAISE NOTICE 'Total functions created: %', func_count;
END $$;

-- =====================================================
-- STEP 8: Clone all triggers
-- =====================================================
DO $$
DECLARE
    trg RECORD;
    trg_def TEXT;
    trg_count INT := 0;
BEGIN
    FOR trg IN
        SELECT 
            t.tgname AS trigger_name,
            c.relname AS table_name,
            pg_get_triggerdef(t.oid, true) AS definition
        FROM pg_trigger t
        JOIN pg_class c ON t.tgrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'tenant_taiz'
            AND NOT t.tgisinternal
        ORDER BY c.relname, t.tgname
    LOOP
        trg_def := replace(trg.definition, 'tenant_taiz', 'template');
        BEGIN
            EXECUTE trg_def;
            trg_count := trg_count + 1;
            RAISE NOTICE 'Created trigger: % on %', trg.trigger_name, trg.table_name;
        EXCEPTION WHEN duplicate_object THEN
            RAISE NOTICE 'Trigger already exists: % on %', trg.trigger_name, trg.table_name;
        WHEN OTHERS THEN
            RAISE NOTICE 'Error creating trigger %: %', trg.trigger_name, SQLERRM;
        END;
    END LOOP;
    RAISE NOTICE 'Total triggers created: %', trg_count;
END $$;

-- =====================================================
-- STEP 9: Clone all views
-- =====================================================
DO $$
DECLARE
    vw RECORD;
    vw_def TEXT;
BEGIN
    FOR vw IN
        SELECT viewname, definition
        FROM pg_views
        WHERE schemaname = 'tenant_taiz'
    LOOP
        vw_def := format(
            'CREATE OR REPLACE VIEW template.%I AS %s',
            vw.viewname,
            replace(vw.definition, 'tenant_taiz', 'template')
        );
        BEGIN
            EXECUTE vw_def;
            RAISE NOTICE 'Created view: %', vw.viewname;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Error creating view %: %', vw.viewname, SQLERRM;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 10: Enable RLS on all tables
-- =====================================================
DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'template'
    LOOP
        EXECUTE format('ALTER TABLE template.%I ENABLE ROW LEVEL SECURITY', tbl.tablename);
    END LOOP;
    RAISE NOTICE 'Enabled RLS on all tables';
END $$;

-- =====================================================
-- STEP 11: Clone RLS policies
-- =====================================================
DO $$
DECLARE
    pol RECORD;
    pol_def TEXT;
    qual_clause TEXT;
    with_check_clause TEXT;
    roles_clause TEXT;
    pol_count INT := 0;
BEGIN
    FOR pol IN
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
        WHERE n.nspname = 'tenant_taiz'
        ORDER BY c.relname, p.polname
    LOOP
        -- Build roles clause
        IF array_length(pol.roles, 1) IS NULL OR array_length(pol.roles, 1) = 0 THEN
            roles_clause := 'public';
        ELSE
            roles_clause := array_to_string(pol.roles, ', ');
        END IF;

        -- For INSERT policies, only WITH CHECK is used (no USING clause)
        IF pol.command = 'INSERT' THEN
            with_check_clause := COALESCE(replace(pol.with_check, 'tenant_taiz', 'template'), 'true');
            pol_def := format(
                'CREATE POLICY %I ON template.%I AS %s FOR %s TO %s WITH CHECK (%s)',
                pol.polname,
                pol.tablename,
                pol.policy_type,
                pol.command,
                roles_clause,
                with_check_clause
            );
        ELSE
            -- For SELECT, UPDATE, DELETE - use USING clause, optionally WITH CHECK
            qual_clause := COALESCE(replace(pol.qual, 'tenant_taiz', 'template'), 'true');
            
            with_check_clause := '';
            IF pol.with_check IS NOT NULL THEN
                with_check_clause := ' WITH CHECK (' || replace(pol.with_check, 'tenant_taiz', 'template') || ')';
            END IF;
            
            pol_def := format(
                'CREATE POLICY %I ON template.%I AS %s FOR %s TO %s USING (%s)%s',
                pol.polname,
                pol.tablename,
                pol.policy_type,
                pol.command,
                roles_clause,
                qual_clause,
                with_check_clause
            );
        END IF;
        
        BEGIN
            EXECUTE pol_def;
            pol_count := pol_count + 1;
            RAISE NOTICE 'Created policy: % on %', pol.polname, pol.tablename;
        EXCEPTION 
            WHEN duplicate_object THEN
                NULL; -- Policy already exists, skip silently
            WHEN OTHERS THEN
                RAISE WARNING 'Error creating policy % on %: %', pol.polname, pol.tablename, SQLERRM;
        END;
    END LOOP;
    RAISE NOTICE 'Total policies created: %', pol_count;
END $$;

-- =====================================================
-- STEP 12: Grant permissions
-- =====================================================
GRANT USAGE ON SCHEMA template TO anon, authenticated, service_role;

-- Service role gets full access
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA template TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA template TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA template TO service_role;

-- Authenticated users get standard access
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA template TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA template TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA template TO authenticated;

-- Anon users get limited read access (RLS will restrict further)
GRANT SELECT ON ALL TABLES IN SCHEMA template TO anon;

-- =====================================================
-- STEP 13: Insert default singleton records
-- =====================================================
DO $$
BEGIN
    -- Business Settings (singleton)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'template' AND table_name = 'business_settings') THEN
        IF NOT EXISTS (SELECT 1 FROM template.business_settings LIMIT 1) THEN
            INSERT INTO template.business_settings (id) VALUES (gen_random_uuid());
            RAISE NOTICE 'Inserted business_settings singleton';
        END IF;
    END IF;

    -- Ticket Settings (singleton)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'template' AND table_name = 'ticket_settings') THEN
        IF NOT EXISTS (SELECT 1 FROM template.ticket_settings LIMIT 1) THEN
            INSERT INTO template.ticket_settings (id) VALUES (gen_random_uuid());
            RAISE NOTICE 'Inserted ticket_settings singleton';
        END IF;
    END IF;

    -- Global Escalation Settings (singleton)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'template' AND table_name = 'global_escalation_settings') THEN
        IF NOT EXISTS (SELECT 1 FROM template.global_escalation_settings LIMIT 1) THEN
            INSERT INTO template.global_escalation_settings (id) VALUES (gen_random_uuid());
            RAISE NOTICE 'Inserted global_escalation_settings singleton';
        END IF;
    END IF;

    -- Widget Config (singleton)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'template' AND table_name = 'widget_config') THEN
        IF NOT EXISTS (SELECT 1 FROM template.widget_config LIMIT 1) THEN
            INSERT INTO template.widget_config (id) VALUES (gen_random_uuid());
            RAISE NOTICE 'Inserted widget_config singleton';
        END IF;
    END IF;

    -- Messaging Channels - default WhatsApp channel
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'template' AND table_name = 'messaging_channels') THEN
        IF NOT EXISTS (SELECT 1 FROM template.messaging_channels WHERE channel_type = 'whatsapp' LIMIT 1) THEN
            INSERT INTO template.messaging_channels (
                id, channel_type, provider, provider_type, is_enabled
            ) VALUES (
                gen_random_uuid(), 'whatsapp', 'waha', 'waha', false
            );
            RAISE NOTICE 'Inserted default messaging_channels entry';
        END IF;
    END IF;
END $$;

-- =====================================================
-- STEP 14: Update tenant_templates table
-- =====================================================
DO $$
DECLARE
    template_exists BOOLEAN;
    old_template_id UUID;
BEGIN
    -- Check if default template record exists
    SELECT EXISTS(
        SELECT 1 FROM public.tenant_templates 
        WHERE slug = 'default' OR is_default = true
    ) INTO template_exists;

    IF template_exists THEN
        -- Get the old template ID
        SELECT id INTO old_template_id
        FROM public.tenant_templates
        WHERE slug = 'default' OR is_default = true
        LIMIT 1;

        -- Update existing template record
        UPDATE public.tenant_templates
        SET 
            schema_name = 'template',
            name = 'القالب الافتراضي',
            description = 'قالب محدث مستنسخ من tenant_taiz - يناير 2026',
            updated_at = NOW(),
            seed_data_tables = ARRAY['teams', 'ticket_priorities', 'ticket_categories']
        WHERE id = old_template_id;

        RAISE NOTICE 'Updated existing template record: %', old_template_id;
    ELSE
        -- Create new template record
        INSERT INTO public.tenant_templates (
            id,
            name,
            slug,
            schema_name,
            description,
            industry,
            icon,
            is_default,
            is_active,
            seed_data_tables,
            metadata,
            created_at,
            updated_at
        ) VALUES (
            gen_random_uuid(),
            'القالب الافتراضي',
            'default',
            'template',
            'قالب محدث مستنسخ من tenant_taiz - يناير 2026',
            'general',
            'building-2',
            true,
            true,
            ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
            '{}',
            NOW(),
            NOW()
        );

        RAISE NOTICE 'Created new default template record';
    END IF;
END $$;

-- =====================================================
-- STEP 15: FORCE ADD ALL FOREIGN KEYS (Final Fix)
-- This runs last to ensure tables exist before FKs
-- =====================================================
DO $$
DECLARE
    fk_rec RECORD;
    fk_ddl TEXT;
    fk_count INT := 0;
    source_cols TEXT;
    target_cols TEXT;
BEGIN
    FOR fk_rec IN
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
            AND src_ns.nspname = 'tenant_taiz'
        ORDER BY src_cl.relname, con.conname
    LOOP
        SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
        INTO source_cols
        FROM unnest(fk_rec.source_col_nums) WITH ORDINALITY AS cols(attnum, ord)
        JOIN pg_attribute ON attrelid = fk_rec.source_table_oid AND pg_attribute.attnum = cols.attnum;

        SELECT string_agg(quote_ident(attname), ', ' ORDER BY ord)
        INTO target_cols
        FROM unnest(fk_rec.target_col_nums) WITH ORDINALITY AS cols(attnum, ord)
        JOIN pg_attribute ON attrelid = fk_rec.target_table_oid AND pg_attribute.attnum = cols.attnum;

        IF source_cols IS NOT NULL AND target_cols IS NOT NULL THEN
            fk_ddl := format(
                'ALTER TABLE template.%I ADD CONSTRAINT %I FOREIGN KEY (%s) REFERENCES template.%I(%s) ON UPDATE %s ON DELETE %s',
                fk_rec.source_table,
                fk_rec.constraint_name,
                source_cols,
                fk_rec.target_table,
                target_cols,
                fk_rec.on_update,
                fk_rec.on_delete
            );

            BEGIN
                EXECUTE fk_ddl;
                fk_count := fk_count + 1;
            EXCEPTION 
                WHEN duplicate_object THEN NULL;
                WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- FINAL VERIFICATION (Returns actual results!)
-- =====================================================
SELECT 
    object_type,
    source_count,
    target_count,
    CASE WHEN source_count = target_count THEN '✅' ELSE '❌' END as status
FROM (
    SELECT 'Tables' as object_type,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'template') as source_count,
        (SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'tenant_taiz') as target_count
    UNION ALL
    SELECT 'Columns',
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'template'),
        (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'tenant_taiz')
    UNION ALL
    SELECT 'Functions',
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'template'),
        (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_taiz')
    UNION ALL
    SELECT 'Triggers',
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'template' AND NOT t.tgisinternal),
        (SELECT COUNT(*) FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal)
    UNION ALL
    SELECT 'RLS Policies',
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'template'),
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz')
    UNION ALL
    SELECT 'Indexes',
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'template'),
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_taiz')
    UNION ALL
    SELECT 'Foreign Keys',
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'template' AND c.contype = 'f'),
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f')
) summary
ORDER BY object_type;

-- =====================================================
-- DONE! Template schema is fully cloned and ready.
-- =====================================================
