# Notification System Implementation Plan

## Goal Description

Implement a comprehensive, production-grade notification system for the HSA Multi-Tenant Helpdesk System. The system will support real-time notifications for various events (ticket creation, assignment, status changes, messages, SLA warnings) with in-app, email, and webhook integrations (Slack/Discord).

**Background Context:**
- Existing notification component (`notification-center.tsx`) exists but lacks backend integration
- Supabase edge function for notifications exists but needs database table
- No API endpoints for notification management currently exist
- Notification settings specification exists in backend specs

**What This Change Accomplishes:**
- Full end-to-end notification system with real-time delivery
- Notification preferences management for users
- Integration with all key ticket lifecycle events
- Modern UI with notification bell, dropdown, and preferences page

---

## User Review Required

> [!IMPORTANT]
> **Database Schema Changes**
> This implementation will create new tables in the template schema that will be cloned to all tenant schemas:
> - `notifications` table for storing user notifications
> - Adds `notification_preferences` JSONB column to `users` table
> 
> These changes are non-breaking and additive only.

> [!WARNING]
> **Real-time Performance**
> The notification system will add real-time subscriptions for all users. For tenants with many concurrent users (>100), this may impact Supabase real-time connections quota.

---

## Proposed Changes

### Database Layer

#### [NEW] [20241209000001_notifications_schema.sql](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/supabase/migrations/20241209000001_notifications_schema.sql)

Creates the notifications infrastructure in the template schema:

- **`notifications` table**: Stores in-app notifications
  - `id` (UUID), `user_id` (UUID), `type`, `title`, `content`, `priority`
  - `is_read` (BOOLEAN), `data` (JSONB), `created_at`
  - Indexes on `user_id`, `is_read`, `created_at` for performance
  - Real-time enabled for instant delivery

- **`users` table update**: Add `notification_preferences` JSONB column
  - Stores per-user preferences for notification channels
  - Default: all channels enabled

- **RPC Functions**:
  - `mark_notification_as_read(notification_id UUID)`: Mark single notification as read
  - `mark_all_notifications_read(p_user_id UUID)`: Bulk mark as read
  - `get_unread_notification_count(p_user_id UUID)`: Fast unread count query
  - `cleanup_old_notifications()`: Remove notifications older than retention period

---

### Backend API Layer

#### [NEW] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/notifications/route.ts)

**Endpoints**: `GET` and `POST /api/notifications`

- **GET**: Lists notifications for current user
  - Query params: `limit`, `offset`, `unread_only`
  - Returns paginated list with total count
  - Uses tenant-scoped query

- **POST**: Creates a test notification (for testing purposes)
  - Body: `{ type, title, content, priority }`
  - Returns created notification

---

#### [NEW] [[id]](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/notifications/[id])

**Sub-routes**:
- `PATCH /api/notifications/[id]`: Mark notification as read
- `DELETE /api/notifications/[id]`: Delete single notification

---

#### [NEW] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/notifications/mark-all-read/route.ts)

**Endpoint**: `POST /api/notifications/mark-all-read`

Marks all notifications as read for the current user.

---

#### [NEW] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/notifications/unread-count/route.ts)

**Endpoint**: `GET /api/notifications/unread-count`

Returns count of unread notifications for real-time badge updates.

---

#### [NEW] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/notifications/preferences/route.ts)

**Endpoints**: `GET` and `PATCH /api/notifications/preferences`

- **GET**: Returns user's notification preferences
- **PATCH**: Updates preferences
  - Body: `{ email, in_app, push, sms }` per event type

---

### Frontend Hooks Layer

#### [NEW] [use-notifications.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/lib/hooks/use-notifications.ts)

Custom hook for notification management:
- Fetches notifications from API
- Subscribes to real-time notifications via Supabase
- Provides `markAsRead`, `markAllAsRead`, `deleteNotification` functions
- Returns `notifications`, `unreadCount`, `loading`, `error`

---

#### [NEW] [use-notification-preferences.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/lib/hooks/use-notification-preferences.ts)

Hook for managing notification preferences:
- Fetches current preferences
- Updates preferences with optimistic updates
- Returns `preferences`, `updatePreferences`, `loading`

---

### UI Components Layer

#### [MODIFY] [notification-center.tsx](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/components/realtime/notification-center.tsx)

Update existing component to use new hooks and APIs:
- Replace mock API calls with real `useNotifications` hook
- Implement proper error handling and loading states  
- Add proper navigation links for notifications
- Improve accessibility (ARIA labels, keyboard navigation)
- Add empty state illustration

---

#### [NEW] [notification-bell.tsx](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/components/realtime/notification-bell.tsx)

Standalone notification bell component:
- Real-time unread count badge
- Animated bell icon on new notifications
- Opens NotificationCenter dropdown
- Click outside to close

---

#### [NEW] [notification-preferences-form.tsx](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/components/notifications/notification-preferences-form.tsx)

