# Requirements Document

## Introduction

This document specifies the requirements for completing the API Layer (Task 2.3) in the HSA (Help Support Application) multi-tenant system. The current API routes for Teams, Tickets, Users, and Upload use direct `.from()` queries against Supabase tables. This feature migrates these routes to use database functions via `.rpc()` calls, ensuring consistent patterns with audit logging, validation, and proper error handling across all API endpoints.

The migration follows the established pattern from `/api/admin/tenants` which successfully uses database functions like `list_tenants()` and `create_tenant_with_schema()`.

## Glossary

- **Database Function**: A PostgreSQL function called via Supabase `.rpc()` that encapsulates business logic, validation, and audit logging.
- **Direct Query**: A Supabase query using `.from('table_name')` that directly accesses tables without going through a database function.
- **Context Wrapper**: Middleware functions (`withAuthenticatedContext`, `withManagerContext`, `withAgentContext`, `withSystemAdminContext`) that set tenant context and validate user permissions.
- **Audit Logging**: Recording of all data mutations to `public.audit_logs` for compliance and debugging.
- **Schema-Level Operations**: Operations that work within a tenant's isolated schema (e.g., `tenant_acme.teams`).
- **Tenant Context**: Session variables (`app.current_tenant_id`, `app.current_tenant_schema`) identifying the active tenant for database operations.
- **SLA (Service Level Agreement)**: Response time commitments based on ticket priority.

## Requirements

### Requirement 1: Teams API Database Functions

**User Story:** As a developer, I want Teams API routes to use database functions, so that team operations have consistent validation, audit logging, and error handling.

#### Acceptance Criteria

1. WHEN a GET request is made to `/api/teams` THEN the System SHALL call `list_teams()` database function with tenant context, filtering, and pagination parameters.
2. WHEN `list_teams()` is called THEN the System SHALL return teams with member counts and active ticket counts aggregated.
3. WHEN a POST request is made to `/api/teams` THEN the System SHALL call `create_team()` database function with team data and requesting user ID.
4. WHEN `create_team()` is called THEN the System SHALL validate team name uniqueness within the tenant schema.
5. WHEN `create_team()` succeeds THEN the System SHALL insert an audit log entry with action 'team_created'.
6. WHEN a PATCH request is made to `/api/teams` THEN the System SHALL call `update_team()` database function with team ID and updates.
7. WHEN `update_team()` succeeds THEN the System SHALL insert an audit log entry with action 'team_updated' and changes recorded.
8. WHEN a DELETE request is made to `/api/teams/[id]` THEN the System SHALL call `delete_team()` database function with soft delete behavior.

### Requirement 2: Tickets API Database Functions

**User Story:** As a developer, I want Tickets API routes to use database functions, so that ticket operations have role-based filtering, SLA calculation, and audit trails.

#### Acceptance Criteria

1. WHEN a GET request is made to `/api/tickets` THEN the System SHALL call `list_tickets()` database function with role-based filtering applied.
2. WHEN `list_tickets()` is called by a customer THEN the System SHALL return only tickets where requester_id matches the requesting user.
3. WHEN `list_tickets()` is called by an agent THEN the System SHALL return tickets assigned to them or unassigned in their team.
4. WHEN `list_tickets()` is called by a manager or admin THEN the System SHALL return all tickets in the tenant.
5. WHEN a POST request is made to `/api/tickets` THEN the System SHALL call `create_ticket()` database function with ticket data.
6. WHEN `create_ticket()` is called THEN the System SHALL calculate SLA deadline based on priority's sla_hours value.
7. WHEN `create_ticket()` succeeds THEN the System SHALL generate a unique ticket_number and insert an audit log entry.
8. WHEN a PATCH request is made to `/api/tickets/[id]` THEN the System SHALL call `update_ticket()` database function with status tracking.
9. WHEN ticket status changes to 'resolved' THEN the System SHALL set resolved_at timestamp automatically.
10. WHEN a DELETE request is made to `/api/tickets` THEN the System SHALL call `delete_tickets()` database function restricted to system_admin role.

### Requirement 3: Users API Database Functions

**User Story:** As a developer, I want Users API routes to use database functions, so that user operations in tenant schemas have proper validation and audit logging.

#### Acceptance Criteria

1. WHEN a GET request is made to `/api/users` THEN the System SHALL call `list_schema_users()` database function with filtering and pagination.
2. WHEN `list_schema_users()` is called THEN the System SHALL return users from the tenant's schema with team assignments and ticket counts.
3. WHEN a POST request is made to `/api/users` THEN the System SHALL call `create_schema_user()` database function with user data.
4. WHEN `create_schema_user()` is called THEN the System SHALL validate email uniqueness within the tenant schema.
5. WHEN `create_schema_user()` succeeds THEN the System SHALL insert an audit log entry with action 'user_created'.
6. WHEN a PATCH request is made to `/api/users/[id]` THEN the System SHALL call `update_schema_user()` database function.
7. WHEN `update_schema_user()` is called THEN the System SHALL enforce role hierarchy (managers cannot promote to admin).
8. WHEN a DELETE request is made to `/api/users/[id]` THEN the System SHALL call `delete_schema_user()` with soft delete behavior.

### Requirement 4: Upload API Database Functions

**User Story:** As a developer, I want Upload API routes to use database functions for attachment records, so that file metadata is consistently tracked with audit logging.

#### Acceptance Criteria

1. WHEN a file is uploaded via POST `/api/upload` THEN the System SHALL call `create_attachment()` database function after storage upload succeeds.
2. WHEN `create_attachment()` is called THEN the System SHALL validate ticket/message access based on user role.
3. WHEN `create_attachment()` succeeds THEN the System SHALL insert an audit log entry with action 'attachment_created'.
4. WHEN a GET request is made to `/api/upload` THEN the System SHALL call `list_attachments()` database function with role-based filtering.
5. WHEN `list_attachments()` is called by a customer THEN the System SHALL return only attachments on their tickets.
6. WHEN a DELETE request is made to `/api/upload` THEN the System SHALL call `delete_attachment()` database function before storage deletion.
7. WHEN `delete_attachment()` succeeds THEN the System SHALL insert an audit log entry with action 'attachment_deleted'.

### Requirement 5: API Response Standardization

**User Story:** As a developer, I want all API responses to follow a consistent format, so that frontend code can handle responses uniformly.

#### Acceptance Criteria

1. WHEN a database function succeeds THEN the System SHALL return JSON with structure `{ success: true, data: <result>, message?: string }`.
2. WHEN a database function fails THEN the System SHALL return JSON with structure `{ success: false, error: <message> }`.
3. WHEN returning paginated data THEN the System SHALL include meta object with `{ total, page, limit, hasMore, totalPages }`.
4. WHEN an error occurs THEN the System SHALL return appropriate HTTP status codes: 400 for validation, 403 for permission, 404 for not found, 409 for conflicts, 500 for server errors.

### Requirement 6: Database Function Standards

**User Story:** As a database administrator, I want all database functions to follow consistent patterns, so that maintenance and debugging are simplified.

#### Acceptance Criteria

1. WHEN creating a database function THEN the System SHALL use `SECURITY DEFINER` for cross-schema access.
2. WHEN creating a database function THEN the System SHALL include input validation with descriptive error messages.
3. WHEN a mutation function succeeds THEN the System SHALL insert a record into `public.audit_logs` with tenant_id, user_id, action, table_name, record_id, and changes.
4. WHEN creating a database function THEN the System SHALL grant execute permission to the `authenticated` role.
5. WHEN a database function returns data THEN the System SHALL use JSON/JSONB format for complex responses.
