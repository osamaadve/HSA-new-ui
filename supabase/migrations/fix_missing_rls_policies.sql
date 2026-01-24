-- =====================================================
-- FIX MISSING RLS POLICIES IN tenant_taiz
-- =====================================================
-- First, run this query to see which policies are missing:

-- STEP 1: Identify missing policies
SELECT 
    p.polname as policy_name,
    c.relname as table_name,
    CASE p.polcmd
        WHEN 'r' THEN 'SELECT'
        WHEN 'a' THEN 'INSERT'
        WHEN 'w' THEN 'UPDATE'
        WHEN 'd' THEN 'DELETE'
        WHEN '*' THEN 'ALL'
    END as command,
    pg_get_expr(p.polqual, p.polrelid) as using_expr,
    pg_get_expr(p.polwithcheck, p.polrelid) as with_check_expr,
    ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(p.polroles)) as roles
FROM pg_policy p
JOIN pg_class c ON p.polrelid = c.oid
JOIN pg_namespace n ON c.relnamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND NOT EXISTS (
    SELECT 1 
    FROM pg_policy p2
    JOIN pg_class c2 ON p2.polrelid = c2.oid
    JOIN pg_namespace n2 ON c2.relnamespace = n2.oid
    WHERE n2.nspname = 'tenant_taiz'
      AND p2.polname = p.polname
      AND c2.relname = c.relname
  )
ORDER BY c.relname, p.polname;

-- =====================================================
-- STEP 2: After running the above query, copy each missing
-- policy below. The script will auto-generate CREATE POLICY
-- statements based on what's found in tenant_nojomarwa.
-- =====================================================

-- Generate CREATE POLICY statements for all missing policies:
DO $$
DECLARE
    r RECORD;
    policy_sql TEXT;
    cmd_text TEXT;
    roles_text TEXT;
BEGIN
    FOR r IN 
        SELECT 
            p.polname as policy_name,
            c.relname as table_name,
            p.polcmd,
            pg_get_expr(p.polqual, p.polrelid) as using_expr,
            pg_get_expr(p.polwithcheck, p.polrelid) as with_check_expr,
            p.polroles,
            p.polpermissive
        FROM pg_policy p
        JOIN pg_class c ON p.polrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'tenant_nojomarwa'
          AND NOT EXISTS (
            SELECT 1 
            FROM pg_policy p2
            JOIN pg_class c2 ON p2.polrelid = c2.oid
            JOIN pg_namespace n2 ON c2.relnamespace = n2.oid
            WHERE n2.nspname = 'tenant_taiz'
              AND p2.polname = p.polname
              AND c2.relname = c.relname
          )
    LOOP
        -- Determine command type
        CASE r.polcmd
            WHEN 'r' THEN cmd_text := 'SELECT';
            WHEN 'a' THEN cmd_text := 'INSERT';
            WHEN 'w' THEN cmd_text := 'UPDATE';
            WHEN 'd' THEN cmd_text := 'DELETE';
            WHEN '*' THEN cmd_text := 'ALL';
        END CASE;
        
        -- Build roles text
        IF r.polroles = '{0}' OR r.polroles IS NULL OR array_length(r.polroles, 1) IS NULL THEN
            roles_text := 'PUBLIC';
        ELSE
            SELECT string_agg(rolname, ', ') INTO roles_text
            FROM pg_roles 
            WHERE oid = ANY(r.polroles);
        END IF;
        
        -- Build CREATE POLICY statement
        policy_sql := format(
            'CREATE POLICY %I ON tenant_taiz.%I AS %s FOR %s TO %s',
            r.policy_name,
            r.table_name,
            CASE WHEN r.polpermissive THEN 'PERMISSIVE' ELSE 'RESTRICTIVE' END,
            cmd_text,
            roles_text
        );
        
        -- Add USING clause if present
        IF r.using_expr IS NOT NULL THEN
            policy_sql := policy_sql || ' USING (' || r.using_expr || ')';
        END IF;
        
        -- Add WITH CHECK clause if present
        IF r.with_check_expr IS NOT NULL THEN
            policy_sql := policy_sql || ' WITH CHECK (' || r.with_check_expr || ')';
        END IF;
        
        policy_sql := policy_sql || ';';
        
        -- Output for debugging
        RAISE NOTICE 'Creating policy: %', policy_sql;
        
        -- Execute the policy creation
        EXECUTE policy_sql;
    END LOOP;
END $$;

-- =====================================================
-- STEP 3: Verify the fix
-- =====================================================
SELECT 
    'RLS POLICIES' as object_type,
    (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') as source_count,
    (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz') as target_count,
    CASE 
        WHEN (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_nojomarwa') = 
             (SELECT COUNT(*) FROM pg_policy p JOIN pg_class c ON p.polrelid = c.oid JOIN pg_namespace n ON c.relnamespace = n.oid WHERE n.nspname = 'tenant_taiz')
        THEN '✅ FIXED'
        ELSE '❌ STILL DIFFERS'
    END as status;
