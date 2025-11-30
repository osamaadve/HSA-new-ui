# 🚀 API Layer Completion Plan

**Status:** In Progress  
**Current:** 60% → **Target:** 100%  
**Estimated Time:** 8-12 hours  
**Started:** November 30, 2024

---

## 📊 **CURRENT STATE ANALYSIS**

### **✅ Working (40%):**

- `/api/admin/tenants` - Complete with RPC
- `/api/admin/users` - Complete with RPC
- `/api/invitations` - Complete with RPC
- `/api/auth/*` - Complete (100%)

### **🟡 Partial/Blocked (60%):**

- `/api/teams` - Using `.from()` instead of `.rpc()`
- `/api/tickets` - Using `.from()` instead of `.rpc()`
- `/api/users` - Using `.from()` instead of `.rpc()`
- `/api/upload` - Using `.from()` instead of `.rpc()`

---

## 🎯 **COMPLETION STRATEGY**

### **Approach:**

1. Create database functions for each resource (teams, tickets, users, attachments)
2. Update API routes to use `.rpc()` calls
3. Ensure schema isolation is enforced
4. Test with role-based permissions
5. Add comprehensive error handling

### **Why Database Functions?**

- ✅ Audit logging built-in
- ✅ Validation logic centralized
- ✅ Consistent patterns across API
- ✅ Better schema isolation enforcement
- ✅ Performance optimization potential

---

## 📋 **TASK BREAKDOWN**

### **Phase 1: Teams API (2-3 hours)**

#### **Database Functions to Create:**

```sql
-- Migration: 20241130000001_teams_functions.sql

1. list_teams(p_tenant_id UUID, p_filters JSONB, p_pagination JSONB)
   - List teams with members count
   - Filter by status, search term
   - Pagination support

2. create_team(p_tenant_id UUID, p_team_data JSONB, p_user_id UUID)
   - Create new team
   - Validate uniqueness
   - Audit logging

3. get_team(p_tenant_id UUID, p_team_id UUID)
   - Get single team with details
   - Include member count, active tickets

4. update_team(p_tenant_id UUID, p_team_id UUID, p_updates JSONB, p_user_id UUID)
   - Update team details
   - Audit logging

5. delete_team(p_tenant_id UUID, p_team_id UUID, p_user_id UUID)
   - Soft delete team
   - Audit logging

6. add_team_member(p_tenant_id UUID, p_team_id UUID, p_user_id UUID, p_role TEXT)
   - Add user to team
   - Validate user exists

7. remove_team_member(p_tenant_id UUID, p_team_id UUID, p_user_id UUID)
   - Remove user from team
```

#### **API Routes to Update:**

- ✅ GET /api/teams → Use `list_teams()`
- ✅ POST /api/teams → Use `create_team()`
- ✅ GET /api/teams/[id] → Use `get_team()`
- ✅ PATCH /api/teams/[id] → Use `update_team()`
- ✅ DELETE /api/teams/[id] → Use `delete_team()`

---

### **Phase 2: Tickets API (3-4 hours)**

#### **Database Functions to Create:**

```sql
-- Migration: 20241130000002_tickets_functions.sql

1. list_tickets(p_tenant_id UUID, p_filters JSONB, p_pagination JSONB, p_user_role TEXT, p_user_id UUID)
   - List tickets with role-based filtering
   - Agents see assigned + team tickets
   - Customers see own tickets only
   - Managers see all tickets

2. create_ticket(p_tenant_id UUID, p_ticket_data JSONB, p_user_id UUID)
   - Create new ticket
   - Auto-generate ticket number
   - Set SLA deadline
   - Audit logging

3. get_ticket(p_tenant_id UUID, p_ticket_id UUID, p_user_id UUID, p_user_role TEXT)
   - Get single ticket with full details
   - Include messages, attachments
   - Role-based access check

4. update_ticket(p_tenant_id UUID, p_ticket_id UUID, p_updates JSONB, p_user_id UUID)
   - Update ticket status, priority, assignment
   - Track status changes
   - Audit logging

5. delete_ticket(p_tenant_id UUID, p_ticket_id UUID, p_user_id UUID)
   - Soft delete ticket (admin only)
   - Audit logging

6. assign_ticket(p_tenant_id UUID, p_ticket_id UUID, p_assignee_id UUID, p_user_id UUID)
   - Assign ticket to agent
   - Update assigned_at timestamp

7. add_ticket_message(p_tenant_id UUID, p_ticket_id UUID, p_message_data JSONB, p_user_id UUID)
   - Add message/comment to ticket
   - Track first_response_at

8. list_ticket_messages(p_tenant_id UUID, p_ticket_id UUID)
   - Get all messages for ticket
   - Include attachments

9. update_ticket_status(p_tenant_id UUID, p_ticket_id UUID, p_status TEXT, p_user_id UUID)
   - Update status with validation
   - Track resolved_at, closed_at

10. list_ticket_priorities()
    - Get all priorities

11. list_ticket_categories(p_tenant_id UUID)
    - Get all categories for tenant
```

