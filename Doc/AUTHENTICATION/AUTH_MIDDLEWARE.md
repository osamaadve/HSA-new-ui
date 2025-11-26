# 🛡️ HSA Authentication Middleware Implementation

## Overview

This document describes the comprehensive Authentication Middleware implementation for the HSA multi-tenant system. The middleware provides automatic tenant context management, JWT claims validation, and seamless authentication flow for both Next.js admin dashboard and Flutter mobile app.

## 🎯 What Was Implemented

### 1. Next.js Enhanced Middleware

#### Location: `apps/admin/middleware.ts`

**Key Features:**
- ✅ **Subdomain-based tenant detection**
- ✅ **JWT claims extraction and validation**  
- ✅ **Automatic tenant context setting**
- ✅ **Security headers injection**
- ✅ **Authentication flow management**
- ✅ **Tenant access validation**

**Enhanced Headers Added:**
```typescript
// Tenant Context Headers
x-tenant-id: "uuid"
x-tenant-name: "Company Name"
x-tenant-schema: "tenant_company"
x-tenant-mode: "single|multi"
x-tenant-tier: "basic|professional|enterprise"
x-tenant-settings: "{JSON}"
x-tenant-features: "{JSON}"
x-tenant-limits: "{JSON}"

// JWT Claims Headers
x-jwt-tenant-verified: "true|false"
x-jwt-tenant-role: "support_manager"
x-jwt-claims-valid: "true|false"

// User Context Headers  
x-user-id: "uuid"
x-user-role: "support_agent"
```

### 2. Flutter Authentication Middleware

#### Location: `apps/mobile/lib/core/middleware/auth_middleware.dart`

**Key Components:**

#### JWTClaims Class
```dart
class JWTClaims {
  final String? tenantId;
  final String? schemaName;
  final String? tenantRole;
  final bool? tenantVerified;
  // ... other properties
  
  bool get isValid => 
      tenantId != null && 
      schemaName != null && 
      tenantRole != null &&
      tenantVerified == true;
}
```

#### TenantContext Class
```dart
class TenantContext {
  final String id;
  final String name;
  final String schemaName;
  final List<String> availableFeatures;
  
  bool hasFeature(String feature) => availableFeatures.contains(feature);
}
```

#### AuthMiddleware Singleton
```dart
class AuthMiddleware {
  Future<EnhancedSession?> getCurrentSession({bool forceRefresh = false});
  Future<bool> hasRequiredRole(List<String> requiredRoles);
  Future<bool> canManageUser(int targetRoleWeight);
  Future<bool> validateTenantContext();
  Stream<EnhancedSession?> get authStateChanges;
}
```

### 3. Flutter HTTP Interceptor

#### Location: `apps/mobile/lib/core/middleware/auth_interceptor.dart`

**Features:**
- ✅ **Automatic JWT token injection**
- ✅ **Tenant context headers**
- ✅ **Token refresh on 401 errors**
- ✅ **Tenant access error handling**
- ✅ **Request/response logging**

**Headers Added to API Requests:**
```dart
headers.addAll({
  'Authorization': 'Bearer ${accessToken}',
  'X-Tenant-ID': tenantId,
  'X-Tenant-Schema': schemaName,
  'X-Tenant-Role': tenantRole,
  'X-Tenant-Verified': 'true',
  'X-User-Role-Weight': '3',
  'X-Client-Type': 'flutter',
  'X-API-Version': 'v1',
});
```

### 4. Next.js Middleware Utilities

#### Location: `apps/admin/lib/auth/middleware-utils.ts`

**Server-Side Utilities:**
```typescript
// Extract context from middleware headers
function getTenantContextFromHeaders(): MiddlewareTenantContext | null
function getUserContextFromHeaders(): MiddlewareUserContext | null

// Authentication guards
function requireAuth(): { tenant, user }
function requireRole(roles: string[]): { tenant, user }
function requireFeature(feature: string): { tenant, user }

// Validation helpers
function hasRequiredRoleFromHeaders(roles: string[]): boolean
function hasTenantFeatureFromHeaders(feature: string): boolean
```

