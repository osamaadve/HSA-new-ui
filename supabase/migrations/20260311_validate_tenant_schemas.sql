-- =====================================================
-- TENANT SCHEMA VALIDATION SCRIPT
-- =====================================================
-- USAGE:
--   1. Run this entire script first to create the functions
--   2. Then use these commands:
--
--   -- Validate a single tenant:
--   SELECT * FROM public.validate_tenant_schema('tenant_name');
--
--   -- Validate ALL tenants at once:
--   SELECT * FROM public.validate_all_tenant_schemas();
--
--   -- Get a summary report:
--   SELECT * FROM public.get_tenant_validation_report();
--
-- WHAT IT CHECKS:
--   - Triggers pointing to template schema functions
--   - Functions referencing template schema in body
--   - Foreign keys pointing to template tables (uses pg_constraint)
--   - Views referencing template schema
--
-- NOTE: Uses pg_constraint for FK detection (more reliable than
--       information_schema.constraint_column_usage which has join issues)
-- =====================================================

-- =====================================================
-- VALIDATION RESULTS TABLE (temporary for this session)
-- =====================================================
DROP TABLE IF EXISTS _tenant_validation_results;
CREATE TEMP TABLE _tenant_validation_results (
    id SERIAL PRIMARY KEY,
    tenant_schema TEXT NOT NULL,
    issue_type TEXT NOT NULL,
    object_type TEXT NOT NULL,
    object_name TEXT NOT NULL,
    issue_description TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'warning', -- 'critical', 'warning', 'info'
    fix_available BOOLEAN DEFAULT false,
    fix_applied BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW()
);

