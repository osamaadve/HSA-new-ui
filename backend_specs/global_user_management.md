# Global User Management API Specification

**Date:** December 1, 2024  
**Status:** Backend Required

---

## Overview

This document specifies the backend API requirements for the Global User Management feature. System administrators need to view, filter, search, and manage users across all tenants from a centralized interface.

---

## API Endpoints

### 1. List All Users (Cross-Tenant)

**Endpoint:** `GET /api/admin/users`

**Description:** Returns a list of all users across all tenants with filtering, search, and pagination support.

**Query Parameters:**
- `search` (optional): Search by name or email (case-insensitive)
- `role` (optional): Filter by role (`customer`, `support_agent`, `support_manager`, `system_admin`)
- `status` (optional): Filter by status (`active`, `inactive`, `suspended`)
- `tenant_id` (optional): Filter by tenant ID
- `page` (optional): Page number for pagination (default: 1)
- `limit` (optional): Items per page (default: 25)
- `sort_by` (optional): Field to sort by (default: `created_at`)
- `sort_order` (optional): `asc` or `desc` (default: `desc`)

**Response:**
```json
{
  "users": [
    {
      "id": "uuid",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "support_agent",
      "status": "active",
      "tenant_id": "tenant-uuid",
      "tenant_name": "Acme Corp",
      "avatar_url": "https://...",
      "phone": "+1234567890",
      "last_login": "2024-12-01T12:00:00Z",
      "created_at": "2024-11-01T00:00:00Z",
      "updated_at": "2024-12-01T00:00:00Z"
    }
  ],
  "pagination": {
    "total": 100,
    "page": 1,
    "limit": 25,
    "total_pages": 4
  }
}
```

**Permissions:** System Admin only

**SQL Implementation Notes:**
- Join `public.users` with `public.tenants` to get tenant names
- System admins can view users from all tenants
- Apply WHERE clauses for each filter parameter
- Use ILIKE for case-insensitive search on name and email
- Return NULL for `tenant_name` if user is a system admin

---

### 2. Get Single User

**Endpoint:** `GET /api/admin/users/:id`

**Description:** Returns detailed information about a specific user.

**Path Parameters:**
- `id`: User UUID

**Response:**
```json
{
  "user": {
    "id": "uuid",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "support_agent",
    "status": "active",
    "tenant_id": "tenant-uuid",
    "tenant_name": "Acme Corp",
    "avatar_url": "https://...",
    "phone": "+1234567890",
    "last_login": "2024-12-01T12:00:00Z",
    "created_at": "2024-11-01T00:00:00Z",
    "updated_at": "2024-12-01T00:00:00Z"
  }
}
```

**Permissions:** System Admin only

---

### 3. Create User

**Endpoint:** `POST /api/admin/users`

