-- =====================================================
-- FIX validate_team_manager FUNCTION BODY
-- =====================================================
-- The function body was still querying template.users
-- instead of the tenant's users table.
-- This fixes it to use the current schema context.
-- =====================================================

-- Fix for tenant_taiz
CREATE OR REPLACE FUNCTION tenant_taiz.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
BEGIN
    -- Skip validation if manager_id is NULL
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Look up the user in the CURRENT tenant schema
    SELECT role INTO v_role FROM tenant_taiz.users WHERE id = NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Fix for tenant_globalagency
CREATE OR REPLACE FUNCTION tenant_globalagency.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
BEGIN
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT role INTO v_role FROM tenant_globalagency.users WHERE id = NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Fix for tenant_noor
CREATE OR REPLACE FUNCTION tenant_noor.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
BEGIN
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT role INTO v_role FROM tenant_noor.users WHERE id = NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Fix for tenant_ather
CREATE OR REPLACE FUNCTION tenant_ather.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
BEGIN
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT role INTO v_role FROM tenant_ather.users WHERE id = NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Fix for tenant_example
CREATE OR REPLACE FUNCTION tenant_example.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
BEGIN
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT role INTO v_role FROM tenant_example.users WHERE id = NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Also fix the TEMPLATE so future clones are correct
CREATE OR REPLACE FUNCTION template.validate_team_manager()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_role VARCHAR;
    v_schema_name TEXT;
BEGIN
    IF NEW.manager_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Get the schema name from the trigger's table
    SELECT nspname INTO v_schema_name
    FROM pg_trigger t
    JOIN pg_class c ON t.tgrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE t.oid = TG_RELID;
    
    -- If we can't determine schema, use search_path
    IF v_schema_name IS NULL THEN
        v_schema_name := current_schema();
    END IF;

    -- Dynamic lookup in the correct schema
    EXECUTE format('SELECT role FROM %I.users WHERE id = $1', v_schema_name)
    INTO v_role
    USING NEW.manager_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
    END IF;

    IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %', v_role;
    END IF;

    RETURN NEW;
END;
$function$;

-- Verification
DO $$
DECLARE
    v_count INT;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE p.proname = 'validate_team_manager'
    AND n.nspname IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_ather', 'tenant_example')
    AND pg_get_functiondef(p.oid) LIKE '%template.users%';
    
    IF v_count = 0 THEN
        RAISE NOTICE '✓ All validate_team_manager functions fixed - no longer reference template.users';
    ELSE
        RAISE WARNING '✗ % functions still reference template.users', v_count;
    END IF;
END $$;
