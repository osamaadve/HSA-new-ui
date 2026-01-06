# TO-BE Architecture: Team Management, Assignment & Escalation

**Document Type:** Enterprise Architecture Design (TO-BE)  
**Created:** December 19, 2025  
**Based On:** AS-IS Report & Confirmed Governing Rules  
**Status:** Design Proposal for Stakeholder Review

---

## Executive Summary

This document presents a TO-BE logical architecture for Team Management, Assignment, and Escalation that addresses all gaps identified in the AS-IS analysis while strictly adhering to the confirmed governing rules.

### Design Principles

| Principle                     | Description                                                                        |
| :---------------------------- | :--------------------------------------------------------------------------------- |
| **Single Manager per Team**   | One manager owns one team; no shared/primary/secondary managers                    |
| **Multi-Team Management**     | A manager can oversee multiple teams through explicit linking                      |
| **Team Isolation**            | Teams maintain independent queues, SLAs, and assignment logic                      |
| **Controlled Escalation**     | Cross-team escalation is manual, permission-gated, and targets queues (not people) |
| **SLA Reset on Reassignment** | Any reassignment resets both Response and Resolution SLAs                          |
| **Hierarchical Permissions**  | Admin → Manager → Agent permission cascade                                         |

---

## 1. AS-IS vs TO-BE Gap Analysis

### 1.1 Critical Gaps to Address

| Gap                              | AS-IS State                      | TO-BE Resolution                               |
| :------------------------------- | :------------------------------- | :--------------------------------------------- |
| **No Manager-Team binding**      | UI collects but DB doesn't store | Add `manager_id` FK to `teams` table           |
| **No escalation routing**        | Notification-only escalation     | Implement cross-team queue routing             |
| **No SLA reset on reassignment** | SLA stays with original deadline | Trigger SLA recalculation on any reassignment  |
| **Global manager notifications** | All managers receive all alerts  | Scope notifications to team's manager only     |
| **No escalation permissions**    | No permission model exists       | Create 3-tier permission hierarchy             |
| **No escalation targets config** | N/A                              | Add `allowed_escalation_targets` configuration |

### 1.2 Assumptions to Remove/Refactor

| Current Assumption                        | Change Required                                  |
| :---------------------------------------- | :----------------------------------------------- |
| Escalation is notificational only         | Implement operational escalation (queue routing) |
| Managers are global                       | Managers are team-scoped via `teams.manager_id`  |
| SLA is immutable after creation           | SLA recalculates on reassignment                 |
| Agents cannot initiate cross-team actions | Agents can escalate if explicitly permitted      |

---

## 2. TO-BE Logical Architecture

### 2.1 Team-to-Manager Relationship

```
┌─────────────────────────────────────────────────────────────┐
│                       MANAGER (User)                         │
│                   role = 'support_manager'                   │
└───────────────────────────┬─────┬───────────────────────────┘
                            │     │
              ┌─────────────┘     └─────────────┐
              │                                 │
              ▼                                 ▼
┌─────────────────────────┐       ┌─────────────────────────┐
│       TEAM A            │       │       TEAM B            │
│  manager_id = M1        │       │  manager_id = M1        │
│  • Own queue            │       │  • Own queue            │
│  • Own SLA rules        │       │  • Own SLA rules        │
│  • Own assignment logic │       │  • Own assignment logic │
│  • Own escalation rules │       │  • Own escalation rules │
└─────────────────────────┘       └─────────────────────────┘
```

**Key Rules:**

- `teams.manager_id` is a **required FK** to `users.id`
- One team has **exactly one manager**
- One manager can manage **multiple teams** (1:N relationship)
- Teams remain **operationally independent** (no merged queues/SLAs)

### 2.2 Escalation Authorization Flow

```
┌──────────────────────────────────────────────────────────────────────┐
│                         ADMIN (Global Level)                          │
│                                                                        │
│  1. Define global escalation matrix (which teams can escalate where) │
│  2. Grant managers permission to configure escalation                 │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │
                                    ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       MANAGER (Team Level)                            │
│                                                                        │
│  1. Configure escalation rules for OWN teams only                    │
│  2. Select allowed target teams (from Admin's approved list)         │
│  3. Grant agents escalation permission via team settings             │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │
                                    ▼
┌──────────────────────────────────────────────────────────────────────┐
│                        AGENT (Execution Level)                        │
│                                                                        │
│  1. Can escalate ONLY if permitted by team settings                  │
│  2. Can only select from Manager-approved target teams               │
│  3. Cannot see or select target team members                         │
│  4. Ticket routes to target team's QUEUE (not specific person)       │
└──────────────────────────────────────────────────────────────────────┘
```

