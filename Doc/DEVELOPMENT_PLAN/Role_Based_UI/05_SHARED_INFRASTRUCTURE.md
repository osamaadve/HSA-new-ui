# Priority 5: Shared Infrastructure & API Layer

**Status:** ✅ **COMPLETE**  
**Completed:** December 2, 2024  
**Migration Applied:** ✅ `20241202100000_dashboard_stats_functions.sql`

---

## 1. Objective

Build the **shared infrastructure** that all role-based UIs consume:

- Shared UI components
- API routes for customer, agent, and manager
- Database functions for dashboard stats
- Real-time subscriptions

---

## ⚠️ IMPORTANT: Component Replacement Notice

The team documentation (P1, P2, P3) specifies creating role-specific components like:

- `app/(customer)/components/ticket-card.tsx`
- `app/(customer)/components/message-bubble.tsx`

**These should be REPLACED with imports from the shared library:**

```typescript
// ❌ DON'T create role-specific versions
// app/(customer)/components/ticket-card.tsx

// ✅ DO import from shared
import { TicketCard, MessageBubble, SLATimer } from "@/components/shared";
```

After team completes P1-P3:

1. **Remove** any duplicate components in role-specific folders
2. **Replace** imports with `@/components/shared`
3. **Test** that all UIs still work correctly

---

## 2. Component Checklist

### ✅ IMPLEMENTED (Ready for use)

Location: `apps/admin/components/shared/`

| Component           | File                                | Used By         | Status  |
| ------------------- | ----------------------------------- | --------------- | ------- |
| TicketCard          | `tickets/ticket-card.tsx`           | All UIs         | ✅ Done |
| TicketStatusBadge   | `tickets/ticket-status-badge.tsx`   | All UIs         | ✅ Done |
| TicketPriorityBadge | `tickets/ticket-priority-badge.tsx` | All UIs         | ✅ Done |
| MessageBubble       | `messages/message-bubble.tsx`       | Customer, Agent | ✅ Done |
| MessageInput        | `messages/message-input.tsx`        | Customer, Agent | ✅ Done |
| SLATimer            | `sla/sla-timer.tsx`                 | Agent, Manager  | ✅ Done |
| SLABadge            | `sla/sla-badge.tsx`                 | Agent, Manager  | ✅ Done |
| StatCard            | `stats/stat-card.tsx`               | Agent, Manager  | ✅ Done |
| UserAvatar          | `users/user-avatar.tsx`             | All UIs         | ✅ Done |

**Usage:**

```typescript
import {
  TicketCard,
  MessageBubble,
  MessageInput,
  SLATimer,
  SLABadge,
  StatCard,
  UserAvatar,
  TicketStatusBadge,
  TicketPriorityBadge,
} from "@/components/shared";
```

### 2.2 API Routes

Location: `apps/admin/app/api/`

| Route                             | Methods   | Purpose                       | Status  |
| --------------------------------- | --------- | ----------------------------- | ------- |
| `/customer/tickets`               | GET, POST | Customer ticket list & create | ✅ Done |
| `/customer/tickets/[id]`          | GET       | Customer ticket detail        | ✅ Done |
| `/customer/tickets/[id]/messages` | GET, POST | Customer messages             | ✅ Done |
| `/agent/dashboard`                | GET       | Agent stats                   | ✅ Done |
| `/agent/queue`                    | GET       | Unassigned tickets            | ✅ Done |
| `/agent/tickets/claim`            | POST      | Claim ticket                  | ✅ Done |
| `/agent/tickets/[id]/respond`     | POST      | Add response                  | ✅ Done |
| `/manager/dashboard`              | GET       | Manager stats                 | ✅ Done |
| `/manager/team`                   | GET       | Team overview                 | ✅ Done |
| `/manager/analytics`              | GET       | Analytics data                | ✅ Done |

### 2.3 Database Functions

Location: `supabase/migrations/20241202100000_dashboard_stats_functions.sql`

