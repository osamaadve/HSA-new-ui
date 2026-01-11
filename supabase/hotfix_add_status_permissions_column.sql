-- ============================================================================
-- HOTFIX: Add status_permissions column to teams table
-- Run this script to fix the "column does not exist" error
-- ============================================================================

-- Add column to tenant_binameen
ALTER TABLE tenant_binameen.teams 
ADD COLUMN IF NOT EXISTS status_permissions JSONB 
DEFAULT '{"allow_agent_pending": true, "allow_agent_close": false}'::jsonb;

-- Verify it was added
SELECT 
    'tenant_binameen' AS schema_name,
    column_name,
    data_type,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_binameen'
AND table_name = 'teams'
AND column_name = 'status_permissions';

-- Show current teams with their permissions
SELECT 
    id,
    name,
    status_permissions
FROM tenant_binameen.teams;

-- ============================================================================
-- SUCCESS Message
-- ============================================================================
SELECT '✅ Column status_permissions added successfully!' AS result;
