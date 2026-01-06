# Design Document: API Layer Completion

## Overview

This design completes the API Layer (Task 2.3) by migrating Teams, Tickets, Users, and Upload routes from direct `.from()` queries to database functions via `.rpc()` calls. The migration ensures consistent patterns across all API endpoints with proper validation, audit logging, and error handling.

The current implementation has routes that directly query tables:
- `/api/teams` - Uses `.from('teams')` 
- `/api/tickets` - Uses `.from('tickets')`
- `/api/users` - Uses `.from('users')`
- `/api/upload` - Uses `.from('attachments')`

The target implementation follows the pattern established in `/api/admin/tenants` which uses database functions like `list_tenants()` and `create_tenant_with_schema()`.

## Architecture

```mermaid
graph TB
    subgraph "API Routes"
        TR[/api/teams]
        TKR[/api/tickets]
        UR[/api/users]
        UPR[/api/upload]
    end
    
    subgraph "Context Wrappers"
        WAC[withAuthenticatedContext]
        WMC[withManagerContext]
        WAG[withAgentContext]
        WSA[withSystemAdminContext]
    end
    
    subgraph "Database Functions"
        LT[list_teams]
        CT[create_team]
        GT[get_team_by_id]
        UT[update_team]
        DT[delete_team]
        
        LTK[list_tickets]
        CTK[create_ticket]
        GTK[get_ticket_by_id]
        UTK[update_ticket]
        DTK[delete_tickets]
        
        LSU[list_schema_users]
        CSU[create_schema_user]
        GSU[get_schema_user_by_id]
        USU[update_schema_user]
        DSU[delete_schema_user]
        
        CA[create_attachment]
        LA[list_attachments]
        DA[delete_attachment]
    end
    
    subgraph "Tenant Schema"
        Teams[teams]
        Users[users]
        Tickets[tickets]
        Attachments[attachments]
    end
    
    subgraph "Public Schema"
        AuditLogs[audit_logs]
    end
    
    TR --> WAC & WMC
    TKR --> WAC & WAG & WSA
    UR --> WMC
    UPR --> WAC
    
    WAC & WMC & WAG & WSA --> LT & CT & GT & UT & DT
    WAC & WMC & WAG & WSA --> LTK & CTK & GTK & UTK & DTK
    WAC & WMC & WAG & WSA --> LSU & CSU & GSU & USU & DSU
    WAC & WMC & WAG & WSA --> CA & LA & DA
    
    LT & CT & GT & UT & DT --> Teams
    LTK & CTK & GTK & UTK & DTK --> Tickets
    LSU & CSU & GSU & USU & DSU --> Users
    CA & LA & DA --> Attachments
    
    CT & UT & DT & CTK & UTK & DTK & CSU & USU & DSU & CA & DA --> AuditLogs
```

### Request Flow

```mermaid
sequenceDiagram
    participant Client
    participant Route as API Route
    participant Wrapper as Context Wrapper
    participant Supabase
    participant DBFunc as Database Function
    participant Schema as Tenant Schema
    participant Audit as audit_logs
    
    Client->>Route: HTTP Request
    Route->>Wrapper: withXxxContext()
    Wrapper->>Wrapper: Validate JWT & Role
    Wrapper->>Supabase: set_tenant_context_schema()
    Supabase-->>Wrapper: Context Set
    Wrapper->>Route: Execute Handler
    Route->>Supabase: .rpc('function_name', params)
    Supabase->>DBFunc: Execute Function
    DBFunc->>Schema: Query/Mutate Data
    Schema-->>DBFunc: Result
    DBFunc->>Audit: INSERT audit_log
    DBFunc-->>Supabase: JSON Response
    Supabase-->>Route: Result
    Route-->>Client: HTTP Response
```

## Components and Interfaces

### 1. Teams Database Functions

**File:** `supabase/migrations/20241128000012_team_functions.sql`

**Note:** Migration numbering continues from the existing sequence (last applied: `20241128000011_fix_tenant_active_check.sql`).

