# Priority 2: Support Agent Dashboard Implementation

**Assignee:** ******\_******  
**Start Date:** ******\_******  
**Target Completion:** 4-5 days  
**Dependencies:** Priority 1 (Customer Portal) patterns recommended

---

## 1. Objective

Create a **focused, productivity-oriented dashboard** for Support Agents that enables them to:

- View and manage their assigned ticket queue
- Respond to customer tickets efficiently
- Track their workload and SLA compliance
- Access knowledge base for quick answers
- Collaborate with team members

This interface must be **optimized for ticket throughput** - agents should be able to handle tickets quickly with minimal clicks.

---

## 2. Prerequisites

Before starting, ensure:

- [ ] Priority 1 (Customer Portal) components reviewed for consistency
- [ ] Understanding of existing ticket detail page (`app/tickets/[id]/page.tsx`)
- [ ] Review real-time components (`components/realtime/*`)
- [ ] Access to test tenant with support_agent user
- [ ] Understanding of SLA calculation logic

---

## 3. Architecture

### 3.1 Folder Structure

```
apps/admin/app/
├── (agent)/                       # Route group for support_agent role
│   ├── layout.tsx                 # Agent-specific layout wrapper
│   ├── page.tsx                   # Redirect to dashboard
│   ├── dashboard/
│   │   └── page.tsx              # Agent dashboard with queue
│   ├── tickets/
│   │   ├── page.tsx              # Full ticket list (assigned + unassigned)
│   │   └── [id]/
│   │       └── page.tsx          # Ticket handling interface
│   ├── queue/
│   │   └── page.tsx              # Real-time ticket queue
│   └── knowledge/
│       ├── page.tsx              # Knowledge base search
│       └── [id]/
│           └── page.tsx          # Article view
├── api/
│   └── agent/                     # Agent-specific API routes
│       ├── dashboard/
│       │   └── route.ts          # Dashboard stats
│       ├── tickets/
│       │   ├── route.ts          # GET assigned tickets
│       │   ├── claim/
│       │   │   └── route.ts      # POST claim unassigned ticket
│       │   └── [id]/
│       │       ├── route.ts      # GET, PATCH ticket
│       │       ├── respond/
│       │       │   └── route.ts  # POST add response
│       │       └── actions/
│       │           └── route.ts  # POST status changes
│       └── knowledge/
│           └── route.ts          # GET search articles
```

### 3.2 Component Structure

```
apps/admin/components/
└── agent/                         # Agent-specific components
    ├── agent-layout.tsx           # Layout with agent navigation
    ├── dashboard/
    │   ├── stats-overview.tsx     # KPI cards
    │   ├── ticket-queue.tsx       # Priority-sorted queue
    │   ├── sla-alerts.tsx         # SLA breach warnings
    │   └── workload-chart.tsx     # Daily workload visualization
    ├── tickets/
    │   ├── ticket-queue-item.tsx  # Queue item with quick actions
    │   ├── ticket-handler.tsx     # Full ticket handling interface
    │   ├── response-composer.tsx  # Rich response editor
    │   ├── quick-responses.tsx    # Canned response selector
    │   ├── internal-note.tsx      # Internal note input
    │   └── ticket-actions.tsx     # Status/assign/escalate buttons
    └── knowledge/
        ├── search-bar.tsx         # Knowledge base search
        ├── article-card.tsx       # Article preview card
        └── article-viewer.tsx     # Full article display
```

---

## 4. Screen Specifications

### 4.1 Agent Layout (`layout.tsx`)

**Purpose:** Wrap all agent pages with role-specific navigation and real-time notifications.

```typescript
// File: apps/admin/app/(agent)/layout.tsx

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { AppShell } from "@/components/layout/app-shell";
import { supportAgentNavigation } from "@/lib/navigation";
import { TicketNotificationProvider } from "@/components/agent/ticket-notification-provider";

export default function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      // Redirect non-agents to appropriate dashboard
      if (user.role === "customer") {
        router.replace("/tickets"); // Customer portal
      } else if (user.role === "system_admin") {
        router.replace("/dashboard"); // Admin dashboard
      }
    }
  }, [user, loading, router]);

  if (loading) {
    return <LoadingSpinner />;
  }

  // Allow support_agent and support_manager
  if (!user || !["support_agent", "support_manager"].includes(user.role)) {
    return null;
  }

  return (
    <TicketNotificationProvider>
      <AppShell
        navigation={supportAgentNavigation}
        title="لوحة الوكيل"
        description="إدارة التذاكر والردود"
      >
        {children}
      </AppShell>
    </TicketNotificationProvider>
  );
}
```

