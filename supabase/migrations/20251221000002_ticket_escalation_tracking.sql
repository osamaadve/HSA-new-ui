-- ============================================================
-- Migration: 20251221000002_ticket_escalation_tracking.sql
-- Purpose: Add escalation tracking fields to tickets + create history table
-- Tasks: 1.4, 1.5, 1.6
-- ============================================================

-- ============================================================
-- PART 1: Helper function to add escalation tracking to a schema
-- ============================================================

CREATE OR REPLACE FUNCTION create_ticket_escalation_tracking_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Add escalation tracking columns to tickets (Task 1.4)
    EXECUTE format($inner$
        ALTER TABLE %I.tickets
            ADD COLUMN IF NOT EXISTS escalated_from_team_id UUID
                REFERENCES %I.teams(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS escalated_by_user_id UUID
                REFERENCES %I.users(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0
    $inner$, schema_name, schema_name, schema_name);

    -- Add manager review fields (Task 1.6)
    EXECUTE format($inner$
        ALTER TABLE %I.tickets
            ADD COLUMN IF NOT EXISTS needs_manager_review BOOLEAN NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS manager_review_reason TEXT,
            ADD COLUMN IF NOT EXISTS manager_review_requested_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS manager_review_requested_by UUID
                REFERENCES %I.users(id) ON DELETE SET NULL
    $inner$, schema_name, schema_name);

    -- Indexes for tickets
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_tickets_escalated_from_team ON %I.tickets(escalated_from_team_id) WHERE escalated_from_team_id IS NOT NULL',
        schema_name
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_tickets_escalation_count ON %I.tickets(escalation_count) WHERE escalation_count > 0',
        schema_name
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_tickets_needs_manager_review ON %I.tickets(team_id, needs_manager_review) WHERE needs_manager_review = true',
        schema_name
    );

    -- Create escalation history table (Task 1.5)
    EXECUTE format($inner$
        CREATE TABLE IF NOT EXISTS %I.ticket_escalation_history (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
            escalation_number INTEGER NOT NULL,
            
            -- Team movement
            from_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL,
            from_team_name VARCHAR,  -- Denormalized for history preservation
            to_team_id UUID NOT NULL REFERENCES %I.teams(id) ON DELETE SET NULL,
            to_team_name VARCHAR,    -- Denormalized for history preservation
            
            -- Who initiated
            escalated_by UUID NOT NULL REFERENCES %I.users(id) ON DELETE SET NULL,
            escalated_by_name VARCHAR, -- Denormalized
            escalated_by_role VARCHAR, -- 'support_agent', 'support_manager', 'system_admin'
            
            -- Reason
            reason TEXT NOT NULL,
            
            -- SLA snapshot BEFORE escalation
            previous_response_due_at TIMESTAMPTZ,
            previous_resolution_due_at TIMESTAMPTZ,
            previous_sla_status VARCHAR, -- 'on_track', 'warning', 'critical', 'breached'
            
            -- SLA snapshot AFTER escalation (new deadlines)
            new_response_due_at TIMESTAMPTZ,
            new_resolution_due_at TIMESTAMPTZ,
            
            -- Metadata
            was_pending_extension_cancelled BOOLEAN DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Indexes for history table
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_escalation_history_ticket_id ON %I.ticket_escalation_history(ticket_id)',
        schema_name
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_escalation_history_created_at ON %I.ticket_escalation_history(created_at DESC)',
        schema_name
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_escalation_history_to_team ON %I.ticket_escalation_history(to_team_id)',
        schema_name
    );

    -- RLS for history table
    EXECUTE format(
        'ALTER TABLE %I.ticket_escalation_history ENABLE ROW LEVEL SECURITY',
        schema_name
    );

    EXECUTE format(
        'DROP POLICY IF EXISTS "Staff can view escalation history" ON %I.ticket_escalation_history',
        schema_name
    );
    EXECUTE format($inner$
        CREATE POLICY "Staff can view escalation history"
            ON %I.ticket_escalation_history
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM %I.users
                    WHERE auth_user_id = auth.uid()
                        AND role IN ('system_admin', 'support_manager', 'support_agent')
                )
            )
    $inner$, schema_name, schema_name);

    EXECUTE format(
        'DROP POLICY IF EXISTS "System can insert escalation history" ON %I.ticket_escalation_history',
        schema_name
    );
    EXECUTE format($inner$
        CREATE POLICY "System can insert escalation history"
            ON %I.ticket_escalation_history
            FOR INSERT
            TO authenticated
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM %I.users
                    WHERE auth_user_id = auth.uid()
                        AND role IN ('system_admin', 'support_manager', 'support_agent')
                )
            )
    $inner$, schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
-- ============================================================

SELECT create_ticket_escalation_tracking_for_schema('template_hotel');
SELECT create_ticket_escalation_tracking_for_schema('template_hospital');
SELECT create_ticket_escalation_tracking_for_schema('template_software');
SELECT create_ticket_escalation_tracking_for_schema('template_education');
SELECT create_ticket_escalation_tracking_for_schema('template_retail');
SELECT create_ticket_escalation_tracking_for_schema('template_realestate');
SELECT create_ticket_escalation_tracking_for_schema('template_manufacturing');
SELECT create_ticket_escalation_tracking_for_schema('template_finance');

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
        PERFORM create_ticket_escalation_tracking_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_ticket_escalation_tracking_for_schema(TEXT) IS 
    'Adds escalation tracking columns to tickets and creates ticket_escalation_history table';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASKS 1.4, 1.5, 1.6 COMPLETE: Escalation tracking added';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New columns on tickets: escalated_from_team_id, escalated_by_user_id,';
    RAISE NOTICE '  escalation_count, needs_manager_review, manager_review_*';
    RAISE NOTICE 'New table: ticket_escalation_history';
    RAISE NOTICE 'Applied to: all template schemas + active tenants';
    RAISE NOTICE '=====================================================';
END $$;
