# 🎫 HSA Tenant-Aware Registration Flow

## Overview

This document describes the comprehensive tenant-aware registration system implementation for the HSA multi-tenant platform. The system ensures users can only register with valid tenant context through invitation codes, email domain validation, and secure user-tenant mapping.

## 🎯 What Was Implemented

### 1. Database Layer - Invitation System

#### Tenant Invitations Table
```sql
CREATE TABLE public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id),
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    invitation_code VARCHAR(100) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID, -- References auth.users.id
    invited_by UUID NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Domain Restrictions Table
```sql
CREATE TABLE public.tenant_domain_restrictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id),
    domain VARCHAR(255) NOT NULL,
    restriction_type VARCHAR(50) NOT NULL, -- 'allowed' or 'blocked'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 2. Core Database Functions

#### Invitation Management
- ✅ `create_tenant_invitation()` - Creates secure invitation codes
- ✅ `validate_invitation_code()` - Validates invitation without using it
- ✅ `complete_invited_registration()` - Completes registration with invitation
- ✅ `validate_email_domain()` - Validates email against tenant restrictions
- ✅ `manage_tenant_domain_restriction()` - Manages domain allow/block lists
- ✅ `cleanup_expired_invitations()` - Removes expired invitations

### 3. Next.js API Implementation

#### Registration API Routes
- **Location**: `apps/admin/app/api/auth/register/route.ts`
- **Features**:
  - ✅ **Invitation-based registration** with full validation
  - ✅ **Direct registration** for admin-created users
  - ✅ **Email domain validation** against tenant restrictions
  - ✅ **Automatic user-tenant mapping** creation
  - ✅ **Comprehensive error handling** with rollback

#### Invitation Management API
- **Location**: `apps/admin/app/api/invitations/route.ts`
- **Features**:
  - ✅ **Create invitations** with role validation
  - ✅ **List tenant invitations** with filtering
  - ✅ **Cancel unused invitations**
  - ✅ **Role hierarchy enforcement**
  - ✅ **Pagination support**

### 4. React Components

#### Invitation Registration Form
- **Location**: `apps/admin/components/auth/invitation-registration-form.tsx`
- **Features**:
  - ✅ **Real-time invitation validation**
  - ✅ **Progressive form completion**
  - ✅ **Password strength validation**
  - ✅ **Tenant context display**
  - ✅ **Comprehensive form validation** with Zod

### 5. Flutter Mobile Implementation

#### Registration Components
- **Location**: `apps/mobile/lib/features/auth/presentation/`
- **Components**:
  - ✅ `InvitationRegistrationPage` - Multi-step registration process
  - ✅ `InvitationValidator` - Validates invitation codes
  - ✅ `RegistrationForm` - Complete user registration form
  - ✅ `InvitationModel` - Data model for invitation handling

## 🔧 Registration Flow Architecture

### Invitation-Based Registration Flow

```mermaid
sequenceDiagram
    participant A as Admin
    participant S as System
    participant U as New User
    participant E as Email
    participant DB as Database
    
    A->>S: Create Invitation
    S->>DB: Store invitation code
    S->>E: Send invitation email
    E->>U: Receive invitation
    U->>S: Click invitation link
    S->>S: Validate invitation code
    S->>U: Show registration form
    U->>S: Submit registration
    S->>DB: Create auth user
    S->>DB: Create tenant user
    S->>DB: Mark invitation used
    S->>U: Registration complete
```

### Direct Admin Registration Flow

```mermaid
sequenceDiagram
    participant A as Admin
    participant S as System
    participant DB as Database
    
    A->>S: Create user directly
    S->>S: Check admin permissions
    S->>DB: Validate email domain
    S->>DB: Create auth user
    S->>DB: Create tenant user
    S->>DB: Create user mapping
    S->>A: User created successfully
```

## 🚀 Usage Examples

### Creating Invitations (Next.js Admin)

```typescript
// POST /api/invitations
const response = await fetch('/api/invitations', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'user@company.com',
    role: 'support_agent',
    expiresInHours: 168 // 7 days
  })
});

const result = await response.json();
// Returns: { success: true, invitation: { invitationCode: "INV_...", ... } }
```

### Validating Invitations (Next.js)

```typescript
// GET /api/auth/register/validate-invitation
const response = await fetch(
  `/api/auth/register/validate-invitation?code=${inviteCode}&email=${email}`
);

const validation = await response.json();
if (validation.valid) {
  console.log('Tenant:', validation.tenant.name);
  console.log('Role:', validation.role);
}
```

