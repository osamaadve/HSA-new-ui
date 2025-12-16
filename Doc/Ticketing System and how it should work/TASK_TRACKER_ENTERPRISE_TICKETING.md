# Enterprise Ticketing System - Comprehensive Task Tracker

**Document Version:** 1.0  
**Created:** December 16, 2024  
**Based on:** Enterprise Ticketing System Design Document  
**Last Updated:** December 16, 2024

---

## Executive Summary

This document provides a comprehensive task tracker for implementing the **Subcategory-Driven Declarative Logic Chain** as specified in the Enterprise Ticketing System Design. It bridges the gap between the current implementation and the target state where **Subcategory is the Primary Driver** for Priority, SLA, and Assignment automation.

---

## Current System Analysis

### Existing Architecture Components

| Component             | Current State                                            | File Location              |
| --------------------- | -------------------------------------------------------- | -------------------------- |
| **Ticket Categories** | Hierarchical (parent/child) but no priority/team mapping | `ticket_categories` table  |
| **Ticket Priorities** | Independent, only `response_time_hours` for SLA          | `ticket_priorities` table  |
| **Teams**             | Has distribution settings but not linked to categories   | `teams` table              |
| **SLA Calculation**   | Simple hour addition, no business hours                  | `sla-management/index.ts`  |
| **Auto-Assignment**   | Works but not category-driven                            | `auto-assignment/index.ts` |
| **Ticket Creation**   | Requires manual priority + category selection            | `api/tickets/route.ts`     |
| **Customer Form**     | Shows all priorities, no auto-selection                  | `my-tickets/new/page.tsx`  |

### Current Database Schema Gaps

```sql
-- CURRENT ticket_categories table structure
CREATE TABLE tenant_{name}.ticket_categories (
  id UUID PRIMARY KEY,
  name VARCHAR NOT NULL,
  description TEXT,
  parent_id UUID,           -- Only hierarchical relationship
  is_active BOOLEAN,
  created_at TIMESTAMPTZ
  -- MISSING: default_priority_id
  -- MISSING: default_team_id
);

-- CURRENT ticket_priorities table structure
CREATE TABLE tenant_{name}.ticket_priorities (
  id UUID PRIMARY KEY,
  name VARCHAR NOT NULL,
  level INTEGER NOT NULL,
  color VARCHAR,
  response_time_hours INTEGER,  -- Only response time
  is_default BOOLEAN
  -- MISSING: resolution_time_hours
);

-- MISSING: business_settings table
-- MISSING: ticket_settings table
```

---

## Gap Categories

### 1. Schema Gaps (Database Layer)

### 2. Backend API Gaps

### 3. Edge Function Gaps

### 4. Frontend Component Gaps

### 5. Admin UI Gaps

### 6. Customer Portal Gaps

### 7. Business Logic Gaps

---

## Detailed Task List

---

## PHASE 1: DATABASE SCHEMA UPDATES (Priority: CRITICAL)

### Task 1.1: Add Subcategory-to-Priority Mapping

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 2-4 hours  
**Dependencies:** None

#### Description

Add `default_priority_id` column to `ticket_categories` table to enable automatic priority derivation when a subcategory is selected.

#### Affected Files

- `supabase/migrations/` (new migration)
- `supabase/AI_SCHEMA_REFERENCE.sql` (update reference)
- `supabase/migrations/20241216140000_recreate_templates_from_nojomarwa.sql` (update templates)

#### SQL Changes Required

```sql
-- Migration: Add default_priority_id to ticket_categories
ALTER TABLE tenant_{name}.ticket_categories
ADD COLUMN default_priority_id UUID REFERENCES tenant_{name}.ticket_priorities(id);

-- Add constraint: Subcategories (parent_id IS NOT NULL) MUST have default_priority_id
-- This enforces the "Mandatory Auto-Priority" rule from the design doc
ALTER TABLE tenant_{name}.ticket_categories
ADD CONSTRAINT subcategory_requires_priority
CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL);

-- Add index for performance
CREATE INDEX idx_ticket_categories_priority ON tenant_{name}.ticket_categories(default_priority_id);
```

#### Validation Criteria

- [ ] Migration runs successfully on all tenant schemas
- [ ] Template schemas updated with new column
- [ ] Constraint prevents subcategory creation without priority
- [ ] Existing categories remain unaffected (constraint only applies to subcategories)

---

### Task 1.2: Add Subcategory-to-Team Mapping

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 2 hours  
**Dependencies:** None

#### Description

Add `default_team_id` column to `ticket_categories` to enable automatic team assignment routing when a subcategory is selected.

#### SQL Changes Required

