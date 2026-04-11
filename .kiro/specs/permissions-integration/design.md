# Design Document: Permissions Integration

## Overview

The Permissions Integration feature implements comprehensive access control throughout the HSA admin application by integrating the existing permissions foundation (Phase 1) across all UI components, pages, and API routes. This design ensures that system admins can only access and perform actions they are explicitly authorized for, while maintaining a seamless user experience and optimal performance.

### Goals

- Integrate permission checks across all navigation items, pages, and UI components
- Protect all API routes with server-side permission validation
- Provide clear, Arabic-language feedback for permission denials
- Maintain performance through caching and memoization
- Support Super_Admin bypass with `can_access_all_data` flag
- Enable granular control over tenant settings tabs (13 tabs)
- Ensure consistency using existing foundation components

### Non-Goals

- Modifying the existing permissions data model (already implemented in Phase 1)
- Implementing role-based access control (RBAC) - using granular permissions instead
- Creating new permission types beyond those defined in requirements
- Building a permission management UI (separate feature)

### Success Metrics

- All 15 requirements fully implemented with acceptance criteria met
- Zero unauthorized access to protected resources
- Permission checks complete within 100ms
- 90%+ code coverage for permission-related code
- Consistent UX across all permission denial scenarios

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        UI[UI Components]
        Pages[Page Components]
        Nav[Navigation]
    end
    
    subgraph "Permission Layer"
        Hook[useAdminPermissions Hook]
        Gate[AdminPermissionGate]
        Button[AdminPermissionButton]
        Protected[AdminProtectedPage]
    end
    
    subgraph "API Layer"
        Routes[API Routes]
        Guard[withPermissionCheck]
    end
    
    subgraph "Data Layer"
        Supabase[(Supabase)]
        AdminsTable[system_admins table]
        Cache[Permission Cache]
    end
    
    UI --> Gate
    UI --> Button
    Pages --> Protected
    Nav --> Hook
    
    Gate --> Hook
    Button --> Hook
    Protected --> Hook
    
    Routes --> Guard
    Guard --> Supabase
    Hook --> Supabase
    
    Supabase --> AdminsTable
    Hook --> Cache
    Guard --> AdminsTable
    
    style Hook fill:#e1f5ff
    style Gate fill:#e1f5ff
    style Button fill:#e1f5ff
    style Protected fill:#e1f5ff
    style Guard fill:#e1f5ff
```

### Permission Check Flow

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Hook as useAdminPermissions
    participant Cache
    participant Supabase
    participant API
    participant Guard as withPermissionCheck
    
    User->>UI: Access Feature
    UI->>Hook: Check Permission
    
    alt Cache Hit
        Hook->>Cache: Get Cached Permissions
        Cache-->>Hook: Return Permissions
    else Cache Miss
        Hook->>Supabase: Fetch Admin Data
        Supabase-->>Hook: Return Admin + Permissions
        Hook->>Cache: Store in Cache
    end
    
    alt Has Permission
        Hook-->>UI: Allowed
        UI->>User: Show Feature
        
        opt User Action
            UI->>API: API Request
            API->>Guard: Check Permission
            Guard->>Supabase: Verify Admin Permissions
            
            alt Has API Permission
                Guard-->>API: Allowed
                API-->>UI: Success Response
            else No API Permission
                Guard-->>API: 403 Forbidden
                API-->>UI: Error Response
                UI->>User: Show Error Message
            end
        end
    else No Permission
        Hook-->>UI: Denied
        UI->>User: Hide/Disable/Message
    end
```

### Phased Implementation Strategy

The implementation follows a structured 7-phase approach:

**Phase 2: Navigation Integration**
- Filter sidebar menu items based on permissions
- Hide unauthorized navigation entries
- Maintain dashboard access for all admins

**Phase 3: Core Pages Integration**
- Protect Tenants, System Admins, Templates, Global Users pages
- Implement action button permissions (create, edit, delete)
- Add permission-aware tooltips and disabled states

**Phase 4: Secondary Pages Integration**
- Protect Analytics, Billing, Settings, Activity Logs pages
- Control export and management actions
- Implement read-only modes for view-only permissions

**Phase 5: Tenant Settings Tabs**
- Implement granular tab-level permissions
- Hide unauthorized tabs dynamically
- Show limited access message when only Overview visible

**Phase 6: API Routes Protection**
- Wrap all API routes with `withPermissionCheck`
- Map HTTP methods to permission actions
- Implement consistent error responses

**Phase 7: Testing & Refinement**
- Unit tests for all permission gates
- Integration tests for protected pages
- API permission enforcement tests
- Performance optimization and caching validation

## Components and Interfaces

### Navigation Integration

#### Sidebar Component Modifications

**File:** `apps/admin/app/(admin)/admin-shell.tsx` or sidebar component

**Current State:** Static navigation items without permission filtering

**Required Changes:**
1. Import `useAdminPermissions` hook
2. Define navigation items with required permissions
3. Filter items based on permission checks
4. Always show Dashboard regardless of permissions

**Navigation Item Structure:**
```typescript
interface NavigationItem {
  label: string
  labelAr: string
  href: string
  icon: LucideIcon
  permission?: PermissionKey | PermissionKey[]
  requireAll?: boolean
  children?: NavigationItem[]
}
```

**Permission Mapping:**
```typescript
const navigationItems: NavigationItem[] = [
  {
    label: 'Dashboard',
    labelAr: 'لوحة التحكم',
    href: '/dashboard',
    icon: LayoutDashboard,
    // No permission required - always visible
  },
  {
    label: 'Tenants',
    labelAr: 'المستأجرين',
    href: '/tenants',
    icon: Building2,
    permission: 'tenants.view',
  },
  {
    label: 'Global Users',
    labelAr: 'المستخدمين',
    href: '/global-users',
    icon: Users,
    permission: 'global_users.view',
  },
  {
    label: 'System Admins',
    labelAr: 'مسؤولي النظام',
    href: '/system-admins',
    icon: Shield,
    permission: 'system_admins.view',
  },
  {
    label: 'Templates',
    labelAr: 'القوالب',
    href: '/templates',
    icon: FileText,
    permission: 'templates.view',
  },
  {
    label: 'Analytics',
    labelAr: 'التحليلات',
    href: '/analytics',
    icon: BarChart,
    permission: 'analytics.view',
  },
  {
    label: 'Settings',
    labelAr: 'الإعدادات',
    href: '/settings',
    icon: Settings,
    permission: 'settings.view',
  },
]
```