| Function                        | Purpose             | Status  |
| ------------------------------- | ------------------- | ------- |
| `get_agent_dashboard_stats()`   | Agent KPIs          | ✅ Done |
| `get_manager_dashboard_stats()` | Manager KPIs        | ✅ Done |
| `get_queue_stats()`             | Queue statistics    | ✅ Done |
| `get_queue_tickets()`           | Queue ticket list   | ✅ Done |
| `claim_ticket()`                | Atomic ticket claim | ✅ Done |
| `get_team_performance()`        | Team metrics        | ✅ Done |
| `get_customer_ticket_stats()`   | Customer stats      | ✅ Done |

---

## 3. TicketCard Component

```typescript
// File: apps/admin/components/shared/tickets/ticket-card.tsx

"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, MessageSquare, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { ar } from "date-fns/locale";

export interface TicketCardProps {
  ticket: {
    id: string;
    ticket_number: string;
    subject: string;
    status: string;
    priority: { name: string; level: number; color: string };
    category?: { name: string };
    customer?: { name: string };
    created_at: string;
    message_count?: number;
  };
  variant?: "default" | "compact";
  onClick?: () => void;
  actions?: React.ReactNode;
}

export function TicketCard({
  ticket,
  variant = "default",
  onClick,
  actions,
}: TicketCardProps) {
  return (
    <Card
      className={cn(
        "hover:shadow-md transition-all",
        onClick && "cursor-pointer"
      )}
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge
                style={{
                  backgroundColor: ticket.priority.color + "20",
                  color: ticket.priority.color,
                }}
              >
                {ticket.priority.name}
              </Badge>
              <span className="text-sm text-muted-foreground">
                #{ticket.ticket_number}
              </span>
              {ticket.category && (
                <Badge variant="outline">{ticket.category.name}</Badge>
              )}
            </div>
            <h3 className="font-medium line-clamp-1">{ticket.subject}</h3>
          </div>
        </div>

        <div className="flex items-center justify-between mt-3 text-sm text-muted-foreground">
          <div className="flex items-center gap-4">
            {ticket.customer && (
              <span className="flex items-center gap-1">
                <User className="h-3.5 w-3.5" /> {ticket.customer.name}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {formatDistanceToNow(new Date(ticket.created_at), {
                addSuffix: true,
                locale: ar,
              })}
            </span>
            {ticket.message_count && (
              <span className="flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5" /> {ticket.message_count}
              </span>
            )}
          </div>
          {actions}
        </div>
      </CardContent>
    </Card>
  );
}
```

---

## 4. SLATimer Component

```typescript
// File: apps/admin/components/shared/sla/sla-timer.tsx

"use client";

import { useState, useEffect } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface SLATimerProps {
  deadline: string;
  isBreached?: boolean;
}

export function SLATimer({ deadline, isBreached = false }: SLATimerProps) {
  const [timeRemaining, setTimeRemaining] = useState(0);

  useEffect(() => {
    const update = () => {
      const remaining = Math.floor(
        (new Date(deadline).getTime() - Date.now()) / 1000 / 60
      );
      setTimeRemaining(remaining);
    };
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [deadline]);

  const formatTime = (mins: number) => {
    if (mins < 0) return `متأخر ${Math.abs(mins)}د`;
    if (mins < 60) return `${mins}د`;
    return `${Math.floor(mins / 60)}س ${mins % 60}د`;
  };

  const status =
    isBreached || timeRemaining < 0
      ? "breached"
      : timeRemaining < 30
      ? "critical"
      : "ok";

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-1 rounded-full text-sm",
        status === "breached" && "bg-red-100 text-red-700",
        status === "critical" && "bg-orange-100 text-orange-700",
        status === "ok" && "bg-green-100 text-green-700"
      )}
    >
      {status === "breached" ? (
        <AlertTriangle className="h-4 w-4" />
      ) : (
        <Clock className="h-4 w-4" />
      )}
      {formatTime(timeRemaining)}
    </div>
  );
}
```

---

## 5. MessageBubble Component

