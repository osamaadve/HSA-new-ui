# Notification System Implementation Guide

This document provides detailed implementation references for the HSA Notification System.

## Database Schema

### Notifications Table

Located in each tenant schema: `tenant_<name>.notifications`

**Source**: [20241209000001_notifications_schema.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241209000001_notifications_schema.sql)

```sql
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    data JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    read_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_is_read ON notifications(is_read) WHERE is_read = FALSE;
```

### RPC Functions

**Source**: [20241212000002_notification_rpc_functions.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241212000002_notification_rpc_functions.sql)

#### create_notification_by_schema_user

Creates a notification for a user in any tenant schema.

```sql
CREATE OR REPLACE FUNCTION public.create_notification_by_schema_user(
    p_tenant_id UUID,
    p_schema_user_id UUID,
    p_type VARCHAR(50),
    p_title VARCHAR(255),
    p_content TEXT,
    p_priority VARCHAR(20) DEFAULT 'medium',
    p_data JSONB DEFAULT '{}'
) RETURNS UUID
```

## Server-Side Implementation

### Notification Helper Functions

**Source**: [lib/notifications.ts](file:///d:/Projects/Web/HSA/apps/admin/lib/notifications.ts)

#### createNotification

Creates a notification and broadcasts it to the user:

```typescript
export async function createNotification(
  params: CreateNotificationParams
): Promise<string | null> {
  const supabase = createSupabaseAdminClient();

  // 1. Create via RPC (stores in database)
  const { data: notificationId, error } = await supabase.rpc(
    "create_notification_by_schema_user",
    {
      p_tenant_id: params.tenantId,
      p_schema_user_id: params.userId,
      p_type: params.type,
      p_title: params.title,
      p_content: params.content,
      p_priority: params.priority || "medium",
      p_data: params.data || {},
    }
  );

  // 2. Broadcast to user's channel (real-time delivery)
  if (notificationId) {
    const notification = {
      id: notificationId,
      user_id: params.userId,
      type: params.type,
      title: params.title,
      content: params.content,
      priority: params.priority || "medium",
      data: params.data || {},
      is_read: false,
      created_at: new Date().toISOString(),
    };

    const channelName = `notifications:${params.userId}`;
    const channel = supabase.channel(channelName);

    await channel.send({
      type: "broadcast",
      event: "INSERT",
      payload: notification,
    });

    await supabase.removeChannel(channel);
  }

  return notificationId;
}
```

#### createBatchNotifications

Creates notifications for multiple users:

```typescript
export async function createBatchNotifications(
  params: Omit<CreateNotificationParams, "userId"> & { userIds: string[] }
): Promise<number> {
  const promises = params.userIds.map((userId) =>
    createNotification({ ...params, userId })
  );
  const results = await Promise.allSettled(promises);
  return results.filter((r) => r.status === "fulfilled" && r.value !== null)
    .length;
}
```

#### NotificationTemplates

Pre-defined notification templates:

```typescript
export const NotificationTemplates = {
  ticketCreated: (ticketNumber: string, ticketTitle: string) => ({
    type: "ticket_created",
    title: `تذكرة جديدة: ${ticketNumber}`,
    content: `تم إنشاء تذكرة جديدة "${ticketTitle}" وتحتاج إلى متابعة`,
    priority: "medium",
  }),

  messageReceived: (ticketNumber: string, senderName: string) => ({
    type: "message_received",
    title: `رسالة جديدة على التذكرة ${ticketNumber}`,
    content: `أرسل ${senderName} رسالة جديدة`,
    priority: "medium",
  }),

  // ... more templates
};
```

### Usage in API Routes

**Example**: [app/api/agent/tickets/[id]/respond/route.ts](file:///d:/Projects/Web/HSA/apps/admin/app/api/agent/tickets/%5Bid%5D/respond/route.ts)

```typescript
import { createNotification, NotificationTemplates } from "@/lib/notifications";

// After agent sends a message, notify the customer
await createNotification({
  tenantId: context.tenantId,
  userId: ticket.requester_id, // Customer's schema user ID
  ...NotificationTemplates.messageReceived(ticket.ticket_number, agentName),
  data: { ticket_id: ticket.id },
});
```

## Client-Side Implementation

### useNotifications Hook

**Source**: [lib/hooks/use-notifications.ts](file:///d:/Projects/Web/HSA/apps/admin/lib/hooks/use-notifications.ts)

Main hook for notification state management:

```typescript
export function useNotifications(options: UseNotificationsOptions = {}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Subscribe to broadcast for real-time updates
  const { isConnected: realtimeConnected } = useNotificationRealtime({
    onInsert: (notification) => {
      // Add to state
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);

      // Play sound & show toast
      playNotificationSound(notification.priority);
      dispatchNewNotificationEvent(notification);
    },
  });

  // Fallback polling - ONLY when broadcast is disconnected
  useEffect(() => {
    if (!realtimeConnected) {
      pollIntervalRef.current = setInterval(() => {
        fetchNotifications(true);
        fetchUnreadCount();
      }, pollInterval);
    }
    // Cleanup on unmount or when broadcast connects
    return () => clearInterval(pollIntervalRef.current);
  }, [realtimeConnected]);

  return {
    notifications,
    unreadCount,
    loading,
    realtimeConnected,
    markAsRead,
    markAllAsRead,
    refresh,
  };
}
```

### useNotificationRealtime Hook

**Source**: [lib/hooks/use-notification-realtime.ts](file:///d:/Projects/Web/HSA/apps/admin/lib/hooks/use-notification-realtime.ts)

Handles Supabase Broadcast subscription:

```typescript
export function useNotificationRealtime(
  options: UseNotificationRealtimeOptions = {}
) {
  const { onInsert, onUpdate, onDelete, enabled = true } = options;
  const { user } = useAuth();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!user || !enabled) return;

    const supabase = createSupabaseClient();
    const channelName = `notifications:${user.id}`;
    const channel = supabase.channel(channelName);

    // Listen for INSERT events
    channel.on("broadcast", { event: "INSERT" }, (payload) => {
      if (payload.payload) {
        onInsertRef.current?.(payload.payload as RealtimeNotification);
      }
    });

    // Subscribe and track connection
    channel.subscribe((status) => {
      setIsConnected(status === "SUBSCRIBED");
    });

    return () => {
      supabase.removeChannel(channel);
      setIsConnected(false);
    };
  }, [user, enabled]);

  return { isConnected };
}
```

### NotificationToastProvider

**Source**: [components/realtime/notification-toast-provider.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/realtime/notification-toast-provider.tsx)

Listens for notification events and shows toasts:

```typescript
export function NotificationToastProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const lastNotificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;

    const handleNewNotification = (event: CustomEvent<SimpleNotification>) => {
      const notification = event.detail;

      // Deduplicate: only show if different from last shown
      if (
        notification.id !== lastNotificationIdRef.current &&
        !notification.is_read
      ) {
        lastNotificationIdRef.current = notification.id;
        showNotificationToast(notification, router, user.role);
      }
    };

    window.addEventListener(
      "newNotification",
      handleNewNotification as EventListener
    );
    return () =>
      window.removeEventListener(
        "newNotification",
        handleNewNotification as EventListener
      );
  }, [user, router]);

  return <>{children}</>;
}
```

## UI Components

### Notification Bell

**Source**: [components/notifications/notification-bell.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/notifications/notification-bell.tsx)

```typescript
export function NotificationBell() {
  const { unreadCount, notifications, markAsRead, realtimeConnected } =
    useNotifications();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <Badge className="absolute -top-1 -right-1">{unreadCount}</Badge>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {notifications.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            onRead={() => markAsRead(notification.id)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

## Migration Files Reference

| Migration                                                                                                                                              | Purpose                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| [20241209000001_notifications_schema.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241209000001_notifications_schema.sql)                     | Template schema notification table        |
| [20241212000001_notifications_existing_tenants.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241212000001_notifications_existing_tenants.sql) | Add notifications to existing tenants     |
| [20241212000002_notification_rpc_functions.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241212000002_notification_rpc_functions.sql)         | RPC functions for notification operations |
| [20241212000004_notification_helpers.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241212000004_notification_helpers.sql)                     | Helper functions for notifications        |
| [20241212000005_sla_cron_job.sql](file:///d:/Projects/Web/HSA/supabase/migrations/20241212000005_sla_cron_job.sql)                                     | SLA monitoring notifications              |

## Event Flow Summary

```
1. Event occurs (e.g., agent sends message)
   ↓
2. API route calls createNotification()
   ↓
3. RPC inserts notification into tenant schema
   ↓
4. Server broadcasts to notifications:{userId}
   ↓
5. Client receives broadcast via WebSocket
   ↓
6. useNotifications updates state + dispatches event
   ↓
7. NotificationToastProvider shows toast
   ↓
8. User sees instant notification! 🎉
```
