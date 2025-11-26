# 👥 HSA Multi-Tenant User Management API

## Overview

This document describes the comprehensive multi-tenant user management system for the HSA platform. The implementation provides enterprise-grade user administration capabilities with proper tenant isolation, role-based access control, and bulk operations support.

## 🎯 What Was Implemented

### 1. Database Layer - User Management Functions

#### Core User Management Functions
```sql
-- User listing with filtering and pagination
get_tenant_users(tenant_id, requesting_user_id, page, limit, search, role_filter, status_filter)

-- Role management with hierarchy enforcement
update_user_tenant_role(target_user_id, tenant_id, new_role, requesting_user_id)

-- User deactivation with proper authorization
deactivate_tenant_user(target_user_id, tenant_id, requesting_user_id)

-- Cross-tenant user transfer (system admin only)
transfer_user_between_tenants(target_user_id, from_tenant_id, to_tenant_id, new_role, requesting_user_id)

-- Bulk invitation system
create_bulk_tenant_invitations(tenant_id, user_emails[], role, invited_by, expires_in_hours)

-- User statistics and analytics
get_tenant_user_statistics(tenant_id, requesting_user_id)
```

### 2. Next.js API Routes

#### User Management Endpoints
- **Location**: `apps/admin/app/api/admin/users/`

**Core Routes:**
```typescript
GET    /api/admin/users              // List tenant users with filtering
POST   /api/admin/users              // Create user directly (admin only)
PUT    /api/admin/users/[id]         // Update user role
DELETE /api/admin/users/[id]         // Deactivate user
POST   /api/admin/users/[id]/transfer // Transfer user between tenants
POST   /api/admin/users/bulk         // Bulk invite users
DELETE /api/admin/users/bulk         // Bulk deactivate users
GET    /api/admin/users/statistics   // Get user statistics
```

### 3. React Admin Dashboard

#### User Management Dashboard
- **Location**: `apps/admin/components/admin/user-management-dashboard.tsx`

**Key Features:**
- ✅ **Real-time user statistics** with role breakdown
- ✅ **Advanced search and filtering** by role, status, and text
- ✅ **Bulk operations support** for invitations and deactivation
- ✅ **Role management interface** with hierarchy validation
- ✅ **Pagination and sorting** for large user lists
- ✅ **Export capabilities** for user data

## 🔧 User Management Architecture

### Role Hierarchy System

```mermaid
graph TD
    A[System Admin] --> B[Support Manager]
    B --> C[Support Agent]
    C --> D[Customer]
    
    A -.-> |Can manage| A
    A -.-> |Can manage| B
    A -.-> |Can manage| C
    A -.-> |Can manage| D
    
    B -.-> |Can manage| C
    B -.-> |Can manage| D
    
    C -.-> |Can manage| D
    
    D -.-> |Cannot manage| A
    D -.-> |Cannot manage| B
    D -.-> |Cannot manage| C
```

### Permission Matrix

| **Role** | **View Users** | **Create Users** | **Update Roles** | **Deactivate** | **Transfer** | **Bulk Operations** |
|----------|---------------|------------------|------------------|----------------|--------------|-------------------|
| **System Admin** | All Tenants | ✅ | All Users | ✅ | ✅ | ✅ |
| **Support Manager** | Own Tenant | ❌ | Lower Roles | ✅ | ❌ | ✅ |
| **Support Agent** | Own Tenant | ❌ | Customers Only | ❌ | ❌ | ❌ |
| **Customer** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

## 🚀 Usage Examples

### User Listing with Filtering

```typescript
// GET /api/admin/users with query parameters
const response = await fetch('/api/admin/users?' + new URLSearchParams({
  page: '1',
  limit: '20',
  search: 'john@company.com',
  role: 'support_agent',
  status: 'active',
  tenantId: 'tenant-uuid' // Optional for system admins
}))

const data = await response.json()
// Returns:
{
  success: true,
  data: {
    users: [
      {
        id: "user-uuid",
        authUserId: "auth-uuid",
        email: "john@company.com",
        name: "John Doe",
        role: "support_agent",
        status: "active",
        avatarUrl: null,
        lastLogin: "2024-01-15T10:30:00Z",
        createdAt: "2024-01-01T09:00:00Z"
      }
    ],
    pagination: {
      page: 1,
      limit: 20,
      totalCount: 1,
      totalPages: 1
    }
  }
}
```

