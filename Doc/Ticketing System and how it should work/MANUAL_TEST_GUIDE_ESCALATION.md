# Manual Test Guide: Team Escalation System

**Version:** 2.0  
**Date:** December 22, 2025  
**Scope:** UI testing for Team Management, Assignment & Escalation features  
**Task Tracker:** TEAM_ESCALATION_IMPLEMENTATION_TASK_TRACKER.md

---

## Task-to-Test Coverage Matrix

| Phase       | Task ID | Feature                                 | Test ID   |
| :---------- | :------ | :-------------------------------------- | :-------- |
| **Phase 1** | 1.1     | Add manager_id to teams                 | 1.1, 1.2  |
| **Phase 1** | 1.2     | Add escalation_settings to teams        | 3.1-3.3   |
| **Phase 1** | 1.3     | Create global_escalation_settings table | 2.1-2.4   |
| **Phase 1** | 1.4     | Add escalation tracking to tickets      | 4.1, 6.1  |
| **Phase 1** | 1.5     | Create ticket_escalation_history        | 6.1       |
| **Phase 1** | 1.6     | Add manager review fields               | 7.2       |
| **Phase 1** | 1.8     | API validation for teams                | 1.1, 1.2  |
| **Phase 1** | 1.9     | Team RPC functions                      | 1.1, 1.2  |
| **Phase 2** | 2.1     | SLA reset trigger                       | 5.1, 5.2  |
| **Phase 2** | 2.3     | Cancel pending extensions on escalation | 5.3       |
| **Phase 2** | 2.4     | Manual SLA reset RPC                    | 5.4       |
| **Phase 3** | 3.1     | escalate_ticket RPC                     | 4.1-4.5   |
| **Phase 3** | 3.2     | get_escalation_targets RPC              | 4.1       |
| **Phase 3** | 3.3     | Admin escalation settings RPCs          | 2.1-2.4   |
| **Phase 3** | 3.4     | Team escalation settings RPCs           | 3.1-3.3   |
| **Phase 3** | 3.5     | request_manager_review RPC              | 7.2       |
| **Phase 3** | 3.6     | get_ticket_escalation_history RPC       | 6.1       |
| **Phase 4** | 4.1     | Escalation notification types           | 8.1       |
| **Phase 5** | 5.1-5.8 | UI Components                           | All tests |

---

## Prerequisites

Before testing, ensure:

- [ ] Dev server running (`npm run dev` in `apps/admin`)
- [ ] Active tenant with at least 3 teams
- [ ] At least 2 users with `support_manager` role
- [ ] At least 2 users with `support_agent` role (one per team)
- [ ] Test tickets in "open" status

---

## Test Data Setup

```
Tenant: [Your Test Tenant]
├── Team A (e.g., "Level 1 Support")
│   ├── Manager: manager_a@test.com
│   └── Agent: agent_a@test.com
├── Team B (e.g., "Level 2 Technical")
│   ├── Manager: manager_b@test.com
│   └── Agent: agent_b@test.com
└── Team C (e.g., "Billing")
    └── Manager: manager_c@test.com
```

---

## Part 1: Team Manager Assignment

**Tasks Covered:** 1.1, 1.8, 1.9

### Test 1.1: Create Team with Manager (Required Field)

**Path:** Admin → Tenant Management → [Tenant] → Teams → Create Team

| Step | Action                                  | Expected Result                                   |
| :--- | :-------------------------------------- | :------------------------------------------------ |
| 1    | Click "Create Team" button              | Modal opens                                       |
| 2    | Enter team name: "Test Team"            | Field accepts input                               |
| 3    | Leave manager field empty, click submit | **Validation error** - manager is required        |
| 4    | Search for manager in combobox          | Managers list appears (only support_manager role) |
| 5    | Select a manager                        | Manager name displayed                            |
| 6    | Click "Create Team"                     | ✅ Team created with manager                      |

**Verify:**