**Filtering Logic:**
```typescript
const { hasPermission, isLoading } = useAdminPermissions()

const visibleItems = useMemo(() => {
  if (isLoading) return []
  
  return navigationItems.filter(item => {
    if (!item.permission) return true // Always show items without permission
    
    const permissions = Array.isArray(item.permission) 
      ? item.permission 
      : [item.permission]
    
    return item.requireAll
      ? permissions.every(p => hasPermission(p))
      : permissions.some(p => hasPermission(p))
  })
}, [hasPermission, isLoading])
```

### Page Protection Integration

#### Core Pages

**Files to Modify:**
- `apps/admin/app/(admin)/tenants/page.tsx`
- `apps/admin/app/(admin)/system-admins/page.tsx`
- `apps/admin/app/(admin)/templates/page.tsx`
- `apps/admin/app/(admin)/global-users/page.tsx`

**Pattern:**
```typescript
import { AdminProtectedPage } from '@/components/auth/admin-protected-page'

export default function TenantsPage() {
  return (
    <AdminProtectedPage permission="tenants.view">
      <TenantsContent />
    </AdminProtectedPage>
  )
}
```

#### Secondary Pages

**Files to Modify:**
- `apps/admin/app/(admin)/analytics/page.tsx`
- `apps/admin/app/(admin)/billing/page.tsx` (if exists)
- `apps/admin/app/(admin)/settings/page.tsx` (if exists)
- `apps/admin/app/(admin)/activity-logs/page.tsx` (if exists)

**Pattern:** Same as core pages with respective permissions

### Action Button Integration

#### Tenants List Actions

**File:** `apps/admin/app/(admin)/tenants/tenants-content.tsx` or similar

**Create Button:**
```typescript
<AdminPermissionButton
  permission="tenants.create"
  hideWhenDenied
  onClick={handleCreateTenant}
>
  <Plus className="h-4 w-4 ml-2" />
  إنشاء مستأجر
</AdminPermissionButton>
```

**Row Actions:**
```typescript
<AdminActionButton
  resource="tenants"
  action="edit"
  variant="ghost"
  size="sm"
  onClick={() => handleEdit(tenant.id)}
>
  <Edit className="h-4 w-4" />
</AdminActionButton>

<AdminActionButton
  resource="tenants"
  action="delete"
  variant="ghost"
  size="sm"
  onClick={() => handleDelete(tenant.id)}
>
  <Trash className="h-4 w-4" />
</AdminActionButton>

<AdminActionButton
  resource="tenants"
  action="manage_settings"
  variant="ghost"
  size="sm"
  onClick={() => router.push(`/tenants/${tenant.id}`)}
>
  <Settings className="h-4 w-4" />
</AdminActionButton>
```

#### System Admins Actions

**File:** `apps/admin/app/(admin)/system-admins/page.tsx` or content component

**Special Logic:** Prevent self-permission editing
```typescript
const { currentAdmin } = useAdminPermissions()

<AdminPermissionGate
  permission="system_admins.manage_permissions"
  fallback="disable"
>
  {admin.id !== currentAdmin?.id ? (
    <Button onClick={() => handleManagePermissions(admin.id)}>
      إدارة الصلاحيات
    </Button>
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button disabled>
          <Lock className="h-4 w-4 ml-2" />
          إدارة الصلاحيات
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        لا يمكنك تعديل صلاحياتك الخاصة
      </TooltipContent>
    </Tooltip>
  )}
</AdminPermissionGate>
```

#### Templates Actions

**File:** `apps/admin/app/(admin)/templates/page.tsx` or content component

**Set Default Action:**
```typescript
<AdminActionButton
  resource="templates"
  action="set_default"
  variant="outline"
  size="sm"
  onClick={() => handleSetDefault(template.id)}
>
  <Star className="h-4 w-4 ml-2" />
  تعيين كافتراضي
</AdminActionButton>
```

### Tenant Settings Tabs Integration

**File:** `apps/admin/app/(admin)/tenants/[id]/page.tsx` or tabs component

**Tab Configuration:**
```typescript
interface TenantSettingsTab {
  id: string
  label: string
  labelAr: string
  permission: PermissionKey
  component: React.ComponentType<{ tenantId: string }>
}

const tenantSettingsTabs: TenantSettingsTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    labelAr: 'نظرة عامة',
    permission: null, // Always visible
    component: TenantOverview,
  },
  {
    id: 'users',
    label: 'Users',
    labelAr: 'المستخدمون',
    permission: 'tenant_settings.users',
    component: TenantUsers,
  },
  {
    id: 'teams',
    label: 'Teams',
    labelAr: 'الفرق',
    permission: 'tenant_settings.teams',
    component: TenantTeams,
  },
  {
    id: 'tickets',
    label: 'Tickets',
    labelAr: 'التذاكر',
    permission: 'tenant_settings.tickets',
    component: TenantTickets,
  },
  {
    id: 'knowledge-base',
    label: 'Knowledge Base',
    labelAr: 'قاعدة المعرفة',
    permission: 'tenant_settings.knowledge_base',
    component: TenantKnowledgeBase,
  },
  {
    id: 'integrations',
    label: 'Integrations',
    labelAr: 'التكاملات',
    permission: 'tenant_settings.integrations',
    component: TenantIntegrations,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    labelAr: 'الإشعارات',
    permission: 'tenant_settings.notifications',
    component: TenantNotifications,
  },
  {
    id: 'landing-pages',
    label: 'Landing Pages',
    labelAr: 'الصفحة المقصودة',
    permission: 'tenant_settings.landing_pages',
    component: TenantLandingPages,
  },
  {
    id: 'products',
    label: 'Products',
    labelAr: 'المنتجات',
    permission: 'tenant_settings.products',
    component: TenantProducts,
  },
  {
    id: 'categories',
    label: 'Services',
    labelAr: 'كتالوج الخدمات',
    permission: 'tenant_settings.categories',
    component: TenantCategories,
  },
  {
    id: 'districts',
    label: 'Districts',
    labelAr: 'المديريات',
    permission: 'tenant_settings.districts',
    component: TenantDistricts,
  },
  {
    id: 'priorities',
    label: 'Priorities',
    labelAr: 'الأولويات',
    permission: 'tenant_settings.priorities',
    component: TenantPriorities,
  },
  {
    id: 'business-settings',
    label: 'Business Settings',
    labelAr: 'إعدادات العمل',
    permission: 'tenant_settings.business_settings',
    component: TenantBusinessSettings,
  },
  {
    id: 'escalations',
    label: 'Escalations',
    labelAr: 'التصعيد',
    permission: 'tenant_settings.escalations',
    component: TenantEscalations,
  },
]
```