```sql
-- Migration: Add default_team_id to ticket_categories
ALTER TABLE tenant_{name}.ticket_categories
ADD COLUMN default_team_id UUID REFERENCES tenant_{name}.teams(id);

-- Add index for performance
CREATE INDEX idx_ticket_categories_team ON tenant_{name}.ticket_categories(default_team_id);
```

#### Validation Criteria

- [ ] Migration runs successfully
- [ ] Foreign key constraint works correctly
- [ ] Template schemas updated

---

### Task 1.3: Add Resolution Time to Priorities

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 1 hour  
**Dependencies:** None

#### Description

Add `resolution_time_hours` to `ticket_priorities` to distinguish between Response SLA and Resolution SLA.

#### SQL Changes Required

```sql
-- Migration: Add resolution_time_hours to ticket_priorities
ALTER TABLE tenant_{name}.ticket_priorities
ADD COLUMN resolution_time_hours INTEGER NOT NULL DEFAULT 24;

-- Comment explaining the field
COMMENT ON COLUMN tenant_{name}.ticket_priorities.resolution_time_hours IS
  'Maximum time (in hours) to fully resolve tickets with this priority';
```

#### Validation Criteria

- [ ] Column added with sensible defaults
- [ ] Existing data remains valid
- [ ] Template seed data updated

---

### Task 1.4: Create Business Settings Table

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 2-3 hours  
**Dependencies:** None

#### Description

Create `business_settings` table to store working hours, timezone, and escalation thresholds for accurate SLA calculation.

#### SQL Changes Required

```sql
-- Migration: Create business_settings table
CREATE TABLE tenant_{name}.business_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Working Hours Configuration
  working_days INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4], -- Sun-Thu (Arabic week)
  working_hours_start TIME NOT NULL DEFAULT '08:00',
  working_hours_end TIME NOT NULL DEFAULT '17:00',
  timezone VARCHAR NOT NULL DEFAULT 'Asia/Riyadh',

  -- Holiday Management
  holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
  holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],

  -- Escalation Thresholds (percentage of SLA time elapsed)
  escalation_thresholds JSONB NOT NULL DEFAULT '{
    "warning_percent": 50,
    "critical_percent": 80,
    "auto_escalate_percent": 100
  }'::jsonb,

  -- Auto-escalation Settings
  auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
  escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
  escalate_notify_requester BOOLEAN NOT NULL DEFAULT false,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Single row per tenant (singleton pattern)
CREATE UNIQUE INDEX idx_business_settings_singleton ON tenant_{name}.business_settings ((true));

-- Insert default row
INSERT INTO tenant_{name}.business_settings DEFAULT VALUES;
```

#### Validation Criteria

- [ ] Table created in all tenant schemas
- [ ] Default row inserted
- [ ] Singleton constraint works
- [ ] Template schemas include table and seed data

---

### Task 1.5: Create Ticket Settings Table

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 2 hours  
**Dependencies:** None

#### Description

Create `ticket_settings` table to control priority mode (auto/semi-auto/manual) and other ticket behavior configurations.

#### SQL Changes Required

```sql
-- Migration: Create ticket_settings table
CREATE TABLE tenant_{name}.ticket_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Priority Mode Control
  priority_mode VARCHAR NOT NULL DEFAULT 'auto'
    CHECK (priority_mode IN ('auto', 'semi_auto', 'manual')),

  -- Role-based Override Permissions
  allow_priority_override_roles VARCHAR[] DEFAULT ARRAY['support_manager', 'system_admin'],

  -- UX Controls
  require_category_selection BOOLEAN NOT NULL DEFAULT true,
  show_sla_preview BOOLEAN NOT NULL DEFAULT true,
  show_priority_to_customer BOOLEAN NOT NULL DEFAULT false,

  -- Ticket Defaults
  default_source VARCHAR DEFAULT 'web',
  auto_assign_on_create BOOLEAN NOT NULL DEFAULT true,
  require_description BOOLEAN NOT NULL DEFAULT true,
  min_description_length INTEGER DEFAULT 20,

  -- Customer Portal Settings
  allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
  allow_customer_team_selection BOOLEAN NOT NULL DEFAULT false,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Singleton pattern
CREATE UNIQUE INDEX idx_ticket_settings_singleton ON tenant_{name}.ticket_settings ((true));

-- Insert default row
INSERT INTO tenant_{name}.ticket_settings DEFAULT VALUES;
```

#### Validation Criteria

- [ ] Table created in all tenant schemas
- [ ] Default row inserted
- [ ] Priority mode enum works correctly
- [ ] Template schemas include table

---

## PHASE 2: BACKEND API UPDATES (Priority: HIGH)

