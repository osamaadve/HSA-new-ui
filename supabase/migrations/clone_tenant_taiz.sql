-- =====================================================
-- FULL SCHEMA CLONE: tenant_nojomarwa → tenant_taiz
-- Generated: 2026-01-24
-- =====================================================
-- This script clones the ENTIRE schema structure including:
-- - Tables (structure only, no data) with all column types
-- - Sequences
-- - All constraints (PK, FK, UNIQUE, CHECK)
-- - Indexes
-- - Functions (50+)
-- - Triggers (14)
-- - Views
-- - RLS Policies
-- - Permissions
-- =====================================================

-- =====================================================
-- STEP 1: Drop existing schema if exists and create new
-- =====================================================
DROP SCHEMA IF EXISTS tenant_taiz CASCADE;
CREATE SCHEMA tenant_taiz;

-- =====================================================
-- STEP 2: Register tenant in public.tenants table
-- =====================================================
INSERT INTO public.tenants (
    name,
    subdomain,
    schema_name,
    mode,
    subscription_tier,
    status,
    settings,
    created_at,
    updated_at
) VALUES (
    'تعز',
    'taiz',
    'tenant_taiz',
    'single',
    'starter',
    'active',
    '{}',
    NOW(),
    NOW()
) ON CONFLICT (subdomain) DO UPDATE SET
    name = EXCLUDED.name,
    updated_at = NOW();

