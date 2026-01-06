# AS-IS Architecture Report: Team Management, Assignment & Escalation Logic

**Document Type:** Enterprise Systems Audit & Discovery Report  
**Created:** December 19, 2025 **Prepared By:** Senior System Architect & Enterprise Workflow Analyst  
**Purpose:** Document the CURRENT operational reality of team management, assignment, and escalation logic before redesign  
**Scope:** HSA-1 Ticketing System (Multi-Tenant SaaS)

---

## Executive Summary

This report documents the **AS-IS state** of the Team Management, Assignment, and Escalation subsystems within the HSA ticketing platform. The analysis reveals a **functionally operational but architecturally constrained** system with several implicit assumptions that limit flexibility for cross-team workflows, multi-level escalation, and shared management structures.

### Key Architectural Findings

| Finding | Current State | Constraint Level |
|:--------|:---------------|:-----------------|
| **Team-User Relationship** | One-to-Many (Team → Users) via `users.team_id` FK | **Hard Constraint** (enforced by FK) |
| **Manager-Team Relationship** | Not enforced at database level; UI-only validation | **Soft Constraint** (UI enforced only) |
| **Cross-Team Assignment** | Not supported | **Logic Constraint** (agent selection is team-scoped) |
| **Escalation Targets** | SLA-driven, config-based; no explicit manager escalation path | **Configuration-driven** |
| **Multi-Team Management** | Not possible (no manager_id in teams table) | **Schema Constraint** |

---

## 1. Team Structure & Ownership

### 1.1 Entity Model

#### **Teams Table** (`tenant_{name}.teams`)

```sql
CREATE TABLE tenant_{name}.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  description text,
  settings jsonb NOT NULL DEFAULT '{
    "auto_assign": true, 
    "distribution_method": "round_robin", 
    "max_tickets_per_agent": 20
  }'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)
```

**Critical Observation:**  
❌ **No `manager_id` column** exists in the `teams` table at the database level (verified in template schema creation function - line 48 of `20241216140000_recreate_templates_from_nojomarwa.sql`).  
❌ **No foreign key relationship** between teams and managers.

#### **Users Table** (`tenant_{name}.users`)

```sql
CREATE TABLE tenant_{name}.users (
  id uuid PRIMARY KEY,
  auth_user_id uuid NOT NULL,
  email character varying NOT NULL,
  full_name character varying,
  role character varying NOT NULL DEFAULT 'customer' 
    CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
  team_id uuid,  -- Foreign Key to teams(id)
  is_active boolean NOT NULL DEFAULT true,
  notification_preferences jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  ...
  CONSTRAINT users_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id)
)
```

**Relationship:**  
- **Users → Team:** Many-to-One via `users.team_id`
- **One user can belong to ONLY ONE team** (enforced by FK constraint)
- **Users with role `support_manager`** are considered managers, but this is NOT linked to a specific team at schema level

### 1.2 Manager Assignment (Current Implementation)

#### How Managers Are Currently Assigned to Teams

Based on code analysis:

1. **UI Layer** (`create-team-modal.tsx`):
   ```typescript
   const formSchema = z.object({
     name: z.string().min(2),
     description: z.string().optional(),
     manager_id: z.string().uuid("يجب اختيار مدير الفريق"),  // REQUIRED
     distribution_method: z.enum(["round_robin", "load_balanced", "manual"]),
     ...
   })
   ```
   - The UI **requires** a `manager_id` to create a team
   - Manager selection is filtered by `role: 'support_manager'`

2. **API Layer** (`/api/admin/tenants/[id]/teams - POST`):
   ```typescript
   const createTeamSchema = z.object({
     name: z.string().min(2).max(255),
     description: z.string().optional(),
     settings: z.record(z.any()).optional(),
     is_active: z.boolean().optional(),
   })
   ```
   - ❌ **API does NOT validate or accept `manager_id`**
   - The `manager_id` submitted from UI is **not stored**

3. **Database Layer:**
   - No `manager_id` field in teams table structure
   - No RPC function that accepts manager_id during team creation

#### **Conclusion: Manager-Team Relationship is NOT Enforced**