**Tab Filtering:**
```typescript
const { hasPermission } = useAdminPermissions()

const visibleTabs = useMemo(() => {
  return tenantSettingsTabs.filter(tab => {
    if (!tab.permission) return true
    return hasPermission(tab.permission)
  })
}, [hasPermission])

// Show limited access message if only Overview is visible
const showLimitedAccessMessage = visibleTabs.length === 1 && visibleTabs[0].id === 'overview'
```

**Limited Access Message:**
```typescript
{showLimitedAccessMessage && (
  <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
    <div className="flex items-start gap-3">
      <Shield className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
          صلاحيات محدودة
        </p>
        <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
          لديك وصول محدود لإعدادات المستأجر. للوصول إلى المزيد من الإعدادات، يرجى التواصل مع مسؤول النظام.
        </p>
      </div>
    </div>
  </div>
)}
```

### Analytics and Reporting Integration

**File:** `apps/admin/app/(admin)/analytics/page.tsx`

**Page Protection:**
```typescript
<AdminProtectedPage permission="analytics.view">
  <AnalyticsContent />
</AdminProtectedPage>
```

**Export Controls:**
```typescript
<AdminPermissionButton
  permission="analytics.export"
  hideWhenDenied
  onClick={handleExportData}
>
  <Download className="h-4 w-4 ml-2" />
  تصدير البيانات
</AdminPermissionButton>
```

### Settings Management Integration

**File:** `apps/admin/app/(admin)/settings/page.tsx`

**Read-Only Mode:**
```typescript
const { hasPermission } = useAdminPermissions()
const canEdit = hasPermission('settings.edit')

<AdminProtectedPage permission="settings.view">
  <SettingsForm readOnly={!canEdit} />
</AdminProtectedPage>
```

**Form Controls:**
```typescript
<Input
  disabled={!canEdit}
  {...field}
/>

<AdminPermissionGate permission="settings.edit" fallback="hide">
  <Button type="submit">
    حفظ التغييرات
  </Button>
</AdminPermissionGate>
```

## Data Models

### Permission Context

The permission system uses the existing `AdminPermissions` interface from Phase 1:

```typescript
interface AdminPermissions {
  // Dashboard
  'dashboard.view': boolean
  
  // Tenants
  'tenants.view': boolean
  'tenants.create': boolean
  'tenants.edit': boolean
  'tenants.delete': boolean
  'tenants.manage_settings': boolean
  
  // System Admins
  'system_admins.view': boolean
  'system_admins.create': boolean
  'system_admins.edit': boolean
  'system_admins.delete': boolean
  'system_admins.manage_permissions': boolean
  
  // Templates
  'templates.view': boolean
  'templates.create': boolean
  'templates.edit': boolean
  'templates.delete': boolean
  'templates.set_default': boolean
  
  // Global Users
  'global_users.view': boolean
  'global_users.manage': boolean
  
  // Analytics
  'analytics.view': boolean
  'analytics.export': boolean
  
  // Billing
  'billing.view': boolean
  'billing.manage': boolean
  
  // Settings
  'settings.view': boolean
  'settings.edit': boolean
  
  // Activity Logs
  'activity_logs.view': boolean
  'activity_logs.export': boolean
  
  // Tenant Settings (granular)
  'tenant_settings.users': boolean
  'tenant_settings.teams': boolean
  'tenant_settings.tickets': boolean
  'tenant_settings.knowledge_base': boolean
  'tenant_settings.integrations': boolean
  'tenant_settings.notifications': boolean
  'tenant_settings.landing_pages': boolean
  'tenant_settings.products': boolean
  'tenant_settings.categories': boolean
  'tenant_settings.districts': boolean
  'tenant_settings.priorities': boolean
  'tenant_settings.business_settings': boolean
  'tenant_settings.escalations': boolean
}
```

### API Permission Mapping

```typescript
interface APIPermissionMap {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  path: string
  permission: PermissionKey | PermissionKey[]
  requireAll?: boolean
}

const apiPermissionMappings: APIPermissionMap[] = [
  // Tenants
  { method: 'GET', path: '/api/admin/tenants', permission: 'tenants.view' },
  { method: 'POST', path: '/api/admin/tenants', permission: 'tenants.create' },
  { method: 'PATCH', path: '/api/admin/tenants/[id]', permission: 'tenants.edit' },
  { method: 'DELETE', path: '/api/admin/tenants/[id]', permission: 'tenants.delete' },
  
  // System Admins
  { method: 'GET', path: '/api/admin/system-admins', permission: 'system_admins.view' },
  { method: 'POST', path: '/api/admin/system-admins', permission: 'system_admins.create' },
  { method: 'PATCH', path: '/api/admin/system-admins/[id]', permission: 'system_admins.edit' },
  { method: 'DELETE', path: '/api/admin/system-admins/[id]', permission: 'system_admins.delete' },
  { method: 'PATCH', path: '/api/admin/system-admins/[id]/permissions', permission: 'system_admins.manage_permissions' },
  
  // Templates
  { method: 'GET', path: '/api/admin/templates', permission: 'templates.view' },
  { method: 'POST', path: '/api/admin/templates', permission: 'templates.create' },
  { method: 'PATCH', path: '/api/admin/templates/[id]', permission: 'templates.edit' },
  { method: 'DELETE', path: '/api/admin/templates/[id]', permission: 'templates.delete' },
  { method: 'POST', path: '/api/admin/templates/[id]/set-default', permission: 'templates.set_default' },
  
  // Global Users
  { method: 'GET', path: '/api/admin/users', permission: 'global_users.view' },
  { method: 'POST', path: '/api/admin/users', permission: 'global_users.manage' },
  { method: 'PATCH', path: '/api/admin/users/[id]', permission: 'global_users.manage' },
  { method: 'DELETE', path: '/api/admin/users/[id]', permission: 'global_users.manage' },
  
  // Tenant Settings - Users
  { method: 'GET', path: '/api/admin/tenants/[id]/users', permission: 'tenant_settings.users' },
  { method: 'POST', path: '/api/admin/tenants/[id]/users', permission: 'tenant_settings.users' },
  { method: 'PATCH', path: '/api/admin/tenants/[id]/users/[userId]', permission: 'tenant_settings.users' },
  { method: 'DELETE', path: '/api/admin/tenants/[id]/users/[userId]', permission: 'tenant_settings.users' },
  
  // Tenant Settings - Teams
  { method: 'GET', path: '/api/admin/tenants/[id]/teams', permission: 'tenant_settings.teams' },
  { method: 'POST', path: '/api/admin/tenants/[id]/teams', permission: 'tenant_settings.teams' },
  { method: 'PATCH', path: '/api/admin/tenants/[id]/teams/[teamId]', permission: 'tenant_settings.teams' },
  { method: 'DELETE', path: '/api/admin/tenants/[id]/teams/[teamId]', permission: 'tenant_settings.teams' },
  
  // Additional tenant settings endpoints follow same pattern...
]
```

