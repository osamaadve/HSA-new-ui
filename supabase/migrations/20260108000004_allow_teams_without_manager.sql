-- ============================================================
-- Migration: 20260108000004_allow_teams_without_manager.sql
-- Purpose: Allow teams to exist without a manager (manager_id nullable)
-- ============================================================

-- Update tenant_nojomarwa schema directly
ALTER TABLE tenant_nojomarwa.teams 
ALTER COLUMN manager_id DROP NOT NULL;

-- Drop any existing deactivation trigger (if exists)
DROP TRIGGER IF EXISTS trigger_manager_removal ON tenant_nojomarwa.teams;
DROP FUNCTION IF EXISTS tenant_nojomarwa.handle_manager_removal();

-- Also update tenant_binameen if exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'tenant_binameen') THEN
        ALTER TABLE tenant_binameen.teams ALTER COLUMN manager_id DROP NOT NULL;
    END IF;
END $$;

COMMENT ON TABLE tenant_nojomarwa.teams IS 
'Teams can have optional manager (manager_id can be NULL)';
