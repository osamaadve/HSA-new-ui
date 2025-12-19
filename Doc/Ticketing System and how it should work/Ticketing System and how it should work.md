# 📐 Enterprise Ticketing System Design

**Date:** 2025-12-15  
**Last Updated:** 2025-12-19  
**Prepared by:** Senior Product Engineer, Systems Analyst, and UX Strategy Expert.  
**Objective:** To design a consistent and logical enterprise ticketing model that ensures administrative configuration stability and scalability.

---

## 1. Core System Logic

The system relies on a **Declarative Logic Chain** driven entirely by the **Subcategory**, ensuring precise and systematic determination of priority and assignment.

### Approved Logical Chain

| Component       | Description & Role                                                               | Logical Relationship                                   |
| :-------------- | :------------------------------------------------------------------------------- | :----------------------------------------------------- |
| **Category**    | High-level representation of the work domain (e.g., IT, HR).                     | **Parent** of the Subcategory.                         |
| **Subcategory** | Precise identifier of the issue type (e.g., "Login Failure," "Payroll Inquiry"). | **Primary Driver** for all automated rules.            |
| **Priority**    | The urgency level automatically assigned to the case.                            | **Derived** from Subcategory rules (1:1 relationship). |
| **Dual SLA**    | Separate policies for **Response Time** and **Resolution Time**.                 | **Linked** to the defined Priority.                    |
| **Assignment**  | Automatic routing of the ticket to the appropriate team/agent.                   | **Determined** based on the requested Subcategory.     |

### Governance & Consistency Rules

- **Mandatory Auto-Priority:** The interface must prevent the creation of a Subcategory **without an associated default priority rule**.
- **Conflict Prevention:** The schema must enforce the rule **"One default priority per Subcategory"** to prevent ambiguous system configurations.
- **Dual SLA Materialization:** Both `response_due_at` and `resolution_due_at` are calculated and stored at the database level upon creation, factoring in Timezones and Working Hours.

### Dual SLA System (Updated 2025-12-19)

The system now implements **separate tracking** for Response Time SLA and Resolution Time SLA:

| SLA Type           | Definition                       | Tracked By                                                        |
| :----------------- | :------------------------------- | :---------------------------------------------------------------- |
| **Response SLA**   | Time to first agent response     | `response_due_at` column, cleared when `first_response_at` is set |
| **Resolution SLA** | Time to fully resolve the ticket | `resolution_due_at` column, checked against `resolved_at`         |

**Database Trigger Logic:**

```sql
-- On ticket creation with priority_id:
response_due_at := NOW() + (priority.response_time_hours || ' hours')::INTERVAL
resolution_due_at := NOW() + (priority.resolution_time_hours || ' hours')::INTERVAL
sla_deadline := resolution_due_at  -- Backward compatibility
```

---

## 2. Admin Interface: Company Settings

This interface controls **Global Behaviors** and core definitions that affect all tickets and teams.

### Global & Mandatory Settings

| Setting                         | Professional Description                                                         | Governance Impact                                                                                                    |
| :------------------------------ | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| **Priority Definitions**        | Define and name key priority levels (e.g., Critical, High, Medium, Low).         | Defines the core concepts used to link SLA policies.                                                                 |
| **SLA Frameworks**              | Assign Response and Resolution time policies for each priority level (in hours). | Determines the time value used to calculate the deadline ($NOW() + \text{SLA Hours}$).                               |
| **Business Hours & Escalation** | Define official working days/hours and holiday exceptions.                       | Excludes non-working time from SLA calculations. Defines auto-escalation rules (e.g., at 50% SLA elapsed).           |
| **Priority Mode (UX)**          | Choose how the priority field appears to the end-user or agent.                  | Controls if priority is **Fully Automated**, **Semi-Automated** (suggested with override), or **Restricted Manual**. |

---

## 3. Admin Interface: Ticket Settings

This interface allows administrators to configure the hierarchical structure and link logical rules.

### Enforced Configuration Flow

The UI must enforce a specific configuration order to guarantee logical consistency:

1.  **Hierarchy Creation (Categories & Subcategories):**
    - Create the **Parent Category** first.
    - Create **Subcategories** under the parent, including an active status field (`is_active`).
2.  **Priority Mapping:**
    - For every subcategory, the admin must select a **Default Priority** from the list defined in Company Settings.
    - **Visual Warning:** The system should display a warning icon (⚠️) if the selected priority is not yet linked to a time-based SLA policy.
3.  **Assignment Rule Configuration:**
    - Link the subcategory directly to the responsible **Work Team** or **Skill Group**.
    - Support advanced distribution rules (e.g., `round_robin` or least-loaded) within team settings.

### UX & Governance Considerations

- **Declarative Display:** The UI should be "narrative"; every setting must have a clear description explaining **"What will happen to this ticket automatically?"**.
- **Visible Dependencies:** Use strong visual cues (icons, links) to show dependencies (e.g., when editing a priority, show: "This change will affect 7 linked subcategories").
- **SLA Breach Protection:** When attempting to change the priority of an active ticket, a warning confirmation must appear showing the **new SLA date/time** and alerting the agent if the change results in an immediate breach.

### Category Management Data Integrity (Added 2025-12-19)

The system enforces strict data integrity rules for category management:

| Rule                              | Enforcement Layer         | Implementation                              |
| :-------------------------------- | :------------------------ | :------------------------------------------ |
| **Subcategory requires Priority** | Database + API + RPC + UI | CHECK constraint + validation at all layers |
| **Priority deletion protection**  | Database + API            | `ON DELETE RESTRICT` + dependency check     |
| **Explicit category type**        | UI                        | Root/Subcategory toggle with icons          |

**Database Constraint:**