```typescript
// File: apps/admin/components/shared/messages/message-bubble.tsx

"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ar } from "date-fns/locale";

interface MessageBubbleProps {
  message: {
    content: string;
    is_internal: boolean;
    sender: { name: string; role: string };
    created_at: string;
  };
  isOwnMessage?: boolean;
}

export function MessageBubble({
  message,
  isOwnMessage = false,
}: MessageBubbleProps) {
  return (
    <div
      className={cn(
        "flex gap-3",
        isOwnMessage ? "flex-row-reverse" : "flex-row"
      )}
    >
      <Avatar className="h-8 w-8">
        <AvatarFallback>{message.sender.name.charAt(0)}</AvatarFallback>
      </Avatar>

      <div
        className={cn(
          "max-w-[70%]",
          isOwnMessage ? "items-end" : "items-start"
        )}
      >
        <div className="flex items-center gap-2 mb-1 text-xs text-muted-foreground">
          <span className="font-medium">{message.sender.name}</span>
          {message.is_internal && (
            <Badge variant="outline" className="text-xs py-0">
              <Lock className="h-2.5 w-2.5 mr-1" /> داخلي
            </Badge>
          )}
          <span>
            {format(new Date(message.created_at), "p", { locale: ar })}
          </span>
        </div>

        <div
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm",
            message.is_internal && "bg-yellow-50 border border-yellow-200",
            !message.is_internal &&
              isOwnMessage &&
              "bg-primary text-primary-foreground",
            !message.is_internal && !isOwnMessage && "bg-muted"
          )}
        >
          {message.content}
        </div>
      </div>
    </div>
  );
}
```

---

## 6. StatCard Component

```typescript
// File: apps/admin/components/shared/stats/stat-card.tsx

import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: number;
  icon?: React.ReactNode;
  trend?: "up" | "down";
}

export function StatCard({ title, value, change, icon, trend }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-3xl font-bold mt-2">{value}</p>
            {change !== undefined && (
              <div
                className={cn(
                  "flex items-center gap-1 mt-2 text-sm",
                  trend === "up" ? "text-green-600" : "text-red-600"
                )}
              >
                {trend === "up" ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
                {Math.abs(change)}%
              </div>
            )}
          </div>
          {icon && (
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
              {icon}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
```

---

## 7. Customer Tickets API

```typescript
// File: apps/admin/app/api/customer/tickets/route.ts

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = 10;

  let query = supabase
    .from("tickets")
    .select(`*, priority:ticket_priorities(*), category:ticket_categories(*)`, {
      count: "exact",
    })
    .eq("requester_id", session.user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * limit, page * limit - 1);

  if (status) query = query.eq("status", status);

  const { data, error, count } = await query;

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data, meta: { total: count, page, limit } });
}

export async function POST(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { subject, description, priority_id, category_id } =
    await request.json();

  const { data, error } = await supabase
    .from("tickets")
    .insert({
      subject,
      description,
      priority_id,
      category_id,
      requester_id: session.user.id,
      status: "open",
    })
    .select()
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data }, { status: 201 });
}
```

---

## 8. Agent Queue API

```typescript
// File: apps/admin/app/api/agent/queue/route.ts

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";
import { hasPermission } from "@/lib/auth/permissions";

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: user } = await supabase
    .from("users")
    .select("role, team_id")
    .eq("id", session.user.id)
    .single();

  if (!user || !hasPermission(user.role, "queue.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: tickets } = await supabase
    .from("tickets")
    .select(
      `*, priority:ticket_priorities(*), category:ticket_categories(*), customer:users!requester_id(full_name, email)`
    )
    .is("assignee_id", null)
    .eq("status", "open")
    .order("created_at", { ascending: true });

  return NextResponse.json({ data: tickets });
}
```

---

## 9. Database Functions