- Team list shows manager name in column
- Cannot assign non-manager user (validation error)

---

### Test 1.2: Edit Team Manager

**Path:** Admin → Tenant Management → [Tenant] → Teams → Edit Team

| Step | Action                              | Expected Result                |
| :--- | :---------------------------------- | :----------------------------- |
| 1    | Click Edit on existing team         | Modal opens                    |
| 2    | Verify current manager shown        | Team manager displayed in form |
| 3    | Search and select different manager | Manager changed in form        |
| 4    | Click "Save Changes"                | ✅ Team updated                |

**Verify:**

- Team list shows new manager
- Manager field searchable with autocomplete

---

## Part 2: Global Escalation Settings (Admin)

**Tasks Covered:** 1.3, 3.3

### Test 2.1: Access Global Settings

**Path:** Admin → Tenant Management → [Tenant] → Escalation Settings tab

| Step | Action                          | Expected Result                                     |
| :--- | :------------------------------ | :-------------------------------------------------- |
| 1    | Navigate to tenant details      | Tabs visible: Teams, Users, **Escalation Settings** |
| 2    | Click "Escalation Settings" tab | Settings panel loads                                |
| 3    | Verify all settings visible     | Shows: Enabled, Matrix, Guardrails                  |

---

### Test 2.2: Toggle Escalation System (escalation_enabled)

| Step | Action                          | Expected Result                     |
| :--- | :------------------------------ | :---------------------------------- |
| 1    | Toggle "Escalation Enabled" OFF | Toggle changes state                |
| 2    | Click Save                      | ✅ Settings saved                   |
| 3    | Login as agent, open ticket     | Escalate button **hidden/disabled** |
| 4    | Re-enable escalation            | Escalate button returns             |

---

### Test 2.3: Configure Escalation Matrix (allowed_escalation_matrix)

| Step | Action                           | Expected Result                  |
| :--- | :------------------------------- | :------------------------------- |
| 1    | Locate matrix grid               | Grid shows teams in rows/columns |
| 2    | Check: Team A → Team B           | Cell marked as allowed           |
| 3    | Check: Team A → Team C           | Cell marked as allowed           |
| 4    | Leave: Team B → Team A unchecked | Path remains blocked             |
| 5    | Click Save                       | ✅ Matrix saved                  |

**Verify:**

- Team A agents see B and C as targets
- Team B agents do NOT see Team A

---

### Test 2.4: Set Guardrails

| Step | Action                               | Expected Result    |
| :--- | :----------------------------------- | :----------------- |
| 1    | Set "Max Escalations Per Ticket" = 2 | Field accepts 1-10 |
| 2    | Set "Cooldown Hours" = 1             | Field accepts 0-72 |
| 3    | Enable "Require Reason"              | Checkbox checked   |
| 4    | Click Save                           | ✅ Settings saved  |

---

## Part 3: Team Escalation Settings (Manager)

**Tasks Covered:** 1.2, 3.4

### Test 3.1: Access Team Settings

**Path:** Admin → Tenant → Teams → [Team A] → Escalation Settings panel

| Step | Action                               | Expected Result            |
| :--- | :----------------------------------- | :------------------------- |
| 1    | Navigate to Team A details           | Team detail page           |
| 2    | Locate "Escalation Settings" section | Panel visible with toggles |

---

### Test 3.2: Enable Agent Escalation (allow_agent_escalation)

| Step | Action                             | Expected Result  |
| :--- | :--------------------------------- | :--------------- |
| 1    | Toggle "Allow Agent Escalation" ON | Toggle enabled   |
| 2    | Click Save                         | ✅ Setting saved |

**Verify:** Agents in Team A can see Escalate button

---

### Test 3.3: Configure Allowed Targets (allowed_target_teams)