### Task 2.1: Update Category Creation API

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 1.1, Task 1.2

#### Description

Modify category creation API to require `default_priority_id` for subcategories and support `default_team_id`.

#### Affected Files

- `apps/admin/app/api/admin/tenants/[id]/categories/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/categories/[categoryId]/route.ts`

#### Code Changes Required

```typescript
// Updated validation schema for category creation
const createCategorySchema = z
  .object({
    name: z.string().min(2).max(100),
    description: z.string().optional(),
    parent_id: z.string().uuid().optional().nullable(),
    is_active: z.boolean().optional(),
    // NEW: Required for subcategories
    default_priority_id: z.string().uuid().optional().nullable(),
    // NEW: Optional team assignment
    default_team_id: z.string().uuid().optional().nullable(),
  })
  .refine(
    (data) => {
      // If parent_id is provided (subcategory), default_priority_id is required
      if (data.parent_id && !data.default_priority_id) {
        return false;
      }
      return true;
    },
    {
      message: "Subcategories must have a default priority",
      path: ["default_priority_id"],
    }
  );
```

#### Validation Criteria

- [ ] Subcategory creation fails without default_priority_id
- [ ] Root category creation works without default_priority_id
- [ ] Team assignment is optional for both
- [ ] Error messages are clear and localized

---

### Task 2.2: Update Ticket Creation API

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 4-6 hours  
**Dependencies:** Task 1.1, Task 1.2, Task 1.5

#### Description

Modify ticket creation to auto-derive priority from selected category and support different priority modes.

#### Affected Files

- `apps/admin/app/api/tickets/route.ts`
- `apps/admin/app/api/customer/tickets/route.ts`
- `apps/admin/app/api/chat/create-ticket/route.ts`

#### Code Changes Required

```typescript
// POST /api/tickets - Updated ticket creation logic
export const POST = withAuthenticatedContext(async (request, context) => {
  const supabase = await createSupabaseServerClient();
  const body = await request.json();

  const {
    subject,
    description,
    category_id,
    priority_id, // May be null if auto mode
    team_id, // May be null if auto mode
    ...rest
  } = body;

  // 1. Fetch category with its default mappings
  const { data: category } = await supabase
    .from("ticket_categories")
    .select("id, name, parent_id, default_priority_id, default_team_id")
    .eq("id", category_id)
    .single();

  if (!category) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  // 2. Fetch ticket settings for priority mode
  const { data: settings } = await supabase
    .from("ticket_settings")
    .select(
      "priority_mode, allow_priority_override_roles, auto_assign_on_create"
    )
    .single();

  // 3. Determine final priority based on mode
  let finalPriorityId = priority_id;

  switch (settings?.priority_mode) {
    case "auto":
      // Always use category's default priority
      finalPriorityId = category.default_priority_id;
      break;
    case "semi_auto":
      // Use provided priority if allowed, otherwise default
      if (!priority_id) {
        finalPriorityId = category.default_priority_id;
      } else if (
        !settings.allow_priority_override_roles.includes(context.userRole)
      ) {
        finalPriorityId = category.default_priority_id;
      }
      break;
    case "manual":
      // Require priority_id
      if (!priority_id) {
        return NextResponse.json(
          { error: "priority_id is required" },
          { status: 400 }
        );
      }
      break;
  }

  // 4. Determine final team based on category default
  let finalTeamId = team_id || category.default_team_id;

  // 5. Create ticket with derived values
  const { data, error } = await supabase.rpc("create_ticket", {
    p_tenant_id: context.tenantId,
    p_ticket_data: {
      subject: subject.trim(),
      description: description?.trim(),
      priority_id: finalPriorityId,
      category_id,
      team_id: finalTeamId,
      ...rest,
    },
    p_user_id: context.userId,
  });

  // 6. If auto_assign_on_create is enabled, trigger assignment
  if (settings?.auto_assign_on_create && !body.assignee_id && finalTeamId) {
    await supabase.functions.invoke("auto-assignment", {
      body: { ticket_id: data.id, team_id: finalTeamId },
    });
  }

  return NextResponse.json({ data }, { status: 201 });
});
```

#### Validation Criteria

- [ ] Auto mode: priority derived from category, user selection ignored
- [ ] Semi-auto mode: priority suggested, authorized roles can override
- [ ] Manual mode: priority required from user
- [ ] Team assignment uses category default when not specified
- [ ] Auto-assignment triggered when enabled

---

### Task 2.3: Create Business Settings API

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 1.4

#### Description

Create API endpoints for managing business hours, holidays, and escalation settings.

#### New Files Required

- `apps/admin/app/api/admin/tenants/[id]/business-settings/route.ts`

