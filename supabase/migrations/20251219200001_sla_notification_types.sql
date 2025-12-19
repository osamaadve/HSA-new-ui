-- =====================================================
-- SLA Notification Types Migration
-- Task 1.5: Add response/resolution SLA notification types
-- =====================================================
-- This migration adds new notification types for:
-- - response_sla_breach: First response deadline missed
-- - response_sla_warning: First response deadline approaching
-- - resolution_sla_breach: Resolution deadline missed
-- - resolution_sla_warning: Resolution deadline approaching (50%)
-- - resolution_sla_critical: Resolution deadline critical (80%)
-- - extension_requested: Agent requested SLA extension
-- - extension_approved: Manager approved SLA extension
-- - extension_rejected: Manager rejected SLA extension
-- =====================================================

-- =====================================================
-- Step 1: Update notifications CHECK constraint in all schemas
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    constraint_exists BOOLEAN;
BEGIN
    -- Update template_schema first
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        -- Check if notifications table exists
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'template_schema' AND table_name = 'notifications'
        ) THEN
            -- Drop existing constraint if exists
            BEGIN
                EXECUTE 'ALTER TABLE template_schema.notifications DROP CONSTRAINT IF EXISTS notifications_type_check';
            EXCEPTION WHEN OTHERS THEN
                -- Constraint might not exist, ignore
                NULL;
            END;
            
            -- Add new constraint with all SLA notification types
            EXECUTE '
                ALTER TABLE template_schema.notifications 
                ADD CONSTRAINT notifications_type_check 
                CHECK (type IN (
                    ''ticket_created'', ''ticket_assigned'', ''ticket_updated'', 
                    ''ticket_status_changed'', ''message_received'', 
                    ''sla_breach'', ''sla_warning'',
                    ''response_sla_breach'', ''response_sla_warning'',
                    ''resolution_sla_breach'', ''resolution_sla_warning'', ''resolution_sla_critical'',
                    ''team_assignment'', ''priority_changed'', ''system'',
                    ''extension_requested'', ''extension_approved'', ''extension_rejected'',
                    ''mention'', ''escalation''
                ))
            ';
            RAISE NOTICE 'Updated notifications constraint for template_schema';
        END IF;
    END IF;

    -- Update all tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        -- Check if notifications table exists in this schema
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
            
            -- Add new constraint with all SLA notification types
            EXECUTE format('
                ALTER TABLE %I.notifications 
                ADD CONSTRAINT notifications_type_check 
                CHECK (type IN (
                    ''ticket_created'', ''ticket_assigned'', ''ticket_updated'', 
                    ''ticket_status_changed'', ''message_received'', 
                    ''sla_breach'', ''sla_warning'',
                    ''response_sla_breach'', ''response_sla_warning'',
                    ''resolution_sla_breach'', ''resolution_sla_warning'', ''resolution_sla_critical'',
                    ''team_assignment'', ''priority_changed'', ''system'',
                    ''extension_requested'', ''extension_approved'', ''extension_rejected'',
                    ''mention'', ''escalation''
                ))
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Updated notifications constraint for %', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Step 2: Add notification_preferences column if not exists
-- This allows users to opt-in/out of specific notification types
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    -- Check template_schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'template_schema' AND table_name = 'users'
        ) AND NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'template_schema' 
            AND table_name = 'users' 
            AND column_name = 'notification_preferences'
        ) THEN
            EXECUTE '
                ALTER TABLE template_schema.users 
                ADD COLUMN notification_preferences JSONB DEFAULT ''{}''::jsonb
            ';
            
            -- Add comment explaining the structure
            EXECUTE '
                COMMENT ON COLUMN template_schema.users.notification_preferences IS 
                ''User notification preferences. Structure: { "email": { "sla_breach": true, ... }, "in_app": { ... } }''
            ';
            RAISE NOTICE 'Added notification_preferences column to template_schema.users';
        END IF;
    END IF;

    -- Add to all tenant schemas
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'users'
        ) AND NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = schema_record.schema_name 
            AND table_name = 'users' 
            AND column_name = 'notification_preferences'
        ) THEN
            EXECUTE format('
                ALTER TABLE %I.users 
                ADD COLUMN notification_preferences JSONB DEFAULT ''{}''::jsonb
            ', schema_record.schema_name);
            
            RAISE NOTICE 'Added notification_preferences column to %.users', schema_record.schema_name;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA Notification Types Migration Complete';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New notification types added:';
    RAISE NOTICE '  - response_sla_breach: First response deadline missed';
    RAISE NOTICE '  - response_sla_warning: First response deadline approaching';
    RAISE NOTICE '  - resolution_sla_breach: Resolution deadline missed';
    RAISE NOTICE '  - resolution_sla_warning: Resolution at 50%% threshold';
    RAISE NOTICE '  - resolution_sla_critical: Resolution at 80%% threshold';
    RAISE NOTICE '  - extension_requested: SLA extension requested';
    RAISE NOTICE '  - extension_approved: SLA extension approved';
    RAISE NOTICE '  - extension_rejected: SLA extension rejected';
    RAISE NOTICE '=====================================================';
END $$;