#### **API Routes to Update:**

- ✅ GET /api/tickets → Use `list_tickets()`
- ✅ POST /api/tickets → Use `create_ticket()`
- ✅ GET /api/tickets/[id] → Use `get_ticket()`
- ✅ PATCH /api/tickets/[id] → Use `update_ticket()`
- ✅ DELETE /api/tickets/[id] → Use `delete_ticket()`
- ✅ POST /api/tickets/[id]/assign → Use `assign_ticket()`
- ✅ POST /api/tickets/[id]/messages → Use `add_ticket_message()`
- ✅ GET /api/tickets/[id]/messages → Use `list_ticket_messages()`

---

### **Phase 3: Users API (2-3 hours)**

#### **Database Functions to Create:**

```sql
-- Migration: 20241130000003_users_functions.sql

1. list_tenant_users(p_tenant_id UUID, p_filters JSONB, p_pagination JSONB)
   - List users in tenant
   - Filter by role, status
   - Pagination support

2. create_tenant_user(p_tenant_id UUID, p_user_data JSONB, p_creator_id UUID)
   - Create user in tenant
   - Set role and permissions
   - Audit logging

3. get_tenant_user(p_tenant_id UUID, p_user_id UUID)
   - Get single user details
   - Include stats (tickets assigned, resolved)

4. update_tenant_user(p_tenant_id UUID, p_user_id UUID, p_updates JSONB, p_updater_id UUID)
   - Update user details, role
   - Audit logging

5. deactivate_tenant_user(p_tenant_id UUID, p_user_id UUID, p_deactivator_id UUID)
   - Deactivate user
   - Reassign tickets
   - Audit logging

6. get_user_statistics(p_tenant_id UUID, p_user_id UUID)
   - Get user performance stats
   - Tickets assigned, resolved, avg response time
```

#### **API Routes to Update:**

- ✅ GET /api/users → Use `list_tenant_users()`
- ✅ POST /api/users → Use `create_tenant_user()`
- ✅ GET /api/users/[id] → Use `get_tenant_user()`
- ✅ PATCH /api/users/[id] → Use `update_tenant_user()`
- ✅ DELETE /api/users/[id] → Use `deactivate_tenant_user()`

---

### **Phase 4: Attachments/Upload API (1-2 hours)**

#### **Database Functions to Create:**

```sql
-- Migration: 20241130000004_attachments_functions.sql

1. create_attachment(p_tenant_id UUID, p_attachment_data JSONB, p_user_id UUID)
   - Record attachment metadata
   - Link to ticket/message
   - Audit logging

2. list_attachments(p_tenant_id UUID, p_filters JSONB)
   - List attachments
   - Filter by ticket, user, type

3. get_attachment(p_tenant_id UUID, p_attachment_id UUID)
   - Get attachment details

4. delete_attachment(p_tenant_id UUID, p_attachment_id UUID, p_user_id UUID)
   - Mark attachment as deleted
   - Audit logging
```

#### **API Routes to Update:**

- ✅ POST /api/upload → Use `create_attachment()`
- ✅ GET /api/upload → Use `list_attachments()`
- ✅ DELETE /api/upload → Use `delete_attachment()`

---

## 🔍 **SCHEMA ISOLATION VERIFICATION**

### **Current Context Wrappers:**

- ✅ `withAuthenticatedContext` - All authenticated users
- ✅ `withAgentContext` - Support agents and above
- ✅ `withManagerContext` - Support managers and above
- ✅ `withSystemAdminContext` - System admins only

### **Verification Steps:**

