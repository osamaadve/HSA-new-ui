# Notification System Deployment Guide

**Version:** 1.0  
**Date:** December 9, 2025  
**For:** Backend/DevOps Team

---

## Overview

This guide provides step-by-step instructions for deploying and testing the notification system for the HSA Multi-Tenant Helpdesk System.

---

## Prerequisites

Before deployment, ensure:
- [x] Supabase instance is running
- [x] Database has `template` schema
- [x] Application is using Next.js 13+ with App Router
- [x] Real-time is enabled in Supabase project settings

---

## Part 1: Database Migration

### Step 1: Run the Migration

```bash
# Navigate to project root
cd c:\Users\osama\Downloads\Compressed\HSA-retouch\HSA-re

# Apply migration using Supabase CLI (if available)
supabase db push

# OR manually execute SQL file
psql -h YOUR_SUPABASE_HOST -U postgres -d postgres -f supabase/migrations/20241209000001_notifications_schema.sql
```

### Step 2: Verify Migration

```sql
-- Check notifications table exists
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'template' AND table_name = 'notifications';

-- Check RPC functions
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'template'
AND routine_name IN (
    'mark_notification_as_read',
    'mark_all_notifications_read',
    'get_unread_notification_count',
    'cleanup_old_notifications',
    'create_notification'
);

-- Check notification_preferences column
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'template' 
AND table_name = 'users' 
AND column_name = 'notification_preferences';
```

Expected results:
- 1 table: `notifications`
- 5 RPC functions
- 1 column: `notification_preferences` (jsonb)

---

## Part 2: Application Deployment

### Step 1: Verify File Structure

Ensure all files exist:

```
apps/admin/
├── app/api/notifications/
│   ├── route.ts
│   ├── [id]/route.ts
│   ├── mark-all-read/route.ts
│   ├── unread-count/route.ts
│   └── preferences/route.ts
├── lib/hooks/
│   ├── use-notifications.ts
│   └── use-notification-preferences.ts
├── components/
│   ├── realtime/
│   │   ├── notification-bell.tsx
│   │   └── notification-center.tsx
│   └── layout/header.tsx
supabase/migrations/
└── 20241209000001_notifications_schema.sql
```

### Step 2: Restart Development Server

```bash
# Stop current dev server (Ctrl+C)
# Start fresh
npm run dev
```

### Step 3: Clear Browser Cache

- Open DevTools (F12)
- Right-click refresh button → "Empty Cache and Hard Reload"
- OR: Settings → Clear browsing data → Cached images and files

---

## Part 3: API Testing

### Test 1: Get Notifications (Empty State)

```bash
# Expected: Empty array for new user
curl http://localhost:3000/api/notifications
```

**Expected Response:**
```json
{
  "data": [],
  "meta": {
    "total": 0,
    "limit": 50,
    "offset": 0
  }
}
```

### Test 2: Create Test Notification

```bash
curl -X POST http://localhost:3000/api/notifications \
  -H "Content-Type: application/json" \
  -d '{
    "type": "system",
    "title": "Test Notification",
    "content": "This is a test notification",
    "priority": "medium"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid-here",
    "title": "Test Notification",
    "is_read": false,
    ...
  }
}
```

### Test 3: Get Unread Count

```bash
curl http://localhost:3000/api/notifications/unread-count
```

**Expected Response:**
```json
{
  "count": 1
}
```

### Test 4: Mark as Read

```bash
# Replace {id} with notification ID from Test 2
curl -X PATCH http://localhost:3000/api/notifications/{id}
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Notification marked as read"
}
```

### Test 5: Get Preferences

```bash
curl http://localhost:3000/api/notifications/preferences
```

**Expected Response:**
```json
{
  "preferences": {
    "email": true,
    "in_app": true,
    "push": false,
    ...
  }
}
```

---

## Part 4: Browser Testing

### Test 1: Notification Bell Display

1. Open application: `http://localhost:3000`
2. Log in with any user account
3. **Verify:** Bell icon appears in header
4. **Verify:** No badge initially (new user)

### Test 2: Create Notification via API

```bash
# Run while logged in to see real-time update
curl -X POST http://localhost:3000/api/notifications \
  -H "Content-Type: application/json" \
  -d '{
    "type": "ticket_assigned",
    "title": "New Ticket Assigned",
    "content": "Ticket #123 has been assigned to you",
    "priority": "high",
    "data": {"ticket_id": "test-ticket-id"}
  }'
```

**Expected Behavior:**
- Badge appears on bell icon with count "1"
- Bell icon animates (pulse effect)
- Optional: Notification sound plays

### Test 3: Notification Dropdown

1. Click on bell icon
2. **Verify:** Dropdown appears with notification list
3. **Verify:** Unread notification has blue background
4. **Verify:** Notification shows title, content, priority badge, timestamp

### Test 4: Mark as Read

1. Click on a notification item
2. **Verify:** Blue background disappears (marked as read)
3. **Verify:** Badge count decreases
4. **Verify:** If notification has ticket_id, navigates to ticket