> [!CAUTION]
> **Critical Gap Identified:**  
> The UI collects and validates a `manager_id` during team creation, but this value is **never persisted** to the database. The system currently has **no way to determine which manager is responsible for which team** at the data layer.

**Current Implications:**
- Managers are identified solely by their `role = 'support_manager'`
- There is **no manager-team binding** at the database level
- Escalation and notifications likely target **all managers globally**, not team-specific managers

### 1.3 Can a Team Have Multiple Managers?

**Answer: NO** (if manager_id were stored, it would be a single UUID)  
**Current Reality: N/A** (manager_id is not stored at all)

### 1.4 Can a Manager Manage Multiple Teams?

**Answer: UNDEFINED** (no persistent relationship exists)  
**If Implemented: YES** (a user with `role=support_manager` could theoretically be assigned to multiple teams if a junction table or team array field were added)

---

## 2. Assignment Logic (Current State)

### 2.1 Ticket Assignment Flow

```
Customer Creates Ticket
  │
  ├─► Set ticket.category_id (required)
  │
  ├─► System looks up category.default_team_id
  │     │
  │     ├─► If found: ticket.team_id = category.default_team_id
  │     └─► If not found: ticket.team_id = NULL
  │
  ├─► Check ticket_settings.auto_assign_on_create
  │     │
  │     ├─► If true: Invoke auto-assignment Edge Function
  │     │     │
  │     │     ├─► Find team_id (from ticket or category)
  │     │     │
  │     │     ├─► Query active agents WHERE team_id = ticket.team_id
  │     │     │     AND role IN ('support_agent', 'support_manager')
  │     │     │     AND current_tickets < max_tickets
  │     │     │
  │     │     ├─► Apply distribution_method:
  │     │     │     • round_robin → Pick least recently assigned
  │     │     │     • load_balanced → Pick agent with fewest tickets
  │     │     │     • skill_based → Match category with specialization
  │     │     │
  │     │     ├─► Update ticket:
  │     │     │     assignee_id = selected_agent.id
  │     │     │     team_id = selected_agent.team_id
  │     │     │     status = 'in_progress'
  │     │     │
  │     │     └─► Send notification: ticket_assigned
  │     │
  │     └─► If false: Ticket remains unassigned (manual assignment required)
  │
  └─► Ticket enters queue
```

### 2.2 Team Assignment (Ticket → Team)

**Method 1: Category-Based Routing** (Primary)

```typescript
// From auto-assignment/index.ts (lines 196-209)
let targetTeamId = team_id || ticket.team_id

// If no team specified, try to get from category's default_team_id
if (!targetTeamId && ticket.category?.default_team_id) {
  targetTeamId = ticket.category.default_team_id
  console.log(`Using category default_team_id: ${targetTeamId}`)
  
  // Update ticket with the category's default team
  await supabaseAdmin
    .from('tickets')
    .update({ team_id: targetTeamId })
    .eq('id', ticket_id)
}
```

**Data Source:**  
- `ticket_categories.default_team_id` (FK to `teams.id`)
- Set during subcategory configuration in admin UI

**Method 2: Manual Assignment**
- Ticket can be manually assigned to a team via admin/manager UI

### 2.3 Agent Assignment (Ticket → Agent)

**Precondition:** Ticket must have a `team_id` (either from category or manual assignment)

**Agent Selection Logic** (`auto-assignment/index.ts`):

```typescript
// Filter agents by target team (lines 211-219)
let agentsQuery = supabaseAdmin
  .from('users')
  .select('id, name, role, status, team_id, settings, last_login')
  .eq('status', 'active')
  .in('role', ['support_agent', 'support_manager'])  // Managers can be assigned too

if (targetTeamId) {
  agentsQuery = agentsQuery.eq('team_id', targetTeamId)  // ⚠️ TEAM SCOPED
}
```

**Distribution Methods:**

| Method | Algorithm | Implementation |
|:-------|:----------|:---------------|
| **round_robin** | Select agent assigned least recently | Compares `settings.last_assigned` timestamp |
| **load_balanced** | Select agent with fewest active tickets | Compares `current_tickets` count |
| **skill_based** | Match agent specialization with ticket category | Filters by `settings.specialization[]` array |
| **manual** | Admin selects specific agent | `preferred_assignee_id` parameter |

