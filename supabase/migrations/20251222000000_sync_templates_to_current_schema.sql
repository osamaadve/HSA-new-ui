-- ============================================================
-- Migration: 20251222000000_sync_templates_to_current_schema.sql
-- Purpose: Sync all industry templates and default template to match
--          the current tenant schema (tenant_nojomarwa reference)
-- ============================================================

-- ============================================================
-- Master function to sync a template schema to current structure
-- ============================================================

CREATE OR REPLACE FUNCTION sync_template_to_current_schema(target_schema TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
        RAISE NOTICE 'Schema % does not exist, skipping', target_schema;
        RETURN;
    END IF;

    RAISE NOTICE '========================================';
    RAISE NOTICE 'Syncing schema: %', target_schema;
    RAISE NOTICE '========================================';

    -- =========================================
    -- 1. USERS TABLE - Add notification_preferences if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'users'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema 
            AND table_name = 'users' 
            AND column_name = 'notification_preferences'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.users ADD COLUMN notification_preferences jsonb DEFAULT '{
                    "sms": false, "push": true, "email": true, "in_app": true,
                    "events": {
                        "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
                        "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
                        "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
                        "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true},
                        "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true},
                        "message_received": {"sms": false, "push": true, "email": true, "in_app": true}
                    }
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added notification_preferences to users';
        END IF;
    ELSE
        RAISE NOTICE '  users table not found, skipping';
    END IF;

    -- =========================================
    -- 2. TEAMS TABLE - Add manager_id and escalation_settings
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'teams'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema 
            AND table_name = 'teams' 
            AND column_name = 'manager_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.teams ADD COLUMN manager_id UUID REFERENCES %I.users(id)', target_schema, target_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_teams_manager_id ON %I.teams(manager_id)', target_schema);
            RAISE NOTICE '  Added manager_id to teams';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema 
            AND table_name = 'teams' 
            AND column_name = 'escalation_settings'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.teams ADD COLUMN escalation_settings jsonb NOT NULL DEFAULT '{
                    "allowed_target_teams": [],
                    "allow_agent_escalation": false,
                    "auto_assign_on_receive": true,
                    "require_manager_approval": false,
                    "notify_on_incoming_escalation": ["manager"]
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added escalation_settings to teams';
        END IF;
    ELSE
        RAISE NOTICE '  teams table not found, skipping';
    END IF;

    -- =========================================
    -- 3. TICKETS TABLE - Add all escalation columns
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'tickets'
    ) THEN
        -- is_escalated
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'is_escalated'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN is_escalated BOOLEAN NOT NULL DEFAULT false', target_schema);
            RAISE NOTICE '  Added is_escalated to tickets';
        END IF;

        -- escalation_reason
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_reason'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalation_reason TEXT', target_schema);
            RAISE NOTICE '  Added escalation_reason to tickets';
        END IF;

        -- escalation_type
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_type'
        ) THEN
            EXECUTE format($q$ALTER TABLE %I.tickets ADD COLUMN escalation_type VARCHAR DEFAULT 'auto'$q$, target_schema);
            RAISE NOTICE '  Added escalation_type to tickets';
        END IF;

        -- escalated_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added escalated_at to tickets';
        END IF;

        -- response_due_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'response_due_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN response_due_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added response_due_at to tickets';
        END IF;

        -- resolution_due_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'resolution_due_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added resolution_due_at to tickets';
        END IF;

        -- escalated_from_team_id
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_from_team_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_from_team_id UUID REFERENCES %I.teams(id)', target_schema, target_schema);
            RAISE NOTICE '  Added escalated_from_team_id to tickets';
        END IF;

        -- escalated_by_user_id
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_by_user_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_by_user_id UUID REFERENCES %I.users(id)', target_schema, target_schema);
            RAISE NOTICE '  Added escalated_by_user_id to tickets';
        END IF;

        -- escalation_count
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_count'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalation_count INTEGER NOT NULL DEFAULT 0', target_schema);
            RAISE NOTICE '  Added escalation_count to tickets';
        END IF;

        -- needs_manager_review
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'needs_manager_review'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN needs_manager_review BOOLEAN NOT NULL DEFAULT false', target_schema);
            RAISE NOTICE '  Added needs_manager_review to tickets';
        END IF;

        -- manager_review_reason
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_reason'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_reason TEXT', target_schema);
            RAISE NOTICE '  Added manager_review_reason to tickets';
        END IF;

        -- manager_review_requested_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_requested_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_requested_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added manager_review_requested_at to tickets';
        END IF;

        -- manager_review_requested_by
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_requested_by'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_requested_by UUID REFERENCES %I.users(id)', target_schema, target_schema);
            RAISE NOTICE '  Added manager_review_requested_by to tickets';
        END IF;

        -- chat_session_id (if missing)
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'chat_session_id'
        ) THEN
            -- Only add if chat_sessions table exists
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'chat_sessions') THEN
                EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN chat_session_id UUID REFERENCES %I.chat_sessions(id)', target_schema, target_schema);
                RAISE NOTICE '  Added chat_session_id to tickets';
            END IF;
        END IF;
    ELSE
        RAISE NOTICE '  tickets table not found, skipping';
    END IF;

    -- =========================================
    -- 4. BUSINESS_SETTINGS TABLE - Add working_hours and holidays JSONB
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'business_settings'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'business_settings' AND column_name = 'working_hours'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.business_settings ADD COLUMN working_hours jsonb DEFAULT '{
                    "friday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "monday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "sunday": {"end": "17:00", "start": "09:00", "enabled": false},
                    "tuesday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "saturday": {"end": "17:00", "start": "09:00", "enabled": false},
                    "thursday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "wednesday": {"end": "17:00", "start": "09:00", "enabled": true}
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added working_hours JSONB to business_settings';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'business_settings' AND column_name = 'holidays'
        ) THEN
            EXECUTE format($q$ALTER TABLE %I.business_settings ADD COLUMN holidays jsonb DEFAULT '[]'::jsonb$q$, target_schema);
            RAISE NOTICE '  Added holidays JSONB to business_settings';
        END IF;
    ELSE
        RAISE NOTICE '  business_settings table not found, skipping';
    END IF;

    -- =========================================
    -- 5. GLOBAL_ESCALATION_SETTINGS TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'global_escalation_settings'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.global_escalation_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                escalation_enabled BOOLEAN NOT NULL DEFAULT true,
                allowed_escalation_matrix JSONB NOT NULL DEFAULT '{"allowed_paths": [], "deny_all_except_listed": true}'::jsonb,
                require_escalation_reason BOOLEAN NOT NULL DEFAULT true,
                notify_source_manager_on_escalation BOOLEAN NOT NULL DEFAULT true,
                max_escalations_per_ticket INTEGER NOT NULL DEFAULT 3,
                escalation_cooldown_hours INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                auto_escalation_enabled BOOLEAN NOT NULL DEFAULT false,
                auto_escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "response_threshold_hours": 24, "resolution_threshold_hours": 72}'::jsonb,
                notify_requester_on_escalation BOOLEAN NOT NULL DEFAULT false
            )
        $q$, target_schema);
        
        -- Singleton constraint
        EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS idx_global_escalation_settings_singleton ON %I.global_escalation_settings ((true))', target_schema);
        
        -- Insert default row
        EXECUTE format('INSERT INTO %I.global_escalation_settings (id) VALUES (gen_random_uuid()) ON CONFLICT DO NOTHING', target_schema);
        
        -- RLS
        EXECUTE format('ALTER TABLE %I.global_escalation_settings ENABLE ROW LEVEL SECURITY', target_schema);
        
        RAISE NOTICE '  Created global_escalation_settings table';
    ELSE
        -- Ensure all columns exist
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'auto_escalation_enabled') THEN
            EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_enabled BOOLEAN NOT NULL DEFAULT false', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'auto_escalation_thresholds') THEN
            EXECUTE format($q$ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "response_threshold_hours": 24, "resolution_threshold_hours": 72}'::jsonb$q$, target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'notify_requester_on_escalation') THEN
            EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN notify_requester_on_escalation BOOLEAN NOT NULL DEFAULT false', target_schema);
        END IF;
        RAISE NOTICE '  global_escalation_settings already exists, ensured columns';
    END IF;

    -- =========================================
    -- 6. TICKET_ESCALATION_HISTORY TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'ticket_escalation_history'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.ticket_escalation_history (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                escalation_number INTEGER NOT NULL,
                from_team_id UUID REFERENCES %I.teams(id),
                from_team_name VARCHAR,
                to_team_id UUID NOT NULL REFERENCES %I.teams(id),
                to_team_name VARCHAR,
                escalated_by UUID NOT NULL REFERENCES %I.users(id),
                escalated_by_name VARCHAR,
                escalated_by_role VARCHAR,
                reason TEXT NOT NULL,
                previous_response_due_at TIMESTAMPTZ,
                previous_resolution_due_at TIMESTAMPTZ,
                previous_sla_status VARCHAR,
                new_response_due_at TIMESTAMPTZ,
                new_resolution_due_at TIMESTAMPTZ,
                was_pending_extension_cancelled BOOLEAN DEFAULT false,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema, target_schema);
        
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_escalation_history_ticket_id ON %I.ticket_escalation_history(ticket_id)', target_schema);
        EXECUTE format('ALTER TABLE %I.ticket_escalation_history ENABLE ROW LEVEL SECURITY', target_schema);
        
        RAISE NOTICE '  Created ticket_escalation_history table';
    END IF;

    -- =========================================
    -- 7. PENDING_ESCALATION_REQUESTS TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'pending_escalation_requests'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.pending_escalation_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                from_team_id UUID NOT NULL REFERENCES %I.teams(id),
                to_team_id UUID NOT NULL REFERENCES %I.teams(id),
                requested_by UUID NOT NULL REFERENCES %I.users(id),
                reason TEXT NOT NULL,
                status VARCHAR DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
                reviewed_by UUID REFERENCES %I.users(id),
                review_notes TEXT,
                requested_at TIMESTAMPTZ DEFAULT now(),
                reviewed_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ DEFAULT now(),
                updated_at TIMESTAMPTZ DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema, target_schema, target_schema);
        
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_ticket ON %I.pending_escalation_requests(ticket_id)', target_schema);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_status ON %I.pending_escalation_requests(status)', target_schema);
        EXECUTE format('ALTER TABLE %I.pending_escalation_requests ENABLE ROW LEVEL SECURITY', target_schema);
        
        RAISE NOTICE '  Created pending_escalation_requests table';
    END IF;

    -- =========================================
    -- 8. SLA_EXTENSION_REQUESTS TABLE (if missing)
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'sla_extension_requests'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.sla_extension_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                requested_by UUID NOT NULL REFERENCES %I.users(id),
                extension_type VARCHAR NOT NULL CHECK (extension_type IN ('response', 'resolution')),
                original_deadline TIMESTAMPTZ NOT NULL,
                requested_deadline TIMESTAMPTZ NOT NULL,
                extension_hours INTEGER NOT NULL,
                reason TEXT NOT NULL,
                status VARCHAR NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
                reviewed_by UUID REFERENCES %I.users(id),
                review_notes TEXT,
                reviewed_at TIMESTAMPTZ,
                request_number INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema);
        
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_sla_extension_ticket ON %I.sla_extension_requests(ticket_id)', target_schema);
        EXECUTE format('ALTER TABLE %I.sla_extension_requests ENABLE ROW LEVEL SECURITY', target_schema);
        
        RAISE NOTICE '  Created sla_extension_requests table';
    END IF;

    -- =========================================
    -- 9. NOTIFICATIONS TABLE - Update type CHECK constraint
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'notifications'
    ) THEN
        -- Drop and recreate the type constraint with all values
        EXECUTE format('ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check', target_schema);
        
        EXECUTE format($q$
            ALTER TABLE %I.notifications ADD CONSTRAINT notifications_type_check CHECK (
                type::text = ANY (ARRAY[
                    'ticket_created', 'ticket_assigned', 'ticket_updated', 'ticket_status_changed',
                    'message_received', 'sla_breach', 'sla_warning',
                    'response_sla_breach', 'response_sla_warning',
                    'resolution_sla_breach', 'resolution_sla_warning', 'resolution_sla_critical',
                    'extension_requested', 'extension_approved', 'extension_rejected',
                    'team_assignment', 'priority_changed',
                    'ticket_escalated', 'escalation_received', 'manager_review_requested', 'escalation_cancelled',
                    'mention', 'escalation', 'system',
                    'escalation_approval_required', 'escalation_approved', 'escalation_rejected', 'ticket_auto_assigned'
                ]::text[])
            )
        $q$, target_schema);
        
        RAISE NOTICE '  Updated notifications type constraint';
    END IF;

    -- =========================================
    -- 10. TICKET_CATEGORIES - Add default_team_id if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'ticket_categories'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'ticket_categories' AND column_name = 'default_team_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.ticket_categories ADD COLUMN default_team_id UUID REFERENCES %I.teams(id)', target_schema, target_schema);
            RAISE NOTICE '  Added default_team_id to ticket_categories';
        END IF;
    END IF;

    -- =========================================
    -- 11. TICKET_PRIORITIES - Add resolution_time_hours if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = target_schema AND table_name = 'ticket_priorities'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = target_schema AND table_name = 'ticket_priorities' AND column_name = 'resolution_time_hours'
        ) THEN
            EXECUTE format('ALTER TABLE %I.ticket_priorities ADD COLUMN resolution_time_hours INTEGER NOT NULL DEFAULT 24', target_schema);
            RAISE NOTICE '  Added resolution_time_hours to ticket_priorities';
        END IF;
    END IF;

    RAISE NOTICE '  Schema % sync complete!', target_schema;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Apply to all industry templates