### Test 5: Mark All as Read

1. Create multiple notifications (repeat Test 2)
2. Click "Mark all read" button
3. **Verify:** All notifications lose blue background
4. **Verify:** Badge disappears from bell icon

### Test 6: Real-time Delivery

1. Open application in **two browser windows** (same user)
2. In Window 1: Keep notification dropdown closed
3. In Window 2: Create notification via API or UI
4. **Verify:** Window 1 badge updates without page refresh
5. **Verify:** Opening dropdown in Window 1 shows new notification

---

## Part 5: Integration Testing

### Test 1: Ticket Creation Notification

Once Phase 2 is deployed:

1. Log in as **Manager**
2. Create a new ticket
3. **Verify:** Team members receive "ticket_created" notification
4. **Verify:** Notification includes ticket number and title

### Test 2: Ticket Assignment Notification

1. Log in as **Manager**
2. Assign ticket to an agent
3. **Verify:** Agent receives "ticket_assigned" notification
4. **Verify:** Clicking notification navigates to ticket details

### Test 3: Message Notification

1. Log in as **Agent**
2. Send message on a ticket
3. **Verify:** Customer receives "message_received" notification
4. **Verify:** Manager does NOT receive notification (not in conversation)

---

## Part 6: Performance Testing

### Test 1: Load Test (50 Notifications)

```bash
# Create 50 notifications rapidly
for i in {1..50}; do
  curl -X POST http://localhost:3000/api/notifications \
    -H "Content-Type: application/json" \
    -d "{\"type\":\"system\",\"title\":\"Test $i\",\"content\":\"Notification $i\"}" &
done
wait
```

**Verify:**
- All notifications appear in list
- UI remains responsive
- Scroll works smoothly
- Badge shows correct count (50 or 99+)

### Test 2: Real-time Stress Test

1. Open 3 browser tabs (same user)
2. Create 20 notifications
3. **Verify:** All tabs update correctly
4. **Verify:** No duplicate notifications
5. **Verify:** WebSocket connection stable (check DevTools → Network → WS)

---

## Part 7: Mobile Testing

### Test 1: Responsive Design

1. Open DevTools → Toggle device toolbar
2. Select mobile device (iPhone, Android)
3. **Verify:** Bell icon visible and clickable
4. **Verify:** Dropdown fits screen width
5. **Verify:** Notification items readable
6. **Verify:** Scrolling works smoothly

---

## Troubleshooting

### Issue 1: Bell Icon Not Showing

**Solution:**
- Verify `NotificationBell` import in header.tsx
- Check browser console for errors
- Clear cache and hard reload

### Issue 2: No Notifications Received

**Solution:**
```sql
-- Check if user exists in template schema
SELECT id, email FROM template.users WHERE auth_user_id = 'YOUR_AUTH_USER_ID';

-- If not found, check schema context
SELECT current_schema();
```

### Issue 3: Real-time Not Working

**Solution:**
- Check Supabase real-time is enabled
- Verify WebSocket connection in DevTools
- Check `ALTER PUBLICATION supabase_realtime ADD TABLE template.notifications;` ran

### Issue 4: Import Errors

**Solution:**
- One remaining lint error in preferences route (line 57)
- Change `createClient()` to `await createSupabaseServerClient()`

---

## Rollback Procedure

If issues occur, rollback in reverse order:

### Step 1: Remove from Header
```tsx
// In header.tsx, replace NotificationBell with:
<Button variant="ghost" size="icon">
  <Bell className="h-5 w-5" />
</Button>
```

### Step 2: Delete API Routes
```bash
rm -rf apps/admin/app/api/notifications
```

### Step 3: Rollback Database

```sql
-- Drop RPC functions
DROP FUNCTION IF EXISTS template.create_notification;
DROP FUNCTION IF EXISTS template.cleanup_old_notifications;
DROP FUNCTION IF EXISTS template.get_unread_notification_count;
DROP FUNCTION IF EXISTS template.mark_all_notifications_read;
DROP FUNCTION IF EXISTS template.mark_notification_as_read;

-- Drop table
DROP TABLE IF EXISTS template.notifications;

-- Remove column
ALTER TABLE template.users DROP COLUMN IF EXISTS notification_preferences;
```

---

## Post-Deployment Checklist

- [ ] Database migration executed successfully
- [ ] All 5 RPC functions exist
- [ ] API endpoints return expected responses
- [ ] Bell icon appears in header
- [ ] Notifications display in dropdown
- [ ] Mark as read functionality works
- [ ] Real-time updates working
- [ ] Mobile responsive
- [ ] Performance acceptable (< 2s for 50 notifications)
- [ ] No console errors
- [ ] Lint error on line 57 of preferences route fixed (optional)

---

## Next Phase: Notification Triggers

Once this phase is verified, proceed to Phase 2 deployment:
- Ticket creation triggers
- Assignment triggers
- Status change triggers
- Message triggers

See `NOTIFICATION_TRIGGERS_GUIDE.md` for details.