1. Context wrappers set `tenantId` and `schemaName`
2. Database functions receive `tenant_id` parameter
3. Functions use `set_tenant_context_schema()` to set search_path
4. All queries execute in correct tenant schema
5. Audit logs record tenant_id for all operations

---

## ✅ **SUCCESS CRITERIA**

### **Functional Requirements:**

- [ ] All CRUD operations working via RPC
- [ ] Schema isolation enforced (no cross-tenant data leaks)
- [ ] Role-based permissions working correctly
- [ ] Comprehensive error handling
- [ ] Audit logging on all mutations

### **Quality Requirements:**

- [ ] Response times < 500ms for list operations
- [ ] Proper HTTP status codes (200, 201, 400, 401, 403, 404, 500)
- [ ] Consistent error response format
- [ ] Input validation on all mutations
- [ ] Transaction support where needed

### **Testing Requirements:**

- [ ] Test as customer - see only own tickets
- [ ] Test as agent - see assigned + team tickets
- [ ] Test as manager - see all tickets
- [ ] Test as system_admin - bypass restrictions
- [ ] Test cross-tenant isolation (no data leaks)

---

## 📅 **IMPLEMENTATION TIMELINE**

### **Day 1 (4 hours):**

- ✅ Phase 1: Teams API complete
- ✅ Phase 2: Tickets API 50% (core functions)

### **Day 2 (4 hours):**

- ✅ Phase 2: Tickets API 100% (messages, comments)
- ✅ Phase 3: Users API complete

### **Day 3 (2-3 hours):**

- ✅ Phase 4: Attachments API complete
- ✅ Testing & validation
- ✅ Documentation updates

---

## 🔧 **IMPLEMENTATION APPROACH**

### **For Each Resource:**

1. **Create Migration File**

   - Define all RPC functions
   - Include audit logging
   - Add input validation
   - Handle edge cases

2. **Test Functions**

   - Use SQL client to test
   - Verify schema isolation
   - Check audit logs

3. **Update API Routes**

   - Replace `.from()` with `.rpc()`
   - Update error handling
   - Add input validation
   - Test with Postman/Thunder Client

4. **Document Changes**
   - Update TASK_TRACKER
   - Update CURRENT_DEVELOPMENT_STATUS
   - Add API documentation

---

## 📝 **CODE PATTERNS**

### **Database Function Template:**

```sql
CREATE OR REPLACE FUNCTION list_resource(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
) RETURNS TABLE (
    data JSONB,
    total_count BIGINT
) AS $$
DECLARE
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
BEGIN
    -- Set schema context
    PERFORM set_tenant_context_schema(
        p_tenant_id,
        (SELECT schema_name FROM public.tenants WHERE id = p_tenant_id)
    );

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Return results
    RETURN QUERY
    SELECT
        row_to_json(t.*)::JSONB as data,
        COUNT(*) OVER() as total_count
    FROM resource_table t
    WHERE ... -- filters
    ORDER BY t.created_at DESC
    LIMIT v_limit OFFSET v_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### **API Route Template:**

```typescript
export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = createSupabaseServerClient()

    // Parse params
    const { searchParams } = new URL(request.url)

    // Call RPC
    const { data, error } = await supabase.rpc('list_resource', {
      p_tenant_id: context.tenantId,
      p_filters: { /* ... */ },
      p_pagination: { /* ... */ }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch resources' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: data.map(row => row.data),
      meta: {
        total: data[0]?.total_count || 0,
        page: /* ... */,
        limit: /* ... */
      }
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
```

---

## 📊 **PROGRESS TRACKING**

| Resource    | Functions | API Routes | Tests | Status         |
| ----------- | --------- | ---------- | ----- | -------------- |
| Teams       | 0/7       | 0/5        | 0/5   | ⏳ Not Started |
| Tickets     | 0/11      | 0/8        | 0/10  | ⏳ Not Started |
| Users       | 0/6       | 0/5        | 0/5   | ⏳ Not Started |
| Attachments | 0/4       | 0/3        | 0/3   | ⏳ Not Started |

**Overall Progress:** 0% → Target: 100%

---

## 🚀 **LET'S START!**

**Next Action:** Create Teams database functions migration

**File:** `supabase/migrations/20241130000001_teams_functions.sql`

**Estimated Time:** 1 hour

---

**Created:** November 30, 2024  
**Status:** 🟡 In Progress  
**Target Completion:** December 2, 2024
