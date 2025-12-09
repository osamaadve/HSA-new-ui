# Developer Onboarding Guide - Notification System

**Welcome to the HSA Notification System!**  
**Date:** December 9, 2025  
**Estimated Reading Time:** 45 minutes

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Development Environment Setup](#development-environment-setup)
3. [Codebase Structure](#codebase-structure)
4. [Development Workflow](#development-workflow)
5. [Coding Standards](#coding-standards)
6. [Testing Strategy](#testing-strategy)
7. [Common Tasks](#common-tasks)
8. [Debugging Guide](#debugging-guide)
9. [Deployment Process](#deployment-process)
10. [Resources & Contacts](#resources--contacts)

---

## Project Overview

### What is the Notification System?

The notification system provides real-time alerts to users about important events in the HSA Multi-Tenant Helpdesk System, such as:
- New tickets created
- Tickets assigned to agents
- New messages received
- Status changes
- SLA warnings

### Technology Stack

- **Frontend:** React 18+ with Next.js 13+ (App Router)
- **Backend:** Next.js API Routes with TypeScript
- **Database:** PostgreSQL 15+ (via Supabase)
- **Real-time:** Supabase Real-time (WebSocket)
- **State Management:** React Hooks (no Redux/Zustand)
- **Styling:** Tailwind CSS with shadcn/ui components
- **Testing:** Jest + React Testing Library

### Architecture Overview

```
┌─────────────┐
│   Browser   │
│  (React UI) │
└─────┬───────┘
      │
      ├─── WebSocket (Real-time) ───┐
      │                              │
      ├─── HTTP (API Calls) ────────┤
      │                              │
┌─────▼──────────────────────────┐  │
│   Next.js API Routes           │  │
│   /api/notifications/*         │  │
└─────┬──────────────────────────┘  │
      │                              │
┌─────▼──────────────────────────┐  │
│   Supabase (PostgreSQL)        │◄─┘
│   - template.notifications     │
│   - RPC Functions              │
│   - Real-time Replication      │
└────────────────────────────────┘
```

---

## Development Environment Setup

### Prerequisites

1. **Node.js 18+** - [Download](https://nodejs.org/)
2. **npm 9+** or pnpm
3. **Git** - [Download](https://git-scm.com/)
4. **VS Code** (recommended) - [Download](https://code.visualstudio.com/)
5. **Supabase CLI** (optional) - `npm install -g supabase`

<6. **PostgreSQL Client** - `psql` or pgAdmin

### Initial Setup

```bash
# 1. Clone repository
git clone https://github.com/your-org/hsa-retouch.git
cd hsa-retouch

# 2. Install dependencies
npm install

# 3. Copy environment file
cp apps/admin/.env.local.example apps/admin/.env.local

# 4. Edit .env.local with your Supabase credentials
code apps/admin/.env.local

# Required variables:
# NEXT_PUBLIC_SUPABASE_URL=your-project-url
# NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# 5. Run database migrations
cd supabase
supabase db push
# OR manually:
psql -h YOUR_HOST -U postgres -d postgres -f migrations/20241209000001_notifications_schema.sql

# 6. Start development server
cd ../apps/admin
npm run dev
```

### VS Code Extensions (Recommended)

Install these extensions:
- **ESLint** - Code linting
- **Prettier** - Code formatting  
- **Tailwind CSS IntelliSense** - Tailwind autocomplete
- **GitLens** - Git history
- **Error Lens** - Inline error display
- **TypeScript** - Better TS support

### VS Code Settings

Add to `.vscode/settings.json`:
```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "typescript.tsdk": "node_modules/typescript/lib",
  "files.exclude": {
    "**/.next": true,
    "**/node_modules": true
  }
}
```

---

## Codebase Structure

### File Organization

```
apps/admin/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes
│   │   └── notifications/        # ← Notification API endpoints
│   │       ├── route.ts          # GET, POST /api/notifications
│   │       ├── [id]/route.ts     # PATCH, DELETE /api/notifications/[id]
│   │       ├── mark-all-read/    # POST bulk operation
│   │       ├── unread-count/     # GET badge count
│   │       └── preferences/      # GET/PATCH user preferences
│   │
│   ├── (auth)/                   # Auth pages
│   ├── (manager)/                # Manager pages
│   └── tickets/                  # Ticket pages
│
├── components/                   # React components
│   ├── ui/                       # shadcn/ui components
│   ├── layout/                   # Layout components
│   │   └── header.tsx            # ← NotificationBell integrated here
│   └── realtime/                 # Real-time components
│       ├── notification-bell.tsx # ← Bell icon with badge
│       └── notification-center.tsx # ← Dropdown panel
│
├── lib/                          # Utilities & helpers
│   ├── hooks/                    # Custom React hooks
│   │   ├── use-notifications.ts  # ← Main notification hook
│   │   └── use-notification-preferences.ts
│   ├── notifications.ts          # ← Helper functions & templates
│   ├── supabase.ts               # Supabase client
│   ├── realtime.ts               # Real-time manager
│   └── utils.ts                  # Utility functions
│
└── ...

supabase/
├── migrations/
│   └── 20241209000001_notifications_schema.sql # ← Database schema
└── functions/
    └── notifications/            # Edge function (optional)
```

### Key Files to Know

| File | Purpose | Edit Frequency |
|------|---------|----------------|
| `use-notifications.ts` | Main hook - real-time logic | ⭐⭐⭐ Often |
| `notifications.ts` | Helper utilities | ⭐⭐⭐ Often |
| `notification-center.tsx` | UI component | ⭐⭐ Sometimes |
| `notification-bell.tsx` | Bell button UI | ⭐ Rarely |
| `api/notifications/*.ts` | API endpoints | ⭐⭐ Sometimes |
| `20241209...schema.sql` | Database schema | ⭐ Rarely |

---

## Development Workflow

### 1. Creating a Feature Branch

```bash
# Always branch from main
git checkout main
git pull origin main

# Create feature branch
git checkout -b feature/notification-sound-toggle

# Or bug fix branch
git checkout -b fix/notification-badge-count
```

### 2. Making Changes

```bash
# Run dev server (auto-reloads on changes)
npm run dev

# Open browser
open http://localhost:3000

# Make your changes in VS Code
# Save files (auto-formats with Prettier)
```

### 3. Testing Changes

```bash
# Run linter
npm run lint

# Run type check
npm run type-check

# Run tests
npm test

# Test specific file
npm test notification-center
```

### 4. Committing Code

```bash
# Stage changes
git add .

# Commit with descriptive message
git commit -m "feat: add sound toggle to notification preferences"

# Commit message format:
# feat: new feature
# fix: bug fix
# docs: documentation
# style: formatting
# refactor: code restructuring
# test: adding tests
# chore: maintenance
```

### 5. Pushing & Pull Request

```bash
# Push to GitHub
git push origin feature/notification-sound-toggle

# Create PR on GitHub
# - Add description
# - Link related issues
# - Request reviewers
# - Wait for CI checks
```

---

## Coding Standards

### TypeScript Best Practices

**✅ DO:**
```typescript
// Use explicit types for function parameters
async function createNotification(params: CreateNotificationParams): Promise<string | null> {
  // ...
}

// Use interfaces for objects
interface Notification {
  id: string
  user_id: string
  type: NotificationType
  // ...
}

// Use type for unions
type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent'
```

**❌ DON'T:**
```typescript
// Don't use 'any'
function createNotification(params: any): any {
  // BAD
}

// Don't omit return types
async function createNotification(params) {
  // BAD - unclear return type
}
```

### React Hooks Best Practices

**✅ DO:**
```typescript
// Memoize expensive computations
const sortedNotifications = useMemo(() => 
  notifications.sort((a, b) => 
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  ),
  [notifications]
)

// Use useCallback for functions passed to children
const handleMarkAsRead = useCallback((id: string) => {
  markAsRead(id)
}, [markAsRead])

// Cleanup subscriptions
useEffect(() => {
  const subscription = supabase
    .channel('notifications')
    .subscribe()
  
  return () => subscription.unsubscribe()
}, [])
```

**❌ DON'T:**
```typescript
// Don't create functions in render
<NotificationItem onRead={() => markAsRead(notif.id)} /> // Creates new function every render

// Don't forget dependencies
useEffect(() => {
  fetchNotifications()
}, []) // Missing fetchNotifications dependency
```

### Component Structure

```typescript
'use client' // If using client-side features

import { useState, useEffect } from 'react' // React imports first
import { Button } from '@/components/ui/button' // UI components
import { useNotifications } from '@/lib/hooks/use-notifications' // Hooks
import { cn } from '@/lib/utils' // Utilities

// Types/Interfaces at top
interface NotificationItemProps {
  notification: Notification
  onRead: (id: string) => void
}

// Component
export function NotificationItem({ notification, onRead }: NotificationItemProps) {
  // 1. Hooks
  const [isHovered, setIsHovered] = useState(false)
  
  // 2. Derived state
  const isUnread = !notification.is_read
  
  // 3. Callbacks
  const handleClick = () => {
    onRead(notification.id)
  }
  
  // 4. Effects
  useEffect(() => {
    // ...
  }, [])
  
  // 5. Render
  return (
    <div onClick={handleClick}>
      {/* JSX */}
    </div>
  )
}
```

### Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Components | PascalCase | `NotificationBell` |
| Hooks | camelCase with 'use' | `useNotifications` |
| Functions | camelCase | `createNotification` |
| Constants | UPPER_SNAKE_CASE | `MAX_NOTIFICATIONS` |
| Types/Interfaces | PascalCase | `Notification`, `NotificationPriority` |
| Files | kebab-case | `notification-bell.tsx` |
| API Routes | kebab-case | `mark-all-read` |

---

## Testing Strategy

### Unit Tests

**File:** `__tests__/lib/notifications.test.ts`

```typescript
import { createNotification, NotificationTemplates } from '@/lib/notifications'

describe('createNotification', () => {
  it('should create notification with correct parameters', async () => {
    const notifId = await createNotification({
      userId: 'test-user-id',
      type: 'system',
      title: 'Test',
      content: 'Test content',
      priority: 'medium'
    })
    
    expect(notifId).toBeTruthy()
    expect(typeof notifId).toBe('string')
  })
  
  it('should return null on error', async () => {
    const notifId = await createNotification({
      userId: 'invalid-user',
      type: 'system',
      title: '',
      content: ''
    })
    
    expect(notifId).toBeNull()
  })
})

describe('NotificationTemplates', () => {
  it('should generate correct ticket created template', () => {
    const template = NotificationTemplates.ticketCreated('#123', 'Test Ticket')
    
    expect(template.type).toBe('ticket_created')
    expect(template.title).toContain('#123')
    expect(template.content).toContain('Test Ticket')
    expect(template.priority).toBe('medium')
  })
})
```

### Component Tests

**File:** `__tests__/components/notification-bell.test.tsx`

```typescript
import { render, screen, fireEvent } from '@testing-library/react'
import { NotificationBell } from '@/components/realtime/notification-bell'

// Mock the hooks
jest.mock('@/lib/hooks/use-notifications', () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 5,
    loading: false
  })
}))

describe('NotificationBell', () => {
  it('should render bell icon', () => {
    render(<NotificationBell />)
    expect(screen.getByRole('button')).toBeInTheDocument()
  })
  
  it('should show badge when unread count > 0', () => {
    render(<NotificationBell />)
    expect(screen.getByText('5')).toBeInTheDocument()
  })
  
  it('should open dropdown on click', () => {
    render(<NotificationBell />)
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByText('Notifications')).toBeInTheDocument()
  })
})
```

### API Tests

**File:** `__tests__/api/notifications/route.test.ts`

```typescript
import { GET, POST } from '@/app/api/notifications/route'

describe('GET /api/notifications', () => {
  it('should require authentication', async () => {
    const request = new Request('http://localhost:3000/api/notifications')
    const response = await GET(request)
    
    expect(response.status).toBe(401)
  })
  
  // More tests with mocked authentication...
})
```

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Run specific test file
npm test notification-bell

# Run in watch mode
npm test -- --watch

# Update snapshots
npm test -- -u
```

---

## Common Tasks

### Task 1: Add a New Notification Type

1. **Update Database Enum:**
```sql
-- Add to migrations file
ALTER TABLE template.notifications 
DROP CONSTRAINT notifications_type_check;

ALTER TABLE template.notifications 
ADD CONSTRAINT notifications_type_check 
CHECK (type IN (
  'ticket_created',
  'ticket_assigned',
  -- ... existing types
  'your_new_type' -- ← Add here
));
```

2. **Update TypeScript Type:**
```typescript
// In use-notifications.ts or notifications.ts
export type NotificationType = 
  | 'ticket_created'
  // ... existing types
  | 'your_new_type' // ← Add here
```

3. **Add Template:**
```typescript
//In notifications.ts
export const NotificationTemplates = {
  // ... existing templates
  yourNewType: (param1: string, param2: string) => ({
    type: 'your_new_type' as NotificationType,
    title: `Title with ${param1}`,
    content: `Content with ${param2}`,
    priority: 'medium' as NotificationPriority
  })
}
```

4. **Add Icon (Optional):**
```typescript
// In notification-center.tsx getNotificationIcon()
const icons = {
  // ... existing icons
  your_new_type: (
    <svg>...</svg>
  )
}
```

---

### Task 2: Add a New Notification Trigger

**Example: Notify when ticket priority changes**

```typescript
// Location: apps/admin/app/api/manager/tickets/[id]/change-priority/route.ts

import { createNotification, NotificationTemplates } from '@/lib/notifications'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  // 1. Existing priority change code
  const { priority_id } = await request.json()
  
  // Update ticket priority...
  const updatedTicket = await supabase
    .from('tickets')
    .update({ priority_id })
    .eq('id', params.id)
    .select()
    .single()
  
  // 2. Get priority details
  const { data: priority } = await supabase
    .from('ticket_priorities')
    .select('name')
    .eq('id', priority_id)
    .single()
  
  // 3. Send notification
  if (updatedTicket.assignee_id && priority) {
    await createNotification({
      userId: updatedTicket.assignee_id,
      ...NotificationTemplates.priorityChanged(
        updatedTicket.ticket_number,
        priority.name
      ),
      data: {
        ticket_id: updatedTicket.id,
        old_priority_id: updatedTicket.priority_id,
        new_priority_id: priority_id
      }
    })
  }
  
  return NextResponse.json({ ticket: updatedTicket })
}
```

---

### Task 3: Customize Notification Appearance

**Add custom styling for urgent notifications:**

```typescript
// In notification-center.tsx

<div
  className={cn(
    'p-3 border-b hover:bg-accent cursor-pointer',
    !notification.is_read && 'bg-blue-50 dark:bg-blue-950/20',
    notification.priority === 'urgent' && 'border-l-4 border-red-500' // ← Add this
  )}
>
```

---

## Debugging Guide

### Enable Debug Logging

```typescript
// Add to .env.local
NEXT_PUBLIC_DEBUG_NOTIFICATIONS=true

// In use-notifications.ts
const DEBUG = process.env.NEXT_PUBLIC_DEBUG_NOTIFICATIONS === 'true'

useEffect(() => {
  if (DEBUG) {
    console.log('[Notifications] Current state:', {
      count: notifications.length,
      unread: unreadCount,
      loading
    })
  }
}, [notifications, unreadCount, loading])
```

### Common Issues & Solutions

#### Issue: Notifications not showing

**Debug:**
```typescript
// In browser console
// 1. Check auth
const { data } = await supabase.auth.getUser()
console.log('User:', data.user?.id)

// 2. Check notifications exist
const { data: notifs } = await supabase
  .from('notifications')
  .select('*')
  .eq('user_id', 'your-user-id')
console.log('Notifications:', notifs)

// 3. Check real-time
console.log('Real-time channels:', supabase.getChannels())
```

#### Issue: Badge count wrong

**Debug:**
```sql
-- In database
SELECT COUNT(*) FROM template.notifications 
WHERE user_id = 'user-uuid' AND is_read = false;
```

---

## Deployment Process

### Development → Staging

```bash
# 1. Ensure all tests pass
npm test

# 2. Build application
npm run build

# 3. Push to staging branch
git push origin main:staging

# 4. Verify deployment
curl https://staging.yourdomain.com/api/notifications/unread-count
```

### Staging → Production

```bash
# 1. Create release branch
git checkout -b release/notification-v1.0

# 2. Update version in package.json
npm version patch # or minor/major

# 3. Create pull request to main
# - Include changelog
# - Get approval from 2+ reviewers

# 4. Merge and tag
git tag -a v1.0.0 -m "Notification system v1.0"
git push origin v1.0.0

# 5. Deploy via CI/CD (automatic)
```

---

## Resources & Contacts

### Documentation
- **This Guide** - `DEVELOPER_ONBOARDING.md`
- **Code Reference** - `CODE_REFERENCE.md`
- **API Docs** - `API_DOCUMENTATION.md` (to be created)
- **Deployment** - `DEPLOYMENT_GUIDE.md`

### External Resources
- [Next.js Docs](https://nextjs.org/docs)
- [Supabase Docs](https://supabase.com/docs)
- [React Docs](https://react.dev)
- [Tailwind Docs](https://tailwindcss.com/docs)

### Team Contacts
- **Tech Lead:** [Name] - [email]
- **Backend Lead:** [Name] - [email]
- **DevOps:** [Name] - [email]
- **QA:** [Name] - [email]

### Getting Help
1. Check documentation first
2. Search existing GitHub issues
3. Ask in Slack #dev-notifications
4. Create GitHub issue if needed

---

**Welcome to the team! Happy coding! 🚀**