**Navigation Items:**

```typescript
export const supportAgentNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم", // Dashboard
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "تذاكري", // My Tickets
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
    badge: "5", // Dynamic: assigned tickets count
  },
  {
    label: "الطابور", // Queue
    href: "/queue",
    icon: <ListTodo className="h-4 w-4" />,
    badge: "12", // Dynamic: unassigned tickets
  },
  {
    label: "قاعدة المعرفة", // Knowledge Base
    href: "/knowledge",
    icon: <BookOpen className="h-4 w-4" />,
  },
];
```

---

### 4.2 Agent Dashboard (`dashboard/page.tsx`)

**Purpose:** Overview of agent's workload, SLA status, and quick access to urgent tickets.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة الوكيل > نظرة عامة                                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  مرحباً، أحمد 👋                          آخر تحديث: منذ دقيقة  │
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────┐│
│  │  تذاكري      │ │ قيد المعالجة │ │ تم الحل اليوم │ │ SLA ⚠️  ││
│  │     12       │ │      5       │ │      8       │ │    2    ││
│  │  +3 من أمس   │ │              │ │  ↑ 15%       │ │ خطر     ││
│  └──────────────┘ └──────────────┘ └──────────────┘ └─────────┘│
│                                                                 │
│  ─────────────── تذاكر تحتاج انتباه عاجل ───────────────        │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🔴 #1234 - مشكلة في الدفع             SLA: ⏰ 30 دقيقة   │   │
│  │    عميل VIP • منذ ساعتين                    [معالجة →]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🟠 #1235 - خطأ في النظام              SLA: ⏰ ساعتين     │   │
│  │    أولوية عالية • منذ 3 ساعات              [معالجة →]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ─────────────── توزيع التذاكر حسب الحالة ───────────────      │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ مفتوحة ████████████░░░░░░ 12                            │   │
│  │ قيد المعالجة ██████░░░░░░░░░░ 5                          │   │
│  │ معلقة ████░░░░░░░░░░░░░░░ 3                              │   │
│  │ تم الحل ████████████████░░ 15                           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
// File: apps/admin/app/(agent)/dashboard/page.tsx

interface AgentDashboardStats {
  assigned_tickets: number;
  in_progress: number;
  resolved_today: number;
  sla_at_risk: number;
  resolution_rate: number;
  avg_response_time_minutes: number;
}

interface UrgentTicket {
  id: string;
  ticket_number: string;
  subject: string;
  priority: { name: string; level: number; color: string };
  sla_status: {
    time_remaining_minutes: number;
    is_breached: boolean;
  };
  customer: { name: string; is_vip: boolean };
  created_at: string;
}

interface TicketDistribution {
  status: string;
  count: number;
}
```

#### Required Features

| Feature             | Description                                  | Priority |
| ------------------- | -------------------------------------------- | -------- |
| KPI Cards           | Assigned, In Progress, Resolved, SLA at Risk | Required |
| Urgent Tickets      | Top 5 tickets needing immediate attention    | Required |
| SLA Countdown       | Visual countdown for at-risk tickets         | Required |
| Quick Actions       | One-click to handle ticket                   | Required |
| Status Distribution | Chart showing ticket distribution            | Required |
| Auto-Refresh        | Update stats every 30 seconds                | Required |
| Real-time Alerts    | Toast when new urgent ticket arrives         | Optional |

---

### 4.3 Ticket Queue (`queue/page.tsx`)

**Purpose:** Real-time view of unassigned tickets that agent can claim.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة الوكيل > طابور التذاكر                    [تحديث تلقائي 🔄]│
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  الفلاتر: [الفريق ▼] [الأولوية ▼] [التصنيف ▼]                  │
│                                                                 │
│  ─────────────── تذاكر غير مسندة (15) ───────────────          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🔴 #1240 - لا أستطيع تسجيل الدخول                        │   │
│  │ عاجل • دعم فني • منذ 5 دقائق         [استلام] [معاينة]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🟠 #1239 - استفسار عن الفاتورة                           │   │
│  │ عالي • المحاسبة • منذ 15 دقيقة        [استلام] [معاينة]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🟡 #1238 - طلب معلومات                                   │   │
│  │ متوسط • عام • منذ 30 دقيقة            [استلام] [معاينة]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ─────────────────────────────────────────────────────────     │
│                                                                 │
│  📊 إحصائيات الطابور:                                          │
│  • متوسط وقت الانتظار: 12 دقيقة                                │
│  • أقدم تذكرة: 45 دقيقة                                        │
│  • تذاكر عاجلة: 3                                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
interface QueueTicket {
  id: string;
  ticket_number: string;
  subject: string;
  description_preview: string;
  priority: { name: string; level: number; color: string };
  category: { name: string };
  team: { id: string; name: string } | null;
  customer: { name: string; email: string };
  created_at: string;
  wait_time_minutes: number;
}

interface QueueStats {
  total_unassigned: number;
  avg_wait_time_minutes: number;
  oldest_ticket_minutes: number;
  urgent_count: number;
}
```

