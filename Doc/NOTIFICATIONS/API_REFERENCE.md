# Notification API Reference

This document provides a complete API reference for the HSA Notification System.

## REST API Endpoints

### Base URL

All notification endpoints are under `/api/notifications/`

---

## GET /api/notifications

Fetches a list of notifications for the current user.

### Query Parameters

| Parameter     | Type    | Default | Description                               |
| ------------- | ------- | ------- | ----------------------------------------- |
| `limit`       | number  | 50      | Maximum number of notifications to return |
| `unread_only` | boolean | false   | If true, only return unread notifications |
| `offset`      | number  | 0       | Pagination offset                         |

### Response

```json
{
  "data": [
    {
      "id": "uuid-string",
      "user_id": "uuid-string",
      "type": "message_received",
      "title": "رسالة جديدة على التذكرة TKT-000024",
      "content": "أرسل محمد رسالة جديدة",
      "priority": "medium",
      "is_read": false,
      "data": {
        "ticket_id": "uuid-string"
      },
      "created_at": "2024-12-12T20:26:42.000Z",
      "read_at": null
    }
  ],
  "total": 42
}
```

### Example

```typescript
const response = await fetch("/api/notifications?limit=10&unread_only=true");
const { data: notifications, total } = await response.json();
```

---

## GET /api/notifications/unread-count

Returns the count of unread notifications.

### Response

```json
{
  "count": 5
}
```

### Example

```typescript
const response = await fetch("/api/notifications/unread-count");
const { count } = await response.json();
```

---

## PATCH /api/notifications/:id

Marks a single notification as read.

### Path Parameters

| Parameter | Type | Description     |
| --------- | ---- | --------------- |
| `id`      | UUID | Notification ID |

### Response

```json
{
  "success": true,
  "data": {
    "id": "uuid-string",
    "is_read": true,
    "read_at": "2024-12-12T20:30:00.000Z"
  }
}
```

### Example

```typescript
const response = await fetch(`/api/notifications/${notificationId}`, {
  method: "PATCH",
});
```

---

## POST /api/notifications/mark-all-read

Marks all unread notifications as read.

### Response

```json
{
  "success": true,
  "count": 5
}
```

### Example

```typescript
const response = await fetch("/api/notifications/mark-all-read", {
  method: "POST",
});
```

---

## TypeScript Interfaces

### Notification Type

```typescript
interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  content: string;
  priority: "low" | "medium" | "high" | "urgent";
  is_read: boolean;
  data: {
    ticket_id?: string;
    [key: string]: any;
  };
  created_at: string;
  read_at: string | null;
}

type NotificationType =
  | "ticket_created"
  | "ticket_assigned"
  | "ticket_updated"
  | "ticket_status_changed"
  | "message_received"
  | "sla_breach"
  | "sla_warning"
  | "team_assignment"
  | "priority_changed"
  | "system";
```

### CreateNotificationParams

```typescript
interface CreateNotificationParams {
  tenantId: string; // Tenant UUID
  userId: string; // Schema user ID (from tenant's users table)
  type: NotificationType;
  title: string;
  content: string;
  priority?: "low" | "medium" | "high" | "urgent"; // Default: 'medium'
  data?: Record<string, any>; // Custom data (e.g., ticket_id)
}
```

---

## Server-Side Functions

### createNotification

Creates a notification and sends real-time broadcast.

**Source**: `lib/notifications.ts`

```typescript
import { createNotification } from "@/lib/notifications";

const notificationId = await createNotification({
  tenantId: context.tenantId,
  userId: targetUserId,
  type: "message_received",
  title: "رسالة جديدة على التذكرة TKT-000024",
  content: "أرسل محمد رسالة جديدة",
  priority: "medium",
  data: { ticket_id: ticketId },
});
```

### createBatchNotifications

Creates notifications for multiple users at once.

