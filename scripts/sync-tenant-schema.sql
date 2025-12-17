-- =====================================================
-- Sync Tenant Schema Script
-- =====================================================
-- Purpose: Ensure tenant_nojomarwa has all latest schema updates
-- This applies all Phase 1 Enterprise Ticketing changes
-- =====================================================

-- =====================================================
-- CONFIGURATION
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';  -- Change this for other tenants
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Syncing schema: %', v_schema;
    RAISE NOTICE '=====================================================';
END $$;

-- =====================================================
-- STEP 1: Add missing columns to ticket_categories
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 1: Checking ticket_categories columns...';

    -- Add default_priority_id if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_categories' 
        AND column_name = 'default_priority_id'
    ) THEN
        EXECUTE format('ALTER TABLE %I.ticket_categories ADD COLUMN default_priority_id UUID REFERENCES %I.ticket_priorities(id) ON DELETE SET NULL', v_schema, v_schema);
        RAISE NOTICE '  Added: default_priority_id';
    ELSE
        RAISE NOTICE '  Exists: default_priority_id';
    END IF;

    -- Add default_team_id if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_categories' 
        AND column_name = 'default_team_id'
    ) THEN
        EXECUTE format('ALTER TABLE %I.ticket_categories ADD COLUMN default_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL', v_schema, v_schema);
        RAISE NOTICE '  Added: default_team_id';
    ELSE
        RAISE NOTICE '  Exists: default_team_id';
    END IF;
END $$;

-- =====================================================
-- STEP 2: Add missing columns to ticket_priorities
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 2: Checking ticket_priorities columns...';

    -- Add resolution_time_hours if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_priorities' 
        AND column_name = 'resolution_time_hours'
    ) THEN
        EXECUTE format('ALTER TABLE %I.ticket_priorities ADD COLUMN resolution_time_hours INTEGER', v_schema);
        RAISE NOTICE '  Added: resolution_time_hours';
    ELSE
        RAISE NOTICE '  Exists: resolution_time_hours';
    END IF;

    -- Add response_time_hours if missing (older schemas might not have it)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_priorities' 
        AND column_name = 'response_time_hours'
    ) THEN
        EXECUTE format('ALTER TABLE %I.ticket_priorities ADD COLUMN response_time_hours INTEGER', v_schema);
        RAISE NOTICE '  Added: response_time_hours';
    ELSE
        RAISE NOTICE '  Exists: response_time_hours';
    END IF;
END $$;

-- =====================================================
-- STEP 3: Create business_settings table if missing
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 3: Checking business_settings table...';

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = v_schema 
        AND table_name = 'business_settings'
    ) THEN
        EXECUTE format($sql$
            CREATE TABLE %I.business_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                working_days INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4],
                working_hours_start TIME NOT NULL DEFAULT '08:00',
                working_hours_end TIME NOT NULL DEFAULT '17:00',
                timezone VARCHAR NOT NULL DEFAULT 'Asia/Riyadh',
                holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
                holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],
                escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}'::jsonb,
                auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
                escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
                escalate_notify_requester BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $sql$, v_schema);

        -- Singleton constraint
        EXECUTE format('CREATE UNIQUE INDEX idx_%s_business_settings_singleton ON %I.business_settings ((true))', 
            REPLACE(v_schema, 'tenant_', ''), v_schema);

        -- Insert default row
        EXECUTE format('INSERT INTO %I.business_settings DEFAULT VALUES', v_schema);

        -- Enable RLS
        EXECUTE format('ALTER TABLE %I.business_settings ENABLE ROW LEVEL SECURITY', v_schema);

        RAISE NOTICE '  Created: business_settings table';
    ELSE
        RAISE NOTICE '  Exists: business_settings table';
        
        -- Check and add missing columns
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = v_schema AND table_name = 'business_settings' AND column_name = 'holiday_dates') THEN
            EXECUTE format('ALTER TABLE %I.business_settings ADD COLUMN holiday_dates DATE[] DEFAULT ARRAY[]::DATE[]', v_schema);
            RAISE NOTICE '    Added column: holiday_dates';
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = v_schema AND table_name = 'business_settings' AND column_name = 'holiday_names') THEN
            EXECUTE format('ALTER TABLE %I.business_settings ADD COLUMN holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[]', v_schema);
            RAISE NOTICE '    Added column: holiday_names';
        END IF;
    END IF;
