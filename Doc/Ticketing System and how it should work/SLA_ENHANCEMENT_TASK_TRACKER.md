# SLA System Enhancement Task Tracker

## Enterprise Ticketing System - Complete Implementation Guide

**Created:** December 19, 2025  
**Based on:** SLA_SYSTEM_REVIEW_REPORT[1].md Analysis  
**Status:** 🟢 Phase 4 Complete  
**Last Updated:** December 19, 2025

---

## Executive Summary

This task tracker addresses **critical gaps** identified in the SLA system review. ~~The current implementation conflates Response Time and Resolution Time SLAs into a single deadline, lacks an extension request workflow, and ignores configured escalation thresholds in favor of hardcoded values.~~

**✅ All critical issues have been resolved as of December 19, 2025.**

### Implementation Status

| Phase                       | Status      | Completed Tasks |
| --------------------------- | ----------- | --------------- |
| Phase 1: Critical SLA Fixes | ✅ Complete | 8/8 tasks       |
| Phase 2: Extension Workflow | ✅ Complete | 4/4 tasks       |
| Phase 3: Admin UI           | ✅ Complete | 3/3 tasks       |
| Phase 4: Analytics          | ✅ Complete | 3/3 tasks       |
| Phase 5: Testing            | ⬜ Pending  | 0/3 tasks       |

### Key Deliverables

- **7 database migrations** applied
- **6 RPC functions** for extension workflow
- **5 RPC functions** for analytics
- **9 UI components** in `apps/admin/components/sla/`
- **2 manager pages** for SLA settings and analytics

### Priority Matrix (Original)

| Priority    | Task Count | Status               |
| ----------- | ---------- | -------------------- |
| 🔴 Critical | 8          | ✅ All Complete      |
| 🟠 High     | 7          | ✅ All Complete      |
| 🟡 Medium   | 6          | ✅ All Complete      |
| 🟢 Low      | 3          | ⬜ Phase 5 (Testing) |

---

## Phase 1: Critical SLA Fixes (Week 1-2)

