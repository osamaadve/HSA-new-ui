-- ============================================================
-- Migration: 20251221000008_escalation_notification_types.sql
-- Purpose: Add escalation notification types
-- Tasks: 4.1, 4.4
-- ============================================================

-- ============================================================
-- PART 1: Update notifications CHECK constraint with escalation types
-- ============================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Update template schemas first
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
    LOOP
        -- Check if notifications table exists
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'notifications'
        ) THEN
            -- Drop existing constraint
            BEGIN
                EXECUTE format(
                    'ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check',
                    schema_record.schema_name
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
            
            -- Add new constraint with all notification types including escalation
            EXECUTE format('
                ALTER TABLE %I.notifications 
                ADD CONSTRAINT notifications_type_check 
                CHECK (type IN (
                    -- Ticket types
                    ''ticket_created'', ''ticket_assigned'', ''ticket_updated'', 
                    ''ticket_status_changed'', ''message_received'',
                    -- SLA types
                    ''sla_breach'', ''sla_warning'',
                    ''response_sla_breach'', ''response_sla_warning'',
                    ''resolution_sla_breach'', ''resolution_sla_warning'', ''resolution_sla_critical'',
                    -- Extension types
                    ''extension_requested'', ''extension_approved'', ''extension_rejected'',
                    -- Assignment types
                    ''team_assignment'', ''priority_changed'',
                    -- Escalation types (NEW)
                    ''ticket_escalated'', ''escalation_received'', 
                    ''manager_review_requested'', ''escalation_cancelled'',
                    -- Other types
                    ''mention'', ''escalation'', ''system''
                ))
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Updated notifications constraint for %', schema_record.schema_name;
        END IF;
    END LOOP;

    -- Update all tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if notifications table exists
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'notifications'
        ) THEN
            -- Drop existing constraint
            BEGIN
                EXECUTE format(
                    'ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check',
                    schema_record.schema_name
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
            
            -- Add new constraint
            EXECUTE format('
                ALTER TABLE %I.notifications 
                ADD CONSTRAINT notifications_type_check 
                CHECK (type IN (
                    -- Ticket types
                    ''ticket_created'', ''ticket_assigned'', ''ticket_updated'', 
                    ''ticket_status_changed'', ''message_received'',
                    -- SLA types
                    ''sla_breach'', ''sla_warning'',
                    ''response_sla_breach'', ''response_sla_warning'',
                    ''resolution_sla_breach'', ''resolution_sla_warning'', ''resolution_sla_critical'',
                    -- Extension types
                    ''extension_requested'', ''extension_approved'', ''extension_rejected'',
                    -- Assignment types
                    ''team_assignment'', ''priority_changed'',
                    -- Escalation types (NEW)
                    ''ticket_escalated'', ''escalation_received'', 
                    ''manager_review_requested'', ''escalation_cancelled'',
                    -- Other types
                    ''mention'', ''escalation'', ''system''
                ))
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Updated notifications constraint for %', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- ============================================================
-- PART 2: Update manager notification preferences with escalation events
-- ============================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Update template schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'users'
        ) THEN
            -- Update managers/admins with escalation notification preferences
            EXECUTE format('
                UPDATE %I.users
                SET notification_preferences = COALESCE(notification_preferences, ''{}''::jsonb) || ''{
                    "ticket_escalated": {"sms": false, "push": true, "email": true, "in_app": true},
                    "escalation_received": {"sms": false, "push": true, "email": true, "in_app": true},
                    "manager_review_requested": {"sms": false, "push": true, "email": true, "in_app": true}
                }''::jsonb
                WHERE role IN (''support_manager'', ''system_admin'')
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Updated notification preferences for managers in %', schema_record.schema_name;
        END IF;
    END LOOP;

    -- Update tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'users'
        ) THEN
            EXECUTE format('
                UPDATE %I.users
                SET notification_preferences = COALESCE(notification_preferences, ''{}''::jsonb) || ''{
                    "ticket_escalated": {"sms": false, "push": true, "email": true, "in_app": true},
                    "escalation_received": {"sms": false, "push": true, "email": true, "in_app": true},
                    "manager_review_requested": {"sms": false, "push": true, "email": true, "in_app": true}
                }''::jsonb
                WHERE role IN (''support_manager'', ''system_admin'')
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Updated notification preferences for managers in %', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASKS 4.1, 4.4 COMPLETE: Escalation Notification Types';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New notification types added:';
    RAISE NOTICE '  - ticket_escalated: Ticket leaves source team';
    RAISE NOTICE '  - escalation_received: Ticket arrives at target team';
    RAISE NOTICE '  - manager_review_requested: Agent requests manager review';
    RAISE NOTICE '  - escalation_cancelled: Pending escalation cancelled';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Manager notification preferences updated';
    RAISE NOTICE '=====================================================';
END $$;
