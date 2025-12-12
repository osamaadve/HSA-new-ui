# Notification System Documentation

This folder contains comprehensive documentation for the HSA Notification System.

## Contents

| Document                                 | Description                                        |
| ---------------------------------------- | -------------------------------------------------- |
| [ARCHITECTURE.md](./ARCHITECTURE.md)     | System architecture and design decisions           |
| [IMPLEMENTATION.md](./IMPLEMENTATION.md) | Detailed implementation guide with code references |
| [API_REFERENCE.md](./API_REFERENCE.md)   | API endpoints and usage examples                   |

## Quick Overview

The notification system provides **real-time notifications** for ticket events using:

- **Supabase Broadcast** for instant WebSocket delivery
- **RPC Functions** for database operations across tenant schemas
- **Polling Fallback** when WebSocket is disconnected

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    NOTIFICATION FLOW                         │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  [Event Trigger] ──→ [API Route] ──→ [createNotification()]│
│                                            │                 │
│                                   ┌────────┴────────┐       │
│                                   │                 │       │
│                              RPC INSERT       Broadcast      │
│                            (DB storage)     (WebSocket)      │
│                                   │                 │       │
│                                   ↓                 ↓       │
│                            tenant.notifications   Client     │
│                               table            receives     │
│                                              INSERT event    │
│                                                    │        │
│                                              Toast appears!  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Key Design Decisions

1. **Broadcast over postgres_changes**: Supabase Realtime's `postgres_changes` doesn't work with RPC/dynamic SQL, so we use Broadcast.
2. **Polling as Fallback Only**: No unnecessary API calls when broadcast is connected.
3. **Multi-tenant Architecture**: Each user receives notifications on their personal channel `notifications:{userId}`.