### API Error Response

```typescript
interface PermissionDeniedResponse {
  success: false
  message: string
  code: 'PERMISSION_DENIED'
  required: PermissionKey[]
}

// Example:
{
  success: false,
  message: 'Permission denied',
  code: 'PERMISSION_DENIED',
  required: ['tenants.edit']
}
```


## API Routes Protection Strategy

### Route Handler Pattern

All API routes will be wrapped with the `withPermissionCheck` middleware from Phase 1. The pattern follows a consistent structure:

**Basic Pattern:**
```typescript
// apps/admin/app/api/admin/tenants/route.ts
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { NextRequest, NextResponse } from 'next/server'

export const GET = withPermissionCheck(
  'tenants.view',
  async (req, { admin, supabase }) => {
    const { data, error } = await supabase
      .from('tenants')
      .select('*')
      .order('created_at', { ascending: false })
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true, data })
  },
  { logAccess: true }
)

export const POST = withPermissionCheck(
  'tenants.create',
  async (req, { admin, supabase }) => {
    const body = await req.json()
    
    // Validation
    if (!body.name || !body.subdomain) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      )
    }
    
    const { data, error } = await supabase
      .from('tenants')
      .insert({
        ...body,
        created_by: admin.id,
      })
      .select()
      .single()
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true, data }, { status: 201 })
  },
  { logAccess: true }
)
```

**Dynamic Route Pattern:**
```typescript
// apps/admin/app/api/admin/tenants/[id]/route.ts
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { NextRequest, NextResponse } from 'next/server'

export const PATCH = withPermissionCheck(
  'tenants.edit',
  async (req, { admin, supabase }) => {
    const { id } = req.nextUrl.pathname.match(/\/tenants\/([^/]+)/)?.slice(1) || []
    
    if (!id) {
      return NextResponse.json(
        { success: false, message: 'Tenant ID required' },
        { status: 400 }
      )
    }
    
    const body = await req.json()
    
    const { data, error } = await supabase
      .from('tenants')
      .update({
        ...body,
        updated_at: new Date().toISOString(),
        updated_by: admin.id,
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true, data })
  },
  { logAccess: true }
)

export const DELETE = withPermissionCheck(
  'tenants.delete',
  async (req, { admin, supabase }) => {
    const { id } = req.nextUrl.pathname.match(/\/tenants\/([^/]+)/)?.slice(1) || []
    
    if (!id) {
      return NextResponse.json(
        { success: false, message: 'Tenant ID required' },
        { status: 400 }
      )
    }
    
    // Soft delete
    const { error } = await supabase
      .from('tenants')
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: admin.id,
      })
      .eq('id', id)
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true })
  },
  { logAccess: true }
)
```

### Tenant Settings API Protection

Tenant settings endpoints require granular permissions based on the specific setting area:

```typescript
// apps/admin/app/api/admin/tenants/[id]/users/route.ts
export const GET = withPermissionCheck(
  'tenant_settings.users',
  async (req, { admin, supabase }) => {
    const tenantId = extractTenantId(req)
    
    const { data, error } = await supabase
      .from('tenant_users')
      .select('*')
      .eq('tenant_id', tenantId)
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true, data })
  }
)

// Similar pattern for teams, tickets, knowledge_base, etc.
```

### Special Cases

#### System Admin Self-Permission Edit Prevention

```typescript
// apps/admin/app/api/admin/system-admins/[id]/permissions/route.ts
export const PATCH = withPermissionCheck(
  'system_admins.manage_permissions',
  async (req, { admin, supabase }) => {
    const targetAdminId = extractAdminId(req)
    
    // Prevent self-permission editing
    if (targetAdminId === admin.id) {
      return NextResponse.json(
        { 
          success: false, 
          message: 'Cannot modify your own permissions',
          code: 'SELF_EDIT_DENIED'
        },
        { status: 403 }
      )
    }
    
    const body = await req.json()
    
    const { data, error } = await supabase
      .from('system_admins')
      .update({ permissions: body.permissions })
      .eq('id', targetAdminId)
      .select()
      .single()
    
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 }
      )
    }
    
    return NextResponse.json({ success: true, data })
  },
  { logAccess: true }
)
```

#### Multiple Permission Requirements

```typescript
// Require both view and manage permissions
export const POST = withPermissionCheck(
  ['tenants.view', 'tenants.manage_settings'],
  async (req, { admin, supabase }) => {
    // Handler implementation
  },
  { requireAll: true, logAccess: true }
)
```

### API Routes to Protect

**Phase 6 Implementation Checklist:**

1. **Tenants API**
   - `GET /api/admin/tenants` → `tenants.view`
   - `POST /api/admin/tenants` → `tenants.create`
   - `PATCH /api/admin/tenants/[id]` → `tenants.edit`
   - `DELETE /api/admin/tenants/[id]` → `tenants.delete`

2. **System Admins API**
   - `GET /api/admin/system-admins` → `system_admins.view`
   - `POST /api/admin/system-admins` → `system_admins.create`
   - `PATCH /api/admin/system-admins/[id]` → `system_admins.edit`
   - `DELETE /api/admin/system-admins/[id]` → `system_admins.delete`
   - `PATCH /api/admin/system-admins/[id]/permissions` → `system_admins.manage_permissions`

3. **Templates API**
   - `GET /api/admin/templates` → `templates.view`
   - `POST /api/admin/templates` → `templates.create`
   - `PATCH /api/admin/templates/[id]` → `templates.edit`
   - `DELETE /api/admin/templates/[id]` → `templates.delete`
   - `POST /api/admin/templates/[id]/set-default` → `templates.set_default`

4. **Global Users API**
   - `GET /api/admin/users` → `global_users.view`
   - `POST /api/admin/users` → `global_users.manage`
   - `PATCH /api/admin/users/[id]` → `global_users.manage`
   - `DELETE /api/admin/users/[id]` → `global_users.manage`

