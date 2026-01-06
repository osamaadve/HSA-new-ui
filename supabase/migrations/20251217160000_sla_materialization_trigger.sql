-- =====================================================
-- SLA Materialization Trigger
-- Gap 4: Calculate and store SLA deadline at DB level
-- =====================================================
-- This trigger ensures sla_deadline is automatically set when
-- a ticket is created, based on the priority's response_time_hours
-- =====================================================

-- Function to calculate SLA deadline (simple version - adds hours)
-- Note: Full business hours calculation is done by the edge function,
-- this provides a fallback/baseline materialization
CREATE OR REPLACE FUNCTION calculate_sla_deadline(
    p_priority_id UUID,
    p_schema_name TEXT
) RETURNS TIMESTAMPTZ AS $$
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

    -- Calculate deadline (simple: now + hours)
    -- Note: Business hours adjustment is handled by the sla-management edge function
    v_deadline := NOW() + (v_response_hours || ' hours')::INTERVAL;

    RETURN v_deadline;
END;
$$ LANGUAGE plpgsql;

-- Create trigger function template (to be created per schema)
CREATE OR REPLACE FUNCTION create_sla_trigger_for_schema(schema_name TEXT) RETURNS VOID AS $$
BEGIN
    -- Create the trigger function for this schema
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
        RETURNS TRIGGER AS $trigger$
        DECLARE
            v_response_hours INTEGER;
        BEGIN
            -- Only set if not already set and priority_id exists
            IF NEW.sla_deadline IS NULL AND NEW.priority_id IS NOT NULL THEN
                -- Get response_time_hours from priority
                SELECT response_time_hours INTO v_response_hours
                FROM %I.ticket_priorities
                WHERE id = NEW.priority_id;

                -- Calculate and set deadline if response time is defined
                IF v_response_hours IS NOT NULL THEN
                    NEW.sla_deadline := NOW() + (v_response_hours || ' hours')::INTERVAL;
                    NEW.response_due_at := NEW.sla_deadline;
                END IF;
            END IF;

            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql;
    $func$, schema_name, schema_name);

    -- Create the trigger
    EXECUTE format($trg$
        DROP TRIGGER IF EXISTS tr_set_sla_deadline ON %I.tickets;
        CREATE TRIGGER tr_set_sla_deadline
            BEFORE INSERT ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    $trg$, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Created SLA trigger for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to template_schema
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        PERFORM create_sla_trigger_for_schema('template_schema');
    END IF;
END $$;

-- Apply to all tenant schemas
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if tickets table exists in this schema
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) THEN
            PERFORM create_sla_trigger_for_schema(schema_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- Update create_template_schema function to include this trigger for new tenants
-- (This ensures new tenants get the trigger automatically)

RAISE NOTICE '=====================================================';
RAISE NOTICE 'SLA Materialization Trigger Migration Complete';
RAISE NOTICE '=====================================================';
RAISE NOTICE 'Trigger: tr_set_sla_deadline';
RAISE NOTICE 'Function: set_ticket_sla_deadline()';
RAISE NOTICE 'Behavior: Auto-sets sla_deadline on ticket INSERT';
RAISE NOTICE '=====================================================';