**Capacity Check:**
```typescript
const availableAgentsFiltered = agents.filter(agent => 
  agent.current_tickets < agent.max_tickets
)
```
- Default `max_tickets_per_agent`: 20 (from team settings)
- If all agents at capacity → Error: "All agents at capacity"

### 2.4 Hard Constraints Preventing Cross-Team Assignment

> [!IMPORTANT]
> **Cross-Team Assignment is BLOCKED by Design**

1. **Agent Pool Scoping** (Line 218):
   ```typescript
   if (targetTeamId) {
     agentsQuery = agentsQuery.eq('team_id', targetTeamId)  // HARD FILTER
   }
   ```
   - Agents are **only selected from the ticket's assigned team**
   - No mechanism to search agents across multiple teams

2. **Team-ID Enforcement** (Lines 350-351):
   ```typescript
   assignee_id: selectedAgent.id,
   team_id: selectedAgent.team_id,  // Forced to agent's team
   ```
   - When an agent is assigned, the ticket's `team_id` is **overwritten** with the agent's `team_id`
   - This ensures ticket and agent are always in the same team

3. **Schema Constraint:**
   - `users.team_id` is a **single UUID**, not an array
   - An agent **cannot be a member of multiple teams**

---

## 3. Escalation Logic (Current State)

### 3.1 Escalation Mechanism Overview

The system implements **SLA-driven automatic escalation** with configurable thresholds. There is **NO explicit manager escalation path** in the workflow.

### 3.2 Escalation Configuration

**Source:** `business_settings.escalation_thresholds`

```sql
escalation_thresholds JSONB NOT NULL DEFAULT '{
  "warning_percent": 50,
  "critical_percent": 80,
  "auto_escalate_percent": 100
}'::jsonb
```

**Additional Settings:**
```sql
auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
escalate_to_manager BOOLEAN NOT NULL DEFAULT true,  -- ⚠️ See note below
escalate_notify_requester BOOLEAN NOT NULL DEFAULT false
```

> [!WARNING]
> **Misleading Configuration Field:**  
> The `escalate_to_manager` boolean flag exists in `business_settings`, but there is **NO CODE that uses this field** to actually route tickets to a manager. The flag appears to be **non-functional** or **reserved for future use**.

### 3.3 Escalation Triggers

**Trigger Source:** `sla-management` Edge Function (`check_breaches` action)

```typescript
// From sla-management/index.ts (lines 378-394)
const percentElapsed = (elapsedMinutes / totalSlaMinutes) * 100
let status = 'on_track'
let escalationLevel = 0

if (percentElapsed >= 100 || timeRemaining < 0) {
  status = 'breached'
  escalationLevel = Math.floor(Math.abs(timeRemaining) / 60) + 1  // Severity level
  resolutionBreachedTickets.push(ticket)
} else if (percentElapsed >= thresholds.critical_percent) {  // Default: 80%
  status = 'critical'
  resolutionCriticalTickets.push(ticket)
} else if (percentElapsed >= thresholds.warning_percent) {    // Default: 50%
  status = 'warning'
  resolutionWarningTickets.push(ticket)
}
```

**Escalation Levels:**
- **Warning:** 50% of SLA time elapsed → Amber notification
- **Critical:** 80% of SLA time elapsed → Red notification
- **Breached:** 100% SLA exceeded → Auto-escalation + notification
- **Escalation Level Number:** `floor(hours_overdue) + 1` (e.g., 2 hours overdue = level 3)

### 3.4 Escalation Actions

#### What Happens When a Ticket Escalates?

1. **Ticket Fields Updated:**
   ```sql
   tickets.is_escalated = true
   tickets.escalation_type = 'auto'  -- or 'manual'
   tickets.escalation_reason = 'SLA breach'  -- text description
   tickets.escalated_at = NOW()
   ```