### 2.3 SLA Reset Mechanics

**Trigger Conditions:**
Any of the following actions **MUST** reset both Response and Resolution SLA:

1. **Intra-Team Reassignment:** Agent A → Agent B (same team)
2. **Cross-Team Escalation:** Team A → Team B queue
3. **Manual Team Transfer:** Manager moves ticket between teams

**Reset Logic:**

```
ON ticket.assignee_id CHANGE OR ticket.team_id CHANGE:

  IF ticket.status NOT IN ('resolved', 'closed'):

    -- Reset Response SLA (if not already responded)
    IF ticket.first_response_at IS NULL:
      ticket.response_due_at = NOW() + priority.response_time_hours

    -- Always reset Resolution SLA
    ticket.resolution_due_at = NOW() + priority.resolution_time_hours
    ticket.sla_deadline = ticket.resolution_due_at

    -- Clear escalation flags (fresh start)
    ticket.is_escalated = false
    ticket.escalation_reason = NULL
    ticket.escalated_at = NULL

    -- Log SLA reset event
    INSERT INTO ticket_history (action = 'sla_reset', ...)
```

---

## 3. Escalation Workflow

### 3.1 Agent-Initiated Cross-Team Escalation

```
STEP 1: Agent initiates escalation
    │
    ├─► Agent clicks "Escalate" on ticket
    │
    ▼
STEP 2: Permission Validation
    │
    ├─► Check: team_settings.allow_agent_escalation = true?
    │   │
    │   ├─► NO → Display: "Escalation not permitted. Contact your manager."
    │   │       → END
    │   │
    │   └─► YES → Continue
    │
    ▼
STEP 3: Display Allowed Target Teams
    │
    ├─► Query: team_escalation_targets WHERE source_team_id = current_team
    │   AND target_team_id IN (admin_approved_targets)
    │
    ├─► Agent sees ONLY team names (no individual members)
    │
    ├─► Agent selects target team from dropdown
    │
    ├─► Agent provides escalation reason (required)
    │
    ▼
STEP 4: Execute Escalation
    │
    ├─► Update ticket:
    │     • team_id = target_team_id
    │     • assignee_id = NULL (unassigned - enters queue)
    │     • status = 'open' (reset to open for queue pickup)
    │     • is_escalated = true
    │     • escalation_type = 'cross_team'
    │     • escalation_reason = agent_provided_reason
    │     • escalated_at = NOW()
    │     • escalated_from_team_id = original_team_id
    │     • escalated_by_user_id = agent_id
    │
    ├─► Reset SLA (per Section 2.3)
    │
    ▼
STEP 5: Notify Target Team
    │
    ├─► Send notification to:
    │     • Target team's manager ONLY
    │     • Target team members (in-app only)
    │
    ├─► Notification includes:
    │     • Original team name
    │     • Escalation reason
    │     • Ticket summary
    │     • New SLA deadline
    │
    ▼
STEP 6: Ticket Enters Target Queue
    │
    ├─► Ticket appears in target team's unassigned queue
    │
    ├─► Target team uses normal assignment rules:
    │     • Auto-assignment (if enabled) assigns to available agent
    │     • OR manager manually assigns
    │
    └─► END
```

### 3.2 Intra-Team Escalation (Agent → Manager)

```
STEP 1: Agent flags ticket for manager attention
    │
    ├─► Agent clicks "Request Manager Review"
    │
    ├─► Ticket fields updated:
    │     • needs_manager_review = true
    │     • manager_review_reason = agent_reason
    │     • manager_review_requested_at = NOW()
    │
    ▼
STEP 2: Notify Team Manager
    │
    ├─► Send notification to team's manager ONLY
    │
    ▼
STEP 3: Manager Action
    │
    ├─► Manager can:
    │     a) Take over ticket (assigns to self)
    │     b) Reassign to another agent
    │     c) Escalate to another team (cross-team)
    │     d) Provide guidance and return to agent
    │
    └─► Any reassignment triggers SLA reset
```

