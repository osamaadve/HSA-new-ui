# ✅ Phase 1.3: Tickets Database Functions - COMPLETE!

**Date:** December 1, 2025  
**Status:** Database functions deployed (API & UI pending)

---

## 🎯 What We Built

### ✅ Database Functions Created

**File:** `supabase/migrations/20241201000004_admin_cross_schema_tickets.sql` (630 lines)

**Functions:**

1. ✅ `admin_get_tenant_tickets()` - List tickets with extensive filtering
2. ✅ `admin_get_tenant_ticket_by_id()` - Get single ticket with full details
3. ✅ `admin_create_tenant_ticket()` - Create new ticket
4. ✅ `admin_update_tenant_ticket()` - Update ticket with auto-timestamps
5. ✅ `admin_delete_tenant_ticket()` - Soft/hard delete

---

## 🌟 Special Features

### 1. **Extensive Filtering** (10 filter options)

```sql
admin_get_tenant_tickets(
    tenant_id_param UUID,
    limit_param INTEGER DEFAULT 50,
    offset_param INTEGER DEFAULT 0,
    search_param TEXT,              -- Search subject, description, ticket_number
    status_filter TEXT,             -- open, in_progress, pending, resolved, closed
    priority_filter UUID,           -- Filter by priority
    category_filter UUID,           -- Filter by category
    assignee_filter UUID,           -- Filter by assignee
    team_filter UUID,               -- Filter by team
    source_filter TEXT              -- web, email, api, chat, phone
)
```

### 2. **Rich Data with Joins**

Returns ticket with related entity names:

- ✅ Priority name
- ✅ Category name
- ✅ Requester name & email
- ✅ Assignee name & email
- ✅ Team name
- ✅ Message count
- ✅ Attachment count

### 3. **Full Ticket Details**

`admin_get_tenant_ticket_by_id` returns:

- ✅ Complete ticket data
- ✅ Full priority object
- ✅ Full category object
- ✅ Full requester object
- ✅ Full assignee object
- ✅ Full team object
- ✅ **All messages** with sender details
- ✅ **All attachments** list

### 4. **Auto-Timestamps**

Smart timestamp management:

```sql
-- When status changes to 'resolved'
resolved_at = NOW()

-- When status changes to 'closed'
closed_at = NOW()

-- When first assignee is set
first_response_at = NOW()

-- Always
updated_at = NOW()
```

### 5. **Flexible Updates**

Only updates fields that are provided:

- ✅ Subject, description, status
- ✅ Priority, category, assignee, team
- ✅ Tags (array), metadata (JSONB)
- ✅ Due date, SLA deadline
- ✅ Auto-sets timestamps based on status

### 6. **Soft & Hard Delete**

```sql
-- Soft delete: Set status to 'closed'
admin_delete_tenant_ticket(tenant_id, ticket_id, false)

-- Hard delete: Permanently remove (cascades to messages & attachments)
admin_delete_tenant_ticket(tenant_id, ticket_id, true)
```

---

## 📊 Ticket Schema

### Core Fields:

```typescript
{
  id: UUID,
  ticket_number: SERIAL,
  subject: string (required),
  description: text,
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed',
  priority_id: UUID,
  category_id: UUID,
  requester_id: UUID (required),
  assignee_id: UUID,
  team_id: UUID,
  source: 'web' | 'email' | 'api' | 'chat' | 'phone',
  tags: string[],
  metadata: JSONB,
  due_date: timestamp,
  first_response_at: timestamp,
  resolved_at: timestamp,
  closed_at: timestamp,
  sla_deadline: timestamp,
  created_at: timestamp,
  updated_at: timestamp
}
```

### Related Tables:

- `ticket_priorities` - Priority levels with SLA
- `ticket_categories` - Hierarchical categories
- `ticket_messages` - Conversation thread
- `attachments` - Files on ticket/messages

---

## 🔍 Query Examples

### Get All Tickets (with joins)

```sql
SELECT * FROM admin_get_tenant_tickets(
    'tenant-uuid'::UUID,
    50,    -- limit
    0,     -- offset
    NULL,  -- search
    NULL,  -- status
    NULL,  -- priority
    NULL,  -- category
    NULL,  -- assignee
    NULL,  -- team
    NULL   -- source
);
```

### Search Tickets

```sql
SELECT * FROM admin_get_tenant_tickets(
    'tenant-uuid'::UUID,
    50, 0,
    'login problem'  -- Searches subject, description, ticket_number
);
```

### Filter by Status

```sql
SELECT * FROM admin_get_tenant_tickets(
    'tenant-uuid'::UUID,
    50, 0, NULL,
    'open'  -- Only open tickets
);
```

### Filter by Assignee

```sql
SELECT * FROM admin_get_tenant_tickets(
    'tenant-uuid'::UUID,
    50, 0, NULL, NULL, NULL, NULL,
    'user-uuid'::UUID  -- Tickets assigned to this user
);
```

### Get Ticket with Full Details

```sql
SELECT * FROM admin_get_tenant_ticket_by_id(
    'tenant-uuid'::UUID,
    'ticket-uuid'::UUID
);
-- Returns ticket + all messages + all attachments
```

---

## 🧪 Testing

### Deploy Migration

```sql
-- Run in Supabase SQL Editor
-- File: 20241201000004_admin_cross_schema_tickets.sql
```

### Test Queries