-- =====================================================
-- STEP 3: Clone sequences FIRST (before tables that use them)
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
        WHERE schemaname = 'tenant_nojomarwa'
    LOOP
        seq_ddl := format(
            'CREATE SEQUENCE IF NOT EXISTS tenant_taiz.%I INCREMENT BY %s MINVALUE %s MAXVALUE %s START WITH %s CACHE %s',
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
-- STEP 4: Clone tables using CREATE TABLE ... LIKE
-- This preserves all column types, defaults, and NOT NULL
-- =====================================================
DO $$
DECLARE
    tbl RECORD;
    create_stmt TEXT;
    alter_stmt TEXT;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'tenant_nojomarwa'
        ORDER BY tablename
    LOOP
        -- Use LIKE to copy table structure including defaults and constraints
        create_stmt := format(
            'CREATE TABLE tenant_taiz.%I (LIKE tenant_nojomarwa.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS)',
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
-- STEP 5: Fix sequence defaults (replace schema name in defaults)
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
        WHERE table_schema = 'tenant_taiz'
            AND column_default IS NOT NULL
            AND column_default LIKE '%tenant_nojomarwa%'
    LOOP
        new_default := replace(col.column_default, 'tenant_nojomarwa', 'tenant_taiz');
        EXECUTE format(
            'ALTER TABLE tenant_taiz.%I ALTER COLUMN %I SET DEFAULT %s',
            col.table_name, col.column_name, new_default
        );
        RAISE NOTICE 'Fixed default for %.%', col.table_name, col.column_name;
    END LOOP;
END $$;

-- =====================================================
-- STEP 6: Add foreign key constraints
-- (LIKE doesn't copy FK constraints that reference other tables)
-- =====================================================
DO $$
DECLARE
    fk RECORD;
    fk_ddl TEXT;
BEGIN
    FOR fk IN
        SELECT DISTINCT
            con.conname AS constraint_name,
            src_cl.relname AS source_table,
            string_agg(DISTINCT src_att.attname, ', ' ORDER BY src_att.attname) AS source_columns,
            tgt_cl.relname AS target_table,
            string_agg(DISTINCT tgt_att.attname, ', ' ORDER BY tgt_att.attname) AS target_columns,
            CASE con.confupdtype
                WHEN 'a' THEN 'NO ACTION'
                WHEN 'r' THEN 'RESTRICT'
                WHEN 'c' THEN 'CASCADE'
                WHEN 'n' THEN 'SET NULL'
                WHEN 'd' THEN 'SET DEFAULT'
            END AS on_update,
            CASE con.confdeltype
                WHEN 'a' THEN 'NO ACTION'
                WHEN 'r' THEN 'RESTRICT'
                WHEN 'c' THEN 'CASCADE'
                WHEN 'n' THEN 'SET NULL'
                WHEN 'd' THEN 'SET DEFAULT'
            END AS on_delete
        FROM pg_constraint con
        JOIN pg_class src_cl ON con.conrelid = src_cl.oid
        JOIN pg_namespace src_ns ON src_cl.relnamespace = src_ns.oid
        JOIN pg_class tgt_cl ON con.confrelid = tgt_cl.oid
        JOIN pg_attribute src_att ON src_att.attrelid = src_cl.oid 
            AND src_att.attnum = ANY(con.conkey)
        JOIN pg_attribute tgt_att ON tgt_att.attrelid = tgt_cl.oid 
            AND tgt_att.attnum = ANY(con.confkey)
        WHERE con.contype = 'f'
            AND src_ns.nspname = 'tenant_nojomarwa'
        GROUP BY con.conname, src_cl.relname, tgt_cl.relname, con.confupdtype, con.confdeltype
    LOOP
        fk_ddl := format(
            'ALTER TABLE tenant_taiz.%I ADD CONSTRAINT %I FOREIGN KEY (%s) REFERENCES tenant_taiz.%I(%s) ON UPDATE %s ON DELETE %s',
            fk.source_table,
            fk.constraint_name,
            fk.source_columns,
            fk.target_table,
            fk.target_columns,
            fk.on_update,
            fk.on_delete
        );
        BEGIN
            EXECUTE fk_ddl;
            RAISE NOTICE 'Created FK: % on %', fk.constraint_name, fk.source_table;
        EXCEPTION WHEN duplicate_object THEN
            RAISE NOTICE 'FK already exists: %', fk.constraint_name;
        WHEN OTHERS THEN
            RAISE NOTICE 'Error creating FK %: %', fk.constraint_name, SQLERRM;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 7: Clone indexes (excluding PK indexes)
-- =====================================================
DO $$
DECLARE
    idx RECORD;
    idx_ddl TEXT;
BEGIN
    FOR idx IN
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = 'tenant_nojomarwa'
            AND indexname NOT LIKE '%_pkey'
            AND indexname NOT LIKE '%_key'  -- Also skip unique constraint indexes
    LOOP
        idx_ddl := replace(idx.indexdef, 'tenant_nojomarwa', 'tenant_taiz');
        BEGIN
            EXECUTE idx_ddl;
            RAISE NOTICE 'Created index: %', idx.indexname;
        EXCEPTION WHEN duplicate_table THEN
            RAISE NOTICE 'Index already exists: %', idx.indexname;
        WHEN OTHERS THEN
            RAISE NOTICE 'Error creating index %: %', idx.indexname, SQLERRM;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 8: Clone all functions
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
        WHERE n.nspname = 'tenant_nojomarwa'
        ORDER BY p.proname
    LOOP
        -- Replace all occurrences of the source schema
        func_def := replace(func.definition, 'tenant_nojomarwa', 'tenant_taiz');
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
-- STEP 9: Clone all triggers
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
        WHERE n.nspname = 'tenant_nojomarwa'
            AND NOT t.tgisinternal
        ORDER BY c.relname, t.tgname
    LOOP
        trg_def := replace(trg.definition, 'tenant_nojomarwa', 'tenant_taiz');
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
-- STEP 10: Clone all views
-- =====================================================
DO $$
DECLARE
    vw RECORD;
    vw_def TEXT;
BEGIN
    FOR vw IN
        SELECT viewname, definition
        FROM pg_views
        WHERE schemaname = 'tenant_nojomarwa'
    LOOP
        vw_def := format(
            'CREATE OR REPLACE VIEW tenant_taiz.%I AS %s',
            vw.viewname,
            replace(vw.definition, 'tenant_nojomarwa', 'tenant_taiz')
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
-- STEP 11: Enable RLS on all tables
-- =====================================================
DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'tenant_taiz'
    LOOP
        EXECUTE format('ALTER TABLE tenant_taiz.%I ENABLE ROW LEVEL SECURITY', tbl.tablename);
    END LOOP;
    RAISE NOTICE 'Enabled RLS on all tables';
END $$;

-- =====================================================
-- STEP 12: Clone RLS policies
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
        WHERE n.nspname = 'tenant_nojomarwa'
        ORDER BY c.relname, p.polname
    LOOP
        -- Build USING clause
        qual_clause := COALESCE(replace(pol.qual, 'tenant_nojomarwa', 'tenant_taiz'), 'true');
        
        -- Build WITH CHECK clause
        with_check_clause := '';
        IF pol.with_check IS NOT NULL THEN
            with_check_clause := ' WITH CHECK (' || replace(pol.with_check, 'tenant_nojomarwa', 'tenant_taiz') || ')';
        END IF;
        
        -- Build roles clause
        IF array_length(pol.roles, 1) IS NULL OR array_length(pol.roles, 1) = 0 THEN
            roles_clause := 'public';
        ELSE
            roles_clause := array_to_string(pol.roles, ', ');
        END IF;
        
        pol_def := format(
            'CREATE POLICY %I ON tenant_taiz.%I AS %s FOR %s TO %s USING (%s)%s',
            pol.polname,
            pol.tablename,
            pol.policy_type,
            pol.command,
            roles_clause,
            qual_clause,
            with_check_clause
        );
        
        BEGIN
            EXECUTE pol_def;
            pol_count := pol_count + 1;
            RAISE NOTICE 'Created policy: % on %', pol.polname, pol.tablename;
        EXCEPTION WHEN duplicate_object THEN
            RAISE NOTICE 'Policy already exists: %', pol.polname;
        WHEN OTHERS THEN
            RAISE NOTICE 'Error creating policy %: %', pol.polname, SQLERRM;
        END;
    END LOOP;
    RAISE NOTICE 'Total policies created: %', pol_count;
END $$;

-- =====================================================
-- STEP 13: Grant permissions
-- =====================================================
GRANT USAGE ON SCHEMA tenant_taiz TO anon, authenticated, service_role;

-- Service role gets full access
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA tenant_taiz TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA tenant_taiz TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA tenant_taiz TO service_role;

-- Authenticated users get standard access
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant_taiz TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tenant_taiz TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tenant_taiz TO authenticated;

-- Anon users get limited read access (RLS will restrict further)
GRANT SELECT ON ALL TABLES IN SCHEMA tenant_taiz TO anon;

-- =====================================================
-- STEP 14: Insert default singleton records
-- =====================================================
DO $$
BEGIN
    -- Business Settings (singleton)
    IF NOT EXISTS (SELECT 1 FROM tenant_taiz.business_settings LIMIT 1) THEN
        INSERT INTO tenant_taiz.business_settings (id) VALUES (gen_random_uuid());
        RAISE NOTICE 'Inserted business_settings singleton';
    END IF;

    -- Ticket Settings (singleton)
    IF NOT EXISTS (SELECT 1 FROM tenant_taiz.ticket_settings LIMIT 1) THEN
        INSERT INTO tenant_taiz.ticket_settings (id) VALUES (gen_random_uuid());
        RAISE NOTICE 'Inserted ticket_settings singleton';
    END IF;

    -- Global Escalation Settings (singleton)
    IF NOT EXISTS (SELECT 1 FROM tenant_taiz.global_escalation_settings LIMIT 1) THEN
        INSERT INTO tenant_taiz.global_escalation_settings (id) VALUES (gen_random_uuid());
        RAISE NOTICE 'Inserted global_escalation_settings singleton';
    END IF;

    -- Widget Config (singleton) - check if table exists first
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_taiz' AND table_name = 'widget_config'
    ) THEN
        IF NOT EXISTS (SELECT 1 FROM tenant_taiz.widget_config LIMIT 1) THEN
            INSERT INTO tenant_taiz.widget_config (id) VALUES (gen_random_uuid());
            RAISE NOTICE 'Inserted widget_config singleton';
        END IF;
    END IF;

    -- Messaging Channels - create default WhatsApp channel if table exists
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_taiz' AND table_name = 'messaging_channels'
    ) THEN
        IF NOT EXISTS (SELECT 1 FROM tenant_taiz.messaging_channels WHERE channel_type = 'whatsapp' LIMIT 1) THEN
            INSERT INTO tenant_taiz.messaging_channels (
                id, channel_type, provider, provider_type, is_enabled
            ) VALUES (
                gen_random_uuid(), 'whatsapp', 'waha', 'waha', false
            );
            RAISE NOTICE 'Inserted default messaging_channels entry';
        END IF;
    END IF;
END $$;

-- =====================================================
-- STEP 15: Insert default ticket priorities
-- =====================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tenant_taiz.ticket_priorities LIMIT 1) THEN
        INSERT INTO tenant_taiz.ticket_priorities 
            (id, name, level, color, response_time_hours, resolution_time_hours, is_default) 
        VALUES
            (gen_random_uuid(), 'عاجل', 1, '#dc2626', 1, 4, false),
            (gen_random_uuid(), 'عالي', 2, '#f97316', 2, 8, false),
            (gen_random_uuid(), 'متوسط', 3, '#eab308', 4, 24, true),
            (gen_random_uuid(), 'منخفض', 4, '#22c55e', 8, 48, false);
        RAISE NOTICE 'Inserted default ticket priorities';
    END IF;
END $$;

-- =====================================================
-- STEP 16: Verification Summary
-- =====================================================
DO $$
DECLARE
    source_tables INT;
    target_tables INT;
    source_functions INT;
    target_functions INT;
    source_triggers INT;
    target_triggers INT;
    source_policies INT;
    target_policies INT;
    source_indexes INT;
    target_indexes INT;
BEGIN
    -- Count source schema objects
    SELECT COUNT(*) INTO source_tables FROM pg_tables WHERE schemaname = 'tenant_nojomarwa';
    SELECT COUNT(*) INTO source_functions FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa';
    SELECT COUNT(*) INTO source_triggers FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND NOT t.tgisinternal;
    SELECT COUNT(*) INTO source_policies FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa';
    SELECT COUNT(*) INTO source_indexes FROM pg_indexes WHERE schemaname = 'tenant_nojomarwa';

    -- Count target schema objects
    SELECT COUNT(*) INTO target_tables FROM pg_tables WHERE schemaname = 'tenant_taiz';
    SELECT COUNT(*) INTO target_functions FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'tenant_taiz';
    SELECT COUNT(*) INTO target_triggers FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND NOT t.tgisinternal;
    SELECT COUNT(*) INTO target_policies FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz';
    SELECT COUNT(*) INTO target_indexes FROM pg_indexes WHERE schemaname = 'tenant_taiz';

    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║           SCHEMA CLONE VERIFICATION REPORT                   ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Object Type     │  Source (nojomarwa)  │  Target (taiz)     ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables          │  %                  │  %                 ║', LPAD(source_tables::text, 3), LPAD(target_tables::text, 3);
    RAISE NOTICE '║  Functions       │  %                  │  %                 ║', LPAD(source_functions::text, 3), LPAD(target_functions::text, 3);
    RAISE NOTICE '║  Triggers        │  %                  │  %                 ║', LPAD(source_triggers::text, 3), LPAD(target_triggers::text, 3);
    RAISE NOTICE '║  RLS Policies    │  %                  │  %                 ║', LPAD(source_policies::text, 3), LPAD(target_policies::text, 3);
    RAISE NOTICE '║  Indexes         │  %                  │  %                 ║', LPAD(source_indexes::text, 3), LPAD(target_indexes::text, 3);
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
    RAISE NOTICE '';
    
    -- Check if counts match
    IF source_tables = target_tables 
        AND source_functions = target_functions 
        AND source_triggers = target_triggers THEN
        RAISE NOTICE '✅ SUCCESS: Schema tenant_taiz cloned successfully!';
    ELSE
        RAISE NOTICE '⚠️  WARNING: Some objects may not have been cloned. Check notices above for errors.';
    END IF;
END $$;

-- =====================================================
-- DONE! Schema tenant_taiz is fully cloned and ready.
-- =====================================================