-- ============================================================

SELECT sync_template_to_current_schema('template_hotel');
SELECT sync_template_to_current_schema('template_hospital');
SELECT sync_template_to_current_schema('template_software');
SELECT sync_template_to_current_schema('template_education');
SELECT sync_template_to_current_schema('template_retail');
SELECT sync_template_to_current_schema('template_realestate');
SELECT sync_template_to_current_schema('template_manufacturing');
SELECT sync_template_to_current_schema('template_finance');

-- ============================================================
-- Apply to default template (used for new tenant creation)
-- ============================================================

SELECT sync_template_to_current_schema('template');
SELECT sync_template_to_current_schema('tenant_template');

-- ============================================================
-- Summary
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TEMPLATE SYNC COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'All templates synchronized to current schema:';
    RAISE NOTICE '  - Industry templates (8)';
    RAISE NOTICE '  - Default template';
    RAISE NOTICE '  - tenant_template';
    RAISE NOTICE '';
    RAISE NOTICE 'Tables ensured:';
    RAISE NOTICE '  - teams (manager_id, escalation_settings)';
    RAISE NOTICE '  - tickets (12 escalation columns)';
    RAISE NOTICE '  - global_escalation_settings (full table)';
    RAISE NOTICE '  - ticket_escalation_history (full table)';
    RAISE NOTICE '  - pending_escalation_requests (full table)';
    RAISE NOTICE '  - sla_extension_requests (full table)';
    RAISE NOTICE '  - business_settings (working_hours, holidays)';
    RAISE NOTICE '  - notifications (updated type constraint)';
    RAISE NOTICE '=====================================================';
END $$;
