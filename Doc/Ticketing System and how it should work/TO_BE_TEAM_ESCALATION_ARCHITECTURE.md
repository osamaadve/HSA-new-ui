# TO-BE Enterprise Architecture: Team Management, Assignment & Escalation

**Document Type:** Enterprise Architecture Design (TO-BE)  
**Created:** December 20, 2025  
**Based On:** [AS-IS Report](file:///d:/Projects/Web/HSA/Doc/Ticketing%20System%20and%20how%20it%20should%20work/TEAM_ASSIGNMENT_ESCALATION_AS_IS_REPORT.md) & Confirmed Governing Rules  
**Status:** Code-Verified Design Proposal

> [!NOTE]
> This document has been verified against the current codebase including Edge Functions, API routes, migration files, and UI components.

---

## Executive Summary

This document presents a TO-BE logical architecture for Team Management, Assignment, and Escalation that addresses all gaps identified in the AS-IS analysis while **strictly adhering to the confirmed governing rules**.

### Governing Rules Compliance Matrix

| Rule                      | Requirement                              | TO-BE Design                                  |
| :------------------------ | :--------------------------------------- | :-------------------------------------------- |
| **Single Manager**        | One manager per team only                | `teams.manager_id` as singular FK (not array) |
| **No Multi-Manager**      | No primary/secondary/pool models         | Explicitly unsupported                        |
| **Multi-Team Management** | Manager can oversee multiple teams       | 1:N relationship via `teams.manager_id`       |
| **Team Isolation**        | Independent queues, SLAs, assignment     | No merging of team operations                 |
| **Manual Escalation**     | Cross-team escalation is agent-initiated | UI-driven, no auto-routing                    |
| **Queue-Only Routing**    | Agent cannot select target person        | Escalation sets `assignee_id = NULL`          |
| **SLA Reset**             | Any reassignment resets both SLAs        | Trigger on `team_id` or `assignee_id` change  |
| **Permission Hierarchy**  | Admin → Manager → Agent cascade          | 3-tier configuration model                    |

---

## 1. AS-IS vs TO-BE Gap Analysis

### 1.1 Critical Gaps Identified

| Gap ID     | AS-IS State                       | Impact                                | TO-BE Resolution                          |
| :--------- | :-------------------------------- | :------------------------------------ | :---------------------------------------- |
| **GAP-01** | No `manager_id` in teams table    | Cannot determine team ownership       | Add `manager_id` FK to `teams` (required) |
| **GAP-02** | Escalation is notification-only   | Escalated tickets not routed          | Implement queue-based cross-team routing  |
| **GAP-03** | No SLA reset on reassignment      | SLA stays with original deadline      | Trigger-based SLA recalculation           |
| **GAP-04** | Global manager notifications      | All managers receive all alerts       | Scope to `ticket.team.manager_id` only    |
| **GAP-05** | No escalation permission model    | Any user could theoretically escalate | 3-tier permission hierarchy               |
| **GAP-06** | No escalation target constraints  | Unlimited cross-team paths            | Admin-defined allowed escalation matrix   |
| **GAP-07** | `escalate_to_manager` flag unused | Misleading configuration              | Remove or implement properly              |

### 1.2 Assumptions to Refactor

| Current Assumption                        | Required Change                              |
| :---------------------------------------- | :------------------------------------------- |
| Escalation = flags + notification         | Escalation = operational routing + SLA reset |
| Managers are global (role-based)          | Managers are team-scoped via FK              |
| SLA is immutable after creation           | SLA recalculates on any reassignment         |
| Agents cannot initiate cross-team actions | Agents can escalate if permitted             |

---

## 2. TO-BE Logical Architecture

### 2.1 Team-to-Manager Relationship Model

```mermaid
erDiagram
    MANAGER ||--o{ TEAM : "manages (1:N)"
    TEAM ||--o{ USER : "contains"
    TEAM ||--o{ TICKET : "owns_queue"

    MANAGER {
        uuid id PK
        string role "support_manager"
    }

    TEAM {
        uuid id PK
        uuid manager_id FK "Required, NOT NULL"
        jsonb escalation_settings
        jsonb settings
    }

    USER {
        uuid id PK
        uuid team_id FK
        string role
    }

    TICKET {
        uuid id PK
        uuid team_id FK
        uuid assignee_id FK "NULL = in queue"
    }
```

**Key Rules:**

- `teams.manager_id` → `users.id` (required FK, NOT NULL)
- Constraint: `users.role = 'support_manager'` (enforced by check or trigger)
- One team = exactly one manager
- One manager = one or more teams (1:N)

### 2.2 Escalation Authorization Flow

```
┌──────────────────────────────────────────────────────────────────┐
│                    ADMIN (Global Authority)                       │
│                                                                   │
│  • Defines global escalation matrix (team A → team B allowed)    │
│  • Controls master escalation switch (on/off)                    │
│  • Sets guardrails (max escalations, cooldown period)            │
└─────────────────────────────┬─────────────────────────────────────┘
                              │ CONSTRAINS (allowed paths only)
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                  MANAGER (Team Authority)                         │
│                                                                   │
│  • Configures escalation for OWN teams only                      │
│  • Selects target teams FROM admin-approved list                 │
│  • Grants/denies agent escalation permission                     │
│  • Optionally requires manager approval before escalation        │
└─────────────────────────────┬─────────────────────────────────────┘
                              │ IF allow_agent_escalation = true
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                    AGENT (Execution Authority)                    │
│                                                                   │
│  • Can escalate ONLY if team settings permit                     │
│  • Sees ONLY allowed target team names (not members)             │
│  • Must provide escalation reason                                │
│  • Ticket routes to target team's QUEUE (not person)             │
└──────────────────────────────────────────────────────────────────┘
```

### 2.3 SLA Reset Mechanics

> [!IMPORTANT] > **Rule:** ANY reassignment (intra-team or cross-team) MUST reset both Response Time SLA and Resolution Time SLA.

**Trigger Conditions:**

| Trigger Event                     | Response SLA Reset                  | Resolution SLA Reset |
| :-------------------------------- | :---------------------------------- | :------------------- |
| `assignee_id` changes (same team) | Only if `first_response_at` IS NULL | Always               |
| `team_id` changes (cross-team)    | Only if `first_response_at` IS NULL | Always               |
| Manual team transfer by manager   | Only if `first_response_at` IS NULL | Always               |

**Reset Logic (Pseudocode):**

```
ON ticket.assignee_id CHANGE OR ticket.team_id CHANGE:

  IF ticket.status NOT IN ('resolved', 'closed'):

    -- Reset Response SLA (only if not yet responded)
    IF ticket.first_response_at IS NULL:
      ticket.response_due_at = NOW() + priority.response_time_hours

    -- Always reset Resolution SLA
    ticket.resolution_due_at = NOW() + priority.resolution_time_hours
    ticket.sla_deadline = ticket.resolution_due_at

    -- Clear escalation state (fresh start for new team/agent)
    ticket.is_escalated = false
    ticket.escalation_reason = NULL
    ticket.escalated_at = NULL

    -- Audit trail
    INSERT INTO ticket_history (
      ticket_id, action: 'sla_reset',
      previous_deadline, new_deadline,
      triggered_by: 'reassignment'
    )
```

---

## 3. Escalation Workflow (Step-by-Step)

### 3.1 Agent-Initiated Cross-Team Escalation

```mermaid
flowchart TD
    A[Agent clicks 'Escalate'] --> B{Permission Check}
    B -->|team.allow_agent_escalation = false| C[Display: Not Permitted]
    B -->|team.allow_agent_escalation = true| D[Load Allowed Targets]

    D --> E[Display Target Team Dropdown]
    E --> F[Agent selects target team]
    F --> G[Agent enters escalation reason]
    G --> H{Manager Approval Required?}

    H -->|Yes| I[Create Pending Request]
    I --> J[Notify Source Manager]
    J --> K{Manager Decision}
    K -->|Approve| L[Execute Escalation]
    K -->|Reject| M[Notify Agent: Rejected]

    H -->|No| L

    L --> N[Update Ticket Fields]
    N --> O[Reset SLA Deadlines]
    O --> P[Notify Target Team]
    P --> Q[Ticket Enters Target Queue]
```

**Detailed Steps:**

| Step | Action                         | System Behavior                                                                             |
| :--- | :----------------------------- | :------------------------------------------------------------------------------------------ |
| 1    | Agent clicks "Escalate" button | UI checks `team.escalation_settings.allow_agent_escalation`                                 |
| 2    | Permission validated           | If false → show error; If true → continue                                                   |
| 3    | Load target options            | Query `team.escalation_settings.allowed_target_teams` ∩ `admin.allowed_paths[from=my_team]` |
| 4    | Display dropdown               | Shows team NAMES only (no member list)                                                      |
| 5    | Agent selects team             | Store `target_team_id`                                                                      |
| 6    | Agent enters reason            | Required field; stored in `escalation_reason`                                               |
| 7    | Check approval mode            | If `require_manager_approval = true` → create pending request                               |
| 8    | Execute escalation             | Update ticket (see below)                                                                   |
| 9    | Reset SLA                      | Recalculate deadlines from NOW()                                                            |
| 10   | Notify target team             | Alert target manager + in-app for team members                                              |
| 11   | Queue routing                  | Ticket appears in target team's unassigned queue                                            |

**Ticket Update on Escalation:**

```json
{
  "team_id": "<target_team_id>",
  "assignee_id": null,
  "status": "open",
  "is_escalated": true,
  "escalation_type": "cross_team",
  "escalation_reason": "<agent_provided_reason>",
  "escalated_at": "NOW()",
  "escalated_from_team_id": "<original_team_id>",
  "escalated_by_user_id": "<agent_id>"
}
```

### 3.2 Intra-Team Escalation (Agent → Manager)

| Step | Action                                | Result                                                              |
| :--- | :------------------------------------ | :------------------------------------------------------------------ |
| 1    | Agent clicks "Request Manager Review" | `needs_manager_review = true`                                       |
| 2    | System notifies team manager          | Notification: `manager_review_requested`                            |
| 3    | Manager receives alert                | Ticket flagged in manager dashboard                                 |
| 4    | Manager takes action                  | Options: take over, reassign, escalate cross-team, provide guidance |
| 5    | Any reassignment                      | Triggers SLA reset                                                  |

---

## 4. Configuration Model

### 4.1 Three-Tier Configuration Hierarchy

```mermaid
flowchart TD
    subgraph ADMIN["Admin Level (Global)"]
        A1[Master escalation switch]
        A2[Allowed escalation matrix]
        A3[Max escalations per ticket]
        A4[Escalation cooldown hours]
    end

    subgraph MANAGER["Manager Level (Per-Team)"]
        M1[allow_agent_escalation]
        M2[allowed_target_teams]
        M3[require_manager_approval]
        M4[auto_assign_on_receive]
    end

    subgraph AGENT["Agent Level (Derived)"]
        G1[can_escalate = M1]
        G2[visible_targets = M2 ∩ A2]
    end

    ADMIN --> |constrains| MANAGER
    MANAGER --> |derives| AGENT
```

### 4.2 Admin-Level Settings

**Table:** `global_escalation_settings` (NEW singleton table)

| Field                                 | Type    | Default | Description                           |
| :------------------------------------ | :------ | :------ | :------------------------------------ |
| `escalation_enabled`                  | boolean | true    | Master switch for all escalation      |
| `allowed_escalation_matrix`           | jsonb   | {}      | Defines all possible escalation paths |
| `require_escalation_reason`           | boolean | true    | Force agents to provide reason        |
| `notify_source_manager_on_escalation` | boolean | true    | Alert original manager                |
| `max_escalations_per_ticket`          | integer | 3       | Prevent escalation loops              |
| `escalation_cooldown_hours`           | integer | 1       | Min time between escalations          |

**Escalation Matrix Format:**

```json
{
  "allowed_paths": [
    {
      "from": "team-uuid-l1-support",
      "to": ["team-uuid-l2-support", "team-uuid-technical"]
    },
    {
      "from": "team-uuid-l2-support",
      "to": ["team-uuid-technical", "team-uuid-engineering"]
    },
    { "from": "team-uuid-technical", "to": ["team-uuid-engineering"] }
  ],
  "deny_all_except_listed": true
}
```

### 4.3 Manager-Level Settings

**Table:** `teams` (extended columns)

| New Field             | Type               | Description                     |
| :-------------------- | :----------------- | :------------------------------ |
| `manager_id`          | uuid FK (required) | Links to managing user          |
| `escalation_settings` | jsonb              | Team-specific escalation config |

**`escalation_settings` Schema:**

```json
{
  "allow_agent_escalation": true,
  "allowed_target_teams": ["uuid-team-2", "uuid-team-3"],
  "require_manager_approval": false,
  "auto_assign_on_receive": true,
  "notify_on_incoming_escalation": ["manager", "all_agents"]
}
```

### 4.4 Agent-Level Permissions (Derived)

| Permission      | Derivation                                                        | Logic                                       |
| :-------------- | :---------------------------------------------------------------- | :------------------------------------------ |
| Can escalate?   | `team.escalation_settings.allow_agent_escalation`                 | Direct boolean                              |
| Visible targets | `team.allowed_target_teams` ∩ `admin.allowed_paths[from=my_team]` | Intersection                                |
| Needs approval  | `team.escalation_settings.require_manager_approval`               | If true, escalation creates pending request |

### 4.5 Settings Interaction (No Overlap)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        ADMIN: allowed_paths                              │
│   {A → [B, C, D], B → [C, D], C → [D]}                                  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Team A can ONLY escalate to B, C, or D
                                    │ (global constraint)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 TEAM A MANAGER: allowed_target_teams                     │
│   ["B", "C"]  ← subset of admin list (cannot add D)                     │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ Team A agents can escalate to B or C
                                    │ (manager restriction)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    AGENT IN TEAM A: effective permissions                │
│   Can escalate: YES (if allow_agent_escalation = true)                  │
│   Visible targets: [B, C] (intersection result)                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Impacted System Components

### 5.1 Database Entities

| Entity                       | Change Type | Details                                                         |
| :--------------------------- | :---------- | :-------------------------------------------------------------- |
| `teams`                      | **MODIFY**  | Add `manager_id` (required FK), add `escalation_settings` JSONB |
| `tickets`                    | **MODIFY**  | Add `escalated_from_team_id`, `escalated_by_user_id`            |
| `global_escalation_settings` | **NEW**     | Singleton table for admin config                                |
| `ticket_history`             | **MODIFY**  | Add `sla_reset` action type                                     |
| `notifications`              | **MODIFY**  | Add `escalation_received` type                                  |

**Schema Changes for `teams`:**

```sql
ALTER TABLE tenant_{name}.teams
  ADD COLUMN manager_id uuid NOT NULL
    REFERENCES tenant_{name}.users(id),
  ADD COLUMN escalation_settings jsonb NOT NULL DEFAULT '{
    "allow_agent_escalation": false,
    "allowed_target_teams": [],
    "require_manager_approval": false,
    "auto_assign_on_receive": true,
    "notify_on_incoming_escalation": ["manager"]
  }'::jsonb;
```

**Schema Changes for `tickets`:**

```sql
ALTER TABLE tenant_{name}.tickets
  ADD COLUMN escalated_from_team_id uuid
    REFERENCES tenant_{name}.teams(id),
  ADD COLUMN escalated_by_user_id uuid
    REFERENCES tenant_{name}.users(id);
```

### 5.2 APIs

| Endpoint                            | Method    | Change Type | Purpose                            |
| :---------------------------------- | :-------- | :---------- | :--------------------------------- |
| `/api/tickets/:id/escalate`         | POST      | **NEW**     | Agent/Manager escalation action    |
| `/api/teams/:id/escalation-targets` | GET       | **NEW**     | Get allowed targets for dropdown   |
| `/api/admin/escalation-settings`    | GET/PATCH | **NEW**     | Admin configures global matrix     |
| `/api/teams/:id`                    | PATCH     | **MODIFY**  | Manager configures team escalation |
| `/api/tickets/:id/assign`           | PATCH     | **MODIFY**  | Add SLA reset trigger              |
| `/api/tickets/:id`                  | PATCH     | **MODIFY**  | Add SLA reset on team_id change    |

### 5.3 Background Jobs / SLA Engine

| Component                       | Change Required                                                   |
| :------------------------------ | :---------------------------------------------------------------- |
| `sla-management` Edge Function  | Add `sla_reset` action; modify breach logic for new deadline      |
| SLA Cron Job                    | No change (checks current deadlines)                              |
| `auto-assignment` Edge Function | Handle incoming escalated tickets with team's auto-assign setting |
| **NEW** Trigger/Webhook         | On `assignee_id` or `team_id` change → invoke SLA reset           |

### 5.4 Notifications

| Type                        | Change                                                           |
| :-------------------------- | :--------------------------------------------------------------- |
| `sla_breach`                | Scope to `ticket.team.manager_id` only (remove global broadcast) |
| `sla_warning`               | Scope to `ticket.team.manager_id` only                           |
| `ticket_escalated` (NEW)    | Notify source manager when ticket leaves team                    |
| `escalation_received` (NEW) | Notify target team manager + optionally all agents               |

### 5.5 Admin & Agent UI

| Component             | Change                                            |
| :-------------------- | :------------------------------------------------ |
| Create Team Modal     | `manager_id` becomes required and persisted       |
| Team Settings Tab     | Add escalation configuration panel                |
| Admin Global Settings | Add escalation matrix configuration UI            |
| Ticket Actions Menu   | Add "Escalate to Team" option (permission-gated)  |
| Escalation Modal      | Team dropdown (no person selection), reason field |
| Manager Dashboard     | Add "Incoming Escalations" section                |

---

## 6. Risk & Edge Case Analysis

### 6.1 Misconfiguration Risks

| Risk                    | Scenario                                        | Safeguard                                                     |
| :---------------------- | :---------------------------------------------- | :------------------------------------------------------------ |
| **No escalation path**  | Admin forgets to configure matrix               | Validation: require at least one path before enabling         |
| **Orphan team**         | Team excluded from all paths                    | Admin UI warning: "This team cannot escalate anywhere"        |
| **Circular escalation** | Team A → B → A loop                             | Block: ticket cannot escalate to `escalated_from_team_id`     |
| **Manager removed**     | Manager account deactivated                     | Validation: cannot deactivate user who is active team manager |
| **Empty target list**   | Manager config allows escalation but no targets | Disable escalation button if intersection yields empty set    |

### 6.2 Escalation Loop Prevention

**Multi-Layer Protection:**

```mermaid
flowchart LR
    A[Escalation Request] --> B{Cooldown Check}
    B -->|< cooldown_hours since last| C[BLOCK: Too soon]
    B -->|OK| D{Max Escalations Check}
    D -->|>= max_escalations| E[BLOCK: Limit reached]
    D -->|OK| F{Return Check}
    F -->|target = escalated_from_team| G[BLOCK: No return]
    F -->|OK| H[ALLOW Escalation]
```

| Protection      | Setting                      | Default | Description                                      |
| :-------------- | :--------------------------- | :------ | :----------------------------------------------- |
| Cooldown Period | `escalation_cooldown_hours`  | 1       | Cannot escalate within X hours                   |
| Max Escalations | `max_escalations_per_ticket` | 3       | Ticket blocked after N escalations               |
| No Return       | (hard-coded)                 | N/A     | Cannot escalate back to `escalated_from_team_id` |
| Audit Trail     | `ticket_history`             | Always  | All escalations logged for review                |

### 6.3 SLA Abuse Scenarios

| Scenario                             | Risk                                     | Mitigation                                               |
| :----------------------------------- | :--------------------------------------- | :------------------------------------------------------- |
| **Repeated escalation to reset SLA** | Agent escalates to avoid breach          | Max escalations + manager notification on 2nd escalation |
| **Self-escalation**                  | Agent escalates to own team              | Block: `target_team_id` ≠ current `team_id`              |
| **Reassignment churn**               | Agents reassign within team to reset SLA | Manager visibility + analytics flags anomalies           |
| **SLA extension + escalation combo** | Agent requests extension then escalates  | Extension request cancelled on team change               |

### 6.4 Edge Cases

| Edge Case                              | Handling                                              |
| :------------------------------------- | :---------------------------------------------------- |
| Escalation during SLA breach           | Allow; SLA resets (fresh start for new team)          |
| Target team has no active agents       | Allow; ticket enters queue, manager notified urgently |
| Original agent wants ticket back       | Not automatic; target manager must manually reassign  |
| Category change on escalation          | Optional: allow in escalation modal                   |
| Escalation while pending SLA extension | Cancel pending extension request                      |

---

## 7. Summary: Governing Rules Compliance

| Governing Rule                    | Design Compliance | Implementation                                          |
| :-------------------------------- | :---------------- | :------------------------------------------------------ |
| Each team has own settings        | ✅                | `teams.escalation_settings` per team                    |
| No team merging                   | ✅                | Independent queues, SLAs, assignment                    |
| Manager manages only linked teams | ✅                | `teams.manager_id` explicit binding                     |
| One manager per team              | ✅                | Single `manager_id` FK (not array)                      |
| No multi-manager models           | ✅                | Explicitly unsupported by design                        |
| Cross-team escalation is manual   | ✅                | Agent-initiated via UI                                  |
| Agent doesn't see target members  | ✅                | Dropdown shows team names only                          |
| Ticket routes to queue            | ✅                | `assignee_id = NULL` on escalation                      |
| SLA resets on any reassignment    | ✅                | Trigger recalculates deadlines                          |
| Admin defines global capabilities | ✅                | `global_escalation_settings`                            |
| Admin approves escalation targets | ✅                | `allowed_escalation_matrix`                             |
| Manager configures own teams only | ✅                | Permission: `team.manager_id = current_user`            |
| Agent escalates only if permitted | ✅                | Check `team.escalation_settings.allow_agent_escalation` |
| Targets limited to allowed teams  | ✅                | Intersection of admin + manager settings                |

---

## 8. Implementation Phases

> [!NOTE]
> This section outlines the recommended implementation sequence. Detailed technical specifications will be developed in subsequent planning documents.

### Phase 1: Schema Changes (Foundation)

1. Add `manager_id` to teams table (required FK)
2. Add `escalation_settings` to teams table
3. Create `global_escalation_settings` table
4. Add escalation tracking fields to tickets
5. **Migrate existing teams** (assign managers)

### Phase 2: SLA Reset Logic

1. Create database trigger/webhook for SLA reset
2. Update `sla-management` Edge Function
3. Test SLA recalculation scenarios

### Phase 3: Escalation API & Backend

1. Create escalation endpoints
2. Implement permission validation logic
3. Build target team resolution (intersection logic)
4. Create escalation history tracking

### Phase 4: Notification Updates

1. Scope SLA notifications to team manager
2. Add `escalation_received` notification type
3. Update notification Edge Function

### Phase 5: UI Implementation

1. Admin escalation matrix configuration
2. Manager team escalation settings
3. Agent escalation modal
4. Manager dashboard (incoming escalations)

### Phase 6: Testing & Validation

1. Unit tests for permission logic
2. Integration tests for escalation workflow
3. SLA reset verification
4. Edge case testing (loops, abuse scenarios)

---

## Verification Plan

### Architecture Review

This architecture design should be reviewed for:

1. **Completeness**: All governing rules are addressed
2. **Feasibility**: Technical design is implementable with current stack
3. **Consistency**: No conflicting requirements

### Implementation Verification (Future)

When implemented, verification will include:

1. **Database migrations**: Schema changes validated on test tenant
2. **API testing**: Postman/integration tests for all new endpoints
3. **UI testing**: Browser subagent tests for escalation workflow
4. **SLA testing**: Verify deadline recalculation on reassignment

---

## Appendix: Code Verification References

This architecture was verified against the following codebase components:

### Database Schema

| File                                                                                                                             | Verified Finding                                                                             |
| :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| [migration (L22-30)](file:///d:/Projects/Web/HSA/supabase/migrations/20251219200002_update_template_for_dual_sla.sql#L22-30)     | Teams table has NO `manager_id` column                                                       |
| [migration (L106-136)](file:///d:/Projects/Web/HSA/supabase/migrations/20251219200002_update_template_for_dual_sla.sql#L106-136) | Tickets table has escalation flags but NO `escalated_from_team_id` or `escalated_by_user_id` |
| [AI_SCHEMA_REFERENCE.sql](file:///d:/Projects/Web/HSA/supabase/AI_SCHEMA_REFERENCE.sql)                                          | Canonical schema confirms gaps                                                               |

### Edge Functions

| File                                                                                                           | Verified Finding                                         |
| :------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------- |
| [auto-assignment (L217-218)](file:///d:/Projects/Web/HSA/supabase/functions/auto-assignment/index.ts#L217-218) | Agents are team-scoped via `eq('team_id', targetTeamId)` |
| [auto-assignment (L347-355)](file:///d:/Projects/Web/HSA/supabase/functions/auto-assignment/index.ts#L347-355) | No SLA reset logic on assignment                         |
| [notifications (L183-190)](file:///d:/Projects/Web/HSA/supabase/functions/notifications/index.ts#L183-190)     | SLA notifications query ALL managers globally            |
| [sla-management (L455-474)](file:///d:/Projects/Web/HSA/supabase/functions/sla-management/index.ts#L455-474)   | Escalation = notification only, no routing logic         |

### API Routes

| File                                                                                                              | Verified Finding                                 |
| :---------------------------------------------------------------------------------------------------------------- | :----------------------------------------------- |
| [teams route (L7-12)](file:///d:/Projects/Web/HSA/apps/admin/app/api/admin/tenants/%5Bid%5D/teams/route.ts#L7-12) | `createTeamSchema` does NOT include `manager_id` |
| [escalations route (L87-88)](file:///d:/Projects/Web/HSA/apps/admin/app/api/manager/escalations/route.ts#L87-88)  | Only filters by `is_escalated=true`, no routing  |

### UI Components

| File                                                                                                                     | Verified Finding                     |
| :----------------------------------------------------------------------------------------------------------------------- | :----------------------------------- |
| [create-team-modal (L40-46)](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-team-modal.tsx#L40-46)     | UI collects `manager_id` as required |
| [create-team-modal (L132-142)](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-team-modal.tsx#L132-142) | UI sends `manager_id` in payload     |
| [permissions (L22)](file:///d:/Projects/Web/HSA/apps/admin/lib/auth/permissions.ts#L22)                                  | `tickets.escalate` permission exists |

---

**End of TO-BE Architecture Document**  
**Status:** Code-Verified, Awaiting Stakeholder Review
