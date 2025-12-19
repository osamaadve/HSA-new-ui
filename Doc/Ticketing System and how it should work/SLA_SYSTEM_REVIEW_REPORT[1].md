
{
# Prompt

Act as a Senior System Architect and SLA Domain Expert.

Your task is to perform a full-system review to ensure the Ticketing System correctly and completely supports:

- Response Time SLA
- Resolution Time SLA
- Controlled Extension of Resolution Time

This is a REVIEW and ANALYSIS task, not direct implementation.

Primary Objectives:

1. SLA Coverage Validation
   - Verify that the system clearly distinguishes between:
     - SLA for Response Time
     - SLA for Resolution Time
   - Ensure both SLAs are:
     - Persisted in the database
     - Calculated correctly
     - Tracked independently throughout the ticket lifecycle

2. Resolution Time Extension Capability
   - Assess whether the system supports allowing an Agent to request an extension for the Resolution SLA.
   - If not fully supported, identify:
     - Required data fields
     - Approval workflow (Agent → Manager)
     - Status transitions
     - Audit trail requirements
   - Define constraints:
     - Who can request an extension
     - Who can approve or reject it
     - Maximum extension limits
     - Impact on SLA breach calculations

3. SLA Breach Detection & Notifications

   A. Resolution Time SLA
   - Verify that the system detects Resolution SLA breaches.
   - Ensure notifications are triggered for:
     - Assigned Agent
     - Team Manager
   - Check whether escalation actions exist or should exist after breach.

   B. Response Time SLA
   - Verify breach detection for Response Time SLA.
   - Ensure notifications are triggered for:
     - Assigned Agent
     - Team
     - Manager (if applicable)

4. Escalation & Automation Settings
   - Verify the existence of configurable settings that control:
     - Automatic escalation to Manager upon SLA breach
     - Separate rules for Response SLA vs Resolution SLA
     - Threshold-based escalation (warning / critical / breach)
   - Identify missing settings or configuration gaps.

5. System-Wide Impact Analysis
   - Identify all affected areas that must support or be updated for full SLA compliance, including but not limited to:
     - Database schema
     - Backend APIs
     - Edge / background jobs
     - Notification system (email, in-app, push, etc.)
     - Admin settings UI
     - Agent dashboard
     - Ticket timeline & audit logs
     - Reporting & analytics
     - Permissions & role-based access control

6. Consistency & Integrity Checks
   - Ensure SLA logic is:
     - Consistent across UI, API, and database
     - Enforced both client-side and server-side
   - Detect any silent assumptions or partial implementations that could lead to incorrect SLA behavior.

Output Requirements:
- Produce a structured review report that includes:
  - ✅ Existing and correctly implemented SLA-related features
  - ❌ Missing or incomplete SLA features
  - ⚠️ High-risk gaps or inconsistencies
- For each identified gap:
  - Explain WHY it matters
  - Identify WHICH layer is affected (DB / API / UI / Logic / Settings)
  - Describe the EXPECTED correct behavior at a conceptual level
- Suggest additional features or safeguards that are logically required to fully support SLA Response & Resolution workflows.
- Do NOT write code unless explicitly requested.

Mindset:
Think like a system auditor validating an enterprise-grade SLA engine, ensuring reliability, traceability, and operational clarity.



}


# SLA System Review Report
## Enterprise Ticketing System - Complete SLA Analysis

**Review Date:** December 19, 2025  
**Reviewer Role:** Senior System Architect & SLA Domain Expert  

---

## Executive Summary

This comprehensive audit evaluates the Ticketing System's SLA (Service Level Agreement) implementation across database, API, edge functions, and UI layers. The review identifies **critical gaps** in Response vs Resolution SLA distinction, extension request workflows, and escalation configuration.

| Metric | Status | Notes |
|--------|--------|-------|
| Response Time SLA | ⚠️ Partial | DB fields exist but not fully tracked separately |
| Resolution Time SLA | ⚠️ Partial | `resolution_time_hours` exists but unused in calculations |
| Extension Workflow | ❌ Missing | Only manager override exists; no agent request flow |
| Breach Detection | ✅ Implemented | Edge function + RPC functions operational |
| Notifications | ✅ Implemented | Multi-channel (email, push, SMS, in-app) |
| Escalation Settings UI | ❌ Missing | No admin UI to configure thresholds |

