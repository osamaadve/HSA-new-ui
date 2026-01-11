-- ============================================================================
-- HOTFIX: Add status_permissions column to tenant_nojomarwa
-- ============================================================================

-- Add column to tenant_nojomarwa
ALTER TABLE tenant_nojomarwa.teams 
ADD COLUMN IF NOT EXISTS status_permissions JSONB 
DEFAULT '{"allow_agent_pending": true, "allow_agent_close": false}'::jsonb;

-- Verify it was added
SELECT 
    'tenant_nojomarwa' AS schema_name,
    column_name,
    data_type,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
AND table_name = 'teams'
AND column_name = 'status_permissions';

-- Show current teams with their permissions
SELECT 
    id,
    name,
    status_permissions
FROM tenant_nojomarwa.teams;

-- ============================================================================
-- Also add pending_status_notifications table if missing
-- ============================================================================
CREATE TABLE IF NOT EXISTS tenant_nojomarwa.pending_status_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL,
    agent_id UUID NOT NULL,
    reason TEXT NOT NULL,
    team_id UUID,
    manager_id UUID,
    action VARCHAR(20),
    action_by UUID,
    action_notes TEXT,
    new_assignee_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

-- ============================================================================
SELECT '✅ tenant_nojomarwa updated successfully!' AS result;