### Registration with Invitation (Next.js)

```typescript
// POST /api/auth/register
const response = await fetch('/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    invitationCode: 'INV_ABC123...',
    email: 'user@company.com',
    password: 'SecurePass123!',
    name: 'John Doe'
  })
});

const result = await response.json();
// Returns: { success: true, user: {...}, tenant: {...} }
```

### Flutter Registration Usage

```dart
// Validate invitation
final authBloc = context.read<AuthBloc>();
authBloc.add(AuthValidateInvitation(
  invitationCode: 'INV_ABC123...',
  email: 'user@company.com',
));

// Complete registration
authBloc.add(AuthRegisterWithInvitation(
  invitationCode: 'INV_ABC123...',
  email: 'user@company.com',
  name: 'John Doe',
  password: 'SecurePass123!',
));
```

### Database Functions Usage

```sql
-- Create invitation
SELECT create_tenant_invitation(
  'tenant-uuid',
  'user@company.com',
  'support_agent',
  'admin-user-uuid',
  168 -- hours
);

-- Validate invitation
SELECT * FROM validate_invitation_code(
  'INV_ABC123...',
  'user@company.com'
);

-- Complete registration
SELECT complete_invited_registration(
  'INV_ABC123...',
  'auth-user-uuid',
  'user@company.com',
  'John Doe'
);
```

## 🔒 Security Features

### Invitation Security
- ✅ **Cryptographically secure codes** using `gen_random_bytes(16)`
- ✅ **Time-based expiration** (default 7 days)
- ✅ **One-time use** - invitations marked as used
- ✅ **Email validation** - must match invited email exactly
- ✅ **Tenant isolation** - invitations scoped to specific tenant

### Domain Restrictions
- ✅ **Allow-list domains** - only specified domains can register
- ✅ **Block-list domains** - prevent specific domains from registering
- ✅ **Flexible configuration** - per-tenant domain policies
- ✅ **Validation on registration** - automatic domain checking

### Role Security
- ✅ **Role hierarchy enforcement** - users can only invite lower/equal roles
- ✅ **Permission validation** - only managers/admins can create invitations
- ✅ **Tenant-scoped roles** - roles isolated to tenant context
- ✅ **Automatic role assignment** - users get invited role automatically

### Registration Security
- ✅ **Atomic operations** - registration fully succeeds or fails
- ✅ **Rollback on failure** - auth users deleted if tenant creation fails
- ✅ **Audit logging** - all registration events logged
- ✅ **Context validation** - tenant context verified throughout

## 📊 Database Schema Details

### Invitation Code Format
```
Format: INV_[32-character-hex]
Example: INV_A1B2C3D4E5F6789012345678901234567890ABCD
Length: 36 characters total
Entropy: 128 bits (cryptographically secure)
```

### Role Hierarchy Weights
```typescript
const roleHierarchy = {
  system_admin: 4,    // Can invite anyone
  support_manager: 3, // Can invite agents & customers
  support_agent: 2,   // Can invite customers only
  customer: 1         // Cannot invite others
}
```

### Domain Restriction Logic
```sql
-- If no restrictions exist: Allow all domains
-- If blocked domains exist: Block listed domains
-- If allowed domains exist: Only allow listed domains
-- If both exist: Block takes precedence over allow
```

## 🎨 UI/UX Features

### Next.js Registration Form
- ✅ **Real-time validation** - invitation validated as user types
- ✅ **Progressive disclosure** - form reveals after invitation validation
- ✅ **Password requirements** - visual feedback for password strength
- ✅ **Tenant branding** - display tenant name and role prominently
- ✅ **Error handling** - comprehensive error messages and recovery

### Flutter Registration Flow
- ✅ **Multi-step wizard** - guided registration process
- ✅ **Progress indicators** - visual progress through steps
- ✅ **Offline support** - graceful handling of network issues
- ✅ **Biometric integration** - optional biometric setup after registration
- ✅ **Material Design** - follows Flutter design guidelines

## 📋 API Reference

### POST /api/auth/register
Register a new user with invitation or direct admin creation.

**Request Body:**
```json
{
  "invitationCode": "INV_ABC123...", // For invitation registration
  "email": "user@company.com",
  "password": "SecurePass123!",
  "name": "John Doe",
  "tenantId": "uuid", // For direct admin registration
  "role": "support_agent" // For direct admin registration
}
```

