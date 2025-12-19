-- =====================================================
-- Dual SLA Deadlines Migration
-- Tasks 1.1 & 1.2: Add resolution_due_at and fix trigger
-- =====================================================
-- This migration:
-- 1. Adds resolution_due_at column to all tenant schemas
-- 2. Updates the SLA trigger to calculate BOTH response and resolution deadlines
-- 3. Uses response_time_hours for response_due_at
-- 4. Uses resolution_time_hours for resolution_due_at
-- =====================================================

-- =====================================================
-- Step 1: Add resolution_due_at column to all schemas
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Add to template_schema first
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'template_schema' 
            AND table_name = 'tickets' 
            AND column_name = 'resolution_due_at'
        ) THEN
            EXECUTE 'ALTER TABLE template_schema.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ';
            RAISE NOTICE 'Added resolution_due_at to template_schema.tickets';
        END IF;
    END IF;

    -- Add to all tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if tickets table exists and column doesn't
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) AND NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets' 
            AND column_name = 'resolution_due_at'
        ) THEN
            EXECUTE format(
                'ALTER TABLE %I.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ',
                schema_record.schema_name
            );
            RAISE NOTICE 'Added resolution_due_at to %.tickets', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 2: Update the trigger function to handle both SLAs
-- =====================================================
CREATE OR REPLACE FUNCTION create_sla_trigger_for_schema(schema_name TEXT) RETURNS VOID AS $$
BEGIN
    -- Create the trigger function for this schema with DUAL SLA support
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
        RETURNS TRIGGER AS $trigger$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Only calculate if priority_id is set
            IF NEW.priority_id IS NOT NULL THEN
                -- Get BOTH response and resolution hours from priority
                SELECT response_time_hours, resolution_time_hours 
                INTO v_response_hours, v_resolution_hours
                FROM %I.ticket_priorities
                WHERE id = NEW.priority_id;

                -- Set Response SLA deadline (first response expected within this time)
                IF v_response_hours IS NOT NULL AND NEW.response_due_at IS NULL THEN
                    NEW.response_due_at := NOW() + (v_response_hours || ' hours')::INTERVAL;
                END IF;
                
                -- Set Resolution SLA deadline (ticket must be resolved within this time)
                IF v_resolution_hours IS NOT NULL AND NEW.resolution_due_at IS NULL THEN
                    NEW.resolution_due_at := NOW() + (v_resolution_hours || ' hours')::INTERVAL;
                END IF;
                
                -- sla_deadline defaults to resolution deadline for backward compatibility
                -- (used by existing SLA breach checks until fully migrated)
                IF NEW.sla_deadline IS NULL THEN
                    NEW.sla_deadline := COALESCE(NEW.resolution_due_at, NEW.response_due_at);
                END IF;
            END IF;

            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql;
    $func$, schema_name, schema_name);

    -- Recreate the trigger
    EXECUTE format($trg$
        DROP TRIGGER IF EXISTS tr_set_sla_deadline ON %I.tickets;
        CREATE TRIGGER tr_set_sla_deadline
            BEFORE INSERT ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    $trg$, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated SLA trigger for schema: % (now handles dual deadlines)', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Step 3: Apply updated trigger to template_schema
-- =====================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        PERFORM create_sla_trigger_for_schema('template_schema');
    END IF;
END $$;

-- =====================================================
-- Step 4: Apply updated trigger to all tenant schemas
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) THEN
            PERFORM create_sla_trigger_for_schema(schema_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 5: Create indexes for SLA deadline queries
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Template schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_tickets_response_due_at 
                 ON template_schema.tickets(response_due_at) 
                 WHERE status IN (''open'', ''in_progress'', ''pending'')';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_tickets_resolution_due_at 
                 ON template_schema.tickets(resolution_due_at) 
                 WHERE status IN (''open'', ''in_progress'', ''pending'')';
    END IF;

    -- All tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) THEN
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS idx_tickets_response_due_at 
                 ON %I.tickets(response_due_at) 
                 WHERE status IN (''open'', ''in_progress'', ''pending'')',
                schema_record.schema_name
            );
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS idx_tickets_resolution_due_at 
                 ON %I.tickets(resolution_due_at) 
                 WHERE status IN (''open'', ''in_progress'', ''pending'')',
                schema_record.schema_name
            );
            RAISE NOTICE 'Created SLA deadline indexes for %', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Dual SLA Deadlines Migration Complete';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes applied:';
    RAISE NOTICE '  1. Added resolution_due_at column to all tenant schemas';
    RAISE NOTICE '  2. Updated trigger to calculate BOTH response and resolution deadlines';
    RAISE NOTICE '  3. response_due_at uses response_time_hours from priority';
    RAISE NOTICE '  4. resolution_due_at uses resolution_time_hours from priority';
    RAISE NOTICE '  5. sla_deadline defaults to resolution_due_at (backward compat)';
    RAISE NOTICE '  6. Created indexes for SLA deadline queries';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'NEXT STEP: Run backfill migration for existing tickets';
    RAISE NOTICE '=====================================================';
END $$;
