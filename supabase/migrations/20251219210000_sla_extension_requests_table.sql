-- =====================================================
-- SLA EXTENSION REQUESTS TABLE
-- Task 2.1: Create table for agent extension requests
-- =====================================================
-- This migration creates the sla_extension_requests table for:
-- - Agents to request deadline extensions
-- - Managers to approve/reject requests
-- - Tracking extension history per ticket
-- =====================================================

-- =====================================================
-- Step 1: Create table in template_schema
-- =====================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        -- Check if table doesn't already exist
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'template_schema' 
            AND table_name = 'sla_extension_requests'
        ) THEN
            EXECUTE '
                CREATE TABLE template_schema.sla_extension_requests (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    ticket_id UUID NOT NULL REFERENCES template_schema.tickets(id) ON DELETE CASCADE,
                    requested_by UUID NOT NULL REFERENCES template_schema.users(id),
                    extension_type VARCHAR NOT NULL CHECK (extension_type IN (''response'', ''resolution'')),
                    original_deadline TIMESTAMPTZ NOT NULL,
                    requested_deadline TIMESTAMPTZ NOT NULL,
                    extension_hours INTEGER NOT NULL,
                    reason TEXT NOT NULL,
                    status VARCHAR NOT NULL DEFAULT ''pending'' CHECK (status IN (''pending'', ''approved'', ''rejected'', ''cancelled'')),
                    reviewed_by UUID REFERENCES template_schema.users(id),
                    review_notes TEXT,
                    reviewed_at TIMESTAMPTZ,
                    request_number INTEGER NOT NULL DEFAULT 1,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
            ';
            
            -- Create indexes
            EXECUTE 'CREATE INDEX idx_sla_extension_requests_ticket ON template_schema.sla_extension_requests(ticket_id)';
            EXECUTE 'CREATE INDEX idx_sla_extension_requests_pending ON template_schema.sla_extension_requests(status) WHERE status = ''pending''';
            EXECUTE 'CREATE INDEX idx_sla_extension_requests_requester ON template_schema.sla_extension_requests(requested_by)';
            
            RAISE NOTICE 'Created sla_extension_requests table in template_schema';
        ELSE
            RAISE NOTICE 'sla_extension_requests table already exists in template_schema';
        END IF;
    END IF;
END $$;

-- =====================================================
-- Step 2: Create table in all tenant schemas
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if tickets table exists (required for FK)
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'tickets'
        ) AND NOT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'sla_extension_requests'
        ) THEN
            -- Create the table
            EXECUTE format('
                CREATE TABLE %I.sla_extension_requests (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                    requested_by UUID NOT NULL REFERENCES %I.users(id),
                    extension_type VARCHAR NOT NULL CHECK (extension_type IN (''response'', ''resolution'')),
                    original_deadline TIMESTAMPTZ NOT NULL,
                    requested_deadline TIMESTAMPTZ NOT NULL,
                    extension_hours INTEGER NOT NULL,
                    reason TEXT NOT NULL,
                    status VARCHAR NOT NULL DEFAULT ''pending'' CHECK (status IN (''pending'', ''approved'', ''rejected'', ''cancelled'')),
                    reviewed_by UUID REFERENCES %I.users(id),
                    review_notes TEXT,
                    reviewed_at TIMESTAMPTZ,
                    request_number INTEGER NOT NULL DEFAULT 1,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
            ', schema_record.schema_name, schema_record.schema_name, schema_record.schema_name, schema_record.schema_name);
            
            -- Create indexes
            EXECUTE format('CREATE INDEX idx_sla_extension_requests_ticket ON %I.sla_extension_requests(ticket_id)', schema_record.schema_name);
            EXECUTE format('CREATE INDEX idx_sla_extension_requests_pending ON %I.sla_extension_requests(status) WHERE status = ''pending''', schema_record.schema_name);
            EXECUTE format('CREATE INDEX idx_sla_extension_requests_requester ON %I.sla_extension_requests(requested_by)', schema_record.schema_name);
            
            RAISE NOTICE 'Created sla_extension_requests table in %', schema_record.schema_name;
        ELSIF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'sla_extension_requests'
        ) THEN
            RAISE NOTICE 'sla_extension_requests table already exists in %', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 3: Create updated_at trigger function
-- =====================================================
CREATE OR REPLACE FUNCTION update_sla_extension_request_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Step 4: Add updated_at triggers to all schemas
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Template schema
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template_schema' 
        AND table_name = 'sla_extension_requests'
    ) THEN
        EXECUTE 'DROP TRIGGER IF EXISTS tr_sla_extension_requests_updated_at ON template_schema.sla_extension_requests';
        EXECUTE '
            CREATE TRIGGER tr_sla_extension_requests_updated_at
            BEFORE UPDATE ON template_schema.sla_extension_requests
            FOR EACH ROW
            EXECUTE FUNCTION update_sla_extension_request_timestamp()
        ';
    END IF;

    -- Tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'sla_extension_requests'
        ) THEN
            EXECUTE format('DROP TRIGGER IF EXISTS tr_sla_extension_requests_updated_at ON %I.sla_extension_requests', schema_record.schema_name);
            EXECUTE format('
                CREATE TRIGGER tr_sla_extension_requests_updated_at
                BEFORE UPDATE ON %I.sla_extension_requests
                FOR EACH ROW
                EXECUTE FUNCTION update_sla_extension_request_timestamp()
            ', schema_record.schema_name);
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA Extension Requests Table Migration Complete';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Table created with columns:';
    RAISE NOTICE '  - ticket_id: Reference to ticket';
    RAISE NOTICE '  - extension_type: response or resolution';
    RAISE NOTICE '  - original_deadline / requested_deadline';
    RAISE NOTICE '  - extension_hours: Hours requested';
    RAISE NOTICE '  - reason: Agent justification';
    RAISE NOTICE '  - status: pending/approved/rejected/cancelled';
    RAISE NOTICE '  - reviewed_by / review_notes / reviewed_at';
    RAISE NOTICE '=====================================================';
END $$;