2. **Notifications Sent:**
   ```typescript
   // sla-management/index.ts (lines 455-474)
   await supabase.functions.invoke('notifications', {
     body: {
       type: 'resolution_sla_breach',
       tickets: resolutionBreachedTickets.map(t => ({
         id: t.id,
         title: t.title,
         assignee_email: t.assignee?.email,  // Notify assigned agent
         customer_email: t.customer?.email,  // Optionally notify customer
         priority: t.priority?.name,
         breach_type: 'resolution',
         breach_time: now
       }))
     }
   })
   ```

3. **No Reassignment Occurs:**
   - The ticket remains assigned to the **same agent and team**
   - There is **no automatic reassignment to a manager** or escalation team
   - The `escalate_to_manager` flag in business_settings is **not used**

### 3.5 Escalation from Agent → Manager

**Manual Escalation:**
- Agents can manually mark a ticket as escalated (UI action)
- Sets `escalation_type = 'manual'`

**No Automated Manager Routing:**
- ❌ No RPC function to "escalate ticket to manager"
- ❌ No logic to determine "who is this ticket's manager"
- ❌ No workflow to reassign escalated tickets

> [!CAUTION]
> **Critical Finding:**  
> The system has **escalation flags and thresholds** but **NO escalation routing logic**. Escalation is purely **notificational** (alerts are sent), not **operational** (tickets are not reassigned or routed to managers).

### 3.6 Cross-Team Escalation

**Answer: NOT SUPPORTED**  
- Since there is no manager-team relationship and no escalation routing logic, cross-team escalation is undefined
- Escalated tickets remain in their original team

---

## 4. Notification & Visibility

### 4.1 Notification Triggers

**Event-Driven Notifications** (managed by `notifications` Edge Function):

