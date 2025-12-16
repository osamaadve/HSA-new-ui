-- =====================================================
-- NOTIFICATIONS SCHEMA MIGRATION FOR EXISTING TENANTS
-- =====================================================
-- This script applies the notifications infrastructure to ALL
-- existing tenant schemas that were created before the notification
-- system was added.
-- 
-- Run this in Supabase SQL Editor after running the base migration.
-- Date: 2024-12-12
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
    tenant_schema TEXT;
    tenant_count INT := 0;
    success_count INT := 0;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Starting Notifications Migration for Existing Tenants';
    RAISE NOTICE '========================================';

    -- Loop through all active tenant schemas
    FOR tenant_record IN 
        SELECT schema_name, name 
        FROM public.tenants 
        WHERE status = 'active' 
        AND schema_name IS NOT NULL 
        AND schema_name != 'template'
    LOOP
        tenant_schema := tenant_record.schema_name;
        tenant_count := tenant_count + 1;
        
        BEGIN
            RAISE NOTICE '';
            RAISE NOTICE '----------------------------------------';
            RAISE NOTICE 'Processing tenant: % (%)', tenant_record.name, tenant_schema;
            RAISE NOTICE '----------------------------------------';

            -- =====================================================
            -- STEP 1: CREATE NOTIFICATIONS TABLE
            -- =====================================================
            EXECUTE format('
                CREATE TABLE IF NOT EXISTS %I.notifications (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_id UUID NOT NULL REFERENCES %I.users(id) ON DELETE CASCADE,
                    type VARCHAR(50) NOT NULL CHECK (type IN (
                        ''ticket_created'',
                        ''ticket_assigned'',
                        ''ticket_updated'',
                        ''ticket_status_changed'',
                        ''message_received'',
                        ''sla_breach'',
                        ''sla_warning'',
                        ''team_assignment'',
                        ''priority_changed'',
                        ''system''
                    )),
                    title VARCHAR(255) NOT NULL,
                    content TEXT NOT NULL,
                    priority VARCHAR(20) NOT NULL DEFAULT ''medium'' CHECK (priority IN (''low'', ''medium'', ''high'', ''urgent'')),
                    is_read BOOLEAN DEFAULT false NOT NULL,
                    data JSONB DEFAULT ''{}'' NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
                )
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created notifications table';

            -- =====================================================
            -- STEP 2: CREATE INDEXES
            -- =====================================================
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON %I.notifications(user_id)', tenant_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON %I.notifications(is_read) WHERE is_read = false', tenant_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON %I.notifications(created_at DESC)', tenant_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_type ON %I.notifications(type)', tenant_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_priority ON %I.notifications(priority)', tenant_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON %I.notifications(user_id, is_read) WHERE is_read = false', tenant_schema);
            RAISE NOTICE '  ✓ Created indexes';

            -- =====================================================
            -- STEP 3: ADD NOTIFICATION_PREFERENCES TO USERS TABLE
            -- =====================================================
            EXECUTE format('
                DO $inner$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.columns 
                        WHERE table_schema = %L 
                        AND table_name = ''users'' 
                        AND column_name = ''notification_preferences''
                    ) THEN
                        ALTER TABLE %I.users 
                        ADD COLUMN notification_preferences JSONB DEFAULT ''{
                            "email": true,
                            "in_app": true,
                            "push": true,
                            "sms": false,
                            "events": {
                                "ticket_created": {"email": true, "in_app": true, "push": true, "sms": false},
                                "ticket_assigned": {"email": true, "in_app": true, "push": true, "sms": false},
                                "ticket_updated": {"email": false, "in_app": true, "push": false, "sms": false},
                                "message_received": {"email": true, "in_app": true, "push": true, "sms": false},
                                "sla_breach": {"email": true, "in_app": true, "push": true, "sms": true},
                                "sla_warning": {"email": true, "in_app": true, "push": false, "sms": false}
                            }
                        }''::JSONB;
                    END IF;
                END $inner$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Added notification_preferences column to users';

            -- =====================================================
            -- STEP 4: CREATE RPC FUNCTION - mark_notification_read
            -- =====================================================
            EXECUTE format('
                CREATE OR REPLACE FUNCTION %I.mark_notification_read(p_notification_id UUID)
                RETURNS BOOLEAN
                LANGUAGE plpgsql
                SECURITY DEFINER
                AS $func$
                BEGIN
                    UPDATE %I.notifications 
                    SET is_read = true 
                    WHERE id = p_notification_id;
                    
                    RETURN FOUND;
                END;
                $func$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created mark_notification_read function';

            -- =====================================================
            -- STEP 5: CREATE RPC FUNCTION - mark_all_notifications_read
            -- =====================================================
            EXECUTE format('
                CREATE OR REPLACE FUNCTION %I.mark_all_notifications_read(p_user_id UUID)
                RETURNS INT
                LANGUAGE plpgsql
                SECURITY DEFINER
                AS $func$
                DECLARE
                    updated_count INT;
                BEGIN
                    UPDATE %I.notifications 
                    SET is_read = true 
                    WHERE user_id = p_user_id AND is_read = false;
                    
                    GET DIAGNOSTICS updated_count = ROW_COUNT;
                    RETURN updated_count;
                END;
                $func$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created mark_all_notifications_read function';

            -- =====================================================
            -- STEP 6: CREATE RPC FUNCTION - get_unread_notification_count
            -- =====================================================
            EXECUTE format('
                CREATE OR REPLACE FUNCTION %I.get_unread_notification_count(p_user_id UUID)
                RETURNS INT
                LANGUAGE plpgsql
                SECURITY DEFINER
                AS $func$
                DECLARE
                    unread_count INT;
                BEGIN
                    SELECT COUNT(*) INTO unread_count
                    FROM %I.notifications
                    WHERE user_id = p_user_id AND is_read = false;
                    
                    RETURN COALESCE(unread_count, 0);
                END;
                $func$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created get_unread_notification_count function';

            -- =====================================================
            -- STEP 7: CREATE RPC FUNCTION - create_notification
            -- =====================================================
            EXECUTE format('
                CREATE OR REPLACE FUNCTION %I.create_notification(
                    p_user_id UUID,
                    p_type VARCHAR(50),
                    p_title VARCHAR(255),
                    p_content TEXT,
                    p_priority VARCHAR(20) DEFAULT ''medium'',
                    p_data JSONB DEFAULT ''{}''
                )
                RETURNS UUID
                LANGUAGE plpgsql
                SECURITY DEFINER
                AS $func$
                DECLARE
                    new_id UUID;
                BEGIN
                    INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
                    VALUES (p_user_id, p_type, p_title, p_content, p_priority, p_data)
                    RETURNING id INTO new_id;
                    
                    RETURN new_id;
                END;
                $func$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created create_notification function';

            -- =====================================================
            -- STEP 8: CREATE RPC FUNCTION - cleanup_old_notifications
            -- =====================================================
            EXECUTE format('
                CREATE OR REPLACE FUNCTION %I.cleanup_old_notifications(days_to_keep INT DEFAULT 30)
                RETURNS INT
                LANGUAGE plpgsql
                SECURITY DEFINER
                AS $func$
                DECLARE
                    deleted_count INT;
                BEGIN
                    DELETE FROM %I.notifications 
                    WHERE is_read = true 
                    AND created_at < NOW() - (days_to_keep || '' days'')::INTERVAL;
                    
                    GET DIAGNOSTICS deleted_count = ROW_COUNT;
                    RETURN deleted_count;
                END;
                $func$
            ', tenant_schema, tenant_schema);
            RAISE NOTICE '  ✓ Created cleanup_old_notifications function';

            -- =====================================================
            -- STEP 9: ENABLE RLS (Row Level Security)
            -- =====================================================
            EXECUTE format('ALTER TABLE %I.notifications ENABLE ROW LEVEL SECURITY', tenant_schema);
            
            -- Drop existing policies if any
            EXECUTE format('DROP POLICY IF EXISTS notifications_select_own ON %I.notifications', tenant_schema);
            EXECUTE format('DROP POLICY IF EXISTS notifications_update_own ON %I.notifications', tenant_schema);
            EXECUTE format('DROP POLICY IF EXISTS notifications_delete_own ON %I.notifications', tenant_schema);
            EXECUTE format('DROP POLICY IF EXISTS notifications_insert_system ON %I.notifications', tenant_schema);
            
            -- Create RLS policies
            EXECUTE format('
                CREATE POLICY notifications_select_own ON %I.notifications
                FOR SELECT USING (
                    user_id IN (SELECT id FROM %I.users WHERE auth_user_id = auth.uid())
                )
            ', tenant_schema, tenant_schema);
            
            EXECUTE format('
                CREATE POLICY notifications_update_own ON %I.notifications
                FOR UPDATE USING (
                    user_id IN (SELECT id FROM %I.users WHERE auth_user_id = auth.uid())
                )
            ', tenant_schema, tenant_schema);
            
            EXECUTE format('
                CREATE POLICY notifications_delete_own ON %I.notifications
                FOR DELETE USING (
                    user_id IN (SELECT id FROM %I.users WHERE auth_user_id = auth.uid())
                )
            ', tenant_schema, tenant_schema);
            
            EXECUTE format('
                CREATE POLICY notifications_insert_system ON %I.notifications
                FOR INSERT WITH CHECK (true)
            ', tenant_schema);
            
            RAISE NOTICE '  ✓ Enabled RLS and created policies';

            success_count := success_count + 1;
            RAISE NOTICE '  ✓ COMPLETED for %', tenant_schema;

        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ FAILED for %: %', tenant_schema, SQLERRM;
        END;
    END LOOP;

    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Migration Complete!';
    RAISE NOTICE 'Processed: % tenants', tenant_count;
    RAISE NOTICE 'Successful: % tenants', success_count;
    RAISE NOTICE 'Failed: % tenants', tenant_count - success_count;
    RAISE NOTICE '========================================';
END $$;

-- =====================================================
-- VERIFICATION QUERY
-- =====================================================
-- Run this to verify the migration worked:
/*
SELECT 
    t.name as tenant_name,
    t.schema_name,
    EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = t.schema_name 
        AND table_name = 'notifications'
    ) as has_notifications_table,
    EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = t.schema_name 
        AND p.proname = 'create_notification'
    ) as has_create_notification_func
FROM public.tenants t
WHERE t.status = 'active' AND t.schema_name IS NOT NULL;
*/
