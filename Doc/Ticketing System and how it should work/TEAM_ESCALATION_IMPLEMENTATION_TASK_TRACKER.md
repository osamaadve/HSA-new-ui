# Team Escalation Implementation Task Tracker

**Created:** December 21, 2025  
**Based On:** TO_BE_TEAM_ESCALATION_ARCHITECTURE.md  
**Status:** 🔴 Not Started  
**Last Updated:** December 21, 2025

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Gap Analysis Summary](#gap-analysis-summary)
3. [Implementation Phases Overview](#implementation-phases-overview)
4. [Phase 1: Schema Changes](#phase-1-schema-changes-foundation)
5. [Phase 2: SLA Reset Logic](#phase-2-sla-reset-logic)
6. [Phase 3: Escalation API & Backend](#phase-3-escalation-api--backend)
7. [Phase 4: Notification Updates](#phase-4-notification-updates)
8. [Phase 5: UI Implementation](#phase-5-ui-implementation)
9. [Phase 6: Testing & Validation](#phase-6-testing--validation)
10. [Files Impact Summary](#files-impact-summary)
11. [Data Migration Plan](#data-migration-plan)
12. [Rollback Plan](#rollback-plan)

---

## Executive Summary

This task tracker implements the Team Management, Assignment & Escalation architecture to address critical gaps identified in the AS-IS analysis. The implementation ensures compliance with all 14 governing rules and provides a complete escalation workflow with SLA reset mechanics.

### Total Scope

| Metric                   | Count |
| :----------------------- | :---- |
| Total Tasks              | 42    |
| New Database Tables      | 2     |
| Modified Database Tables | 2     |
| New RPC Functions        | 12    |
| Modified RPC Functions   | 3     |
| New API Routes           | 4     |
| Modified API Routes      | 3     |
| New Edge Functions       | 0     |
| Modified Edge Functions  | 3     |
| New UI Components        | 7     |
| Modified UI Components   | 6     |
| New Migrations           | 7     |

---

## Gap Analysis Summary

| Gap ID | Description                       | AS-IS State                            | TO-BE State                            | Impact                           |
| :----- | :-------------------------------- | :------------------------------------- | :------------------------------------- | :------------------------------- |
| GAP-01 | No `manager_id` in teams table    | Teams have no manager binding          | Each team has required `manager_id` FK | Cannot determine team ownership  |
| GAP-02 | Escalation is notification-only   | Sets flags, sends alerts, no routing   | Ticket moves to target team queue      | Escalated tickets not routed     |
| GAP-03 | No SLA reset on reassignment      | SLA deadline unchanged on reassignment | SLA recalculated on team/agent change  | SLA stays with original deadline |
| GAP-04 | Global manager notifications      | All managers receive all SLA alerts    | Only team's manager receives alerts    | Notification spam                |
| GAP-05 | No escalation permission model    | Any user could theoretically escalate  | 3-tier permission hierarchy            | Uncontrolled escalation          |
| GAP-06 | No escalation target constraints  | Unlimited cross-team paths             | Admin-defined allowed paths            | No governance                    |
| GAP-07 | `escalate_to_manager` flag unused | Flag exists but has no effect          | Remove or implement properly           | Misleading config                |

---

## Implementation Phases Overview

| Phase     | Description                 | Tasks  | Effort      | Status     |
| :-------- | :-------------------------- | :----- | :---------- | :--------- |
| Phase 1   | Schema Changes (Foundation) | 10     | 20 hrs      | ⬜ Pending |
| Phase 2   | SLA Reset Logic             | 5      | 14 hrs      | ⬜ Pending |
| Phase 3   | Escalation API & Backend    | 10     | 24 hrs      | ⬜ Pending |
| Phase 4   | Notification Updates        | 5      | 12 hrs      | ⬜ Pending |
| Phase 5   | UI Implementation           | 8      | 28 hrs      | ⬜ Pending |
| Phase 6   | Testing & Validation        | 4      | 16 hrs      | ⬜ Pending |
| **TOTAL** |                             | **42** | **114 hrs** |            |

---

## PHASE 1: SCHEMA CHANGES (Foundation)

### Task 1.1: Add `manager_id` Column to Teams Table

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** None  
**Addresses:** GAP-01

#### Description

Add required `manager_id` FK to `teams` table linking each team to exactly one manager. This is the foundational change that enables team-scoped manager ownership.

#### Files to Create/Modify

| File                                                                 | Action | Purpose              |
| :------------------------------------------------------------------- | :----- | :------------------- |
| `supabase/migrations/20251221000000_add_team_manager_escalation.sql` | CREATE | Migration file       |
| `supabase/AI_SCHEMA_REFERENCE.sql`                                   | MODIFY | Update documentation |

#### Implementation

```sql
-- ============================================================
-- Migration: 20251221000000_add_team_manager_escalation.sql
-- Purpose: Add manager_id and escalation_settings to teams
-- ============================================================

-- 1. Add manager_id column (initially nullable for migration)
ALTER TABLE template_schema.teams
  ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES template_schema.users(id);

-- 2. Create index for performance
CREATE INDEX IF NOT EXISTS idx_teams_manager_id
  ON template_schema.teams(manager_id);

-- 3. Apply to all existing tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
  schema_name TEXT;
BEGIN
  FOR tenant_record IN
    SELECT id, schema_name as sname FROM public.tenants WHERE status = 'active'
  LOOP
    schema_name := tenant_record.sname;

    -- Add column
    EXECUTE format(
      'ALTER TABLE %I.teams ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES %I.users(id)',
      schema_name, schema_name
    );

    -- Create index
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS idx_teams_manager_id ON %I.teams(manager_id)',
      schema_name
    );

    -- Assign first available manager to teams without one
    EXECUTE format($inner$
      UPDATE %I.teams t
      SET manager_id = (
        SELECT id FROM %I.users
        WHERE role = 'support_manager' AND is_active = true
        LIMIT 1
      )
      WHERE t.manager_id IS NULL
    $inner$, schema_name, schema_name);

  END LOOP;
END $$;

-- 4. After migration, add NOT NULL constraint
-- (Run separately after verifying all teams have managers)
-- ALTER TABLE template_schema.teams ALTER COLUMN manager_id SET NOT NULL;
```

#### Validation Trigger for Manager Role

```sql
-- Ensure manager_id points to a support_manager
CREATE OR REPLACE FUNCTION template_schema.validate_team_manager()
RETURNS TRIGGER AS $$
DECLARE
  v_role VARCHAR;
BEGIN
  SELECT role INTO v_role FROM template_schema.users WHERE id = NEW.manager_id;

  IF v_role != 'support_manager' THEN
    RAISE EXCEPTION 'Team manager must have support_manager role';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_validate_team_manager
  BEFORE INSERT OR UPDATE OF manager_id ON template_schema.teams
  FOR EACH ROW
  EXECUTE FUNCTION template_schema.validate_team_manager();
```

#### Acceptance Criteria

- [ ] `manager_id` column added to `template_schema.teams`
- [ ] `manager_id` column added to all existing tenant schemas
- [ ] FK relationship to users table established
- [ ] Index created for query performance
- [ ] All existing teams assigned a default manager
- [ ] Validation trigger prevents non-manager users
- [ ] NOT NULL constraint enabled after data migration
- [ ] `AI_SCHEMA_REFERENCE.sql` updated

---

### Task 1.2: Add `escalation_settings` Column to Teams Table

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.1  
**Addresses:** GAP-05, GAP-06

#### Description

Add JSONB column for team-specific escalation configuration, allowing managers to control agent escalation permissions.

#### Implementation (Add to same migration as 1.1)

```sql
-- Add escalation_settings column
ALTER TABLE template_schema.teams
  ADD COLUMN IF NOT EXISTS escalation_settings JSONB NOT NULL DEFAULT '{
    "allow_agent_escalation": false,
    "allowed_target_teams": [],
    "require_manager_approval": false,
    "auto_assign_on_receive": true,
    "notify_on_incoming_escalation": ["manager"]
  }'::jsonb;

-- Apply to all tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
BEGIN
  FOR tenant_record IN
    SELECT schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    EXECUTE format(
      $inner$
        ALTER TABLE %I.teams
        ADD COLUMN IF NOT EXISTS escalation_settings JSONB NOT NULL DEFAULT '{
          "allow_agent_escalation": false,
          "allowed_target_teams": [],
          "require_manager_approval": false,
          "auto_assign_on_receive": true,
          "notify_on_incoming_escalation": ["manager"]
        }'::jsonb
      $inner$,
      tenant_record.schema_name
    );
  END LOOP;
END $$;
```

#### JSONB Schema Documentation

```typescript
interface TeamEscalationSettings {
  // Can agents in this team initiate cross-team escalations?
  allow_agent_escalation: boolean; // default: false

  // Which teams can this team escalate to? (subset of admin matrix)
  allowed_target_teams: string[]; // UUIDs, default: []

  // Must manager approve before escalation executes?
  require_manager_approval: boolean; // default: false

  // Auto-assign incoming escalated tickets?
  auto_assign_on_receive: boolean; // default: true

  // Who to notify on incoming escalation?
  notify_on_incoming_escalation: ("manager" | "all_agents")[]; // default: ['manager']
}
```

#### Acceptance Criteria

- [ ] Column added with sensible defaults
- [ ] Existing teams have default settings (escalation disabled by default)
- [ ] JSONB schema documented in code and `AI_SCHEMA_REFERENCE.sql`
- [ ] Settings editable via API

---

### Task 1.3: Create `global_escalation_settings` Table

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** None  
**Addresses:** GAP-05, GAP-06

#### Description

Create singleton table for admin-level escalation configuration. This table controls the global escalation matrix and guardrails.

#### Files to Create/Modify

| File                                                                | Action | Purpose        |
| :------------------------------------------------------------------ | :----- | :------------- |
| `supabase/migrations/20251221000001_global_escalation_settings.sql` | CREATE | Migration file |

#### Implementation

```sql
-- ============================================================
-- Migration: 20251221000001_global_escalation_settings.sql
-- Purpose: Create global escalation settings table
-- ============================================================

-- Create table in template_schema
CREATE TABLE IF NOT EXISTS template_schema.global_escalation_settings (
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
);

-- Singleton constraint - only one row allowed
CREATE UNIQUE INDEX IF NOT EXISTS idx_global_escalation_settings_singleton
  ON template_schema.global_escalation_settings ((true));

-- Insert default row
INSERT INTO template_schema.global_escalation_settings (id)
VALUES (gen_random_uuid())
ON CONFLICT DO NOTHING;

-- Updated_at trigger
CREATE TRIGGER tr_global_escalation_settings_updated_at
  BEFORE UPDATE ON template_schema.global_escalation_settings
  FOR EACH ROW
  EXECUTE FUNCTION template_schema.update_updated_at_column();

-- RLS Policies
ALTER TABLE template_schema.global_escalation_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage global escalation settings"
  ON template_schema.global_escalation_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM template_schema.users
      WHERE auth_user_id = auth.uid() AND role = 'system_admin'
    )
  );

CREATE POLICY "Managers can view global escalation settings"
  ON template_schema.global_escalation_settings
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM template_schema.users
      WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager')
    )
  );

-- Apply to all tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
BEGIN
  FOR tenant_record IN
    SELECT schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    -- Create table
    EXECUTE format($inner$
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
    $inner$, tenant_record.schema_name);

    -- Singleton constraint
    EXECUTE format(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_global_escalation_settings_singleton ON %I.global_escalation_settings ((true))',
      tenant_record.schema_name
    );

    -- Insert default row
    EXECUTE format(
      'INSERT INTO %I.global_escalation_settings (id) VALUES (gen_random_uuid()) ON CONFLICT DO NOTHING',
      tenant_record.schema_name
    );
  END LOOP;
END $$;
```

#### Escalation Matrix JSONB Schema

```typescript
interface AllowedEscalationMatrix {
  // List of allowed escalation paths
  allowed_paths: {
    from: string;  // Source team UUID
    to: string[];  // Target team UUIDs
  }[];

  // If true, only paths in allowed_paths are permitted
  // If false, all paths are allowed except those in a deny list
  deny_all_except_listed: boolean;
}

// Example:
{
  "allowed_paths": [
    { "from": "team-l1-uuid", "to": ["team-l2-uuid", "team-tech-uuid"] },
    { "from": "team-l2-uuid", "to": ["team-tech-uuid", "team-eng-uuid"] }
  ],
  "deny_all_except_listed": true
}
```

#### Acceptance Criteria

- [ ] Table created in `template_schema`
- [ ] Table created in all existing tenant schemas
- [ ] Default row inserted in each schema
- [ ] Singleton constraint enforced (only 1 row per schema)
- [ ] RLS policies configured (admin full access, manager read-only)
- [ ] `updated_at` trigger attached

---

### Task 1.4: Add Escalation Tracking Fields to Tickets

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** None  
**Addresses:** GAP-02

#### Description

Add columns to track escalation source team and initiating user for audit and preventing circular escalation.

#### Files to Create/Modify

| File                                                                | Action | Purpose              |
| :------------------------------------------------------------------ | :----- | :------------------- |
| `supabase/migrations/20251221000002_ticket_escalation_tracking.sql` | CREATE | Migration file       |
| `supabase/AI_SCHEMA_REFERENCE.sql`                                  | MODIFY | Update documentation |

#### Implementation

```sql
-- ============================================================
-- Migration: 20251221000002_ticket_escalation_tracking.sql
-- Purpose: Add escalation tracking fields to tickets
-- ============================================================

-- Add to template_schema
ALTER TABLE template_schema.tickets
  ADD COLUMN IF NOT EXISTS escalated_from_team_id UUID
    REFERENCES template_schema.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS escalated_by_user_id UUID
    REFERENCES template_schema.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0;

-- Create indexes for query performance
CREATE INDEX IF NOT EXISTS idx_tickets_escalated_from_team
  ON template_schema.tickets(escalated_from_team_id)
  WHERE escalated_from_team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_escalation_count
  ON template_schema.tickets(escalation_count)
  WHERE escalation_count > 0;

-- Apply to all tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
BEGIN
  FOR tenant_record IN
    SELECT schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    EXECUTE format($inner$
      ALTER TABLE %I.tickets
        ADD COLUMN IF NOT EXISTS escalated_from_team_id UUID
          REFERENCES %I.teams(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS escalated_by_user_id UUID
          REFERENCES %I.users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0
    $inner$,
      tenant_record.schema_name,
      tenant_record.schema_name,
      tenant_record.schema_name
    );

    -- Indexes
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS idx_tickets_escalated_from_team ON %I.tickets(escalated_from_team_id) WHERE escalated_from_team_id IS NOT NULL',
      tenant_record.schema_name
    );
  END LOOP;
END $$;
```

#### Acceptance Criteria

- [ ] `escalated_from_team_id` added to all schemas
- [ ] `escalated_by_user_id` added to all schemas
- [ ] `escalation_count` added to all schemas
- [ ] Existing tickets have NULL/0 values (correct default)
- [ ] Indexes created for performance
- [ ] `AI_SCHEMA_REFERENCE.sql` updated

---

### Task 1.5: Create `ticket_escalation_history` Table

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.4

#### Description

Create audit trail table for all escalation events. This table logs every escalation with before/after SLA snapshots.

#### Implementation (Add to same migration as 1.4)

```sql
-- Create escalation history table
CREATE TABLE IF NOT EXISTS template_schema.ticket_escalation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES template_schema.tickets(id) ON DELETE CASCADE,
  escalation_number INTEGER NOT NULL,
  from_team_id UUID REFERENCES template_schema.teams(id) ON DELETE SET NULL,
  from_team_name VARCHAR,  -- Denormalized for history preservation
  to_team_id UUID NOT NULL REFERENCES template_schema.teams(id) ON DELETE SET NULL,
  to_team_name VARCHAR,    -- Denormalized for history preservation
  escalated_by UUID NOT NULL REFERENCES template_schema.users(id) ON DELETE SET NULL,
  escalated_by_name VARCHAR, -- Denormalized
  reason TEXT NOT NULL,

  -- SLA snapshot before escalation
  previous_response_due_at TIMESTAMPTZ,
  previous_resolution_due_at TIMESTAMPTZ,
  previous_sla_status VARCHAR, -- 'on_track', 'warning', 'critical', 'breached'

  -- SLA snapshot after escalation (new deadlines)
  new_response_due_at TIMESTAMPTZ,
  new_resolution_due_at TIMESTAMPTZ,

  -- Metadata
  was_pending_extension_cancelled BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_escalation_history_ticket_id
  ON template_schema.ticket_escalation_history(ticket_id);
CREATE INDEX idx_escalation_history_created_at
  ON template_schema.ticket_escalation_history(created_at);
CREATE INDEX idx_escalation_history_to_team
  ON template_schema.ticket_escalation_history(to_team_id);

-- RLS Policies
ALTER TABLE template_schema.ticket_escalation_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view escalation history"
  ON template_schema.ticket_escalation_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM template_schema.users
      WHERE auth_user_id = auth.uid()
        AND role IN ('system_admin', 'support_manager', 'support_agent')
    )
  );
```

#### Acceptance Criteria

- [ ] Table created with all columns
- [ ] Denormalized names for history preservation
- [ ] SLA snapshots captured (before/after)
- [ ] RLS policy for staff read access
- [ ] Indexes for common queries

---

### Task 1.6: Add Manager Review Fields to Tickets

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 1 hour  
**Dependencies:** None

#### Description

Add fields for intra-team manager review requests (agent → manager escalation within same team).

#### Implementation (Add to migration 20251221000002)

```sql
-- Manager review fields for intra-team escalation
ALTER TABLE template_schema.tickets
  ADD COLUMN IF NOT EXISTS needs_manager_review BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS manager_review_reason TEXT,
  ADD COLUMN IF NOT EXISTS manager_review_requested_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS manager_review_requested_by UUID
    REFERENCES template_schema.users(id) ON DELETE SET NULL;

-- Index for manager dashboard query
CREATE INDEX IF NOT EXISTS idx_tickets_needs_manager_review
  ON template_schema.tickets(team_id, needs_manager_review)
  WHERE needs_manager_review = true;
```

#### Acceptance Criteria

- [ ] Fields added to all schemas
- [ ] Index created for manager dashboard
- [ ] Defaults are sensible (false, NULL)

---

### Task 1.7: Update Template Schema Function

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Tasks 1.1-1.6

#### Description

Update `create_template_schema()` function to include all new tables and columns so new tenants are provisioned correctly.

#### Files to Modify

| File                                                                       | Action    | Purpose                |
| :------------------------------------------------------------------------- | :-------- | :--------------------- |
| `supabase/migrations/20251221000006_update_template_schema.sql`            | CREATE    | Migration              |
| `supabase/migrations/20241216140000_recreate_templates_from_nojomarwa.sql` | REFERENCE | Check current function |

#### Implementation

The `create_template_schema` function must be updated to include:

1. **Teams table additions:**

   - `manager_id UUID NOT NULL REFERENCES {schema}.users(id)`
   - `escalation_settings JSONB NOT NULL DEFAULT '{...}'`
   - Trigger: `tr_validate_team_manager`

2. **Tickets table additions:**

   - `escalated_from_team_id UUID REFERENCES {schema}.teams(id)`
   - `escalated_by_user_id UUID REFERENCES {schema}.users(id)`
   - `escalation_count INTEGER NOT NULL DEFAULT 0`
   - `needs_manager_review BOOLEAN NOT NULL DEFAULT false`
   - `manager_review_reason TEXT`
   - `manager_review_requested_at TIMESTAMPTZ`
   - `manager_review_requested_by UUID`

3. **New tables:**

   - `global_escalation_settings` (with singleton constraint + default row)
   - `ticket_escalation_history`

4. **New triggers:**

   - `tr_reset_sla_on_reassignment` on tickets
   - `tr_validate_team_manager` on teams

5. **RLS Policies** for all new tables

#### Acceptance Criteria

- [ ] New tenants provisioned with all new columns
- [ ] New tenants get `global_escalation_settings` table with default row
- [ ] New tenants get `ticket_escalation_history` table
- [ ] All triggers created for new tenants
- [ ] All RLS policies applied
- [ ] Tested with new tenant creation

---

### Task 1.8: Update API Validation Schema for Teams

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.1

#### Description

Update the team creation/update API to require `manager_id` and accept `escalation_settings`.

#### Files to Modify

| File                                                   | Current State                           | Required Change                    |
| :----------------------------------------------------- | :-------------------------------------- | :--------------------------------- |
| `apps/admin/app/api/admin/tenants/[id]/teams/route.ts` | `createTeamSchema` missing `manager_id` | Add `manager_id` as required field |

#### Current Code (Line 7-12)

```typescript
const createTeamSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(255),
  description: z.string().optional(),
  settings: z.record(z.any()).optional(),
  is_active: z.boolean().optional(),
});
```

#### Updated Code

```typescript
const createTeamSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(255),
  description: z.string().optional(),
  manager_id: z.string().uuid("Valid manager ID required"),
  settings: z.record(z.any()).optional(),
  escalation_settings: z
    .object({
      allow_agent_escalation: z.boolean().optional(),
      allowed_target_teams: z.array(z.string().uuid()).optional(),
      require_manager_approval: z.boolean().optional(),
      auto_assign_on_receive: z.boolean().optional(),
      notify_on_incoming_escalation: z
        .array(z.enum(["manager", "all_agents"]))
        .optional(),
    })
    .optional(),
  is_active: z.boolean().optional(),
});

const updateTeamSchema = createTeamSchema.partial().extend({
  manager_id: z.string().uuid().optional(),
});
```

#### Acceptance Criteria

- [ ] `manager_id` required on team creation
- [ ] `escalation_settings` accepted on create/update
- [ ] Validation errors return 400 with clear message
- [ ] Existing UI continues to work (already sends `manager_id`)

---

### Task 1.9: Create/Update Team RPC Functions

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Tasks 1.1, 1.2

#### Description

Update or create RPC functions for team management to persist `manager_id` and `escalation_settings`.

#### Functions to Update

1. **`admin_create_tenant_team`** - Must accept and persist `manager_id`
2. **`admin_update_tenant_team`** - Must accept and persist `manager_id`, `escalation_settings`
3. **`admin_get_tenant_teams`** - Must return `manager_id`, `escalation_settings`, and manager name

#### Implementation

```sql
-- Update admin_create_tenant_team to handle manager_id
CREATE OR REPLACE FUNCTION admin_create_tenant_team(
  tenant_id_param UUID,
  team_data JSONB
)
RETURNS JSONB AS $$
DECLARE
  v_schema_name TEXT;
  v_team_id UUID;
  v_name TEXT;
  v_description TEXT;
  v_manager_id UUID;
  v_settings JSONB;
  v_escalation_settings JSONB;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = tenant_id_param;

  IF v_schema_name IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Extract fields
  v_name := team_data->>'name';
  v_description := team_data->>'description';
  v_manager_id := (team_data->>'manager_id')::UUID;
  v_settings := COALESCE(team_data->'settings', '{}'::jsonb);
  v_escalation_settings := COALESCE(team_data->'escalation_settings', '{
    "allow_agent_escalation": false,
    "allowed_target_teams": [],
    "require_manager_approval": false,
    "auto_assign_on_receive": true,
    "notify_on_incoming_escalation": ["manager"]
  }'::jsonb);

  -- Validate manager_id is provided
  IF v_manager_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'manager_id is required');
  END IF;

  -- Insert team
  EXECUTE format($q$
    INSERT INTO %I.teams (name, description, manager_id, settings, escalation_settings)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id
  $q$, v_schema_name)
  INTO v_team_id
  USING v_name, v_description, v_manager_id, v_settings, v_escalation_settings;

  RETURN jsonb_build_object(
    'success', true,
    'team', jsonb_build_object('id', v_team_id, 'name', v_name)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### Acceptance Criteria

- [ ] `admin_create_tenant_team` persists `manager_id`
- [ ] `admin_update_tenant_team` allows changing `manager_id`
- [ ] `admin_get_tenant_teams` returns manager info
- [ ] Validation for manager role enforced

---

### Task 1.10: Update AI Schema Reference

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 1 hour  
**Dependencies:** Tasks 1.1-1.6

#### Description

Update `supabase/AI_SCHEMA_REFERENCE.sql` with all new tables and columns for AI context.

#### Changes Required

Add to `teams` table:

```sql
manager_id uuid NOT NULL,              -- FK to users (must be support_manager)
escalation_settings jsonb NOT NULL,    -- Team escalation configuration
```

Add to `tickets` table:

```sql
escalated_from_team_id uuid,           -- FK to teams (source team before escalation)
escalated_by_user_id uuid,             -- FK to users (who initiated escalation)
escalation_count integer DEFAULT 0,    -- Number of times escalated
needs_manager_review boolean DEFAULT false,
manager_review_reason text,
manager_review_requested_at timestamptz,
```

Add new tables:

- `global_escalation_settings`
- `ticket_escalation_history`

---

## PHASE 2: SLA RESET LOGIC

### Task 2.1: Create SLA Reset Trigger Function

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Phase 1  
**Addresses:** GAP-03

#### Description

Create database trigger that automatically resets SLA deadlines when `assignee_id` or `team_id` changes. This is critical for ensuring each team/agent gets a fresh SLA window.

#### Files to Create

| File                                                       | Action | Purpose        |
| :--------------------------------------------------------- | :----- | :------------- |
| `supabase/migrations/20251221000003_sla_reset_trigger.sql` | CREATE | Migration file |

#### Implementation

```sql
-- ============================================================
-- Migration: 20251221000003_sla_reset_trigger.sql
-- Purpose: SLA reset on reassignment trigger
-- ============================================================

-- Create function in template_schema
CREATE OR REPLACE FUNCTION template_schema.reset_sla_on_reassignment()
RETURNS TRIGGER AS $$
DECLARE
  v_response_hours INTEGER;
  v_resolution_hours INTEGER;
  v_business_settings RECORD;
BEGIN
  -- Only trigger on reassignment of active tickets
  IF NEW.status NOT IN ('resolved', 'closed') THEN
    -- Check if assignee or team changed
    IF (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id)
       OR (OLD.team_id IS DISTINCT FROM NEW.team_id) THEN

      -- Get priority SLA hours
      SELECT response_time_hours, resolution_time_hours
      INTO v_response_hours, v_resolution_hours
      FROM template_schema.ticket_priorities
      WHERE id = NEW.priority_id;

      -- Fallback to defaults if priority not found
      IF v_response_hours IS NULL THEN
        v_response_hours := 4;
      END IF;
      IF v_resolution_hours IS NULL THEN
        v_resolution_hours := 24;
      END IF;

      -- Reset Response SLA (only if not yet responded)
      IF NEW.first_response_at IS NULL THEN
        NEW.response_due_at := NOW() + (v_response_hours || ' hours')::INTERVAL;
      END IF;

      -- Always reset Resolution SLA
      NEW.resolution_due_at := NOW() + (v_resolution_hours || ' hours')::INTERVAL;
      NEW.sla_deadline := NEW.resolution_due_at;

      -- Clear escalation state (fresh start for new team/agent)
      -- Note: We don't clear escalated_from_team_id as it tracks history
      NEW.is_escalated := false;
      NEW.escalation_reason := NULL;
      NEW.escalated_at := NULL;

      -- Clear manager review if team changed
      IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
        NEW.needs_manager_review := false;
        NEW.manager_review_reason := NULL;
        NEW.manager_review_requested_at := NULL;
      END IF;

      -- Log for debugging
      RAISE NOTICE 'SLA reset for ticket %: response_due=%, resolution_due=%',
        NEW.id, NEW.response_due_at, NEW.resolution_due_at;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS tr_reset_sla_on_reassignment ON template_schema.tickets;
CREATE TRIGGER tr_reset_sla_on_reassignment
  BEFORE UPDATE ON template_schema.tickets
  FOR EACH ROW
  WHEN (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id
        OR OLD.team_id IS DISTINCT FROM NEW.team_id)
  EXECUTE FUNCTION template_schema.reset_sla_on_reassignment();

-- Apply to all tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
BEGIN
  FOR tenant_record IN
    SELECT schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    -- Create function
    EXECUTE format($func$
      CREATE OR REPLACE FUNCTION %I.reset_sla_on_reassignment()
      RETURNS TRIGGER AS $trigger$
      DECLARE
        v_response_hours INTEGER;
        v_resolution_hours INTEGER;
      BEGIN
        IF NEW.status NOT IN ('resolved', 'closed') THEN
          IF (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id)
             OR (OLD.team_id IS DISTINCT FROM NEW.team_id) THEN

            SELECT response_time_hours, resolution_time_hours
            INTO v_response_hours, v_resolution_hours
            FROM %I.ticket_priorities
            WHERE id = NEW.priority_id;

            v_response_hours := COALESCE(v_response_hours, 4);
            v_resolution_hours := COALESCE(v_resolution_hours, 24);

            IF NEW.first_response_at IS NULL THEN
              NEW.response_due_at := NOW() + (v_response_hours || ' hours')::INTERVAL;
            END IF;

            NEW.resolution_due_at := NOW() + (v_resolution_hours || ' hours')::INTERVAL;
            NEW.sla_deadline := NEW.resolution_due_at;
            NEW.is_escalated := false;
            NEW.escalation_reason := NULL;
            NEW.escalated_at := NULL;

            IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
              NEW.needs_manager_review := false;
              NEW.manager_review_reason := NULL;
              NEW.manager_review_requested_at := NULL;
            END IF;
          END IF;
        END IF;
        RETURN NEW;
      END;
      $trigger$ LANGUAGE plpgsql
    $func$, tenant_record.schema_name, tenant_record.schema_name);

    -- Create trigger
    EXECUTE format(
      'DROP TRIGGER IF EXISTS tr_reset_sla_on_reassignment ON %I.tickets',
      tenant_record.schema_name
    );
    EXECUTE format($t$
      CREATE TRIGGER tr_reset_sla_on_reassignment
        BEFORE UPDATE ON %I.tickets
        FOR EACH ROW
        WHEN (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id
              OR OLD.team_id IS DISTINCT FROM NEW.team_id)
        EXECUTE FUNCTION %I.reset_sla_on_reassignment()
    $t$, tenant_record.schema_name, tenant_record.schema_name);
  END LOOP;
END $$;
```

#### SLA Reset Logic Rules

| Trigger Event                     | Response SLA Reset                  | Resolution SLA Reset |
| :-------------------------------- | :---------------------------------- | :------------------- |
| `assignee_id` changes (same team) | Only if `first_response_at` IS NULL | Always               |
| `team_id` changes (cross-team)    | Only if `first_response_at` IS NULL | Always               |
| Ticket status is resolved/closed  | Never                               | Never                |

#### Acceptance Criteria

- [ ] Trigger fires on `assignee_id` change
- [ ] Trigger fires on `team_id` change
- [ ] Response SLA reset only if `first_response_at` IS NULL
- [ ] Resolution SLA always reset
- [ ] Escalation flags (`is_escalated`, `escalation_reason`, `escalated_at`) cleared
- [ ] Manager review flags cleared on team change
- [ ] Resolved/closed tickets unaffected
- [ ] Works for both template_schema and all tenant schemas

---

### Task 2.2: Update Auto-Assignment Edge Function

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Task 2.1

#### Description

Modify `auto-assignment` Edge Function to handle escalated tickets with team's auto-assign settings.

#### Files to Modify

| File                                          | Action |
| :-------------------------------------------- | :----- |
| `supabase/functions/auto-assignment/index.ts` | MODIFY |

#### Current Behavior (Lines 61-68)

```typescript
// Get ticket details with category's default_team_id
const { data: ticket, error: ticketError } = await supabaseAdmin.from("tickets")
  .select(`
    id, title, description, status, customer_id, team_id, category_id,
    priority:ticket_priorities(name, level, sla_hours),
    category:ticket_categories(id, name, description, default_team_id),
    assignee_id
  `);
```

#### Required Changes

1. **Add team selection with escalation settings:**

```typescript
.select(`
  id, title, description, status, customer_id, team_id, category_id,
  priority:ticket_priorities(name, level, sla_hours, response_time_hours, resolution_time_hours),
  category:ticket_categories(id, name, description, default_team_id),
  team:teams(id, name, escalation_settings, manager_id),
  assignee_id,
  escalated_from_team_id
`)
```

2. **Check auto-assign setting for escalated tickets:**

```typescript
// For escalated tickets, check if team wants auto-assign
if (ticket.escalated_from_team_id && ticket.team?.escalation_settings) {
  const settings = ticket.team.escalation_settings;
  if (!settings.auto_assign_on_receive) {
    return new Response(
      JSON.stringify({
        success: true,
        message: "Ticket left in queue per team settings",
        assignment: null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
}
```

3. **Respect team's distribution method from settings**

#### Acceptance Criteria

- [ ] Escalated tickets check `auto_assign_on_receive` setting
- [ ] Tickets left in queue if setting is false
- [ ] Normal assignment flow if setting is true
- [ ] Team's distribution method respected

---

### Task 2.3: Cancel Pending Extensions on Escalation

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 2.1

#### Description

When a ticket is escalated (team_id changes), automatically cancel any pending SLA extension requests. This prevents stale extension requests from the old team affecting the new team.

#### Implementation (Add to escalate_ticket RPC)

```sql
-- Cancel pending extension requests
UPDATE template_schema.sla_extension_requests
SET
  status = 'cancelled',
  review_notes = 'Automatically cancelled due to team escalation',
  reviewed_at = NOW(),
  reviewed_by = p_escalated_by -- The user who initiated escalation
WHERE
  ticket_id = p_ticket_id
  AND status = 'pending';

-- Track in escalation history
v_pending_cancelled := (
  SELECT COUNT(*) > 0
  FROM template_schema.sla_extension_requests
  WHERE ticket_id = p_ticket_id AND status = 'cancelled'
    AND reviewed_at >= NOW() - INTERVAL '1 second'
);
```

#### Alternative: Database Trigger Approach

```sql
-- Add to SLA reset trigger (Task 2.1)
-- When team_id changes, cancel pending extensions
IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
  UPDATE template_schema.sla_extension_requests
  SET
    status = 'cancelled',
    review_notes = 'Automatically cancelled due to team change',
    reviewed_at = NOW()
  WHERE
    ticket_id = NEW.id
    AND status = 'pending';
END IF;
```

#### Acceptance Criteria

- [ ] Pending extensions cancelled on team change
- [ ] Review notes indicate reason for cancellation
- [ ] Cancellation recorded in escalation history
- [ ] Agent notified of cancellation (optional)

---

### Task 2.4: Create SLA Reset RPC Function

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 2.1

#### Description

Create RPC function for manual SLA reset by managers. This allows managers to reset SLA without reassigning the ticket.

#### Implementation

```sql
CREATE OR REPLACE FUNCTION reset_ticket_sla(
  p_ticket_id UUID,
  p_reset_response BOOLEAN DEFAULT true,
  p_reset_resolution BOOLEAN DEFAULT true,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_ticket RECORD;
  v_priority RECORD;
  v_user_id UUID;
  v_user_role VARCHAR;
  v_old_response_due TIMESTAMPTZ;
  v_old_resolution_due TIMESTAMPTZ;
BEGIN
  -- Get current user
  SELECT id, role INTO v_user_id, v_user_role
  FROM template_schema.users
  WHERE auth_user_id = auth.uid();

  -- Only managers can manually reset SLA
  IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Only managers can reset SLA'
    );
  END IF;

  -- Get ticket
  SELECT t.*, p.response_time_hours, p.resolution_time_hours
  INTO v_ticket
  FROM template_schema.tickets t
  LEFT JOIN template_schema.ticket_priorities p ON p.id = t.priority_id
  WHERE t.id = p_ticket_id;

  IF v_ticket IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  -- Store old values for history
  v_old_response_due := v_ticket.response_due_at;
  v_old_resolution_due := v_ticket.resolution_due_at;

  -- Reset SLAs
  UPDATE template_schema.tickets
  SET
    response_due_at = CASE
      WHEN p_reset_response AND first_response_at IS NULL
      THEN NOW() + (COALESCE(v_ticket.response_time_hours, 4) || ' hours')::INTERVAL
      ELSE response_due_at
    END,
    resolution_due_at = CASE
      WHEN p_reset_resolution
      THEN NOW() + (COALESCE(v_ticket.resolution_time_hours, 24) || ' hours')::INTERVAL
      ELSE resolution_due_at
    END,
    sla_deadline = CASE
      WHEN p_reset_resolution
      THEN NOW() + (COALESCE(v_ticket.resolution_time_hours, 24) || ' hours')::INTERVAL
      ELSE sla_deadline
    END,
    is_escalated = false,
    escalation_reason = NULL,
    escalated_at = NULL,
    updated_at = NOW()
  WHERE id = p_ticket_id;

  -- Log the manual reset (could use ticket_history or a new audit table)
  -- INSERT INTO template_schema.ticket_activity_log ...

  RETURN jsonb_build_object(
    'success', true,
    'message', 'SLA reset successfully',
    'previous', jsonb_build_object(
      'response_due_at', v_old_response_due,
      'resolution_due_at', v_old_resolution_due
    ),
    'current', jsonb_build_object(
      'response_due_at', (SELECT response_due_at FROM template_schema.tickets WHERE id = p_ticket_id),
      'resolution_due_at', (SELECT resolution_due_at FROM template_schema.tickets WHERE id = p_ticket_id)
    )
  );
END;
$$;

-- Grant to authenticated users (RLS will restrict)
GRANT EXECUTE ON FUNCTION reset_ticket_sla TO authenticated;
```

#### Acceptance Criteria

- [ ] Only managers can call this function
- [ ] Response SLA reset only if not yet responded
- [ ] Resolution SLA can always be reset
- [ ] Old/new deadlines returned for confirmation
- [ ] Escalation flags cleared on reset
- [ ] Audit log created

---

### Task 2.5: Add SLA Reset to Ticket Update API

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 2.1

#### Description

The ticket update API endpoints need to be aware that SLA reset will happen automatically when `assignee_id` or `team_id` changes. No code change needed in API, but documentation and response should reflect this.

#### Files to Review/Update

| File                                                    | Action |
| :------------------------------------------------------ | :----- |
| `apps/admin/app/api/admin/tickets/[id]/route.ts`        | REVIEW |
| `apps/admin/app/api/admin/tickets/[id]/assign/route.ts` | REVIEW |

#### Acceptance Criteria

- [ ] API response includes new SLA deadlines after reassignment
- [ ] Documentation updated to reflect automatic SLA reset
- [ ] UI shows confirmation before reassignment indicating SLA reset

---

## PHASE 3: ESCALATION API & BACKEND

### Task 3.1: Create Escalate Ticket RPC Function

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Phase 1, Phase 2  
**Addresses:** GAP-02

#### Description

Core RPC function for agent/manager to escalate ticket to another team. This implements the full escalation workflow with permission validation, guardrails, and audit logging.

#### Files to Create

| File                                                              | Action | Purpose       |
| :---------------------------------------------------------------- | :----- | :------------ |
| `supabase/migrations/20251221000005_escalation_rpc_functions.sql` | CREATE | RPC functions |

#### Implementation

```sql
CREATE OR REPLACE FUNCTION escalate_ticket(
  p_ticket_id UUID,
  p_target_team_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_user_role VARCHAR;
  v_user_team_id UUID;
  v_ticket RECORD;
  v_source_team RECORD;
  v_target_team RECORD;
  v_global_settings RECORD;
  v_admin_allowed_targets UUID[];
  v_manager_allowed_targets UUID[];
  v_effective_targets UUID[];
  v_last_escalation TIMESTAMPTZ;
  v_escalation_number INTEGER;
  v_old_response_due TIMESTAMPTZ;
  v_old_resolution_due TIMESTAMPTZ;
  v_pending_cancelled BOOLEAN := false;
BEGIN
  -- 1. Get current user
  SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
  FROM template_schema.users
  WHERE auth_user_id = auth.uid();

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not found');
  END IF;

  -- 2. Get ticket with source team info
  SELECT t.*,
         tm.id as source_team_id,
         tm.name as source_team_name,
         tm.escalation_settings as source_team_settings,
         tm.manager_id as source_manager_id
  INTO v_ticket
  FROM template_schema.tickets t
  LEFT JOIN template_schema.teams tm ON tm.id = t.team_id
  WHERE t.id = p_ticket_id;

  IF v_ticket IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  -- 3. Validate ticket status
  IF v_ticket.status IN ('resolved', 'closed') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate resolved/closed tickets');
  END IF;

  -- 4. Get global escalation settings
  SELECT * INTO v_global_settings FROM template_schema.global_escalation_settings LIMIT 1;

  IF NOT v_global_settings.escalation_enabled THEN
    RETURN jsonb_build_object('success', false, 'error', 'Escalation is disabled globally');
  END IF;

  -- 5. Check if user can escalate
  IF v_user_role = 'support_agent' THEN
    -- Agent must be in the ticket's team
    IF v_user_team_id != v_ticket.source_team_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'You can only escalate tickets from your team');
    END IF;

    -- Team must allow agent escalation
    IF NOT COALESCE((v_ticket.source_team_settings->>'allow_agent_escalation')::boolean, false) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Agent escalation not permitted for this team');
    END IF;
  ELSIF v_user_role NOT IN ('support_manager', 'system_admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
  END IF;

  -- 6. Validate reason is provided
  IF v_global_settings.require_escalation_reason AND (p_reason IS NULL OR trim(p_reason) = '') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Escalation reason is required');
  END IF;

  -- 7. Check max escalations limit
  IF v_ticket.escalation_count >= v_global_settings.max_escalations_per_ticket THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Maximum escalations (%s) reached for this ticket', v_global_settings.max_escalations_per_ticket)
    );
  END IF;

  -- 8. Check cooldown period
  SELECT MAX(created_at) INTO v_last_escalation
  FROM template_schema.ticket_escalation_history
  WHERE ticket_id = p_ticket_id;

  IF v_last_escalation IS NOT NULL AND
     v_last_escalation + (v_global_settings.escalation_cooldown_hours || ' hours')::INTERVAL > NOW() THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Cooldown period: wait %s hours between escalations', v_global_settings.escalation_cooldown_hours)
    );
  END IF;

  -- 9. Prevent escalation to same team
  IF p_target_team_id = v_ticket.source_team_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to current team');
  END IF;

  -- 10. Prevent escalation back to source team (circular)
  IF p_target_team_id = v_ticket.escalated_from_team_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate back to original team');
  END IF;

  -- 11. Validate target is in allowed list (admin matrix ∩ manager settings)
  -- Get admin-allowed targets for source team
  SELECT ARRAY(
    SELECT jsonb_array_elements_text(path->'to')::UUID
    FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
    WHERE (path->>'from')::UUID = v_ticket.source_team_id
  ) INTO v_admin_allowed_targets;

  -- Get manager-allowed targets
  v_manager_allowed_targets := ARRAY(
    SELECT jsonb_array_elements_text(v_ticket.source_team_settings->'allowed_target_teams')::UUID
  );

  -- Compute intersection
  SELECT ARRAY(
    SELECT unnest(v_admin_allowed_targets)
    INTERSECT
    SELECT unnest(v_manager_allowed_targets)
  ) INTO v_effective_targets;

  -- Check if target is in effective list
  IF NOT (p_target_team_id = ANY(v_effective_targets)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target team is not in allowed escalation paths');
  END IF;

  -- 12. Get target team info
  SELECT * INTO v_target_team FROM template_schema.teams WHERE id = p_target_team_id;
  IF v_target_team IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target team not found');
  END IF;

  -- 13. Store old SLA values for history
  v_old_response_due := v_ticket.response_due_at;
  v_old_resolution_due := v_ticket.resolution_due_at;
  v_escalation_number := v_ticket.escalation_count + 1;

  -- 14. Cancel pending SLA extensions
  UPDATE template_schema.sla_extension_requests
  SET status = 'cancelled',
      review_notes = 'Automatically cancelled due to team escalation',
      reviewed_at = NOW(),
      reviewed_by = v_user_id
  WHERE ticket_id = p_ticket_id AND status = 'pending';

  v_pending_cancelled := FOUND;

  -- 15. Update ticket (SLA reset happens via trigger)
  UPDATE template_schema.tickets
  SET
    team_id = p_target_team_id,
    assignee_id = NULL,  -- Route to queue
    status = CASE WHEN status = 'pending' THEN 'open' ELSE status END,
    is_escalated = true,
    escalation_type = 'cross_team',
    escalation_reason = p_reason,
    escalated_at = NOW(),
    escalated_from_team_id = v_ticket.source_team_id,
    escalated_by_user_id = v_user_id,
    escalation_count = v_escalation_number,
    updated_at = NOW()
  WHERE id = p_ticket_id;

  -- 16. Log to escalation history
  INSERT INTO template_schema.ticket_escalation_history (
    ticket_id, escalation_number,
    from_team_id, from_team_name,
    to_team_id, to_team_name,
    escalated_by, escalated_by_name,
    reason,
    previous_response_due_at, previous_resolution_due_at,
    new_response_due_at, new_resolution_due_at,
    was_pending_extension_cancelled
  )
  SELECT
    p_ticket_id, v_escalation_number,
    v_ticket.source_team_id, v_ticket.source_team_name,
    p_target_team_id, v_target_team.name,
    v_user_id, (SELECT full_name FROM template_schema.users WHERE id = v_user_id),
    p_reason,
    v_old_response_due, v_old_resolution_due,
    t.response_due_at, t.resolution_due_at,
    v_pending_cancelled
  FROM template_schema.tickets t WHERE t.id = p_ticket_id;

  -- 17. Return success with new ticket state
  RETURN jsonb_build_object(
    'success', true,
    'message', format('Ticket escalated to %s', v_target_team.name),
    'ticket_id', p_ticket_id,
    'escalation_number', v_escalation_number,
    'from_team', v_ticket.source_team_name,
    'to_team', v_target_team.name,
    'pending_extensions_cancelled', v_pending_cancelled
  );
END;
$$;

GRANT EXECUTE ON FUNCTION escalate_ticket TO authenticated;
```

#### Escalation Flow Diagram

```
Agent/Manager clicks "Escalate"
         │
         ▼
┌─────────────────────────┐
│ 1. Validate user role   │───▶ If agent: check team + allow_agent_escalation
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 2. Check guardrails     │───▶ Max escalations, cooldown, reason required
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 3. Validate target      │───▶ Admin matrix ∩ Manager allowed = effective targets
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 4. Cancel pending SLA   │───▶ Mark extensions as 'cancelled'
│    extension requests   │
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 5. Update ticket        │───▶ team_id, assignee_id=NULL, escalation fields
│    (triggers SLA reset) │
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 6. Log to history       │───▶ ticket_escalation_history with SLA snapshots
└─────────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ 7. Send notifications   │───▶ Source manager, target manager, target agents
└─────────────────────────┘
```

#### Acceptance Criteria

- [ ] User role validation (agent needs permission)
- [ ] Reason required if global setting enabled
- [ ] Max escalations enforced
- [ ] Cooldown period enforced
- [ ] Circular escalation prevented
- [ ] Target validation (admin ∩ manager intersection)
- [ ] Ticket moves to target team queue (assignee_id = NULL)
- [ ] SLA reset triggered automatically
- [ ] Pending extensions cancelled
- [ ] History logged with SLA snapshots
- [ ] Success response with details

---

### Task 3.2: Create Get Escalation Targets RPC

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Phase 1

#### Description

RPC to get allowed escalation targets for the UI dropdown. Returns intersection of admin allowed paths and manager allowed targets.

#### Implementation

```sql
CREATE OR REPLACE FUNCTION get_escalation_targets(
  p_source_team_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_user_role VARCHAR;
  v_user_team_id UUID;
  v_team_settings JSONB;
  v_global_settings RECORD;
  v_admin_allowed UUID[];
  v_manager_allowed UUID[];
  v_effective_targets UUID[];
  v_result JSONB;
BEGIN
  -- Get current user
  SELECT id, role, team_id INTO v_user_id, v_user_role, v_user_team_id
  FROM template_schema.users
  WHERE auth_user_id = auth.uid();

  -- Get global settings
  SELECT * INTO v_global_settings FROM template_schema.global_escalation_settings LIMIT 1;

  IF NOT v_global_settings.escalation_enabled THEN
    RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Escalation disabled');
  END IF;

  -- Get source team escalation settings
  SELECT escalation_settings INTO v_team_settings
  FROM template_schema.teams WHERE id = p_source_team_id;

  -- Check if agent escalation is allowed
  IF v_user_role = 'support_agent' THEN
    IF NOT COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false) THEN
      RETURN jsonb_build_object('success', true, 'targets', '[]'::jsonb, 'reason', 'Agent escalation not permitted');
    END IF;
  END IF;

  -- Get admin-allowed targets from matrix
  SELECT ARRAY(
    SELECT jsonb_array_elements_text(path->'to')::UUID
    FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
    WHERE (path->>'from')::UUID = p_source_team_id
  ) INTO v_admin_allowed;

  -- Get manager-allowed targets
  v_manager_allowed := ARRAY(
    SELECT jsonb_array_elements_text(v_team_settings->'allowed_target_teams')::UUID
  );

  -- Compute intersection
  SELECT ARRAY(
    SELECT unnest(v_admin_allowed)
    INTERSECT
    SELECT unnest(v_manager_allowed)
  ) INTO v_effective_targets;

  -- Get team details for each target
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', t.id,
      'name', t.name,
      'description', t.description,
      'manager_name', u.full_name,
      'member_count', (
        SELECT COUNT(*) FROM template_schema.users
        WHERE team_id = t.id AND is_active = true
      )
    )
  )
  INTO v_result
  FROM template_schema.teams t
  LEFT JOIN template_schema.users u ON u.id = t.manager_id
  WHERE t.id = ANY(v_effective_targets)
    AND t.is_active = true
  ORDER BY t.name;

  RETURN jsonb_build_object(
    'success', true,
    'targets', COALESCE(v_result, '[]'::jsonb),
    'can_escalate', (v_user_role IN ('support_manager', 'system_admin')
                     OR COALESCE((v_team_settings->>'allow_agent_escalation')::boolean, false))
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_escalation_targets TO authenticated;
```

#### Acceptance Criteria

- [ ] Returns only teams in intersection of admin + manager allowed lists
- [ ] Returns team name, description, manager name (no member details)
- [ ] Returns `can_escalate` flag based on user role
- [ ] Returns empty array if escalation disabled
- [ ] Returns empty array if no allowed targets

---

### Task 3.3: Create Admin Escalation Settings RPCs

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.3

#### Description

RPC functions for system admins to manage global escalation settings.

#### Implementation

```sql
-- Get global escalation settings
CREATE OR REPLACE FUNCTION get_global_escalation_settings()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_role VARCHAR;
  v_settings RECORD;
BEGIN
  SELECT role INTO v_user_role FROM template_schema.users WHERE auth_user_id = auth.uid();

  IF v_user_role NOT IN ('system_admin', 'support_manager') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
  END IF;

  SELECT * INTO v_settings FROM template_schema.global_escalation_settings LIMIT 1;

  RETURN jsonb_build_object(
    'success', true,
    'settings', jsonb_build_object(
      'escalation_enabled', v_settings.escalation_enabled,
      'allowed_escalation_matrix', v_settings.allowed_escalation_matrix,
      'require_escalation_reason', v_settings.require_escalation_reason,
      'notify_source_manager_on_escalation', v_settings.notify_source_manager_on_escalation,
      'max_escalations_per_ticket', v_settings.max_escalations_per_ticket,
      'escalation_cooldown_hours', v_settings.escalation_cooldown_hours
    )
  );
END;
$$;

-- Update global escalation settings (admin only)
CREATE OR REPLACE FUNCTION update_global_escalation_settings(p_settings JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_role VARCHAR;
BEGIN
  SELECT role INTO v_user_role FROM template_schema.users WHERE auth_user_id = auth.uid();

  IF v_user_role != 'system_admin' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only system admins can update global settings');
  END IF;

  UPDATE template_schema.global_escalation_settings
  SET
    escalation_enabled = COALESCE((p_settings->>'escalation_enabled')::boolean, escalation_enabled),
    allowed_escalation_matrix = COALESCE(p_settings->'allowed_escalation_matrix', allowed_escalation_matrix),
    require_escalation_reason = COALESCE((p_settings->>'require_escalation_reason')::boolean, require_escalation_reason),
    notify_source_manager_on_escalation = COALESCE((p_settings->>'notify_source_manager_on_escalation')::boolean, notify_source_manager_on_escalation),
    max_escalations_per_ticket = COALESCE((p_settings->>'max_escalations_per_ticket')::integer, max_escalations_per_ticket),
    escalation_cooldown_hours = COALESCE((p_settings->>'escalation_cooldown_hours')::integer, escalation_cooldown_hours),
    updated_at = NOW();

  RETURN jsonb_build_object('success', true, 'message', 'Settings updated');
END;
$$;

GRANT EXECUTE ON FUNCTION get_global_escalation_settings TO authenticated;
GRANT EXECUTE ON FUNCTION update_global_escalation_settings TO authenticated;
```

#### Acceptance Criteria

- [ ] `get_global_escalation_settings` readable by admin and manager
- [ ] `update_global_escalation_settings` writable only by admin
- [ ] Partial updates supported (only provided fields change)
- [ ] Validation on numeric fields (min/max)

---

### Task 3.4: Create Manager Team Escalation Settings RPCs

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.2

#### Description

RPC functions for managers to configure their team's escalation settings.

#### Implementation

```sql
-- Get team escalation settings
CREATE OR REPLACE FUNCTION get_team_escalation_settings(p_team_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_user_role VARCHAR;
  v_team RECORD;
BEGIN
  SELECT id, role INTO v_user_id, v_user_role FROM template_schema.users WHERE auth_user_id = auth.uid();

  SELECT * INTO v_team FROM template_schema.teams WHERE id = p_team_id;

  IF v_team IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team not found');
  END IF;

  -- Managers can only view their own teams' settings
  IF v_user_role = 'support_manager' AND v_team.manager_id != v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only view settings for teams you manage');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'team_id', v_team.id,
    'team_name', v_team.name,
    'settings', v_team.escalation_settings
  );
END;
$$;

-- Update team escalation settings (manager of that team only)
CREATE OR REPLACE FUNCTION update_team_escalation_settings(
  p_team_id UUID,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_user_role VARCHAR;
  v_team RECORD;
  v_global_settings RECORD;
  v_requested_targets UUID[];
  v_admin_allowed UUID[];
  v_valid_targets UUID[];
BEGIN
  SELECT id, role INTO v_user_id, v_user_role FROM template_schema.users WHERE auth_user_id = auth.uid();
  SELECT * INTO v_team FROM template_schema.teams WHERE id = p_team_id;
  SELECT * INTO v_global_settings FROM template_schema.global_escalation_settings LIMIT 1;

  IF v_team IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Team not found');
  END IF;

  -- Only team's manager or admin can update
  IF v_user_role = 'support_manager' AND v_team.manager_id != v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only update settings for teams you manage');
  ELSIF v_user_role NOT IN ('support_manager', 'system_admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions');
  END IF;

  -- Validate allowed_target_teams is subset of admin matrix
  IF p_settings ? 'allowed_target_teams' THEN
    v_requested_targets := ARRAY(
      SELECT jsonb_array_elements_text(p_settings->'allowed_target_teams')::UUID
    );

    -- Get admin-allowed targets
    SELECT ARRAY(
      SELECT jsonb_array_elements_text(path->'to')::UUID
      FROM jsonb_array_elements(v_global_settings.allowed_escalation_matrix->'allowed_paths') AS path
      WHERE (path->>'from')::UUID = p_team_id
    ) INTO v_admin_allowed;

    -- Filter to only admin-allowed targets
    SELECT ARRAY(
      SELECT unnest(v_requested_targets)
      INTERSECT
      SELECT unnest(v_admin_allowed)
    ) INTO v_valid_targets;

    -- Update the settings with validated targets
    p_settings := p_settings || jsonb_build_object(
      'allowed_target_teams', to_jsonb(v_valid_targets)
    );
  END IF;

  -- Merge with existing settings
  UPDATE template_schema.teams
  SET escalation_settings = v_team.escalation_settings || p_settings,
      updated_at = NOW()
  WHERE id = p_team_id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Team escalation settings updated',
    'filtered_targets', (v_valid_targets IS DISTINCT FROM v_requested_targets)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_team_escalation_settings TO authenticated;
GRANT EXECUTE ON FUNCTION update_team_escalation_settings TO authenticated;
```

#### Acceptance Criteria

- [ ] Managers can only view/edit their own teams
- [ ] Admin can view/edit any team
- [ ] `allowed_target_teams` filtered to admin-approved subset
- [ ] Returns warning if targets were filtered

---

### Task 3.5: Create Request Manager Review RPC

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.6

#### Description

RPC for intra-team escalation (agent → manager). Flags ticket for manager review without changing team.

#### Implementation

```sql
CREATE OR REPLACE FUNCTION request_manager_review(
  p_ticket_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
  v_user_team_id UUID;
  v_ticket RECORD;
  v_manager RECORD;
BEGIN
  SELECT id, team_id INTO v_user_id, v_user_team_id
  FROM template_schema.users WHERE auth_user_id = auth.uid();

  SELECT t.*, tm.manager_id, u.full_name as manager_name
  INTO v_ticket
  FROM template_schema.tickets t
  LEFT JOIN template_schema.teams tm ON tm.id = t.team_id
  LEFT JOIN template_schema.users u ON u.id = tm.manager_id
  WHERE t.id = p_ticket_id;

  IF v_ticket IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
  END IF;

  -- Agent must be in the ticket's team
  IF v_user_team_id != v_ticket.team_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You can only request review for tickets in your team');
  END IF;

  -- Update ticket
  UPDATE template_schema.tickets
  SET
    needs_manager_review = true,
    manager_review_reason = p_reason,
    manager_review_requested_at = NOW(),
    manager_review_requested_by = v_user_id,
    updated_at = NOW()
  WHERE id = p_ticket_id;

  -- Create notification for manager
  INSERT INTO template_schema.notifications (
    user_id, type, title, message, data
  ) VALUES (
    v_ticket.manager_id,
    'manager_review_requested',
    'طلب مراجعة تذكرة',
    format('طلب الموظف مراجعتك للتذكرة #%s', v_ticket.ticket_number),
    jsonb_build_object(
      'ticket_id', p_ticket_id,
      'ticket_number', v_ticket.ticket_number,
      'requested_by', v_user_id,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'message', format('Manager review requested from %s', v_ticket.manager_name)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION request_manager_review TO authenticated;
```

#### Acceptance Criteria

- [ ] Only agents in ticket's team can request
- [ ] Sets `needs_manager_review = true`
- [ ] Creates notification for team manager
- [ ] Returns manager name in response

---

### Task 3.6: Create Escalation History RPC

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 1 hour  
**Dependencies:** Task 1.5

#### Description

RPC to get escalation history for a ticket for display in UI.

#### Implementation

```sql
CREATE OR REPLACE FUNCTION get_ticket_escalation_history(p_ticket_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_history JSONB;
BEGIN
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'escalation_number', h.escalation_number,
      'from_team', h.from_team_name,
      'to_team', h.to_team_name,
      'escalated_by', h.escalated_by_name,
      'reason', h.reason,
      'previous_sla', jsonb_build_object(
        'response_due_at', h.previous_response_due_at,
        'resolution_due_at', h.previous_resolution_due_at,
        'status', h.previous_sla_status
      ),
      'new_sla', jsonb_build_object(
        'response_due_at', h.new_response_due_at,
        'resolution_due_at', h.new_resolution_due_at
      ),
      'pending_extension_cancelled', h.was_pending_extension_cancelled,
      'created_at', h.created_at
    ) ORDER BY h.escalation_number DESC
  )
  INTO v_history
  FROM template_schema.ticket_escalation_history h
  WHERE h.ticket_id = p_ticket_id;

  RETURN jsonb_build_object(
    'success', true,
    'history', COALESCE(v_history, '[]'::jsonb),
    'total_escalations', (SELECT COUNT(*) FROM template_schema.ticket_escalation_history WHERE ticket_id = p_ticket_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_ticket_escalation_history TO authenticated;
```

#### Acceptance Criteria

- [ ] Returns chronological list of escalations
- [ ] Includes SLA snapshots (before/after)
- [ ] Shows who initiated each escalation
- [ ] Readable by any staff member

---

### Task 3.7: Create Escalation API Routes

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Tasks 3.1-3.6

#### Description

Create Next.js API routes that wrap the RPC functions.

#### Files to Create

| File                                                        | Method     | Purpose                |
| :---------------------------------------------------------- | :--------- | :--------------------- |
| `apps/admin/app/api/tickets/[id]/escalate/route.ts`         | POST       | Escalate ticket        |
| `apps/admin/app/api/tickets/[id]/request-review/route.ts`   | POST       | Request manager review |
| `apps/admin/app/api/teams/[id]/escalation-targets/route.ts` | GET        | Get allowed targets    |
| `apps/admin/app/api/admin/escalation-settings/route.ts`     | GET, PATCH | Global settings        |

#### Acceptance Criteria

- [ ] All routes properly authenticated
- [ ] Validation using Zod schemas
- [ ] Proper error responses
- [ ] Calls RPC functions via Supabase client

---

## PHASE 4: NOTIFICATION UPDATES

### Task 4.1: Add Escalation Notification Types

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** None  
**Addresses:** GAP-04

#### Description

Add new notification types for escalation events to the database schema.

#### Files to Create

| File                                                                   | Action |
| :--------------------------------------------------------------------- | :----- |
| `supabase/migrations/20251221000004_escalation_notification_types.sql` | CREATE |

#### Implementation

```sql
-- ============================================================
-- Migration: 20251221000004_escalation_notification_types.sql
-- Purpose: Add escalation notification types
-- ============================================================

-- Note: If notifications.type has CHECK constraint, it needs to be updated
-- First, drop the old constraint if exists
DO $$
BEGIN
  ALTER TABLE template_schema.notifications
    DROP CONSTRAINT IF EXISTS notifications_type_check;
EXCEPTION WHEN undefined_object THEN
  NULL;
END $$;

-- Add new types to notifications type field
-- If using CHECK constraint:
ALTER TABLE template_schema.notifications
ADD CONSTRAINT notifications_type_check CHECK (type IN (
  -- Existing types
  'ticket_created',
  'ticket_updated',
  'ticket_assigned',
  'ticket_resolved',
  'ticket_closed',
  'message_received',
  'sla_warning',
  'sla_breach',
  'response_sla_warning',
  'response_sla_breach',
  'resolution_sla_warning',
  'resolution_sla_breach',
  'response_sla_critical',
  'resolution_sla_critical',
  'sla_extension_requested',
  'sla_extension_approved',
  'sla_extension_rejected',
  -- NEW escalation types
  'ticket_escalated',           -- Notify source manager: ticket left their team
  'escalation_received',        -- Notify target manager: ticket arrived
  'manager_review_requested',   -- Notify manager: agent requested review
  'escalation_cancelled'        -- Notify if pending escalation cancelled
));

-- Apply to all tenant schemas
DO $$
DECLARE
  tenant_record RECORD;
BEGIN
  FOR tenant_record IN
    SELECT schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    EXECUTE format($inner$
      ALTER TABLE %I.notifications
        DROP CONSTRAINT IF EXISTS notifications_type_check;
      ALTER TABLE %I.notifications
        ADD CONSTRAINT notifications_type_check CHECK (type IN (
          'ticket_created', 'ticket_updated', 'ticket_assigned',
          'ticket_resolved', 'ticket_closed', 'message_received',
          'sla_warning', 'sla_breach',
          'response_sla_warning', 'response_sla_breach',
          'resolution_sla_warning', 'resolution_sla_breach',
          'response_sla_critical', 'resolution_sla_critical',
          'sla_extension_requested', 'sla_extension_approved', 'sla_extension_rejected',
          'ticket_escalated', 'escalation_received',
          'manager_review_requested', 'escalation_cancelled'
        ))
    $inner$, tenant_record.schema_name, tenant_record.schema_name);
  END LOOP;
END $$;
```

#### New Notification Types

| Type                       | Recipient                    | When Triggered             | Priority |
| :------------------------- | :--------------------------- | :------------------------- | :------- |
| `ticket_escalated`         | Source team manager          | Ticket leaves their team   | High     |
| `escalation_received`      | Target team manager + agents | Ticket arrives in queue    | High     |
| `manager_review_requested` | Team manager                 | Agent requests review      | Medium   |
| `escalation_cancelled`     | Agent who requested          | If manager cancels pending | Low      |

#### Acceptance Criteria

- [ ] New types added to CHECK constraint
- [ ] Applied to template_schema
- [ ] Applied to all tenant schemas
- [ ] No breaking changes to existing notifications

---

### Task 4.2: Scope SLA Notifications to Team Manager

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Task 1.1  
**Addresses:** GAP-04

#### Description

Modify `notifications` Edge Function to send SLA alerts to the ticket's team manager only, not all managers globally.

#### Files to Modify

| File                                        | Action |
| :------------------------------------------ | :----- |
| `supabase/functions/notifications/index.ts` | MODIFY |

#### Current Code (Lines 182-194)

```typescript
// Add all managers
const { data: managers } = await supabaseAdmin
  .from("users")
  .select("id")
  .eq("role", "support_manager")
  .eq("status", "active");

if (managers) {
  managers.forEach((manager) => affectedUserIds.add(manager.id));
}
```

#### Updated Code

```typescript
// Get ticket's team manager only (not all managers globally)
if (ticket.team_id) {
  const { data: team } = await supabaseAdmin
    .from("teams")
    .select("manager_id")
    .eq("id", ticket.team_id)
    .single();

  if (team?.manager_id) {
    affectedUserIds.add(team.manager_id);
  }
} else {
  // Fallback: if no team, notify all managers (shouldn't happen normally)
  const { data: managers } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("role", "support_manager")
    .eq("status", "active");

  if (managers) {
    managers.forEach((manager) => affectedUserIds.add(manager.id));
  }
}
```

#### Additional Changes

1. **Update ticket query** to include team with manager_id:

```typescript
const { data: ticket } = await supabaseAdmin
  .from("tickets")
  .select(
    `
    id, ticket_number, subject, status, team_id, assignee_id,
    team:teams(id, name, manager_id),
    assignee:users!tickets_assignee_id_fkey(id, full_name, email),
    requester:users!tickets_requester_id_fkey(id, full_name, email)
  `
  )
  .eq("id", ticketId)
  .single();
```

2. **Handle escalation-specific notifications** with different recipient logic.

#### Acceptance Criteria

- [ ] SLA breach notifications go to team's manager only
- [ ] SLA warning notifications go to team's manager only
- [ ] Fallback to all managers if team has no manager_id (edge case)
- [ ] No impact on non-SLA notification types
- [ ] Tested with multi-team scenario

---

### Task 4.3: Create Escalation Notification Handler

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Task 4.1

#### Description

Add handling for new escalation notification types in the notifications Edge Function.

#### Implementation (Add to notifications/index.ts)

```typescript
// Handle escalation notification types
case 'ticket_escalated':
  // Notify source team manager that ticket left their team
  targetRecipients = [notificationData.source_manager_id].filter(Boolean)
  break

case 'escalation_received':
  // Notify target team manager and optionally all agents
  const recipientSet = new Set<string>()

  // Always notify target manager
  if (notificationData.target_manager_id) {
    recipientSet.add(notificationData.target_manager_id)
  }

  // Check team's notification preferences
  const notifyAgents = notificationData.notify_on_incoming_escalation?.includes('all_agents')
  if (notifyAgents && notificationData.target_team_id) {
    const { data: agents } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('team_id', notificationData.target_team_id)
      .eq('role', 'support_agent')
      .eq('is_active', true)

    agents?.forEach(agent => recipientSet.add(agent.id))
  }

  targetRecipients = Array.from(recipientSet)
  break

case 'manager_review_requested':
  // Notify only the team's manager
  targetRecipients = [notificationData.manager_id].filter(Boolean)
  break
```

#### Template Content

```typescript
const escalationTemplates = {
  ticket_escalated: {
    title: "تم تصعيد تذكرة",
    message: "تم تصعيد التذكرة #{ticket_number} من فريقك إلى {target_team}",
  },
  escalation_received: {
    title: "تذكرة جديدة من تصعيد",
    message: "تم استلام التذكرة #{ticket_number} من فريق {source_team}",
  },
  manager_review_requested: {
    title: "طلب مراجعة مدير",
    message: "طلب {agent_name} مراجعتك للتذكرة #{ticket_number}",
  },
};
```

#### Acceptance Criteria

- [ ] All new notification types handled
- [ ] Correct recipient selection for each type
- [ ] Arabic templates created
- [ ] Supports team escalation settings for notification preferences

---

### Task 4.4: Update User Notification Preferences

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 1 hour  
**Dependencies:** Task 4.1

#### Description

Add new escalation event types to default notification preferences so users can configure alerts.

#### Implementation

Update the default `notification_preferences` in users table:

```sql
-- Add to users.notification_preferences default JSONB
UPDATE template_schema.users
SET notification_preferences = notification_preferences || '{
  "events": {
    "ticket_escalated": {"sms": false, "push": true, "email": true, "in_app": true},
    "escalation_received": {"sms": false, "push": true, "email": true, "in_app": true},
    "manager_review_requested": {"sms": false, "push": true, "email": true, "in_app": true}
  }
}'::jsonb
WHERE role IN ('support_manager', 'system_admin');
```

#### Acceptance Criteria

- [ ] New event types added to defaults
- [ ] Managers have escalation preferences enabled
- [ ] UI preferences panel updated (if applicable)

---

### Task 4.5: Trigger Escalation Notifications from RPC

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Tasks 3.1, 4.3

#### Description

Call notifications Edge Function from escalation RPC to send alerts.

#### Implementation (Add to escalate_ticket RPC after ticket update)

```sql
-- 18. Send notifications (async via Edge Function call would be ideal)
-- For now, create notification records directly

-- Notify source manager
IF v_global_settings.notify_source_manager_on_escalation THEN
  INSERT INTO template_schema.notifications (
    user_id, type, title, message, data, is_read
  ) VALUES (
    v_ticket.source_manager_id,
    'ticket_escalated',
    'تم تصعيد تذكرة',
    format('تم تصعيد التذكرة #%s إلى فريق %s', v_ticket.ticket_number, v_target_team.name),
    jsonb_build_object(
      'ticket_id', p_ticket_id,
      'ticket_number', v_ticket.ticket_number,
      'from_team', v_ticket.source_team_name,
      'to_team', v_target_team.name,
      'escalated_by', v_user_id,
      'reason', p_reason
    ),
    false
  );
END IF;

-- Notify target manager
INSERT INTO template_schema.notifications (
  user_id, type, title, message, data, is_read
) VALUES (
  v_target_team.manager_id,
  'escalation_received',
  'تذكرة جديدة من تصعيد',
  format('تم استلام التذكرة #%s من فريق %s', v_ticket.ticket_number, v_ticket.source_team_name),
  jsonb_build_object(
    'ticket_id', p_ticket_id,
    'ticket_number', v_ticket.ticket_number,
    'from_team', v_ticket.source_team_name,
    'to_team', v_target_team.name,
    'escalated_by', v_user_id,
    'reason', p_reason
  ),
  false
);
```

#### Acceptance Criteria

- [ ] Source manager notified when ticket escalated
- [ ] Target manager notified when ticket received
- [ ] Notifications respect global setting for source manager notification
- [ ] Notification data includes all relevant context

---

## PHASE 5: UI IMPLEMENTATION

### Task 5.1: Update Create Team Modal

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 1.1, Task 1.8

#### Description

The UI already collects `manager_id` but the API schema doesn't include it. After Task 1.8 updates the API, verify the modal works correctly.

#### Files to Modify

| File                                                  | Current State                 | Required Change                  |
| :---------------------------------------------------- | :---------------------------- | :------------------------------- |
| `apps/admin/components/tenants/create-team-modal.tsx` | Sends `manager_id` in payload | Verify it works after API update |

#### Verification Steps

1. Create new team with manager selected
2. Verify `manager_id` is saved in database
3. Edit team and verify manager is displayed
4. Verify team list shows manager name

#### Acceptance Criteria

- [ ] Manager selection is required (cannot create team without manager)
- [ ] Manager name displayed in team list
- [ ] Edit team modal shows current manager
- [ ] Manager can be changed on edit

---

### Task 5.2: Create Team Escalation Settings Panel

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Task 3.4

#### Description

Add escalation configuration panel to team settings page. This panel allows managers to configure how their team handles escalation.

#### Files to Create

| File                                                        | Purpose                  |
| :---------------------------------------------------------- | :----------------------- |
| `apps/admin/components/teams/escalation-settings-panel.tsx` | Settings panel component |

#### Component Design

```tsx
interface EscalationSettingsPanelProps {
  teamId: string;
  settings: TeamEscalationSettings;
  availableTargets: Team[]; // Filtered by admin matrix
  onSave: (settings: TeamEscalationSettings) => void;
}

// UI Elements:
// - Switch: "Allow agents to escalate tickets"
// - MultiSelect: "Allowed target teams" (shows only admin-approved)
// - Switch: "Require manager approval for escalations"
// - Switch: "Auto-assign incoming escalated tickets"
// - CheckboxGroup: "Notify on incoming escalation" [Manager, All Agents]
```

#### Mock UI Layout

```
┌─────────────────────────────────────────────────────────┐
│ إعدادات التصعيد                                         │
├─────────────────────────────────────────────────────────┤
│                                                         │
│ ○ السماح للموظفين بتصعيد التذاكر        [    Toggle   ] │
│                                                         │
│ الفرق المسموح التصعيد إليها:                            │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ ☑ فريق الدعم الفني                                 │ │
│ │ ☑ فريق الهندسة                                     │ │
│ │ ☐ فريق المبيعات (غير مسموح من الإدارة)             │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ ○ طلب موافقة المدير قبل التصعيد         [    Toggle   ] │
│                                                         │
│ ○ تعيين تلقائي للتذاكر الواردة          [    Toggle   ] │
│                                                         │
│ إشعارات التذاكر الواردة:                                │
│   ☑ المدير                                              │
│   ☐ جميع الموظفين                                       │
│                                                         │
│                              [ حفظ الإعدادات ]          │
└─────────────────────────────────────────────────────────┘
```

#### Acceptance Criteria

- [ ] Panel displays current settings
- [ ] Only admin-approved targets shown in multi-select
- [ ] Disabled targets shown with explanation
- [ ] Save calls `update_team_escalation_settings` RPC
- [ ] Success/error toast messages
- [ ] Only visible to team's manager

---

### Task 5.3: Create Admin Escalation Matrix Configuration

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 6 hours  
**Dependencies:** Task 3.3

#### Description

Admin UI page to configure global escalation paths and guardrails.

#### Files to Create

| File                                                            | Purpose        |
| :-------------------------------------------------------------- | :------------- |
| `apps/admin/app/(dashboard)/admin-escalation-settings/page.tsx` | Page component |
| `apps/admin/components/admin/escalation-matrix-editor.tsx`      | Matrix editor  |

#### UI Sections

1. **Global Settings Card:**

   - Master toggle: Enable/Disable escalation system-wide
   - Number input: Max escalations per ticket (1-10)
   - Number input: Cooldown period in hours (0-24)
   - Toggle: Require escalation reason
   - Toggle: Notify source manager on escalation

2. **Escalation Matrix Editor:**
   - Visual grid showing source teams (rows) and target teams (columns)
   - Checkboxes at intersections to allow/deny paths
   - "Select All" and "Clear All" buttons per row

#### Mock UI Layout

```
┌─────────────────────────────────────────────────────────────────┐
│ إعدادات التصعيد العامة                                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│ ○ تفعيل نظام التصعيد                    [●━━━━━━━━━━○]         │
│                                                                 │
│ الحد الأقصى للتصعيدات لكل تذكرة:        [ 3 ▼ ]                │
│                                                                 │
│ فترة الانتظار بين التصعيدات:            [ 1 ] ساعة              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│ مصفوفة مسارات التصعيد                                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│ من \ إلى      │ L2 Support │ Technical │ Engineering │ Sales   │
│ ──────────────┼────────────┼───────────┼─────────────┼─────────│
│ L1 Support    │     ☑      │     ☑     │      ☐      │    ☐    │
│ L2 Support    │     ─      │     ☑     │      ☑      │    ☐    │
│ Technical     │     ☐      │     ─     │      ☑      │    ☐    │
│ Engineering   │     ☐      │     ☑     │      ─      │    ☐    │
│                                                                 │
│                                    [ حفظ المصفوفة ]             │
└─────────────────────────────────────────────────────────────────┘
```

#### Acceptance Criteria

- [ ] Global settings load and save correctly
- [ ] Matrix shows all active teams
- [ ] Self-escalation (diagonal) disabled
- [ ] Changes saved to `global_escalation_settings`
- [ ] Only accessible by system_admin
- [ ] Confirmation before disabling escalation

---

### Task 5.4: Create Agent Escalation Modal

**Priority:** 🔴 Critical  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Tasks 3.1, 3.2

#### Description

Modal dialog for agents/managers to escalate a ticket to another team.

#### Files to Create

| File                                                      | Purpose         |
| :-------------------------------------------------------- | :-------------- |
| `apps/admin/components/tickets/escalate-ticket-modal.tsx` | Modal component |

#### Component Props

```tsx
interface EscalateTicketModalProps {
  ticket: Ticket;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}
```

#### UI Design

```
┌─────────────────────────────────────────────────────────┐
│ تصعيد التذكرة #12345                              [X]   │
├─────────────────────────────────────────────────────────┤
│                                                         │
│ ⚠️ تحذير: سيتم إعادة حساب مواعيد SLA عند التصعيد       │
│                                                         │
│ الفريق المستهدف: *                                      │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ اختر الفريق...                               ▼     │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ سبب التصعيد: *                                          │
│ ┌─────────────────────────────────────────────────────┐ │
│ │                                                     │ │
│ │ (يجب أن يكون 10 أحرف على الأقل)                    │ │
│ │                                                     │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ ℹ️ التذكرة ستنتقل إلى قائمة انتظار الفريق المستهدف     │
│                                                         │
│               [ إلغاء ]      [ تصعيد التذكرة ]          │
└─────────────────────────────────────────────────────────┘
```

#### Logic Flow

1. On open: call `get_escalation_targets(ticket.team_id)` RPC
2. If empty targets: show message "لا توجد فرق متاحة للتصعيد"
3. Validate: target selected, reason >= 10 chars
4. On submit: call `escalate_ticket` RPC
5. On success: show toast, close modal, refresh ticket

#### Acceptance Criteria

- [ ] Only shows if user has escalation permission
- [ ] Team dropdown populated from RPC
- [ ] Shows team name only (no member list)
- [ ] Reason is required (min 10 chars)
- [ ] SLA reset warning displayed
- [ ] Loading state while submitting
- [ ] Error handling with toast

---

### Task 5.5: Add Escalate Action to Ticket Actions Menu

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 5.4

#### Description

Add "Escalate to Team" option to the ticket actions dropdown menu.

#### Files to Modify

| File                                               | Change                 |
| :------------------------------------------------- | :--------------------- |
| `apps/admin/components/tickets/ticket-actions.tsx` | Add escalate menu item |

#### Implementation

```tsx
// Add to TicketActions component
const [showEscalateModal, setShowEscalateModal] = useState(false);
const [canEscalate, setCanEscalate] = useState(false);

// Check escalation permission on mount
useEffect(() => {
  const checkPermission = async () => {
    if (ticket.team_id) {
      const { data } = await supabase.rpc("get_escalation_targets", {
        p_source_team_id: ticket.team_id,
      });
      setCanEscalate(data?.can_escalate && data?.targets?.length > 0);
    }
  };
  checkPermission();
}, [ticket.team_id]);

// Add to dropdown menu
{
  canEscalate && (
    <DropdownMenuItem onClick={() => setShowEscalateModal(true)}>
      <ArrowUpRight className="mr-2 h-4 w-4" />
      تصعيد إلى فريق آخر
    </DropdownMenuItem>
  );
}

// Add modal
<EscalateTicketModal
  ticket={ticket}
  open={showEscalateModal}
  onOpenChange={setShowEscalateModal}
  onSuccess={onUpdate}
/>;
```

#### Acceptance Criteria

- [ ] Menu item only visible if user can escalate
- [ ] Menu item hidden if no valid targets
- [ ] Opens escalation modal on click
- [ ] Refreshes ticket list on success

---

### Task 5.6: Create Manager Incoming Escalations Dashboard

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Phase 3

#### Description

Dashboard section for managers showing recently escalated tickets to their teams.

#### Files to Create

| File                                                     | Purpose          |
| :------------------------------------------------------- | :--------------- |
| `apps/admin/components/manager/incoming-escalations.tsx` | Dashboard widget |

#### Features

- List of tickets escalated to manager's teams in last 7 days
- Shows: ticket number, subject, source team, escalation time, SLA status
- Quick action buttons: assign, view details
- Filter by team (if manager has multiple teams)
- Sorted by escalation time (newest first)

#### Acceptance Criteria

- [ ] Shows only tickets escalated to manager's teams
- [ ] Includes SLA status indicator
- [ ] Quick assign functionality
- [ ] Links to ticket details
- [ ] Empty state if no escalations

---

### Task 5.7: Create Request Manager Review Button

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 2 hours  
**Dependencies:** Task 3.5

#### Description

Button for agents to request manager review for a ticket (intra-team escalation).

#### Files to Create

| File                                                              | Purpose          |
| :---------------------------------------------------------------- | :--------------- |
| `apps/admin/components/tickets/request-manager-review-button.tsx` | Button component |

#### Implementation

```tsx
interface RequestManagerReviewButtonProps {
  ticketId: string;
  onSuccess: () => void;
}

// Shows dialog to enter reason, then calls request_manager_review RPC
```

#### Acceptance Criteria

- [ ] Only visible to agents assigned to ticket
- [ ] Opens dialog for reason input
- [ ] Calls RPC and shows success toast
- [ ] Button disabled if already requested

---

### Task 5.8: Display Escalation History in Ticket Details

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Task 3.6

#### Description

Show escalation history timeline in ticket details page.

#### Implementation

Add a section/tab in ticket details that shows:

- Timeline of all escalations
- For each: from team → to team, who escalated, reason, SLA change

#### Acceptance Criteria

- [ ] Timeline displays all escalation events
- [ ] Shows SLA before/after each escalation
- [ ] Shows who initiated each escalation
- [ ] Collapsible/expandable entries

---

## PHASE 6: TESTING & VALIDATION

### Task 6.1: Unit Tests for Permission Logic

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** Phase 3

#### Test Cases

| Test                                              | Expected Result |
| :------------------------------------------------ | :-------------- |
| Agent in team with `allow_agent_escalation=false` | Cannot escalate |
| Agent in team with `allow_agent_escalation=true`  | Can escalate    |
| Agent escalating ticket from different team       | Blocked         |
| Manager escalating any ticket                     | Allowed         |
| Target not in admin matrix                        | Blocked         |
| Target not in manager's allowed list              | Blocked         |
| Target in intersection of both                    | Allowed         |
| Cooldown period not elapsed                       | Blocked         |
| Max escalations reached                           | Blocked         |
| Escalating to source team                         | Blocked         |
| Escalating back to `escalated_from_team_id`       | Blocked         |

#### Acceptance Criteria

- [ ] All permission scenarios tested
- [ ] Tests run in CI/CD pipeline
- [ ] 100% pass rate required for deployment

---

### Task 6.2: Integration Tests for Escalation Workflow

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 4 hours  
**Dependencies:** All phases

#### Test Scenarios

1. **Happy Path:**

   - Agent escalates ticket
   - Ticket moves to target team queue
   - SLA deadlines reset
   - History logged
   - Notifications sent

2. **Manager Approval Required:**

   - Agent requests escalation
   - Manager receives notification
   - Manager approves/rejects
   - Appropriate action taken

3. **Full Workflow:**
   - Ticket created in Team A
   - Escalated to Team B (SLA resets)
   - Assigned to agent in Team B
   - Escalated to Team C (SLA resets again)
   - Verify 2 entries in escalation history

#### Acceptance Criteria

- [ ] End-to-end flow tested
- [ ] API responses verified
- [ ] Database state verified
- [ ] Notifications verified

---

### Task 6.3: SLA Reset Verification Tests

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** Phase 2

#### Test Cases

| Scenario                                     | Response SLA       | Resolution SLA |
| :------------------------------------------- | :----------------- | :------------- |
| Intra-team reassignment (no first response)  | Reset              | Reset          |
| Intra-team reassignment (has first response) | Unchanged          | Reset          |
| Cross-team escalation (no first response)    | Reset              | Reset          |
| Cross-team escalation (has first response)   | Unchanged          | Reset          |
| Resolved ticket reassignment                 | Unchanged          | Unchanged      |
| Closed ticket reassignment                   | Unchanged          | Unchanged      |
| Pending extension cancelled on escalation    | Verified cancelled | -              |

#### Acceptance Criteria

- [ ] All SLA scenarios tested
- [ ] Correct deadlines calculated
- [ ] Extension cancellation verified
- [ ] `sla_deadline` equals `resolution_due_at`

---

### Task 6.4: Edge Case Testing

**Priority:** 🟡 Medium  
**Status:** ⬜ Not Started  
**Effort:** 3 hours  
**Dependencies:** All phases

#### Edge Cases

| Case                                | Expected Behavior                             |
| :---------------------------------- | :-------------------------------------------- |
| Circular escalation (A→B→A)         | Blocked by `escalated_from_team_id` check     |
| Escalation during SLA breach        | Allowed, SLA resets (fresh start)             |
| Target team has no active agents    | Allowed, ticket in queue, urgent notification |
| Manager deactivated                 | Block if only manager of active team          |
| Escalation with 0 targets available | Button hidden/disabled                        |
| Concurrent escalation attempts      | Only first succeeds                           |
| Very long escalation reason         | Truncated or rejected                         |
| Unicode in escalation reason        | Handled correctly                             |

#### Acceptance Criteria

- [ ] All edge cases documented
- [ ] Tests for critical edge cases
- [ ] Error messages are user-friendly

---

## Architecture Review Checklist

### Governing Rules Compliance

| Rule                              | Implementation                     | Status      |
| :-------------------------------- | :--------------------------------- | :---------- |
| Each team has own settings        | `teams.escalation_settings`        | ⬜          |
| No team merging                   | Independent queues, SLAs           | ✅ Existing |
| Manager manages only linked teams | `teams.manager_id` binding         | ⬜          |
| One manager per team              | Single `manager_id` FK             | ⬜          |
| No multi-manager models           | Not supported by design            | ✅          |
| Cross-team escalation is manual   | Agent-initiated via UI             | ⬜          |
| Agent doesn't see target members  | Dropdown shows team names only     | ⬜          |
| Ticket routes to queue            | `assignee_id = NULL` on escalation | ⬜          |
| SLA resets on any reassignment    | Trigger recalculates deadlines     | ⬜          |
| Admin defines global capabilities | `global_escalation_settings`       | ⬜          |
| Admin approves escalation targets | `allowed_escalation_matrix`        | ⬜          |
| Manager configures own teams only | Permission check on manager_id     | ⬜          |
| Agent escalates only if permitted | Check `allow_agent_escalation`     | ⬜          |
| Targets limited to allowed teams  | Intersection of admin + manager    | ⬜          |

---

## Files to Create/Modify Summary

### New Migrations

1. `20251221000000_add_team_manager_escalation.sql`
2. `20251221000001_global_escalation_settings.sql`
3. `20251221000002_ticket_escalation_tracking.sql`
4. `20251221000003_sla_reset_trigger.sql`
5. `20251221000004_escalation_notification_types.sql`
6. `20251221000005_escalation_rpc_functions.sql`
7. `20251221000006_update_template_schema.sql`

### Edge Functions to Modify

1. `supabase/functions/auto-assignment/index.ts`
2. `supabase/functions/notifications/index.ts`
3. `supabase/functions/sla-management/index.ts`

### New UI Components

1. `apps/admin/components/teams/escalation-settings-panel.tsx`
2. `apps/admin/components/tickets/escalate-ticket-modal.tsx`
3. `apps/admin/components/tickets/request-manager-review-button.tsx`
4. `apps/admin/app/(dashboard)/admin-escalation-settings/page.tsx`
5. `apps/admin/components/manager/incoming-escalations.tsx`

### UI Components to Modify

1. `apps/admin/components/tenants/create-team-modal.tsx`
2. `apps/admin/components/tenants/team-management-tab.tsx`
3. `apps/admin/components/tickets/ticket-actions.tsx`

---

## Risk Mitigation

| Risk                         | Likelihood | Impact   | Mitigation                                              |
| :--------------------------- | :--------- | :------- | :------------------------------------------------------ |
| No escalation path defined   | Medium     | High     | Validation: require at least one path before enabling   |
| Orphan team (no targets)     | Low        | Medium   | Admin UI warning message on settings page               |
| Circular escalation          | Medium     | Medium   | Block return to `escalated_from_team_id`                |
| Manager removed              | Low        | High     | Prevent deactivation of user who is active team manager |
| Empty target list at runtime | Medium     | Low      | Disable escalation button, show info message            |
| SLA gaming via escalation    | Medium     | High     | Max escalations limit + manager notification on 2nd+    |
| Concurrent escalation race   | Low        | Low      | Database-level locking in RPC                           |
| Migration failures           | Low        | Critical | Rollback scripts prepared, test on staging first        |
| Notification overload        | Medium     | Medium   | Respect notification preferences, batch if needed       |

---

## Files Impact Summary

### Database Migrations (7 files)

| Migration File                                     | Purpose                                         | Tables Affected                             |
| :------------------------------------------------- | :---------------------------------------------- | :------------------------------------------ |
| `20251221000000_add_team_manager_escalation.sql`   | Add manager_id, escalation_settings to teams    | `teams`                                     |
| `20251221000001_global_escalation_settings.sql`    | Create global settings singleton table          | NEW: `global_escalation_settings`           |
| `20251221000002_ticket_escalation_tracking.sql`    | Add escalation tracking columns + history table | `tickets`, NEW: `ticket_escalation_history` |
| `20251221000003_sla_reset_trigger.sql`             | Create SLA reset trigger on reassignment        | `tickets` (trigger)                         |
| `20251221000004_escalation_notification_types.sql` | Add notification type constraints               | `notifications`                             |
| `20251221000005_escalation_rpc_functions.sql`      | All escalation RPC functions                    | N/A (functions)                             |
| `20251221000006_update_template_schema.sql`        | Update tenant provisioning function             | `create_template_schema` function           |

### RPC Functions (12 new)

| Function                            | Purpose                          | Caller            |
| :---------------------------------- | :------------------------------- | :---------------- |
| `escalate_ticket`                   | Execute cross-team escalation    | API/UI            |
| `get_escalation_targets`            | Get allowed targets for dropdown | UI                |
| `get_global_escalation_settings`    | Read global settings             | Admin UI          |
| `update_global_escalation_settings` | Update global settings           | Admin UI          |
| `get_team_escalation_settings`      | Read team settings               | Manager UI        |
| `update_team_escalation_settings`   | Update team settings             | Manager UI        |
| `request_manager_review`            | Intra-team escalation            | Agent UI          |
| `get_ticket_escalation_history`     | Get escalation history           | Ticket details UI |
| `reset_ticket_sla`                  | Manual SLA reset                 | Manager UI        |
| `admin_create_tenant_team` (update) | Persist manager_id               | Team management   |
| `admin_update_tenant_team` (update) | Update manager_id, settings      | Team management   |
| `admin_get_tenant_teams` (update)   | Return manager info              | Team list         |

### Edge Functions (3 modified)

| Function                                      | Changes                                                   |
| :-------------------------------------------- | :-------------------------------------------------------- |
| `supabase/functions/auto-assignment/index.ts` | Handle `auto_assign_on_receive` setting                   |
| `supabase/functions/notifications/index.ts`   | Scope SLA alerts to team manager, add escalation handlers |
| `supabase/functions/sla-management/index.ts`  | No changes (SLA reset via trigger, not here)              |

### API Routes (4 new, 3 modified)

| Route                                | Method      | Status                       |
| :----------------------------------- | :---------- | :--------------------------- |
| `/api/tickets/[id]/escalate`         | POST        | NEW                          |
| `/api/tickets/[id]/request-review`   | POST        | NEW                          |
| `/api/teams/[id]/escalation-targets` | GET         | NEW                          |
| `/api/admin/escalation-settings`     | GET, PATCH  | NEW                          |
| `/api/admin/tenants/[id]/teams`      | POST, PATCH | MODIFY (add manager_id)      |
| `/api/admin/tickets/[id]/assign`     | PATCH       | REVIEW (SLA reset automatic) |
| `/api/admin/tickets/[id]`            | PATCH       | REVIEW (SLA reset automatic) |

### UI Components (7 new, 6 modified)

**New Components:**

1. `apps/admin/components/teams/escalation-settings-panel.tsx`
2. `apps/admin/components/tickets/escalate-ticket-modal.tsx`
3. `apps/admin/components/tickets/request-manager-review-button.tsx`
4. `apps/admin/components/tickets/escalation-history-timeline.tsx`
5. `apps/admin/app/(dashboard)/admin-escalation-settings/page.tsx`
6. `apps/admin/components/admin/escalation-matrix-editor.tsx`
7. `apps/admin/components/manager/incoming-escalations.tsx`

**Modified Components:**

1. `apps/admin/components/tenants/create-team-modal.tsx` - Verify manager_id works
2. `apps/admin/components/tenants/edit-team-modal.tsx` - Add escalation settings
3. `apps/admin/components/tenants/team-management-tab.tsx` - Show manager name
4. `apps/admin/components/tickets/ticket-actions.tsx` - Add escalate option
5. `apps/admin/app/(dashboard)/manager/page.tsx` - Add incoming escalations widget
6. `apps/admin/app/(dashboard)/tickets/[id]/page.tsx` - Add escalation history

### Documentation (2 files)

| File                                                                     | Action                             |
| :----------------------------------------------------------------------- | :--------------------------------- |
| `supabase/AI_SCHEMA_REFERENCE.sql`                                       | Update with all new tables/columns |
| `Doc/Ticketing System.../TEAM_ESCALATION_IMPLEMENTATION_TASK_TRACKER.md` | This document                      |

---

## Data Migration Plan

### Pre-Migration Checklist

- [ ] Backup all tenant databases
- [ ] Test migration on staging environment
- [ ] Identify teams without managers (need assignment)
- [ ] Notify stakeholders of planned downtime (if any)

### Migration Order

1. **Phase 1: Schema Changes** (can run with app running)

   - Add nullable `manager_id` column
   - Add `escalation_settings` column with defaults
   - Create `global_escalation_settings` table
   - Add ticket tracking columns
   - Create `ticket_escalation_history` table

2. **Phase 2: Data Population** (manual step)

   - Assign manager to each team that doesn't have one
   - Script: `UPDATE teams SET manager_id = (first available manager)`
   - Verify all teams have managers: `SELECT * FROM teams WHERE manager_id IS NULL`

3. **Phase 3: Constraint Activation** (after data populated)

   - `ALTER TABLE teams ALTER COLUMN manager_id SET NOT NULL`
   - Create validation trigger

4. **Phase 4: Template Function Update**
   - Update `create_template_schema` for new tenants

### Manager Assignment Script

```sql
-- Find teams without managers
SELECT t.id, t.name, t.schema_name
FROM teams t
WHERE t.manager_id IS NULL;

-- For each team, assign the first available manager or prompt for manual assignment
-- Option 1: Auto-assign first manager
UPDATE teams t
SET manager_id = (
  SELECT id FROM users
  WHERE role = 'support_manager' AND is_active = true
  ORDER BY created_at
  LIMIT 1
)
WHERE t.manager_id IS NULL;

-- Option 2: Create a placeholder manager and require manual update
-- INSERT INTO users (email, role, full_name) VALUES ('placeholder@temp.com', 'support_manager', 'Pending Assignment');
```

### Post-Migration Verification

```sql
-- Verify all teams have managers
SELECT COUNT(*) as teams_without_manager
FROM teams WHERE manager_id IS NULL;
-- Expected: 0

-- Verify global_escalation_settings has row
SELECT COUNT(*) FROM global_escalation_settings;
-- Expected: 1 per schema

-- Verify trigger exists
SELECT tgname FROM pg_trigger WHERE tgname = 'tr_reset_sla_on_reassignment';
-- Expected: trigger exists
```

---

## Rollback Plan

### If Migration Fails

Each migration should be designed to be reversible. Rollback scripts:

#### Rollback 20251221000000 (teams columns)

```sql
ALTER TABLE template_schema.teams DROP COLUMN IF EXISTS manager_id;
ALTER TABLE template_schema.teams DROP COLUMN IF EXISTS escalation_settings;
DROP TRIGGER IF EXISTS tr_validate_team_manager ON template_schema.teams;
DROP FUNCTION IF EXISTS template_schema.validate_team_manager();

-- Apply to all tenant schemas...
```

#### Rollback 20251221000001 (global_escalation_settings)

```sql
DROP TABLE IF EXISTS template_schema.global_escalation_settings;
-- Apply to all tenant schemas...
```

#### Rollback 20251221000002 (ticket tracking)

```sql
ALTER TABLE template_schema.tickets
  DROP COLUMN IF EXISTS escalated_from_team_id,
  DROP COLUMN IF EXISTS escalated_by_user_id,
  DROP COLUMN IF EXISTS escalation_count,
  DROP COLUMN IF EXISTS needs_manager_review,
  DROP COLUMN IF EXISTS manager_review_reason,
  DROP COLUMN IF EXISTS manager_review_requested_at,
  DROP COLUMN IF EXISTS manager_review_requested_by;

DROP TABLE IF EXISTS template_schema.ticket_escalation_history;
-- Apply to all tenant schemas...
```

#### Rollback 20251221000003 (SLA trigger)

```sql
DROP TRIGGER IF EXISTS tr_reset_sla_on_reassignment ON template_schema.tickets;
DROP FUNCTION IF EXISTS template_schema.reset_sla_on_reassignment();
-- Apply to all tenant schemas...
```

### If Feature Needs to be Disabled

1. Set `escalation_enabled = false` in `global_escalation_settings`
2. This hides all escalation UI and blocks RPC calls
3. No rollback needed - feature just becomes inactive

### Emergency Contacts

- **Database Admin:** [TBD]
- **Application Lead:** [TBD]
- **On-call Engineer:** [TBD]

---

## Implementation Timeline (Recommended)

| Week      | Phase           | Tasks                  | Effort       |
| :-------- | :-------------- | :--------------------- | :----------- |
| 1         | Schema          | Tasks 1.1-1.10         | 20 hrs       |
| 2         | SLA Logic + RPC | Tasks 2.1-2.5, 3.1-3.3 | 18 hrs       |
| 2         | RPC cont'd      | Tasks 3.4-3.7          | 10 hrs       |
| 3         | Notifications   | Tasks 4.1-4.5          | 12 hrs       |
| 3-4       | UI              | Tasks 5.1-5.8          | 28 hrs       |
| 4         | Testing         | Tasks 6.1-6.4          | 14 hrs       |
| **Total** |                 | **42 tasks**           | **~102 hrs** |

---

## Document Changelog

| Version | Date         | Author     | Changes                                                     |
| :------ | :----------- | :--------- | :---------------------------------------------------------- |
| 1.0     | Dec 21, 2025 | Cascade AI | Initial creation from TO_BE_TEAM_ESCALATION_ARCHITECTURE.md |

---

**Document Status:** ✅ Complete and Ready for Implementation  
**Approvals Required:** Technical Lead, Product Owner  
**Next Steps:**

1. Technical review of all SQL implementations
2. Create staging environment for testing
3. Begin Phase 1 - Schema Changes