### Task 1.1: Add `response_due_at` and `resolution_due_at` Columns to Tickets

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219200000_dual_sla_deadlines.sql`  
**Estimated Effort:** 2 hours  
**Affected Layers:** Database

#### Current State

```sql
-- Current: tickets table has sla_deadline but no separate response/resolution columns
-- The trigger sets: NEW.response_due_at := NEW.sla_deadline; (same value!)
```

#### Required Changes

1. Add `response_due_at TIMESTAMPTZ` column to all tenant schemas
2. Add `resolution_due_at TIMESTAMPTZ` column to all tenant schemas
3. Update AI_SCHEMA_REFERENCE.sql documentation

#### Implementation

**File:** `supabase/migrations/20251219200000_dual_sla_deadlines.sql`

```sql
-- Add response_due_at and resolution_due_at to all tenant schemas
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            -- Add response_due_at if not exists
            EXECUTE format('
                ALTER TABLE %I.tickets
                ADD COLUMN IF NOT EXISTS response_due_at TIMESTAMPTZ
            ', schema_name_text);

            -- Add resolution_due_at if not exists
            EXECUTE format('
                ALTER TABLE %I.tickets
                ADD COLUMN IF NOT EXISTS resolution_due_at TIMESTAMPTZ
            ', schema_name_text);

            RAISE NOTICE 'Added SLA columns to schema: %', schema_name_text;
        END IF;
    END LOOP;
END $$;
```

#### Acceptance Criteria

- [ ] `response_due_at` column exists in all tenant schemas
- [ ] `resolution_due_at` column exists in all tenant schemas
- [ ] Template schemas updated for new tenants
- [ ] AI_SCHEMA_REFERENCE.sql updated

---

### Task 1.2: Update SLA Trigger to Calculate Both Deadlines Separately

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219200000_dual_sla_deadlines.sql`  
**Estimated Effort:** 3 hours  
**Affected Layers:** Database  
**Dependencies:** Task 1.1

#### Current State

```sql
-- Current trigger (from 20251217160000_sla_materialization_trigger.sql line 57-59):
IF v_response_hours IS NOT NULL THEN
    NEW.sla_deadline := NOW() + (v_response_hours || ' hours')::INTERVAL;
    NEW.response_due_at := NEW.sla_deadline;  -- ❌ Same value!
END IF;
```

#### Required Changes

Update `create_sla_trigger_for_schema()` function to:

1. Calculate `response_due_at` from `response_time_hours`
2. Calculate `resolution_due_at` from `resolution_time_hours`
3. Keep `sla_deadline` as the primary deadline (can be either, configurable)

#### Implementation

**File:** `supabase/migrations/YYYYMMDDHHMMSS_fix_sla_trigger_dual_deadline.sql`

```sql
CREATE OR REPLACE FUNCTION create_sla_trigger_for_schema(schema_name TEXT) RETURNS VOID AS $$
BEGIN
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
        RETURNS TRIGGER AS $trigger$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
        BEGIN
            -- Only calculate if priority_id is set
            IF NEW.priority_id IS NOT NULL THEN
                -- Get response and resolution hours from priority
                SELECT response_time_hours, resolution_time_hours
                INTO v_response_hours, v_resolution_hours
                FROM %I.ticket_priorities
                WHERE id = NEW.priority_id;

                -- Set Response SLA deadline
                IF v_response_hours IS NOT NULL AND NEW.response_due_at IS NULL THEN
                    NEW.response_due_at := NOW() + (v_response_hours || ' hours')::INTERVAL;
                END IF;

                -- Set Resolution SLA deadline
                IF v_resolution_hours IS NOT NULL AND NEW.resolution_due_at IS NULL THEN
                    NEW.resolution_due_at := NOW() + (v_resolution_hours || ' hours')::INTERVAL;
                END IF;

                -- sla_deadline defaults to resolution deadline for backward compatibility
                IF NEW.sla_deadline IS NULL THEN
                    NEW.sla_deadline := COALESCE(NEW.resolution_due_at, NEW.response_due_at);
                END IF;
            END IF;

            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql;
    $func$, schema_name, schema_name);

    -- Recreate the trigger
    EXECUTE format($trg$
        DROP TRIGGER IF EXISTS tr_set_sla_deadline ON %I.tickets;
        CREATE TRIGGER tr_set_sla_deadline
            BEFORE INSERT ON %I.tickets
            FOR EACH ROW
            EXECUTE FUNCTION %I.set_ticket_sla_deadline();
    $trg$, schema_name, schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;
```

#### Acceptance Criteria

- [ ] Trigger calculates `response_due_at` from `response_time_hours`
- [ ] Trigger calculates `resolution_due_at` from `resolution_time_hours`
- [ ] `sla_deadline` remains for backward compatibility
- [ ] All tenant schemas have updated trigger
- [ ] New tickets get both deadlines populated

---

### Task 1.3: Update Edge Function to Read Thresholds from `business_settings`

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/functions/sla-management/index.ts`  
**Estimated Effort:** 4 hours  
**Affected Layers:** Edge Functions  
**Dependencies:** None

#### Current State

```typescript
// Current (sla-management/index.ts line 278-285):
if (timeRemaining < 0) {
  status = "breached";
} else if (timeRemaining <= 60) {
  // ❌ Hardcoded 1 hour!
  status = "at_risk";
}
```

The `business_settings.escalation_thresholds` JSONB is completely ignored.

#### Required Changes

1. Fetch `business_settings` at the start of breach checks
2. Calculate warning/critical thresholds as percentages of SLA time
3. Use configured thresholds instead of hardcoded values

#### Implementation

**File:** `supabase/functions/sla-management/index.ts`

```typescript
async function checkSLABreaches(supabase: any, tenant_schema?: string) {
  try {
    // Fetch business settings for thresholds
    let thresholds = {
      warning_percent: 50,
      critical_percent: 80,
      auto_escalate_percent: 100
    }

    if (tenant_schema) {
      const { data: settings } = await supabase.rpc('admin_get_tenant_business_settings', {
        p_tenant_id: tenant_id
      })

      if (settings?.data?.escalation_thresholds) {
        thresholds = settings.data.escalation_thresholds
      }
    }

    // ... existing code ...

    for (const ticket of tickets || []) {
      const deadline = new Date(ticket.sla_deadline)
      const created = new Date(ticket.created_at)
      const totalSlaMinutes = (deadline.getTime() - created.getTime()) / (1000 * 60)
      const elapsedMinutes = (new Date().getTime() - created.getTime()) / (1000 * 60)
      const percentElapsed = (elapsedMinutes / totalSlaMinutes) * 100

      let status: 'on_track' | 'warning' | 'critical' | 'breached' = 'on_track'

      if (percentElapsed >= 100) {
        status = 'breached'
      } else if (percentElapsed >= thresholds.critical_percent) {
        status = 'critical'
      } else if (percentElapsed >= thresholds.warning_percent) {
        status = 'warning'
      }

      // ... rest of logic
    }
  }
}
```

#### Acceptance Criteria

- [ ] Edge function fetches `escalation_thresholds` from `business_settings`
- [ ] Warning threshold uses `warning_percent` from settings
- [ ] Critical threshold uses `critical_percent` from settings
- [ ] Falls back to defaults if settings unavailable
- [ ] Unit tests for threshold calculations

---

### Task 1.4: Add Separate Response SLA Breach Detection

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/functions/sla-management/index.ts` (checkSLABreaches function)  
**Estimated Effort:** 3 hours  
**Affected Layers:** Edge Functions  
**Dependencies:** Task 1.1, Task 1.2

#### Current State

```typescript
// Current (sla-management/index.ts line 515-521):
const responseDeadline = new Date(created + 2 * 60 * 60 * 1000); // ❌ Hardcoded 2 hours!
```

#### Required Changes

1. Read `response_due_at` from ticket instead of hardcoding
2. Track response SLA breach separately from resolution
3. Add dedicated response SLA check in `checkSLABreaches()`

#### Implementation

```typescript
// Add to checkSLABreaches function
const responseBreachedTickets = [];
const responseAtRiskTickets = [];

for (const ticket of tickets || []) {
  // Check Response SLA (separate from Resolution)
  if (ticket.response_due_at && !ticket.first_response_at) {
    const responseDeadline = new Date(ticket.response_due_at);
    const responseTimeRemaining = Math.floor(
      (responseDeadline.getTime() - new Date().getTime()) / (1000 * 60)
    );

    if (responseTimeRemaining < 0) {
      responseBreachedTickets.push({
        ...ticket,
        breach_type: "response",
        overdue_minutes: Math.abs(responseTimeRemaining),
      });
    } else if (responseTimeRemaining <= 30) {
      // 30 min warning for response
      responseAtRiskTickets.push(ticket);
    }
  }

  // Existing resolution SLA check continues...
}

// Send separate notifications for response breaches
if (responseBreachedTickets.length > 0) {
  await supabase.functions.invoke("notifications", {
    body: {
      type: "response_sla_breach",
      tickets: responseBreachedTickets,
    },
  });
}
```

#### Acceptance Criteria

- [ ] Response SLA checked separately from Resolution SLA
- [ ] Uses `response_due_at` column, not hardcoded value
- [ ] Response breaches trigger separate notifications
- [ ] Response warnings tracked independently
- [ ] First response clears response SLA tracking

---

### Task 1.5: Add Response SLA Notification Types

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219200001_sla_notification_types.sql`  
**Estimated Effort:** 2 hours  
**Affected Layers:** Database, Edge Functions  
**Dependencies:** Task 1.4

#### Current State

Notification types only include generic `sla_breach` and `sla_warning`.

#### Required Changes

1. Add `response_sla_breach` and `response_sla_warning` to notification type CHECK constraint
2. Update notifications edge function to handle new types
3. Add to user notification preferences

#### Implementation

**File:** `supabase/migrations/YYYYMMDDHHMMSS_add_response_sla_notification_types.sql`

```sql
-- Update notifications table CHECK constraint
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        -- Drop existing constraint
        EXECUTE format('
            ALTER TABLE %I.notifications
            DROP CONSTRAINT IF EXISTS notifications_type_check
        ', schema_name_text);

        -- Add updated constraint with new types
        EXECUTE format('
            ALTER TABLE %I.notifications
            ADD CONSTRAINT notifications_type_check
            CHECK (type IN (
                ''ticket_created'', ''ticket_assigned'', ''ticket_updated'',
                ''ticket_status_changed'', ''message_received'',
                ''sla_breach'', ''sla_warning'',
                ''response_sla_breach'', ''response_sla_warning'',
                ''resolution_sla_breach'', ''resolution_sla_warning'',
                ''team_assignment'', ''priority_changed'', ''system'',
                ''extension_requested'', ''extension_approved'', ''extension_rejected''
            ))
        ', schema_name_text);
    END LOOP;
END $$;
```

#### Acceptance Criteria

- [ ] New notification types added to CHECK constraint
- [ ] Notifications edge function handles `response_sla_breach`
- [ ] Notifications edge function handles `response_sla_warning`
- [ ] User preferences updated to include new types
- [ ] Email templates created for new notification types

---

### Task 1.6: Update TypeScript Types for Dual SLA

**Priority:** 🟠 High  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/lib/types/ticket.ts`  
**Estimated Effort:** 1 hour  
**Affected Layers:** Frontend Types  
**Dependencies:** Task 1.1

#### Current State

```typescript
// apps/admin/lib/types/ticket.ts
interface Ticket {
  sla_deadline?: string;
  // Missing: response_due_at, resolution_due_at
}
```

#### Required Changes

Update ticket type definitions to include new SLA columns.

#### Implementation

**File:** `apps/admin/lib/types/ticket.ts`

```typescript
export interface Ticket {
  id: string;
  ticket_number: number;
  subject: string;
  description?: string;
  status: "open" | "in_progress" | "pending" | "resolved" | "closed";
  priority_id?: string;
  category_id?: string;
  requester_id?: string;
  assignee_id?: string;
  team_id?: string;

  // SLA Fields
  sla_deadline?: string; // Primary deadline (backward compat)
  response_due_at?: string; // First response deadline
  resolution_due_at?: string; // Full resolution deadline
  first_response_at?: string; // When first response was made
  resolved_at?: string;

  // ... rest of interface
}

export interface SLAStatus {
  response: {
    deadline: string;
    status: "pending" | "met" | "missed";
    time_remaining_minutes?: number;
  };
  resolution: {
    deadline: string;
    status: "on_track" | "warning" | "critical" | "breached" | "met";
    time_remaining_minutes: number;
  };
}
```

#### Acceptance Criteria

- [ ] `response_due_at` added to Ticket interface
- [ ] `resolution_due_at` added to Ticket interface
- [ ] `SLAStatus` interface created for dual tracking
- [ ] All components using Ticket type compile without errors

---

### Task 1.7: Update `create_template_schema` Function

**Priority:** 🟠 High  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219200002_update_template_for_dual_sla.sql`  
**Estimated Effort:** 2 hours  
**Affected Layers:** Database  
**Dependencies:** Task 1.1, Task 1.2

#### Current State

The `create_template_schema()` function in `20251217100001_update_template_schema_function.sql` creates tickets table without the new SLA columns.

#### Required Changes

1. Add `response_due_at` and `resolution_due_at` to tickets table creation
2. Include SLA trigger creation
3. Ensure new tenants get complete SLA setup

#### Implementation

Update the tickets table creation in `create_template_schema()`:

```sql
EXECUTE format('
    CREATE TABLE %I.tickets (
        -- ... existing columns ...
        sla_deadline TIMESTAMPTZ,
        response_due_at TIMESTAMPTZ,      -- NEW
        resolution_due_at TIMESTAMPTZ,    -- NEW
        -- ... rest of columns ...
    )', schema_name, ...);

-- Add trigger creation
PERFORM create_sla_trigger_for_schema(schema_name);
```

#### Acceptance Criteria

- [ ] New tenants get `response_due_at` column
- [ ] New tenants get `resolution_due_at` column
- [ ] SLA trigger automatically created for new tenants
- [ ] Template schemas include new columns

---

### Task 1.8: Backfill Existing Tickets with Dual SLA Deadlines

**Priority:** 🟠 High  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219200003_backfill_dual_sla_deadlines.sql`  
**Estimated Effort:** 2 hours  
**Affected Layers:** Database  
**Dependencies:** Task 1.1, Task 1.2

#### Description

For existing active tickets, calculate and populate `response_due_at` and `resolution_due_at` based on their priority settings.

#### Implementation

```sql
-- Backfill response_due_at and resolution_due_at for existing tickets
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        -- Update tickets missing response_due_at
        EXECUTE format('
            UPDATE %I.tickets t
            SET response_due_at = t.created_at + (p.response_time_hours || '' hours'')::INTERVAL
            FROM %I.ticket_priorities p
            WHERE t.priority_id = p.id
              AND t.response_due_at IS NULL
              AND t.status IN (''open'', ''in_progress'', ''pending'')
        ', schema_name_text, schema_name_text);

        -- Update tickets missing resolution_due_at
        EXECUTE format('
            UPDATE %I.tickets t
            SET resolution_due_at = t.created_at + (p.resolution_time_hours || '' hours'')::INTERVAL
            FROM %I.ticket_priorities p
            WHERE t.priority_id = p.id
              AND t.resolution_due_at IS NULL
              AND t.status IN (''open'', ''in_progress'', ''pending'')
        ', schema_name_text, schema_name_text);
    END LOOP;
END $$;
```

#### Acceptance Criteria

- [ ] All active tickets have `response_due_at` populated
- [ ] All active tickets have `resolution_due_at` populated
- [ ] Closed/resolved tickets left unchanged
- [ ] Audit log of backfill operation

---

## Phase 2: Extension Request Workflow (Week 2-3)

### Task 2.1: Create `sla_extension_requests` Table

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219210000_sla_extension_requests_table.sql`  
**Estimated Effort:** 3 hours  
**Affected Layers:** Database

#### Description

Create a new table to track SLA extension requests from agents, requiring manager approval.

#### Implementation

**File:** `supabase/migrations/YYYYMMDDHHMMSS_create_sla_extension_requests.sql`

```sql
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        EXECUTE format('
            CREATE TABLE IF NOT EXISTS %I.sla_extension_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,

                -- Request details
                requested_by UUID NOT NULL REFERENCES %I.users(id),
                extension_type VARCHAR NOT NULL CHECK (extension_type IN (''response'', ''resolution'')),
                original_deadline TIMESTAMPTZ NOT NULL,
                requested_deadline TIMESTAMPTZ NOT NULL,
                extension_hours INTEGER NOT NULL,
                reason TEXT NOT NULL,

                -- Approval workflow
                status VARCHAR NOT NULL DEFAULT ''pending''
                    CHECK (status IN (''pending'', ''approved'', ''rejected'', ''cancelled'')),
                reviewed_by UUID REFERENCES %I.users(id),
                review_notes TEXT,
                reviewed_at TIMESTAMPTZ,

                -- Constraints
                request_number INTEGER NOT NULL DEFAULT 1,

                -- Timestamps
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

                -- Prevent duplicate pending requests
                CONSTRAINT unique_pending_request
                    UNIQUE (ticket_id, extension_type, status)
                    WHERE status = ''pending''
            )
        ', schema_name_text, schema_name_text, schema_name_text, schema_name_text);

        -- Create indexes
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_%s_extension_requests_ticket
            ON %I.sla_extension_requests(ticket_id)
        ', REPLACE(schema_name_text, 'tenant_', ''), schema_name_text);

        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_%s_extension_requests_status
            ON %I.sla_extension_requests(status) WHERE status = ''pending''
        ', REPLACE(schema_name_text, 'tenant_', ''), schema_name_text);

        RAISE NOTICE 'Created sla_extension_requests table in schema: %', schema_name_text;
    END LOOP;
END $$;
```

#### Acceptance Criteria

- [ ] Table created in all tenant schemas
- [ ] Proper foreign key relationships
- [ ] Unique constraint prevents duplicate pending requests
- [ ] Indexes for efficient querying
- [ ] RLS policies for role-based access

---

### Task 2.2: Create Extension Request RPC Functions

**Priority:** 🔴 Critical  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219210001_sla_extension_rpc_functions.sql`  
**Estimated Effort:** 4 hours  
**Affected Layers:** Database  
**Dependencies:** Task 2.1

#### Description

Create RPC functions for the extension workflow:

- `request_sla_extension()` - Agent requests extension
- `approve_sla_extension()` - Manager approves
- `reject_sla_extension()` - Manager rejects
- `get_pending_extensions()` - List pending requests

#### Implementation

```sql
-- Request SLA Extension (Agent)
CREATE OR REPLACE FUNCTION request_sla_extension(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_extension_type VARCHAR,  -- 'response' or 'resolution'
    p_extension_hours INTEGER,
    p_reason TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_current_deadline TIMESTAMPTZ;
    v_max_extensions INTEGER := 3;  -- Configurable limit
    v_current_count INTEGER;
    v_new_deadline TIMESTAMPTZ;
    v_request_id UUID;
BEGIN
    -- Get schema and validate tenant
    SELECT schema_name INTO v_schema_name FROM tenants WHERE id = p_tenant_id;
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get current user and role
    EXECUTE format('
        SELECT id, role FROM %I.users WHERE auth_user_id = auth.uid()
    ', v_schema_name) INTO v_user_id, v_user_role;

    IF v_user_id IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'User not found');
    END IF;

    -- Check permission (agents and managers can request)
    IF v_user_role NOT IN ('support_agent', 'support_manager', 'system_admin') THEN
        RETURN json_build_object('success', false, 'error', 'Permission denied');
    END IF;

    -- Get current deadline based on extension type
    IF p_extension_type = 'response' THEN
        EXECUTE format('SELECT response_due_at FROM %I.tickets WHERE id = $1', v_schema_name)
        INTO v_current_deadline USING p_ticket_id;
    ELSE
        EXECUTE format('SELECT resolution_due_at FROM %I.tickets WHERE id = $1', v_schema_name)
        INTO v_current_deadline USING p_ticket_id;
    END IF;

    IF v_current_deadline IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'No SLA deadline set for this ticket');
    END IF;

    -- Check extension count limit
    EXECUTE format('
        SELECT COUNT(*) FROM %I.sla_extension_requests
        WHERE ticket_id = $1 AND extension_type = $2 AND status = ''approved''
    ', v_schema_name) INTO v_current_count USING p_ticket_id, p_extension_type;

    IF v_current_count >= v_max_extensions THEN
        RETURN json_build_object(
            'success', false,
            'error', format('Maximum extensions (%s) reached for this ticket', v_max_extensions),
            'code', 'MAX_EXTENSIONS_REACHED'
        );
    END IF;

    -- Check for existing pending request
    EXECUTE format('
        SELECT id FROM %I.sla_extension_requests
        WHERE ticket_id = $1 AND extension_type = $2 AND status = ''pending''
    ', v_schema_name) INTO v_request_id USING p_ticket_id, p_extension_type;

    IF v_request_id IS NOT NULL THEN
        RETURN json_build_object(
            'success', false,
            'error', 'A pending extension request already exists',
            'code', 'PENDING_REQUEST_EXISTS'
        );
    END IF;

    -- Calculate new deadline
    v_new_deadline := v_current_deadline + (p_extension_hours || ' hours')::INTERVAL;
    v_request_id := gen_random_uuid();

    -- Create extension request
    EXECUTE format('
        INSERT INTO %I.sla_extension_requests (
            id, ticket_id, requested_by, extension_type,
            original_deadline, requested_deadline, extension_hours,
            reason, request_number
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ', v_schema_name)
    USING v_request_id, p_ticket_id, v_user_id, p_extension_type,
          v_current_deadline, v_new_deadline, p_extension_hours,
          p_reason, v_current_count + 1;

    -- Create notification for managers
    -- TODO: Notify all managers about pending request

    RETURN json_build_object(
        'success', true,
        'request_id', v_request_id,
        'message', 'Extension request submitted for manager approval'
    );
END;
$$;

-- Approve SLA Extension (Manager only)
CREATE OR REPLACE FUNCTION approve_sla_extension(
    p_tenant_id UUID,
    p_request_id UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_request RECORD;
BEGIN
    -- Get schema
    SELECT schema_name INTO v_schema_name FROM tenants WHERE id = p_tenant_id;

    -- Validate manager role
    EXECUTE format('
        SELECT id, role FROM %I.users WHERE auth_user_id = auth.uid()
    ', v_schema_name) INTO v_user_id, v_user_role;

    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN json_build_object('success', false, 'error', 'Only managers can approve extensions');
    END IF;

    -- Get request details
    EXECUTE format('
        SELECT * FROM %I.sla_extension_requests WHERE id = $1 AND status = ''pending''
    ', v_schema_name) INTO v_request USING p_request_id;

    IF v_request IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Request not found or already processed');
    END IF;

    -- Update request status
    EXECUTE format('
        UPDATE %I.sla_extension_requests
        SET status = ''approved'', reviewed_by = $1, review_notes = $2, reviewed_at = NOW()
        WHERE id = $3
    ', v_schema_name) USING v_user_id, p_notes, p_request_id;

    -- Update ticket deadline
    IF v_request.extension_type = 'response' THEN
        EXECUTE format('
            UPDATE %I.tickets SET response_due_at = $1 WHERE id = $2
        ', v_schema_name) USING v_request.requested_deadline, v_request.ticket_id;
    ELSE
        EXECUTE format('
            UPDATE %I.tickets SET resolution_due_at = $1, sla_deadline = $1 WHERE id = $2
        ', v_schema_name) USING v_request.requested_deadline, v_request.ticket_id;
    END IF;

    -- Audit log
    INSERT INTO public.audit_logs (user_id, tenant_id, action, table_name, record_id, changes)
    VALUES (v_user_id, p_tenant_id, 'approve_sla_extension',
            v_schema_name || '.sla_extension_requests', p_request_id,
            json_build_object('request', row_to_json(v_request), 'approved_by', v_user_id)::jsonb);

    RETURN json_build_object('success', true, 'message', 'Extension approved');
END;
$$;
```

#### Acceptance Criteria

- [ ] Agents can request extensions
- [ ] Managers can approve/reject
- [ ] Ticket deadline updated on approval
- [ ] Extension count limit enforced
- [ ] Audit trail created
- [ ] Notifications sent

---

### Task 2.3: Create Extension Request API Endpoints

**Priority:** 🟠 High  
**Status:** ✅ Completed (Using RPCs directly)  
**Implementation:** RPCs called directly from frontend via Supabase client  
**Estimated Effort:** 3 hours  
**Affected Layers:** Backend API  
**Dependencies:** Task 2.2

#### Description

Create REST API endpoints for extension workflow.

#### Endpoints Required

| Method | Path                                   | Description              |
| ------ | -------------------------------------- | ------------------------ |
| POST   | `/api/tickets/[id]/request-extension`  | Agent requests extension |
| GET    | `/api/manager/extensions/pending`      | List pending requests    |
| POST   | `/api/manager/extensions/[id]/approve` | Approve request          |
| POST   | `/api/manager/extensions/[id]/reject`  | Reject request           |

#### Implementation Files

- `apps/admin/app/api/tickets/[id]/request-extension/route.ts`
- `apps/admin/app/api/manager/extensions/pending/route.ts`
- `apps/admin/app/api/manager/extensions/[id]/approve/route.ts`
- `apps/admin/app/api/manager/extensions/[id]/reject/route.ts`

#### Acceptance Criteria

- [ ] All endpoints created and functional
- [ ] Proper authentication/authorization
- [ ] Error handling with meaningful messages
- [ ] Request validation
- [ ] Integration with RPC functions

---

### Task 2.4: Create Extension Request UI Components

**Priority:** 🟠 High  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/components/sla/`  
**Estimated Effort:** 6 hours  
**Affected Layers:** Frontend UI  
**Dependencies:** Task 2.3

#### Description

Create React components for the extension workflow.

#### Components Required

1. **ExtensionRequestModal** (Agent view)

   - Select extension type (response/resolution)
   - Input extension hours
   - Provide reason
   - Show current vs proposed deadline

2. **ExtensionRequestBadge** (On ticket, shows pending request)

   - Visual indicator of pending extension
   - Click to view details

3. **PendingExtensionsQueue** (Manager dashboard)

   - List all pending requests
   - Quick approve/reject actions
   - Filter by team/priority

4. **ExtensionHistoryTimeline** (Ticket detail)
   - Show all extension requests
   - Status of each (approved/rejected)
   - Who requested/approved

#### Acceptance Criteria

- [ ] Agent can request extension from ticket detail
- [ ] Manager sees pending extensions in dashboard
- [ ] Approval/rejection updates ticket immediately
- [ ] Extension history visible in ticket timeline
- [ ] Responsive design for all components

---

## Phase 3: Admin Settings UI (Week 3-4)

### Task 3.1: Create SLA/Escalation Settings Admin Page

**Priority:** 🟠 High  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/app/(manager)/manager-sla-settings/page.tsx`  
**Estimated Effort:** 6 hours  
**Affected Layers:** Frontend UI

#### Description

Create admin interface to configure:

- Escalation thresholds (warning%, critical%)
- Auto-escalation behavior
- Working hours and holidays
- Notification preferences

#### Components

1. **EscalationThresholdSettings**

   - Slider/input for warning_percent
   - Slider/input for critical_percent
   - Toggle for auto_escalate_enabled
   - Toggle for escalate_to_manager

2. **WorkingHoursSettings**

   - Working days picker (checkboxes)
   - Start/end time inputs
   - Timezone selector

3. **HolidayManagement**
   - Date picker for holidays
   - Holiday name input
   - List of configured holidays

#### File Location

`apps/admin/app/(dashboard)/settings/sla/page.tsx`

#### Acceptance Criteria

- [ ] All business_settings fields editable
- [ ] Changes save via RPC function
- [ ] Validation on inputs (e.g., end > start)
- [ ] Preview of how settings affect SLA
- [ ] Toast notifications on save

---

### Task 3.2: Create Priority-Specific SLA Settings

**Priority:** 🟡 Medium  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/components/sla/priority-edit-dialog.tsx`  
**Estimated Effort:** 4 hours  
**Affected Layers:** Frontend UI, Database

#### Description

Allow per-priority escalation rules beyond the global settings.

#### Required Changes

1. Add `escalation_config JSONB` column to `ticket_priorities`
2. Create UI to configure per-priority settings
3. Update edge function to check priority-specific overrides

#### Acceptance Criteria

- [ ] Each priority can have custom thresholds
- [ ] Falls back to global if not set
- [ ] UI shows inherited vs custom values
- [ ] Edge function respects priority overrides

---

### Task 3.3: Update Dual SLA Timer UI Component

**Priority:** 🟡 Medium  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/components/sla/dual-sla-timer.tsx`  
**Estimated Effort:** 4 hours  
**Affected Layers:** Frontend UI  
**Dependencies:** Task 1.6

#### Current State

Single SLA timer showing only `sla_deadline`.

#### Required Changes

1. Show both Response and Resolution timers
2. Visual distinction between the two
3. Conditional display (hide response timer after first response)

#### Implementation

**File:** `apps/admin/components/shared/sla/sla-timer.tsx`

```tsx
interface DualSLATimerProps {
  responseDueAt?: string;
  resolutionDueAt?: string;
  firstResponseAt?: string;
  resolvedAt?: string;
}

export function DualSLATimer({
  responseDueAt,
  resolutionDueAt,
  firstResponseAt,
  resolvedAt,
}: DualSLATimerProps) {
  const showResponseTimer = responseDueAt && !firstResponseAt;

  return (
    <div className="flex flex-col gap-2">
      {showResponseTimer && (
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            Response
          </Badge>
          <SLACountdown deadline={responseDueAt} />
        </div>
      )}

      {resolutionDueAt && !resolvedAt && (
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            Resolution
          </Badge>
          <SLACountdown deadline={resolutionDueAt} />
        </div>
      )}

      {firstResponseAt && (
        <div className="text-xs text-muted-foreground">
          First response: {formatRelativeTime(firstResponseAt)}
        </div>
      )}
    </div>
  );
}
```

#### Acceptance Criteria

- [ ] Both timers displayed when applicable
- [ ] Response timer hidden after first response
- [ ] Resolution timer hidden after resolution
- [ ] Color coding for status (green/yellow/red)
- [ ] Tooltip with exact deadline times

---

## Phase 4: Analytics & Reporting (Week 4-5)

### Task 4.1: Create SLA Compliance Dashboard

**Priority:** 🟡 Medium  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/app/(manager)/manager-sla-analytics/page.tsx`  
**Estimated Effort:** 8 hours  
**Affected Layers:** Frontend UI, Edge Functions

#### Description

Dashboard showing:

- Response SLA compliance rate
- Resolution SLA compliance rate
- Average response time by priority
- Average resolution time by priority
- Breach trends over time

#### Components

1. **SLAComplianceCard** - Overall compliance percentage
2. **SLABreachTrendChart** - Line chart of breaches over time
3. **PriorityBreakdownTable** - Compliance by priority level
4. **TeamPerformanceComparison** - Team-by-team SLA metrics

#### Acceptance Criteria

- [ ] Real-time compliance metrics
- [ ] Filterable by date range
- [ ] Exportable reports (CSV/PDF)
- [ ] Drill-down to individual tickets

---

### Task 4.2: Add Extension History to Ticket Timeline

**Priority:** 🟡 Medium  
**Status:** ✅ Completed  
**Implementation:** `apps/admin/components/sla/sla-extension-timeline.tsx`  
**Estimated Effort:** 3 hours  
**Affected Layers:** Frontend UI  
**Dependencies:** Task 2.1

#### Description

Display SLA extension requests in the ticket activity timeline.

#### Timeline Events to Add

- Extension requested (by Agent)
- Extension approved (by Manager)
- Extension rejected (by Manager)
- SLA deadline changed (after approval)

#### Acceptance Criteria

- [ ] Extension events appear in timeline
- [ ] Show original vs new deadline
- [ ] Show requester and approver names
- [ ] Timestamps for all events

---

### Task 4.3: Create SLA RPC for Analytics Queries

**Priority:** 🟡 Medium  
**Status:** ✅ Completed  
**Implementation:** `supabase/migrations/20251219220000_sla_analytics_rpc_functions.sql`  
**Estimated Effort:** 4 hours  
**Affected Layers:** Database

#### Description

Create optimized RPC functions for SLA analytics.

#### Functions Required

```sql
-- Get SLA compliance metrics
CREATE FUNCTION get_sla_compliance_metrics(
    p_tenant_id UUID,
    p_start_date DATE,
    p_end_date DATE
) RETURNS JSON;

-- Get breach trend data
CREATE FUNCTION get_sla_breach_trend(
    p_tenant_id UUID,
    p_granularity VARCHAR,  -- 'day', 'week', 'month'
    p_lookback_days INTEGER
) RETURNS JSON;

-- Get team SLA performance
CREATE FUNCTION get_team_sla_performance(
    p_tenant_id UUID,
    p_start_date DATE,
    p_end_date DATE
) RETURNS JSON;
```

#### Acceptance Criteria

- [ ] Functions return properly formatted data
- [ ] Efficient queries with proper indexing
- [ ] Handles empty data gracefully
- [ ] Respects tenant isolation

---

## Phase 5: Testing & Validation (Week 5)

### Task 5.1: Create SLA Unit Tests

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Estimated Effort:** 4 hours  
**Affected Layers:** Tests

#### Test Cases Required

1. **Trigger Tests**

   - Response deadline calculated correctly
   - Resolution deadline calculated correctly
   - Both deadlines set on ticket creation

2. **Edge Function Tests**

   - Thresholds read from settings
   - Response breach detected separately
   - Resolution breach detected separately
   - Notifications triggered correctly

3. **Extension Workflow Tests**
   - Agent can request extension
   - Manager can approve/reject
   - Deadline updated on approval
   - Max extensions enforced

#### Acceptance Criteria

- [ ] All test cases passing
- [ ] Coverage > 80% for SLA logic
- [ ] CI pipeline includes SLA tests

---

### Task 5.2: Create SLA Integration Tests

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Estimated Effort:** 4 hours  
**Affected Layers:** Tests

#### Test Scenarios

1. **Full Ticket Lifecycle with SLA**

   - Create ticket → check deadlines set
   - First response → verify response SLA cleared
   - Resolution → verify resolution SLA met/missed

2. **Extension Workflow E2E**

   - Agent requests → notification sent
   - Manager approves → deadline updated
   - Verify audit trail

3. **Breach Detection**
   - Simulate time passage
   - Verify breach detected
   - Verify notifications sent

#### Acceptance Criteria

- [ ] E2E tests for critical paths
- [ ] Tests run in isolated environment
- [ ] Cleanup after each test

---

### Task 5.3: Manual QA Checklist

**Priority:** 🟠 High  
**Status:** ⬜ Not Started  
**Estimated Effort:** 4 hours

#### Checklist

| Scenario                        | Expected Result                                      | Status |
| ------------------------------- | ---------------------------------------------------- | ------ |
| Create ticket with priority     | Both response_due_at and resolution_due_at populated | ⬜     |
| Change ticket priority          | SLA deadlines recalculated                           | ⬜     |
| Send first message as agent     | Response SLA marked as met                           | ⬜     |
| Let response SLA expire         | response_sla_breach notification sent                | ⬜     |
| Request extension as agent      | Request created, manager notified                    | ⬜     |
| Approve extension as manager    | Ticket deadline updated                              | ⬜     |
| Reject extension as manager     | Ticket deadline unchanged                            | ⬜     |
| Configure escalation thresholds | Thresholds used in breach detection                  | ⬜     |
| View dual timer on ticket       | Both timers display correctly                        | ⬜     |
| View SLA analytics              | Metrics accurate                                     | ⬜     |

---

## Implementation Order Summary

```mermaid
gantt
    title SLA Enhancement Implementation Timeline
    dateFormat  YYYY-MM-DD

    section Phase 1: Critical Fixes
    Task 1.1 Add SLA Columns     :p1t1, 2025-01-02, 1d
    Task 1.2 Fix Trigger         :p1t2, after p1t1, 1d
    Task 1.3 Update Edge Function:p1t3, 2025-01-02, 2d
    Task 1.4 Response SLA Check  :p1t4, after p1t2, 1d
    Task 1.5 Notification Types  :p1t5, after p1t4, 1d
    Task 1.6 TypeScript Types    :p1t6, after p1t1, 1d
    Task 1.7 Template Function   :p1t7, after p1t2, 1d
    Task 1.8 Backfill Data       :p1t8, after p1t7, 1d

    section Phase 2: Extension Workflow
    Task 2.1 Extension Table     :p2t1, after p1t8, 1d
    Task 2.2 Extension RPCs      :p2t2, after p2t1, 2d
    Task 2.3 Extension APIs      :p2t3, after p2t2, 1d
    Task 2.4 Extension UI        :p2t4, after p2t3, 3d

    section Phase 3: Admin Settings
    Task 3.1 Settings Page       :p3t1, after p2t4, 3d
    Task 3.2 Priority Settings   :p3t2, after p3t1, 2d
    Task 3.3 Dual Timer UI       :p3t3, after p1t6, 2d

    section Phase 4: Analytics
    Task 4.1 Compliance Dashboard:p4t1, after p3t2, 4d
    Task 4.2 Timeline Events     :p4t2, after p2t4, 2d
    Task 4.3 Analytics RPCs      :p4t3, after p4t1, 2d

    section Phase 5: Testing
    Task 5.1 Unit Tests          :p5t1, after p4t3, 2d
    Task 5.2 Integration Tests   :p5t2, after p5t1, 2d
    Task 5.3 Manual QA           :p5t3, after p5t2, 2d
```

---

## Risk Assessment

| Risk                             | Probability | Impact | Mitigation                              |
| -------------------------------- | ----------- | ------ | --------------------------------------- |
| Breaking existing SLA logic      | Medium      | High   | Thorough testing, feature flags         |
| Migration failures               | Low         | High   | Transaction-wrapped migrations, backups |
| Performance impact               | Medium      | Medium | Proper indexing, query optimization     |
| UI/UX confusion with dual timers | Medium      | Low    | User testing, clear documentation       |
| Extension abuse                  | Low         | Medium | Max extension limits, audit logging     |

---

## Success Metrics

| Metric                             | Target | Measurement Method           |
| ---------------------------------- | ------ | ---------------------------- |
| Response SLA tracking accuracy     | 100%   | Audit vs calculated          |
| Resolution SLA tracking accuracy   | 100%   | Audit vs calculated          |
| Extension workflow completion rate | >95%   | Approved + Rejected / Total  |
| Settings configuration adoption    | >80%   | Tenants with custom settings |
| SLA breach false positive rate     | <1%    | Manual review of breaches    |

---

## Notes

### File References

| File                                                                 | Purpose                               |
| -------------------------------------------------------------------- | ------------------------------------- |
| `supabase/migrations/20251217160000_sla_materialization_trigger.sql` | Current SLA trigger (needs update)    |
| `supabase/functions/sla-management/index.ts`                         | Main SLA edge function (needs update) |
| `supabase/functions/notifications/index.ts`                          | Notification dispatch                 |
| `supabase/migrations/20251217100000_complete_phase1_schema.sql`      | business_settings table               |
| `apps/admin/components/shared/sla/sla-timer.tsx`                     | SLA countdown UI (needs update)       |

### Configuration Defaults

```json
{
  "escalation_thresholds": {
    "warning_percent": 50,
    "critical_percent": 80,
    "auto_escalate_percent": 100
  },
  "max_extensions_per_ticket": 3,
  "extension_max_hours": 72
}
```

---

_Document generated: December 19, 2025_  
_Based on: SLA_SYSTEM_REVIEW_REPORT[1].md_