---

## 1. SLA Coverage Validation

### 1.1 Current Database Schema Analysis

#### tickets table SLA-related columns:
| Column | Type | Purpose | Status |
|--------|------|---------|--------|
| `sla_deadline` | TIMESTAMPTZ | Primary SLA deadline | ✅ Used |
| `response_due_at` | TIMESTAMPTZ | Response time deadline | ⚠️ **Set = sla_deadline** |
| `resolution_due_at` | TIMESTAMPTZ | Resolution time deadline | ❌ **Never populated** |
| `first_response_at` | TIMESTAMPTZ | Tracks first agent response | ✅ Exists |
| `resolved_at` | TIMESTAMPTZ | Resolution timestamp | ✅ Exists |

#### ticket_priorities table SLA columns:
| Column | Type | Purpose | Status |
|--------|------|---------|--------|
| `sla_hours` | INTEGER | Generic SLA hours | ✅ Used in calculations |
| `response_time_hours` | INTEGER | Time for first response | ⚠️ Used but conflated with `sla_deadline` |
| `resolution_time_hours` | INTEGER | Time for full resolution | ❌ **Never used** |

> [!CAUTION]
> **Critical Issue:** The SLA trigger (`tr_set_sla_deadline`) sets both `sla_deadline` AND `response_due_at` to the same value calculated from `response_time_hours`. The `resolution_due_at` is never calculated or populated.

### 1.2 Response Time vs Resolution Time - Gap Analysis

**Current Behavior (from trigger line 58-59):**
```sql
NEW.sla_deadline := NOW() + (v_response_hours || ' hours')::INTERVAL;
NEW.response_due_at := NEW.sla_deadline;  -- ❌ Same value!
```

**Expected Behavior:**
- `response_due_at` = `created_at` + `response_time_hours`
- `resolution_due_at` = `created_at` + `resolution_time_hours`  
- These should be tracked **independently**

### ❌ Missing: Separate SLA Tracking

| Feature | Expected | Current | Gap |
|---------|----------|---------|-----|
| Separate Response SLA Timer | Yes | No | UI shows only one deadline |
| Separate Resolution SLA Timer | Yes | No | `resolution_due_at` not calculated |
| Response SLA Breach Detection | Yes | Partial | Only checked in `getSLAStatus()` edge function |
| Resolution SLA Breach Detection | Yes | No | Not implemented |

---

## 2. Resolution Time Extension Capability

### 2.1 Current Implementation

| Component | Exists | Location |
|-----------|--------|----------|
| `override_sla` SQL function | ✅ | `supabase/migrations/_legacy/20241207000003_manager_actions.sql` |
| Override SLA API | ✅ | `apps/admin/app/api/manager/tickets/[id]/override-sla/route.ts` |
| Audit Trail | ✅ | Stored in `metadata` jsonb + `audit_logs` table |
| Extension Request Table | ❌ | **Missing** |
| Agent Extension Request API | ❌ | **Missing** |
| Extension Approval Workflow | ❌ | **Missing** |

### 2.2 Current Override Flow (Manager Only)

```mermaid
sequenceDiagram
    participant M as Manager
    participant API as Override API
    participant DB as Database
    
    M->>API: POST /override-sla
    Note right of M: {new_deadline, reason}
    API->>DB: RPC override_sla()
    DB->>DB: Update sla_deadline
    DB->>DB: Store in metadata
    DB->>DB: Insert audit_log
    DB-->>API: Success
    API-->>M: Ticket updated
```

### ❌ Missing: Extension Request Workflow

**Required Components for Agent Extension Requests:**

#### A. Database Schema Required
```sql
-- sla_extension_requests table (PROPOSED)
CREATE TABLE sla_extension_requests (
    id UUID PRIMARY KEY,
    ticket_id UUID REFERENCES tickets(id),
    requested_by UUID REFERENCES users(id),  -- Agent
    approved_by UUID REFERENCES users(id),   -- Manager (NULL = pending)
    original_deadline TIMESTAMPTZ NOT NULL,
    requested_deadline TIMESTAMPTZ NOT NULL,
    extension_hours INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR CHECK (status IN ('pending', 'approved', 'rejected')),
    response_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    responded_at TIMESTAMPTZ
);
```