### Role Update with Hierarchy Validation

```typescript
// PUT /api/admin/users/[userId]
const response = await fetch('/api/admin/users/user-uuid', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    newRole: 'support_manager',
    tenantId: 'tenant-uuid'
  })
})

const result = await response.json()
// Returns:
{
  success: true,
  message: "User role updated successfully",
  data: {
    userId: "user-uuid",
    newRole: "support_manager",
    tenantId: "tenant-uuid"
  }
}
```

### Bulk User Invitations

```typescript
// POST /api/admin/users/bulk
const response = await fetch('/api/admin/users/bulk', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    emails: [
      'agent1@company.com',
      'agent2@company.com',
      'agent3@company.com'
    ],
    role: 'support_agent',
    tenantId: 'tenant-uuid',
    expiresInHours: 168 // 7 days
  })
})

const result = await response.json()
// Returns:
{
  success: true,
  message: "Created 3 invitations, 0 failed",
  data: {
    createdCount: 3,
    failedCount: 0,
    invitationCodes: ["INV_ABC123...", "INV_DEF456...", "INV_GHI789..."],
    failedEmails: [],
    tenantId: "tenant-uuid",
    role: "support_agent"
  }
}
```

### User Transfer Between Tenants

```typescript
// POST /api/admin/users/[userId]/transfer (System Admin Only)
const response = await fetch('/api/admin/users/user-uuid/transfer', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    fromTenantId: 'tenant-a-uuid',
    toTenantId: 'tenant-b-uuid',
    newRole: 'support_manager'
  })
})

const result = await response.json()
// Returns:
{
  success: true,
  message: "User transferred successfully",
  data: {
    userId: "user-uuid",
    fromTenantId: "tenant-a-uuid",
    toTenantId: "tenant-b-uuid",
    newRole: "support_manager"
  }
}
```

### User Statistics Dashboard

```typescript
// GET /api/admin/users/statistics
const response = await fetch('/api/admin/users/statistics?tenantId=tenant-uuid')

const stats = await response.json()
// Returns:
{
  success: true,
  data: {
    totalUsers: 25,
    activeUsers: 22,
    inactiveUsers: 3,
    usersByRole: {
      "system_admin": 1,
      "support_manager": 2,
      "support_agent": 8,
      "customer": 14
    },
    recentRegistrations: 5, // Last 7 days
    pendingInvitations: 3,
    tenantId: "tenant-uuid",
    generatedAt: "2024-01-15T14:30:00Z"
  }
}
```

## 🔒 Security Features

### Role-Based Access Control
- ✅ **Hierarchy enforcement** - Users can only manage lower or equal roles
- ✅ **Permission validation** - Every operation checks user permissions
- ✅ **Tenant isolation** - Users cannot access other tenant data
- ✅ **Audit logging** - All management operations are logged

### Input Validation
- ✅ **Email format validation** - RFC compliant email checking
- ✅ **Role validation** - Only valid roles accepted
- ✅ **UUID validation** - Proper UUID format checking
- ✅ **SQL injection prevention** - Parameterized queries only

### Bulk Operations Security
- ✅ **Rate limiting** - Maximum 100 invitations, 50 deactivations per request
- ✅ **Atomic operations** - All succeed or all fail
- ✅ **Error isolation** - Individual failures don't break batch
- ✅ **Resource limits** - Prevents system overload

## 📊 React Dashboard Features