5. **Tenant Settings APIs** (13 endpoints)
   - Users: `tenant_settings.users`
   - Teams: `tenant_settings.teams`
   - Tickets: `tenant_settings.tickets`
   - Knowledge Base: `tenant_settings.knowledge_base`
   - Integrations: `tenant_settings.integrations`
   - Notifications: `tenant_settings.notifications`
   - Landing Pages: `tenant_settings.landing_pages`
   - Products: `tenant_settings.products`
   - Categories: `tenant_settings.categories`
   - Districts: `tenant_settings.districts`
   - Priorities: `tenant_settings.priorities`
   - Business Settings: `tenant_settings.business_settings`
   - Escalations: `tenant_settings.escalations`

## Error Handling

### Client-Side Error Handling

#### Permission Denial Modes

The system supports four fallback modes for permission denials:

**1. Hide Mode (Default)**
```typescript
<AdminPermissionGate permission="tenants.create">
  <CreateButton />
</AdminPermissionGate>
// Result: Button not rendered at all
```

**2. Disable Mode**
```typescript
<AdminPermissionGate permission="tenants.delete" fallback="disable">
  <DeleteButton />
</AdminPermissionGate>
// Result: Button rendered with 50% opacity, disabled, with tooltip
```

**3. Message Mode**
```typescript
<AdminPermissionGate permission="billing.manage" fallback="message">
  <BillingForm />
</AdminPermissionGate>
// Result: Shows message box with shield icon and Arabic text
```

**4. Blur Mode**
```typescript
<AdminPermissionGate permission="analytics.export" fallback="blur">
  <ExportPanel />
</AdminPermissionGate>
// Result: Content blurred with overlay message
```

#### Tooltip Messages

All disabled elements show consistent Arabic tooltips:

```typescript
const tooltipMessages = {
  default: 'لا تملك صلاحية الوصول لهذه الميزة',
  delete: 'لا تملك صلاحية الحذف',
  create: 'لا تملك صلاحية الإنشاء',
  edit: 'لا تملك صلاحية التعديل',
  manage: 'لا تملك صلاحية الإدارة',
  export: 'لا تملك صلاحية التصدير',
  selfEdit: 'لا يمكنك تعديل صلاحياتك الخاصة',
}
```

#### Page-Level Access Denial

```typescript
// Rendered by AdminProtectedPage when access denied
<div className="flex items-center justify-center min-h-[400px]">
  <div className="flex flex-col items-center gap-6 max-w-md text-center">
    <div className="p-4 bg-amber-100 dark:bg-amber-900/30 rounded-full">
      <Shield className="h-12 w-12 text-amber-600 dark:text-amber-400" />
    </div>
    <div>
      <h2 className="text-xl font-semibold mb-2">صلاحية غير متوفرة</h2>
      <p className="text-muted-foreground">
        لا تملك الصلاحيات اللازمة للوصول إلى هذه الصفحة.
        يرجى التواصل مع مسؤول النظام إذا كنت تعتقد أن هذا خطأ.
      </p>
    </div>
    <div className="flex gap-3">
      <Button variant="outline" onClick={() => router.back()}>
        العودة
      </Button>
      <Button onClick={() => router.push('/dashboard')} className="gap-2">
        <ArrowRight className="h-4 w-4" />
        الصفحة الرئيسية
      </Button>
    </div>
  </div>
</div>
```

### Server-Side Error Handling

#### API Error Responses

**Permission Denied (403):**
```typescript
{
  success: false,
  message: 'Permission denied',
  code: 'PERMISSION_DENIED',
  required: ['tenants.edit']
}
```

**Unauthorized (401):**
```typescript
{
  success: false,
  message: 'Unauthorized',
  code: 'UNAUTHORIZED'
}
```

**Not Admin (403):**
```typescript
{
  success: false,
  message: 'Not a system admin',
  code: 'NOT_ADMIN'
}
```

**Self-Edit Denied (403):**
```typescript
{
  success: false,
  message: 'Cannot modify your own permissions',
  code: 'SELF_EDIT_DENIED'
}
```

#### Client-Side API Error Handling

```typescript
async function handleApiCall() {
  try {
    const response = await fetch('/api/admin/tenants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    
    const result = await response.json()
    
    if (!response.ok) {
      if (result.code === 'PERMISSION_DENIED') {
        toast.error('لا تملك صلاحية لهذا الإجراء')
        console.error('Required permissions:', result.required)
      } else if (result.code === 'UNAUTHORIZED') {
        router.push('/login')
      } else {
        toast.error(result.message || 'حدث خطأ')
      }
      return
    }
    
    toast.success('تمت العملية بنجاح')
  } catch (error) {
    console.error('API call failed:', error)
    toast.error('حدث خطأ في الاتصال')
  }
}
```

#### Error Logging

All permission denials are logged for audit purposes:

```typescript
// Automatically logged by withPermissionCheck when logAccess: true
await logAdminActivity(supabase, admin.id, 'ACCESS_DENIED', {
  details: {
    required_permissions: permissions,
    path: req.nextUrl.pathname,
    method: req.method,
  },
  success: false,
  errorMessage: 'Permission denied',
})
```

### Error Recovery

#### Permission Cache Invalidation

When permissions are updated, the cache must be invalidated:

```typescript
const { refreshPermissions } = useAdminPermissions()

// After updating permissions
await updateAdminPermissions(adminId, newPermissions)
await refreshPermissions() // Fetch fresh permissions
```

#### Optimistic UI Updates

For better UX, implement optimistic updates with rollback:

```typescript
async function handleDelete(tenantId: string) {
  // Optimistic update
  setTenants(prev => prev.filter(t => t.id !== tenantId))
  
  try {
    const response = await fetch(`/api/admin/tenants/${tenantId}`, {
      method: 'DELETE',
    })
    
    if (!response.ok) {
      throw new Error('Delete failed')
    }
    
    toast.success('تم الحذف بنجاح')
  } catch (error) {
    // Rollback on error
    setTenants(prev => [...prev, deletedTenant])
    toast.error('فشل الحذف')
  }
}
```

## Performance Optimization

### Permission Caching Strategy

#### Client-Side Caching

The `useAdminPermissions` hook implements automatic caching:

```typescript
// Permissions are fetched once and cached in React state
const [currentAdmin, setCurrentAdmin] = useState<SystemAdmin | null>(null)

// Memoized permission checks
const hasPermission = useCallback((permission: PermissionKey): boolean => {
  if (!currentAdmin?.permissions) return false
  
  // Super admin bypass
  if (currentAdmin.admin_level === 'super_admin' && currentAdmin.can_access_all_data) {
    return true
  }
  
  return currentAdmin.permissions[permission] === true
}, [currentAdmin])
```

#### Cache Invalidation

Permissions are refreshed when:
1. User logs in
2. User's permissions are updated
3. Manual refresh via `refreshPermissions()`