## 🔧 How Authentication Middleware Works

### Next.js Request Flow

```mermaid
sequenceDiagram
    participant U as User
    participant M as Middleware
    participant S as Supabase
    participant DB as Database
    participant A as App
    
    U->>M: Request to subdomain.app.com/dashboard
    M->>M: Extract subdomain
    M->>S: Get session & JWT claims
    M->>DB: Validate tenant exists
    M->>DB: Validate JWT claims
    M->>S: Set tenant context
    M->>M: Add context headers
    M->>A: Forward enhanced request
    A->>A: Use context from headers
    A-->>U: Render tenant-scoped page
```

### Flutter Authentication Flow

```mermaid
sequenceDiagram
    participant A as App
    participant AM as AuthMiddleware
    participant S as Supabase
    participant API as API Client
    
    A->>AM: getCurrentSession()
    AM->>S: Get current session
    AM->>AM: Parse JWT claims
    AM->>S: Validate claims
    AM->>S: Set tenant context
    AM-->>A: EnhancedSession
    A->>API: Make API request
    API->>API: Add auth headers via interceptor
    API-->>A: Authenticated response
```

## 🚀 Usage Examples

### Next.js Server Components

```typescript
import { requireAuth, requireRole, getTenantContextFromHeaders } from '@/lib/auth/middleware-utils'

// Basic authentication
export default async function DashboardPage() {
  const { tenant, user } = requireAuth()
  
  return (
    <div>
      <h1>Welcome to {tenant.name}</h1>
      <p>Role: {user.role}</p>
    </div>
  )
}

// Role-based access
export default async function AdminPage() {
  const { tenant, user } = requireRole(['system_admin', 'support_manager'])
  
  // Only admins and managers can access this page
}

// Feature-based access
export default async function AnalyticsPage() {
  const { tenant, user } = requireFeature('analytics')
  
  // Only tenants with analytics feature can access
}
```

### Next.js API Routes

```typescript
// app/api/tickets/route.ts
import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth/middleware-utils'

export async function GET(request: NextRequest) {
  const { tenant, user } = requireAuth()
  
  // API automatically has tenant context from middleware
  // All queries will be scoped to tenant.schema
  
  return Response.json({ tenant: tenant.name })
}
```

### Flutter Authentication Usage

```dart
class TicketsPage extends StatefulWidget {
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<EnhancedSession?>(
      stream: AuthMiddleware().authStateChanges,
      builder: (context, snapshot) {
        final session = snapshot.data;
        
        if (session?.isValid != true) {
          return LoginPage();
        }
        
        return Scaffold(
          appBar: AppBar(
            title: Text('Tickets - ${session!.tenant!.name}'),
          ),
          body: TicketsList(),
        );
      },
    );
  }
}

// Role-based UI
class AdminPanel extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return FutureBuilder<bool>(
      future: AuthMiddleware().hasRequiredRole(['system_admin', 'support_manager']),
      builder: (context, snapshot) {
        if (snapshot.data != true) {
          return AccessDeniedWidget();
        }
        
        return AdminPanelContent();
      },
    );
  }
}
```

### Flutter API Calls

```dart
// API calls automatically include auth headers via interceptor
class TicketRepository {
  final dio = ApiClient.instance;
  
  Future<List<Ticket>> getTickets() async {
    // Headers automatically added:
    // - Authorization: Bearer <token>
    // - X-Tenant-ID: <tenant_id>
    // - X-Tenant-Schema: <schema_name>
    // - etc.
    
    final response = await dio.get('/api/tickets');
    return response.data.map<Ticket>((json) => Ticket.fromJson(json)).toList();
  }
}
```

## 🔒 Security Features

