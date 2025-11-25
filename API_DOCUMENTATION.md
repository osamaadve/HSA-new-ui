# 🔌 HSA System API Documentation

## Overview

The HSA System provides a comprehensive RESTful API built on Supabase with custom Edge Functions for multi-tenant operations. The API supports full CRUD operations with tenant-aware context and robust security.

## Base URL

- **Development**: `http://localhost:54321`
- **Production**: `https://your-project-id.supabase.co`

## Authentication

All API requests require authentication using JWT tokens provided by Supabase Auth.

### Headers

```http
Authorization: Bearer <jwt_token>
Content-Type: application/json
X-Tenant-Context: <tenant_schema_name> (optional, set by middleware)
```

## Edge Functions

### 1. Set Tenant Context

**Endpoint**: `POST /functions/v1/set-tenant-context`

Sets the database context for a specific tenant based on subdomain.

**Request Body**:
```json
{
  "subdomain": "demo"
}
```

**Response**:
```json
{
  "success": true,
  "tenant": {
    "tenant_id": "uuid",
    "name": "Demo Company",
    "schema_name": "tenant_demo",
    "mode": "single",
    "subscription_tier": "professional",
    "features": {},
    "limits": {},
    "settings": {}
  },
  "message": "Tenant context set successfully"
}
```

**Error Responses**:
```json
{
  "error": "Tenant not found or inactive",
  "details": "No active tenant found for subdomain: invalid"
}
```

### 2. Provision Tenant

**Endpoint**: `POST /functions/v1/provision-tenant`

Creates a new tenant with complete schema setup.

**Request Body**:
```json
{
  "name": "New Company",
  "subdomain": "newco",
  "admin_email": "admin@newco.com",
  "mode": "single",
  "subscription_tier": "basic",
  "settings": {
    "branding": {
      "primaryColor": "#3b82f6",
      "companyName": "New Company"
    }
  }
}
```

**Response**:
```json
{
  "success": true,
  "message": "Tenant provisioned successfully",
  "tenant": {
    "id": "uuid",
    "name": "New Company",
    "subdomain": "newco",
    "schema_name": "tenant_newco",
    "mode": "single",
    "subscription_tier": "basic",
    "admin_email": "admin@newco.com",
    "login_url": "https://newco.yourdomain.com",
    "status": "active",
    "created_at": "2024-01-01T00:00:00.000Z"
  },
  "next_steps": [
    "Access your tenant at the provided login URL",
    "Complete the initial setup process",
    "Configure your support teams and categories",
    "Invite additional users to your tenant"
  ]
}
```

## Database API (Supabase Auto-generated)

### Authentication

#### Sign In
```http
POST /auth/v1/token?grant_type=password
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

#### Sign Out
```http
POST /auth/v1/logout
Authorization: Bearer <token>
```

### Tenant Management (Public Schema)

#### List Tenants
```http
GET /rest/v1/tenants?select=*
Authorization: Bearer <token>
```

#### Get Tenant by Subdomain
```http
GET /rest/v1/rpc/get_tenant_by_subdomain
Content-Type: application/json

{
  "subdomain_input": "demo"
}
```

### Tenant Data (Tenant-specific Schema)

**Note**: All tenant data operations require proper tenant context to be set.

#### Users

**List Users**:
```http
GET /rest/v1/users?select=*
Authorization: Bearer <token>
```

**Create User**:
```http
POST /rest/v1/users
Content-Type: application/json
Authorization: Bearer <token>

{
  "email": "newuser@example.com",
  "name": "New User",
  "role": "support_agent",
  "team_id": "uuid",
  "settings": {}
}
```

**Update User**:
```http
PATCH /rest/v1/users?id=eq.<user_id>
Content-Type: application/json
Authorization: Bearer <token>

{
  "name": "Updated Name",
  "settings": {"theme": "dark"}
}
```

#### Tickets

**List Tickets**:
```http
GET /rest/v1/tickets?select=*,priority:ticket_priorities(*),category:ticket_categories(*),assignee:users(*)
Authorization: Bearer <token>
```

**Create Ticket**:
```http
POST /rest/v1/tickets
Content-Type: application/json
Authorization: Bearer <token>

{
  "title": "Issue with login",
  "description": "Cannot access dashboard",
  "priority_id": "uuid",
  "category_id": "uuid",
  "customer_id": "uuid",
  "source": "web",
  "tags": ["login", "authentication"]
}
```

**Update Ticket**:
```http
PATCH /rest/v1/tickets?id=eq.<ticket_id>
Content-Type: application/json
Authorization: Bearer <token>

{
  "status": "in_progress",
  "assignee_id": "uuid"
}
```

#### Teams

**List Teams**:
```http
GET /rest/v1/teams?select=*
Authorization: Bearer <token>
```

**Create Team**:
```http
POST /rest/v1/teams
Content-Type: application/json
Authorization: Bearer <token>

{
  "name": "Technical Support",
  "description": "Handles technical issues",
  "settings": {
    "distribution_method": "round_robin",
    "max_tickets_per_agent": 15
  }
}
```

## Database Functions (RPC)

### Tenant Management Functions

#### Create Tenant
```http
POST /rest/v1/rpc/create_tenant
Content-Type: application/json
Authorization: Bearer <service_role_token>

{
  "tenant_name": "Test Company",
  "subdomain_input": "test",
  "tenant_mode": "single",
  "subscription_tier_input": "basic"
}
```

#### Delete Tenant
```http
POST /rest/v1/rpc/delete_tenant
Content-Type: application/json
Authorization: Bearer <service_role_token>

