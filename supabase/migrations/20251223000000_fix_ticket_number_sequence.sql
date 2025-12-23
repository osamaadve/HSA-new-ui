-- =====================================================
-- Migration: 20251223000000_fix_ticket_number_sequence.sql
-- Purpose: Ensure ticket_number sequence and DEFAULT exists in all tenant schemas
-- =====================================================
-- Issue: "null value in column ticket_number" error during ticket creation
-- Cause: Missing sequence or DEFAULT on ticket_number column
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
    seq_exists BOOLEAN;
    has_default BOOLEAN;
BEGIN
    -- Loop through all active tenant schemas
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Checking schema: %', tenant_record.schema_name;
        
        -- Check if sequence exists
        SELECT EXISTS (
            SELECT 1 FROM pg_sequences 
            WHERE schemaname = tenant_record.schema_name 
            AND sequencename = 'tickets_ticket_number_seq'
        ) INTO seq_exists;
        
        -- Create sequence if it doesn't exist
        IF NOT seq_exists THEN
            EXECUTE format('CREATE SEQUENCE IF NOT EXISTS %I.tickets_ticket_number_seq', tenant_record.schema_name);
            RAISE NOTICE '  Created missing sequence: %I.tickets_ticket_number_seq', tenant_record.schema_name;
        END IF;
        
        -- Check if ticket_number column has default
        SELECT column_default IS NOT NULL INTO has_default
        FROM information_schema.columns
        WHERE table_schema = tenant_record.schema_name
        AND table_name = 'tickets'
        AND column_name = 'ticket_number';
        
        -- Set DEFAULT if missing
        IF NOT has_default THEN
            EXECUTE format(
                'ALTER TABLE %I.tickets ALTER COLUMN ticket_number SET DEFAULT nextval(''%I.tickets_ticket_number_seq''::regclass)',
                tenant_record.schema_name,
                tenant_record.schema_name
            );
            RAISE NOTICE '  Set DEFAULT for ticket_number in %', tenant_record.schema_name;
        END IF;
        
        -- Ensure sequence is at correct value (max existing ticket_number + 1)
        EXECUTE format('
            SELECT setval(''%I.tickets_ticket_number_seq'', COALESCE((SELECT MAX(ticket_number) FROM %I.tickets), 0) + 1, false)
        ', tenant_record.schema_name, tenant_record.schema_name);
        
        RAISE NOTICE '  Synced sequence value for %', tenant_record.schema_name;
    END LOOP;
    
    -- Also check template schemas
    FOR tenant_record IN
        SELECT schemaname AS schema_name 
        FROM pg_tables 
        WHERE schemaname LIKE 'template_%' 
        AND tablename = 'tickets'
        GROUP BY schemaname
    LOOP
        RAISE NOTICE 'Checking template schema: %', tenant_record.schema_name;
        
        -- Check if sequence exists
        SELECT EXISTS (
            SELECT 1 FROM pg_sequences 
            WHERE schemaname = tenant_record.schema_name 
            AND sequencename = 'tickets_ticket_number_seq'
        ) INTO seq_exists;
        
        IF NOT seq_exists THEN
            EXECUTE format('CREATE SEQUENCE IF NOT EXISTS %I.tickets_ticket_number_seq', tenant_record.schema_name);
            RAISE NOTICE '  Created sequence for template: %', tenant_record.schema_name;
        END IF;
        
        -- Check if ticket_number column has default
        SELECT column_default IS NOT NULL INTO has_default
        FROM information_schema.columns
        WHERE table_schema = tenant_record.schema_name
        AND table_name = 'tickets'
        AND column_name = 'ticket_number';
        
        IF NOT has_default THEN
            EXECUTE format(
                'ALTER TABLE %I.tickets ALTER COLUMN ticket_number SET DEFAULT nextval(''%I.tickets_ticket_number_seq''::regclass)',
                tenant_record.schema_name,
                tenant_record.schema_name
            );
            RAISE NOTICE '  Set DEFAULT for template: %', tenant_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TICKET NUMBER SEQUENCE FIX COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'All tenant and template schemas now have:';
    RAISE NOTICE '  - tickets_ticket_number_seq sequence';
    RAISE NOTICE '  - DEFAULT nextval() on ticket_number column';
    RAISE NOTICE '=====================================================';
END $$;
