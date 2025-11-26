# 🎨 HSA Admin UI/UX Design Specification

## 📋 Overview

This document provides comprehensive guidance for UI/UX designers and frontend developers working on the HSA Admin Dashboard. It includes API endpoints, data structures, field definitions, form specifications, and design system components.

---

## 🔗 API Endpoints Structure

### Base Configuration
- **Base URL**: `/api/`
- **Authentication**: JWT Bearer Token
- **Content Type**: `application/json`
- **Response Format**: Standard JSON with `success`, `data`, `error` properties

### Core Entities & Endpoints

#### 1. **Users Management**

**GET** `/api/admin/users`
- **Purpose**: List users with filtering and pagination
- **Query Parameters**:
  ```typescript
  {
    page?: number          // Default: 1
    limit?: number         // Default: 20, Max: 100
    search?: string        // Search in name/email
    role?: string          // Filter by role
    status?: string        // Filter by status
    tenantId?: string      // System admin only
  }
  ```
- **Response Data Structure**:
  ```typescript
  {
    success: boolean
    data: {
      users: Array<{
        id: string
        authUserId: string
        email: string
        name: string
        role: string
        status: string
        avatarUrl?: string
        lastLogin?: string
        createdAt: string
      }>
      pagination: {
        page: number
        limit: number
        totalCount: number
        totalPages: number
      }
    }
  }
  ```

**POST** `/api/admin/users`
- **Purpose**: Create new user (System Admin only)
- **Request Body**:
  ```typescript
  {
    email: string          // Required, valid email
    password: string       // Required, min 8 chars
    name: string          // Required, 2-100 chars
    role: string          // Required, valid role
    tenantId?: string     // Optional, system admin only
  }
  ```

**PUT** `/api/admin/users/[id]`
- **Purpose**: Update user role in tenant
- **Request Body**:
  ```typescript
  {
    newRole: string        // Required, valid role
    tenantId: string      // Required, target tenant ID
  }
  ```

**DELETE** `/api/admin/users/[id]`
- **Purpose**: Deactivate user in tenant
- **Query Parameters**:
  ```typescript
  {
    tenantId?: string     // Optional, defaults to current tenant
  }
  ```

**POST** `/api/admin/users/[id]/transfer`
- **Purpose**: Transfer user between tenants (System Admin only)
- **Request Body**:
  ```typescript
  {
    fromTenantId: string  // Required, source tenant
    toTenantId: string    // Required, destination tenant
    newRole: string       // Required, role in new tenant
  }
  ```

**GET** `/api/admin/users/statistics`
- **Purpose**: Get user statistics for tenant
- **Query Parameters**:
  ```typescript
  {
    tenantId?: string     // Optional, system admin only
  }
  ```
- **Response Data Structure**:
  ```typescript
  {
    success: boolean
    data: {
      totalUsers: number
      activeUsers: number
      inactiveUsers: number
      usersByRole: Record<string, number>
      recentRegistrations: number
      pendingInvitations: number
      tenantId: string
      generatedAt: string
    }
  }
  ```

**POST** `/api/admin/users/bulk/invite`
- **Purpose**: Create bulk invitations for multiple users
- **Request Body**:
  ```typescript
  {
    emails: string[]      // Required, max 100 emails
    role: string          // Required, valid role
    tenantId?: string     // Optional, system admin only
    expiresInHours?: number  // Optional, default 168 (7 days)
  }
  ```

**DELETE** `/api/admin/users/bulk`
- **Purpose**: Bulk deactivate multiple users
- **Request Body**:
  ```typescript
  {
    userIds: string[]     // Required, max 50 users
    tenantId?: string     // Optional, system admin only
  }
  ```

#### 2. **Teams Management**

**GET** `/api/teams`
- **Query Parameters**:
  ```typescript
  {
    page?: number
    limit?: number
    search?: string        // Search in name/description
    is_active?: boolean
    sortBy?: 'created_at' | 'name' | 'updated_at'
    sortOrder?: 'asc' | 'desc'
  }
  ```
- **Response Data Structure**:
  ```typescript
  {
    data: Array<{
      id: string
      name: string
      description?: string
      settings: object
      is_active: boolean
      created_at: string
      updated_at: string
      members: { count: number }
      active_tickets: { count: number }
    }>
    meta: {
      total: number
      page: number
      limit: number
      hasMore: boolean
      totalPages: number
    }
  }
  ```