#### API Endpoints

```
GET  /api/admin/tenants/[id]/business-settings - Get settings
PUT  /api/admin/tenants/[id]/business-settings - Update settings
POST /api/admin/tenants/[id]/business-settings/holidays - Add holiday
DELETE /api/admin/tenants/[id]/business-settings/holidays/[date] - Remove holiday
```

#### Validation Criteria

- [ ] GET returns current settings
- [ ] PUT updates settings with validation
- [ ] Holiday management works correctly
- [ ] Timezone validation works

---

### Task 2.4: Create Ticket Settings API

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 2-3 hours  
**Dependencies:** Task 1.5

#### Description

Create API endpoints for managing ticket configuration settings.

#### New Files Required

- `apps/admin/app/api/admin/tenants/[id]/ticket-settings/route.ts`

#### API Endpoints

```
GET  /api/admin/tenants/[id]/ticket-settings - Get settings
PUT  /api/admin/tenants/[id]/ticket-settings - Update settings
```

#### Validation Criteria

- [ ] GET returns current settings
- [ ] PUT updates settings with validation
- [ ] Priority mode changes take effect immediately

---

### Task 2.5: Create Category Dependencies API

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 2-3 hours  
**Dependencies:** Task 1.1

#### Description

Create API to fetch dependency counts for priorities (how many categories use each priority).

#### New Files Required

- `apps/admin/app/api/admin/tenants/[id]/priorities/[priorityId]/dependencies/route.ts`

#### API Response

```json
{
  "priority_id": "uuid",
  "priority_name": "High",
  "category_count": 7,
  "categories": [
    {
      "id": "uuid",
      "name": "Login Issues",
      "parent_name": "Technical Support"
    },
    { "id": "uuid", "name": "Payment Errors", "parent_name": "Billing" }
  ],
  "active_ticket_count": 45
}
```

#### Validation Criteria

- [ ] Returns accurate dependency counts
- [ ] Includes category names and hierarchies
- [ ] Shows active tickets affected

---

## PHASE 3: EDGE FUNCTION UPDATES (Priority: HIGH)

### Task 3.1: Enable Business Hours in SLA Calculation

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 4-6 hours  
**Dependencies:** Task 1.4

#### Description

Update `sla-management` function to use business hours from `business_settings` table for accurate SLA deadline calculation.

#### Affected Files

- `supabase/functions/sla-management/index.ts`

#### Code Changes Required

```typescript
// Updated calculateDeadline function
async function calculateDeadline(
  supabase: any,
  tenantSchema: string,
  createdAt: string,
  slaHours: number
): Promise<string> {
  // Fetch business settings
  const { data: settings } = await supabase
    .from(`${tenantSchema}.business_settings`)
    .select("*")
    .single();

  if (!settings) {
    // Fallback to simple calculation
    return new Date(
      new Date(createdAt).getTime() + slaHours * 60 * 60 * 1000
    ).toISOString();
  }

  const {
    working_days,
    working_hours_start,
    working_hours_end,
    timezone,
    holiday_dates,
  } = settings;

  // Calculate SLA deadline considering business hours
  let deadline = new Date(createdAt);
  let remainingHours = slaHours;

  while (remainingHours > 0) {
    deadline = addMinutes(deadline, 30); // Check in 30-min increments

    if (
      isBusinessTime(deadline, {
        workingDays: working_days,
        startTime: working_hours_start,
        endTime: working_hours_end,
        timezone,
        holidays: holiday_dates,
      })
    ) {
      remainingHours -= 0.5; // Deduct 30 mins
    }
  }

  return deadline.toISOString();
}

function isBusinessTime(date: Date, config: BusinessConfig): boolean {
  const { workingDays, startTime, endTime, timezone, holidays } = config;

  // Convert to tenant's timezone
  const localDate = toZonedTime(date, timezone);
  const dayOfWeek = localDate.getDay();
  const timeString = format(localDate, "HH:mm");

  // Check if it's a working day
  if (!workingDays.includes(dayOfWeek)) return false;

  // Check if it's a holiday
  const dateString = format(localDate, "yyyy-MM-dd");
  if (holidays.includes(dateString)) return false;

  // Check if within working hours
  if (timeString < startTime || timeString >= endTime) return false;

  return true;
}
```

#### Validation Criteria

- [ ] SLA calculated correctly with business hours
- [ ] Holidays excluded from calculation
- [ ] Weekend (based on tenant config) excluded
- [ ] Timezone correctly applied
- [ ] Fallback works when settings missing

---

### Task 3.2: Update Auto-Assignment for Category-Driven Routing

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 1.2

#### Description

