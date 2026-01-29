-- =====================================================
-- FIX TEMPLATE SCHEMA - Add missing objects
-- Generated: 2026-01-29
-- =====================================================
-- This script fixes the template schema by adding missing:
-- - Foreign key constraints (60 missing)
-- - Indexes (34 missing)  
-- - RLS policies (4 missing)
-- =====================================================

-- =====================================================
-- STEP 1: Add missing foreign key constraints
-- Uses improved FK detection and creation
-- =====================================================
DO $$
DECLARE
    fk_rec RECORD;
    fk_ddl TEXT;
    fk_count INT := 0;
    source_cols TEXT;
    target_cols TEXT;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Adding Foreign Key Constraints...';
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
            RAISE NOTICE 'Created FK: % on %', fk_rec.constraint_name, fk_rec.source_table;
        EXCEPTION 
            WHEN duplicate_object THEN
                RAISE NOTICE 'FK already exists: %', fk_rec.constraint_name;
            WHEN OTHERS THEN
                RAISE WARNING 'Error creating FK % on %: %', fk_rec.constraint_name, fk_rec.source_table, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE 'Total foreign keys created: %', fk_count;
END $$;

-- =====================================================
-- STEP 2: Add missing indexes
-- Clone ALL indexes from tenant_taiz (only skip if exists)
-- =====================================================
DO $$
DECLARE
    idx RECORD;
    idx_ddl TEXT;
    idx_count INT := 0;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Adding Missing Indexes...';
    RAISE NOTICE '========================================';

    FOR idx IN
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = 'tenant_taiz'
        ORDER BY indexname
    LOOP
        -- Replace schema name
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
-- STEP 3: Add missing RLS policies
-- Clone ALL policies from tenant_taiz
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
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Adding Missing RLS Policies...';
    RAISE NOTICE '========================================';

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
        -- Build USING clause
        qual_clause := COALESCE(replace(pol.qual, 'tenant_taiz', 'template'), 'true');
        
        -- Build WITH CHECK clause
        with_check_clause := '';
        IF pol.with_check IS NOT NULL THEN
            with_check_clause := ' WITH CHECK (' || replace(pol.with_check, 'tenant_taiz', 'template') || ')';
        END IF;
        
        -- Build roles clause
        IF array_length(pol.roles, 1) IS NULL OR array_length(pol.roles, 1) = 0 THEN
            roles_clause := 'public';
        ELSE
            roles_clause := array_to_string(pol.roles, ', ');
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
-- STEP 4: Verification
-- =====================================================
DO $$
DECLARE
    template_fks INT;
    taiz_fks INT;
    template_indexes INT;
    taiz_indexes INT;
    template_policies INT;
    taiz_policies INT;
BEGIN
    SELECT COUNT(*) INTO template_fks 
    FROM pg_constraint c 
    JOIN pg_namespace n ON c.connamespace = n.oid 
    WHERE n.nspname = 'template' AND c.contype = 'f';

    SELECT COUNT(*) INTO taiz_fks 
    FROM pg_constraint c 
    JOIN pg_namespace n ON c.connamespace = n.oid 
    WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f';

    SELECT COUNT(*) INTO template_indexes FROM pg_indexes WHERE schemaname = 'template';
    SELECT COUNT(*) INTO taiz_indexes FROM pg_indexes WHERE schemaname = 'tenant_taiz';

    SELECT COUNT(*) INTO template_policies 
    FROM pg_policy p 
    JOIN pg_class c ON p.polrelid = c.oid 
    JOIN pg_namespace n ON c.relnamespace = n.oid 
    WHERE n.nspname = 'template';

    SELECT COUNT(*) INTO taiz_policies 
    FROM pg_policy p 
    JOIN pg_class c ON p.polrelid = c.oid 
    JOIN pg_namespace n ON c.relnamespace = n.oid 
    WHERE n.nspname = 'tenant_taiz';

    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║              TEMPLATE FIX VERIFICATION                       ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Object Type     │  Template           │  tenant_taiz        ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Foreign Keys    │  %                  │  %                 ║', LPAD(template_fks::text, 3), LPAD(taiz_fks::text, 3);
    RAISE NOTICE '║  Indexes         │  %                  │  %                 ║', LPAD(template_indexes::text, 3), LPAD(taiz_indexes::text, 3);
    RAISE NOTICE '║  RLS Policies    │  %                  │  %                 ║', LPAD(template_policies::text, 3), LPAD(taiz_policies::text, 3);
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';

    IF template_fks = taiz_fks AND template_indexes = taiz_indexes AND template_policies = taiz_policies THEN
        RAISE NOTICE '✅ SUCCESS: Template schema now matches tenant_taiz!';
    ELSE
        RAISE NOTICE '⚠️  Some differences remain. Check for warnings above.';
    END IF;
END $$;