**POST** `/api/teams`
- **Request Body**:
  ```typescript
  {
    name: string           // Required, 2-100 chars
    description?: string   // Optional, max 500 chars
    settings?: {
      distribution_method?: 'round_robin' | 'manual' | 'skill_based'
      max_tickets_per_agent?: number
      auto_assign?: boolean
      working_hours?: {
        start: string      // HH:mm format
        end: string        // HH:mm format
        timezone: string
        days: string[]     // ['monday', 'tuesday', ...]
      }
    }
    is_active?: boolean    // Default: true
  }
  ```

#### 3. **Tickets Management**

**GET** `/api/tickets`
- **Query Parameters**:
  ```typescript
  {
    page?: number
    limit?: number
    search?: string
    status?: 'new' | 'open' | 'in_progress' | 'resolved' | 'closed'
    priority?: 'low' | 'medium' | 'high' | 'urgent'
    category?: string
    assignee?: string
    team?: string
    dateFrom?: string      // ISO date
    dateTo?: string        // ISO date
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
  }
  ```
- **Response Data Structure**:
  ```typescript
  {
    data: Array<{
      id: string
      ticket_number: string
      title: string
      description: string
      status: string
      source: string
      tags: string[]
      metadata: object
      created_at: string
      updated_at: string
      assigned_at?: string
      first_response_at?: string
      resolved_at?: string
      closed_at?: string
      sla_deadline?: string
      priority: {
        id: string
        name: string
        level: number
        color: string
        sla_hours: number
      }
      category: {
        id: string
        name: string
        description: string
        color: string
      }
      assignee?: {
        id: string
        name: string
        email: string
        avatar_url?: string
        role: string
      }
      customer: {
        id: string
        name: string
        email: string
        avatar_url?: string
      }
      team?: {
        id: string
        name: string
      }
    }>
    meta: {
      total: number
      page: number
      limit: number
      hasMore: boolean
      totalPages: number
    }
  }
  ```

#### 4. **Invitations Management**

**GET** `/api/invitations`
- **Purpose**: List tenant invitations with filtering
- **Query Parameters**: Standard pagination + filters

**POST** `/api/invitations`
- **Purpose**: Create a new tenant invitation
- **Request Body**:
  ```typescript
  {
    email: string         // Required, valid email
    name: string          // Required, invitee name
    role: string          // Required, valid role
    team_id?: string      // Optional, team assignment
    message?: string      // Optional, custom message
    expiresInHours?: number  // Optional, default 168 (7 days)
  }
  ```

#### 5. **Upload Management**

**POST** `/api/upload`
- **Purpose**: Handle file uploads with security scanning
- **Content-Type**: `multipart/form-data`
- **File Restrictions**: Max 10MB per file, virus scanning enabled

#### 6. **Authentication Endpoints**

**POST** `/api/auth/register`
- **Purpose**: User registration with invitation code or direct registration
- **Request Body**:
  ```typescript
  {
    email: string
    password: string
    name: string
    invitationCode?: string  // For invitation-based registration
    tenantId?: string       // For direct registration (admin only)
    role?: string           // For direct registration (admin only)
  }
  ```

**POST** `/api/auth/confirm-signup`
**POST** `/api/auth/forgot-password`
**POST** `/api/auth/reset-password`
**POST** `/api/auth/verify-email`
**POST** `/api/auth/switch-tenant`
**POST** `/api/auth/resend-verification`
**POST** `/api/auth/validate-reset-token`

---

## 🎨 Design System & Components

### Color Palette

#### Primary Colors
```css
--primary-50: #eff6ff
--primary-100: #dbeafe
--primary-200: #bfdbfe
--primary-300: #93c5fd
--primary-400: #60a5fa
--primary-500: #3b82f6  /* Main brand color */
--primary-600: #2563eb
--primary-700: #1d4ed8
--primary-800: #1e40af
--primary-900: #1e3a8a
```

#### Status Colors
```css
--success-50: #ecfdf5
--success-500: #10b981
--success-600: #059669
--success-700: #047857

--warning-50: #fffbeb
--warning-500: #f59e0b
--warning-600: #d97706
--warning-700: #b45309

--error-50: #fef2f2
--error-500: #ef4444
--error-600: #dc2626
--error-700: #b91c1c
```

#### Semantic Colors
```css
--background: hsl(var(--background))
--foreground: hsl(var(--foreground))
--muted: hsl(var(--muted))
--muted-foreground: hsl(var(--muted-foreground))
--border: hsl(var(--border))
--input: hsl(var(--input))
--ring: hsl(var(--ring))
```