Update `auto-assignment` function to use category's `default_team_id` for routing decisions.

#### Affected Files

- `supabase/functions/auto-assignment/index.ts`

#### Code Changes Required

```typescript
// Updated assignment logic
async function handleAssignment(supabase: any, ticketId: string) {
  // Get ticket with category
  const { data: ticket } = await supabase
    .from("tickets")
    .select(
      `
            id, team_id, assignee_id,
            category:ticket_categories(id, default_team_id)
        `
    )
    .eq("id", ticketId)
    .single();

  // Determine target team (priority: explicit > category default)
  const targetTeamId = ticket.team_id || ticket.category?.default_team_id;

  if (!targetTeamId) {
    return { success: false, error: "No team for assignment" };
  }

  // Get team settings for distribution method
  const { data: team } = await supabase
    .from("teams")
    .select("settings")
    .eq("id", targetTeamId)
    .single();

  const method = team?.settings?.distribution_method || "round_robin";

  // Continue with existing assignment logic using method...
}
```

#### Validation Criteria

- [ ] Category's default_team_id used when ticket has no team
- [ ] Explicit team_id takes precedence
- [ ] Team's distribution method respected
- [ ] Assignment logged in audit trail

---

### Task 3.3: Add SLA Breach Prediction

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 3.1

#### Description

Add function to predict SLA impact when priority is changed on an active ticket.

#### New Files Required

- `supabase/functions/sla-prediction/index.ts`

#### Function Interface

```typescript
interface SLAPredictionRequest {
  ticket_id: string;
  new_priority_id: string;
}

interface SLAPredictionResponse {
  current_deadline: string;
  new_deadline: string;
  time_change_hours: number;
  will_breach: boolean;
  breach_risk_level: "none" | "low" | "medium" | "high" | "immediate";
}
```

#### Validation Criteria

- [ ] Accurate prediction of new SLA deadline
- [ ] Correct breach risk assessment
- [ ] Works with business hours calculation

---

## PHASE 4: FRONTEND - ADMIN COMPONENTS (Priority: HIGH)

### Task 4.1: Update Create Category Modal

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 4-5 hours  
**Dependencies:** Task 2.1

#### Description

Add priority and team selectors to category creation modal. Show warning if priority has no SLA policy.

#### Affected Files

- `apps/admin/components/tenants/create-category-modal.tsx`

#### UI Changes Required

```tsx
// Add to CreateCategoryModal component

// New state
const [priorities, setPriorities] = useState<Priority[]>([]);
const [teams, setTeams] = useState<Team[]>([]);

// Updated schema
const createCategorySchema = z
  .object({
    name: z.string().min(2).max(100),
    description: z.string().optional(),
    parent_id: z.string().uuid().optional().nullable(),
    is_active: z.boolean().default(true),
    default_priority_id: z.string().uuid().optional().nullable(),
    default_team_id: z.string().uuid().optional().nullable(),
  })
  .refine(
    (data) => {
      // Required for subcategories
      return !data.parent_id || data.default_priority_id;
    },
    { message: "الأولوية مطلوبة للفئات الفرعية", path: ["default_priority_id"] }
  );

// New form fields (after parent_id field)
{
  form.watch("parent_id") && form.watch("parent_id") !== "none" && (
    <>
      <FormField
        control={form.control}
        name="default_priority_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              الأولوية الافتراضية <span className="text-destructive">*</span>
            </FormLabel>
            <Select
              onValueChange={field.onChange}
              defaultValue={field.value || ""}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الأولوية" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {priorities.map((priority) => (
                  <SelectItem key={priority.id} value={priority.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: priority.color }}
                      />
                      <span>{priority.name}</span>
                      <span className="text-muted-foreground text-xs">
                        ({priority.response_time_hours}h SLA)
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>
              سيتم تعيين هذه الأولوية تلقائياً للتذاكر الجديدة
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="default_team_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>الفريق الافتراضي</FormLabel>
            <Select
              onValueChange={field.onChange}
              defaultValue={field.value || ""}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الفريق (اختياري)" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="none">بدون فريق</SelectItem>
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id}>
                    {team.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>
              سيتم توجيه التذاكر تلقائياً لهذا الفريق
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
```

#### Validation Criteria

- [ ] Priority selector shown only for subcategories
- [ ] Priority required when creating subcategory
- [ ] Team selector is optional
- [ ] SLA hours displayed next to each priority
- [ ] Warning icon if priority has no SLA defined

---

### Task 4.2: Update Edit Category Modal

**Status:** `[ ] Not Started`  
**Priority:** P0 - Critical  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 4.1

#### Description

Add priority and team editing to category edit modal with dependency warnings.