---

## 4. Configuration Model

### 4.1 Admin-Level Settings (Global)

**Table:** `global_escalation_settings` (new singleton table)

| Setting                               | Type    | Description                                    |
| :------------------------------------ | :------ | :--------------------------------------------- |
| `escalation_enabled`                  | boolean | Master switch for all escalation functionality |
| `allowed_escalation_matrix`           | jsonb   | Defines which teams can escalate to which      |
| `require_escalation_reason`           | boolean | Force agents to provide reason                 |
| `notify_source_manager_on_escalation` | boolean | Alert original manager when ticket leaves      |
| `max_escalations_per_ticket`          | integer | Prevent escalation loops (default: 3)          |
| `escalation_cooldown_hours`           | integer | Min time between escalations (default: 1)      |

**Escalation Matrix Example:**

```json
{
  "allowed_paths": [
    { "from": "team_support_l1", "to": ["team_support_l2", "team_technical"] },
    { "from": "team_support_l2", "to": ["team_technical", "team_engineering"] },
    { "from": "team_technical", "to": ["team_engineering"] }
  ],
  "deny_all_except_listed": true
}
```

### 4.2 Manager-Level Settings (Per-Team)

**Table:** `teams` (extended)

| New Column            | Type    | Description                     |
| :-------------------- | :------ | :------------------------------ |
| `manager_id`          | uuid FK | Required link to managing user  |
| `escalation_settings` | jsonb   | Team-specific escalation config |

**escalation_settings JSONB Structure:**

```json
{
  "allow_agent_escalation": true,
  "allowed_target_teams": ["uuid-team-2", "uuid-team-3"],
  "require_manager_approval": false,
  "auto_assign_on_receive": true,
  "notify_on_incoming_escalation": ["manager", "all_agents"]
}
```

### 4.3 Agent-Level Permissions

**Derived from team settings - no separate table needed**

| Permission             | Source                                                                                | Logic                                       |
| :--------------------- | :------------------------------------------------------------------------------------ | :------------------------------------------ |
| Can escalate?          | `team.escalation_settings.allow_agent_escalation`                                     | Boolean check                               |
| Target teams visible   | `team.escalation_settings.allowed_target_teams` ∩ `admin.allowed_paths[from=my_team]` | Intersection                                |
| Needs manager approval | `team.escalation_settings.require_manager_approval`                                   | If true, escalation creates pending request |

### 4.4 Settings Interaction Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                    ADMIN GLOBAL SETTINGS                             │
│  • allowed_escalation_matrix: defines ALL possible paths            │
│  • escalation_enabled: master switch                                │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
                    ┌───────────┴───────────┐
                    │ CONSTRAINS            │
                    ▼                       ▼
┌─────────────────────────────┐   ┌─────────────────────────────┐
│    TEAM A (Manager M1)      │   │    TEAM B (Manager M2)      │
│                             │   │                             │
│ escalation_settings:        │   │ escalation_settings:        │
│  • allow_agent_escalation:  │   │  • allow_agent_escalation:  │
│    true                     │   │    false                    │
│  • allowed_target_teams:    │   │  • allowed_target_teams:    │
│    [B, C]  ← Must be subset │   │    [A]                      │
│    of admin's allowed paths │   │                             │
└──────────────┬──────────────┘   └─────────────────────────────┘
               │
               │ IF allow_agent_escalation = true
               ▼