#### B. Constraints Required
| Constraint | Rule |
|------------|------|
| Who can request | `support_agent`, `support_manager` |
| Who can approve | `support_manager` only |
| Maximum extension | Should be configurable per priority |
| Max extensions per ticket | Should be limited (e.g., 2-3 times) |

#### C. Status Transitions
```
PENDING → APPROVED → sla_deadline updated
PENDING → REJECTED → no change, notification to agent
```

#### D. Audit Trail Requirements
- Log all requests, approvals, rejections
- Capture original vs extended deadline
- Track number of extensions per ticket
- Include in ticket timeline/history

---

## 3. SLA Breach Detection & Notifications

### 3.1 Resolution Time SLA

| Feature | Status | Implementation |
|---------|--------|----------------|
| Breach Detection | ✅ | `supabase/functions/sla-management/index.ts` (`checkSLABreaches()`) |
| Agent Notification | ✅ | Via notifications edge function |
| Manager Notification | ✅ | All managers notified on breach |
| Escalation Actions | ⚠️ Partial | `auto_escalate_enabled` flag exists but no action |

**Current Breach Detection Logic (from sla-management/index.ts):**
```typescript
if (timeRemaining < 0) {
  status = 'breached'
  escalationLevel = Math.floor(Math.abs(timeRemaining) / 60) + 1
  breachedTickets.push(ticket)
} else if (timeRemaining <= 60) { // At risk if < 1 hour
  status = 'at_risk'
  atRiskTickets.push(ticket)
}
```

### 3.2 Response Time SLA

| Feature | Status | Implementation |
|---------|--------|----------------|
| Breach Detection | ⚠️ Partial | Only in `getSLAStatus()`, not in batch checks |
| Agent Notification | ❌ Missing | Not implemented separately |
| Team Notification | ❌ Missing | Not implemented |
| Manager Notification | ❌ Missing | Not implemented |

**Current Response SLA Check (sla-management/index.ts line 515-521):**
```typescript
let responseStatus = 'pending'
if (ticket.first_response_at) {
  const responseDeadline = new Date(created + (2 * 60 * 60 * 1000)) // ❌ Hardcoded 2 hours!
  responseStatus = responseTime <= responseDeadline ? 'met' : 'missed'
}
```

> [!WARNING]
> **Response SLA uses hardcoded 2-hour deadline** instead of `response_time_hours` from priority!

### ❌ Missing Notification Types for Response SLA

| Required | Current |
|----------|---------|
| `response_sla_warning` | ❌ Not defined |
| `response_sla_breach` | ❌ Not defined |

---

## 4. Escalation & Automation Settings

### 4.1 Database Configuration Exists

The `business_settings` table (defined in `20251217100000_complete_phase1_schema.sql`) includes escalation configuration:

```sql
escalation_thresholds JSONB NOT NULL DEFAULT '{
  "warning_percent": 50,
  "critical_percent": 80,
  "auto_escalate_percent": 100
}'::jsonb,
auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
escalate_notify_requester BOOLEAN NOT NULL DEFAULT false
```

### 4.2 Current Implementation Gaps

| Setting | DB Field | API | UI | Used in Logic |
|---------|----------|-----|----|----|
| Warning threshold | ✅ | ⚠️ | ❌ | ❌ Hardcoded 1 hour |
| Critical threshold | ✅ | ⚠️ | ❌ | ❌ Hardcoded 30 min |
| Auto-escalate percent | ✅ | ⚠️ | ❌ | ❌ Not used |
| Escalate to manager | ✅ | ⚠️ | ❌ | ❌ Not used |
| Notify requester | ✅ | ⚠️ | ❌ | ❌ Not used |

> [!IMPORTANT]
> **Critical Gap:** The `business_settings` table has escalation configuration that is **completely ignored** by the SLA check logic. The edge functions use hardcoded thresholds instead of reading from settings.

### ❌ Missing: Admin Settings UI

No admin interface exists to configure:
- Working hours & holidays (affects SLA calculation)
- Escalation thresholds (warning/critical percentages)
- Auto-escalation behavior
- Separate rules for Response vs Resolution SLA