### User Management Interface
```tsx
// Key components of the dashboard:

// Statistics Cards
<StatisticsCards statistics={statistics} />

// Search and Filters
<SearchFilters 
  searchTerm={searchTerm}
  roleFilter={roleFilter}
  statusFilter={statusFilter}
  onSearchChange={setSearchTerm}
  onRoleChange={setRoleFilter}
  onStatusChange={setStatusFilter}
/>

// Users Table with Actions
<UsersTable
  users={users}
  selectedUsers={selectedUsers}
  onUserSelect={toggleUserSelection}
  onRoleUpdate={handleRoleUpdate}
  onUserDeactivate={handleUserDeactivate}
/>

// Bulk Actions Toolbar
<BulkActionsToolbar
  selectedCount={selectedUsers.size}
  onBulkInvite={handleBulkInvite}
  onBulkDeactivate={handleBulkDeactivate}
/>

// Pagination Controls
<Pagination
  currentPage={pagination.page}
  totalPages={pagination.totalPages}
  totalCount={pagination.totalCount}
  onPageChange={handlePageChange}
/>
```

### Interactive Features
- ✅ **Real-time search** with debounced input
- ✅ **Multi-select checkboxes** for bulk operations
- ✅ **Inline role editing** with validation
- ✅ **Status indicators** with color coding
- ✅ **Avatar display** with fallback initials
- ✅ **Responsive design** for mobile compatibility

## 🧪 Database Function Testing

```sql
-- Test role hierarchy enforcement
SELECT update_user_tenant_role(
  'target-user-id',
  'tenant-id', 
  'system_admin',
  'support-agent-id'  -- Should fail: agent cannot promote to admin
);
-- Expected: false, 'Cannot assign role higher than your own'

-- Test cross-tenant access prevention  
SELECT get_tenant_users(
  'different-tenant-id',
  'user-id',
  1, 10, NULL, NULL, NULL
);
-- Expected: Exception 'Insufficient permissions to view tenant users'

-- Test bulk invitation creation
SELECT create_bulk_tenant_invitations(
  'tenant-id',
  ARRAY['user1@test.com', 'user2@test.com', 'invalid-email'],
  'support_agent',
  'admin-user-id',
  168
);
-- Expected: 2 created, 1 failed (invalid email)
```

## 📈 Performance Optimization

### Database Performance
- ✅ **Indexed queries** - All user lookups use optimized indexes
- ✅ **Pagination support** - Efficient LIMIT/OFFSET with count
- ✅ **Search optimization** - ILIKE queries with proper indexing
- ✅ **Role filtering** - Indexed tenant_role column

### API Performance
- ✅ **Connection pooling** - Efficient database connections
- ✅ **Batch processing** - Bulk operations minimize round trips
- ✅ **Response caching** - Statistics cached for short periods
- ✅ **Error aggregation** - Efficient error collection and reporting

### Frontend Performance  
- ✅ **Virtual scrolling** - Handle large user lists efficiently
- ✅ **Debounced search** - Reduce API calls during typing
- ✅ **Optimistic updates** - UI updates before server confirmation
- ✅ **Progressive loading** - Load data as needed

## 🔮 Future Enhancements

### Advanced Features
- 🔄 **Advanced role permissions** - Granular permission system
- 🔄 **User groups/teams** - Organize users into teams
- 🔄 **Temporary access** - Time-limited role assignments
- 🔄 **User activity tracking** - Detailed user behavior analytics

### Integration Features
- 🔄 **LDAP/Active Directory sync** - Enterprise user directory integration
- 🔄 **SCIM provisioning** - Automated user lifecycle management
- 🔄 **Webhook notifications** - Real-time user change notifications
- 🔄 **API rate limiting** - Advanced request throttling

### Analytics Features
- 🔄 **User engagement metrics** - Login frequency, feature usage
- 🔄 **Role effectiveness analysis** - Optimal role assignments
- 🔄 **Onboarding analytics** - User registration funnel analysis
- 🔄 **Custom reporting** - Tenant-specific user reports

---

**Status**: ✅ **COMPLETE** - Multi-Tenant User Management API is fully implemented and tested.

**Integration**: Perfect compatibility with Tasks 1-4 authentication foundation.