| Step | Action                                        | Expected Result                         |
| :--- | :-------------------------------------------- | :-------------------------------------- |
| 1    | In "Allowed Target Teams" multi-select        | Dropdown opens                          |
| 2    | Verify only admin-matrix-approved teams shown | Team D (not in admin matrix) NOT listed |
| 3    | Select Team B                                 | Team B added to list                    |
| 4    | Save                                          | ✅ Targets saved                        |

**Verify:**

- Dropdown only shows intersection with admin matrix
- Saving with invalid team is prevented

---

## Part 4: Agent Escalation Workflow

**Tasks Covered:** 3.1, 3.2

### Test 4.1: Escalate Ticket (Happy Path)

**Path:** Agent Portal → Tickets → [Open Ticket in Team A]

| Step | Action                                          | Expected Result                   |
| :--- | :---------------------------------------------- | :-------------------------------- |
| 1    | Open ticket assigned to Team A                  | Ticket detail                     |
| 2    | Click "Escalate" button                         | Modal opens                       |
| 3    | Verify target dropdown                          | Shows only allowed teams (Team B) |
| 4    | Select Team B                                   | Team selected                     |
| 5    | Enter reason: "Technical issue beyond L1 scope" | 10+ characters                    |
| 6    | Click "Confirm Escalation"                      | ✅ Success toast                  |

**Verify:**

- [ ] Ticket team_id = Team B
- [ ] Ticket assignee_id = NULL (in queue)
- [ ] Ticket escalation_count = 1
- [ ] Ticket escalated_from_team_id = Team A
- [ ] Ticket escalated_by_user_id = agent's ID
- [ ] SLA deadlines reset (see Part 5)

---

### Test 4.2: Agent Escalation Denied - No Permission

**Precondition:** Set Team A `allow_agent_escalation = false`

| Step | Action                    | Expected Result               |
| :--- | :------------------------ | :---------------------------- |
| 1    | Login as agent_a@test.com | Agent portal                  |
| 2    | Open ticket in Team A     | Ticket page                   |
| 3    | Look for Escalate button  | **Button hidden or disabled** |

---

### Test 4.3: Escalation Denied - Max Reached (max_escalations_per_ticket)

**Precondition:** Set `max_escalations_per_ticket = 2`, escalate ticket 2 times

| Step | Action                                | Expected Result                            |
| :--- | :------------------------------------ | :----------------------------------------- |
| 1    | Open ticket with escalation_count = 2 | Ticket page                                |
| 2    | Click Escalate, fill form, submit     | **Error: Maximum escalations (2) reached** |

---

### Test 4.4: Escalation Denied - Cooldown (escalation_cooldown_hours)

**Precondition:** Set `cooldown_hours = 24`, escalate ticket, wait 1 hour

| Step | Action                            | Expected Result                              |
| :--- | :-------------------------------- | :------------------------------------------- |
| 1    | Open recently escalated ticket    | Ticket page                                  |
| 2    | Click Escalate, fill form, submit | **Error: Wait 24 hours between escalations** |

---

### Test 4.5: Escalation Reason Required (require_escalation_reason)

**Precondition:** Set `require_escalation_reason = true`

| Step | Action                                 | Expected Result      |
| :--- | :------------------------------------- | :------------------- |
| 1    | Open ticket, click Escalate            | Modal opens          |
| 2    | Select target, leave reason < 10 chars |                      |
| 3    | Click Confirm                          | **Validation error** |
| 4    | Enter reason 10+ chars, submit         | ✅ Success           |

---

### Test 4.6: Circular Escalation Prevention

| Step | Action                              | Expected Result                                  |
| :--- | :---------------------------------- | :----------------------------------------------- |
| 1    | Escalate ticket from A → B          | Success                                          |
| 2    | As Team B agent, try escalate B → A | **Error: Cannot escalate back to original team** |

---

### Test 4.7: Manager Can Bypass Agent Permission Check

**Precondition:** Team A has `allow_agent_escalation = false`

