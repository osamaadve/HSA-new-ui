-- =====================================================
-- BACKFILL DUAL SLA DEADLINES
-- Task 1.8: Populate existing tickets with response_due_at and resolution_due_at
-- =====================================================
-- This migration backfills SLA deadline columns for existing tickets
-- based on their priority's response_time_hours and resolution_time_hours
-- =====================================================

-- =====================================================
-- Step 1: Backfill response_due_at for active tickets
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    updated_count INTEGER;
BEGIN
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if both tables exist
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) AND EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'ticket_priorities'
        ) THEN
            -- Backfill response_due_at for tickets that don't have it set
            EXECUTE format('
                UPDATE %I.tickets t
                SET response_due_at = t.created_at + (p.response_time_hours || '' hours'')::INTERVAL
                FROM %I.ticket_priorities p
                WHERE t.priority_id = p.id
                  AND t.response_due_at IS NULL
                  AND p.response_time_hours IS NOT NULL
                  AND t.status IN (''open'', ''in_progress'', ''pending'')
            ', schema_record.schema_name, schema_record.schema_name);
            
            GET DIAGNOSTICS updated_count = ROW_COUNT;
            IF updated_count > 0 THEN
                RAISE NOTICE 'Backfilled response_due_at for % tickets in %', updated_count, schema_record.schema_name;
            END IF;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 2: Backfill resolution_due_at for active tickets
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    updated_count INTEGER;
BEGIN
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) AND EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'ticket_priorities'
        ) THEN
            -- Backfill resolution_due_at for tickets that don't have it set
            EXECUTE format('
                UPDATE %I.tickets t
                SET resolution_due_at = t.created_at + (p.resolution_time_hours || '' hours'')::INTERVAL
                FROM %I.ticket_priorities p
                WHERE t.priority_id = p.id
                  AND t.resolution_due_at IS NULL
                  AND p.resolution_time_hours IS NOT NULL
                  AND t.status IN (''open'', ''in_progress'', ''pending'')
            ', schema_record.schema_name, schema_record.schema_name);
            
            GET DIAGNOSTICS updated_count = ROW_COUNT;
            IF updated_count > 0 THEN
                RAISE NOTICE 'Backfilled resolution_due_at for % tickets in %', updated_count, schema_record.schema_name;
            END IF;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 3: Sync sla_deadline to resolution_due_at where missing
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    updated_count INTEGER;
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
            -- If sla_deadline is set but resolution_due_at isn't, copy it over
            EXECUTE format('
                UPDATE %I.tickets
                SET resolution_due_at = sla_deadline
                WHERE resolution_due_at IS NULL
                  AND sla_deadline IS NOT NULL
                  AND status IN (''open'', ''in_progress'', ''pending'')
            ', schema_record.schema_name);
            
            GET DIAGNOSTICS updated_count = ROW_COUNT;
            IF updated_count > 0 THEN
                RAISE NOTICE 'Synced sla_deadline to resolution_due_at for % tickets in %', updated_count, schema_record.schema_name;
            END IF;
            
            -- If resolution_due_at is set but sla_deadline isn't, copy it over (backward compat)
            EXECUTE format('
                UPDATE %I.tickets
                SET sla_deadline = resolution_due_at
                WHERE sla_deadline IS NULL
                  AND resolution_due_at IS NOT NULL
            ', schema_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 4: Log backfill summary
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    total_tickets INTEGER;
    tickets_with_response INTEGER;
    tickets_with_resolution INTEGER;
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'BACKFILL SUMMARY';
    RAISE NOTICE '=====================================================';
    
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) THEN
            -- Get counts
            EXECUTE format('
                SELECT 
                    COUNT(*),
                    COUNT(response_due_at),
                    COUNT(resolution_due_at)
                FROM %I.tickets
                WHERE status IN (''open'', ''in_progress'', ''pending'')
            ', schema_record.schema_name)
            INTO total_tickets, tickets_with_response, tickets_with_resolution;
            
            IF total_tickets > 0 THEN
                RAISE NOTICE '%: % active tickets, % with response SLA, % with resolution SLA',
                    schema_record.schema_name,
                    total_tickets,
                    tickets_with_response,
                    tickets_with_resolution;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Dual SLA Deadline Backfill Complete';
    RAISE NOTICE '=====================================================';
END $$;