**Description:** Creates a new user in the system.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "role": "support_agent",
  "tenant_id": "tenant-uuid",  // Required unless role is system_admin
  "phone": "+1234567890",      // Optional
  "avatar_url": "https://...", // Optional
  "password": "initial-password" // Optional, sends reset email if omitted
}
```

**Response:**
```json
{
  "user": {
    "id": "uuid",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "support_agent",
    "status": "active",
    "tenant_id": "tenant-uuid",
    "created_at": "2024-12-01T00:00:00Z"
  }
}
```

**Validation:**
- Email must be unique
- Email must be valid format
- Name must be at least 2 characters
- Role must be one of: `customer`, `support_agent`, `support_manager`, `system_admin`
- `tenant_id` is required unless role is `system_admin`
- `tenant_id` must reference a valid existing tenant

**Permissions:** System Admin only

**Side Effects:**
- Creates user in `public.users` table
- If password not provided, sends password reset email
- If role is `support_agent` or `support_manager`, may need to assign to default team

---

### 4. Update User

**Endpoint:** `PATCH /api/admin/users/:id`

**Description:** Updates an existing user's information.

**Path Parameters:**
- `id`: User UUID

**Request Body (all fields optional):**
```json
{
  "name": "John Smith",
  "role": "support_manager",
  "status": "suspended",
  "tenant_id": "new-tenant-uuid",
  "phone": "+1234567890",
  "avatar_url": "https://..."
}
```

**Response:**
```json
{
  "user": {
    "id": "uuid",
    "name": "John Smith",
    "email": "john@example.com",
    "role": "support_manager",
    "status": "suspended",
    "updated_at": "2024-12-01T00:00:00Z"
  }
}
```

**Validation:**
- Email cannot be changed (security measure)
- Status must be one of: `active`, `inactive`, `suspended`
- Cannot change own status or role (prevent self-lockout)

**Permissions:** System Admin only

**Side Effects:**
- Updates `public.users` table
- Logs audit trail of changes
- If status changed to `suspended`, invalidates all active sessions for that user

---

### 5. Delete User

**Endpoint:** `DELETE /api/admin/users/:id`

**Description:** Permanently deletes a user from the system.

**Path Parameters:**
- `id`: User UUID

**Response:**
```json
{
  "success": true,
  "message": "User deleted successfully"
}
```

**Validation:**
- Cannot delete yourself (prevent self-lockout)
- Cannot delete the last system admin

**Permissions:** System Admin only

**Side Effects:**
- Soft delete: Sets `deleted_at` timestamp instead of hard delete
- Invalidates all active sessions
- May need to reassign tickets/tasks owned by this user
- Logs audit trail

---

### 6. Reset User Password

**Endpoint:** `POST /api/admin/users/:id/reset-password`

**Description:** Sends a password reset email to the user.

**Path Parameters:**
- `id`: User UUID

**Response:**
```json
{
  "success": true,
  "message": "Password reset email sent"
}
```

**Permissions:** System Admin only

**Side Effects:**
- Generates password reset token
- Sends email to user's email address
- Token expires in 24 hours

---

## Database Schema Requirements

### Required Tables

#### `public.users` Table
Already exists, but verify it includes:
- `id` (UUID, primary key)
- `name` (VARCHAR)
- `email` (VARCHAR, unique)
- `role` (VARCHAR or ENUM)
- `status` (VARCHAR or ENUM)
- `tenant_id` (UUID, nullable, foreign key to tenants)
- `avatar_url` (VARCHAR, nullable)
- `phone` (VARCHAR, nullable)
- `last_login` (TIMESTAMP, nullable)
- `created_at` (TIMESTAMP)
- `updated_at` (TIMESTAMP)
- `deleted_at` (TIMESTAMP, nullable)

### Required Indexes
- `idx_users_email` on `email` (for login lookups)
- `idx_users_tenant_id` on `tenant_id` (for filtering by tenant)
- `idx_users_role` on `role` (for filtering by role)
- `idx_users_status` on `status` (for filtering by status)
- `idx_users_created_at` on `created_at` (for sorting)

---

## Security Considerations

### Authentication
- All endpoints require authentication
- System admin role check on every request
- Use JWT tokens with `role` claim

### Authorization
- Verify `role === 'system_admin'` before allowing access
- Log all administrative actions (create, update, delete, status changes)
- Prevent self-modification of critical fields (own role, own status)

### Rate Limiting
- List endpoint: 60 requests per minute
- Create/Update/Delete: 30 requests per minute
- Password reset: 10 requests per minute (prevent abuse)

### Audit Trail
Log the following in `audit_log` table:
- User ID of admin performing action
- Action type (create, update, delete, reset_password, status_change)
- Target user ID
- Changed fields (before/after values)
- Timestamp
- IP address

---

## Implementation Checklist

- [ ] Create or update `/api/admin/users` route file
- [ ] Implement GET handler with search/filter logic
- [ ] Implement POST handler for user creation
- [ ] Implement PATCH handler for user updates
- [ ] Implement DELETE handler (soft delete)
- [ ] Implement password reset endpoint
- [ ] Add system admin permission checks
- [ ] Add input validation (Zod schemas)
- [ ] Implement audit logging
- [ ] Add database indexes
- [ ] Test all endpoints with Postman/Thunder Client
- [ ] Handle edge cases (last admin, self-modification, etc.)

---

## Error Responses

### 400 Bad Request
```json
{
  "error": "Validation error",
  "details": {
    "email": "Invalid email format",
    "tenant_id": "Tenant not found"
  }
}
```

### 401 Unauthorized
```json
{
  "error": "Authentication required"
}
```

### 403 Forbidden
```json
{
  "error": "Insufficient permissions. System admin access required."
}
```

### 404 Not Found
```json
{
  "error": "User not found"
}
```

### 409 Conflict
```json
{
  "error": "Email already exists"
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error",
  "message": "An unexpected error occurred"
}
```

---

## Testing Strategy

### Unit Tests
- Test each handler function independently
- Mock database calls
- Test validation logic

### Integration Tests
- Test full request/response cycle
- Use test database
- Verify audit logging
- Test permission checks

### Manual Testing
1. Create user with valid data
2. Create user with invalid data (verify validation)
3. Update user status
4. Delete user
5. Reset password
6. Search and filter users
7. Verify audit logs are created
8. Test as non-admin user (should be denied)

---

## Notes

- This API is for system administrators only
- The existing `/users` endpoint (if it exists) is likely tenant-scoped for support managers
- Consider implementing bulk operations (bulk activate, bulk delete) in future iterations
- May want to add user import/export functionality later
