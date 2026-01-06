-- ============================================================
-- Migration: 20251221000000_add_team_manager_escalation.sql
-- Purpose: Add manager_id and escalation_settings to teams table
-- Tasks: 1.1, 1.2
-- ============================================================

-- ============================================================
-- PART 1: Helper function to add manager and escalation to a schema
-- ============================================================

CREATE OR REPLACE FUNCTION add_team_manager_escalation_to_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Add manager_id column to teams (Task 1.1)
    EXECUTE format(
        'ALTER TABLE %I.teams ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES %I.users(id)',
        schema_name, schema_name
    );

    -- Create index for performance
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_teams_manager_id ON %I.teams(manager_id)',
        schema_name
    );

    -- Add escalation_settings column to teams (Task 1.2)
    EXECUTE format($inner$
        ALTER TABLE %I.teams
        ADD COLUMN IF NOT EXISTS escalation_settings JSONB NOT NULL DEFAULT '{
            "allow_agent_escalation": false,
            "allowed_target_teams": [],
            "require_manager_approval": false,
            "auto_assign_on_receive": true,
            "notify_on_incoming_escalation": ["manager"]
        }'::jsonb
    $inner$, schema_name);

    -- Create validation trigger function for manager role
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.validate_team_manager()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_role VARCHAR;
        BEGIN
            -- Skip validation if manager_id is NULL (during migration)
            IF NEW.manager_id IS NULL THEN
                RETURN NEW;
            END IF;

            SELECT role INTO v_role FROM %I.users WHERE id = NEW.manager_id;

            IF v_role IS NULL THEN
                RAISE EXCEPTION 'Manager user not found';
            END IF;

            IF v_role != 'support_manager' THEN
                RAISE EXCEPTION 'Team manager must have support_manager role, got: %%', v_role;
            END IF;

            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql
    $inner$, schema_name, schema_name);

    -- Create trigger
    EXECUTE format(
        'DROP TRIGGER IF EXISTS tr_validate_team_manager ON %I.teams',
        schema_name
    );
    EXECUTE format(
        'CREATE TRIGGER tr_validate_team_manager BEFORE INSERT OR UPDATE OF manager_id ON %I.teams FOR EACH ROW EXECUTE FUNCTION %I.validate_team_manager()',
        schema_name, schema_name
    );
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
-- ============================================================

SELECT add_team_manager_escalation_to_schema('template_hotel');
SELECT add_team_manager_escalation_to_schema('template_hospital');
SELECT add_team_manager_escalation_to_schema('template_software');
SELECT add_team_manager_escalation_to_schema('template_education');
SELECT add_team_manager_escalation_to_schema('template_retail');
SELECT add_team_manager_escalation_to_schema('template_realestate');
SELECT add_team_manager_escalation_to_schema('template_manufacturing');
SELECT add_team_manager_escalation_to_schema('template_finance');

-- ============================================================
-- PART 3: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM add_team_manager_escalation_to_schema(tenant_record.schema_name);
        
        -- Assign first available manager to teams without one
        EXECUTE format($inner$
            UPDATE %I.teams t
            SET manager_id = (
                SELECT id FROM %I.users
                WHERE role = 'support_manager' AND is_active = true
                LIMIT 1
            )
            WHERE t.manager_id IS NULL
        $inner$, tenant_record.schema_name, tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION add_team_manager_escalation_to_schema(TEXT) IS 
    'Adds manager_id and escalation_settings columns to teams table with validation trigger';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASKS 1.1, 1.2 COMPLETE: Team manager & escalation added';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New columns: manager_id, escalation_settings';
    RAISE NOTICE 'New trigger: tr_validate_team_manager';
    RAISE NOTICE 'Applied to: all template schemas + active tenants';
    RAISE NOTICE '=====================================================';
END $$;