END $$;

-- =====================================================
-- STEP 4: Create ticket_settings table if missing
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 4: Checking ticket_settings table...';

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_settings'
    ) THEN
        EXECUTE format($sql$
            CREATE TABLE %I.ticket_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                priority_mode VARCHAR NOT NULL DEFAULT 'auto' CHECK (priority_mode IN ('auto', 'semi_auto', 'manual')),
                allow_priority_override_roles TEXT[] DEFAULT ARRAY['support_manager'],
                auto_assign_on_create BOOLEAN NOT NULL DEFAULT true,
                require_category_selection BOOLEAN NOT NULL DEFAULT true,
                allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
                show_sla_preview BOOLEAN NOT NULL DEFAULT true,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $sql$, v_schema);

        -- Singleton constraint
        EXECUTE format('CREATE UNIQUE INDEX idx_%s_ticket_settings_singleton ON %I.ticket_settings ((true))', 
            REPLACE(v_schema, 'tenant_', ''), v_schema);

        -- Insert default row
        EXECUTE format('INSERT INTO %I.ticket_settings DEFAULT VALUES', v_schema);

        -- Enable RLS
        EXECUTE format('ALTER TABLE %I.ticket_settings ENABLE ROW LEVEL SECURITY', v_schema);

        RAISE NOTICE '  Created: ticket_settings table';
    ELSE
        RAISE NOTICE '  Exists: ticket_settings table';
        
        -- Check and add missing columns
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = v_schema AND table_name = 'ticket_settings' AND column_name = 'auto_assign_on_create') THEN
            EXECUTE format('ALTER TABLE %I.ticket_settings ADD COLUMN auto_assign_on_create BOOLEAN NOT NULL DEFAULT true', v_schema);
            RAISE NOTICE '    Added column: auto_assign_on_create';
        END IF;
        
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = v_schema AND table_name = 'ticket_settings' AND column_name = 'show_sla_preview') THEN
            EXECUTE format('ALTER TABLE %I.ticket_settings ADD COLUMN show_sla_preview BOOLEAN NOT NULL DEFAULT true', v_schema);
            RAISE NOTICE '    Added column: show_sla_preview';
        END IF;
    END IF;
END $$;

-- =====================================================
-- STEP 5: Add missing columns to tickets table
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 5: Checking tickets table columns...';

    -- Add sla_deadline if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND column_name = 'sla_deadline'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN sla_deadline TIMESTAMPTZ', v_schema);
        RAISE NOTICE '  Added: sla_deadline';
    ELSE
        RAISE NOTICE '  Exists: sla_deadline';
    END IF;

    -- Add response_due_at if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND column_name = 'response_due_at'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN response_due_at TIMESTAMPTZ', v_schema);
        RAISE NOTICE '  Added: response_due_at';
    ELSE
        RAISE NOTICE '  Exists: response_due_at';
    END IF;

    -- Add resolution_due_at if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND column_name = 'resolution_due_at'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ', v_schema);
        RAISE NOTICE '  Added: resolution_due_at';
    ELSE
        RAISE NOTICE '  Exists: resolution_due_at';
    END IF;

    -- Add first_response_at if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND column_name = 'first_response_at'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN first_response_at TIMESTAMPTZ', v_schema);
        RAISE NOTICE '  Added: first_response_at';
    ELSE
        RAISE NOTICE '  Exists: first_response_at';
    END IF;

    -- Add resolved_at if missing
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND column_name = 'resolved_at'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN resolved_at TIMESTAMPTZ', v_schema);
        RAISE NOTICE '  Added: resolved_at';
    ELSE
        RAISE NOTICE '  Exists: resolved_at';
    END IF;
END $$;

-- =====================================================
-- STEP 6: Create SLA materialization trigger
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 6: Creating SLA trigger...';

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
    $func$, v_schema, v_schema);

    -- Drop and recreate the trigger
    EXECUTE format('DROP TRIGGER IF EXISTS tr_set_sla_deadline ON %I.tickets', v_schema);
    EXECUTE format($trg$
        CREATE TRIGGER tr_set_sla_deadline
            BEFORE INSERT ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    $trg$, v_schema, v_schema);

    RAISE NOTICE '  Created: tr_set_sla_deadline trigger';
END $$;