{
  "tenant_id_input": "uuid"
}
```

#### Get Tenant Health
```http
POST /rest/v1/rpc/get_tenant_health
Content-Type: application/json
Authorization: Bearer <service_role_token>

{
  "tenant_id_input": "uuid"
}
```

### Validation Functions

#### Validate Deployment
```http
POST /rest/v1/rpc/validate_deployment
Authorization: Bearer <service_role_token>
```

#### Get System Health
```http
POST /rest/v1/rpc/get_system_health
Authorization: Bearer <service_role_token>
```

#### Run Deployment Tests
```http
POST /rest/v1/rpc/run_deployment_tests
Authorization: Bearer <service_role_token>
```

## Real-time Subscriptions

### Subscribe to Ticket Changes
```javascript
const supabase = createClient(url, key)

// Subscribe to ticket updates in current tenant
const subscription = supabase
  .channel('tickets')
  .on('postgres_changes', 
    { 
      event: '*', 
      schema: 'tenant_demo', // Dynamic based on tenant context
      table: 'tickets' 
    }, 
    (payload) => {
      console.log('Ticket changed:', payload)
    }
  )
  .subscribe()
```

### Subscribe to User Status Changes
```javascript
const subscription = supabase
  .channel('users')
  .on('postgres_changes', 
    { 
      event: 'UPDATE', 
      schema: 'tenant_demo',
      table: 'users',
      filter: 'status=eq.active'
    }, 
    (payload) => {
      console.log('User status changed:', payload)
    }
  )
  .subscribe()
```

## Error Handling

### HTTP Status Codes

- **200**: Success
- **201**: Created
- **400**: Bad Request
- **401**: Unauthorized
- **403**: Forbidden (usually RLS policy violation)
- **404**: Not Found
- **409**: Conflict (duplicate data)
- **500**: Internal Server Error

### Error Response Format

```json
{
  "error": "Error Type",
  "message": "Human readable error message",
  "details": "Technical details if available",
  "code": "ERROR_CODE"
}
```

### Common Errors

**1. Tenant Context Not Set**:
```json
{
  "error": "Tenant context required",
  "message": "No tenant context has been set for this session",
  "code": "TENANT_CONTEXT_MISSING"
}
```

**2. Insufficient Permissions**:
```json
{
  "error": "Insufficient permissions",
  "message": "User role 'customer' cannot perform this action",
  "code": "PERMISSION_DENIED"
}
```

**3. Tenant Not Found**:
```json
{
  "error": "Tenant not found",
  "message": "No active tenant found for subdomain: invalid",
  "code": "TENANT_NOT_FOUND"
}
```

## Rate Limiting

- **Edge Functions**: 100 requests/minute per IP
- **Database API**: 1000 requests/minute per authenticated user
- **Auth API**: 60 requests/hour per IP for auth operations

## Security Considerations

### Row Level Security (RLS)

All tenant data is protected by RLS policies:

1. **Users can only access their tenant's data**
2. **Role-based access within tenants**
3. **Cross-tenant access is impossible**
4. **Audit logs track all data access**

### Authentication

- **JWT tokens** for API access
- **Service role key** required for tenant provisioning
- **Session management** with automatic refresh
- **Multi-factor authentication** support (configurable)

### Data Validation

- **Input sanitization** on all endpoints
- **Schema validation** using database constraints
- **Business logic validation** in Edge Functions
- **File upload scanning** for attachments

## Usage Examples

### JavaScript/TypeScript Client

```typescript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://your-project.supabase.co',
  'your-anon-key'
)

// Set tenant context
const { data: tenantData } = await supabase.functions.invoke(
  'set-tenant-context',
  { body: { subdomain: 'demo' } }
)

// Create a ticket
const { data: ticket, error } = await supabase
  .from('tickets')
  .insert({
    title: 'New Issue',
    description: 'Description here',
    priority_id: 'uuid',
    category_id: 'uuid',
    customer_id: 'uuid'
  })
  .select()
```

### cURL Examples

```bash
# Set tenant context
curl -X POST "https://your-project.supabase.co/functions/v1/set-tenant-context" \
  -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"subdomain": "demo"}'

# Create a ticket
curl -X POST "https://your-project.supabase.co/rest/v1/tickets" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "New Issue",
    "description": "Description here",
    "priority_id": "uuid",
    "category_id": "uuid", 
    "customer_id": "uuid"
  }'
```

## Testing the API

### Postman Collection

A comprehensive Postman collection is available with:
- All endpoints pre-configured
- Environment variables for easy switching
- Test scripts for validation
- Example requests and responses

### API Testing Script

```bash
#!/bin/bash
# Basic API health check

echo "Testing HSA API..."

# Test tenant context
response=$(curl -s -X POST "$SUPABASE_URL/functions/v1/set-tenant-context" \
  -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"subdomain": "demo"}')

if [[ $response == *"success"* ]]; then
  echo "✅ Tenant context API working"
else
  echo "❌ Tenant context API failed"
fi

# Test deployment validation
validation=$(curl -s -X POST "$SUPABASE_URL/rest/v1/rpc/validate_deployment" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY")

if [[ $validation == *"PASS"* ]]; then
  echo "✅ Deployment validation passed"
else
  echo "❌ Deployment validation failed"
fi

echo "API testing complete."
```

---

**📝 Note**: This API documentation covers the core functionality. Additional endpoints and features will be documented as they are implemented in subsequent development phases.