### Typography

#### Font Family
```css
font-family: 'Inter', system-ui, sans-serif;  /* Primary */
font-family: 'JetBrains Mono', 'Courier New', monospace;  /* Code */
```

#### Text Sizes
```css
text-xs: 0.75rem      /* 12px */
text-sm: 0.875rem     /* 14px */
text-base: 1rem       /* 16px */
text-lg: 1.125rem     /* 18px */
text-xl: 1.25rem      /* 20px */
text-2xl: 1.5rem      /* 24px */
text-3xl: 1.875rem    /* 30px */
```

### Spacing System
```css
/* Custom spacing values */
spacing-18: 4.5rem    /* 72px */
spacing-88: 22rem     /* 352px */

/* Standard Tailwind spacing applies */
```

### Border Radius
```css
rounded-sm: calc(var(--radius) - 4px)
rounded-md: calc(var(--radius) - 2px)
rounded-lg: var(--radius)
```

### Animations
```css
@keyframes fade-in {
  0%: opacity: 0, transform: translateY(10px)
  100%: opacity: 1, transform: translateY(0)
}

@keyframes slide-in-right {
  0%: transform: translateX(100%)
  100%: transform: translateX(0)
}

@keyframes pulse-soft {
  0%, 100%: opacity: 1
  50%: opacity: 0.8
}
```

---

## 🧩 UI Components Specifications

### 1. Input Component

**Props Interface:**
```typescript
interface InputProps {
  label?: string
  error?: string
  helperText?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  containerClassName?: string
  // ... extends standard HTMLInputElement props
}
```

**Usage Examples:**
```jsx
// Basic input
<Input label="Email Address" placeholder="Enter email" />

// Input with validation
<Input 
  label="Password" 
  type="password"
  error="Password must be at least 8 characters"
  helperText="Include numbers and special characters"
/>

// Input with icons
<Input 
  label="Search Users"
  leftIcon={<SearchIcon />}
  rightIcon={<FilterIcon />}
  placeholder="Type to search..."
/>
```

**Visual States:**
- **Default**: Clean, minimal border
- **Focus**: Blue ring (`ring-primary-500`)
- **Error**: Red border and text
- **Disabled**: Reduced opacity (50%)

### 2. Button Component

**Props Interface:**
```typescript
interface ButtonProps {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'success' | 'warning'
  size?: 'default' | 'sm' | 'lg' | 'xl' | 'icon'
  loading?: boolean      // Shows spinner when true
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  asChild?: boolean      // Renders as Slot for composition
  // ... extends standard HTMLButtonElement props
}
```

**Variants:**
```typescript
type ButtonVariant = 
  | 'default'     // Primary blue background
  | 'destructive' // Red background for dangerous actions
  | 'outline'     // Transparent with border
  | 'secondary'   // Muted background
  | 'ghost'       // No background, hover effect
  | 'link'        // Text only, underline on hover
  | 'success'     // Green background for positive actions
  | 'warning'     // Yellow background for warning actions

type ButtonSize = 'default' | 'sm' | 'lg' | 'xl' | 'icon'
```

**Usage Examples:**
```jsx
// Primary actions
<Button variant="default">Create User</Button>

// Dangerous actions
<Button variant="destructive">Delete Account</Button>

// Secondary actions
<Button variant="outline">Cancel</Button>

// Icon button
<Button variant="ghost" size="icon">
  <PlusIcon className="h-4 w-4" />
</Button>
```

### 3. Card Component

**Props Interface:**
```typescript
interface CardProps {
  hover?: boolean        // Adds hover animation effects
  padding?: 'none' | 'sm' | 'md' | 'lg'  // Controls internal padding
  // ... extends standard HTMLDivElement props
}
```

**Structure:**
```jsx
<Card hover={true} padding="md">
  <CardHeader>
    <CardTitle as="h3">User Details</CardTitle>
    <CardDescription>Manage user information</CardDescription>
  </CardHeader>
  <CardContent>
    {/* Main content */}
  </CardContent>
  <CardFooter>
    {/* Action buttons */}
  </CardFooter>
</Card>
```

**Specialized Cards:**
```jsx
// Statistics card with enhanced features
<StatCard
  title="Total Users"
  value={1234}
  description="Active in last 30 days"
  icon={<UsersIcon />}
  trend={{ value: 5.2, isPositive: true }}
  color="blue"
/>
```

### 4. Badge Component