#### list_teams()
```sql
CREATE OR REPLACE FUNCTION list_teams(
    tenant_id_param UUID,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 50,
    search_param TEXT DEFAULT NULL,
    is_active_param BOOLEAN DEFAULT NULL,
    sort_by_param TEXT DEFAULT 'created_at',
    sort_order_param TEXT DEFAULT 'desc'
) RETURNS JSON
```

#### create_team()
```sql
CREATE OR REPLACE FUNCTION create_team(
    tenant_id_param UUID,
    user_id_param UUID,
    name_param TEXT,
    description_param TEXT DEFAULT NULL,
    settings_param JSONB DEFAULT '{}'
) RETURNS JSON
```

#### get_team_by_id()
```sql
CREATE OR REPLACE FUNCTION get_team_by_id(
    tenant_id_param UUID,
    team_id_param UUID
) RETURNS JSON
```

#### update_team()
```sql
CREATE OR REPLACE FUNCTION update_team(
    tenant_id_param UUID,
    user_id_param UUID,
    team_id_param UUID,
    updates_param JSONB
) RETURNS JSON
```

#### delete_team()
```sql
CREATE OR REPLACE FUNCTION delete_team(
    tenant_id_param UUID,
    user_id_param UUID,
    team_id_param UUID,
    force_param BOOLEAN DEFAULT false
) RETURNS JSON
```

### 2. Tickets Database Functions

**File:** `supabase/migrations/20241128000013_ticket_functions.sql`

#### list_tickets()
```sql
CREATE OR REPLACE FUNCTION list_tickets(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 50,
    search_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    priority_param TEXT DEFAULT NULL,
    category_param TEXT DEFAULT NULL,
    assignee_param TEXT DEFAULT NULL,
    team_param UUID DEFAULT NULL,
    date_from_param TIMESTAMPTZ DEFAULT NULL,
    date_to_param TIMESTAMPTZ DEFAULT NULL,
    sort_by_param TEXT DEFAULT 'created_at',
    sort_order_param TEXT DEFAULT 'desc'
) RETURNS JSON
```

#### create_ticket()
```sql
CREATE OR REPLACE FUNCTION create_ticket(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    subject_param TEXT,
    description_param TEXT DEFAULT NULL,
    priority_id_param UUID,
    category_id_param UUID,
    requester_id_param UUID DEFAULT NULL,
    assignee_id_param UUID DEFAULT NULL,
    team_id_param UUID DEFAULT NULL,
    source_param TEXT DEFAULT 'web',
    tags_param TEXT[] DEFAULT '{}',
    metadata_param JSONB DEFAULT '{}'
) RETURNS JSON
```

**Note:** The tickets table uses `subject` (not `title`) and `requester_id` (not `customer_id`) to align with the actual schema in `20241128000007_template_schema.sql`.

#### get_ticket_by_id()
```sql
CREATE OR REPLACE FUNCTION get_ticket_by_id(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    ticket_id_param UUID
) RETURNS JSON
```

#### update_ticket()
```sql
CREATE OR REPLACE FUNCTION update_ticket(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    ticket_id_param UUID,
    updates_param JSONB
) RETURNS JSON
```

#### delete_tickets()
```sql
CREATE OR REPLACE FUNCTION delete_tickets(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    ticket_ids_param UUID[]
) RETURNS JSON
```

### 3. Users Database Functions

**File:** `supabase/migrations/20241128000014_user_functions.sql`

#### list_schema_users()
```sql
CREATE OR REPLACE FUNCTION list_schema_users(
    tenant_id_param UUID,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 50,
    search_param TEXT DEFAULT NULL,
    role_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    team_param UUID DEFAULT NULL,
    sort_by_param TEXT DEFAULT 'created_at',
    sort_order_param TEXT DEFAULT 'desc'
) RETURNS JSON
```

#### create_schema_user()
```sql
CREATE OR REPLACE FUNCTION create_schema_user(
    tenant_id_param UUID,
    requesting_user_id UUID,
    requesting_user_role TEXT,
    auth_user_id_param UUID,
    email_param TEXT,
    name_param TEXT,
    role_param TEXT DEFAULT 'customer',
    team_id_param UUID DEFAULT NULL,
    phone_param TEXT DEFAULT NULL,
    settings_param JSONB DEFAULT '{}'
) RETURNS JSON
```

