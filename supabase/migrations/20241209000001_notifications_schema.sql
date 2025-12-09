-- =====================================================
-- NOTIFICATIONS SCHEMA MIGRATION
-- =====================================================
-- Creates notifications infrastructure in template schema
-- Date: 2024-12-09
-- =====================================================

-- =====================================================
-- STEP 1: CREATE NOTIFICATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS template.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'ticket_created',
        'ticket_assigned',
        'ticket_updated',
        'ticket_status_changed',
        'message_received',
        'sla_breach',
        'sla_warning',
        'team_assignment',
        'priority_changed',
        'system'
    )),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    is_read BOOLEAN DEFAULT false NOT NULL,
    data JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Indexes for performance
CREATE INDEX idx_template_notifications_user_id ON template.notifications(user_id);
CREATE INDEX idx_template_notifications_is_read ON template.notifications(is_read) WHERE is_read = false;
CREATE INDEX idx_template_notifications_created_at ON template.notifications(created_at DESC);
CREATE INDEX idx_template_notifications_type ON template.notifications(type);
CREATE INDEX idx_template_notifications_priority ON template.notifications(priority);
CREATE INDEX idx_template_notifications_user_unread ON template.notifications(user_id, is_read) WHERE is_read = false;

COMMENT ON TABLE template.notifications IS 'User notifications for ticket events and system alerts';
COMMENT ON COLUMN template.notifications.data IS 'Additional notification data (ticket_id, message_id, etc.)';

-- =====================================================
-- STEP 2: ADD NOTIFICATION PREFERENCES TO USERS
-- =====================================================

-- Add notification_preferences column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'users' 
        AND column_name = 'notification_preferences'
    ) THEN
        ALTER TABLE template.users 
        ADD COLUMN notification_preferences JSONB DEFAULT '{
            "email": true,
            "in_app": true,
            "push": false,
            "sms": false,
            "events": {
                "ticket_created": {"email": true, "in_app": true, "push": false, "sms": false},
                "ticket_assigned": {"email": true, "in_app": true, "push": false, "sms": false},
                "ticket_updated": {"email": false, "in_app": true, "push": false, "sms": false},
                "message_received": {"email": true, "in_app": true, "push": false, "sms": false},
                "sla_breach": {"email": true, "in_app": true, "push": true, "sms": false},
                "sla_warning": {"email": true, "in_app": true, "push": false, "sms": false}
            }
        }' NOT NULL;
        
        COMMENT ON COLUMN template.users.notification_preferences IS 'User notification channel preferences per event type';
    END IF;
END $$;

-- =====================================================
-- STEP 3: CREATE RPC FUNCTIONS
-- =====================================================

-- Function: Mark single notification as read
CREATE OR REPLACE FUNCTION template.mark_notification_as_read(
    p_notification_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_updated_count INTEGER;
BEGIN
    UPDATE template.notifications
    SET is_read = true
    WHERE id = p_notification_id
    AND is_read = false;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    RETURN v_updated_count > 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION template.mark_notification_as_read IS 'Marks a single notification as read';

-- Function: Mark all notifications as read for a user
CREATE OR REPLACE FUNCTION template.mark_all_notifications_read(
    p_user_id UUID
)
RETURNS INTEGER AS $$
DECLARE
    v_updated_count INTEGER;
BEGIN
    UPDATE template.notifications
    SET is_read = true
    WHERE user_id = p_user_id
    AND is_read = false;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    RETURN v_updated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION template.mark_all_notifications_read IS 'Marks all unread notifications as read for a user';

-- Function: Get unread notification count
CREATE OR REPLACE FUNCTION template.get_unread_notification_count(
    p_user_id UUID
)
RETURNS INTEGER AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*)::INTEGER INTO v_count
    FROM template.notifications
    WHERE user_id = p_user_id
    AND is_read = false;
    
    RETURN COALESCE(v_count, 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION template.get_unread_notification_count IS 'Returns count of unread notifications for a user';

-- Function: Cleanup old notifications (for scheduled job)
CREATE OR REPLACE FUNCTION template.cleanup_old_notifications(
    p_retention_days INTEGER DEFAULT 30
)
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM template.notifications
    WHERE created_at < NOW() - (p_retention_days || ' days')::INTERVAL
    AND is_read = true;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION template.cleanup_old_notifications IS 'Deletes read notifications older than retention period';

-- Function: Create notification (helper for triggers)
CREATE OR REPLACE FUNCTION template.create_notification(
    p_user_id UUID,
    p_type VARCHAR(50),
    p_title VARCHAR(255),
    p_content TEXT,
    p_priority VARCHAR(20) DEFAULT 'medium',
    p_data JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    v_notification_id UUID;
BEGIN
    INSERT INTO template.notifications (
        user_id,
        type,
        title,
        content,
        priority,
        data
    ) VALUES (
        p_user_id,
        p_type,
        p_title,
        p_content,
        p_priority,
        p_data
    )
    RETURNING id INTO v_notification_id;
    
    RETURN v_notification_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION template.create_notification IS 'Helper function to create notifications programmatically';

-- =====================================================
-- STEP 4: ENABLE REALTIME FOR NOTIFICATIONS
-- =====================================================

-- Enable realtime replication for notifications table
ALTER PUBLICATION supabase_realtime ADD TABLE template.notifications;

-- =====================================================
-- STEP 5: VERIFICATION
-- =====================================================

DO $$
DECLARE
    notifications_exists BOOLEAN;
    column_exists BOOLEAN;
    function_count INTEGER;
BEGIN
    -- Check notifications table
    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template' 
        AND table_name = 'notifications'
    ) INTO notifications_exists;
    
    -- Check notification_preferences column
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'template' 
        AND table_name = 'users' 
        AND column_name = 'notification_preferences'
    ) INTO column_exists;
    
    -- Check RPC functions
    SELECT COUNT(*)::INTEGER INTO function_count
    FROM information_schema.routines
    WHERE routine_schema = 'template'
    AND routine_name IN (
        'mark_notification_as_read',
        'mark_all_notifications_read',
        'get_unread_notification_count',
        'cleanup_old_notifications',
        'create_notification'
    );
    
    RAISE NOTICE '=== Notifications Schema Migration Verification ===';
    RAISE NOTICE 'Notifications table exists: %', notifications_exists;
    RAISE NOTICE 'Notification preferences column exists: %', column_exists;
    RAISE NOTICE 'RPC functions created: % of 5', function_count;
    
    IF notifications_exists AND column_exists AND function_count = 5 THEN
        RAISE NOTICE '=== Migration completed successfully ===';
    ELSE
        RAISE WARNING 'Migration incomplete - please review';
    END IF;
END $$;