```typescript
// Automatic refresh on auth state change
useEffect(() => {
  if (!authLoading) {
    fetchAdminPermissions()
  }
}, [authLoading, fetchAdminPermissions])
```

### Memoization

#### Navigation Items

```typescript
const visibleItems = useMemo(() => {
  if (isLoading) return []
  
  return navigationItems.filter(item => {
    if (!item.permission) return true
    return hasPermission(item.permission)
  })
}, [hasPermission, isLoading])
```

#### Tenant Settings Tabs

```typescript
const visibleTabs = useMemo(() => {
  return tenantSettingsTabs.filter(tab => {
    if (!tab.permission) return true
    return hasPermission(tab.permission)
  })
}, [hasPermission])
```

### Component Optimization

#### Prevent Unnecessary Re-renders

```typescript
// Wrap permission gates in memo when appropriate
const MemoizedPermissionGate = memo(AdminPermissionGate)

// Use callback refs for dynamic content
const renderActionButtons = useCallback((tenant: Tenant) => {
  return (
    <>
      <AdminActionButton resource="tenants" action="edit" />
      <AdminActionButton resource="tenants" action="delete" />
    </>
  )
}, [])
```

#### Lazy Loading

```typescript
// Lazy load tab components
const TenantUsers = lazy(() => import('./tabs/tenant-users'))
const TenantTeams = lazy(() => import('./tabs/tenant-teams'))

// Render with Suspense
<Suspense fallback={<TabLoadingSkeleton />}>
  <TenantUsers tenantId={tenantId} />
</Suspense>
```

### API Performance

#### Database Query Optimization

```typescript
// Single query with all needed data
const { data: adminData } = await supabase
  .from('system_admins')
  .select('id, auth_user_id, full_name, email, admin_level, permissions, can_access_all_data')
  .eq('auth_user_id', user.id)
  .eq('is_active', true)
  .is('deleted_at', null)
  .single()
```

#### Permission Check Performance Target

- Client-side permission checks: < 1ms (in-memory)
- Initial permission fetch: < 100ms
- API permission validation: < 50ms

### Monitoring

#### Performance Metrics

```typescript
// Track permission check performance
const startTime = performance.now()
const hasAccess = hasPermission('tenants.view')
const duration = performance.now() - startTime

if (duration > 10) {
  console.warn('Slow permission check:', duration, 'ms')
}
```

#### Error Rate Monitoring

```typescript
// Track permission denial rate
const permissionDenials = useRef(0)
const totalChecks = useRef(0)

const trackPermissionCheck = (granted: boolean) => {
  totalChecks.current++
  if (!granted) permissionDenials.current++
  
  const denialRate = permissionDenials.current / totalChecks.current
  if (denialRate > 0.5) {
    console.warn('High permission denial rate:', denialRate)
  }
}
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property Reflection

After analyzing all acceptance criteria, I identified the following redundancies:

**Redundant Patterns Identified:**
1. Multiple specific examples of navigation filtering (1.2-1.4) → Covered by general navigation filtering property (1.1)
2. Multiple specific examples of page protection (2.1-2.4, 7.1, 8.1, 9.1, 10.1) → Covered by general page protection property
3. Multiple specific examples of action button hiding (3.1, 4.1, 5.1, 7.2, 8.3, 9.3, 10.2) → Covered by general action hiding property
4. Multiple specific examples of action disabling (3.2-3.4, 4.2-4.4, 5.2-5.4, 7.3, 8.2, 10.3) → Covered by general action disabling property
5. Multiple specific examples of super admin bypass (1.6, 2.7, 3.6, 4.6, 5.5, 6.16, 7.4, 8.4, 9.4, 10.4) → Covered by general super admin bypass properties
6. Multiple specific examples of tab filtering (6.1-6.13) → Covered by general tab filtering property
7. Multiple specific examples of API permission enforcement (11.1-11.16, 12.1-12.13) → Covered by general API enforcement property

**Consolidated Properties:**
After consolidation, we have 20 unique properties that provide comprehensive validation coverage without redundancy.

### Property 1: Navigation Filtering

*For any* system admin and any navigation item with a permission requirement, the navigation system should only display that item if the admin has the required permission.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4**

### Property 2: Dashboard Always Visible

*For any* system admin regardless of their permission set, the dashboard navigation item should always be visible.

**Validates: Requirements 1.5**

### Property 3: Super Admin Navigation Bypass

*For any* super admin with `can_access_all_data` flag set to true, all navigation items should be visible regardless of individual permission settings.

**Validates: Requirements 1.6**

### Property 4: Navigation Reactivity

*For any* system admin, when their permissions are updated, the visible navigation items should update to reflect the new permission set within the next render cycle.

**Validates: Requirements 1.7**

### Property 5: Page Access Control

*For any* protected page and any system admin, access should be granted if and only if the admin has the required permission for that page.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 7.1, 8.1, 9.1, 10.1**

### Property 6: Page Denial Message

*For any* protected page, when a system admin lacks the required permission, the page should display the Arabic message "لا تملك صلاحية الوصول لهذه الصفحة" and provide a button to return to the dashboard.

**Validates: Requirements 2.5, 2.6**

### Property 7: Super Admin Page Bypass

*For any* super admin with `can_access_all_data` flag set to true, access should be granted to all protected pages regardless of individual permission settings.

**Validates: Requirements 2.7, 3.6, 4.6, 5.5, 6.16, 7.4, 8.4, 9.4, 10.4**

### Property 8: Action Button Hiding

*For any* action button with a permission requirement and `hideWhenDenied` mode, the button should not be rendered in the DOM when the admin lacks the required permission.

**Validates: Requirements 3.1, 4.1, 5.1, 7.2, 8.3, 9.3, 10.2**

### Property 9: Action Button Disabling

*For any* action button with a permission requirement and `disable` fallback mode, the button should be rendered with 50% opacity and disabled state when the admin lacks the required permission.

**Validates: Requirements 3.2, 3.3, 3.4, 4.2, 4.3, 4.4, 5.2, 5.3, 5.4, 7.3, 8.2, 10.3**

### Property 10: Disabled Action Tooltip

*For any* disabled action button, hovering over it should display a tooltip containing the Arabic message "لا تملك صلاحية الوصول لهذه الميزة" and a lock icon.

**Validates: Requirements 3.5, 14.3**

### Property 11: Self-Permission Edit Prevention

*For any* system admin, attempting to edit their own permissions should be prevented regardless of whether they have the `system_admins.manage_permissions` permission.

**Validates: Requirements 4.5**

### Property 12: Tab Filtering

*For any* tenant settings tab with a permission requirement, the tab should only be visible if the admin has the required permission.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13**

### Property 13: Overview Tab Always Visible

*For any* system admin viewing the tenant detail page, the Overview tab should always be visible regardless of their permission set.

**Validates: Requirements 6.14**

### Property 14: Limited Access Message

*For any* system admin viewing the tenant detail page, if only the Overview tab is visible (all other tabs are hidden due to lack of permissions), a message indicating limited access should be displayed.

**Validates: Requirements 6.15**

### Property 15: Form Read-Only Mode

*For any* form with edit permission requirements, when the admin lacks the edit permission but has view permission, all form inputs should be disabled (read-only mode).

**Validates: Requirements 9.2**

### Property 16: API Permission Enforcement

*For any* protected API endpoint and any system admin, the API request should succeed if and only if the admin has the required permission for that endpoint and HTTP method.

**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 11.12, 11.13, 11.14, 11.15, 11.16, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13**

### Property 17: API Permission Denial Response

*For any* protected API endpoint, when a system admin lacks the required permission, the response should be HTTP 403 with a JSON body containing `success: false`, `code: 'PERMISSION_DENIED'`, and a `required` array listing the needed permissions.

**Validates: Requirements 11.17, 11.18**

### Property 18: Super Admin API Bypass

*For any* super admin with `can_access_all_data` flag set to true, all API requests should succeed regardless of individual permission settings (assuming valid request data).

**Validates: Requirements 11.19**

### Property 19: Permission Denial Logging

*For any* API permission denial, an activity log entry should be created containing the admin ID, requested resource, HTTP method, and timestamp.

**Validates: Requirements 11.20**

### Property 20: Permission Check Performance

*For any* page load, all permission checks should complete within 100ms from the time the admin data is available.

**Validates: Requirements 13.1**

### Property 21: Permission Caching

*For any* system admin, when navigating between pages without permission changes, the permission data should be retrieved from cache rather than making new database queries.

**Validates: Requirements 13.2**

### Property 22: Cache Invalidation

*For any* system admin, when their permissions are updated in the database, the next permission check should fetch fresh data rather than using cached data.

**Validates: Requirements 13.3**

### Property 23: Hidden Element Non-Rendering

*For any* UI element with `hide` fallback mode and missing permission, the element should not be present in the DOM (not just visually hidden).

**Validates: Requirements 14.1**

### Property 24: Disabled Element Visual State

*For any* UI element with `disable` fallback mode and missing permission, the element should be rendered with 50% opacity and show a tooltip on hover.

**Validates: Requirements 14.2, 14.3**

### Property 25: Blocked Page UI Elements

*For any* blocked page (permission denied), the UI should display a centered message with a shield icon and a return button.

**Validates: Requirements 14.4**

### Property 26: API Error Message Language

*For any* API permission denial response, the error message should be available in Arabic for client-side display.

**Validates: Requirements 14.5**

## Testing Strategy

### Dual Testing Approach

The permissions integration feature requires both unit testing and property-based testing to ensure comprehensive coverage:

**Unit Tests** focus on:
- Specific examples of permission checks (e.g., tenants.view on Tenants page)
- Edge cases (e.g., self-permission editing prevention)
- Integration points between components
- Error conditions and fallback modes
- UI rendering for different permission states

**Property-Based Tests** focus on:
- Universal properties across all permission combinations
- Randomized permission sets to test filtering logic
- Super admin bypass behavior across all resources
- API permission enforcement across all endpoints
- Performance characteristics under various loads

### Property-Based Testing Configuration

**Library Selection:**
- **JavaScript/TypeScript**: Use `fast-check` library for property-based testing
- **React Components**: Use `@testing-library/react` with `fast-check` for component property tests

**Test Configuration:**
- Minimum 100 iterations per property test
- Each test tagged with feature name and property number
- Tag format: `Feature: permissions-integration, Property {number}: {property_text}`

**Example Property Test:**
```typescript
import fc from 'fast-check'
import { renderHook } from '@testing-library/react'
import { useAdminPermissions } from '@/lib/hooks/use-admin-permissions'