#### Affected Files

- `apps/admin/components/tenants/edit-category-modal.tsx`

#### Additional Features

- Show "This category has X active tickets" warning
- Show SLA impact preview when changing priority
- Confirm dialog for breaking changes

#### Validation Criteria

- [ ] Priority and team can be edited
- [ ] Dependency warning shown
- [ ] Confirmation required for changes affecting active tickets

---

### Task 4.3: Update Priority Edit Modal with Dependencies

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Task 2.5

#### Description

Show dependency information when editing a priority (linked categories, affected tickets).

#### Affected Files

- `apps/admin/components/tenants/edit-priority-modal.tsx`

#### UI Changes Required

```tsx
// Add dependency display
const [dependencies, setDependencies] = useState<DependencyInfo | null>(null);

useEffect(() => {
  if (priority && open) {
    fetchDependencies(priority.id);
  }
}, [priority, open]);

// In the modal content
{
  dependencies && dependencies.category_count > 0 && (
    <Alert variant="warning" className="mb-4">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>تحذير: تغييرات ستؤثر على النظام</AlertTitle>
      <AlertDescription>
        <p>هذه الأولوية مستخدمة في:</p>
        <ul className="mt-2 list-disc list-inside text-sm">
          <li>{dependencies.category_count} فئة فرعية</li>
          <li>{dependencies.active_ticket_count} تذكرة نشطة</li>
        </ul>
        <p className="mt-2 text-xs">
          تغيير وقت SLA سيؤثر على التذاكر الجديدة فقط.
        </p>
      </AlertDescription>
    </Alert>
  );
}
```

#### Validation Criteria

- [ ] Dependencies fetched when modal opens
- [ ] Warning displayed for linked categories
- [ ] Active ticket count shown
- [ ] Clear explanation of impact

---

### Task 4.4: Create Business Settings Tab

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 6-8 hours  
**Dependencies:** Task 2.3

#### Description

Create new admin tab for managing business hours, holidays, and escalation settings.

#### New Files Required

- `apps/admin/components/tenants/tabs/business-settings-tab.tsx`

#### UI Components Required

- Working days selector (checkboxes for each day)
- Working hours range picker (start/end time)
- Timezone selector dropdown
- Holiday calendar with add/remove
- Escalation thresholds configuration
- Auto-escalation toggles

#### Validation Criteria

- [ ] All settings can be viewed and edited
- [ ] Changes saved successfully
- [ ] Time picker works correctly
- [ ] Holiday management intuitive
- [ ] Validation prevents invalid configurations

---

### Task 4.5: Create Ticket Settings Tab

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 4-5 hours  
**Dependencies:** Task 2.4

#### Description

Create admin tab for managing ticket behavior settings including priority mode.

#### New Files Required

- `apps/admin/components/tenants/tabs/ticket-behavior-tab.tsx`

#### UI Components Required

- Priority mode radio group (auto/semi_auto/manual)
- Role permission checkboxes
- UX toggle switches
- Customer portal options

#### Validation Criteria

- [ ] Priority mode clearly explained
- [ ] Role selection works
- [ ] Changes take effect immediately
- [ ] Descriptive tooltips/help text

---

### Task 4.6: Update Category Table Display

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 2-3 hours  
**Dependencies:** Task 1.1, Task 1.2

#### Description

Update category table to show default priority and team columns.

#### Affected Files

- `apps/admin/components/tenants/tabs/ticket-settings-tab.tsx`

#### Changes Required

- Add "Default Priority" column with color badge
- Add "Default Team" column
- Update category fetch to include related data

#### Validation Criteria

- [ ] Priority shown with color indicator
- [ ] Team name displayed
- [ ] "Not Set" shown for root categories
- [ ] Sorting works on new columns

---

## PHASE 5: FRONTEND - CUSTOMER PORTAL (Priority: MEDIUM)

### Task 5.1: Update Customer Ticket Creation Form

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 4-6 hours  
**Dependencies:** Task 2.2, Task 2.4

#### Description

Update customer ticket form to respect priority mode settings and auto-populate priority from category.

#### Affected Files

- `apps/admin/app/(customer)/my-tickets/new/page.tsx`

#### Changes Required

