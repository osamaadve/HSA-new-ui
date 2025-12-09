# Backend Requirements Report: Manager Tickets & Conversations Features

**Document Version:** 1.0  
**Date:** December 9, 2025  
**Prepared For:** Backend Development Team  
**Prepared By:** Frontend Development Team  

---

## Executive Summary

This report outlines the recent frontend implementations for the Manager Tickets and Manager Conversations modules, along with the required backend API endpoints and database modifications needed to make these features fully operational. All UI components are complete and tested, pending backend integration.

---
ع
## Table of Contents

1. [Overview of Implemented Features](#1-overview-of-implemented-features)
2. [Advanced Filters Module](#2-advanced-filters-module)
3. [Ticket Actions Menu Updates](#3-ticket-actions-menu-updates)
4. [Required Backend Implementations](#4-required-backend-implementations)
5. [API Specifications](#5-api-specifications)
6. [Database Considerations](#6-database-considerations)
7. [Testing Requirements](#7-testing-requirements)
8. [Implementation Priority](#8-implementation-priority)

---

## 1. Overview of Implemented Features

### 1.1 Completed Frontend Work

The following features have been fully implemented on the frontend:

1. **Advanced Filters Component** (`apps/admin/components/shared/advanced-filters.tsx`)
   - Multi-select for Status and Priority
   - Single-select for Assigned Agent
   - Database-driven filter options
   - Collapsible UI with active filter badges

2. **Manager Tickets Page Updates** (`apps/admin/app/(manager)/manager-tickets/page.tsx`)
   - Integrated advanced filters
   - Side-by-side search and filter layout
   - Real-time data from database for priorities

3. **Manager Conversations Actions Menu** (`apps/admin/app/(manager)/manager-conversations/page.tsx`)
   - Removed: "Claim Conversation" and "Escalate" options
   - Added: "Change Priority" option
   - Enhanced: Reassignment dialog with agent workload display

### 1.2 Current Status

| Feature | Frontend | Backend | Status |
|---------|----------|---------|--------|
| Advanced Filters UI | ✅ Complete | 🟡 Partial | Needs API updates |
| Priority Change Dialog | ✅ Complete | ❌ Missing | Needs implementation |
| Smart Reassignment | ✅ Complete | ❌ Missing | Needs implementation |
| Database-driven Filters | ✅ Complete | ✅ Complete | Operational |

---

## 2. Advanced Filters Module

### 2.1 Implementation Details

**Location:** `apps/admin/components/shared/advanced-filters.tsx`

**Features:**
- Multi-select dropdowns for Status and Priority using Command + Popover pattern
- Single-select dropdown for Agent assignment
- Active filter badges with individual remove capability
- "Clear All" functionality
- Real-time data fetching from APIs

### 2.2 Current API Integration

**Status Options:**
- Currently using hardcoded configuration (`statusConfig`)
- Values: `open`, `in_progress`, `pending`, `resolved`, `closed`
- **Note:** These are system-level statuses and should remain in the frontend configuration

**Priority Options:**
- ✅ Successfully integrated with `/api/manager/priorities`
- Fetches dynamic priority list from database
- Displays: name, level, color

**Agent Options:**
- ✅ Successfully integrated with `/api/manager/team`
- Fetches active agents from database
- Displays: name, email

### 2.3 Filter Application

**Current Implementation:**
```typescript
// Frontend sends comma-separated values
if (selectedStatuses.length > 0) {
    params.set('status', selectedStatuses.join(','))
}
if (selectedPriorities.length > 0) {
    params.set('priority', selectedPriorities.join(','))
}
if (selectedAgent) {
    params.set('assignee', selectedAgent)
}
```

**Backend Requirement:**
The `/api/manager/tickets` endpoint must be updated to handle:
- Comma-separated status values: `?status=open,in_progress`
- Comma-separated priority values: `?priority=critical,high`
- Single assignee ID: `?assignee=uuid`

---

## 3. Ticket Actions Menu Updates

### 3.1 Changes Made

**Removed Actions:**
- ❌ "Claim Conversation" (`تولي المحادثة`)
- ❌ "Escalate" (`تصعيد`)

**Added Actions:**
- ✅ "Change Priority" (`تغيير الأولوية`)

**Enhanced Actions:**
- ✅ "Reassign" (`إعادة تعيين`) - Now shows agent workload

### 3.2 Smart Reassignment Dialog

**Features:**
- Displays all available agents
- Shows current ticket count for each agent
- Color-coded workload indicators:
  - 🟢 Green (0-5 tickets): Available/Low load
  - 🟡 Gray (6-10 tickets): Medium load
  - 🔴 Red (10+ tickets): High load
- Agents sorted by ticket count (lowest first)

**Data Flow:**
```typescript
// 1. Fetch agents
const response = await fetch('/api/manager/team')

// 2. For each agent, get ticket count
const countResponse = await fetch(`/api/manager/tickets?assignee=${agent.id}&page=1&limit=1`)
const ticket_count = countData.meta?.total || 0

// 3. Sort and display
agents.sort((a, b) => a.ticket_count - b.ticket_count)
```

### 3.3 Priority Change Dialog

**Features:**
- Displays all priorities from database
- Shows color-coded priority levels
- Indicates priority level (1-4)
- One-click priority change

**Data Source:**
- Fetches from `/api/manager/priorities`
- Displays: id, name, level, color

---

## 4. Required Backend Implementations

### 4.1 High Priority (P0)

#### 4.1.1 Multi-Filter Support in Tickets API

**Endpoint:** `GET /api/manager/tickets`

**Current Behavior:**
- Single value filters only
- Example: `?status=open&priority=high`

**Required Behavior:**
- Multi-value filter support
- Example: `?status=open,in_progress&priority=critical,high&assignee=uuid`

**Implementation Approach:**

```typescript
// Example implementation
export const GET = withManagerContext(async (request, context) => {
    const url = new URL(request.url)
    const statusParam = url.searchParams.get('status')
    const priorityParam = url.searchParams.get('priority')
    const assigneeParam = url.searchParams.get('assignee')

    // Parse multi-value parameters
    const statuses = statusParam ? statusParam.split(',') : null
    const priorities = priorityParam ? priorityParam.split(',') : null

    // Build RPC call with array filters
    const { data, error } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_statuses: statuses,
        p_priorities: priorities,
        p_assignee_id: assigneeParam,
        p_page: page,
        p_limit: limit
    })

    // Return formatted response
    return NextResponse.json({
        data: data || [],
        meta: {
            page,
            limit,
            total: count
        }
    })
})
```

**Database RPC Update:**

```sql
CREATE OR REPLACE FUNCTION list_tickets(
    p_tenant_id UUID,
    p_statuses TEXT[] DEFAULT NULL,
    p_priorities TEXT[] DEFAULT NULL,
    p_assignee_id UUID DEFAULT NULL,
    p_page INT DEFAULT 1,
    p_limit INT DEFAULT 20
)
RETURNS TABLE (
    ticket_id UUID,
    ticket_number VARCHAR,
    subject VARCHAR,
    -- ... other fields
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        t.id as ticket_id,
        t.ticket_number,
        t.subject,
        -- ... other fields
    FROM template.tickets t
    LEFT JOIN template.ticket_priorities tp ON t.priority_id = tp.id
    WHERE t.tenant_id = p_tenant_id
        AND (p_statuses IS NULL OR t.status = ANY(p_statuses))
        AND (p_priorities IS NULL OR tp.name = ANY(p_priorities))
        AND (p_assignee_id IS NULL OR t.assignee_id = p_assignee_id)
    ORDER BY t.created_at DESC
    LIMIT p_limit
    OFFSET (p_page - 1) * p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### 4.1.2 Ticket Reassignment API

**Endpoint:** `POST /api/manager/tickets/[id]/reassign`

**Purpose:** Reassign ticket to a different agent

**Request Body:**
```json
{
    "ticket_id": "uuid",
    "assignee_id": "uuid",
    "reason": "string (optional)"
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "ticket_id": "uuid",
        "previous_assignee_id": "uuid",
        "new_assignee_id": "uuid",
        "reassigned_at": "2025-12-09T08:00:00Z"
    }
}
```

**Business Logic:**
1. Verify manager has permission to reassign
2. Verify target agent exists and is active
3. Update `tickets` table:
   - Set `assignee_id` to new agent
   - Update `updated_at` timestamp
   - If status is 'open', change to 'in_progress'
4. Create activity log entry
5. Send notification to new assignee
6. Return updated ticket data

**Database Implementation:**

```sql
CREATE OR REPLACE FUNCTION reassign_ticket(
    p_ticket_id UUID,
    p_new_assignee_id UUID,
    p_reassigned_by UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
    v_ticket RECORD;
    v_previous_assignee_id UUID;
BEGIN
    -- Get current ticket
    SELECT * INTO v_ticket
    FROM template.tickets
    WHERE id = p_ticket_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ticket not found';
    END IF;

    v_previous_assignee_id := v_ticket.assignee_id;

    -- Update ticket
    UPDATE template.tickets
    SET 
        assignee_id = p_new_assignee_id,
        status = CASE 
            WHEN status = 'open' THEN 'in_progress'
            ELSE status
        END,
        updated_at = NOW()
    WHERE id = p_ticket_id;

    -- Log activity
    INSERT INTO template.ticket_activities (
        ticket_id,
        user_id,
        action_type,
        details
    ) VALUES (
        p_ticket_id,
        p_reassigned_by,
        'reassigned',
        jsonb_build_object(
            'previous_assignee_id', v_previous_assignee_id,
            'new_assignee_id', p_new_assignee_id,
            'reason', p_reason
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'ticket_id', p_ticket_id,
        'previous_assignee_id', v_previous_assignee_id,
        'new_assignee_id', p_new_assignee_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### 4.1.3 Priority Change API

**Endpoint:** `POST /api/manager/tickets/[id]/change-priority`

**Purpose:** Change ticket priority

**Request Body:**
```json
{
    "ticket_id": "uuid",
    "priority_id": "uuid",
    "reason": "string (optional)"
}
```

**Response:**
```json
{
    "success": true,
    "data": {
        "ticket_id": "uuid",
        "previous_priority_id": "uuid",
        "new_priority_id": "uuid",
        "new_sla_deadline": "2025-12-10T12:00:00Z",
        "changed_at": "2025-12-09T08:00:00Z"
    }
}
```

**Business Logic:**
1. Verify manager has permission
2. Verify priority exists and is active
3. Update `tickets` table:
   - Set `priority_id` to new priority
   - Recalculate SLA deadline based on new priority
   - Update `updated_at` timestamp
4. Create activity log entry
5. Send notification to assignee if priority increased
6. Return updated ticket data

**Database Implementation:**

```sql
CREATE OR REPLACE FUNCTION change_ticket_priority(
    p_ticket_id UUID,
    p_new_priority_id UUID,
    p_changed_by UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
    v_ticket RECORD;
    v_priority RECORD;
    v_new_sla_deadline TIMESTAMP;
    v_previous_priority_id UUID;
BEGIN
    -- Get current ticket
    SELECT * INTO v_ticket
    FROM template.tickets
    WHERE id = p_ticket_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ticket not found';
    END IF;

    -- Get new priority details
    SELECT * INTO v_priority
    FROM template.ticket_priorities
    WHERE id = p_new_priority_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Priority not found';
    END IF;

    v_previous_priority_id := v_ticket.priority_id;

    -- Calculate new SLA deadline
    v_new_sla_deadline := v_ticket.created_at + (v_priority.response_time_hours || ' hours')::INTERVAL;

    -- Update ticket
    UPDATE template.tickets
    SET 
        priority_id = p_new_priority_id,
        sla_deadline = v_new_sla_deadline,
        updated_at = NOW()
    WHERE id = p_ticket_id;

    -- Log activity
    INSERT INTO template.ticket_activities (
        ticket_id,
        user_id,
        action_type,
        details
    ) VALUES (
        p_ticket_id,
        p_changed_by,
        'priority_changed',
        jsonb_build_object(
            'previous_priority_id', v_previous_priority_id,
            'new_priority_id', p_new_priority_id,
            'new_sla_deadline', v_new_sla_deadline,
            'reason', p_reason
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'ticket_id', p_ticket_id,
        'previous_priority_id', v_previous_priority_id,
        'new_priority_id', p_new_priority_id,
        'new_sla_deadline', v_new_sla_deadline
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.2 Medium Priority (P1)

#### 4.2.1 Agent Ticket Count Optimization

**Current Implementation:**
Frontend makes N+1 requests (1 for agents list + N requests for each agent's ticket count)

**Recommended Approach:**
Create a dedicated endpoint that returns agents with their ticket counts in a single request.

**New Endpoint:** `GET /api/manager/team/workload`

**Response:**
```json
{
    "data": [
        {
            "id": "uuid",
            "full_name": "Agent Name",
            "email": "agent@example.com",
            "total_tickets": 5,
            "active_tickets": 3,
            "pending_tickets": 2,
            "overdue_tickets": 1
        }
    ]
}
```

**Database Implementation:**

```sql
CREATE OR REPLACE FUNCTION get_agents_workload(
    p_tenant_id UUID
)
RETURNS TABLE (
    agent_id UUID,
    full_name VARCHAR,
    email VARCHAR,
    total_tickets BIGINT,
    active_tickets BIGINT,
    pending_tickets BIGINT,
    overdue_tickets BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        u.id as agent_id,
        u.full_name,
        u.email,
        COUNT(DISTINCT t.id) as total_tickets,
        COUNT(DISTINCT CASE WHEN t.status IN ('open', 'in_progress') THEN t.id END) as active_tickets,
        COUNT(DISTINCT CASE WHEN t.status = 'pending' THEN t.id END) as pending_tickets,
        COUNT(DISTINCT CASE WHEN t.sla_deadline < NOW() AND t.status NOT IN ('resolved', 'closed') THEN t.id END) as overdue_tickets
    FROM template.users u
    LEFT JOIN template.tickets t ON t.assignee_id = u.id AND t.tenant_id = p_tenant_id
    WHERE u.tenant_id = p_tenant_id
        AND u.role IN ('support_agent', 'support_manager')
        AND u.is_active = true
    GROUP BY u.id, u.full_name, u.email
    ORDER BY total_tickets ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.3 Low Priority (P2)

#### 4.3.1 Batch Operations Support

**Purpose:** Allow managers to perform actions on multiple tickets at once

**Endpoint:** `POST /api/manager/tickets/batch`

**Request Body:**
```json
{
    "ticket_ids": ["uuid1", "uuid2", "uuid3"],
    "action": "reassign" | "change_priority" | "change_status",
    "params": {
        "assignee_id": "uuid",  // for reassign
        "priority_id": "uuid",  // for change_priority
        "status": "string"      // for change_status
    }
}
```

---

## 5. API Specifications

### 5.1 Existing APIs (No Changes Needed)

| Endpoint | Method | Status |
|----------|--------|--------|
| `/api/manager/priorities` | GET | ✅ Operational |
| `/api/manager/team` | GET | ✅ Operational |
| `/api/manager/conversations` | GET | ✅ Operational |

### 5.2 APIs Requiring Updates

| Endpoint | Method | Current | Required | Priority |
|----------|--------|---------|----------|----------|
| `/api/manager/tickets` | GET | Single filters | Multi-value filters | P0 |

### 5.3 New APIs Required

| Endpoint | Method | Purpose | Priority |
|----------|--------|---------|----------|
| `/api/manager/tickets/[id]/reassign` | POST | Reassign ticket | P0 |
| `/api/manager/tickets/[id]/change-priority` | POST | Change priority | P0 |
| `/api/manager/team/workload` | GET | Get agent workloads | P1 |
| `/api/manager/tickets/batch` | POST | Batch operations | P2 |

---

## 6. Database Considerations

### 6.1 Required RPC Functions

#### New Functions Needed:
1. `list_tickets` - Update to support array parameters for multi-filtering
2. `reassign_ticket` - Handle ticket reassignment with logging
3. `change_ticket_priority` - Handle priority change with SLA recalculation
4. `get_agents_workload` - Optimized query for agent ticket counts

#### Existing Functions:
- `list_ticket_priorities` - ✅ Already operational
- `list_ticket_categories` - ✅ Already operational

### 6.2 Activity Logging

Ensure all ticket modifications are logged in the `ticket_activities` table:

```sql
CREATE TABLE IF NOT EXISTS template.ticket_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template.tickets(id),
    user_id UUID NOT NULL REFERENCES template.users(id),
    action_type VARCHAR(50) NOT NULL,  -- 'reassigned', 'priority_changed', 'status_changed', etc.
    details JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ticket_activities_ticket ON template.ticket_activities(ticket_id);
CREATE INDEX idx_ticket_activities_created ON template.ticket_activities(created_at DESC);
```

### 6.3 Performance Indexes

Recommended indexes for optimal query performance:

```sql
-- For multi-status filtering
CREATE INDEX idx_tickets_status ON template.tickets(status) WHERE status IS NOT NULL;

-- For multi-priority filtering
CREATE INDEX idx_tickets_priority ON template.tickets(priority_id) WHERE priority_id IS NOT NULL;

-- For assignee filtering
CREATE INDEX idx_tickets_assignee ON template.tickets(assignee_id) WHERE assignee_id IS NOT NULL;

-- Composite index for common filter combinations
CREATE INDEX idx_tickets_composite ON template.tickets(tenant_id, status, priority_id, assignee_id);
```

---

## 7. Testing Requirements

### 7.1 Unit Tests

**For Multi-Filter Support:**
```typescript
describe('GET /api/manager/tickets', () => {
    it('should filter by multiple statuses', async () => {
        const response = await fetch('/api/manager/tickets?status=open,in_progress')
        expect(response.data).toMatchSnapshot()
    })

    it('should filter by multiple priorities', async () => {
        const response = await fetch('/api/manager/tickets?priority=critical,high')
        expect(response.data).toMatchSnapshot()
    })

    it('should combine filters correctly', async () => {
        const response = await fetch('/api/manager/tickets?status=open&priority=high&assignee=uuid')
        expect(response.data).toMatchSnapshot()
    })
})
```

**For Reassignment:**
```typescript
describe('POST /api/manager/tickets/[id]/reassign', () => {
    it('should reassign ticket successfully', async () => {
        const response = await reassignTicket(ticketId, newAgentId)
        expect(response.success).toBe(true)
        expect(response.data.new_assignee_id).toBe(newAgentId)
    })

    it('should update ticket status to in_progress if currently open', async () => {
        const ticket = await createTicket({ status: 'open' })
        await reassignTicket(ticket.id, agentId)
        const updated = await getTicket(ticket.id)
        expect(updated.status).toBe('in_progress')
    })

    it('should log reassignment activity', async () => {
        await reassignTicket(ticketId, newAgentId)
        const activities = await getTicketActivities(ticketId)
        expect(activities).toContainEqual(
            expect.objectContaining({ action_type: 'reassigned' })
        )
    })
})
```

### 7.2 Integration Tests

**Test Scenarios:**
1. Manager filters tickets by multiple statuses and priorities
2. Manager reassigns ticket to agent with lowest workload
3. Manager changes priority and verifies SLA deadline updates
4. Manager views agent workload and makes informed reassignment decision
5. Activity log correctly captures all changes

### 7.3 Performance Tests

**Benchmarks:**
- Multi-filter query should complete in < 200ms for 10,000 tickets
- Agent workload query should complete in < 100ms for 100 agents
- Reassignment operation should complete in < 50ms

---

## 8. Implementation Priority

### Phase 1: Critical (Week 1)
🔴 **Must Have - Blocks Current Features**

1. ✅ Update `/api/manager/tickets` to support multi-value filters
2. ✅ Implement `/api/manager/tickets/[id]/reassign` endpoint
3. ✅ Implement `/api/manager/tickets/[id]/change-priority` endpoint
4. ✅ Create/update required RPC functions
5. ✅ Add activity logging

**Deliverables:**
- All advanced filters functional
- Reassignment with workload display operational
- Priority changes working with SLA updates

### Phase 2: Important (Week 2)
🟡 **Should Have - Improves Performance**

1. ✅ Implement `/api/manager/team/workload` endpoint
2. ✅ Add performance indexes
3. ✅ Update frontend to use optimized workload endpoint
4. ✅ Add comprehensive error handling

**Deliverables:**
- Optimized N+1 query problem
- Faster page loads
- Better error messages

### Phase 3: Enhancement (Week 3)
🟢 **Nice to Have - Additional Features**

1. ✅ Implement batch operations endpoint
2. ✅ Add real-time notifications for reassignments
3. ✅ Add analytics for workload distribution
4. ✅ Implement audit trails

**Deliverables:**
- Batch operations for efficiency
- Real-time updates
- Better insights and tracking

---

## 9. Frontend Integration Points

### 9.1 Current Placeholders

The following frontend functions are currently using mock/placeholder implementations:

**File:** `apps/admin/app/(manager)/manager-conversations/page.tsx`

```typescript
// Line ~285: Reassignment function
const reassignTicket = async (agentId: string) => {
    // TODO: Implement actual API call
    await new Promise(resolve => setTimeout(resolve, 1000))
}

// Line ~297: Priority change function
const changePriority = async (priorityId: string) => {
    // TODO: Implement actual API call
    await new Promise(resolve => setTimeout(resolve, 1000))
}
```

### 9.2 Expected Integration

Once backend endpoints are ready, replace placeholders with:

```typescript
const reassignTicket = async (agentId: string) => {
    if (!selectedConversation) return
    
    setReassigning(true)
    try {
        const response = await fetch(`/api/manager/tickets/${selectedConversation.ticket_id}/reassign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assignee_id: agentId })
        })

        if (!response.ok) throw new Error('Reassignment failed')

        const result = await response.json()
        
        // Show success toast
        addToast({
            type: 'success',
            title: 'Ticket Reassigned',
            description: `Ticket successfully assigned to ${result.data.new_assignee_name}`
        })

        setReassignDialogOpen(false)
        loadConversations(true)
    } catch (error) {
        addToast({
            type: 'error',
            title: 'Reassignment Failed',
            description: 'Please try again'
        })
    } finally {
        setReassigning(false)
    }
}

const changePriority = async (priorityId: string) => {
    if (!selectedConversation) return
    
    setChangingPriority(true)
    try {
        const response = await fetch(`/api/manager/tickets/${selectedConversation.ticket_id}/change-priority`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ priority_id: priorityId })
        })

        if (!response.ok) throw new Error('Priority change failed')

        const result = await response.json()
        
        addToast({
            type: 'success',
            title: 'Priority Changed',
            description: `Priority updated successfully`
        })

        setPriorityDialogOpen(false)
        loadConversations(true)
    } catch (error) {
        addToast({
            type: 'error',
            title: 'Priority Change Failed',
            description: 'Please try again'
        })
    } finally {
        setChangingPriority(false)
    }
}
```

### 9.3 Optimize Agent Workload Fetching

**File:** `apps/admin/app/(manager)/manager-conversations/page.tsx`

**Current Implementation (N+1 problem):**
```typescript
const loadAgents = async () => {
    const response = await fetch('/api/manager/team')
    const data = await response.json()
    
    // Makes N additional requests!
    const agentsWithCounts = await Promise.all(
        (data.data || []).map(async (agent) => {
            const countResponse = await fetch(`/api/manager/tickets?assignee=${agent.id}&page=1&limit=1`)
            // ...
        })
    )
}
```

**Optimized Implementation (single request):**
```typescript
const loadAgents = async () => {
    setLoadingAgents(true)
    try {
        const response = await fetch('/api/manager/team/workload')
        if (response.ok) {
            const data = await response.json()
            setAgents(data.data || [])
        }
    } catch (error) {
        console.error('Error loading agents:', error)
    } finally {
        setLoadingAgents(false)
    }
}
```

---

## 10. Security Considerations

### 10.1 Authorization

All endpoints must verify:
1. User is authenticated
2. User has `support_manager` or `system_admin` role
3. User belongs to the same tenant as the ticket
4. Actions are within user's permission scope

**Example Middleware:**
```typescript
export const withManagerContext = (handler) => {
    return async (request, context) => {
        // Verify authentication
        const user = await getUser(request)
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        // Verify role
        if (!['support_manager', 'system_admin'].includes(user.role)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        // Verify tenant context
        const tenantId = await getTenantId(request)
        if (user.tenant_id !== tenantId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        return handler(request, { ...context, user, tenantId })
    }
}
```

### 10.2 Input Validation

All endpoints must validate:
- UUID format for IDs
- Enum values for status, priority
- Array length limits for multi-select
- SQL injection prevention (use parameterized queries)

### 10.3 Rate Limiting

Recommendation implement rate limiting:
- 100 requests per minute per user for GET endpoints
- 30 requests per minute per user for POST endpoints

---

## 11. Documentation Requirements

### 11.1 API Documentation

Create OpenAPI/Swagger documentation for all new endpoints:

```yaml
/api/manager/tickets/{id}/reassign:
  post:
    summary: Reassign ticket to a different agent
    tags:
      - Manager
      - Tickets
    parameters:
      - name: id
        in: path
        required: true
        schema:
          type: string
          format: uuid
    requestBody:
      required: true
      content:
        application/json:
          schema:
            type: object
            properties:
              assignee_id:
                type: string
                format: uuid
              reason:
                type: string
    responses:
      200:
        description: Successfully reassigned
      400:
        description: Invalid request
      403:
        description: Insufficient permissions
      404:
        description: Ticket not found
```

### 11.2 Database Documentation

Document all new RPC functions and their parameters in the database schema documentation.

---

## 12. Monitoring & Observability

### 12.1 Metrics to Track

1. **Performance Metrics:**
   - Average response time for multi-filter queries
   - Agent workload query performance
   - Reassignment operation latency

2. **Business Metrics:**
   - Number of ticket reassignments per day
   - Number of priority changes per day
   - Most common filter combinations used
   - Distribution of agent workloads

3. **Error Metrics:**
   - Failed reassignment attempts
   - Failed priority changes
   - Invalid filter combinations

### 12.2 Logging

Implement structured logging for:
- All ticket modifications (reassignment, priority changes)
- Filter usage patterns
- Performance bottlenecks
- Error scenarios with context

---

## 13. Rollout Plan

### 13.1 Development Environment
1. Implement backend changes
2. Run all tests (unit, integration, performance)
3. Frontend team verifies integration
4. QA testing

### 13.2 Staging Environment
1. Deploy backend changes
2. Deploy frontend updates
3. End-to-end testing
4. User acceptance testing

### 13.3 Production Environment
1. Deploy during low-traffic window
2. Enable feature flags gradually (10% → 50% → 100%)
3. Monitor metrics and logs
4. Be prepared to rollback if issues arise

---

## 14. Success Criteria

### 14.1 Functional Requirements
- ✅ Advanced filters work with all combinations
- ✅ Reassignment updates ticket and notifies agent
- ✅ Priority changes recalculate SLA correctly
- ✅ Agent workload displays accurately
- ✅ All actions are logged in activity table

### 14.2 Performance Requirements
- ✅ Multi-filter queries < 200ms (95th percentile)
- ✅ Agent workload query < 100ms (95th percentile)
- ✅ Reassignment operation < 50ms (95th percentile)
- ✅ Page load time < 1s

### 14.3 Quality Requirements
- ✅ Zero data loss
- ✅ All actions logged and auditable
- ✅ Proper error handling and user feedback
- ✅ Comprehensive test coverage (>80%)

---

## 15. Contact & Support

For questions or clarifications regarding this implementation:

**Frontend Team:**
- Implementation details
- UI/UX specifications
- Integration requirements

**Backend Team:**
- API specifications
- Database schema changes
- Performance optimization

**DevOps Team:**
- Deployment strategy
- Monitoring setup
- Feature flags

---

## Appendix A: Quick Reference

### API Endpoints Summary

| Endpoint | Method | Priority | Status |
|----------|--------|----------|--------|
| `/api/manager/tickets` | GET | P0 | Needs Update |
| `/api/manager/tickets/[id]/reassign` | POST | P0 | New |
| `/api/manager/tickets/[id]/change-priority` | POST | P0 | New |
| `/api/manager/team/workload` | GET | P1 | New |
| `/api/manager/tickets/batch` | POST | P2 | New |

### Database Functions Summary

| Function | Purpose | Priority | Status |
|----------|---------|----------|--------|
| `list_tickets` | Multi-filter support | P0 | Update Needed |
| `reassign_ticket` | Handle reassignment | P0 | New |
| `change_ticket_priority` | Change priority | P0 | New |
| `get_agents_workload` | Optimized workload | P1 | New |

---

## Document Control

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2025-12-09 | Frontend Team | Initial release |

---

**End of Report**