### Automatic Tenant Isolation
- ✅ **Subdomain Validation**: Only active tenants can be accessed
- ✅ **JWT Claims Validation**: Claims validated against database on every request
- ✅ **Schema Context**: Database queries automatically scoped to tenant schema
- ✅ **Access Control**: Users can only access their assigned tenant

### Session Security
- ✅ **Token Refresh**: Automatic token refresh on expiry
- ✅ **Session Validation**: Regular validation of session integrity
- ✅ **Logout on Invalid Claims**: Automatic logout when claims become invalid
- ✅ **Request Signing**: All requests signed with valid JWT tokens

### Error Handling
- ✅ **Graceful Degradation**: Continues operation when possible
- ✅ **Secure Fallbacks**: Safe defaults when context is missing
- ✅ **Audit Logging**: All authentication events logged
- ✅ **Error Recovery**: Automatic retry with refreshed tokens

## 📊 Performance Optimization

### Caching Strategy
- ✅ **Session Caching**: Sessions cached for 5 minutes in Flutter
- ✅ **Header Optimization**: Minimal header overhead
- ✅ **Lazy Validation**: Claims validated only when needed
- ✅ **Efficient Parsing**: Fast JWT parsing without external libraries

### Request Optimization
- ✅ **Header Reuse**: Context headers cached per request
- ✅ **Minimal Database Calls**: Validation calls minimized
- ✅ **Async Processing**: Non-blocking authentication flow
- ✅ **Request Batching**: Multiple validations combined when possible

## 🧪 Testing

### Next.js Middleware Testing

```typescript
// Test middleware headers
import { headers } from 'next/headers'
import { getTenantContextFromHeaders } from '@/lib/auth/middleware-utils'

describe('Middleware Context', () => {
  it('should extract tenant context from headers', () => {
    // Mock headers
    jest.mock('next/headers')
    
    const tenant = getTenantContextFromHeaders()
    expect(tenant?.id).toBeDefined()
  })
})
```

### Flutter Middleware Testing

```dart
// Test auth middleware
void main() {
  group('AuthMiddleware', () {
    testWidgets('should return valid session with tenant context', (tester) async {
      final authMiddleware = AuthMiddleware();
      
      // Mock Supabase session
      final session = await authMiddleware.getCurrentSession();
      
      expect(session?.hasTenantContext, isTrue);
    });
  });
}
```

## 🔧 Configuration

### Next.js Environment Variables
```env
NEXT_PUBLIC_DOMAIN=yourdomain.com
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_key
```

### Flutter Configuration
```dart
// lib/core/config/app_config.dart
class AppConfig {
  static const String supabaseUrl = 'your_supabase_url';
  static const String supabaseAnonKey = 'your_anon_key';
  static const bool enableDebugLogs = true;
}
```

## 🚀 Deployment Checklist

### Next.js Middleware
- ✅ Middleware file in correct location (`middleware.ts`)
- ✅ Environment variables configured
- ✅ JWT claims functions deployed to Supabase
- ✅ Subdomain DNS properly configured

### Flutter App
- ✅ AuthMiddleware initialized in main app
- ✅ HTTP interceptor registered with Dio
- ✅ Supabase Flutter SDK configured
- ✅ Secure storage permissions granted

## 🔄 Integration with Authentication System

This middleware implementation seamlessly integrates with:
- ✅ **JWT Tenant Claims** (Task 1) - Automatic claims extraction and validation
- ✅ **Enhanced Auth Service** - Server-side authentication with tenant context
- ✅ **Database Functions** - Tenant context setting and validation
- ✅ **Audit Logging** - All authentication events logged

## 📈 Monitoring and Analytics

### Middleware Metrics
- Request processing time
- JWT validation success rate  
- Tenant context hit rate
- Authentication error frequency

### Security Monitoring
- Failed authentication attempts
- Invalid JWT claims detection
- Tenant access violations
- Token refresh frequency

---

**Status**: ✅ **COMPLETE** - Authentication Middleware is fully implemented and integrated with JWT Claims system.

**Ready for**: Tenant-Aware Registration Flow implementation (Task 2).