### ❌ Missing: Per-Priority Escalation Rules

Current system has global settings but lacks:
- Priority-specific escalation thresholds
- Priority-specific auto-assignment on escalation
- Different escalation paths based on priority

---

## 5. System-Wide Impact Analysis

### 5.1 Components Requiring Updates

| Layer | Component | Required Changes |
|-------|-----------|-----------------|
| **Database** | tickets table | Calculate & populate `resolution_due_at` |
| **Database** | New table | `sla_extension_requests` |
| **Database** | Trigger | Update `tr_set_sla_deadline` for resolution SLA |
| **Backend API** | New endpoints | Extension request/approve/reject |
| **Backend API** | Existing endpoints | Read escalation settings from DB |
| **Edge Functions** | sla-management | Separate Response vs Resolution breach detection |
| **Edge Functions** | notifications | Add `response_sla_breach`, `response_sla_warning` |
| **UI Components** | SLA Timer | Show dual timers (response + resolution) |
| **Admin UI** | New page | Escalation & SLA settings configuration |
| **Agent Dashboard** | Extension requests | UI to request extension |
| **Manager Dashboard** | Approval queue | UI to approve/reject extensions |
| **Ticket Timeline** | Audit events | Show SLA overrides, extension history |
| **Reports** | Analytics | Resolution vs Response SLA compliance rates |
| **Permissions** | RBAC | Extension request/approve permissions |

### 5.2 Affected Files by Layer

#### Database/Migrations:
- [ ] New migration: `sla_extension_requests` table
- [ ] Update trigger: separate response/resolution calculation
- [ ] New RPC: `request_sla_extension`, `approve_extension`, `reject_extension`

#### Edge Functions:
- [ ] `supabase/functions/sla-management/index.ts` - Add resolution SLA checks
- [ ] `supabase/functions/sla-prediction/index.ts` - Consider resolution impact
- [ ] `supabase/functions/notifications/index.ts` - New notification types

#### Admin App:
- [ ] `apps/admin/components/shared/sla/sla-timer.tsx` - Dual timer support
- [ ] `apps/admin/components/shared/sla/sla-badge.tsx` - Dual badge variant
- [ ] `apps/admin/lib/types/ticket.ts` - Add `resolution_due_at` to type
- [ ] New: Extension request modal component
- [ ] New: SLA settings admin page

---

## 6. Consistency & Integrity Checks

### 6.1 Detected Inconsistencies

| Issue | Severity | Description |
|-------|----------|-------------|
| `sla_deadline` = `response_due_at` | 🔴 High | No distinction between response & resolution |
| Hardcoded thresholds | 🔴 High | Edge functions ignore `business_settings` |
| Hardcoded 2-hour response | 🔴 High | `getSLAStatus()` doesn't read from priority |
| `resolution_time_hours` unused | 🟠 Medium | Column exists but never used |
| No Response SLA breach notification | 🟠 Medium | Only resolution breach notified |
| TypeScript missing `resolution_due_at` | 🟡 Low | Type doesn't reflect DB column |

### 6.2 Silent Assumptions Found

1. **Assumption:** Response time = SLA deadline
   - **Reality:** These should be different concepts

2. **Assumption:** All breaches are resolution breaches
   - **Reality:** Response SLA should be tracked separately

3. **Assumption:** Managers override SLA directly
   - **Reality:** Agents should be able to request extensions

4. **Assumption:** Escalation settings are read-only defaults
   - **Reality:** Should be configurable per tenant

---

## 7. Feature Summary

### ✅ Existing & Correctly Implemented

| Feature | Implementation |
|---------|----------------|
| Priority-based SLA hours | Stored in `ticket_priorities.sla_hours` |
| SLA deadline calculation | Trigger on ticket INSERT |
| Business hours awareness | Edge function supports working hours |
| Holiday exclusions | `business_settings.holiday_dates` |
| SLA breach detection | `check_sla_breaches()` in edge function |
| Multi-channel notifications | Email, Push, SMS, In-app |
| Manager SLA override | `override_sla()` RPC with audit |
| Audit logging | `audit_logs` table captures changes |
| SLA Timer UI component | Real-time countdown display |

