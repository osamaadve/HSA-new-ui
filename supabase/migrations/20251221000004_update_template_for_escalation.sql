-- ============================================================
-- Migration: 20251221000004_update_template_for_escalation.sql
-- Purpose: Update create_template_schema function to include escalation support
-- Task: 1.7
-- ============================================================

-- This migration patches the create_template_schema function to include:
-- 1. manager_id column on teams
-- 2. escalation_settings column on teams
-- 3. global_escalation_settings table
-- 4. Escalation tracking columns on tickets
-- 5. ticket_escalation_history table
-- 6. Related triggers, indexes, and RLS policies

-- Since modifying the massive function is error-prone, we'll create a 
-- supplementary function that adds escalation support to a schema

CREATE OR REPLACE FUNCTION add_escalation_support_to_schema(target_schema TEXT)
RETURNS void AS $$
BEGIN
  -- =========================================
  -- 1. Add manager_id to teams (nullable initially)
  -- =========================================
  EXECUTE format($q$
    ALTER TABLE %I.teams
      ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES %I.users(id)
  $q$, target_schema, target_schema);

  -- Create index
  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_teams_manager_id ON %I.teams(manager_id)
  $q$, target_schema);

  -- =========================================
  -- 2. Add escalation_settings to teams
  -- =========================================
  EXECUTE format($q$
    ALTER TABLE %I.teams
      ADD COLUMN IF NOT EXISTS escalation_settings JSONB NOT NULL DEFAULT '{
        "allow_agent_escalation": false,
        "allowed_target_teams": [],
        "require_manager_approval": false,
        "auto_assign_on_receive": true,
        "notify_on_incoming_escalation": ["manager"]
      }'::jsonb
  $q$, target_schema);

  -- =========================================
  -- 3. Create validate_team_manager trigger function
  -- =========================================
  EXECUTE format($q$
    CREATE OR REPLACE FUNCTION %I.validate_team_manager()
    RETURNS TRIGGER AS $func$
    DECLARE
      v_role VARCHAR;
    BEGIN
      IF NEW.manager_id IS NULL THEN
        RETURN NEW;
      END IF;
      
      SELECT role INTO v_role FROM %I.users WHERE id = NEW.manager_id;
      
      IF v_role IS NULL THEN
        RAISE EXCEPTION 'Manager user not found';
      END IF;
      
      IF v_role != 'support_manager' THEN
        RAISE EXCEPTION 'Team manager must have support_manager role, got: %%', v_role;
      END IF;
      
      RETURN NEW;
    END;
    $func$ LANGUAGE plpgsql
  $q$, target_schema, target_schema);

  EXECUTE format($q$
    DROP TRIGGER IF EXISTS tr_validate_team_manager ON %I.teams
  $q$, target_schema);
  
  EXECUTE format($q$
    CREATE TRIGGER tr_validate_team_manager 
      BEFORE INSERT OR UPDATE OF manager_id ON %I.teams 
      FOR EACH ROW EXECUTE FUNCTION %I.validate_team_manager()
  $q$, target_schema, target_schema);

  -- =========================================
  -- 4. Create global_escalation_settings table
  -- =========================================
  EXECUTE format($q$
    CREATE TABLE IF NOT EXISTS %I.global_escalation_settings (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      escalation_enabled BOOLEAN NOT NULL DEFAULT true,
      allowed_escalation_matrix JSONB NOT NULL DEFAULT '{
        "allowed_paths": [],
        "deny_all_except_listed": true
      }'::jsonb,
      require_escalation_reason BOOLEAN NOT NULL DEFAULT true,
      notify_source_manager_on_escalation BOOLEAN NOT NULL DEFAULT true,
      max_escalations_per_ticket INTEGER NOT NULL DEFAULT 3,
      escalation_cooldown_hours INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  $q$, target_schema);

  -- Singleton constraint
  EXECUTE format($q$
    CREATE UNIQUE INDEX IF NOT EXISTS idx_global_escalation_settings_singleton 
      ON %I.global_escalation_settings ((true))
  $q$, target_schema);

  -- Insert default row
  EXECUTE format($q$
    INSERT INTO %I.global_escalation_settings (id) 
    VALUES (gen_random_uuid()) 
    ON CONFLICT DO NOTHING
  $q$, target_schema);

  -- RLS for global_escalation_settings
  EXECUTE format($q$
    ALTER TABLE %I.global_escalation_settings ENABLE ROW LEVEL SECURITY
  $q$, target_schema);

  EXECUTE format($q$
    DROP POLICY IF EXISTS "Admins can manage global escalation settings" ON %I.global_escalation_settings
  $q$, target_schema);
  
  EXECUTE format($q$
    CREATE POLICY "Admins can manage global escalation settings"
      ON %I.global_escalation_settings
      FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role = 'system_admin'))
      WITH CHECK (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role = 'system_admin'))
  $q$, target_schema, target_schema, target_schema);

  EXECUTE format($q$
    DROP POLICY IF EXISTS "Managers can view global escalation settings" ON %I.global_escalation_settings
  $q$, target_schema);
  
  EXECUTE format($q$
    CREATE POLICY "Managers can view global escalation settings"
      ON %I.global_escalation_settings
      FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager')))
  $q$, target_schema, target_schema);

  -- =========================================
  -- 5. Add escalation tracking columns to tickets
  -- =========================================
  EXECUTE format($q$
    ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS escalated_from_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS escalated_by_user_id UUID REFERENCES %I.users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS needs_manager_review BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS manager_review_reason TEXT,
      ADD COLUMN IF NOT EXISTS manager_review_requested_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS manager_review_requested_by UUID REFERENCES %I.users(id) ON DELETE SET NULL
  $q$, target_schema, target_schema, target_schema, target_schema);

  -- Indexes for tickets
  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_tickets_escalated_from_team 
      ON %I.tickets(escalated_from_team_id) WHERE escalated_from_team_id IS NOT NULL
  $q$, target_schema);

  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_tickets_escalation_count 
      ON %I.tickets(escalation_count) WHERE escalation_count > 0
  $q$, target_schema);

  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_tickets_needs_manager_review 
      ON %I.tickets(team_id, needs_manager_review) WHERE needs_manager_review = true
  $q$, target_schema);

  -- =========================================
  -- 6. Create ticket_escalation_history table
  -- =========================================
  EXECUTE format($q$
    CREATE TABLE IF NOT EXISTS %I.ticket_escalation_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
      escalation_number INTEGER NOT NULL,
      from_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL,
      from_team_name VARCHAR,
      to_team_id UUID NOT NULL REFERENCES %I.teams(id) ON DELETE SET NULL,
      to_team_name VARCHAR,
      escalated_by UUID NOT NULL REFERENCES %I.users(id) ON DELETE SET NULL,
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

  -- Indexes for history
  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_escalation_history_ticket_id 
      ON %I.ticket_escalation_history(ticket_id)
  $q$, target_schema);

  EXECUTE format($q$
    CREATE INDEX IF NOT EXISTS idx_escalation_history_created_at 
      ON %I.ticket_escalation_history(created_at DESC)
  $q$, target_schema);

  -- RLS for history
  EXECUTE format($q$
    ALTER TABLE %I.ticket_escalation_history ENABLE ROW LEVEL SECURITY
  $q$, target_schema);

  EXECUTE format($q$
    DROP POLICY IF EXISTS "Staff can view escalation history" ON %I.ticket_escalation_history
  $q$, target_schema);
  
  EXECUTE format($q$
    CREATE POLICY "Staff can view escalation history"
      ON %I.ticket_escalation_history
      FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager', 'support_agent')))
  $q$, target_schema, target_schema);

  EXECUTE format($q$
    DROP POLICY IF EXISTS "System can insert escalation history" ON %I.ticket_escalation_history
  $q$, target_schema);
  
  EXECUTE format($q$
    CREATE POLICY "System can insert escalation history"
      ON %I.ticket_escalation_history
      FOR INSERT TO authenticated
      WITH CHECK (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager', 'support_agent')))
  $q$, target_schema, target_schema);

END;
$$ LANGUAGE plpgsql;

-- =========================================
-- Apply to all industry template schemas
-- =========================================
SELECT add_escalation_support_to_schema('template_hotel');
SELECT add_escalation_support_to_schema('template_hospital');
SELECT add_escalation_support_to_schema('template_software');
SELECT add_escalation_support_to_schema('template_education');
SELECT add_escalation_support_to_schema('template_retail');
SELECT add_escalation_support_to_schema('template_realestate');
SELECT add_escalation_support_to_schema('template_manufacturing');
SELECT add_escalation_support_to_schema('template_finance');

-- =========================================
-- COMMENTS
-- =========================================
COMMENT ON FUNCTION add_escalation_support_to_schema(TEXT) IS 
  'Adds escalation support (manager_id, settings, history table) to a tenant schema. Called during tenant provisioning and for upgrading existing tenants.';

-- =========================================
-- COMPLETION NOTICE
-- =========================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASK 1.7 COMPLETE: Escalation support added to schemas';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New columns on teams: manager_id, escalation_settings';
    RAISE NOTICE 'New table: global_escalation_settings';
    RAISE NOTICE 'New columns on tickets: escalation tracking, manager review';
    RAISE NOTICE 'New table: ticket_escalation_history';
    RAISE NOTICE '=====================================================';
END
$$;
