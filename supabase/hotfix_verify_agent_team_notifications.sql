-- ============================================================================
-- HOTFIX: Fix pending notifications to use AGENT'S team, not ticket's team
-- ============================================================================
-- Purpose: 
-- 1. Update transition_ticket_status to create notifications for agent's team
-- 2. Ensures manager of agent's team sees the notification
-- Date: 2026-01-11
-- ============================================================================

-- Step 1: Update the transition_ticket_status function
-- (This is already done in hotfix_transition_team_permissions.sql)

-- Step 2: Clear old notifications that were created with wrong team_id
-- (Optional - uncomment if you want to clear old data)
-- DELETE FROM tenant_nojomarwa.pending_status_notifications WHERE action IS NULL;

-- Step 3: Verify the change
DO $$
DECLARE
    v_has_user_team_id BOOLEAN;
BEGIN
    SELECT pg_get_functiondef(p.oid) LIKE '%v_user.team_id%'
    INTO v_has_user_team_id
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'tenant_nojomarwa'
    AND p.proname = 'transition_ticket_status';
    
    IF v_has_user_team_id THEN
        RAISE NOTICE '✅ Function uses agent team_id (v_user.team_id)';
    ELSE
        RAISE WARNING '⚠️ Function still uses ticket team_id - run hotfix';
    END IF;
END $$;

-- ============================================================================
-- MANUAL TEST: After running the main hotfix, test with:
-- ============================================================================
-- 1. Login as agent "وكيل حجز2" (who belongs to team "الكونسيرج")
-- 2. Set a ticket to "pending" status with a reason
-- 3. Login as manager "اسامة حمدي" (who manages "الكونسيرج")
-- 4. The pending notification should now appear in "طلبات التعليق" panel