| Step | Action                     | Expected Result                                      |
| :--- | :------------------------- | :--------------------------------------------------- |
| 1    | Login as manager of Team A | Manager portal                                       |
| 2    | Open ticket in Team A      | Ticket page                                          |
| 3    | Click Escalate             | **Modal opens** (manager bypasses agent restriction) |
| 4    | Complete escalation        | ✅ Success                                           |

---

## Part 5: SLA Reset Verification

**Tasks Covered:** 2.1, 2.3, 2.4

### Test 5.1: SLA Reset on Team Change

| Step | Action                      | Expected Result                            |
| :--- | :-------------------------- | :----------------------------------------- |
| 1    | Record ticket SLA deadlines | Note: response_due_at, resolution_due_at   |
| 2    | Escalate ticket to Team B   | Success                                    |
| 3    | Refresh ticket page         |                                            |
| 4    | Check SLA deadlines         | **Both reset to NOW + priority SLA hours** |

**Verify:** response_due_at (if no first_response_at) and resolution_due_at are recalculated.

---

### Test 5.2: SLA Reset on Assignee Change (Same Team)

| Step | Action                                  | Expected Result          |
| :--- | :-------------------------------------- | :----------------------- |
| 1    | Record ticket SLA deadlines             |                          |
| 2    | Reassign to different agent (same team) |                          |
| 3    | Check SLA                               | **Resolution SLA reset** |

**Note:** Response SLA only reset if `first_response_at IS NULL`.

---

### Test 5.3: Pending SLA Extensions Cancelled on Escalation

**Precondition:** Agent has pending SLA extension request

| Step | Action                       | Expected Result                                     |
| :--- | :--------------------------- | :-------------------------------------------------- |
| 1    | Agent requests SLA extension | Request status = "pending"                          |
| 2    | Escalate ticket to Team B    |                                                     |
| 3    | Check extension request      | **Status = "cancelled"**, review_notes shows reason |

---

### Test 5.4: Manager Manual SLA Reset

**Path:** Manager → Ticket → Actions → Reset SLA

| Step | Action                           | Expected Result               |
| :--- | :------------------------------- | :---------------------------- |
| 1    | Open ticket as manager           |                               |
| 2    | Click "Reset SLA" (if available) | Confirmation dialog           |
| 3    | Confirm reset                    | ✅ SLA deadlines recalculated |

---

## Part 6: Escalation History

**Tasks Covered:** 1.5, 3.6

### Test 6.1: View Escalation History

**Path:** Ticket Detail → Escalation History section

| Step | Action                              | Expected Result                                        |
| :--- | :---------------------------------- | :----------------------------------------------------- |
| 1    | Open a previously escalated ticket  | Ticket page                                            |
| 2    | Locate "Escalation History" section | Timeline visible                                       |
| 3    | Verify each entry shows:            |                                                        |
|      | - Escalation number                 | ✓                                                      |
|      | - From Team / To Team               | ✓                                                      |
|      | - Escalated By (name)               | ✓                                                      |
|      | - Reason                            | ✓                                                      |
|      | - Date/Time                         | ✓                                                      |
| 4    | Expand entry to see SLA snapshots   | Shows: previous/new response_due_at, resolution_due_at |

---

## Part 7: Manager Dashboard & Intra-Team Escalation

**Tasks Covered:** 1.6, 3.5

### Test 7.1: Incoming Escalations Panel

**Path:** Manager Portal → Dashboard

| Step | Action                              | Expected Result                                        |
| :--- | :---------------------------------- | :----------------------------------------------------- |
| 1    | Login as manager_b@test.com         | Manager dashboard                                      |
| 2    | Locate "Incoming Escalations" panel | Panel visible                                          |
| 3    | Verify escalated tickets listed     | Shows tickets escalated TO manager's teams             |
| 4    | Verify displayed info               | Source team, Reason, Time since escalation, SLA status |
| 5    | Click ticket                        | Navigates to ticket detail                             |

---

### Test 7.2: Request Manager Review (Intra-Team)