| Event Type | Trigger | Recipients |
|:-----------|:--------|:-----------|
| `ticket_created` | New ticket inserted | Team members (agents + managers in ticket's team) |
| `ticket_assigned` | Ticket assigned to agent | Assigned agent only |
| `ticket_updated` | Ticket status/priority changed | Assigned agent + customer |
| `message_received` | New message added | Agent (if from customer), customer (if from agent) |
| `sla_warning` | 50% SLA elapsed | Affected agents + ALL managers globally (⚠️) |
| `sla_breach` | 100% SLA exceeded | Affected agents + ALL managers globally (⚠️) |
| `response_sla_breach` | Response deadline missed | Assigned agent + ALL managers globally (⚠️) |
| `resolution_sla_breach` | Resolution deadline missed | Assigned agent + customer (optional) + ALL managers globally (⚠️) |

**Notification Recipients Logic (from `notifications/index.ts`):**

```typescript
// ticket_created - Team-scoped (lines 98-107)
if (type === 'ticket_created' && !recipients.length) {
  const { data: teamMembers } = await supabaseAdmin
    .from('users')
    .select('id, email, settings')
    .eq('team_id', ticket.team?.id)  // ✅ Team-scoped
    .eq('status', 'active')
    .in('role', ['support_agent', 'support_manager'])
  targetRecipients = teamMembers?.map(member => member.id) || []
}

// sla_breach / sla_warning - Global (lines 161-194)
case 'sla_breach':
case 'sla_warning':
  // ... affected agents added ...
  // Add all managers
  const { data: managers } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('role', 'support_manager')  // ❌ NO team filter - ALL managers
    .eq('status', 'active')
  if (managers) {
    managers.forEach(manager => affectedUserIds.add(manager.id))
  }
  targetRecipients = Array.from(affectedUserIds)
  break
```

### 4.2 Notification Scoping: Team vs. Global

> [!WARNING]
> **Confirmed Finding:**  
> **SLA breach and warning notifications are sent to ALL managers globally**, regardless of which team the ticket belongs to. This creates notification noise for managers not responsible for the affected tickets.

**User Notification Preferences** (`users.notification_preferences`):

```json
{
  "sms": false,
  "push": true,
  "email": true,
  "in_app": true,
  "events": {
    "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
    "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
    "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
    "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true},
    "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true},
    "message_received": {"sms": false, "push": true, "email": true, "in_app": true}
  }
}
```

### 4.3 Visibility Rules

#### Can Managers See Tickets from Other Teams?

**Database Schema:** No row-level security (RLS) policies were analyzed for this report. Visibility is likely controlled by:
- Application-level filtering in API routes
- Role-based access control (RBAC)

**Likely Behavior:**
- `system_admin`: Can see all tickets (global access)
- `support_manager`: Can see all tickets (global access) OR team-scoped (depends on RPC implementation)
- `support_agent`: Can only see tickets assigned to them or their team

#### Can Agents Interact with Tickets Outside Their Team?

**From auto-assignment logic:**  
Agents are filtered by `team_id` when selecting available agents. This implies:
- Agents **should not be assigned** to tickets outside their team
- However, nothing prevents a `support_manager` or `system_admin` from **manually reassigning** a ticket to an agent in a different team

---

## 5. Configuration & Customization Points

### 5.1 Team-Level Configuration

**Stored in:** `teams.settings` (JSONB)

| Setting | Type | Default | Description |
|:--------|:-----|:--------|:------------|
| `auto_assign` | boolean | `true` | Enable automatic agent assignment |
| `distribution_method` | enum | `"round_robin"` | Algorithm for agent selection |
| `max_tickets_per_agent` | integer | `20` | Capacity limit per agent |

**Customization:** Configurable via admin UI (`team-management-tab.tsx`)

### 5.2 Business-Level Configuration

**Stored in:** `business_settings` (singleton table)

| Setting | Type | Default | Impact |
|:--------|:-----|:--------|:-------|
| `escalation_thresholds.warning_percent` | integer | `50` | SLA warning threshold |
| `escalation_thresholds.critical_percent` | integer | `80` | SLA critical threshold |
| `escalation_thresholds.auto_escalate_percent` | integer | `100` | SLA auto-escalation trigger |
| `auto_escalate_enabled` | boolean | `true` | Enable automatic escalation |
| `escalate_to_manager` | boolean | `true` | ⚠️ **Non-functional flag** |
| `escalate_notify_requester` | boolean | `false` | Notify customer on escalation |
| `working_days` | integer[] | `[0,1,2,3,4]` | Working days (Sun-Thu) |
| `working_hours_start/end` | time | `08:00 - 17:00` | Business hours |
| `holiday_dates` | date[] | `[]` | Excluded dates |

**Customization:** Configurable via admin UI (`/manager-sla-settings`)

### 5.3 Hard-Coded Behaviors

| Behavior | Location | Flexibility |
|:---------|:---------|:------------|
| Agent selection is team-scoped | `auto-assignment/index.ts:218` | Hard-coded (requires code change) |
| Ticket inherits agent's team_id on assignment | `auto-assignment/index.ts:351` | Hard-coded |
| Escalation does not reassign tickets | `sla-management/index.ts` | Hard-coded (no reassignment logic exists) |
| SLA notifications sent to all managers | `notifications/index.ts:182-191` | Hard-coded (no team filter) |
| Notification types are predefined | `notifications/index.ts` | Enum-based (extensible but requires migration) |

### 5.4 Role-Driven Behaviors

| Role | Permissions |
|:-----|:------------|
| `system_admin` | Full access to all tenants, teams, users, tickets |
| `support_manager` | Manage teams, approve SLA extensions, view all tickets (team-scoped?) |
| `support_agent` | Handle assigned tickets, request SLA extensions |
| `customer` | Create tickets, view own tickets |

**Role Enforcement:** Checked in API middleware (`with-schema-context.ts`)

---

## 6. Data & Dependency Mapping

### 6.1 Database Tables (Team-Related)

```
┌─────────────────┐         ┌─────────────────┐
│     teams       │◄────┐   │  ticket_        │
│                 │     │   │  categories     │
│ • id (PK)       │     │   │                 │
│ • name          │     │   │ • default_team_ │
│ • settings      │     │   │   id (FK)       │
│ • is_active     │     │   └─────────────────┘
└─────────────────┘     │
         ▲              │
         │              │
         │ team_id (FK) │
         │              │
┌─────────────────┐     │   ┌─────────────────┐
│     users       │─────┘   │    tickets      │
│                 │         │                 │
│ • id (PK)       │◄────────┤ • assignee_id   │
│ • role          │         │ • team_id (FK)  │
│ • team_id (FK)  │─────┐   │ • category_id   │
│ • notification_ │     │   │ • is_escalated  │
│   preferences   │     │   └─────────────────┘
└─────────────────┘     │
                        │
                        │
                        │   ┌─────────────────┐
                        └──►│ notifications   │
                            │                 │
                            │ • user_id (FK)  │
                            │ • type          │
                            │ • data (jsonb)  │
                            └─────────────────┘
```

### 6.2 Edge Functions

| Function | Purpose | Dependencies |
|:---------|:--------|:-------------|
| `auto-assignment` | Assign tickets to agents | `tickets`, `users`, `teams`, `ticket_categories` |
| `sla-management` | Calculate SLA deadlines, check breaches | `tickets`, `ticket_priorities`, `business_settings` |
| `notifications` | Send event-driven notifications | `users.notification_preferences`, external services (email, SMS) |

### 6.3 API Routes

| Route | Method | RPC Function | Purpose |
|:------|:-------|:-------------|:--------|
| `/api/admin/tenants/[id]/teams` | GET | `admin_get_tenant_teams` | List teams |
| `/api/admin/tenants/[id]/teams` | POST | `admin_create_tenant_team` | Create team |
| `/api/admin/tenants/[id]/teams/[teamId]` | GET | `admin_get_tenant_team_by_id` | Get team details |
| `/api/admin/tenants/[id]/teams/[teamId]` | PATCH | `admin_update_tenant_team` | Update team |
| `/api/admin/tenants/[id]/teams/[teamId]` | DELETE | `admin_delete_tenant_team` | Delete team |
| `/api/admin/tenants/[id]/teams/[teamId]/members` | GET | `admin_get_tenant_users` + filter | List team members |
| `/api/admin/tenants/[id]/teams/[teamId]/members` | POST | `admin_update_tenant_user` | Add members |
| `/api/admin/tenants/[id]/teams/[teamId]/members` | DELETE | `admin_update_tenant_user` | Remove member |

### 6.4 Frontend Assumptions

**Component:** `create-team-modal.tsx`

```typescript
// Assumes manager_id will be stored (but it's not)
const formSchema = z.object({
  manager_id: z.string().uuid("يجب اختيار مدير الفريق"),  // REQUIRED
})

// Filters users by role='support_manager'
const response = await fetch(`/api/admin/tenants/${tenant.id}/users?role=support_manager`)
```

**Tight Coupling:**
- UI assumes `manager_id` is required and meaningful
- Backend does not persist `manager_id`
- This creates a **disconnect between UI expectations and backend reality**

---

## 7. Implicit Assumptions & Constraints

### 7.1 Identified Assumptions

| Assumption | Enforced? | Impact if Violated |
|:-----------|:----------|:-------------------|
| **One agent belongs to one team** | ✅ Yes (FK constraint) | Agents cannot collaborate across teams |
| **One ticket is handled by one team** | ✅ Partially (enforced by logic) | No shared ownership or cross-team workflows |
| **Managers are global, not team-specific** | ❌ Not enforced | Manager-team relationship is undefined |
| **Escalation is notificational, not operational** | ❌ Not documented | Escalated tickets don't get reassigned |
| **Auto-assignment requires a team** | ✅ Yes (code logic) | Tickets without team_id cannot be auto-assigned |
| **SLA thresholds are tenant-wide** | ✅ Yes (business_settings singleton) | All teams share the same escalation thresholds |
| **SLA notifications are global to all managers** | ✅ Yes (verified in code) | All managers receive all SLA alerts across all teams |

### 7.2 Constraints NOT Explicitly Enforced but Relied Upon

1. **Manager Selection During Team Creation:**
   - UI validates and requires `manager_id`
   - API does not validate or store `manager_id`
   - **Gap:** Manager assignment is incomplete

2. **Escalate-to-Manager Flag:**
   - `business_settings.escalate_to_manager` exists
   - No code references this flag for routing decisions
   - **Gap:** Feature appears to be a placeholder

3. **Team Isolation:**
   - Code assumes tickets are isolated within teams
   - No explicit RLS policies were reviewed
   - **Gap:** Cross-team visibility rules are unclear

### 7.3 Ambiguous Areas Requiring Clarification

> [!NOTE]
> **Questions for Stakeholders:**

1. **Manager-Team Relationship:**
   - Should managers be explicitly assigned to specific teams?
   - Should a manager be able to manage multiple teams?
   - Should a team have multiple managers (e.g., primary, backup)?

2. **Escalation Behavior:**
   - When a ticket escalates, should it be automatically reassigned to a manager?
   - Should escalated tickets be visible in a separate queue?
   - Should escalation be team-scoped or global?

3. **Cross-Team Workflows:**
   - Should agents from Team A assist with tickets originally assigned to Team B?
   - Should shared managers oversee multiple teams?
   - Should tickets be transferable between teams?

4. **Notification Scoping:**
   - Should SLA breach notifications go to all managers or only the ticket's team manager?
   - Should extension requests be approved by the ticket's team manager or any manager?

---

## 8. Critical Gaps Summary

### 8.1 Schema-Level Gaps

| Gap | Impact | Severity |
|:----|:-------|:---------|
| No `manager_id` in teams table | Cannot associate managers with teams | **CRITICAL** |
| Single `team_id` per user | Cannot support cross-team collaboration | **HIGH** |
| No team-scoped manager notifications | All managers receive all SLA alerts | **MEDIUM** |

### 8.2 Logic-Level Gaps

| Gap | Impact | Severity |
|:----|:-------|:---------|
| No escalation routing logic | Escalated tickets not reassigned | **CRITICAL** |
| `escalate_to_manager` flag unused | Misleading configuration option | **MEDIUM** |
| Hard-coded team scoping in auto-assignment | Cannot implement flexible routing | **HIGH** |

### 8.3 UI-Backend Disconnects

| Issue | Description | Severity |
|:------|:------------|:---------|
| Manager ID collection | UI collects but backend ignores | **CRITICAL** |
| Team creation UX | Implies manager assignment that doesn't persist | **HIGH** |

---

## 9. Workflow Diagrams

### 9.1 Ticket Creation & Assignment

```
Customer Creates Ticket
  │
  ├─► Set ticket.category_id (required)
  │
  ├─► System looks up category.default_team_id
  │     │
  │     ├─► If found: ticket.team_id = category.default_team_id
  │     └─► If not found: ticket.team_id = NULL
  │
  ├─► Check ticket_settings.auto_assign_on_create
  │     │
  │     ├─► If true: Invoke auto-assignment Edge Function
  │     │     │
  │     │     ├─► Find team_id (from ticket or category)
  │     │     │
  │     │     ├─► Query active agents WHERE team_id = ticket.team_id
  │     │     │     AND role IN ('support_agent', 'support_manager')
  │     │     │     AND current_tickets < max_tickets
  │     │     │
  │     │     ├─► Apply distribution_method:
  │     │     │     • round_robin → Pick least recently assigned
  │     │     │     • load_balanced → Pick agent with fewest tickets
  │     │     │     • skill_based → Match category with specialization
  │     │     │
  │     │     ├─► Update ticket:
  │     │     │     assignee_id = selected_agent.id
  │     │     │     team_id = selected_agent.team_id
  │     │     │     status = 'in_progress'
  │     │     │
  │     │     └─► Send notification: ticket_assigned (to agent only)
  │     │
  │     └─► If false: Ticket remains unassigned (manual assignment required)
  │
  └─► Ticket enters queue
```

### 9.2 SLA Escalation Workflow

```
Cron Job triggers sla-management/check_breaches
  │
  ├─► Fetch all active tickets with response_due_at or resolution_due_at
  │
  ├─► For each ticket:
  │     │
  │     ├─► Calculate percentElapsed = (elapsed_time / total_sla_time) * 100
  │     │
  │     ├─► Determine status:
  │     │     • percentElapsed >= 100 → BREACHED
  │     │     • percentElapsed >= 80  → CRITICAL
  │     │     • percentElapsed >= 50  → WARNING
  │     │     • Else → ON_TRACK
  │     │
  │     ├─► If BREACHED:
  │     │     • Set ticket.is_escalated = true
  │     │     • Set ticket.escalation_type = 'auto'
  │     │     • Set ticket.escalated_at = NOW()
  │     │     • Send notification: resolution_sla_breach
  │     │       (to: assigned agent, customer if configured, ALL managers globally ⚠️)
  │     │     • ❌ Do NOT reassign ticket
  │     │
  │     ├─► If CRITICAL:
  │     │     • Send notification: resolution_sla_critical
  │     │       (to: assigned agent, ALL managers globally ⚠️)
  │     │
  │     └─► If WARNING:
  │           • Send notification: resolution_sla_warning
  │             (to: assigned agent, ALL managers globally ⚠️)
  │
  └─► Return summary report
```

---

## 10. Conclusion & Recommendations for Future Design

### 10.1 System Strengths

✅ ** Functional Auto-Assignment:** Round-robin and load-balanced assignment work as intended  
✅ **SLA Monitoring:** Dual SLA tracking (response + resolution) is implemented  
✅ **Extensible Notification System:** Event-driven notifications with user preferences  
✅ **Team Isolation:** Clear boundaries prevent accidental cross-team interference

### 10.2 Critical Gaps

❌ **No Manager-Team Relationship:** UI collects manager_id but backend does not store it  
❌ **No Escalation Routing:** Escalation sets flags but does not reassign tickets  
❌ **Hard-Coded Team Scoping:** Cross-team assignment requires architectural changes  
❌ **Global Manager Notifications:** Managers receive alerts for all teams (verified in code)

### 10.3 Architectural Constraints Limiting Flexibility

| Constraint | Impact on Future Features |
|:-----------|:-------------------------|
| Single `team_id` per user | Cannot implement agents working on multiple teams |
| No manager-team binding | Cannot route escalations to team-specific managers |
| Team-scoped agent selection | Cannot implement cross-team routing or shared agent pools |
| Singleton SLA thresholds | Cannot have team-specific escalation policies |
| Global manager notifications | All managers receive noise from unrelated teams |

### 10.4 Next Steps (Not Part of This Report)

1. **Stakeholder Workshop:** Clarify requirements for:
   - Manager-team relationships (1:1, 1:N, N:M?)
   - Escalation behavior (notificational vs. operational)
   - Cross-team workflows (needed or not?)

2. **Schema Redesign Proposal:** Based on confirmed requirements, propose:
   - Add `manager_id` to `teams` table OR create `team_managers` junction table
   - Add RLS policies for team-scoped visibility
   - Create escalation routing logic (if operational escalation is required)
   - Add team filtering to manager notifications

3. **Migration Plan:** Plan data migration and backward compatibility

---

**End of AS-IS Report**  
**Document Status:** Complete  
**Next Phase:** Requirements Gathering & TO-BE Design

---

## Appendix: Verification Sources

This report is based on direct code analysis of the following components:

### Database Schema
- `supabase/AI_SCHEMA_REFERENCE.sql` (606 lines)
- `supabase/migrations/20241216140000_recreate_templates_from_nojomarwa.sql` (template schema function)
- `supabase/migrations/20251217100000_complete_phase1_schema.sql`
- `supabase/migrations/20251219200000_dual_sla_deadlines.sql`

### Edge Functions
- `supabase/functions/auto-assignment/index.ts` (439 lines)
- `supabase/functions/sla-management/index.ts` (971 lines)
- `supabase/functions/notifications/index.ts` (540 lines)

### API Routes
- `apps/admin/app/api/admin/tenants/[id]/teams/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/route.ts`
- `apps/admin/app/api/admin/tenants/[id]/teams/[teamId]/members/route.ts`

### UI Components
- `apps/admin/components/tenants/create-team-modal.tsx`
- `apps/admin/components/tenants/edit-team-modal.tsx`
- `apps/admin/components/tenants/tabs/team-management-tab.tsx`

### Documentation
- `Doc/Ticketing System and how it should work/Ticketing System and how it should work.md`