**Props Interface:**
```typescript
interface BadgeProps {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info'
  size?: 'default' | 'sm' | 'lg'
  icon?: React.ReactNode     // Optional icon
  removable?: boolean        // Shows remove button
  onRemove?: () => void      // Remove callback
  // ... extends standard HTMLDivElement props
}
```

**Variants for Status:**
```jsx
// Ticket Status
<Badge variant="default">New</Badge>        // Blue
<Badge variant="secondary">Open</Badge>     // Gray
<Badge variant="success">Resolved</Badge>  // Green
<Badge variant="destructive">Closed</Badge> // Red

// Priority Levels
<Badge variant="destructive">Urgent</Badge>  // Red
<Badge variant="warning">High</Badge>       // Yellow
<Badge variant="info">Medium</Badge>       // Blue
<Badge variant="secondary">Low</Badge>      // Gray

// With icons and removal
<Badge 
  variant="success" 
  icon={<CheckIcon />} 
  removable 
  onRemove={() => handleRemove()}
>
  Completed
</Badge>
```

---

## 📝 Form Specifications

### 1. User Creation Form

**Required Fields:**
```typescript
{
  email: string          // Email validation, unique check
  password: string       // Min 8 chars, complexity rules
  confirmPassword: string // Must match password
  name: string          // 2-100 characters
  role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
}
```

**Optional Fields:**
```typescript
{
  tenantId?: string     // Only for system admins
  team?: string         // Team assignment
  avatar?: File         // Profile picture upload
}
```

**Validation Rules:**
- Email: RFC 5322 compliant
- Password: Min 8 chars, 1 uppercase, 1 lowercase, 1 number
- Name: No special characters except spaces, hyphens, apostrophes

### 2. Team Creation Form

**Required Fields:**
```typescript
{
  name: string          // 2-100 chars, unique within tenant
  description?: string  // Max 500 chars
}
```

**Advanced Settings (From Database Schema):**
```typescript
{
  distribution_method: 'round_robin' | 'manual' | 'skill_based'  // Default: 'round_robin'
  max_tickets_per_agent: number  // Default: 20, range 1-50
  auto_assign: boolean          // Default: true
  working_hours?: {
    enabled: boolean
    timezone: string     // IANA timezone
    schedule: Array<{
      day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'
      start: string     // HH:mm format
      end: string       // HH:mm format
      enabled: boolean
    }>
  }
}
```

### 3. Ticket Creation/Edit Form

**Basic Information:**
```typescript
{
  title: string         // 3-200 chars
  description: string   // 10-10000 chars, rich text
  priority_id: string   // Select from available priorities
  category_id: string   // Select from available categories
  tags: string[]        // Max 10 tags, 2-50 chars each
}
```

**Assignment:**
```typescript
{
  assignee_id?: string  // Optional user selection
  team_id?: string      // Optional team selection
  customer_id: string   // Required customer selection
}
```

**Advanced:**
```typescript
{
  source: 'web' | 'email' | 'phone' | 'chat' | 'api'
  metadata: {
    browser?: string
    ip_address?: string
    user_agent?: string
    referrer?: string
    custom_fields?: Record<string, any>
  }
  sla_deadline?: string // ISO datetime
  attachments?: File[]  // Max 10MB each, 50MB total
}
```

---

## 📊 Data Display Patterns

### 1. Data Tables

**Standard Structure:**
```typescript
interface TableProps {
  columns: Array<{
    key: string
    label: string
    sortable?: boolean
    render?: (value: any, row: any) => React.ReactNode
    width?: string
  }>
  data: any[]
  pagination: {
    page: number
    limit: number
    total: number
    onPageChange: (page: number) => void
    onLimitChange: (limit: number) => void
  }
  sorting: {
    column: string
    direction: 'asc' | 'desc'
    onSort: (column: string) => void
  }
  selection?: {
    selectedIds: string[]
    onSelect: (ids: string[]) => void
  }
}
```

**Table Features:**
- Sorting indicators (↑↓ icons)
- Row selection checkboxes
- Pagination controls
- Loading states (skeleton rows)
- Empty states with illustrations
- Responsive design (stacked on mobile)

### 2. Status Indicators

**Ticket Status:**
```jsx
// Visual representation
const statusConfig = {
  new: { color: 'blue', icon: 'circle', label: 'New' },
  open: { color: 'yellow', icon: 'clock', label: 'Open' },
  in_progress: { color: 'purple', icon: 'refresh', label: 'In Progress' },
  resolved: { color: 'green', icon: 'check', label: 'Resolved' },
  closed: { color: 'gray', icon: 'x', label: 'Closed' }
}
```