-- =====================================================
-- STEP 7: Create RLS policies for new tables
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE 'STEP 7: Setting up RLS policies...';

    -- business_settings policies
    BEGIN
        EXECUTE format('DROP POLICY IF EXISTS business_settings_read_policy ON %I.business_settings', v_schema);
        EXECUTE format('CREATE POLICY business_settings_read_policy ON %I.business_settings FOR SELECT TO authenticated USING (true)', v_schema);
        RAISE NOTICE '  Created: business_settings_read_policy';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE '  Skipped: business_settings not found';
    END;

    BEGIN
        EXECUTE format('DROP POLICY IF EXISTS business_settings_write_policy ON %I.business_settings', v_schema);
        EXECUTE format($p$
            CREATE POLICY business_settings_write_policy ON %I.business_settings 
            FOR ALL TO authenticated 
            USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager')))
        $p$, v_schema, v_schema);
        RAISE NOTICE '  Created: business_settings_write_policy';
    EXCEPTION WHEN undefined_table THEN
        NULL;
    END;

    -- ticket_settings policies
    BEGIN
        EXECUTE format('DROP POLICY IF EXISTS ticket_settings_read_policy ON %I.ticket_settings', v_schema);
        EXECUTE format('CREATE POLICY ticket_settings_read_policy ON %I.ticket_settings FOR SELECT TO authenticated USING (true)', v_schema);
        RAISE NOTICE '  Created: ticket_settings_read_policy';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE '  Skipped: ticket_settings not found';
    END;

    BEGIN
        EXECUTE format('DROP POLICY IF EXISTS ticket_settings_write_policy ON %I.ticket_settings', v_schema);
        EXECUTE format($p$
            CREATE POLICY ticket_settings_write_policy ON %I.ticket_settings 
            FOR ALL TO authenticated 
            USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager')))
        $p$, v_schema, v_schema);
        RAISE NOTICE '  Created: ticket_settings_write_policy';
    EXCEPTION WHEN undefined_table THEN
        NULL;
    END;
END $$;

-- =====================================================
-- STEP 8: Verification - Returns results as table
-- =====================================================
-- Run this SELECT to see sync results in Supabase SQL Editor
-- =====================================================

WITH config AS (
    SELECT 'tenant_nojomarwa'::TEXT AS schema_name
),
sync_results AS (
    SELECT 1 AS num, 'ticket_categories.default_priority_id' AS item,
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'ticket_categories' AND column_name = 'default_priority_id') AS synced
    UNION ALL
    SELECT 2, 'ticket_categories.default_team_id',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'ticket_categories' AND column_name = 'default_team_id')
    UNION ALL
    SELECT 3, 'ticket_priorities.resolution_time_hours',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'ticket_priorities' AND column_name = 'resolution_time_hours')
    UNION ALL
    SELECT 4, 'business_settings table',
        EXISTS (SELECT 1 FROM information_schema.tables 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'business_settings')
    UNION ALL
    SELECT 5, 'ticket_settings table',
        EXISTS (SELECT 1 FROM information_schema.tables 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'ticket_settings')
    UNION ALL
    SELECT 6, 'tickets.sla_deadline',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'tickets' AND column_name = 'sla_deadline')
    UNION ALL
    SELECT 7, 'tickets.response_due_at',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'tickets' AND column_name = 'response_due_at')
    UNION ALL
    SELECT 8, 'business_settings.holiday_dates',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'business_settings' AND column_name = 'holiday_dates')
    UNION ALL
    SELECT 9, 'ticket_settings.priority_mode',
        EXISTS (SELECT 1 FROM information_schema.columns 
            WHERE table_schema = (SELECT schema_name FROM config)
            AND table_name = 'ticket_settings' AND column_name = 'priority_mode')
    UNION ALL
    SELECT 10, 'tr_set_sla_deadline trigger',
        EXISTS (SELECT 1 FROM pg_trigger t 
            JOIN pg_class c ON t.tgrelid = c.oid 
            JOIN pg_namespace n ON c.relnamespace = n.oid 
            WHERE n.nspname = (SELECT schema_name FROM config) 
            AND t.tgname = 'tr_set_sla_deadline')
)
SELECT 
    num AS "#",
    item AS "Schema Item",
    CASE WHEN synced THEN '✅ SYNCED' ELSE '❌ MISSING' END AS "Status"
FROM sync_results
ORDER BY num;