```sql
CONSTRAINT subcategory_requires_priority
CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)
```

**Priority Deletion Protection:**

- API returns `409 Conflict` if priority has subcategories depending on it
- FK uses `ON DELETE RESTRICT` to prevent orphaning at database level

---

## 4. Ticket Lifecycle and Impact

| Lifecycle Stage         | Setting Change Impact                                                                                           | Transition Rules & Impact                                                                                                             |
| :---------------------- | :-------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| **New Ticket Creation** | **Full Impact:** All Subcategory rules (Priority, SLA, Assignment) are applied immediately.                     | **Logic:** Ensures priority and assignment are set before hitting the queue, reducing manual triaging time.                           |
| **Active/Open Tickets** | **Priority Change:** System recalculates `sla_deadline` immediately based on the new priority (risk of breach). | **Protection:** Changes to _Priority Settings_ should ideally only affect **future tickets** to avoid sudden historical SLA breaches. |
| **Resolved Tickets**    | **No Impact:** Resolved tickets maintain a frozen `sla_deadline` record for auditing purposes.                  | **Governance:** SLA cannot be recalculated for a closed ticket, ensuring historical data integrity.                                   |

---

## 5. SLA Extension Workflow (Added 2025-12-19)

Agents can request deadline extensions when they need more time to resolve complex issues.

### Extension Request Flow

```
Agent → Request Extension → Manager Review → Approve/Reject → Update Deadline
```

| Step           | Actor   | Action                                          | Outcome                                          |
| :------------- | :------ | :---------------------------------------------- | :----------------------------------------------- |
| **1. Request** | Agent   | Submits extension request with reason and hours | Creates pending request, notifies managers       |
| **2. Review**  | Manager | Reviews reason, approves or rejects with notes  | Updates request status                           |
| **3. Apply**   | System  | If approved, extends the deadline automatically | `response_due_at` or `resolution_due_at` updated |
| **4. Notify**  | System  | Notifies agent of decision                      | Agent receives approval/rejection notification   |

### Extension Request Table

```sql
sla_extension_requests (
    ticket_id, requested_by, extension_type,  -- 'response' or 'resolution'
    original_deadline, requested_deadline, extension_hours,
    reason, status,  -- 'pending', 'approved', 'rejected', 'cancelled'
    reviewed_by, review_notes, reviewed_at
)
```

---

## 6. Escalation Thresholds (Added 2025-12-19)

The system uses configurable thresholds from `business_settings.escalation_thresholds`:

| Threshold         | Default | Trigger                                   |
| :---------------- | :------ | :---------------------------------------- |
| **Warning**       | 50%     | SLA timer turns amber, agent notification |
| **Critical**      | 80%     | SLA timer turns red, urgent notification  |
| **Auto-Escalate** | 100%    | Ticket auto-escalated to manager          |

### Notification Types

| Type                      | Description                               |
| :------------------------ | :---------------------------------------- |
| `response_sla_warning`    | Response deadline at warning threshold    |
| `response_sla_breach`     | Response deadline passed                  |
| `resolution_sla_warning`  | Resolution deadline at warning threshold  |
| `resolution_sla_critical` | Resolution deadline at critical threshold |
| `resolution_sla_breach`   | Resolution deadline passed                |
| `extension_requested`     | Agent requested SLA extension             |
| `extension_approved`      | Manager approved extension                |
| `extension_rejected`      | Manager rejected extension                |

---

## 7. SLA Analytics Dashboard (Added 2025-12-19)

Managers have access to comprehensive SLA analytics:

### Metrics Available

- **Overall Compliance Rate**: Response and Resolution SLA compliance percentages
- **Performance by Priority**: SLA metrics broken down by priority level
- **Performance by Agent**: Agent-level SLA compliance comparison
- **Trend Analysis**: Historical SLA trends (daily/weekly/monthly)
- **Extension Statistics**: Approval rates, average extension hours

### RPC Functions

| Function                            | Purpose                      |
| :---------------------------------- | :--------------------------- |
| `get_sla_compliance_stats()`        | Overall compliance metrics   |
| `get_sla_performance_by_priority()` | Per-priority breakdown       |
| `get_sla_performance_by_agent()`    | Agent performance comparison |
| `get_sla_trends()`                  | Historical trend data        |
| `get_extension_analytics()`         | Extension request statistics |

---

## 8. UI Components (Added 2025-12-19)

### Dual SLA Timer

The `DualSLATimer` component displays both response and resolution SLA status:

- **Compact Mode**: For tables/lists - shows colored badges with time remaining
- **Full Mode**: For ticket details - shows progress bars, deadlines, extension button

### Manager Pages

| Page              | Path                     | Purpose                                                 |
| :---------------- | :----------------------- | :------------------------------------------------------ |
| **SLA Settings**  | `/manager-sla-settings`  | Configure thresholds, business hours, review extensions |
| **SLA Analytics** | `/manager-sla-analytics` | View compliance dashboards and reports                  |

---

## 9. Conclusion and Validation

The designed model is **logically sound**, **admin-friendly**, and **scalable** because it:

1.  **Reduces Management Complexity:** Consolidates the primary engine into the Subcategory, minimizing configuration points.
2.  **Ensures Automation:** Enforces assignment and SLA calculation at the moment of creation, reducing reliance on manual agent judgment.
3.  **Enhances Consistency:** The admin interface requires elements to be created in a logical sequence (Priority before SLA), preventing configuration gaps.
4.  **Separates SLA Types:** Tracks Response and Resolution SLAs independently for accurate compliance reporting.
5.  **Enables Flexibility:** Extension workflow allows agents to request more time with manager approval.
6.  **Provides Visibility:** Analytics dashboard gives managers real-time insight into SLA performance.