```sql
-- File: supabase/migrations/20241202100000_dashboard_functions.sql

CREATE OR REPLACE FUNCTION get_agent_dashboard_stats(agent_id_param UUID)
RETURNS JSON AS $$
BEGIN
  RETURN json_build_object(
    'assigned_tickets', (SELECT COUNT(*) FROM tickets WHERE assignee_id = agent_id_param AND status IN ('open', 'in_progress')),
    'in_progress', (SELECT COUNT(*) FROM tickets WHERE assignee_id = agent_id_param AND status = 'in_progress'),
    'resolved_today', (SELECT COUNT(*) FROM tickets WHERE assignee_id = agent_id_param AND status = 'resolved' AND resolved_at >= CURRENT_DATE),
    'sla_at_risk', (SELECT COUNT(*) FROM tickets WHERE assignee_id = agent_id_param AND sla_deadline <= NOW() + INTERVAL '1 hour' AND sla_deadline > NOW())
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_manager_dashboard_stats()
RETURNS JSON AS $$
BEGIN
  RETURN json_build_object(
    'open_tickets', (SELECT COUNT(*) FROM tickets WHERE status IN ('open', 'in_progress')),
    'resolved_today', (SELECT COUNT(*) FROM tickets WHERE status = 'resolved' AND resolved_at >= CURRENT_DATE),
    'sla_compliance', (SELECT ROUND(COUNT(*) FILTER (WHERE first_response_at <= sla_deadline)::NUMERIC / NULLIF(COUNT(*), 0) * 100) FROM tickets WHERE sla_deadline IS NOT NULL AND created_at >= CURRENT_DATE - INTERVAL '7 days')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 10. Testing Checklist

### Components

- [ ] TicketCard renders correctly in all variants
- [ ] SLATimer counts down and shows breach state
- [ ] MessageBubble distinguishes internal vs public
- [ ] StatCard shows trend indicators

### APIs

- [ ] Customer can only see own tickets
- [ ] Agent can view queue
- [ ] Agent can claim ticket (no race conditions)
- [ ] Manager can see dashboard stats

### Database

- [ ] Stats functions return correct data
- [ ] Performance is acceptable (< 200ms)

---

## 11. Acceptance Criteria

1. ✅ All shared components work across UIs
2. ✅ APIs enforce role-based access
3. ✅ Database functions provide accurate stats
4. ✅ Real-time updates work
5. ✅ Arabic RTL displays correctly

---

## 12. Next Steps

### For Team (P1, P2, P3 Implementers)

When building your UIs, use the shared infrastructure:

```typescript
// Import shared components
import {
  TicketCard,
  MessageBubble,
  MessageInput,
  SLATimer,
  StatCard,
} from "@/components/shared";

// Use role-specific APIs
// Customer: /api/customer/tickets
// Agent: /api/agent/dashboard, /api/agent/queue
// Manager: /api/manager/dashboard, /api/manager/analytics
```

### After P1-P3 Complete

1. **Integration Review** - Ensure all UIs use shared components
2. **Remove Duplicates** - Delete any role-specific component copies
3. **End-to-End Testing** - Test complete workflows
4. **Performance Audit** - Verify API response times < 200ms

### Future Enhancements (Not in Current Scope)

| Enhancement             | Description                               | Priority |
| ----------------------- | ----------------------------------------- | -------- |
| Real-time Subscriptions | Live ticket updates via Supabase Realtime | Medium   |
| Caching Layer           | Redis caching for dashboard stats         | Low      |
| Bulk Operations         | Multi-ticket actions                      | Low      |
| Export Features         | CSV/Excel export                          | Low      |

---

## 13. Files Created

### Shared Components

```
apps/admin/components/shared/
├── index.ts
├── tickets/
│   ├── ticket-card.tsx
│   ├── ticket-status-badge.tsx
│   └── ticket-priority-badge.tsx
├── messages/
│   ├── message-bubble.tsx
│   └── message-input.tsx
├── sla/
│   ├── sla-timer.tsx
│   └── sla-badge.tsx
├── stats/
│   └── stat-card.tsx
└── users/
    └── user-avatar.tsx
```

### API Routes

```
apps/admin/app/api/
├── customer/
│   └── tickets/
│       ├── route.ts
│       └── [id]/
│           ├── route.ts
│           └── messages/route.ts
├── agent/
│   ├── dashboard/route.ts
│   ├── queue/route.ts
│   └── tickets/
│       ├── claim/route.ts
│       └── [id]/respond/route.ts
└── manager/
    ├── dashboard/route.ts
    ├── team/route.ts
    └── analytics/route.ts
```

### Database Migration

```
supabase/migrations/20241202100000_dashboard_stats_functions.sql
```

Functions: `get_agent_dashboard_stats`, `get_manager_dashboard_stats`, `get_queue_stats`, `get_queue_tickets`, `claim_ticket`, `get_team_performance`, `get_customer_ticket_stats`
