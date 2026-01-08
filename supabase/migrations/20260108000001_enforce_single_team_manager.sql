-- ============================================================
-- Migration: 20260108000001_enforce_single_team_manager.sql
-- Purpose: Prevent multiple managers per team
-- Rule: Only ONE user with role='support_manager' can have team_id to a specific team
-- ============================================================

-- ============================================================
-- PART 1: Create trigger function
-- ============================================================

CREATE OR REPLACE FUNCTION create_single_manager_trigger_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the trigger function
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.check_single_team_manager()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_existing_manager_count INTEGER;
            v_existing_manager_name TEXT;
        BEGIN
            -- Only check if user is a manager and has a team and is active
            IF NEW.role = 'support_manager' AND NEW.team_id IS NOT NULL AND NEW.is_active = true THEN
                -- Check if another active manager exists in same team
                SELECT COUNT(*), MAX(full_name) 
                INTO v_existing_manager_count, v_existing_manager_name
                FROM %I.users 
                WHERE team_id = NEW.team_id 
                  AND role = 'support_manager' 
                  AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
                  AND is_active = true;
                
                IF v_existing_manager_count > 0 THEN
                    RAISE EXCEPTION 'هذا الفريق لديه مدير بالفعل (%%)', v_existing_manager_name
                        USING HINT = 'يمكنك إلغاء تفعيل المدير الحالي أولاً أو اختيار فريق آخر';
                END IF;
            END IF;
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql;
    $inner$, schema_name, schema_name);

    -- Drop existing trigger if any
    EXECUTE format('DROP TRIGGER IF EXISTS prevent_duplicate_team_manager ON %I.users', schema_name);

    -- Create trigger
    EXECUTE format($inner$
        CREATE TRIGGER prevent_duplicate_team_manager
        BEFORE INSERT OR UPDATE ON %I.users
        FOR EACH ROW 
        WHEN (NEW.role = 'support_manager' AND NEW.team_id IS NOT NULL)
        EXECUTE FUNCTION %I.check_single_team_manager()
    $inner$, schema_name, schema_name);

    RAISE NOTICE 'Created single team manager trigger for schema %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to template schemas
-- ============================================================

SELECT create_single_manager_trigger_for_schema('template_hotel');
SELECT create_single_manager_trigger_for_schema('template_hospital');
SELECT create_single_manager_trigger_for_schema('template_software');
SELECT create_single_manager_trigger_for_schema('template_education');
SELECT create_single_manager_trigger_for_schema('template_retail');
SELECT create_single_manager_trigger_for_schema('template_realestate');
SELECT create_single_manager_trigger_for_schema('template_manufacturing');
SELECT create_single_manager_trigger_for_schema('template_finance');

-- ============================================================
-- PART 3: Apply to active tenants
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT schema_name FROM tenants WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Applying single manager trigger to: %', tenant_record.schema_name;
        PERFORM create_single_manager_trigger_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- PART 4: Diagnostic query to find existing violations
-- (Run this manually to see which teams have multiple managers)
-- ============================================================

-- Uncomment and run to find violations:
/*
SELECT 
    t.id as team_id,
    t.name as team_name,
    COUNT(*) as manager_count,
    string_agg(u.full_name || ' (' || u.email || ')', ', ') as managers
FROM tenant_nojomarwa.users u
JOIN tenant_nojomarwa.teams t ON t.id = u.team_id
WHERE u.role = 'support_manager' AND u.is_active = true
GROUP BY t.id, t.name
HAVING COUNT(*) > 1
ORDER BY manager_count DESC;
*/

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'MIGRATION COMPLETE: Single Team Manager Enforcement';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Created trigger: prevent_duplicate_team_manager';
    RAISE NOTICE 'Applied to all template and tenant schemas';
    RAISE NOTICE '';
    RAISE NOTICE 'Behavior:';
    RAISE NOTICE '  - INSERT/UPDATE of user with role=support_manager';
    RAISE NOTICE '  - If team already has active manager -> BLOCKED';
    RAISE NOTICE '  - Error: "هذا الفريق لديه مدير بالفعل"';
    RAISE NOTICE '=====================================================';
END $$;