┌─────────────────────────────┐
│    AGENT in Team A          │
│                             │
│ Effective permissions:      │
│  • Can escalate: YES        │
│  • Visible targets: [B, C]  │
│    (intersection of team    │
│    and admin settings)      │
└─────────────────────────────┘
```

---

## 5. Impacted System Components

### 5.1 Database Entities

| Entity                       | Change Type | Details                                                         |
| :--------------------------- | :---------- | :-------------------------------------------------------------- |
| `teams`                      | MODIFY      | Add `manager_id` (required FK), add `escalation_settings` JSONB |
| `tickets`                    | MODIFY      | Add `escalated_from_team_id`, `escalated_by_user_id`            |
| `global_escalation_settings` | NEW         | Singleton table for admin config                                |
| `ticket_history`             | MODIFY      | Add `sla_reset` event type                                      |
| `notifications`              | MODIFY      | Add `escalation` type, add team-scoped routing                  |

### 5.2 APIs

| Endpoint                                   | Change Type | Purpose                          |
| :----------------------------------------- | :---------- | :------------------------------- |
| `POST /api/tickets/:id/escalate`           | NEW         | Agent/Manager escalation action  |
| `GET /api/teams/:id/escalation-targets`    | NEW         | Get allowed targets for dropdown |
| `PATCH /api/admin/escalation-settings`     | NEW         | Admin configures global matrix   |
| `PATCH /api/teams/:id/escalation-settings` | NEW         | Manager configures team settings |
| `POST /api/tickets/:id/assign`             | MODIFY      | Add SLA reset trigger            |
| `PATCH /api/tickets/:id`                   | MODIFY      | Add SLA reset on team_id change  |

### 5.3 Background Jobs / SLA Engine

| Component                       | Change Required                                                 |
| :------------------------------ | :-------------------------------------------------------------- |
| `sla-management` Edge Function  | Add `sla_reset` action; modify breach check to use new deadline |
| SLA Cron Job                    | No change (still checks current deadlines)                      |
| `auto-assignment` Edge Function | Modify to handle incoming escalated tickets                     |

### 5.4 Notifications

| Notification Type           | Change                                                        |
| :-------------------------- | :------------------------------------------------------------ |
| `sla_breach`                | Scope to ticket's team manager only (remove global broadcast) |
| `sla_warning`               | Scope to ticket's team manager only                           |
| `ticket_escalated` (NEW)    | Notify target team manager + members                          |
| `escalation_received` (NEW) | Alert target team of incoming ticket                          |

### 5.5 Admin & Agent UI

| Component             | Change                                                             |
| :-------------------- | :----------------------------------------------------------------- |
| Create Team Modal     | `manager_id` becomes required field (already in UI, now persisted) |
| Team Settings Tab     | Add escalation configuration panel                                 |
| Admin Global Settings | Add escalation matrix configuration page                           |
| Ticket Actions Menu   | Add "Escalate to Team" option (permission-gated)                   |
| Escalation Modal      | Team dropdown (no person selection), reason field                  |
| Manager Dashboard     | Add "Incoming Escalations" section                                 |

---

## 6. Risk & Edge Case Analysis

### 6.1 Misconfiguration Risks

| Risk                           | Scenario                          | Safeguard                                                   |
| :----------------------------- | :-------------------------------- | :---------------------------------------------------------- |
| **No escalation path defined** | Admin forgets to configure matrix | Validation: require at least one path before enabling       |
| **Orphan team (no targets)**   | Team excluded from all paths      | Admin UI warning: "This team cannot escalate anywhere"      |
| **Circular escalation**        | Team A → B → A loop               | Prevent: ticket cannot escalate to `escalated_from_team_id` |
| **Manager removed**            | Manager account deactivated       | Validation: cannot deactivate user who is team manager      |

### 6.2 Escalation Loop Prevention

**Multi-Layer Protection:**

1. **Cooldown Period:** `global_escalation_settings.escalation_cooldown_hours` (default: 1)

   - Ticket cannot be escalated within X hours of last escalation

2. **Max Escalations:** `global_escalation_settings.max_escalations_per_ticket` (default: 3)

   - Ticket blocked after N escalations

3. **No Return Escalation:** Cannot escalate back to `escalated_from_team_id`

4. **Audit Trail:** All escalations logged in `ticket_history` for review

### 6.3 SLA Abuse Scenarios

| Scenario                             | Risk                                       | Mitigation                                                     |
| :----------------------------------- | :----------------------------------------- | :------------------------------------------------------------- |
| **Repeated escalation to reset SLA** | Agent escalates repeatedly to avoid breach | Max escalations limit + manager notification on 2nd escalation |
| **Self-escalation**                  | Agent escalates to own team                | Prevent: `target_team_id` cannot equal current `team_id`       |
| **SLA gaming via reassignment**      | Agent reassigns within team to reset       | Manager sees all reassignments + analytics flags anomalies     |

### 6.4 Edge Cases

| Edge Case                            | Handling                                              |
| :----------------------------------- | :---------------------------------------------------- |
| **Escalation during SLA breach**     | Allow; SLA resets (fresh start for new team)          |
| **Target team has no active agents** | Allow; ticket enters queue, manager notified urgently |
| **Original agent wants ticket back** | Not automatic; target manager must manually reassign  |
| **Category changes on escalation**   | Optional: allow category change in escalation modal   |

---

## 7. Summary: TO-BE vs Governing Rules Compliance

| Governing Rule                    | TO-BE Compliance                                           |
| :-------------------------------- | :--------------------------------------------------------- |
| Each team has own settings        | ✅ `teams.escalation_settings` per team                    |
| No team merging                   | ✅ Independent queues, SLAs, assignment                    |
| Manager manages only linked teams | ✅ `teams.manager_id` explicit binding                     |
| One manager per team              | ✅ Single `manager_id` FK (not array)                      |
| No multi-manager models           | ✅ Explicitly not supported                                |
| Cross-team escalation is manual   | ✅ Agent-initiated via UI                                  |
| Agent doesn't see target members  | ✅ Dropdown shows team names only                          |
| Ticket routes to queue            | ✅ `assignee_id = NULL` on escalation                      |
| SLA resets on any reassignment    | ✅ Trigger recalculates deadlines                          |
| Admin defines global capabilities | ✅ `global_escalation_settings`                            |
| Admin approves escalation targets | ✅ `allowed_escalation_matrix`                             |
| Manager configures own teams only | ✅ Permission check: `team.manager_id = current_user`      |
| Agent escalates only if permitted | ✅ Check `team.escalation_settings.allow_agent_escalation` |
| Targets limited to allowed teams  | ✅ Intersection of admin + manager settings                |

---

## 8. Next Steps (Implementation Phases)

### Phase 1: Schema Changes

- Add `manager_id` to teams table (required FK)
- Add `escalation_settings` to teams table
- Create `global_escalation_settings` table
- Add escalation tracking fields to tickets

### Phase 2: SLA Reset Logic

- Implement trigger/webhook on ticket reassignment
- Test SLA recalculation scenarios

### Phase 3: Escalation API & Backend

- Create escalation endpoints
- Implement permission validation
- Build target team resolution logic

### Phase 4: Notification Updates

- Scope SLA notifications to team manager
- Add escalation notification types

### Phase 5: UI Implementation

- Admin escalation matrix configuration
- Manager team escalation settings
- Agent escalation modal

### Phase 6: Testing & Validation

- Unit tests for permission logic
- Integration tests for escalation workflow
- SLA reset verification

### Phase 7: Automated SLA Monitoring (✅ Implemented Dec 2025)

#### 7.1 Scheduled Breach Detection

**Migration:** `20251222100000_sla_scheduled_check_cron.sql`

| Component                   | Purpose                        |
| :-------------------------- | :----------------------------- |
| `pg_cron` job               | Runs every 5 minutes           |
| `invoke_sla_breach_check()` | HTTP POST to Edge Function     |
| `manage_sla_cron_job()`     | Enable/disable scheduled check |
| `get_sla_cron_status()`     | Query job status and history   |

**Flow:**

```
pg_cron (*/5 * * * *) → invoke_sla_breach_check()
                      → POST /functions/v1/sla-management
                      → action: 'check_breaches'
                      → Send notifications for breaches
                      → Auto-escalate if enabled
```

#### 7.2 Auto-Escalation on Breach

**Edge Function:** `sla-management/index.ts`

When `global_escalation_settings.auto_escalation_enabled = true`:

1. After detecting resolution SLA breach
2. Check if ticket not already escalated
3. Get valid escalation targets for ticket's team
4. Call `escalate_ticket()` RPC to route to target team
5. Log escalation count in response

**Configuration:**

```sql
UPDATE {schema}.global_escalation_settings
SET auto_escalation_enabled = true;
```

**Safeguards:**

- Skips tickets already escalated (`is_escalated = true`)
- Skips tickets without a team
- Only escalates to first valid target team
- Logs all escalation attempts

---

**End of TO-BE Architecture Document**  
**Status:** Ready for Stakeholder Review  
**Last Updated:** December 2025 - Added Phase 7 (Automated SLA Monitoring)  
**Next Action:** Approval required before additional implementation