**Priority Levels:**
```jsx
const priorityConfig = {
  low: { color: 'gray', level: 1 },
  medium: { color: 'blue', level: 2 },
  high: { color: 'orange', level: 3 },
  urgent: { color: 'red', level: 4 }
}
```

### 3. Metrics Display

**Dashboard Cards:**
```jsx
<MetricCard
  title="Active Tickets"
  value={1234}
  change="+5.2%"
  changeType="positive"
  icon={<TicketIcon />}
  trend={[/* sparkline data */]}
/>
```

**Chart Types:**
- Line charts (trends over time)
- Bar charts (category comparisons)
- Donut charts (status distributions)
- Area charts (cumulative metrics)

---

## 🔍 Search & Filtering

### Search Components

**Global Search:**
```typescript
interface SearchProps {
  placeholder: string
  onSearch: (query: string) => void
  onFilter?: (filters: Record<string, any>) => void
  suggestions?: string[]
  recentSearches?: string[]
  filters?: Array<{
    key: string
    label: string
    type: 'select' | 'multiselect' | 'date' | 'daterange'
    options?: Array<{ value: any, label: string }>
  }>
}
```

### Database Search Capabilities

**Text Search Enhancement:**
- PostgreSQL `pg_trgm` extension enabled for fuzzy text search
- Full-text search on ticket titles, descriptions
- Email and name search with `ilike` patterns
- Tag-based search using GIN indexes

**Available Indexes:**
- `idx_tickets_tags` (GIN) - for tag-based filtering
- `idx_tickets_status` - for status filtering
- `idx_tickets_priority` - for priority filtering
- `idx_tickets_created_at` (DESC) - for date sorting
- `idx_users_email` - for user search
- `idx_users_role` - for role filtering

**Filter Options:**
- Text search (debounced, min 2 chars)
- Status dropdowns (multi-select)
- Date range pickers
- User/team selectors
- Tag filters
- Quick filters (saved searches)

---

## 🎯 Interactive Elements

### 1. Modals & Dialogs

**Standard Modal Structure:**
```jsx
<Modal open={isOpen} onClose={() => setIsOpen(false)}>
  <ModalHeader>
    <ModalTitle>Create New User</ModalTitle>
    <ModalDescription>
      Add a new user to your organization
    </ModalDescription>
  </ModalHeader>
  <ModalBody>
    {/* Form content */}
  </ModalBody>
  <ModalFooter>
    <Button variant="outline" onClick={onCancel}>
      Cancel
    </Button>
    <Button onClick={onSubmit} loading={isLoading}>
      Create User
    </Button>
  </ModalFooter>
</Modal>
```

### 2. Toast Notifications

**Types & Usage:**
```jsx
// Success notification
toast.success('User created successfully')

// Error with action
toast.error('Failed to save changes', {
  action: { label: 'Retry', onClick: () => retrySave() }
})

// Warning with details
toast.warning('Some fields need attention', {
  description: 'Please check required fields'
})

// Info with persistence
toast.info('New version available', {
  duration: Infinity,
  action: { label: 'Update', onClick: () => updateApp() }
})
```

### 3. Loading States

**Patterns:**
- Skeleton loaders for content
- Spinner overlays for actions
- Progress bars for uploads
- Shimmer effects for images
- Button loading states

---

## 📱 Responsive Design

### Breakpoints
```css
sm: 640px     /* Mobile landscape */
md: 768px     /* Tablet */
lg: 1024px    /* Desktop */
xl: 1280px    /* Large desktop */
2xl: 1536px   /* Extra large */
```

### Mobile Adaptations
- Collapsible sidebar navigation
- Stacked form layouts
- Touch-friendly button sizes (min 44px)
- Simplified table views
- Bottom sheet modals on mobile
- Swipe gestures for actions

---

## ♿ Accessibility Guidelines

### Requirements
- WCAG 2.1 AA compliance
- Keyboard navigation support
- Screen reader compatibility
- High contrast mode support
- Focus management
- Semantic HTML structure

### Implementation
```jsx
// Proper labeling
<Input 
  id="email"
  aria-label="Email address"
  aria-describedby="email-error"
  aria-invalid={!!error}
/>

// Focus management
<Modal onClose={onClose}>
  <FocusTrap>
    {/* Modal content */}
  </FocusTrap>
</Modal>

// Screen reader announcements
<LiveRegion>
  <span className="sr-only">
    {isLoading ? 'Loading users...' : `${users.length} users loaded`}
  </span>
</LiveRegion>
```