**Path:** Agent Portal → Ticket → Request Manager Review

| Step | Action                         | Expected Result      |
| :--- | :----------------------------- | :------------------- |
| 1    | Open ticket as agent           | Ticket page          |
| 2    | Click "Request Manager Review" | Modal opens          |
| 3    | Leave reason empty, submit     | **Validation error** |
| 4    | Enter reason, submit           | ✅ Success           |

**Verify:**

- [ ] Ticket needs_manager_review = true
- [ ] Ticket manager_review_reason populated
- [ ] Ticket manager_review_requested_at = NOW
- [ ] Manager receives notification

**Manager Side:**
| Step | Action | Expected Result |
|:-----|:-------|:----------------|
| 1 | Login as team manager | |
| 2 | Check notifications | "Manager review requested" notification |
| 3 | Open ticket | Badge shows "Needs Review" |
| 4 | Clear review flag (if feature exists) | needs_manager_review = false |

---

## Part 8: Notifications

**Tasks Covered:** 4.1

### Test 8.1: Escalation Notifications

| Event                        | Trigger                  | Recipient           | Type                       |
| :--------------------------- | :----------------------- | :------------------ | :------------------------- |
| Ticket escalated OUT of team | `escalate_ticket`        | Source team manager | `ticket_escalated`         |
| Ticket escalated INTO team   | `escalate_ticket`        | Target team manager | `escalation_received`      |
| Manager review requested     | `request_manager_review` | Team manager        | `manager_review_requested` |

**Test Steps for Each:**

1. Trigger the event
2. Login as recipient
3. Check notification bell/center
4. Verify notification text includes ticket number
5. Click notification → navigates to ticket

---

## Summary Checklist

| Feature                          | Test IDs | Tasks         | Status |
| :------------------------------- | :------- | :------------ | :----- |
| Team Manager Assignment (Create) | 1.1      | 1.1, 1.8, 1.9 | ☐      |
| Team Manager Assignment (Edit)   | 1.2      | 1.1, 1.8, 1.9 | ☐      |
| Global Escalation Toggle         | 2.2      | 1.3           | ☐      |
| Escalation Matrix Config         | 2.3      | 1.3, 3.3      | ☐      |
| Escalation Guardrails            | 2.4      | 1.3, 3.3      | ☐      |
| Team allow_agent_escalation      | 3.2      | 1.2, 3.4      | ☐      |
| Team allowed_target_teams        | 3.3      | 1.2, 3.4      | ☐      |
| Escalate Ticket (Happy Path)     | 4.1      | 3.1, 3.2      | ☐      |
| Escalation Permission Denied     | 4.2      | 3.1           | ☐      |
| Max Escalations Limit            | 4.3      | 3.1           | ☐      |
| Cooldown Period                  | 4.4      | 3.1           | ☐      |
| Reason Required                  | 4.5      | 3.1           | ☐      |
| Circular Escalation Prevention   | 4.6      | 3.1           | ☐      |
| Manager Bypass                   | 4.7      | 3.1           | ☐      |
| SLA Reset on Team Change         | 5.1      | 2.1           | ☐      |
| SLA Reset on Assignee Change     | 5.2      | 2.1           | ☐      |
| Pending Extensions Cancelled     | 5.3      | 2.3           | ☐      |
| Manual SLA Reset (Manager)       | 5.4      | 2.4           | ☐      |
| Escalation History Display       | 6.1      | 1.5, 3.6      | ☐      |
| Incoming Escalations Panel       | 7.1      | 5.x           | ☐      |
| Request Manager Review           | 7.2      | 1.6, 3.5      | ☐      |
| Escalation Notifications         | 8.1      | 4.1           | ☐      |

---

**Test Completed By:** ********\_********  
**Date:** ********\_********  
**Result:** ☐ Pass / ☐ Partial / ☐ Fail  
**Blocking Issues:** ********\_********  
**Notes:** ********\_********