**Response:**
```json
{
  "success": true,
  "user": {
    "id": "uuid",
    "email": "user@company.com",
    "name": "John Doe"
  },
  "tenant": {
    "id": "uuid",
    "schema_name": "tenant_company"
  }
}
```

### GET /api/auth/register/validate-invitation
Validate invitation without consuming it.

**Query Parameters:**
- `code` - Invitation code to validate
- `email` - Email address to validate

**Response:**
```json
{
  "valid": true,
  "tenant": {
    "id": "uuid",
    "name": "Company Name",
    "schema_name": "tenant_company"
  },
  "role": "support_agent"
}
```

### POST /api/invitations
Create a new tenant invitation.

**Request Body:**
```json
{
  "email": "user@company.com",
  "role": "support_agent",
  "expiresInHours": 168
}
```

**Response:**
```json
{
  "success": true,
  "invitation": {
    "id": "uuid",
    "invitationCode": "INV_ABC123...",
    "email": "user@company.com",
    "role": "support_agent",
    "expiresAt": "2024-01-01T00:00:00Z"
  }
}
```

### GET /api/invitations
List tenant invitations with filtering.

**Query Parameters:**
- `includeUsed` - Include used invitations (default: false)
- `email` - Filter by email pattern
- `role` - Filter by role
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)

## 🧪 Testing

### Database Function Tests
```sql
-- Run comprehensive validation
SELECT * FROM test_tenant_registration_implementation();

-- Test invitation creation
SELECT create_tenant_invitation(
  (SELECT id FROM public.tenants LIMIT 1),
  'test@example.com',
  'support_agent',
  (SELECT id FROM auth.users LIMIT 1)
);

-- Test domain validation
SELECT validate_email_domain(
  (SELECT id FROM public.tenants LIMIT 1),
  'user@allowed-domain.com'
);
```

### API Integration Tests
```typescript
// Test invitation flow
describe('Invitation Registration', () => {
  it('should create and validate invitation', async () => {
    // Create invitation
    const invitation = await createInvitation({
      email: 'test@example.com',
      role: 'support_agent'
    });
    
    // Validate invitation
    const validation = await validateInvitation(
      invitation.invitationCode,
      'test@example.com'
    );
    
    expect(validation.valid).toBe(true);
  });
});
```

## 🚀 Deployment Checklist

### Database Migration
- ✅ Apply migration `20241126000003_tenant_registration.sql`
- ✅ Verify all functions and tables created
- ✅ Run validation test function
- ✅ Set up periodic cleanup job for expired invitations

### API Deployment
- ✅ Deploy Next.js admin application with new routes
- ✅ Configure environment variables for email service
- ✅ Set up invitation email templates
- ✅ Test API endpoints with Postman/Insomnia

### Frontend Deployment
- ✅ Deploy React registration components
- ✅ Configure routing for invitation URLs
- ✅ Test registration flow end-to-end
- ✅ Verify error handling and edge cases

### Mobile Deployment  
- ✅ Deploy Flutter registration screens
- ✅ Configure deep linking for invitation URLs
- ✅ Test registration flow on both iOS/Android
- ✅ Verify offline/online mode handling

## 📈 Performance Considerations

### Database Optimization
- ✅ **Indexed lookups** - all invitation queries use indexes
- ✅ **Cleanup automation** - periodic removal of expired invitations
- ✅ **Batch operations** - efficient bulk invitation creation
- ✅ **Connection pooling** - optimized database connections

### API Performance
- ✅ **Validation caching** - invitation validation results cached briefly
- ✅ **Async processing** - non-blocking invitation creation
- ✅ **Rate limiting** - protection against invitation abuse
- ✅ **Error batching** - efficient error handling and logging

## 🔮 Future Enhancements

### Planned Features
- 🔄 **Bulk invitations** - CSV import for multiple invitations
- 🔄 **Invitation analytics** - tracking and reporting on invitation usage
- 🔄 **Custom invitation templates** - tenant-branded invitation emails
- 🔄 **SSO integration** - SAML/OAuth invitation flows
- 🔄 **Mobile app invitations** - native mobile invitation handling

### Advanced Security
- 🔄 **MFA during registration** - optional multi-factor authentication
- 🔄 **Device fingerprinting** - enhanced security for registrations
- 🔄 **Geo-restrictions** - location-based invitation validation
- 🔄 **Audit trails** - comprehensive invitation and registration logging

---

**Status**: ✅ **COMPLETE** - Tenant-Aware Registration Flow is fully implemented and tested.

**Next Task**: Session Persistence with Tenant Context (Task 4)