```typescript
import {
  createBatchNotifications,
  getTeamMemberIds,
} from "@/lib/notifications";

const teamMemberIds = await getTeamMemberIds(context.tenantId, teamId);
const successCount = await createBatchNotifications({
  tenantId: context.tenantId,
  userIds: teamMemberIds,
  type: "ticket_created",
  title: "تذكرة جديدة",
  content: "تم إنشاء تذكرة جديدة",
  data: { ticket_id: ticketId },
});
```

### getTeamMemberIds

Gets team member IDs for batch notifications.

```typescript
import { getTeamMemberIds } from "@/lib/notifications";

const memberIds = await getTeamMemberIds(context.tenantId, teamId);
// Returns: ['uuid-1', 'uuid-2', ...]
```

---

## Client-Side Hooks

### useNotifications

Main hook for notification functionality.

```typescript
import { useNotifications } from "@/lib/hooks/use-notifications";

function MyComponent() {
  const {
    notifications, // Notification[]
    unreadCount, // number
    loading, // boolean
    error, // string | null
    realtimeConnected, // boolean
    markAsRead, // (id: string) => Promise<void>
    markAllAsRead, // () => Promise<void>
    refresh, // () => Promise<void>
  } = useNotifications({
    limit: 50, // Optional: default 50
    unreadOnly: false, // Optional: default false
    pollInterval: 30000, // Optional: fallback poll interval in ms
  });

  // ...
}
```

### useNotificationRealtime

Low-level hook for broadcast subscription (used internally by useNotifications).

```typescript
import { useNotificationRealtime } from "@/lib/hooks/use-notification-realtime";

const { isConnected } = useNotificationRealtime({
  onInsert: (notification) => console.log("New:", notification),
  onUpdate: (notification) => console.log("Updated:", notification),
  onDelete: (id) => console.log("Deleted:", id),
  enabled: true,
});
```

---

## Broadcast Events

### Channel Format

```
notifications:{user_id}
```

### Event Types

| Event    | Payload                  | When                     |
| -------- | ------------------------ | ------------------------ |
| `INSERT` | Full notification object | New notification created |
| `UPDATE` | Full notification object | Notification updated     |
| `DELETE` | `{ id: string }`         | Notification deleted     |

### Manual Subscription (Advanced)

```typescript
import { createSupabaseClient } from "@/lib/supabase";

const supabase = createSupabaseClient();
const channel = supabase.channel(`notifications:${userId}`);

channel.on("broadcast", { event: "INSERT" }, (payload) => {
  console.log("New notification:", payload.payload);
});

channel.subscribe();
```

---

## Notification Templates

Pre-built templates for common notification types.

```typescript
import { NotificationTemplates } from "@/lib/notifications";

// Ticket Created
NotificationTemplates.ticketCreated("TKT-000024", "مشكلة في الدخول");
// Returns: { type: 'ticket_created', title: 'تذكرة جديدة: TKT-000024', ... }

// Message Received
NotificationTemplates.messageReceived("TKT-000024", "محمد أحمد");
// Returns: { type: 'message_received', title: 'رسالة جديدة على التذكرة TKT-000024', ... }

// Ticket Assigned
NotificationTemplates.ticketAssigned("TKT-000024", "مشكلة في الدخول");

// Status Changed
NotificationTemplates.ticketStatusChanged(
  "TKT-000024",
  "مفتوحة",
  "قيد المعالجة"
);

// SLA Breach
NotificationTemplates.slaBreach("TKT-000024", 2); // 2 hours overdue

// SLA Warning
NotificationTemplates.slaWarning("TKT-000024", 30); // 30 minutes remaining
```

---

## Error Codes

| Code | Description                           |
| ---- | ------------------------------------- |
| 401  | Not authenticated                     |
| 403  | Not authorized to access notification |
| 404  | Notification not found                |
| 500  | Server error                          |

---

## Rate Limits

| Endpoint                              | Limit              |
| ------------------------------------- | ------------------ |
| GET /api/notifications                | 60 requests/minute |
| POST /api/notifications/mark-all-read | 10 requests/minute |
| Broadcast subscription                | No limit           |