#### get_schema_user_by_id()
```sql
CREATE OR REPLACE FUNCTION get_schema_user_by_id(
    tenant_id_param UUID,
    user_id_param UUID
) RETURNS JSON
```

#### update_schema_user()
```sql
CREATE OR REPLACE FUNCTION update_schema_user(
    tenant_id_param UUID,
    requesting_user_id UUID,
    requesting_user_role TEXT,
    target_user_id UUID,
    updates_param JSONB
) RETURNS JSON
```

#### delete_schema_user()
```sql
CREATE OR REPLACE FUNCTION delete_schema_user(
    tenant_id_param UUID,
    requesting_user_id UUID,
    requesting_user_role TEXT,
    target_user_id UUID,
    force_param BOOLEAN DEFAULT false
) RETURNS JSON
```

### 4. Attachment Database Functions

**File:** `supabase/migrations/20241128000015_attachment_functions.sql`

#### create_attachment()
```sql
CREATE OR REPLACE FUNCTION create_attachment(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    ticket_id_param UUID DEFAULT NULL,
    message_id_param UUID DEFAULT NULL,
    file_name_param TEXT,
    file_path_param TEXT,
    file_size_param BIGINT,
    mime_type_param TEXT
) RETURNS JSON
```

**Note:** The attachments table uses `file_path` and `mime_type` columns to align with the actual schema in `20241128000007_template_schema.sql`. The `uploaded_by` field is derived from `user_id_param`.

#### list_attachments()
```sql
CREATE OR REPLACE FUNCTION list_attachments(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    ticket_id_param UUID DEFAULT NULL,
    message_id_param UUID DEFAULT NULL,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 50
) RETURNS JSON
```

#### delete_attachment()
```sql
CREATE OR REPLACE FUNCTION delete_attachment(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    attachment_id_param UUID
) RETURNS JSON
```

## Data Models

### Function Response Format

All database functions return JSON with consistent structure:

#### Success Response
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation completed successfully"
}
```

#### Error Response
```json
{
  "success": false,
  "error": "Descriptive error message"
}
```

#### Paginated Response
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 50,
    "hasMore": true,
    "totalPages": 2
  }
}
```

### Audit Log Entry Structure

