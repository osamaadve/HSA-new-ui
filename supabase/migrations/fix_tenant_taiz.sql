-- =====================================================
-- FIX SCRIPT: Add missing objects to tenant_taiz
-- Generated: 2026-01-24
-- =====================================================

-- =====================================================
-- STEP 1: Add missing Foreign Keys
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
                ELSE 'NO ACTION'
            END AS on_update,
            CASE con.confdeltype
                WHEN 'a' THEN 'NO ACTION'
                WHEN 'r' THEN 'RESTRICT'
                WHEN 'c' THEN 'CASCADE'
                WHEN 'n' THEN 'SET NULL'
                WHEN 'd' THEN 'SET DEFAULT'
                ELSE 'NO ACTION'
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
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_namespace n ON c.connamespace = n.oid
            WHERE n.nspname = 'tenant_taiz' 
            AND c.conname = fk.constraint_name
        ) THEN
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
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- STEP 2: Add missing Indexes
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
        AND indexname NOT IN (
            SELECT indexname FROM pg_indexes WHERE schemaname = 'tenant_taiz'
        )
    LOOP
        idx_ddl := replace(idx.indexdef, 'tenant_nojomarwa', 'tenant_taiz');
        BEGIN
            EXECUTE idx_ddl;
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 3: Add missing RLS Policies
-- =====================================================
DO $$
DECLARE
    pol RECORD;
    pol_ddl TEXT;
    qual_clause TEXT;
    with_check_clause TEXT;
    roles_clause TEXT;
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
                ELSE 'ALL'
            END AS command,
            CASE WHEN p.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END AS policy_type,
            pg_get_expr(p.polqual, p.polrelid) AS qual,
            pg_get_expr(p.polwithcheck, p.polrelid) AS with_check,
            ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(p.polroles)) AS roles
        FROM pg_policy p
        JOIN pg_class c ON p.polrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'tenant_nojomarwa'
        AND NOT EXISTS (
            SELECT 1 
            FROM pg_policy tp
            JOIN pg_class tc ON tp.polrelid = tc.oid
            JOIN pg_namespace tn ON tc.relnamespace = tn.oid
            WHERE tn.nspname = 'tenant_taiz'
            AND tp.polname = p.polname
            AND tc.relname = c.relname
        )
    LOOP
        qual_clause := COALESCE(replace(pol.qual, 'tenant_nojomarwa', 'tenant_taiz'), 'true');
        
        with_check_clause := '';
        IF pol.with_check IS NOT NULL THEN
            with_check_clause := ' WITH CHECK (' || replace(pol.with_check, 'tenant_nojomarwa', 'tenant_taiz') || ')';
        END IF;
        
        IF array_length(pol.roles, 1) IS NULL OR array_length(pol.roles, 1) = 0 THEN
            roles_clause := 'public';
        ELSE
            roles_clause := array_to_string(pol.roles, ', ');
        END IF;
        
        pol_ddl := format(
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
            EXECUTE pol_ddl;
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;

-- =====================================================
-- STEP 4: Verify the fix
-- =====================================================
SELECT 
    object_type,
    source_count,
    target_count,
    CASE WHEN source_count = target_count THEN 'FIXED' ELSE 'STILL DIFFERS' END as status
FROM (
    SELECT 'Foreign Keys' as object_type,
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa' AND c.contype = 'f') as source_count,
        (SELECT COUNT(*) FROM pg_constraint c JOIN pg_namespace n ON c.connamespace = n.oid WHERE n.nspname = 'tenant_taiz' AND c.contype = 'f') as target_count
    UNION ALL
    SELECT 'Indexes',
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'tenant_taiz')
    UNION ALL
    SELECT 'RLS Policies',
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa'),
        (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz')
) summary
ORDER BY object_type;
