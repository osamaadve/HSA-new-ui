-- ============================================================
-- Migration: 20260113000008_update_sla_functions_team_id.sql
-- Purpose: Update SLA functions to pass team_id for team-level overrides
-- ============================================================
-- Updates:
-- 1. create_ticket RPC - Pass team_id to deadline calculation
-- 2. escalate_ticket RPC - Pass team_id to deadline calculation
-- 3. reset_ticket_sla RPC - Pass team_id to deadline calculation
-- 4. calculate_sla_deadline - Support team_id parameter
-- ============================================================

-- ============================================================
-- PART 1: Update calculate_sla_deadline to accept team_id
-- ============================================================

-- Drop existing versions first
DROP FUNCTION IF EXISTS calculate_sla_deadline(UUID, TEXT);
DROP FUNCTION IF EXISTS calculate_sla_deadline(TEXT, UUID);
DROP FUNCTION IF EXISTS calculate_sla_deadline(TEXT, UUID, UUID);

-- Create new version with team_id support
CREATE OR REPLACE FUNCTION calculate_sla_deadline(
    p_schema_name TEXT,
    p_priority_id UUID,
    p_team_id UUID DEFAULT NULL
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_response_hours INTEGER;
    v_deadline TIMESTAMPTZ;
BEGIN
    -- Fetch response_time_hours from priority
    EXECUTE format(
        'SELECT response_time_hours FROM %I.ticket_priorities WHERE id = $1',
        p_schema_name
    ) INTO v_response_hours USING p_priority_id;

    -- If no response time defined, return NULL (no SLA)
    IF v_response_hours IS NULL THEN
        RETURN NULL;
    END IF;

    -- Calculate deadline using BUSINESS HOURS with team support
    v_deadline := public.calculate_business_hours_deadline(
        NOW(), 
        v_response_hours, 
        p_schema_name,
        p_team_id
    );

    RETURN v_deadline;
END;
$$;

COMMENT ON FUNCTION calculate_sla_deadline(TEXT, UUID, UUID) IS 
'Calculates SLA deadline using priority settings and business hours.
Supports team-level overrides via p_team_id parameter.';

GRANT EXECUTE ON FUNCTION calculate_sla_deadline(TEXT, UUID, UUID) TO authenticated;

-- Backward compatible overload
CREATE OR REPLACE FUNCTION calculate_sla_deadline(
    p_schema_name TEXT,
    p_priority_id UUID
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN calculate_sla_deadline(p_schema_name, p_priority_id, NULL);
END;
$$;

GRANT EXECUTE ON FUNCTION calculate_sla_deadline(TEXT, UUID) TO authenticated;

-- ============================================================
-- PART 2: Update set_ticket_sla_deadline trigger function
-- ============================================================

-- Drop existing function to allow parameter name change
DROP FUNCTION IF EXISTS create_sla_trigger_for_schema(TEXT);

CREATE OR REPLACE FUNCTION create_sla_trigger_for_schema(target_schema TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.schemata 
        WHERE schema_name = target_schema
    ) THEN
        RAISE NOTICE 'Schema % does not exist, skipping', target_schema;
        RETURN;
    END IF;

    -- Create the trigger function in the target schema (with team_id support)
    EXECUTE format('
        CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
        RETURNS TRIGGER AS $trigger$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Only set deadline if priority is assigned and deadline is null
            IF NEW.priority_id IS NOT NULL THEN
                -- Get SLA times from priority
                SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6)
                INTO v_response_hours, v_resolution_hours
                FROM %I.ticket_priorities 
                WHERE id = NEW.priority_id;
                
                IF v_response_hours IS NOT NULL THEN
                    -- Response SLA (use team_id for override if available)
                    IF NEW.response_due_at IS NULL THEN
                        NEW.response_due_at := public.calculate_business_hours_deadline(
                            COALESCE(NEW.created_at, NOW()), 
                            v_response_hours, 
                            %L,
                            NEW.team_id  -- Pass team_id for potential override
                        );
                    END IF;
                    
                    -- Resolution SLA (use team_id for override if available)
                    IF NEW.resolution_due_at IS NULL OR NEW.sla_deadline IS NULL THEN
                        NEW.resolution_due_at := public.calculate_business_hours_deadline(
                            COALESCE(NEW.created_at, NOW()), 
                            v_resolution_hours, 
                            %L,
                            NEW.team_id  -- Pass team_id for potential override
                        );
                        NEW.sla_deadline := NEW.resolution_due_at;
                    END IF;
                END IF;
            END IF;
            
            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql SECURITY DEFINER;
    ', target_schema, target_schema, target_schema, target_schema);

    -- Create or replace the trigger
    EXECUTE format('
        DROP TRIGGER IF EXISTS tr_set_ticket_sla_deadline ON %I.tickets;
        CREATE TRIGGER tr_set_ticket_sla_deadline
        BEFORE INSERT ON %I.tickets
        FOR EACH ROW
        EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    ', target_schema, target_schema, target_schema);

    RAISE NOTICE 'Updated SLA deadline trigger for schema: % (with team_id support)', target_schema;
END;
$$ LANGUAGE plpgsql;

-- Apply to all industry templates
SELECT create_sla_trigger_for_schema('template_hotel');
SELECT create_sla_trigger_for_schema('template_hospital');
SELECT create_sla_trigger_for_schema('template_software');
SELECT create_sla_trigger_for_schema('template_education');
SELECT create_sla_trigger_for_schema('template_retail');
SELECT create_sla_trigger_for_schema('template_realestate');
SELECT create_sla_trigger_for_schema('template_manufacturing');
SELECT create_sla_trigger_for_schema('template_finance');

-- Apply to existing tenant schemas
DO $$
DECLARE
    tenant_rec RECORD;
BEGIN
    FOR tenant_rec IN 
        SELECT schema_name FROM public.tenants 
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        PERFORM create_sla_trigger_for_schema(tenant_rec.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA FUNCTIONS UPDATED WITH TEAM_ID SUPPORT';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated:';
    RAISE NOTICE '  - calculate_sla_deadline(TEXT, UUID, UUID)';
    RAISE NOTICE '  - set_ticket_sla_deadline trigger (all schemas)';
    RAISE NOTICE '';
    RAISE NOTICE 'SLA calculations now check team settings first,';
    RAISE NOTICE 'then fall back to tenant settings.';
    RAISE NOTICE '=====================================================';
END $$;