// Feature: permissions-integration, Property 1: Navigation Filtering
describe('Property 1: Navigation Filtering', () => {
  it('should only display navigation items matching admin permissions', () => {
    fc.assert(
      fc.property(
        fc.record({
          // Generate random permission sets
          'tenants.view': fc.boolean(),
          'system_admins.view': fc.boolean(),
          'templates.view': fc.boolean(),
          'global_users.view': fc.boolean(),
          'analytics.view': fc.boolean(),
        }),
        (permissions) => {
          // Setup admin with generated permissions
          const admin = createMockAdmin({ permissions })
          
          // Render navigation with this admin
          const { result } = renderHook(() => useAdminPermissions(), {
            wrapper: createAuthWrapper(admin),
          })
          
          const visibleItems = filterNavigationItems(navigationItems, result.current)
          
          // Verify: each visible item's permission is in the admin's permissions
          visibleItems.forEach(item => {
            if (item.permission) {
              expect(permissions[item.permission]).toBe(true)
            }
          })
          
          // Verify: each hidden item's permission is NOT in the admin's permissions
          const hiddenItems = navigationItems.filter(
            item => !visibleItems.includes(item)
          )
          hiddenItems.forEach(item => {
            if (item.permission) {
              expect(permissions[item.permission]).toBe(false)
            }
          })
        }
      ),
      { numRuns: 100 }
    )
  })
})
```

### Unit Testing Strategy

**Component Tests:**
```typescript
describe('AdminPermissionGate', () => {
  it('should hide content when permission denied and fallback is hide', () => {
    const { container } = render(
      <AdminPermissionGate permission="tenants.create" fallback="hide">
        <button>Create Tenant</button>
      </AdminPermissionGate>,
      { wrapper: createAuthWrapper({ permissions: { 'tenants.create': false } }) }
    )
    
    expect(container.querySelector('button')).toBeNull()
  })
  
  it('should disable content when permission denied and fallback is disable', () => {
    const { getByRole } = render(
      <AdminPermissionGate permission="tenants.delete" fallback="disable">
        <button>Delete</button>
      </AdminPermissionGate>,
      { wrapper: createAuthWrapper({ permissions: { 'tenants.delete': false } }) }
    )
    
    const button = getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveStyle({ opacity: '0.5' })
  })
})
```

**Page Protection Tests:**
```typescript
describe('AdminProtectedPage', () => {
  it('should render children when permission granted', () => {
    const { getByText } = render(
      <AdminProtectedPage permission="tenants.view">
        <div>Tenants Content</div>
      </AdminProtectedPage>,
      { wrapper: createAuthWrapper({ permissions: { 'tenants.view': true } }) }
    )
    
    expect(getByText('Tenants Content')).toBeInTheDocument()
  })
  
  it('should show access denied message when permission denied', () => {
    const { getByText } = render(
      <AdminProtectedPage permission="tenants.view">
        <div>Tenants Content</div>
      </AdminProtectedPage>,
      { wrapper: createAuthWrapper({ permissions: { 'tenants.view': false } }) }
    )
    
    expect(getByText('لا تملك صلاحية الوصول لهذه الصفحة')).toBeInTheDocument()
    expect(getByText('Tenants Content')).not.toBeInTheDocument()
  })
})
```

**API Tests:**
```typescript
describe('API Permission Guard', () => {
  it('should allow request when permission granted', async () => {
    const mockAdmin = createMockAdmin({ 
      permissions: { 'tenants.view': true } 
    })
    
    const response = await GET(
      new NextRequest('http://localhost/api/admin/tenants'),
      { admin: mockAdmin, supabase: mockSupabase }
    )
    
    expect(response.status).toBe(200)
  })
  
  it('should return 403 when permission denied', async () => {
    const mockAdmin = createMockAdmin({ 
      permissions: { 'tenants.view': false } 
    })
    
    const response = await GET(
      new NextRequest('http://localhost/api/admin/tenants'),
      { admin: mockAdmin, supabase: mockSupabase }
    )
    
    expect(response.status).toBe(403)
    const body = await response.json()
    expect(body.code).toBe('PERMISSION_DENIED')
    expect(body.required).toContain('tenants.view')
  })
  
  it('should bypass permission check for super admin', async () => {
    const mockAdmin = createMockAdmin({ 
      admin_level: 'super_admin',
      can_access_all_data: true,
      permissions: { 'tenants.view': false } // Explicitly false
    })
    
    const response = await GET(
      new NextRequest('http://localhost/api/admin/tenants'),
      { admin: mockAdmin, supabase: mockSupabase }
    )
    
    expect(response.status).toBe(200)
  })
})
```

### Integration Testing

**Navigation Integration:**
```typescript
describe('Navigation Integration', () => {
  it('should filter navigation items based on admin permissions', () => {
    const admin = createMockAdmin({
      permissions: {
        'dashboard.view': true,
        'tenants.view': true,
        'system_admins.view': false,
        'templates.view': false,
      }
    })
    
    const { getByText, queryByText } = render(
      <Navigation />,
      { wrapper: createAuthWrapper(admin) }
    )
    
    // Should show
    expect(getByText('لوحة التحكم')).toBeInTheDocument()
    expect(getByText('المستأجرين')).toBeInTheDocument()
    
    // Should hide
    expect(queryByText('مسؤولي النظام')).toBeNull()
    expect(queryByText('القوالب')).toBeNull()
  })
})
```

**Tenant Settings Tabs Integration:**
```typescript
describe('Tenant Settings Tabs Integration', () => {
  it('should show only permitted tabs', () => {
    const admin = createMockAdmin({
      permissions: {
        'tenant_settings.users': true,
        'tenant_settings.teams': false,
        'tenant_settings.tickets': true,
      }
    })
    
    const { getByText, queryByText } = render(
      <TenantSettingsTabs tenantId="123" />,
      { wrapper: createAuthWrapper(admin) }
    )
    
    // Always visible
    expect(getByText('نظرة عامة')).toBeInTheDocument()
    
    // Permitted
    expect(getByText('المستخدمون')).toBeInTheDocument()
    expect(getByText('التذاكر')).toBeInTheDocument()
    
    // Not permitted
    expect(queryByText('الفرق')).toBeNull()
  })
  
  it('should show limited access message when only overview visible', () => {
    const admin = createMockAdmin({
      permissions: {
        'tenant_settings.users': false,
        'tenant_settings.teams': false,
        'tenant_settings.tickets': false,
        // All other tenant settings permissions false
      }
    })
    
    const { getByText } = render(
      <TenantSettingsTabs tenantId="123" />,
      { wrapper: createAuthWrapper(admin) }
    )
    
    expect(getByText('صلاحيات محدودة')).toBeInTheDocument()
  })
})
```

### Performance Testing

**Permission Check Performance:**
```typescript
describe('Permission Check Performance', () => {
  it('should complete permission checks within 100ms', async () => {
    const admin = createMockAdmin({
      permissions: generateFullPermissionSet()
    })
    
    const startTime = performance.now()
    
    const { result } = renderHook(() => useAdminPermissions(), {
      wrapper: createAuthWrapper(admin),
    })
    
    // Wait for loading to complete
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    
    const endTime = performance.now()
    const duration = endTime - startTime
    
    expect(duration).toBeLessThan(100)
  })
  
  it('should use cached permissions on subsequent checks', async () => {
    const admin = createMockAdmin({
      permissions: generateFullPermissionSet()
    })
    
    const mockFetch = jest.fn()
    
    const { result, rerender } = renderHook(() => useAdminPermissions(), {
      wrapper: createAuthWrapper(admin, { mockFetch }),
    })
    
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    
    const firstCallCount = mockFetch.mock.calls.length
    
    // Trigger re-render
    rerender()
    
    // Should not fetch again
    expect(mockFetch.mock.calls.length).toBe(firstCallCount)
  })
})
```

### Coverage Goals

- Overall code coverage: 90%+
- Permission-related code coverage: 95%+
- Critical paths (API guards, page protection): 100%
- Edge cases (super admin bypass, self-edit prevention): 100%

### Test Organization

```
tests/
├── unit/
│   ├── components/
│   │   ├── admin-permission-gate.test.tsx
│   │   ├── admin-permission-button.test.tsx
│   │   └── admin-protected-page.test.tsx
│   ├── hooks/
│   │   └── use-admin-permissions.test.ts
│   └── api/
│       └── api-permission-guard.test.ts
├── integration/
│   ├── navigation.test.tsx
│   ├── tenant-settings-tabs.test.tsx
│   ├── page-protection.test.tsx
│   └── api-routes.test.ts
├── property/
│   ├── navigation-filtering.property.test.ts
│   ├── page-access-control.property.test.ts
│   ├── api-enforcement.property.test.ts
│   └── super-admin-bypass.property.test.ts
└── performance/
    ├── permission-check-speed.test.ts
    └── caching.test.ts
```

### Continuous Testing

- Run unit tests on every commit
- Run integration tests on every pull request
- Run property-based tests nightly (due to longer execution time)
- Run performance tests weekly
- Monitor test execution time and fail if tests take > 5 minutes