### ❌ Missing or Incomplete Features

| Feature | Priority | Impact |
|---------|----------|--------|
| Separate Response SLA tracking | 🔴 Critical | False compliance metrics |
| Resolution SLA calculation | 🔴 Critical | `resolution_due_at` never set |
| Extension request workflow | 🔴 Critical | Agents cannot request extensions |
| Escalation settings UI | 🟠 High | Settings exist but no UI |
| Use configured thresholds | 🟠 High | Hardcoded values used |
| Response SLA notifications | 🟠 High | No separate notification type |
| Dual SLA Timer display | 🟡 Medium | UI shows only one deadline |
| Per-priority escalation rules | 🟡 Medium | Only global settings |
| Extension history in timeline | 🟡 Medium | Override logged but not displayed |

### ⚠️ High-Risk Gaps

| Gap | Risk | Mitigation Required |
|-----|------|---------------------|
| Response/Resolution conflation | Incorrect SLA compliance reporting | Separate tracking logic |
| No extension approval workflow | Managers must directly edit deadlines | Full workflow implementation |
| Hardcoded thresholds | Settings table is useless | Read from `business_settings` |
| No Response SLA breach alerts | Missed first-response commitments | New notification type |

---

## 8. Recommendations

### Phase 1: Immediate Priorities

1. **Fix SLA Trigger** - Calculate `response_due_at` and `resolution_due_at` separately based on respective priority hours
2. **Update Edge Functions** - Read thresholds from `business_settings` instead of hardcoded values
3. **Add Response SLA Breach Notification** - Create new `response_sla_breach` and `response_sla_warning` notification types

### Phase 2: Short-Term

4. **Create Extension Request System**
   - New `sla_extension_requests` table
   - Agent request API endpoints
   - Manager approval/rejection API
   - UI components for both roles

5. **Build Admin SLA Settings Page**
   - Configure escalation thresholds
   - Set working hours and holidays
   - Per-priority settings

6. **Update SLA Timer Component**
   - Show dual timers (response + resolution)
   - Visual distinction between both SLAs

### Phase 3: Medium-Term

7. **Add Extension History to Timeline** - Display SLA changes in ticket activity
8. **Create SLA Compliance Analytics Dashboard** - Response vs Resolution metrics
9. **Implement Per-Priority Escalation Rules** - Different paths for different priorities

---

## Appendix: Key File References

| File | Purpose |
|------|---------|
| `supabase/migrations/20251217160000_sla_materialization_trigger.sql` | SLA deadline trigger |
| `supabase/functions/sla-management/index.ts` | Main SLA edge function (715 lines) |
| `supabase/functions/sla-prediction/index.ts` | Priority change impact prediction |
| `supabase/functions/notifications/index.ts` | Notification dispatch (540 lines) |
| `supabase/migrations/_legacy/20241212000004_notification_helpers.sql` | SLA notification RPC functions |
| `supabase/migrations/_legacy/20241207000003_manager_actions.sql` | Override SLA function |
| `apps/admin/app/api/manager/tickets/[id]/override-sla/route.ts` | Manager override API |
| `apps/admin/app/api/manager/sla-check/route.ts` | SLA status check API |
| `apps/admin/components/shared/sla/sla-timer.tsx` | SLA countdown UI (112 lines) |
| `apps/admin/components/shared/sla/sla-badge.tsx` | SLA badge component (52 lines) |
| `supabase/migrations/20251217100000_complete_phase1_schema.sql` | business_settings table |
| `apps/admin/lib/types/ticket.ts` | TypeScript ticket type definitions |
| `scripts/sync-tenant-schema.sql` | Tenant schema sync (includes SLA columns) |

---

## Conclusion

The Ticketing System has a **functional foundation** for SLA management but requires significant enhancements to achieve enterprise-grade compliance. The most critical issues are:

1. **Response and Resolution SLAs are conflated** into a single deadline
2. **Extension workflow is missing** - no agent request capability
3. **Configuration is ignored** - hardcoded thresholds override database settings

Addressing Phase 1 recommendations should be prioritized to ensure accurate SLA tracking and compliance reporting before expanding functionality.

---

*Report generated by system architecture audit - December 19, 2025*
