# Notification System - Developer Code Reference

**Author:** Development Team  
**Date:** December 9, 2025  
**Purpose:** Detailed code reference for developers working on the notification system

---

## Table of Contents

1. [Database Layer](#database-layer)
2. [API Routes](#api-routes)
3. [React Hooks](#react-hooks)
4. [UI Components](#ui-components)
5. [Utility Functions](#utility-functions)
6. [Type Definitions](#type-definitions)
7. [Code Examples](#code-examples)

---

## Database Layer

### Migration File: `20241209000001_notifications_schema.sql`

#### Table: `template.notifications`

**Purpose:** Stores all in-app notifications for users

**Schema:**
```sql
CREATE TABLE template.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'ticket_created',
        'ticket_assigned',
        'ticket_updated',
        'ticket_status_changed',
        'message_received',
        'sla_breach',
        'sla_warning',
        'team_assignment',
        'priority_changed',
        'system'
    )),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    is_read BOOLEAN DEFAULT false NOT NULL,
    data JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);
```

**Indexes:**
- `idx_template_notifications_user_id` - Fast user lookup
- `idx_template_notifications_is_read` - Unread notifications query
- `idx_template_notifications_created_at` - Chronological ordering
- `idx_template_notifications_type` - Filter by event type
- `idx_template_notifications_priority` - Filter by priority
- `idx_template_notifications_user_unread` - Composite for unread count

**Real-time:** Enabled via `ALTER PUBLICATION supabase_realtime ADD TABLE template.notifications`

---

#### Column: `users.notification_preferences`

**Purpose:** Stores per-user notification channel preferences

**Type:** JSONB

**Default Structure:**
```json
{
    "email": true,
    "in_app": true,
    "push": false,
    "sms": false,
    "events": {
        "ticket_created": {
            "email": true,
            "in_app": true,
            "push": false,
            "sms": false
        },
        "ticket_assigned": {
            "email": true,
            "in_app": true,
            "push": false,
            "sms": false
        },
        ...
    }
}
```

---

#### RPC Function: `create_notification`

**Purpose:** Creates a new notification for a user

**Signature:**
```sql
CREATE OR REPLACE FUNCTION template.create_notification(
    p_user_id UUID,
    p_type VARCHAR(50),
    p_title VARCHAR(255),
    p_content TEXT,
    p_priority VARCHAR(20) DEFAULT 'medium',
    p_data JSONB DEFAULT '{}'
)
RETURNS UUID
```

**Returns:** UUID of created notification

**Example:**
```sql
SELECT template.create_notification(
    'user-uuid-here',
    'ticket_assigned',
    'New Ticket Assigned',
    'You have been assigned ticket #123',
    'high',
    '{"ticket_id": "ticket-uuid", "ticket_number": "123"}'::jsonb
);
```

**Usage in Code:**
```typescript
const { data: notificationId } = await supabase
    .schema('template')
    .rpc('create_notification', {
        p_user_id: userId,
        p_type: 'ticket_assigned',
        p_title: 'New Ticket Assigned',
        p_content: 'You have been assigned ticket #123',
        p_priority: 'high',
        p_data: { ticket_id: ticketId }
    })
```

---

#### RPC Function: `mark_notification_as_read`

**Purpose:** Marks a single notification as read

**Signature:**
```sql
CREATE OR REPLACE FUNCTION template.mark_notification_as_read(
    p_notification_id UUID
)
RETURNS BOOLEAN
```

**Returns:** `true` if notification was marked, `false` if already read or not found

**Example:**
```sql
SELECT template.mark_notification_as_read('notification-uuid-here');
```

**Usage in Code:**
```typescript
const { data: success } = await supabase
    .schema('template')
    .rpc('mark_notification_as_read', {
        p_notification_id: notificationId
    })
```

---

#### RPC Function: `mark_all_notifications_read`

**Purpose:** Marks all unread notifications as read for a user

**Signature:**
```sql
CREATE OR REPLACE FUNCTION template.mark_all_notifications_read(
    p_user_id UUID
)
RETURNS INTEGER
```

**Returns:** Number of notifications marked as read

**Example:**
```sql
SELECT template.mark_all_notifications_read('user-uuid-here');
-- Returns: 5 (if 5 notifications were marked)
```

**Usage in Code:**
```typescript
const { data: count } = await supabase
    .schema('template')
    .rpc('mark_all_notifications_read', {
        p_user_id: userId
    })
console.log(`Marked ${count} notifications as read`)
```

---

#### RPC Function: `get_unread_notification_count`

**Purpose:** Fast count of unread notifications for a user

**Signature:**
```sql
CREATE OR REPLACE FUNCTION template.get_unread_notification_count(
    p_user_id UUID
)
RETURNS INTEGER
```

**Returns:** Count of unread notifications (0 if none)

**Performance:** Optimized with index, typically < 10ms

**Example:**
```sql
SELECT template.get_unread_notification_count('user-uuid-here');
-- Returns: 3
```

**Usage in Code:**
```typescript
const { data: count } = await supabase
    .schema('template')
    .rpc('get_unread_notification_count', {
        p_user_id: userId
    })
```

---

#### RPC Function: `cleanup_old_notifications`

**Purpose:** Delete old read notifications (for scheduled cleanup job)

**Signature:**
```sql
CREATE OR REPLACE FUNCTION template.cleanup_old_notifications(
    p_retention_days INTEGER DEFAULT 30
)
RETURNS INTEGER
```

**Returns:** Number of notifications deleted

**Schedule:** Run daily via cron job

**Example:**
```sql
-- Delete notifications older than 30 days
SELECT template.cleanup_old_notifications(30);
-- Returns: 127 (deleted count)

-- Delete notifications older than 90 days
SELECT template.cleanup_old_notifications(90);
```

**Cron Job Setup:**
```javascript
// Vercel Cron (vercel.json)
{
  "crons": [{
    "path": "/api/cron/cleanup-notifications",
    "schedule": "0 2 * * *" // 2 AM daily
  }]
}

// API Route: /api/cron/cleanup-notifications/route.ts
export async function GET() {
  const supabase = createSupabaseAdminClient()
  const { data: count } = await supabase
    .schema('template')
    .rpc('cleanup_old_notifications', { p_retention_days: 30 })
  
  return NextResponse.json({ deleted: count })
}
```

---

## API Routes

### Route: `GET /api/notifications`

**Purpose:** List notifications for current user with pagination

**File:** `apps/admin/app/api/notifications/route.ts`

**Authentication:** Required (via Supabase session)

**Query Parameters:**
- `limit` (number, default: 50) - Max notifications to return
- `offset` (number, default: 0) - Pagination offset
- `unread_only` (boolean, default: false) - Only return unread

**Response:**
```typescript
{
  data: Notification[],
  meta: {
    total: number,
    limit: number,
    offset: number
  }
}
```

**Examples:**
```bash
# Get first 50 notifications
GET /api/notifications

# Get next 50 notifications
GET /api/notifications?offset=50

# Get only unread
GET /api/notifications?unread_only=true

# Get 10 at a time
GET /api/notifications?limit=10&offset=0
```

**Code Flow:**
1. Authenticate user via `supabase.auth.getUser()`
2. Get user from template schema by auth_user_id
3. Query notifications table with filters
4. Return paginated results with total count

**Error Responses:**
- `401` - Unauthorized (no session)
- `404` - User not found in tenant schema
- `500` - Database error

---

### Route: `POST /api/notifications`

**Purpose:** Create test notification (development/testing only)

**File:** `apps/admin/app/api/notifications/route.ts`

**Authentication:** Required

**Request Body:**
```typescript
{
  type?: NotificationType // default: 'system'
  title?: string // default: 'Test Notification'
  content?: string // default: 'This is a test notification'
  priority?: NotificationPriority // default: 'medium'
  data?: object // default: {}
}
```

**Response:**
```typescript
{
  success: true,
  data: Notification
}
```

**Example:**
```bash
curl -X POST http://localhost:3000/api/notifications \
  -H "Content-Type: application/json" \
  -d '{
    "type": "ticket_assigned",
    "title": "Test Assignment",
    "content": "This is a test",
    "priority": "high",
    "data": {"ticket_id": "test-123"}
  }'
```

**Code Flow:**
1. Authenticate user
2. Get user from template schema
3. Call `create_notification` RPC function
4. Fetch and return created notification

**Production Note:** Consider removing or protecting this endpoint in production

---

### Route: `PATCH /api/notifications/[id]`

**Purpose:** Mark notification as read

**File:** `apps/admin/app/api/notifications/[id]/route.ts`

**Authentication:** Required

**Path Parameters:**
- `id` - Notification UUID

**Response:**
```typescript
{
  success: true,
  message: "Notification marked as read"
}
```

**Example:**
```bash
curl -X PATCH http://localhost:3000/api/notifications/abc-123-uuid
```

**Code Flow:**
1. Authenticate user
2. Call `mark_notification_as_read` RPC function
3. Return success/failure

**Error Responses:**
- `401` - Unauthorized
- `404` - Notification not found or already read
- `500` - Database error

---

### Route: `DELETE /api/notifications/[id]`

**Purpose:** Delete a notification

**File:** `apps/admin/app/api/notifications/[id]/route.ts`

**Authentication:** Required

**Path Parameters:**
- `id` - Notification UUID

**Response:**
```typescript
{
  success: true,
  message: "Notification deleted"
}
```

**Security:** Only notification owner can delete (verified via user_id match)

**Example:**
```bash
curl -X DELETE http://localhost:3000/api/notifications/abc-123-uuid
```

**Code Flow:**
1. Authenticate user
2. Get user from template schema
3. Delete notification WHERE id = ? AND user_id = ?
4. Return success

---

### Route: `POST /api/notifications/mark-all-read`

**Purpose:** Mark all notifications as read for current user

**File:** `apps/admin/app/api/notifications/mark-all-read/route.ts`

**Authentication:** Required

**Response:**
```typescript
{
  success: true,
  updated_count: number,
  message: "Marked N notifications as read"
}
```

**Example:**
```bash
curl -X POST http://localhost:3000/api/notifications/mark-all-read
```

**Code Flow:**
1. Authenticate user
2. Get user from template schema
3. Call `mark_all_notifications_read` RPC function
4. Return count of updated notifications

---

### Route: `GET /api/notifications/unread-count`

**Purpose:** Get unread notification count for badge

**File:** `apps/admin/app/api/notifications/unread-count/route.ts`

**Authentication:** Required

**Response:**
```typescript
{
  count: number
}
```

**Performance:** Very fast (uses indexed query and RPC function)

**Example:**
```bash
curl http://localhost:3000/api/notifications/unread-count
# Response: {"count": 5}
```

**Usage Pattern:** Called by frontend every time user loads a page to update badge

---

### Route: `GET /api/notifications/preferences`

**Purpose:** Get user's notification preferences

**File:** `apps/admin/app/api/notifications/preferences/route.ts`

**Authentication:** Required

**Response:**
```typescript
{
  preferences: {
    email: boolean,
    in_app: boolean,
    push: boolean,
    sms: boolean,
    events: {
      [eventType: string]: {
        email: boolean,
        in_app: boolean,
        push: boolean,
        sms: boolean
      }
    }
  }
}
```

**Example:**
```bash
curl http://localhost:3000/api/notifications/preferences
```

---

### Route: `PATCH /api/notifications/preferences`

**Purpose:** Update user's notification preferences

**File:** `apps/admin/app/api/notifications/preferences/route.ts`

**Authentication:** Required

**Request Body:**
```typescript
{
  preferences: {
    email?: boolean,
    in_app?: boolean,
    push?: boolean,
    sms?: boolean,
    events?: {
      [eventType]?: {
        email?: boolean,
        ...
      }
    }
  }
}
```

**Merge Strategy:** Partial update - only provided fields are updated

**Response:**
```typescript
{
  success: true,
  preferences: object, // Updated preferences
  message: "Notification preferences updated"
}
```

**Example:**
```bash
curl -X PATCH http://localhost:3000/api/notifications/preferences \
  -H "Content-Type: application/json" \
  -d '{
    "preferences": {
      "email": false,
      "events": {
        "ticket_created": {
          "in_app": true,
          "email": false
        }
      }
    }
  }'
```

---

## React Hooks

### Hook: `useNotifications`

**Purpose:** Comprehensive notification management with real-time

**File:** `apps/admin/lib/hooks/use-notifications.ts`

**Signature:**
```typescript
function useNotifications(options?: {
  limit?: number
  unreadOnly?: boolean
  autoRefresh?: boolean
}): {
  notifications: Notification[]
  unreadCount: number
  loading: boolean
  error: string | null
  markAsRead: (id: string) => Promise<boolean>
  markAllAsRead: () => Promise<boolean>
  deleteNotification: (id: string) => Promise<boolean>
  refresh: () => void
}
```

**Parameters:**
- `limit` (default: 50) - Max notifications to fetch
- `unreadOnly` (default: false) - Only fetch unread
- `autoRefresh` (default: true) - Enable real-time subscriptions

**Return Values:**

**`notifications`** - Array of notification objects
```typescript
type Notification = {
  id: string
  user_id: string
  type: NotificationType
  title: string
  content: string
  priority: NotificationPriority
  is_read: boolean
  data: Record<string, any>
  created_at: string
}
```

**`unreadCount`** - Number of unread notifications (for badge)

**`loading`** - True during initial fetch

**`error`** - Error message if fetch failed, null otherwise

**`markAsRead(id)`** - Mark single notification as read
- Returns: Promise<boolean> - true if successful
- Side effects: Optimistic UI update, decrements unreadCount

**`markAllAsRead()`** - Mark all notifications as read
- Returns: Promise<boolean> - true if successful
- Side effects: All notifications updated, unreadCount = 0

**`deleteNotification(id)`** - Delete notification
- Returns: Promise<boolean> - true if successful
- Side effects: Notification removed from list

**`refresh()`** - Manually refresh notifications from API

**Usage Example:**
```typescript
function NotificationPage() {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead
  } = useNotifications({ limit: 20 })

  if (loading) return <Spinner />
  if (error) return <Error message={error} />

  return (
    <div>
      <h1>Notifications ({unreadCount} unread)</h1>
      <button onClick={markAllAsRead}>Mark All Read</button>
      {notifications.map(notif => (
        <NotificationItem
          key={notif.id}
          notification={notif}
          onRead={() => markAsRead(notif.id)}
        />
      ))}
    </div>
  )
}
```

**Real-time Behavior:**
- Automatically subscribes to notification insert/update/delete events
- New notifications prepended to list
- Updates reflected instantly without refetch
- Badge count auto-updates
- Plays sound for high/urgent priority
- Shows browser notification if permitted

**Internal Implementation:**

1. **Initial Fetch:**
```typescript
useEffect(() => {
  const response = await fetch(`/api/notifications?limit=${limit}`)
  const data = await response.json()
  setNotifications(data.data)
}, [limit])
```

2. **Real-time Subscription:**
```typescript
useRealtimeSubscription('notifications', (payload) => {
  if (payload.eventType === 'INSERT') {
    setNotifications(prev => [payload.new, ...prev])
    setUnreadCount(prev => prev + 1)
  }
  // ... UPDATE and DELETE handlers
})
```

3. **Optimistic Updates:**
```typescript
const markAsRead = async (id) => {
  // Optimistic: Update UI immediately
  setNotifications(prev => 
    prev.map(n => n.id === id ? {...n, is_read: true} : n)
  )
  setUnreadCount(prev => prev - 1)
  
  // Then make API call
  await fetch(`/api/notifications/${id}`, { method: 'PATCH' })
}
```

---

### Hook: `useNotificationPreferences`

**Purpose:** Manage user notification preferences

**File:** `apps/admin/lib/hooks/use-notification-preferences.ts`

**Signature:**
```typescript
function useNotificationPreferences(): {
  preferences: NotificationPreferences | null
  loading: boolean
  error: string | null
  saving: boolean
  updatePreferences: (prefs: Partial<NotificationPreferences>) => Promise<boolean>
  refresh: () => void
}
```

**Return Values:**

**`preferences`** - Current preferences object or null if loading

**`loading`** - True during initial fetch

**`error`** - Error message or null

**`saving`** - True while update request in progress

**`updatePreferences(prefs)`** - Update preferences (partial update)
- Returns: Promise<boolean> - true if successful
- Merges with existing preferences

**`refresh()`** - Manually refetch preferences

**Usage Example:**
```typescript
function PreferencesForm() {
  const {
    preferences,
    loading,
    updatePreferences,
    saving
  } = useNotificationPreferences()

  if (loading) return <Spinner />

  const toggleEmail = async () => {
    await updatePreferences({
      email: !preferences?.email
    })
  }

  return (
    <div>
      <Switch
        checked={preferences?.email}
        onChange={toggleEmail}
        disabled={saving}
      />
      <label>Email Notifications</label>
    </div>
  )
}
```

---

## UI Components

### Component: `NotificationBell`

**Purpose:** Bell icon button with real-time unread badge

**File:** `apps/admin/components/realtime/notification-bell.tsx`

**Props:** None

**State:**
- `isOpen` - Dropdown open/closed state

**Behavior:**
- Shows bell icon
- Displays badge with unread count (hidden if 0)
- Badge shows "99+" if count > 99
- Bell animates (pulse) when new notifications arrive
- Opens NotificationCenter dropdown on click
- Click outside to close dropdown

**Usage:**
```tsx
import { NotificationBell } from '@/components/realtime/notification-bell'

<AppHeader>
  <ThemeToggle />
  <NotificationBell />
  <UserMenu />
</AppHeader>
```

**Styling:**
- Bell icon: `h-5 w-5`
- Badge: Absolute positioned top-right, red background
- Pulse animation on new notifications

**Internal Structure:**
```tsx
<div className="relative">
  <Button onClick={toggle}>
    <Bell className={unreadCount > 0 ? 'animate-pulse' : ''} />
    {unreadCount > 0 && (
      <Badge className="absolute -top-1 -right-1">
        {unreadCount > 99 ? '99+' : unreadCount}
      </Badge>
    )}
  </Button>
  
  {isOpen && (
    <>
      <div onClick={close} /> {/* Backdrop */}
      <NotificationCenter onClose={close} />
    </>
  )}
</div>
```

---

### Component: `NotificationCenter`

**Purpose:** Dropdown panel showing notification list

**File:** `apps/admin/components/realtime/notification-center.tsx`

**Props:**
```typescript
{
  onClose?: () => void
}
```

**State:** Managed by `useNotifications()` hook

**Features:**
- Scrollable list (max height 500px)
- "Mark all read" button (shown if unread > 0)
- Close button (X icon)
- Empty state with icon
- Loading state with spinner
- Error state with message

**Notification Item Display:**
- Icon based on type
- Priority colored badge
- Title (truncated if long)
- Content (2 line clamp)
- Relative timestamp
- Unread indicator (blue dot + blue background)

**Click Behavior:**
- Marks notification as read
- Navigates to related page (if `data.ticket_id` exists)
- Calls `onClose()` callback

**Usage:**
```tsx
<NotificationCenter onClose={() => setIsOpen(false)} />
```

**Accessibility:**
- ARIA labels on buttons
- Keyboard navigable
- Screen reader friendly

---

## Utility Functions

### File: `apps/admin/lib/notifications.ts`

#### Function: `createNotification`

**Purpose:** Create single notification

**Signature:**
```typescript
async function createNotification(params: {
  userId: string
  type: NotificationType
  title: string
  content: string
  priority?: NotificationPriority
  data?: Record<string, any>
}): Promise<string | null>
```

**Returns:** Notification ID on success, null on error

**Example:**
```typescript
import { createNotification } from '@/lib/notifications'

const notifId = await createNotification({
  userId: 'user-uuid',
  type: 'ticket_assigned',
  title: 'New Ticket Assigned',
  content: 'Ticket #123 assigned to you',
  priority: 'high',
  data: { ticket_id: 'ticket-uuid', ticket_number: '123' }
})

if (notifId) {
  console.log('Notification created:', notifId)
}
```

---

#### Function: `createBatchNotifications`

**Purpose:** Create notifications for multiple users

**Signature:**
```typescript
async function createBatchNotifications(params: {
  userIds: string[]
  type: NotificationType
  title: string
  content: string
  priority?: NotificationPriority
  data?: Record<string, any>
}): Promise<number>
```

**Returns:** Count of successfully created notifications

**Example:**
```typescript
import { createBatchNotifications, getTeamMemberIds } from '@/lib/notifications'

// Notify all team members
const teamIds = await getTeamMemberIds('team-uuid')
const count = await createBatchNotifications({
  userIds: teamIds,
  type: 'ticket_created',
  title: 'New Ticket #456',
  content: 'New support ticket requires attention',
  priority: 'medium',
  data: { ticket_id: 'ticket-uuid' }
})

console.log(`Notified ${count} team members`)
```

---

#### Function: `getTeamMemberIds`

**Purpose:** Get all active agent/manager IDs in a team

**Signature:**
```typescript
async function getTeamMemberIds(teamId: string): Promise<string[]>
```

**Returns:** Array of user IDs

**Filters:**
- `team_id` = provided ID
- `is_active` = true
- `role` IN ('support_agent', 'support_manager')

**Example:**
```typescript
const memberIds = await getTeamMemberIds('team-uuid')
// Returns: ['user1-uuid', 'user2-uuid', 'user3-uuid']
```

---

#### Object: `NotificationTemplates`

**Purpose:** Pre-built message templates for common events

**Properties:**
```typescript
const NotificationTemplates = {
  ticketCreated(ticketNumber, title) // → {type, title, content, priority}
  ticketAssigned(ticketNumber, title)
  ticketStatusChanged(ticketNumber, oldStatus, newStatus)
  messageReceived(ticketNumber, senderName)
  priorityChanged(ticketNumber, newPriority)
  slaBreach(ticketNumber, hoursOverdue)
  slaWarning(ticketNumber, minutesRemaining)
}
```

**Usage Examples:**

```typescript
// Ticket created notification
const notification = NotificationTemplates.ticketCreated('#123', 'Login Issue')
// Returns:
// {
//   type: 'ticket_created',
//   title: 'New Ticket: #123',
//   content: 'A new ticket "Login Issue" has been created and needs attention',
//   priority: 'medium'
// }

// Use with createNotification
await createNotification({
  userId: agentId,
  ...NotificationTemplates.ticketAssigned('#123', 'Login Issue'),
  data: { ticket_id: ticketId }
})

// Use with batch
await createBatchNotifications({
  userIds: teamIds,
  ...NotificationTemplates.ticketCreated('#123', 'Login Issue'),
  data: { ticket_id: ticketId }
})
```

---

## Type Definitions

### Core Types

```typescript
// Notification event types
type NotificationType = 
  | 'ticket_created'
  | 'ticket_assigned'
  | 'ticket_updated'
  | 'ticket_status_changed'
  | 'message_received'
  | 'sla_breach'
  | 'sla_warning'
  | 'team_assignment'
  | 'priority_changed'
  | 'system'

// Priority levels
type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent'

// Full notification object
interface Notification {
  id: string
  user_id: string
  type: NotificationType
  title: string
  content: string
  priority: NotificationPriority
  is_read: boolean
  data: Record<string, any>
  created_at: string
}

// User preferences structure
interface NotificationPreferences {
  email: boolean
  in_app: boolean
  push: boolean
  sms: boolean
  events: {
    [key in NotificationType]?: {
      email: boolean
      in_app: boolean
      push: boolean
      sms: boolean
    }
  }
}

// API response types
interface NotificationListResponse {
  data: Notification[]
  meta: {
    total: number
    limit: number
    offset: number
  }
}

interface NotificationCreateResponse {
  success: boolean
  data: Notification
}
```

---

## Code Examples

### Example 1: Add Notification to Ticket Creation

**Location:** `apps/admin/app/api/tickets/route.ts`

```typescript
import { createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'

export async function POST(request: NextRequest) {
  // ... existing ticket creation code ...
  
  const createdTicket = await supabase
    .from('tickets')
    .insert(ticketData)
    .select()
    .single()
  
  // Add notification trigger
  if (createdTicket && createdTicket.team_id) {
    const teamMemberIds = await getTeamMemberIds(createdTicket.team_id)
    
    await createBatchNotifications({
      userIds: teamMemberIds,
      ...NotificationTemplates.ticketCreated(
        createdTicket.ticket_number,
        createdTicket.subject
      ),
      data: {
        ticket_id: createdTicket.id,
        ticket_number: createdTicket.ticket_number
      }
    })
  }
  
  return NextResponse.json({ ticket: createdTicket })
}
```

---

### Example 2: Custom Hook with Notifications

```typescript
import { useNotifications } from '@/lib/hooks/use-notifications'
import { useCallback } from 'react'

function useTicketNotifications() {
  const { notifications } = useNotifications()
  
  // Filter to only ticket-related notifications
  const ticketNotifications = useMemo(() => 
    notifications.filter(n => 
      n.type.startsWith('ticket_') && 
      n.data?.ticket_id
    ),
    [notifications]
  )
  
  // Group by ticket
  const notificationsByTicket = useMemo(() => {
    const grouped = new Map()
    ticketNotifications.forEach(notif => {
      const ticketId = notif.data.ticket_id
      if (!grouped.has(ticketId)) {
        grouped.set(ticketId, [])
      }
      grouped.get(ticketId).push(notif)
    })
    return grouped
  }, [ticketNotifications])
  
  return {
    ticketNotifications,
    notificationsByTicket,
    hasNotificationsForTicket: (ticketId: string) => 
      notificationsByTicket.has(ticketId)
  }
}
```

---

### Example 3: Notification Preference Panel

```typescript
import { useNotificationPreferences } from '@/lib/hooks/use-notification-preferences'

function NotificationPreferencesPanel() {
  const { preferences, updatePreferences, saving } = useNotificationPreferences()
  
  const channels = ['email', 'in_app', 'push', 'sms'] as const
  
  const updateChannel = async (channel: string, enabled: boolean) => {
    await updatePreferences({
      [channel]: enabled
    })
  }
  
  const updateEventChannel = async (
    eventType: string,
    channel: string,
    enabled: boolean
  ) => {
    await updatePreferences({
      events: {
        ...preferences?.events,
        [eventType]: {
          ...preferences?.events?.[eventType],
          [channel]: enabled
        }
      }
    })
  }
  
  return (
    <div>
      <h2>Global Preferences</h2>
      {channels.map(channel => (
        <Switch
          key={channel}
          checked={preferences?.[channel]}
          onChange={(checked) => updateChannel(channel, checked)}
          disabled={saving}
          label={channel}
        />
      ))}
      
      <h2>Per-Event Preferences</h2>
      {Object.entries(preferences?.events || {}).map(([eventType, eventPrefs]) => (
        <div key={eventType}>
          <h3>{eventType}</h3>
          {channels.map(channel => (
            <Switch
              key={`${eventType}-${channel}`}
              checked={eventPrefs[channel]}
              onChange={(checked) => updateEventChannel(eventType, channel, checked)}
              disabled={saving}
              label={channel}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
```

---

## Performance Considerations

### Database Queries
- All queries use indexes
- Unread count uses efficient RPC function (< 10ms)
- Pagination prevents large result sets
- JSONB columns indexed with GIN

### Real-time
- Filtered subscriptions (only user's notifications)
- Automatic reconnection on disconnect
- Optimistic UI updates (no wait for server response)

### Frontend
- React.memo() on notification items
- Virtual scrolling for large lists (optional enhancement)
- Debounced mark-as-read calls
- Lazy loading notification content

---

## Security Considerations

### Authentication
- All API routes require valid Supabase session
- User verified before any database operation
- RPC functions use SECURITY DEFINER (run as database owner)

### Authorization
- Users can only see their own notifications
- Deletion restricted to notification owner
- Team member lookup respects tenant isolation

### Data Validation
- Notification type validated with CHECK constraint
- Priority validated with CHECK constraint
- User ID validated with foreign key
- JSONB data not validated (intentionally flexible)

---

## Troubleshooting

### Issue: Notifications not appearing

**Debug Steps:**
```typescript
// 1. Check user ID
const { data: { user } } = await supabase.auth.getUser()
console.log('Auth user:', user.id)

const { data: schemaUser } = await supabase
  .schema('template')
  .from('users')
  .select('id')
  .eq('auth_user_id', user.id)
  .single()
console.log('Schema user:', schemaUser?.id)

// 2. Check notifications exist
const { data: notifs } = await supabase
  .schema('template')
  .from('notifications')
  .select('*')
  .eq('user_id', schemaUser.id)
console.log('Notifications:', notifs)

// 3. Check real-time subscription
console.log('Real-time status:', realtime.isConnected)
```

---

### Issue: Real-time not working

**Checklist:**
- [ ] Supabase real-time enabled in project settings
- [ ] `ALTER PUBLICATION` command executed
- [ ] WebSocket connection established (check DevTools → Network → WS)
- [ ] Filter correct: `user_id=eq.${userId}`
- [ ] User ID is template schema user ID, not auth ID

---

## Further Reading

- [Supabase Real-time Documentation](https://supabase.com/docs/guides/realtime)
- [Next.js API Routes](https://nextjs.org/docs/app/building-your-application/routing/route-handlers)
- [React Hooks Best Practices](https://react.dev/reference/react)
- [PostgreSQL JSONB](https://www.postgresql.org/docs/current/datatype-json.html)

---

**Last Updated:** December 9, 2025  
**Maintained By:** Development Team