```tsx
// Fetch ticket settings
const [ticketSettings, setTicketSettings] = useState<TicketSettings | null>(
  null
);

useEffect(() => {
  const loadSettings = async () => {
    const res = await fetch("/api/customer/ticket-settings");
    const data = await res.json();
    setTicketSettings(data);
  };
  loadSettings();
}, []);

// When category changes, update priority if auto mode
const handleCategoryChange = async (categoryId: string) => {
  setFormData({ ...formData, category_id: categoryId });

  if (
    ticketSettings?.priority_mode === "auto" ||
    ticketSettings?.priority_mode === "semi_auto"
  ) {
    // Fetch category's default priority
    const category = categories.find((c) => c.id === categoryId);
    if (category?.default_priority_id) {
      setFormData((prev) => ({
        ...prev,
        priority_id: category.default_priority_id,
      }));
    }
  }
};

// Render priority section based on settings
{
  ticketSettings?.priority_mode === "manual" ||
  ticketSettings?.allow_customer_priority_selection ? (
    // Show priority radio buttons (existing code)
    <div className="space-y-2">
      <Label>الأولوية</Label>
      <div className="flex gap-4">
        {priorities.map((priority) => (
          <label key={priority.id} className="flex items-center gap-2">
            <input
              type="radio"
              name="priority"
              value={priority.id}
              checked={formData.priority_id === priority.id}
              onChange={(e) =>
                setFormData({ ...formData, priority_id: e.target.value })
              }
              disabled={ticketSettings?.priority_mode === "auto"}
            />
            <span>{priority.name}</span>
          </label>
        ))}
      </div>
    </div>
  ) : ticketSettings?.priority_mode === "semi_auto" ? (
    // Show suggested priority with explanation
    <div className="rounded-lg border bg-muted/50 p-3">
      <p className="text-sm text-muted-foreground">
        الأولوية المقترحة بناءً على نوع المشكلة:
      </p>
      <Badge className="mt-2">
        {priorities.find((p) => p.id === formData.priority_id)?.name}
      </Badge>
    </div>
  ) : null; /* Auto mode: priority hidden */
}
```

#### Validation Criteria

- [ ] Auto mode: priority hidden from customer
- [ ] Semi-auto mode: priority shown as suggestion
- [ ] Manual mode: priority selection required
- [ ] Category selection updates suggested priority
- [ ] Form submits correctly in all modes

---

### Task 5.2: Add SLA Preview to Ticket Creation

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 2-3 hours  
**Dependencies:** Task 5.1

#### Description

Show estimated resolution time based on selected category/priority before ticket submission.

#### Changes Required

```tsx
// Show SLA preview when category is selected
{
  formData.category_id && ticketSettings?.show_sla_preview && (
    <Card className="mt-4 bg-muted/30">
      <CardContent className="p-4">
        <h4 className="font-medium mb-2">الوقت المتوقع للرد</h4>
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span>
            خلال {getPriorityResponseTime(formData.priority_id)} ساعة عمل
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
```

#### Validation Criteria

- [ ] SLA preview shown when enabled
- [ ] Time displayed in user-friendly format
- [ ] Updates when category/priority changes

---

## PHASE 6: TEMPLATE UPDATES (Priority: MEDIUM)

### Task 6.1: Update Template Schema Creation Function

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 3-4 hours  
**Dependencies:** Phase 1 (all tasks)

#### Description

Update the `create_template_schema` function to include all new tables and columns.

#### Affected Files

- `supabase/migrations/20241216140000_recreate_templates_from_nojomarwa.sql`

#### Changes Required

1. Add `default_priority_id` and `default_team_id` to ticket_categories
2. Add `resolution_time_hours` to ticket_priorities
3. Add `business_settings` table creation
4. Add `ticket_settings` table creation
5. Update seed data to include category-priority mappings

#### Validation Criteria

- [ ] New tenant provisioning includes all tables
- [ ] Default data populated correctly
- [ ] Categories have priority mappings in seed data

---

### Task 6.2: Update AI Schema Reference

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 1 hour  
**Dependencies:** Phase 1 (all tasks)

#### Description

Update the AI reference documentation to reflect new schema.

#### Affected Files

- `supabase/AI_SCHEMA_REFERENCE.sql`

#### Validation Criteria

- [ ] New columns documented
- [ ] New tables documented
- [ ] Relationships explained

---

## PHASE 7: TESTING & VALIDATION (Priority: HIGH)

### Task 7.1: Create Migration Test Script

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 2-3 hours  
**Dependencies:** Phase 1

#### Description

Create a test script to validate migrations on a test tenant.

#### New Files Required

- `scripts/test-ticketing-migration.ts`

---

### Task 7.2: Create API Integration Tests

**Status:** `[ ] Not Started`  
**Priority:** P1 - High  
**Estimated Effort:** 4-6 hours  
**Dependencies:** Phase 2

#### Description

Create integration tests for new API endpoints.

#### New Files Required

- `apps/admin/__tests__/api/category-priority-mapping.test.ts`
- `apps/admin/__tests__/api/ticket-creation-modes.test.ts`
- `apps/admin/__tests__/api/business-settings.test.ts`