#### Required Features

| Feature           | Description                                 | Priority |
| ----------------- | ------------------------------------------- | -------- |
| Unassigned List   | Tickets without assignee in agent's team    | Required |
| Priority Sorting  | Sort by priority level (highest first)      | Required |
| Claim Button      | One-click to assign ticket to self          | Required |
| Preview Modal     | Quick preview without full navigation       | Required |
| Real-time Updates | New tickets appear automatically            | Required |
| Team Filter       | Filter by team (if agent in multiple teams) | Optional |
| Category Filter   | Filter by ticket category                   | Optional |
| Queue Stats       | Summary statistics                          | Required |

---

### 4.4 Ticket Handler (`tickets/[id]/page.tsx`)

**Purpose:** Full-featured interface for handling a ticket - responding, changing status, adding notes.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ [← طابوري]    #1234 - مشكلة في تسجيل الدخول                     │
├───────────────────────────────────────┬─────────────────────────┤
│                                       │                         │
│  ┌─────────────────────────────────┐  │  معلومات التذكرة        │
│  │     المحادثة                    │  │  ─────────────────     │
│  │                                 │  │                         │
│  │  ┌─────────────────────────┐   │  │  الحالة                  │
│  │  │ أواجه مشكلة في تسجيل    │   │  │  [قيد المعالجة    ▼]    │
│  │  │ الدخول منذ الصباح...    │   │  │                         │
│  │  │           محمد - عميل   │   │  │  الأولوية               │
│  │  │           10:30 ص       │   │  │  🔴 عاجل                │
│  │  └─────────────────────────┘   │  │                         │
│  │                                 │  │  التصنيف                │
│  │  ┌─────────────────────────┐   │  │  دعم فني               │
│  │  │ شكراً للتواصل. هل يمكنك │   │  │                         │
│  │  │ تجربة مسح الكاش؟        │   │  │  SLA                    │
│  │  │     أنت - وكيل 🟢      │   │  │  ⏰ متبقي: 2:30         │
│  │  │           10:45 ص       │   │  │                         │
│  │  └─────────────────────────┘   │  │  ─────────────────     │
│  │                                 │  │                         │
│  │  📝 ملاحظة داخلية:            │  │  العميل                  │
│  │  ┌─────────────────────────┐   │  │  محمد أحمد              │
│  │  │ العميل VIP - تعامل      │   │  │  mohamed@example.com    │
│  │  │ بأولوية                 │   │  │  +966 50 123 4567       │
│  │  │     سارة - مديرة        │   │  │  [عرض الملف الشخصي]    │
│  │  └─────────────────────────┘   │  │                         │
│  │                                 │  │  ─────────────────     │
│  └─────────────────────────────────┘  │                         │
│                                       │  إجراءات سريعة          │
│  ─────────────────────────────────    │  [تصعيد للمدير]         │
│                                       │  [نقل لفريق آخر]        │
│  الرد:  ○ رد عام  ● ملاحظة داخلية   │  [إغلاق التذكرة]         │
│  ┌─────────────────────────────────┐  │                         │
│  │                                 │  │  ─────────────────     │
│  │ اكتب ردك هنا...                │  │                         │
│  │                                 │  │  ردود جاهزة            │
│  │ [ردود جاهزة ▼] [📎] [إرسال ←] │  │  • تحية افتتاحية        │
│  └─────────────────────────────────┘  │  • طلب معلومات إضافية   │
│                                       │  • شكر وإغلاق           │
└───────────────────────────────────────┴─────────────────────────┘
```

#### Component Specification

```typescript
interface TicketHandlerProps {
  ticket: {
    id: string;
    ticket_number: string;
    subject: string;
    description: string;
    status: "open" | "in_progress" | "pending" | "resolved" | "closed";
    priority: { id: string; name: string; color: string; level: number };
    category: { id: string; name: string };
    team: { id: string; name: string } | null;
    assignee: { id: string; name: string } | null;
    sla_status: {
      deadline: string;
      time_remaining_minutes: number;
      is_breached: boolean;
    };
    created_at: string;
    updated_at: string;
  };
  customer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    avatar_url?: string;
    ticket_history_count: number;
    is_vip: boolean;
  };
  messages: Array<{
    id: string;
    content: string;
    type: "reply" | "note";
    is_internal: boolean;
    sender: { id: string; name: string; role: string; avatar_url?: string };
    attachments: Array<{ file_name: string; file_path: string }>;
    created_at: string;
  }>;
}
```

#### Required Features

| Feature          | Description                                      | Priority |
| ---------------- | ------------------------------------------------ | -------- |
| Message Thread   | Full conversation with customer + internal notes | Required |
| Reply Composer   | Rich text editor for responses                   | Required |
| Internal Notes   | Toggle between public reply and internal note    | Required |
| Status Changer   | Dropdown to change ticket status                 | Required |
| SLA Timer        | Visual countdown to SLA breach                   | Required |
| Customer Info    | Sidebar with customer details                    | Required |
| Quick Responses  | Canned response templates                        | Required |
| File Attachments | Attach files to responses                        | Required |
| Escalate Button  | Send to manager/higher tier                      | Required |
| Transfer Button  | Move to different team                           | Required |
| Close Ticket     | Mark as resolved/closed                          | Required |

---

### 4.5 Knowledge Base (`knowledge/page.tsx`)

**Purpose:** Searchable knowledge base for agents to find solutions quickly.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة الوكيل > قاعدة المعرفة                                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  🔍 [ابحث في المقالات...________________________________]     │
│                                                                 │
│  التصنيفات: [الكل] [دعم فني] [الفوترة] [الحساب] [عام]         │
│                                                                 │
│  ─────────────── المقالات الأكثر استخداماً ───────────────     │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📄 كيفية إعادة تعيين كلمة المرور                         │   │
│  │    دعم فني • 234 مشاهدة • آخر تحديث: منذ أسبوع          │   │
│  │    خطوات إعادة تعيين كلمة المرور للعملاء...             │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📄 شرح الفاتورة الشهرية                                  │   │
│  │    الفوترة • 189 مشاهدة • آخر تحديث: منذ يومين          │   │
│  │    تفاصيل بنود الفاتورة وكيفية قراءتها...               │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  [عرض المزيد...]                                               │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. API Specifications

### 5.1 Agent Dashboard API

#### GET `/api/agent/dashboard`

**Purpose:** Fetch agent's dashboard statistics.

```typescript
// Response
{
  "data": {
    "stats": {
      "assigned_tickets": 12,
      "in_progress": 5,
      "resolved_today": 8,
      "sla_at_risk": 2,
      "resolution_rate": 85.5,
      "avg_response_time_minutes": 23
    },
    "urgent_tickets": [
      {
        "id": "uuid",
        "ticket_number": "1234",
        "subject": "مشكلة في الدفع",
        "priority": { "name": "عاجل", "level": 4, "color": "#ef4444" },
        "sla_status": {
          "time_remaining_minutes": 30,
          "is_breached": false
        },
        "customer": { "name": "محمد", "is_vip": true },
        "created_at": "2025-12-02T10:00:00Z"
      }
    ],
    "distribution": [
      { "status": "open", "count": 12 },
      { "status": "in_progress", "count": 5 },
      { "status": "pending", "count": 3 },
      { "status": "resolved", "count": 15 }
    ]
  }
}
```

**Backend Logic:**

```typescript
export async function GET(request: NextRequest) {
  const { user, tenant } = await getAgentSession();

  if (!user || !["support_agent", "support_manager"].includes(user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get tickets assigned to this agent
  const { data: stats } = await supabase.rpc("get_agent_dashboard_stats", {
    agent_id: user.id,
  });

  // Get urgent tickets (assigned + high priority + near SLA breach)
  const { data: urgent } = await supabase
    .from("tickets")
    .select(
      `
      id, ticket_number, subject, created_at,
      priority:ticket_priorities(name, level, color),
      customer:users!requester_id(name, settings)
    `
    )
    .eq("assignee_id", user.id)
    .in("status", ["open", "in_progress"])
    .gte("priority.level", 3) // High priority or above
    .order("priority.level", { ascending: false })
    .limit(5);

  // Calculate SLA status for each ticket
  // ...
}
```

### 5.2 Ticket Queue API

#### GET `/api/agent/queue`

**Purpose:** Fetch unassigned tickets in agent's team(s).

```typescript
// Response
{
  "data": {
    "tickets": [
      {
        "id": "uuid",
        "ticket_number": "1240",
        "subject": "لا أستطيع تسجيل الدخول",
        "description_preview": "أواجه مشكلة...",
        "priority": { "name": "عاجل", "level": 4, "color": "#ef4444" },
        "category": { "name": "دعم فني" },
        "team": { "id": "uuid", "name": "الدعم الفني" },
        "customer": { "name": "أحمد", "email": "ahmed@example.com" },
        "created_at": "2025-12-02T12:00:00Z",
        "wait_time_minutes": 15
      }
    ],
    "stats": {
      "total_unassigned": 15,
      "avg_wait_time_minutes": 12,
      "oldest_ticket_minutes": 45,
      "urgent_count": 3
    }
  }
}
```

**Backend Logic:**

```typescript
export async function GET(request: NextRequest) {
  const { user } = await getAgentSession();

  // Get agent's team(s)
  const agentTeamIds = user.team_id ? [user.team_id] : [];

  // Fetch unassigned tickets
  const { data } = await supabase
    .from("tickets")
    .select(
      `
      id, ticket_number, subject, description, created_at,
      priority:ticket_priorities(name, level, color),
      category:ticket_categories(name),
      team:teams(id, name),
      customer:users!requester_id(name, email)
    `
    )
    .is("assignee_id", null) // Unassigned only
    .in("team_id", agentTeamIds.length ? agentTeamIds : ["any"]) // Agent's team or unassigned
    .in("status", ["open"])
    .order("priority.level", { ascending: false })
    .order("created_at", { ascending: true });
}
```

### 5.3 Claim Ticket API

#### POST `/api/agent/tickets/claim`

**Purpose:** Assign an unassigned ticket to the current agent.

```typescript
// Request
POST /api/agent/tickets/claim
{
  "ticket_id": "uuid"
}

// Response
{
  "data": {
    "id": "uuid",
    "ticket_number": "1240",
    "assignee_id": "current-agent-uuid"
  },
  "message": "تم استلام التذكرة بنجاح"
}
```

**Backend Logic:**

```typescript
export async function POST(request: NextRequest) {
  const { user } = await getAgentSession();
  const { ticket_id } = await request.json();

  // Verify ticket is unassigned
  const { data: ticket } = await supabase
    .from("tickets")
    .select("id, assignee_id, status")
    .eq("id", ticket_id)
    .single();

  if (ticket.assignee_id) {
    return NextResponse.json(
      { error: "التذكرة مسندة بالفعل لوكيل آخر" },
      { status: 409 }
    );
  }

  // Assign to current agent
  const { data, error } = await supabase
    .from("tickets")
    .update({
      assignee_id: user.id,
      status: "in_progress",
      assigned_at: new Date().toISOString(),
    })
    .eq("id", ticket_id)
    .select()
    .single();

  // Log assignment in audit
  await logAudit("ticket_claimed", ticket_id, user.id);

  return NextResponse.json({ data, message: "تم استلام التذكرة بنجاح" });
}
```

### 5.4 Respond to Ticket API

#### POST `/api/agent/tickets/[id]/respond`

**Purpose:** Add a response (public reply or internal note) to a ticket.

```typescript
// Request
POST /api/agent/tickets/{id}/respond
{
  "content": "شكراً للتواصل معنا...",
  "type": "reply",           // 'reply' | 'note'
  "is_internal": false,
  "attachments": []
}

// Response
{
  "data": {
    "id": "uuid",
    "content": "شكراً للتواصل معنا...",
    "type": "reply",
    "created_at": "2025-12-02T14:00:00Z"
  },
  "message": "تم إرسال الرد بنجاح"
}
```

### 5.5 Update Ticket Status API

#### PATCH `/api/agent/tickets/[id]/status`

**Purpose:** Change ticket status.

```typescript
// Request
PATCH /api/agent/tickets/{id}/status
{
  "status": "resolved",
  "resolution_note": "تم حل المشكلة بإعادة تعيين كلمة المرور"
}

// Response
{
  "data": {
    "id": "uuid",
    "status": "resolved",
    "resolved_at": "2025-12-02T14:30:00Z"
  }
}
```

---

## 6. Component Specifications

### 6.1 TicketQueueItem Component

```typescript
// File: apps/admin/components/agent/tickets/ticket-queue-item.tsx

interface TicketQueueItemProps {
  ticket: QueueTicket;
  onClaim: (ticketId: string) => Promise<void>;
  onPreview: (ticketId: string) => void;
}

export function TicketQueueItem({
  ticket,
  onClaim,
  onPreview,
}: TicketQueueItemProps) {
  const [claiming, setClaiming] = useState(false);

  const handleClaim = async () => {
    setClaiming(true);
    try {
      await onClaim(ticket.id);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <Card className="hover:bg-muted/30 transition-colors">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <PriorityBadge priority={ticket.priority} />
              <span className="text-sm text-muted-foreground">
                #{ticket.ticket_number}
              </span>
              <Badge variant="outline">{ticket.category.name}</Badge>
            </div>
            <h3 className="font-medium">{ticket.subject}</h3>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
              {ticket.description_preview}
            </p>
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span>👤 {ticket.customer.name}</span>
              <span>⏱️ منذ {formatMinutes(ticket.wait_time_minutes)}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPreview(ticket.id)}
            >
              معاينة
            </Button>
            <Button size="sm" onClick={handleClaim} disabled={claiming}>
              {claiming ? <Spinner /> : "استلام"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

### 6.2 ResponseComposer Component

```typescript
// File: apps/admin/components/agent/tickets/response-composer.tsx

interface ResponseComposerProps {
  ticketId: string;
  onSubmit: (response: {
    content: string;
    type: string;
    is_internal: boolean;
  }) => Promise<void>;
  quickResponses: Array<{ id: string; title: string; content: string }>;
}

export function ResponseComposer({
  ticketId,
  onSubmit,
  quickResponses,
}: ResponseComposerProps) {
  const [content, setContent] = useState("");
  const [type, setType] = useState<"reply" | "note">("reply");
  const [isInternal, setIsInternal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleQuickResponse = (qr: (typeof quickResponses)[0]) => {
    setContent((prev) => prev + qr.content);
  };

  const handleSubmit = async () => {
    if (!content.trim()) return;

    setSubmitting(true);
    try {
      await onSubmit({ content, type, is_internal: isInternal });
      setContent("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border rounded-lg p-4">
      <div className="flex items-center gap-4 mb-3">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            checked={type === "reply"}
            onChange={() => {
              setType("reply");
              setIsInternal(false);
            }}
          />
          <span>رد عام</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            checked={type === "note"}
            onChange={() => {
              setType("note");
              setIsInternal(true);
            }}
          />
          <span>ملاحظة داخلية</span>
        </label>
      </div>

      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={
          type === "reply" ? "اكتب ردك للعميل..." : "ملاحظة داخلية للفريق..."
        }
        rows={4}
        className={cn(type === "note" && "bg-yellow-50 border-yellow-200")}
      />

      <div className="flex items-center justify-between mt-3">
        <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                ردود جاهزة
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {quickResponses.map((qr) => (
                <DropdownMenuItem
                  key={qr.id}
                  onClick={() => handleQuickResponse(qr)}
                >
                  {qr.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm">
            <Paperclip className="h-4 w-4" />
          </Button>
        </div>
        <Button onClick={handleSubmit} disabled={submitting || !content.trim()}>
          {submitting ? <Spinner /> : "إرسال"}
          <Send className="h-4 w-4 mr-2" />
        </Button>
      </div>
    </div>
  );
}
```

### 6.3 SLATimer Component

```typescript
// File: apps/admin/components/agent/tickets/sla-timer.tsx

interface SLATimerProps {
  deadline: string;
  isBreached: boolean;
}

export function SLATimer({ deadline, isBreached }: SLATimerProps) {
  const [timeRemaining, setTimeRemaining] = useState<number>(0);

  useEffect(() => {
    const updateTimer = () => {
      const remaining = new Date(deadline).getTime() - Date.now();
      setTimeRemaining(Math.max(0, Math.floor(remaining / 1000 / 60)));
    };

    updateTimer();
    const interval = setInterval(updateTimer, 60000); // Update every minute
    return () => clearInterval(interval);
  }, [deadline]);

  const formatTime = (minutes: number) => {
    if (minutes < 60) return `${minutes} دقيقة`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}:${mins.toString().padStart(2, "0")}`;
  };

  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-1 rounded-full text-sm",
        isBreached && "bg-red-100 text-red-700",
        !isBreached && timeRemaining < 30 && "bg-orange-100 text-orange-700",
        !isBreached && timeRemaining >= 30 && "bg-green-100 text-green-700"
      )}
    >
      <Clock className="h-4 w-4" />
      {isBreached ? (
        <span>تجاوز SLA</span>
      ) : (
        <span>متبقي: {formatTime(timeRemaining)}</span>
      )}
    </div>
  );
}
```

---

## 7. Database Functions

### Function: Get Agent Dashboard Stats

```sql
-- Create function for agent dashboard statistics
CREATE OR REPLACE FUNCTION get_agent_dashboard_stats(agent_id_param UUID)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'assigned_tickets', (
      SELECT COUNT(*) FROM tickets
      WHERE assignee_id = agent_id_param
      AND status IN ('open', 'in_progress', 'pending')
    ),
    'in_progress', (
      SELECT COUNT(*) FROM tickets
      WHERE assignee_id = agent_id_param
      AND status = 'in_progress'
    ),
    'resolved_today', (
      SELECT COUNT(*) FROM tickets
      WHERE assignee_id = agent_id_param
      AND status = 'resolved'
      AND resolved_at >= CURRENT_DATE
    ),
    'sla_at_risk', (
      SELECT COUNT(*) FROM tickets
      WHERE assignee_id = agent_id_param
      AND status IN ('open', 'in_progress')
      AND sla_deadline IS NOT NULL
      AND sla_deadline <= NOW() + INTERVAL '1 hour'
    ),
    'avg_response_time_minutes', (
      SELECT COALESCE(
        AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 60),
        0
      )::INTEGER
      FROM tickets
      WHERE assignee_id = agent_id_param
      AND first_response_at IS NOT NULL
      AND created_at >= CURRENT_DATE - INTERVAL '7 days'
    )
  ) INTO result;

  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 8. Testing Checklist

