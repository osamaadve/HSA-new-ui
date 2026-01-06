# Notification System Architecture

## Overview

The HSA Notification System delivers real-time notifications to users when ticket events occur. It is designed to work within the multi-tenant architecture where each tenant has isolated data in their own database schema.

## Architecture Principles

### 1. Multi-Tenant Isolation

Each tenant's notifications are stored in their schema's `notifications` table:

```
tenant_<name>.notifications
├── id (UUID, Primary Key)
├── user_id (UUID, FK to users)
├── type (VARCHAR - ticket_created, message_received, etc.)
├── title (VARCHAR)
├── content (TEXT)
├── priority (VARCHAR - low, medium, high, urgent)
├── is_read (BOOLEAN)
├── data (JSONB - ticket_id, etc.)
└── created_at (TIMESTAMP)
```

### 2. Real-Time Delivery via Broadcast

Since Supabase Realtime's `postgres_changes` doesn't work with RPC/dynamic SQL (which is required for multi-tenant schema access), we use **Supabase Broadcast**:

```
┌─────────────────────────────────────────────────────────────────┐
│                     WHY BROADCAST?                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  postgres_changes subscription listens to WAL (Write-Ahead Log) │
│  BUT RPC functions with EXECUTE INSERT bypass WAL capture        │
│                                                                  │
│  Solution: Broadcast is programmatic - server sends event        │
│  directly to connected clients via Supabase infrastructure       │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 3. Polling as Fallback

When WebSocket connection is unavailable, the system falls back to API polling:

```typescript
// Only poll when broadcast is NOT connected
if (!realtimeConnected) {
  pollIntervalRef.current = setInterval(() => {
    fetchNotifications(true);
    fetchUnreadCount();
  }, pollInterval); // Default: 30 seconds
}
```

## System Components

### Server-Side

| Component           | Path                                                   | Purpose                                 |
| ------------------- | ------------------------------------------------------ | --------------------------------------- |
| Notification Helper | `lib/notifications.ts`                                 | Creates notifications + sends broadcast |
| RPC Functions       | `supabase/migrations/*_notification_rpc_functions.sql` | Database operations                     |
| API Routes          | `app/api/notifications/*`                              | CRUD endpoints                          |

### Client-Side

| Component         | Path                                                  | Purpose                             |
| ----------------- | ----------------------------------------------------- | ----------------------------------- |
| Notification Hook | `lib/hooks/use-notifications.ts`                      | State management + polling fallback |
| Realtime Hook     | `lib/hooks/use-notification-realtime.ts`              | Broadcast listener                  |
| Toast Provider    | `components/realtime/notification-toast-provider.tsx` | Toast display                       |

## Data Flow

### Creating a Notification (Server)

```mermaid
sequenceDiagram
    participant API as API Route
    participant Helper as notifications.ts
    participant RPC as Supabase RPC
    participant DB as Tenant DB
    participant Broadcast as Supabase Broadcast
    participant Client as User Client

    API->>Helper: createNotification(params)
    Helper->>RPC: create_notification_by_schema_user()
    RPC->>DB: INSERT INTO tenant.notifications
    DB-->>RPC: notification_id
    RPC-->>Helper: notification_id
    Helper->>Broadcast: channel.send(INSERT event)
    Broadcast-->>Client: WebSocket Message
    Client->>Client: Show Toast
```

### Receiving Notifications (Client)

```mermaid
sequenceDiagram
    participant App as React App
    participant Hook as useNotifications
    participant Realtime as useNotificationRealtime
    participant Supabase as Supabase Client
    participant Provider as ToastProvider

    App->>Hook: Initialize
    Hook->>Realtime: Subscribe to broadcast
    Realtime->>Supabase: channel(notifications:{userId})
    Supabase-->>Realtime: SUBSCRIBED

    Note over Hook: Broadcast connected, polling disabled

    Supabase-->>Realtime: Broadcast INSERT event
    Realtime->>Hook: onInsert callback
    Hook->>Provider: Dispatch newNotification event
    Provider->>Provider: Show Toast
```

## Broadcast Channel Naming

Each user subscribes to their personal broadcast channel:

```
Channel: notifications:{user_id}

Example: notifications:355b9b4b-c8fb-4072-bfb5-d5f3bb1a81f4
```

This ensures:

- ✅ User only receives their own notifications
- ✅ No tenant isolation concerns (user ID is globally unique)
- ✅ Simple subscription management

## Event Types

| Event  | Payload                  | Description                              |
| ------ | ------------------------ | ---------------------------------------- |
| INSERT | Full notification object | New notification created                 |
| UPDATE | Full notification object | Notification updated (e.g., marked read) |
| DELETE | { id: string }           | Notification deleted                     |

## Error Handling

### Broadcast Failure

If broadcast fails, the notification is still created in the database:

```typescript
try {
  await channel.send({
    type: "broadcast",
    event: "INSERT",
    payload: notification,
  });
} catch (broadcastError) {
  console.error("Error broadcasting notification:", broadcastError);
  // Notification still exists in DB - client will receive via polling fallback
}
```

### Connection Failure

When WebSocket disconnects:

1. `isConnected` state becomes `false`
2. Polling fallback activates (30s interval)
3. When reconnected, polling stops automatically

## Security Considerations

1. **User-Specific Channels**: Each user can only subscribe to their own channel
2. **RPC Security**: `create_notification_by_schema_user` runs as `SECURITY DEFINER`
3. **Row-Level Security**: Notifications table has RLS policies ensuring users only see their own notifications

## Notification Types

| Type                    | When Triggered           | Priority |
| ----------------------- | ------------------------ | -------- |
| `ticket_created`        | New ticket created       | medium   |
| `ticket_assigned`       | Ticket assigned to agent | high     |
| `ticket_status_changed` | Status updated           | medium   |
| `message_received`      | New message on ticket    | medium   |
| `priority_changed`      | Priority changed         | varies   |
| `sla_breach`            | SLA deadline passed      | urgent   |
| `sla_warning`           | SLA deadline approaching | high     |

## Performance Considerations

1. **No Continuous Polling**: Polling only runs when broadcast disconnected
2. **Debounced Fetches**: Silent fetches don't trigger loading states
3. **Channel Cleanup**: Broadcast channels are cleaned up on unmount
4. **Efficient Queries**: Notifications ordered by creation date, limited to 50 by default