---

### Task 7.3: Create E2E Tests

**Status:** `[ ] Not Started`  
**Priority:** P2 - Medium  
**Estimated Effort:** 6-8 hours  
**Dependencies:** Phase 4, Phase 5

#### Description

Create end-to-end tests for the complete ticketing workflow.

---

## Summary Matrix

| Phase               | Tasks        | Priority | Estimated Total Effort |
| ------------------- | ------------ | -------- | ---------------------- |
| 1. Database Schema  | 5 tasks      | CRITICAL | 9-12 hours             |
| 2. Backend APIs     | 5 tasks      | HIGH     | 14-20 hours            |
| 3. Edge Functions   | 3 tasks      | HIGH     | 10-14 hours            |
| 4. Admin Components | 6 tasks      | HIGH     | 22-29 hours            |
| 5. Customer Portal  | 2 tasks      | MEDIUM   | 6-9 hours              |
| 6. Templates        | 2 tasks      | MEDIUM   | 4-5 hours              |
| 7. Testing          | 3 tasks      | HIGH     | 12-17 hours            |
| **TOTAL**           | **26 tasks** | -        | **77-106 hours**       |

---

## Recommended Implementation Order

### Sprint 1 (Week 1-2): Foundation

1. Task 1.1: Add default_priority_id to categories
2. Task 1.2: Add default_team_id to categories
3. Task 1.3: Add resolution_time_hours to priorities
4. Task 2.1: Update Category Creation API
5. Task 4.1: Update Create Category Modal
6. Task 4.2: Update Edit Category Modal

### Sprint 2 (Week 3-4): Core Logic

1. Task 1.4: Create Business Settings Table
2. Task 1.5: Create Ticket Settings Table
3. Task 2.2: Update Ticket Creation API
4. Task 2.3: Create Business Settings API
5. Task 2.4: Create Ticket Settings API
6. Task 3.1: Enable Business Hours in SLA

### Sprint 3 (Week 5-6): UX & Polish

1. Task 3.2: Update Auto-Assignment
2. Task 4.3: Priority Dependencies Display
3. Task 4.4: Business Settings Tab
4. Task 4.5: Ticket Settings Tab
5. Task 5.1: Customer Ticket Form
6. Task 5.2: SLA Preview

### Sprint 4 (Week 7): Templates & Testing

1. Task 6.1: Update Templates
2. Task 6.2: Update AI Reference
3. Task 7.1-7.3: Testing

---

## Appendix: Current File Inventory

### Files to Modify

| File                                                         | Changes                  |
| ------------------------------------------------------------ | ------------------------ |
| `apps/admin/components/tenants/create-category-modal.tsx`    | Add priority/team fields |
| `apps/admin/components/tenants/edit-category-modal.tsx`      | Add priority/team fields |
| `apps/admin/components/tenants/create-priority-modal.tsx`    | Add resolution_time      |
| `apps/admin/components/tenants/edit-priority-modal.tsx`      | Add dependencies display |
| `apps/admin/components/tenants/tabs/ticket-settings-tab.tsx` | Add columns              |
| `apps/admin/app/api/admin/tenants/[id]/categories/route.ts`  | Update validation        |
| `apps/admin/app/api/tickets/route.ts`                        | Add priority mode logic  |
| `apps/admin/app/api/customer/tickets/route.ts`               | Add priority mode logic  |
| `apps/admin/app/(customer)/my-tickets/new/page.tsx`          | Update form              |
| `supabase/functions/sla-management/index.ts`                 | Enable business hours    |
| `supabase/functions/auto-assignment/index.ts`                | Use category team        |
| `supabase/AI_SCHEMA_REFERENCE.sql`                           | Document changes         |

### Files to Create

| File                                                                          | Purpose               |
| ----------------------------------------------------------------------------- | --------------------- |
| `supabase/migrations/YYYYMMDD_enterprise_ticketing.sql`                       | Schema changes        |
| `apps/admin/app/api/admin/tenants/[id]/business-settings/route.ts`            | Business settings API |
| `apps/admin/app/api/admin/tenants/[id]/ticket-settings/route.ts`              | Ticket settings API   |
| `apps/admin/app/api/admin/tenants/[id]/priorities/[id]/dependencies/route.ts` | Dependencies API      |
| `apps/admin/components/tenants/tabs/business-settings-tab.tsx`                | Business settings UI  |
| `apps/admin/components/tenants/tabs/ticket-behavior-tab.tsx`                  | Ticket settings UI    |
| `supabase/functions/sla-prediction/index.ts`                                  | SLA prediction        |

---

**Document End**