### Functional Tests

- [ ] Agent can view their dashboard with accurate stats
- [ ] Agent can see unassigned tickets in queue
- [ ] Agent can claim unassigned ticket
- [ ] Claimed ticket moves to agent's assigned list
- [ ] Agent can respond to assigned ticket
- [ ] Internal notes are not visible to customer
- [ ] Agent can change ticket status
- [ ] SLA timer updates in real-time
- [ ] Quick responses insert correctly
- [ ] File attachments work

### Security Tests

- [ ] Agent cannot see other agents' assigned tickets
- [ ] Agent cannot claim already assigned tickets
- [ ] Agent cannot access system admin routes
- [ ] API returns 401 for unauthenticated requests
- [ ] API returns 403 for non-agent roles

### Performance Tests

- [ ] Queue loads quickly with 100+ tickets
- [ ] Real-time updates don't cause memory leaks
- [ ] Dashboard stats query performs well

---

## 9. Acceptance Criteria

### Definition of Done

1. ✅ Agent dashboard shows accurate real-time stats
2. ✅ Ticket queue displays unassigned tickets sorted by priority
3. ✅ Claim functionality works without race conditions
4. ✅ Ticket handler allows full conversation management
5. ✅ Internal notes are visually distinct and hidden from customers
6. ✅ SLA timer provides accurate countdown
7. ✅ Quick responses speed up agent workflow
8. ✅ All actions logged for audit
9. ✅ RTL Arabic interface displays correctly
10. ✅ Mobile responsive design works

---

## 10. Reference Files

| Purpose                | File Path                                              |
| ---------------------- | ------------------------------------------------------ |
| Existing Ticket Detail | `apps/admin/app/tickets/[id]/page.tsx`                 |
| Real-time Components   | `apps/admin/components/realtime/*`                     |
| Message List Pattern   | `apps/admin/components/realtime/live-message-list.tsx` |
| Badge Components       | `apps/admin/components/ui/badge.tsx`                   |
| Card Components        | `apps/admin/components/ui/card.tsx`                    |
| API Patterns           | `apps/admin/lib/api.ts`                                |