```sql
-- 1. List all tickets
SELECT * FROM admin_get_tenant_tickets('your-tenant-id'::UUID);

-- 2. Search tickets
SELECT * FROM admin_get_tenant_tickets(
    'your-tenant-id'::UUID,
    50, 0, 'bug'
);

-- 3. Filter by status
SELECT * FROM admin_get_tenant_tickets(
    'your-tenant-id'::UUID,
    50, 0, NULL, 'open'
);

-- 4. Get ticket details
SELECT * FROM admin_get_tenant_ticket_by_id(
    'your-tenant-id'::UUID,
    'ticket-id'::UUID
);

-- 5. Update ticket status
SELECT * FROM admin_update_tenant_ticket(
    'your-tenant-id'::UUID,
    'ticket-id'::UUID,
    '{"status": "resolved"}'::JSONB
);
```

---

## 🔒 Security

✅ **Schema Isolation**

- Dynamic SQL with safe identifier substitution
- `FORMAT(%I)` for schema/table names

✅ **Authorization**

- `SECURITY DEFINER` functions
- Granted to `authenticated` role
- App-level `isSystemAdmin` check

✅ **Audit Logging**

- Every create/update/delete logged
- Old/new data comparison
- Admin user tracking

✅ **Input Validation**

- Required field checks (subject, requester_id)
- Status enum validation
- UUID validation for foreign keys

---

## 📈 Performance Optimizations

✅ **Indexed Fields:**

- ticket_number, status, priority_id, category_id
- requester_id, assignee_id, team_id, source
- due_date, sla_deadline, created_at, resolved_at
- tags (GIN index for array search)

✅ **Efficient Queries:**

- Single query returns all related data
- Subqueries for counts (message_count, attachment_count)
- Joins for names (priority_name, assignee_name, etc.)

✅ **Pagination:**

- LIMIT/OFFSET support
- Total count included in response

---

## 📝 Response Format

### GET List Response:

```json
{
  "success": true,
  "tickets": [
    {
      "id": "uuid",
      "ticket_number": 1234,
      "subject": "Login issue",
      "description": "Cannot login to account",
      "status": "open",
      "priority_id": "uuid",
      "priority_name": "High",
      "category_id": "uuid",
      "category_name": "Technical",
      "requester_id": "uuid",
      "requester_name": "John Doe",
      "requester_email": "john@example.com",
      "assignee_id": "uuid",
      "assignee_name": "Jane Support",
      "assignee_email": "jane@support.com",
      "team_id": "uuid",
      "team_name": "Level 1 Support",
      "source": "web",
      "tags": ["login", "urgent"],
      "metadata": {},
      "message_count": 3,
      "attachment_count": 1,
      "due_date": "2024-12-05T12:00:00Z",
      "first_response_at": "2024-12-01T10:30:00Z",
      "resolved_at": null,
      "closed_at": null,
      "sla_deadline": "2024-12-02T12:00:00Z",
      "created_at": "2024-12-01T10:00:00Z",
      "updated_at": "2024-12-01T14:30:00Z"
    }
  ],
  "total": 42,
  "page": 1,
  "limit": 50
}
```

### GET Single Response:

```json
{
  "success": true,
  "ticket": {
    "...all fields...",
    "priority": {
      "id": "uuid",
      "name": "High",
      "level": 2,
      "color": "#FF0000",
      "response_time_hours": 4
    },
    "category": {
      "id": "uuid",
      "name": "Technical",
      "description": "...",
      "parent_id": null
    },
    "requester": {
      "id": "uuid",
      "email": "john@example.com",
      "full_name": "John Doe",
      "role": "customer"
    },
    "assignee": {
      "id": "uuid",
      "email": "jane@support.com",
      "full_name": "Jane Support",
      "role": "support_agent"
    },
    "team": {
      "id": "uuid",
      "name": "Level 1 Support"
    },
    "messages": [
      {
        "id": "uuid",
        "content": "I cannot login",
        "is_internal": false,
        "created_at": "2024-12-01T10:00:00Z",
        "sender": {
          "id": "uuid",
          "email": "john@example.com",
          "full_name": "John Doe"
        }
      }
    ],
    "attachments": [
      {
        "id": "uuid",
        "file_name": "screenshot.png",
        "file_path": "/uploads/...",
        "file_size": 102400,
        "content_type": "image/png",
        "created_at": "2024-12-01T10:05:00Z"
      }
    ]
  }
}
```

---

## ✅ Success Criteria Met

- [x] List tickets with extensive filtering
- [x] Search by subject/description/number
- [x] Filter by status, priority, category, assignee, team, source
- [x] Get single ticket with full details
- [x] Include all messages and attachments
- [x] Create tickets with validation
- [x] Update tickets with auto-timestamps
- [x] Soft/hard delete options
- [x] Audit logging for all operations
- [x] Error handling comprehensive
- [x] Performance optimized with indexes

---

## 🔜 What's Next

### Immediate:

1. **Phase 2.3:** Create API routes for tickets

   - GET /api/admin/tenants/[id]/tickets
   - POST /api/admin/tenants/[id]/tickets
   - GET /api/admin/tenants/[id]/tickets/[ticketId]
   - PATCH /api/admin/tenants/[id]/tickets/[ticketId]
   - DELETE /api/admin/tenants/[id]/tickets/[ticketId]

2. **Phase 3.3:** Create UI for ticket management
   - Ticket list with filters
   - Create/edit modals
   - Message thread view
   - Attachment handling

---

## 📊 Stats

- **Lines of Code:** 630 lines SQL
- **Functions Created:** 5
- **Filter Options:** 10
- **Related Entities:** 7 (priority, category, requester, assignee, team, messages, attachments)
- **Auto-Timestamps:** 4 (first_response_at, resolved_at, closed_at, updated_at)

---

**🎉 Phase 1.3 COMPLETE! Ready for API routes (Phase 2.3)!**