Preferences form component:
- Toggles for each notification channel (email, in_app, push, sms)
- Per-event type configuration
- Save/cancel buttons
- Uses `useNotificationPreferences` hook

---

#### [MODIFY] [header.tsx](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/components/layout/header.tsx)

Replace static notification bell button with `NotificationBell` component:
- Remove lines 102-104 (current static bell button)
- Add `<NotificationBell />` component

---

### Integration Points

#### [MODIFY] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/tickets/route.ts)

Add notification trigger on ticket creation:
- After successful ticket creation, call Supabase edge function
- Send `ticket_created` notification to team members

---

#### [MODIFY] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/tickets/[id]/assign/route.ts)

Add notification trigger on assignment:
- After successful assignment, send `ticket_assigned` notification to assignee

---

#### [MODIFY] [route.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/app/api/tickets/[id]/status/route.ts)

Add notification trigger on status change:
- Send `ticket_updated` notification to relevant users

---

### Utility Functions

#### [NEW] [notifications.ts](file:///c:/Users/osama/Downloads/Compressed/HSA-retouch/HSA-re/apps/admin/lib/notifications.ts)

Helper functions for notification operations:
- `sendNotification(type, recipients, data)`: Call Supabase edge function
- `getNotificationIcon(type)`: Returns appropriate icon for notification type
- `getNotificationColor(priority)`: Returns color for priority level
- `formatNotificationTime(date)`: Friendly time formatting

---

## Verification Plan

### Automated Tests

**Database Tests**:
```bash
# Test notifications table creation
psql -d postgres -c "SELECT * FROM template.notifications LIMIT 1;"

# Test RPC functions
psql -d postgres -c "SELECT get_unread_notification_count('user-uuid-here');"
```

**API Endpoint Tests**:
```bash
# Run Next.js in development mode
npm run dev

# Test GET notifications endpoint
curl http://localhost:3000/api/notifications

# Test POST mark-all-read endpoint
curl -X POST http://localhost:3000/api/notifications/mark-all-read
```

### Browser Tests

Using the browser_subagent tool, perform the following tests:

1. **Notification Bell Test**:
   - Navigate to any admin page
   - Verify notification bell appears in header
   - Create a new ticket (triggers notification)
   - Verify unread count badge appears
   - Click bell to open dropdown
   - Verify notification appears in list

2. **Mark as Read Test**:
   - Click on a notification item
   - Verify it's marked as read (visual change)
   - Verify unread count decreases

3. **Real-time Test**:
   - Open admin panel in two browser windows
   - In window 1, create a ticket and assign to logged-in user
   - In window 2, verify notification appears without refresh

4. **Preferences Test**:
   - Navigate to profile/preferences page
   - Toggle notification preferences
   - Save changes
   - Create a notification event
   - Verify notification respects preferences

### Manual Verification

**User Acceptance Tests**:

1. **As a Support Agent**:
   - Log in as support agent
   - Have a manager assign a ticket to you
   - Verify you receive a notification
   - Click notification to navigate to ticket
   - Mark notification as read

2. **As a Support Manager**:
   - Log in as manager
   - Create a new ticket
   - Verify team members receive notification
   - Change ticket priority
   - Verify assignee receives update notification

3. **As a Customer**:
   - Log in as customer
   - Submit a new ticket
   - Verify confirmation notification
   - Agent sends a message
   - Verify message notification appears

**Performance Verification**:
- Open browser dev tools → Network tab
- Monitor WebSocket connections for real-time
- Verify notifications are delivered within 1-2 seconds
- Check that page doesn't slow down with 50+ notifications

**Mobile Responsive Test**:
- Open on mobile device/responsive mode
- Verify notification bell is accessible
- Verify dropdown fits on small screens
- Test mark all as read on mobile

---

## Implementation Priority

### Phase 1: Critical Foundation (Day 1-2)
- ✅ Database schema migration
- ✅ Core API endpoints (list, mark read, unread count)
- ✅ `useNotifications` hook
- ✅ Update `NotificationCenter` component
- ✅ Add to header

**Deliverable**: Basic notification system operational

### Phase 2: Real-time & Integration (Day 3)
- ✅ Real-time subscriptions in hook
- ✅ Integration with ticket creation
- ✅ Integration with ticket assignment
- ✅ Integration with status changes

**Deliverable**: Live notifications for key events

### Phase 3: Preferences & Polish (Day 4)
- ✅ Notification preferences API
- ✅ Preferences UI component
- ✅ Browser notification support
- ✅ Notification sounds
- ✅ UI polish and animations

**Deliverable**: Full-featured notification system

### Phase 4: Testing & Documentation (Day 5)
- ✅ All verification tests
- ✅ Documentation
- ✅ Walkthrough creation
- ✅ User guide updates

**Deliverable**: Production-ready system