---

## 🚀 Performance Considerations

### Code Splitting
```typescript
// Lazy load heavy components
const AdvancedAnalytics = lazy(() => import('./AdvancedAnalytics'))
const UserManagement = lazy(() => import('./UserManagement'))

// Route-based splitting
const AdminRoutes = lazy(() => import('./admin/routes'))
```

### Optimization Techniques
- Virtual scrolling for large lists
- Image lazy loading and optimization
- Debounced search inputs
- Memoized expensive calculations
- Efficient re-rendering patterns

---

## 🎯 Phase 1 Implementation Status

### ✅ Completed Features (Ready for UI Design)

**Authentication System:**
- JWT-based authentication with Supabase
- Tenant-aware registration and login
- Invitation-based user onboarding
- Role-based access control (system_admin, support_manager, support_agent, customer)
- Password reset and email verification

**User Management:**
- Complete CRUD operations for users
- Bulk user operations (invite, deactivate)
- User statistics and analytics
- Cross-tenant user management (system admin)
- User role updates and transfers

**Team Management:**
- Team creation and configuration
- Assignment settings (round_robin, manual, skill_based)
- Working hours and availability settings
- Team statistics and member counts

**Ticket System:**
- Full ticket lifecycle management
- Priority and category systems
- SLA tracking and deadlines
- File attachment support with virus scanning
- Real-time ticket updates
- Advanced search and filtering

**Infrastructure:**
- Multi-tenant PostgreSQL schema isolation
- Comprehensive audit logging
- Performance-optimized database indexes
- Automated schema cloning for new tenants
- Real-time capabilities with Supabase

### 🎨 UI Components Available

**Base Components:**
- Input (with validation, icons, helper text)
- Button (8 variants, 5 sizes, loading states, icons)
- Card (hover effects, padding options, specialized StatCard)
- Badge (7 variants, 3 sizes, removable, with icons)
- Dropdown Menu (full Radix UI implementation)

**Design System:**
- Complete color palette (primary, semantic, status colors)
- Typography system (Inter font, proper scales)
- Spacing and layout system
- Animation library (fade-in, slide-in, pulse effects)
- Dark mode support

### 🔧 Technical Architecture

**Frontend Stack:**
- Next.js 14 with App Router
- TypeScript for type safety
- Tailwind CSS with custom design system
- Radix UI for accessible components
- Framer Motion for animations

**Backend Integration:**
- Supabase for backend services
- Real-time subscriptions
- Row Level Security (RLS) policies
- Edge Functions for tenant provisioning
- File upload with security scanning

**Middleware System:**
- Tenant context injection
- JWT validation and claims verification
- Role-based route protection
- Feature flags and tenant limits

## 📋 Summary Checklist for Designers

### ✅ Must Have Documentation

1. **API Endpoint Reference** (provided above - 100% accurate to Phase 1)
2. **Data Structure Schemas** (provided above - matches database schema)
3. **Form Field Specifications** (provided above - includes all validation rules)
4. **Component Library** (existing in `/components/ui/` - fully documented)
5. **Design System Colors & Typography** (in `tailwind.config.js` - exact values)
6. **Responsive Breakpoints** (provided above - Tailwind standard)
7. **Accessibility Guidelines** (provided above - WCAG 2.1 AA compliant)
8. **Authentication System** (JWT-based with tenant context)
9. **Multi-tenant Architecture** (Schema isolation with middleware)
10. **Database Schema** (PostgreSQL with proper indexing and constraints)

### 🎨 Design Deliverables Needed

1. **Wireframes** for each major screen:
   - User management dashboard
   - Team management interface
   - Ticket list and detail views
   - Settings and configuration pages

2. **Component Designs**:
   - Data table variations
   - Form layouts (create/edit)
   - Modal and dialog designs
   - Loading and empty states

3. **Interaction Patterns**:
   - Navigation flows
   - Search and filter behaviors
   - CRUD operation workflows
   - Error handling scenarios

4. **Mobile Adaptations**:
   - Responsive layouts
   - Touch interactions
   - Navigation patterns

### 🔧 Technical Requirements

- Design in Figma/Sketch with component system
- Use exact color values from Tailwind config
- Follow 8px grid system
- Include hover/focus/active states
- Specify animations and transitions
- Document spacing and sizing rules

---

This specification provides everything your UI/UX designer and frontend developer need to create consistent, functional, and beautiful interfaces for the HSA Admin Dashboard.