-- =====================================================
-- FUNCTION: Validate a single tenant schema
-- =====================================================
CREATE OR REPLACE FUNCTION public.validate_tenant_schema(p_schema_name TEXT)
RETURNS TABLE (
    issue_type TEXT,
    object_type TEXT,
    object_name TEXT,
    issue_description TEXT,
    severity TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
    v_trigger RECORD;
    v_function RECORD;
    v_constraint RECORD;
    v_view RECORD;
BEGIN
    -- ========================================
    -- CHECK 1: Triggers pointing to wrong schema functions
    -- ========================================
    FOR v_trigger IN
        SELECT 
            t.trigger_name,
            t.event_object_table,
            t.action_statement,
            -- Extract function schema from action_statement
            regexp_replace(
                regexp_replace(t.action_statement, '.*EXECUTE FUNCTION\s+', '', 'i'),
                '\(.*', '', 'i'
            ) as function_ref
        FROM information_schema.triggers t
        WHERE t.trigger_schema = p_schema_name
    LOOP
        -- Check if trigger references template schema
        IF v_trigger.function_ref LIKE 'template.%' THEN
            INSERT INTO _tenant_validation_results 
                (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
            VALUES (
                p_schema_name,
                'wrong_schema_reference',
                'trigger',
                v_trigger.trigger_name || ' ON ' || v_trigger.event_object_table,
                'Trigger calls function from template schema: ' || v_trigger.function_ref || '. Should use ' || p_schema_name || '.' || split_part(v_trigger.function_ref, '.', 2),
                'critical',
                true
            );
            
            RETURN QUERY SELECT 
                'wrong_schema_reference'::TEXT,
                'trigger'::TEXT,
                (v_trigger.trigger_name || ' ON ' || v_trigger.event_object_table)::TEXT,
                ('Trigger calls function from template schema: ' || v_trigger.function_ref)::TEXT,
                'critical'::TEXT;
        END IF;
        
        -- Check if trigger references public schema when it should be tenant-specific
        IF v_trigger.function_ref LIKE 'public.%' AND 
           v_trigger.function_ref NOT LIKE 'public.uuid_%' AND
           v_trigger.function_ref NOT LIKE 'public.clone_%' AND
           v_trigger.function_ref NOT LIKE 'public.admin_%' THEN
            -- Check if there's a tenant-specific version that should be used
            IF EXISTS (
                SELECT 1 FROM information_schema.routines 
                WHERE routine_schema = p_schema_name 
                AND routine_name = split_part(v_trigger.function_ref, '.', 2)
            ) THEN
                INSERT INTO _tenant_validation_results 
                    (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
                VALUES (
                    p_schema_name,
                    'possible_wrong_schema',
                    'trigger',
                    v_trigger.trigger_name || ' ON ' || v_trigger.event_object_table,
                    'Trigger calls public schema function but tenant-specific version exists: ' || v_trigger.function_ref,
                    'warning',
                    true
                );
                
                RETURN QUERY SELECT 
                    'possible_wrong_schema'::TEXT,
                    'trigger'::TEXT,
                    (v_trigger.trigger_name || ' ON ' || v_trigger.event_object_table)::TEXT,
                    ('Trigger calls public schema function but tenant-specific version exists')::TEXT,
                    'warning'::TEXT;
            END IF;
        END IF;
    END LOOP;
    
    -- ========================================
    -- CHECK 2: Functions referencing template schema in their body
    -- ========================================
    FOR v_function IN
        SELECT 
            r.routine_name,
            r.routine_definition
        FROM information_schema.routines r
        WHERE r.routine_schema = p_schema_name
        AND r.routine_type = 'FUNCTION'
        AND r.routine_definition IS NOT NULL
    LOOP
        -- Check if function body references template schema
        IF v_function.routine_definition ~* '\btemplate\.' THEN
            INSERT INTO _tenant_validation_results 
                (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
            VALUES (
                p_schema_name,
                'wrong_schema_in_function',
                'function',
                v_function.routine_name,
                'Function body references template schema. Should use ' || p_schema_name,
                'critical',
                false
            );
            
            RETURN QUERY SELECT 
                'wrong_schema_in_function'::TEXT,
                'function'::TEXT,
                v_function.routine_name::TEXT,
                'Function body references template schema'::TEXT,
                'critical'::TEXT;
        END IF;
    END LOOP;
    
    -- ========================================
    -- CHECK 3: Foreign keys pointing to template schema
    -- Using pg_constraint for accurate detection (information_schema has join issues)
    -- ========================================
    FOR v_constraint IN
        SELECT 
            con.conname AS constraint_name,
            src_cls.relname AS table_name,
            tgt_ns.nspname AS foreign_schema,
            tgt_cls.relname AS foreign_table
        FROM pg_constraint con
        JOIN pg_class src_cls ON con.conrelid = src_cls.oid
        JOIN pg_namespace src_ns ON src_cls.relnamespace = src_ns.oid
        JOIN pg_class tgt_cls ON con.confrelid = tgt_cls.oid
        JOIN pg_namespace tgt_ns ON tgt_cls.relnamespace = tgt_ns.oid
        WHERE con.contype = 'f'
            AND src_ns.nspname = p_schema_name
            AND tgt_ns.nspname = 'template'
    LOOP
        INSERT INTO _tenant_validation_results 
            (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
        VALUES (
            p_schema_name,
            'wrong_fk_reference',
            'constraint',
            v_constraint.constraint_name || ' ON ' || v_constraint.table_name,
            'Foreign key references template.' || v_constraint.foreign_table || '. Should reference ' || p_schema_name || '.' || v_constraint.foreign_table,
            'critical',
            false
        );
        
        RETURN QUERY SELECT 
            'wrong_fk_reference'::TEXT,
            'constraint'::TEXT,
            (v_constraint.constraint_name || ' ON ' || v_constraint.table_name)::TEXT,
            ('Foreign key references template.' || v_constraint.foreign_table)::TEXT,
            'critical'::TEXT;
    END LOOP;
    
    -- ========================================
    -- CHECK 4: Views referencing template schema
    -- ========================================
    FOR v_view IN
        SELECT 
            v.table_name AS view_name,
            v.view_definition
        FROM information_schema.views v
        WHERE v.table_schema = p_schema_name
        AND v.view_definition ~* '\btemplate\.'
    LOOP
        INSERT INTO _tenant_validation_results 
            (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
        VALUES (
            p_schema_name,
            'wrong_schema_in_view',
            'view',
            v_view.view_name,
            'View definition references template schema',
            'critical',
            false
        );
        
        RETURN QUERY SELECT 
            'wrong_schema_in_view'::TEXT,
            'view'::TEXT,
            v_view.view_name::TEXT,
            'View definition references template schema'::TEXT,
            'critical'::TEXT;
    END LOOP;
    
    -- ========================================
    -- CHECK 5: Validate required tables exist
    -- ========================================
    DECLARE
        v_required_tables TEXT[] := ARRAY['users', 'teams', 'tickets', 'ticket_messages', 'ticket_categories', 'ticket_priorities'];
        v_table TEXT;
    BEGIN
        FOREACH v_table IN ARRAY v_required_tables
        LOOP
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = p_schema_name 
                AND table_name = v_table
            ) THEN
                INSERT INTO _tenant_validation_results 
                    (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
                VALUES (
                    p_schema_name,
                    'missing_table',
                    'table',
                    v_table,
                    'Required table is missing from tenant schema',
                    'critical',
                    false
                );
                
                RETURN QUERY SELECT 
                    'missing_table'::TEXT,
                    'table'::TEXT,
                    v_table::TEXT,
                    'Required table is missing from tenant schema'::TEXT,
                    'critical'::TEXT;
            END IF;
        END LOOP;
    END;
    
    -- ========================================
    -- CHECK 6: Validate teams.manager_id column and trigger
    -- ========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'teams'
    ) THEN
        -- Check if manager_id column exists
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = p_schema_name 
            AND table_name = 'teams' 
            AND column_name = 'manager_id'
        ) THEN
            INSERT INTO _tenant_validation_results 
                (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
            VALUES (
                p_schema_name,
                'missing_column',
                'column',
                'teams.manager_id',
                'teams table is missing manager_id column',
                'warning',
                true
            );
            
            RETURN QUERY SELECT 
                'missing_column'::TEXT,
                'column'::TEXT,
                'teams.manager_id'::TEXT,
                'teams table is missing manager_id column'::TEXT,
                'warning'::TEXT;
        END IF;
        
        -- Check if validate_team_manager function exists in tenant schema
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.routines 
            WHERE routine_schema = p_schema_name 
            AND routine_name = 'validate_team_manager'
        ) THEN
            INSERT INTO _tenant_validation_results 
                (tenant_schema, issue_type, object_type, object_name, issue_description, severity, fix_available)
            VALUES (
                p_schema_name,
                'missing_function',
                'function',
                'validate_team_manager',
                'Tenant schema is missing validate_team_manager function',
                'warning',
                true
            );
            
            RETURN QUERY SELECT 
                'missing_function'::TEXT,
                'function'::TEXT,
                'validate_team_manager'::TEXT,
                'Tenant schema is missing validate_team_manager function'::TEXT,
                'warning'::TEXT;
        END IF;
    END IF;
    
    RETURN;
END;
$function$;

-- =====================================================
-- FUNCTION: Validate ALL tenant schemas
-- =====================================================
CREATE OR REPLACE FUNCTION public.validate_all_tenant_schemas()
RETURNS TABLE (
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    total_issues INT,
    critical_issues INT,
    warning_issues INT
)
LANGUAGE plpgsql
AS $function$
DECLARE
    v_tenant RECORD;
    v_issue_count INT;
    v_critical_count INT;
    v_warning_count INT;
BEGIN
    -- Clear previous results
    DELETE FROM _tenant_validation_results;
    
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'TENANT SCHEMA VALIDATION - Starting...';
    RAISE NOTICE '==========================================';
    
    FOR v_tenant IN
        SELECT t.id, t.name, t.schema_name 
        FROM public.tenants t
        WHERE t.status = 'active'
        AND t.schema_name IS NOT NULL
        AND t.schema_name != ''
        ORDER BY t.name
    LOOP
        RAISE NOTICE 'Validating: % (%)', v_tenant.name, v_tenant.schema_name;
        
        -- Run validation
        PERFORM public.validate_tenant_schema(v_tenant.schema_name);
        
        -- Count issues for this tenant
        SELECT 
            COUNT(*),
            COUNT(*) FILTER (WHERE severity = 'critical'),
            COUNT(*) FILTER (WHERE severity = 'warning')
        INTO v_issue_count, v_critical_count, v_warning_count
        FROM _tenant_validation_results
        WHERE tenant_schema = v_tenant.schema_name;
        
        IF v_issue_count > 0 THEN
            RAISE NOTICE '  → Found % issues (% critical, % warnings)', 
                v_issue_count, v_critical_count, v_warning_count;
        ELSE
            RAISE NOTICE '  → No issues found ✓';
        END IF;
        
        RETURN QUERY SELECT 
            v_tenant.id,
            v_tenant.name::TEXT,
            v_tenant.schema_name::TEXT,
            v_issue_count,
            v_critical_count,
            v_warning_count;
    END LOOP;
    
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'VALIDATION COMPLETE';
    RAISE NOTICE '==========================================';
    
    RETURN;
END;
$function$;

-- =====================================================
-- FUNCTION: Fix known issues in a tenant schema
-- =====================================================
CREATE OR REPLACE FUNCTION public.fix_tenant_schema_issues(p_schema_name TEXT)
RETURNS TABLE (
    issue_type TEXT,
    object_name TEXT,
    fix_status TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
    v_issue RECORD;
BEGIN
    RAISE NOTICE 'Fixing issues for schema: %', p_schema_name;
    
    -- Fix 1: validate_team_manager trigger
    IF EXISTS (
        SELECT 1 FROM information_schema.triggers t
        WHERE t.trigger_schema = p_schema_name
        AND t.trigger_name = 'tr_validate_team_manager'
        AND t.action_statement LIKE '%template.validate_team_manager%'
    ) THEN
        PERFORM public.fix_team_manager_trigger_for_schema(p_schema_name);
        
        UPDATE _tenant_validation_results 
        SET fix_applied = true 
        WHERE tenant_schema = p_schema_name 
        AND object_name LIKE 'tr_validate_team_manager%';
        
        RETURN QUERY SELECT 
            'wrong_schema_reference'::TEXT,
            'tr_validate_team_manager'::TEXT,
            'FIXED: Trigger now uses tenant-specific function'::TEXT;
    END IF;
    
    -- Fix 2: Add missing validate_team_manager function
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.routines 
        WHERE routine_schema = p_schema_name 
        AND routine_name = 'validate_team_manager'
    ) AND EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'teams'
    ) THEN
        PERFORM public.fix_team_manager_trigger_for_schema(p_schema_name);
        
        UPDATE _tenant_validation_results 
        SET fix_applied = true 
        WHERE tenant_schema = p_schema_name 
        AND object_name = 'validate_team_manager';
        
        RETURN QUERY SELECT 
            'missing_function'::TEXT,
            'validate_team_manager'::TEXT,
            'FIXED: Created tenant-specific function and trigger'::TEXT;
    END IF;
    
    -- Fix 3: Add missing manager_id column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'teams' 
        AND column_name = 'manager_id'
    ) AND EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'teams'
    ) THEN
        PERFORM public.add_team_manager_escalation_to_schema(p_schema_name);
        
        UPDATE _tenant_validation_results 
        SET fix_applied = true 
        WHERE tenant_schema = p_schema_name 
        AND object_name = 'teams.manager_id';
        
        RETURN QUERY SELECT 
            'missing_column'::TEXT,
            'teams.manager_id'::TEXT,
            'FIXED: Added manager_id column and related structures'::TEXT;
    END IF;
    
    RETURN;
END;
$function$;

-- =====================================================
-- FUNCTION: Fix ALL tenant schema issues
-- =====================================================
CREATE OR REPLACE FUNCTION public.fix_all_tenant_schema_issues()
RETURNS TABLE (
    schema_name TEXT,
    issues_fixed INT,
    status TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
    v_tenant RECORD;
    v_fix_count INT;
BEGIN
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'FIXING ALL TENANT SCHEMA ISSUES';
    RAISE NOTICE '==========================================';
    
    FOR v_tenant IN
        SELECT DISTINCT tenant_schema 
        FROM _tenant_validation_results
        WHERE fix_available = true AND fix_applied = false
    LOOP
        SELECT COUNT(*) INTO v_fix_count
        FROM public.fix_tenant_schema_issues(v_tenant.tenant_schema);
        
        RETURN QUERY SELECT 
            v_tenant.tenant_schema::TEXT,
            v_fix_count,
            (CASE WHEN v_fix_count > 0 THEN 'Fixed' ELSE 'No fixes needed' END)::TEXT;
    END LOOP;
    
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'ALL FIXES APPLIED';
    RAISE NOTICE '==========================================';
    
    RETURN;
END;
$function$;

-- =====================================================
-- FUNCTION: Get validation report
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_tenant_validation_report()
RETURNS TABLE (
    tenant_schema TEXT,
    issue_type TEXT,
    object_type TEXT,
    object_name TEXT,
    issue_description TEXT,
    severity TEXT,
    fix_available BOOLEAN,
    fix_applied BOOLEAN
)
LANGUAGE sql
AS $function$
    SELECT 
        tenant_schema,
        issue_type,
        object_type,
        object_name,
        issue_description,
        severity,
        fix_available,
        fix_applied
    FROM _tenant_validation_results
    ORDER BY 
        CASE severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END,
        tenant_schema,
        issue_type;
$function$;

-- =====================================================
-- RUN VALIDATION ON ALL TENANTS
-- =====================================================
DO $$
DECLARE
    v_total_tenants INT;
    v_total_issues INT;
    v_critical_issues INT;
BEGIN
    -- Run validation
    PERFORM * FROM public.validate_all_tenant_schemas();
    
    -- Get summary
    SELECT 
        COUNT(DISTINCT tenant_schema),
        COUNT(*),
        COUNT(*) FILTER (WHERE severity = 'critical')
    INTO v_total_tenants, v_total_issues, v_critical_issues
    FROM _tenant_validation_results;
    
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║              TENANT VALIDATION SUMMARY                       ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tenants with issues: %', v_total_tenants;
    RAISE NOTICE '║  Total issues found: %', v_total_issues;
    RAISE NOTICE '║  Critical issues: %', v_critical_issues;
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  To view detailed report:                                    ║';
    RAISE NOTICE '║    SELECT * FROM public.get_tenant_validation_report();      ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  To fix all issues:                                          ║';
    RAISE NOTICE '║    SELECT * FROM public.fix_all_tenant_schema_issues();      ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
    
    -- Auto-fix critical issues (commented out for manual review)
    -- IF v_critical_issues > 0 THEN
    --     RAISE NOTICE '';
    --     RAISE NOTICE 'Auto-fixing critical issues...';
    --     PERFORM * FROM public.fix_all_tenant_schema_issues();
    --     RAISE NOTICE 'Critical issues have been fixed.';
    -- END IF;
END;
$$;

-- Show final report
SELECT * FROM public.get_tenant_validation_report();

COMMENT ON FUNCTION public.validate_tenant_schema(TEXT) IS 
'Validates a single tenant schema for common issues from cloning template schema';

COMMENT ON FUNCTION public.validate_all_tenant_schemas() IS 
'Validates all active tenant schemas and reports issues';

COMMENT ON FUNCTION public.fix_tenant_schema_issues(TEXT) IS 
'Fixes known issues in a specific tenant schema';

COMMENT ON FUNCTION public.fix_all_tenant_schema_issues() IS 
'Fixes all known issues across all tenant schemas';