```sql
INSERT INTO public.audit_logs (
    tenant_id,      -- UUID: Tenant identifier
    user_id,        -- UUID: User who performed action
    action,         -- TEXT: 'team_created', 'ticket_updated', etc.
    table_name,     -- TEXT: 'teams', 'tickets', 'users', 'attachments'
    record_id,      -- UUID: ID of affected record
    changes,        -- JSONB: { old: {...}, new: {...} } or { data: {...} }
    created_at      -- TIMESTAMPTZ: Timestamp of action
)
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: CRUD Consistency
*For any* entity (team, ticket, user, attachment), creating it and then retrieving it by ID should return the same data that was used to create it (excluding auto-generated fields like id, created_at).
**Validates: Requirements 1.3, 2.5, 3.3, 4.1**

### Property 2: Uniqueness Constraints
*For any* tenant schema, attempting to create a team with a duplicate name or a user with a duplicate email should fail with a conflict error, and the original record should remain unchanged.
**Validates: Requirements 1.4, 3.4**

### Property 3: Role-Based Ticket Filtering
*For any* user querying tickets, the returned set should only contain tickets they have permission to view: customers see only their tickets, agents see assigned or unassigned team tickets, managers/admins see all tenant tickets.
**Validates: Requirements 2.2, 2.3, 2.4**

### Property 4: SLA Deadline Calculation
*For any* newly created ticket, the sla_deadline should equal created_at plus the priority's sla_hours converted to an interval.
**Validates: Requirements 2.6**

### Property 5: Audit Log Completeness
*For any* mutation operation (create, update, delete) on teams, tickets, users, or attachments, an audit log entry should exist with the correct tenant_id, user_id, action, table_name, record_id, and changes.
**Validates: Requirements 1.5, 1.7, 2.7, 3.5, 4.3, 4.7, 6.3**

### Property 6: Soft Delete Behavior
*For any* soft-deleted entity (team, user), the record should still exist in the database with is_active=false, and should not appear in default list queries but should be retrievable by ID.
**Validates: Requirements 1.8, 3.8**

### Property 7: Role Hierarchy Enforcement
*For any* user update operation, a manager should not be able to promote a user to system_admin role, and the operation should fail with a permission error.
**Validates: Requirements 3.7**

### Property 8: Status Transition Timestamps
*For any* ticket status change to 'resolved', the resolved_at timestamp should be automatically set to the current time if it was previously null.
**Validates: Requirements 2.9**

### Property 9: Response Format Consistency
*For any* database function call, the response should be valid JSON with either `{ success: true, data: ... }` or `{ success: false, error: ... }` structure.
**Validates: Requirements 5.1, 5.2, 6.5**

### Property 10: Pagination Metadata Accuracy
*For any* paginated list query, the meta.total should equal the actual count of matching records, meta.hasMore should be true iff (page * limit) < total, and meta.totalPages should equal ceil(total / limit).
**Validates: Requirements 5.3**

## Error Handling

### HTTP Status Code Mapping

| Error Type | HTTP Status | Example |
|------------|-------------|---------|
| Validation Error | 400 | Missing required field, invalid format |
| Authentication Error | 401 | Invalid or expired token |
| Permission Error | 403 | Insufficient role, access denied |
| Not Found | 404 | Record doesn't exist |
| Conflict | 409 | Duplicate name/email |
| Server Error | 500 | Database error, unexpected exception |

### Error Response Pattern

```typescript
// In API route
const result = await supabase.rpc('function_name', params);

if (!result.data?.success) {
  const status = result.data?.error?.includes('not found') ? 404 :
                 result.data?.error?.includes('permission') ? 403 :
                 result.data?.error?.includes('already exists') ? 409 : 400;
  return NextResponse.json(result.data, { status });
}

return NextResponse.json(result.data);
```

## Testing Strategy

### Dual Testing Approach

This implementation uses both unit tests and property-based tests:

- **Unit tests**: Verify specific examples, edge cases, and error conditions
- **Property-based tests**: Verify universal properties that should hold across all inputs

### Property-Based Testing Framework

**Framework:** [fast-check](https://github.com/dubzzz/fast-check) for TypeScript/JavaScript tests

**Configuration:** Each property test runs a minimum of 100 iterations.

### Test Categories

#### 1. Database Function Tests (Property-Based)
- **Property 1**: CRUD Consistency - create then retrieve returns same data
- **Property 2**: Uniqueness Constraints - duplicates are rejected
- **Property 3**: Role-Based Filtering - users only see permitted data
- **Property 4**: SLA Calculation - deadline = created_at + sla_hours
- **Property 5**: Audit Logging - all mutations create audit entries
- **Property 6**: Soft Delete - records marked inactive, not removed
- **Property 7**: Role Hierarchy - managers can't create admins
- **Property 8**: Status Timestamps - resolved_at set on resolution
- **Property 9**: Response Format - consistent JSON structure
- **Property 10**: Pagination - accurate metadata

#### 2. API Route Tests (Unit)
- Verify correct context wrapper is used
- Verify correct database function is called
- Verify error responses have correct HTTP status codes
- Verify request validation

### Test File Structure
```
apps/admin/__tests__/
├── api/
│   ├── teams/
│   │   ├── route.test.ts
│   │   └── teams.property.test.ts
│   ├── tickets/
│   │   ├── route.test.ts
│   │   └── tickets.property.test.ts
│   ├── users/
│   │   ├── route.test.ts
│   │   └── users.property.test.ts
│   └── upload/
│       ├── route.test.ts
│       └── attachments.property.test.ts
```

### Property Test Annotation Format
Each property-based test must include:
```typescript
/**
 * **Feature: api-layer-completion, Property 1: CRUD Consistency**
 * **Validates: Requirements 1.3, 2.5, 3.3, 4.1**
 */
```
