# 📐 Enterprise Ticketing System Design

**Date:** 2025-12-15  
**Prepared by:** Senior Product Engineer, Systems Analyst, and UX Strategy Expert.  
**Objective:** To design a consistent and logical enterprise ticketing model that ensures administrative configuration stability and scalability.

---

## 1. Core System Logic

The system relies on a **Declarative Logic Chain** driven entirely by the **Subcategory**, ensuring precise and systematic determination of priority and assignment.

### Approved Logical Chain

| Component | Description & Role | Logical Relationship |
| :--- | :--- | :--- |
| **Category** | High-level representation of the work domain (e.g., IT, HR). | **Parent** of the Subcategory. |
| **Subcategory** | Precise identifier of the issue type (e.g., "Login Failure," "Payroll Inquiry"). | **Primary Driver** for all automated rules. |
| **Priority** | The urgency level automatically assigned to the case. | **Derived** from Subcategory rules (1:1 relationship). |
| **SLA** | Binding time policy for Response and Resolution. | **Linked** to the defined Priority. |
| **Assignment** | Automatic routing of the ticket to the appropriate team/agent. | **Determined** based on the requested Subcategory. |

### Governance & Consistency Rules

* **Mandatory Auto-Priority:** The interface must prevent the creation of a Subcategory **without an associated default priority rule**.
* **Conflict Prevention:** The schema must enforce the rule **"One default priority per Subcategory"** to prevent ambiguous system configurations.
* **SLA Materialization:** The `sla_deadline` is calculated and materialized (stored) at the database level upon creation, factoring in Timezones and Working Hours.

---

## 2. Admin Interface: Company Settings

This interface controls **Global Behaviors** and core definitions that affect all tickets and teams.

### Global & Mandatory Settings

| Setting | Professional Description | Governance Impact |
| :--- | :--- | :--- |
| **Priority Definitions** | Define and name key priority levels (e.g., Critical, High, Medium, Low). | Defines the core concepts used to link SLA policies. |
| **SLA Frameworks** | Assign Response and Resolution time policies for each priority level (in hours). | Determines the time value used to calculate the deadline ($NOW() + \text{SLA Hours}$). |
| **Business Hours & Escalation** | Define official working days/hours and holiday exceptions. | Excludes non-working time from SLA calculations. Defines auto-escalation rules (e.g., at 50% SLA elapsed). |
| **Priority Mode (UX)** | Choose how the priority field appears to the end-user or agent. | Controls if priority is **Fully Automated**, **Semi-Automated** (suggested with override), or **Restricted Manual**. |

---

## 3. Admin Interface: Ticket Settings

This interface allows administrators to configure the hierarchical structure and link logical rules.

### Enforced Configuration Flow

The UI must enforce a specific configuration order to guarantee logical consistency:

1.  **Hierarchy Creation (Categories & Subcategories):**
    * Create the **Parent Category** first.
    * Create **Subcategories** under the parent, including an active status field (`is_active`).
2.  **Priority Mapping:**
    * For every subcategory, the admin must select a **Default Priority** from the list defined in Company Settings.
    * **Visual Warning:** The system should display a warning icon (⚠️) if the selected priority is not yet linked to a time-based SLA policy.
3.  **Assignment Rule Configuration:**
    * Link the subcategory directly to the responsible **Work Team** or **Skill Group**.
    * Support advanced distribution rules (e.g., `round_robin` or least-loaded) within team settings.

### UX & Governance Considerations

* **Declarative Display:** The UI should be "narrative"; every setting must have a clear description explaining **"What will happen to this ticket automatically?"**.
* **Visible Dependencies:** Use strong visual cues (icons, links) to show dependencies (e.g., when editing a priority, show: "This change will affect 7 linked subcategories").
* **SLA Breach Protection:** When attempting to change the priority of an active ticket, a warning confirmation must appear showing the **new SLA date/time** and alerting the agent if the change results in an immediate breach.

---

## 4. Ticket Lifecycle and Impact

| Lifecycle Stage | Setting Change Impact | Transition Rules & Impact |
| :--- | :--- | :--- |
| **New Ticket Creation** | **Full Impact:** All Subcategory rules (Priority, SLA, Assignment) are applied immediately. | **Logic:** Ensures priority and assignment are set before hitting the queue, reducing manual triaging time. |
| **Active/Open Tickets** | **Priority Change:** System recalculates `sla_deadline` immediately based on the new priority (risk of breach). | **Protection:** Changes to *Priority Settings* should ideally only affect **future tickets** to avoid sudden historical SLA breaches. |
| **Resolved Tickets** | **No Impact:** Resolved tickets maintain a frozen `sla_deadline` record for auditing purposes. | **Governance:** SLA cannot be recalculated for a closed ticket, ensuring historical data integrity. |

---

## 5. Conclusion and Validation

The designed model is **logically sound**, **admin-friendly**, and **scalable** because it:

1.  **Reduces Management Complexity:** Consolidates the primary engine into the Subcategory, minimizing configuration points.
2.  **Ensures Automation:** Enforces assignment and SLA calculation at the moment of creation, reducing reliance on manual agent judgment.
3.  **Enhances Consistency:** The admin interface requires elements to be created in a logical sequence (Priority before SLA), preventing configuration gaps.