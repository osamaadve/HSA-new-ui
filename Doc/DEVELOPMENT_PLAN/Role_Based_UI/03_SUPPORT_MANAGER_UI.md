# Priority 3: Support Manager Dashboard Implementation

**Assignee:** ******\_******  
**Start Date:** ******\_******  
**Target Completion:** 3-4 days  
**Dependencies:** Priority 1 & 2 patterns recommended

---

## 1. Objective

Create a **management-focused dashboard** for Support Managers (tenant owners/admins) that enables them to:

- Monitor team performance and ticket metrics
- Manage users within their tenant
- Configure teams and assignments
- View analytics and reports
- Handle escalated tickets
- Configure tenant settings

This interface provides **tenant-scoped administrative control** without system-wide access.

---

## 2. Prerequisites

Before starting, ensure:

- [ ] Priority 1 (Customer Portal) and Priority 2 (Agent UI) reviewed
- [ ] Understanding of existing tenant management (`app/tenants/[id]/*`)
- [ ] Review analytics components (`components/dashboard/*`)
- [ ] Access to test tenant with support_manager user
- [ ] Understanding of tenant context switching

---

## 3. Architecture

### 3.1 Folder Structure

```
apps/admin/app/
├── (manager)/                     # Route group for support_manager role
│   ├── layout.tsx                 # Manager-specific layout wrapper
│   ├── page.tsx                   # Redirect to dashboard
│   ├── dashboard/
│   │   └── page.tsx              # Manager dashboard overview
│   ├── tickets/
│   │   ├── page.tsx              # All tenant tickets with filters
│   │   └── [id]/
│   │       └── page.tsx          # Ticket detail (inherited from agent)
│   ├── team/
│   │   ├── page.tsx              # Team overview & performance
│   │   └── [id]/
│   │       └── page.tsx          # Team member detail
│   ├── users/
│   │   ├── page.tsx              # Tenant user management
│   │   └── [id]/
│   │       └── page.tsx          # User detail/edit
│   ├── analytics/
│   │   └── page.tsx              # Reports and analytics
│   ├── escalations/
│   │   └── page.tsx              # Escalated tickets
│   └── settings/
│       └── page.tsx              # Tenant settings
├── api/
│   └── manager/                   # Manager-specific API routes
│       ├── dashboard/
│       │   └── route.ts          # Dashboard stats
│       ├── team/
│       │   ├── route.ts          # Team stats & members
│       │   └── performance/
│       │       └── route.ts      # Performance metrics
│       ├── users/
│       │   ├── route.ts          # GET, POST users
│       │   └── [id]/
│       │       └── route.ts      # GET, PATCH, DELETE user
│       ├── analytics/
│       │   └── route.ts          # Analytics data
│       └── escalations/
│           └── route.ts          # Escalated tickets
```

### 3.2 Component Structure

```
apps/admin/components/
└── manager/                       # Manager-specific components
    ├── manager-layout.tsx         # Layout with manager navigation
    ├── dashboard/
    │   ├── kpi-cards.tsx          # Key performance indicators
    │   ├── team-performance.tsx   # Team performance table
    │   ├── ticket-trends.tsx      # Ticket trends chart
    │   ├── sla-compliance.tsx     # SLA compliance metrics
    │   └── recent-activity.tsx    # Activity feed
    ├── team/
    │   ├── member-card.tsx        # Team member card
    │   ├── member-stats.tsx       # Individual member stats
    │   ├── workload-chart.tsx     # Workload distribution
    │   └── assign-modal.tsx       # Assign ticket modal
    ├── users/
    │   ├── user-table.tsx         # User management table
    │   ├── user-form.tsx          # Create/edit user form
    │   ├── invite-modal.tsx       # Invite user modal
    │   └── role-selector.tsx      # Role selection component
    ├── analytics/
    │   ├── date-range-picker.tsx  # Date range selector
    │   ├── metric-chart.tsx       # Generic chart component
    │   ├── export-button.tsx      # Export to CSV/PDF
    │   └── report-card.tsx        # Report summary card
    └── settings/
        ├── general-settings.tsx   # General tenant settings
        ├── ticket-settings.tsx    # Ticket configuration
        ├── notification-settings.tsx # Notification config
        └── sla-settings.tsx       # SLA configuration
```

---

## 4. Screen Specifications

### 4.1 Manager Layout (`layout.tsx`)

**Purpose:** Wrap all manager pages with role-specific navigation and tenant context.

```typescript
// File: apps/admin/app/(manager)/layout.tsx

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { useTenant } from "@/lib/tenant-context";
import { AppShell } from "@/components/layout/app-shell";
import { supportManagerNavigation } from "@/lib/navigation";

export default function ManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { tenant } = useTenant();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      if (user.role === "customer") {
        router.replace("/tickets");
      } else if (user.role === "support_agent") {
        router.replace("/dashboard"); // Agent dashboard
      }
    }
  }, [user, loading, router]);

  if (loading) {
    return <LoadingSpinner />;
  }

  // Allow support_manager and system_admin
  if (!user || !["support_manager", "system_admin"].includes(user.role)) {
    return null;
  }

  return (
    <AppShell
      navigation={supportManagerNavigation}
      title={tenant?.name || "لوحة المدير"}
      description="إدارة الفريق والتذاكر"
    >
      {children}
    </AppShell>
  );
}
```

**Navigation Items:**

```typescript
export const supportManagerNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم", // Dashboard
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "التذاكر", // Tickets
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
    badge: "24", // Total open tickets
  },
  {
    label: "الفريق", // Team
    href: "/team",
    icon: <Users2 className="h-4 w-4" />,
  },
  {
    label: "المستخدمون", // Users
    href: "/users",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "التصعيدات", // Escalations
    href: "/escalations",
    icon: <AlertTriangle className="h-4 w-4" />,
    badge: "3", // Escalated tickets count
  },
  {
    label: "التقارير", // Analytics
    href: "/analytics",
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    label: "الإعدادات", // Settings
    href: "/settings",
    icon: <Settings className="h-4 w-4" />,
  },
];
```

---

### 4.2 Manager Dashboard (`dashboard/page.tsx`)

**Purpose:** High-level overview of team performance, ticket metrics, and key alerts.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة المدير > نظرة عامة                      [تصدير] [تحديث]   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────┐│
│  │  التذاكر      │ │ تم الحل اليوم │ │ متوسط الرد   │ │ SLA %   ││
│  │  المفتوحة     │ │              │ │              │ │         ││
│  │     45       │ │     28       │ │   1.5 ساعة   │ │  92%    ││
│  │  ↓ 8% عن أمس │ │  ↑ 15%       │ │  ↓ 20 دقيقة  │ │  ↑ 3%   ││
│  └──────────────┘ └──────────────┘ └──────────────┘ └─────────┘│
│                                                                 │
│  ┌──────────────────────────────────┬──────────────────────────┐│
│  │    اتجاهات التذاكر (7 أيام)     │    أداء الفريق           ││
│  │                                  │                          ││
│  │    📈 [Chart: Line graph        │    الاسم   | تذاكر | معدل ││
│  │        showing ticket trends]   │    ─────────────────────  ││
│  │                                  │    أحمد   | 12    | 4.2h ││
│  │                                  │    سارة   | 15    | 3.8h ││
│  │                                  │    محمد   | 8     | 5.1h ││
│  │                                  │    [عرض الكل →]         ││
│  └──────────────────────────────────┴──────────────────────────┘│
│                                                                 │
│  ─────────────── تنبيهات تحتاج انتباه ───────────────          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ ⚠️ 3 تذاكر تجاوزت SLA                    [عرض التفاصيل] │   │
│  └─────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🔔 2 تذاكر مصعّدة تنتظر مراجعتك            [معالجة الآن] │   │
│  └─────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📊 أحمد لديه عبء عمل مرتفع (18 تذكرة)    [إعادة توزيع]  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ─────────────── آخر النشاطات ───────────────                  │
│                                                                 │
│  • سارة أغلقت #1234 - منذ 5 دقائق                              │
│  • أحمد استلم #1240 - منذ 12 دقيقة                             │
│  • محمد صعّد #1235 - منذ 30 دقيقة                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
// File: apps/admin/app/(manager)/dashboard/page.tsx

interface ManagerDashboardStats {
  open_tickets: number;
  open_tickets_change: number;
  resolved_today: number;
  resolved_change: number;
  avg_response_time_hours: number;
  response_time_change: number;
  sla_compliance_percentage: number;
  sla_change: number;
}

interface TeamMemberPerformance {
  id: string;
  name: string;
  avatar_url?: string;
  assigned_tickets: number;
  resolved_today: number;
  avg_response_time_hours: number;
  sla_compliance: number;
}

interface Alert {
  id: string;
  type: "sla_breach" | "escalation" | "workload" | "urgent";
  title: string;
  description: string;
  action_label: string;
  action_href: string;
  created_at: string;
}

interface ActivityItem {
  id: string;
  type: "ticket_closed" | "ticket_claimed" | "ticket_escalated" | "user_action";
  actor: { name: string; avatar_url?: string };
  target: { type: string; id: string; label: string };
  created_at: string;
}
```

#### Required Features

| Feature                | Description                                 | Priority |
| ---------------------- | ------------------------------------------- | -------- |
| KPI Cards              | Open tickets, Resolved, Avg Response, SLA % | Required |
| Trend Chart            | 7-day ticket volume trend                   | Required |
| Team Performance Table | Top performers with key metrics             | Required |
| Alert Cards            | SLA breaches, escalations, workload issues  | Required |
| Activity Feed          | Recent team actions                         | Required |
| Date Range Filter      | Filter all stats by date range              | Optional |
| Export Button          | Export dashboard data                       | Optional |
| Auto-Refresh           | Update stats every minute                   | Required |

---

### 4.3 Team Management (`team/page.tsx`)

**Purpose:** View and manage team members, workload distribution, and assignments.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة المدير > الفريق                           [+ إضافة عضو]   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │  إجمالي      │ │  متصل الآن   │ │  متوسط       │            │
│  │  الأعضاء     │ │              │ │  العبء       │            │
│  │     8        │ │     5 🟢     │ │  12 تذكرة    │            │
│  └──────────────┘ └──────────────┘ └──────────────┘            │
│                                                                 │
│  ─────────────── توزيع العمل ───────────────                   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ [Horizontal bar chart showing workload per agent]       │   │
│  │ أحمد    ████████████████████░░░░  18                    │   │
│  │ سارة    ████████████████░░░░░░░░  15                    │   │
│  │ محمد    ████████░░░░░░░░░░░░░░░░  8                     │   │
│  │ علي     ████████████░░░░░░░░░░░░  12                    │   │
│  │ فاطمة   ██████████░░░░░░░░░░░░░░  10                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ─────────────── أعضاء الفريق ───────────────                  │
│                                                                 │
│  [البحث..._______________] [الحالة ▼] [الدور ▼]               │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 👤 أحمد محمد                                 🟢 متصل    │   │
│  │    وكيل دعم • ahmed@tenant.com                          │   │
│  │    التذاكر: 18 | تم الحل اليوم: 5 | SLA: 88%           │   │
│  │                          [عرض] [تعديل] [إعادة توزيع]   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 👤 سارة أحمد                                 🟢 متصل    │   │
│  │    وكيل دعم • sara@tenant.com                           │   │
│  │    التذاكر: 15 | تم الحل اليوم: 8 | SLA: 95%           │   │
│  │                          [عرض] [تعديل] [إعادة توزيع]   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
interface TeamOverview {
  total_members: number;
  online_now: number;
  avg_workload: number;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "support_agent" | "support_manager";
  avatar_url?: string;
  status: "online" | "away" | "offline";
  assigned_tickets: number;
  resolved_today: number;
  avg_response_time_hours: number;
  sla_compliance: number;
  last_activity: string;
}

interface WorkloadData {
  member_id: string;
  member_name: string;
  ticket_count: number;
  max_capacity: number;
}
```

#### Required Features

| Feature        | Description                               | Priority |
| -------------- | ----------------------------------------- | -------- |
| Team Stats     | Total members, online count, avg workload | Required |
| Workload Chart | Visual workload distribution              | Required |
| Member List    | Searchable list with key metrics          | Required |
| Online Status  | Real-time online/away/offline status      | Required |
| View Member    | Navigate to member detail                 | Required |
| Edit Member    | Edit member details/role                  | Required |
| Redistribute   | Reassign tickets from overloaded agent    | Required |
| Add Member     | Invite new team member                    | Required |

---

### 4.4 User Management (`users/page.tsx`)

**Purpose:** Manage all users within the tenant - customers, agents, and managers.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة المدير > المستخدمون                  [دعوة مستخدم] [تصدير]│
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [البحث بالاسم أو البريد..._______________]                    │
│                                                                 │
│  الفلاتر: [الدور ▼] [الحالة ▼] [تاريخ الإنشاء ▼]               │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ الاسم          │ البريد           │ الدور    │ الحالة │ ... ││
│  │────────────────────────────────────────────────────────────││
│  │ 👤 أحمد محمد   │ ahmed@...        │ وكيل    │ 🟢 نشط │ ⋮   ││
│  │ 👤 سارة أحمد   │ sara@...         │ وكيل    │ 🟢 نشط │ ⋮   ││
│  │ 👤 محمد علي    │ mohammad@...     │ عميل    │ 🟢 نشط │ ⋮   ││
│  │ 👤 فاطمة خالد  │ fatima@...       │ عميل    │ 🔴 معطل│ ⋮   ││
│  │ 👤 خالد سعيد   │ khaled@...       │ مدير    │ 🟢 نشط │ ⋮   ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  عرض 1-10 من 156 مستخدم            [< السابق] [1] [2] [التالي>]│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Required Features

| Feature         | Description                         | Priority |
| --------------- | ----------------------------------- | -------- |
| User Table      | Paginated list of all tenant users  | Required |
| Search          | Search by name or email             | Required |
| Role Filter     | Filter by customer/agent/manager    | Required |
| Status Filter   | Filter by active/inactive           | Required |
| Invite User     | Send invitation to new user         | Required |
| Edit User       | Change user role/status             | Required |
| Deactivate User | Soft delete user                    | Required |
| Export          | Export user list to CSV             | Optional |
| Bulk Actions    | Select multiple for bulk operations | Optional |

---

### 4.5 Escalations Page (`escalations/page.tsx`)

**Purpose:** View and handle tickets escalated by agents.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة المدير > التصعيدات                                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │  تصعيدات     │ │  معلقة       │ │  تم الحل     │            │
│  │  جديدة       │ │  لمراجعتي    │ │  هذا الأسبوع │            │
│  │     3        │ │     5        │ │     12       │            │
│  └──────────────┘ └──────────────┘ └──────────────┘            │
│                                                                 │
│  ─────────────── تصعيدات تحتاج مراجعة ───────────────          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🔴 #1235 - عميل يهدد بالإلغاء                           │   │
│  │    صعّد بواسطة: محمد | السبب: عميل غاضب جداً            │   │
│  │    منذ 30 دقيقة                                         │   │
│  │                        [عرض التذكرة] [تولي المعالجة]    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🟠 #1230 - مشكلة تقنية معقدة                            │   │
│  │    صعّد بواسطة: أحمد | السبب: يحتاج خبرة تقنية          │   │
│  │    منذ ساعة                                             │   │
│  │                        [عرض التذكرة] [تولي المعالجة]    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

### 4.6 Analytics Page (`analytics/page.tsx`)

**Purpose:** Detailed reports and analytics for the tenant.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ لوحة المدير > التقارير                    [آخر 30 يوم ▼] [تصدير]│
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ─────────────── ملخص الأداء ───────────────                   │
│                                                                 │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────┐│
│  │  إجمالي      │ │ تم الحل      │ │ معدل الحل   │ │ رضا     ││
│  │  التذاكر     │ │              │ │  الأول      │ │ العملاء ││
│  │    450       │ │    385       │ │    72%      │ │  4.5⭐  ││
│  └──────────────┘ └──────────────┘ └──────────────┘ └─────────┘│
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │                  حجم التذاكر بمرور الوقت                  │ │
│  │                                                           │ │
│  │     📈 [Area chart showing ticket volume over time]       │ │
│  │                                                           │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌────────────────────────────┐ ┌────────────────────────────┐ │
│  │  توزيع حسب التصنيف        │ │  توزيع حسب الأولوية       │ │
│  │                            │ │                            │ │
│  │  🥧 [Pie chart]            │ │  🥧 [Pie chart]            │ │
│  │                            │ │                            │ │
│  │  • دعم فني: 45%           │ │  • عاجل: 15%              │ │
│  │  • الفوترة: 30%           │ │  • عالي: 25%              │ │
│  │  • عام: 25%               │ │  • متوسط: 40%             │ │
│  │                            │ │  • منخفض: 20%             │ │
│  └────────────────────────────┘ └────────────────────────────┘ │
│                                                                 │
│  ─────────────── أداء الوكلاء ───────────────                  │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ الوكيل    │ تذاكر │ تم الحل │ متوسط الرد │ SLA%  │ رضا     ││
│  │─────────────────────────────────────────────────────────────││
│  │ سارة     │  85   │   78    │   1.2h     │  98%  │  4.8⭐   ││
│  │ أحمد     │  92   │   80    │   1.8h     │  92%  │  4.5⭐   ││
│  │ محمد     │  65   │   55    │   2.5h     │  85%  │  4.2⭐   ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

### 4.7 Settings Page (`settings/page.tsx`)

**Purpose:** Configure tenant-level settings.

#### Tabs Structure

```typescript
const settingsTabs = [
  { id: "general", label: "عام", icon: Settings },
  { id: "tickets", label: "التذاكر", icon: Ticket },
  { id: "sla", label: "SLA", icon: Clock },
  { id: "notifications", label: "الإشعارات", icon: Bell },
  { id: "integrations", label: "التكاملات", icon: Plug },
];
```

#### Settings Sections

| Tab           | Settings                                            |
| ------------- | --------------------------------------------------- |
| General       | Company name, logo, timezone, language              |
| Tickets       | Default priority, auto-assignment rules, categories |
| SLA           | Response time targets, escalation rules             |
| Notifications | Email templates, notification triggers              |
| Integrations  | API keys, webhooks, third-party connections         |

---

## 5. API Specifications

### 5.1 Manager Dashboard API

#### GET `/api/manager/dashboard`

```typescript
// Response
{
  "data": {
    "stats": {
      "open_tickets": 45,
      "open_tickets_change": -8,
      "resolved_today": 28,
      "resolved_change": 15,
      "avg_response_time_hours": 1.5,
      "response_time_change": -20,
      "sla_compliance_percentage": 92,
      "sla_change": 3
    },
    "team_performance": [
      {
        "id": "uuid",
        "name": "سارة",
        "avatar_url": "...",
        "assigned_tickets": 15,
        "resolved_today": 8,
        "avg_response_time_hours": 1.2,
        "sla_compliance": 98
      }
    ],
    "alerts": [
      {
        "id": "uuid",
        "type": "sla_breach",
        "title": "3 تذاكر تجاوزت SLA",
        "description": "هناك 3 تذاكر تجاوزت وقت الاستجابة المحدد",
        "action_label": "عرض التفاصيل",
        "action_href": "/tickets?sla=breached"
      }
    ],
    "recent_activity": [
      {
        "id": "uuid",
        "type": "ticket_closed",
        "actor": { "name": "سارة", "avatar_url": "..." },
        "target": { "type": "ticket", "id": "uuid", "label": "#1234" },
        "created_at": "2025-12-02T14:30:00Z"
      }
    ],
    "ticket_trends": [
      { "date": "2025-11-26", "opened": 12, "resolved": 10 },
      { "date": "2025-11-27", "opened": 15, "resolved": 14 }
    ]
  }
}
```

### 5.2 Team Management API

#### GET `/api/manager/team`

```typescript
// Response
{
  "data": {
    "overview": {
      "total_members": 8,
      "online_now": 5,
      "avg_workload": 12
    },
    "members": [
      {
        "id": "uuid",
        "name": "أحمد محمد",
        "email": "ahmed@tenant.com",
        "role": "support_agent",
        "avatar_url": "...",
        "status": "online",
        "assigned_tickets": 18,
        "resolved_today": 5,
        "avg_response_time_hours": 2.1,
        "sla_compliance": 88,
        "last_activity": "2025-12-02T14:45:00Z"
      }
    ],
    "workload": [
      { "member_id": "uuid", "member_name": "أحمد", "ticket_count": 18, "max_capacity": 20 }
    ]
  }
}
```

#### POST `/api/manager/team/redistribute`

**Purpose:** Redistribute tickets from overloaded agent.

```typescript
// Request
POST /api/manager/team/redistribute
{
  "from_agent_id": "uuid",
  "ticket_ids": ["uuid1", "uuid2"],
  "to_agent_id": "uuid"  // Optional: specific agent or auto-assign
}

// Response
{
  "data": {
    "redistributed_count": 2,
    "new_assignments": [
      { "ticket_id": "uuid1", "new_assignee": "سارة" },
      { "ticket_id": "uuid2", "new_assignee": "محمد" }
    ]
  }
}
```

### 5.3 User Management API

#### GET `/api/manager/users`

```typescript
// Query params: ?role=support_agent&status=active&search=ahmed&page=1&limit=10

// Response
{
  "data": [
    {
      "id": "uuid",
      "name": "أحمد محمد",
      "email": "ahmed@tenant.com",
      "role": "support_agent",
      "status": "active",
      "avatar_url": "...",
      "created_at": "2025-01-15T10:00:00Z",
      "last_login": "2025-12-02T09:00:00Z"
    }
  ],
  "meta": {
    "total": 156,
    "page": 1,
    "limit": 10
  }
}
```

#### POST `/api/manager/users/invite`

```typescript
// Request
POST /api/manager/users/invite
{
  "email": "newuser@example.com",
  "name": "مستخدم جديد",
  "role": "support_agent",
  "team_id": "uuid"  // Optional
}

// Response
{
  "data": {
    "invitation_id": "uuid",
    "invitation_code": "ABC123",
    "expires_at": "2025-12-09T14:00:00Z"
  },
  "message": "تم إرسال الدعوة بنجاح"
}
```

### 5.4 Analytics API

#### GET `/api/manager/analytics`

```typescript
// Query params: ?from=2025-11-01&to=2025-11-30

// Response
{
  "data": {
    "summary": {
      "total_tickets": 450,
      "resolved_tickets": 385,
      "first_response_rate": 72,
      "avg_satisfaction": 4.5
    },
    "trends": {
      "ticket_volume": [
        { "date": "2025-11-01", "count": 15 }
      ],
      "resolution_time": [
        { "date": "2025-11-01", "avg_hours": 2.3 }
      ]
    },
    "distribution": {
      "by_category": [
        { "category": "دعم فني", "count": 202, "percentage": 45 }
      ],
      "by_priority": [
        { "priority": "عاجل", "count": 67, "percentage": 15 }
      ]
    },
    "agent_performance": [
      {
        "agent_id": "uuid",
        "name": "سارة",
        "tickets_handled": 85,
        "resolved": 78,
        "avg_response_hours": 1.2,
        "sla_compliance": 98,
        "satisfaction": 4.8
      }
    ]
  }
}
```

---

## 6. Component Specifications

### 6.1 KPICard Component

```typescript
// File: apps/admin/components/manager/dashboard/kpi-card.tsx

interface KPICardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  trend?: "up" | "down" | "neutral";
}

export function KPICard({
  title,
  value,
  change,
  changeLabel,
  icon,
  trend,
}: KPICardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="text-3xl font-bold mt-2">{value}</p>
            {change !== undefined && (
              <div
                className={cn(
                  "flex items-center gap-1 mt-2 text-sm",
                  trend === "up" && change > 0 && "text-green-600",
                  trend === "down" && change < 0 && "text-green-600",
                  trend === "up" && change < 0 && "text-red-600",
                  trend === "down" && change > 0 && "text-red-600"
                )}
              >
                {change > 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
                <span>
                  {Math.abs(change)}% {changeLabel || "من الفترة السابقة"}
                </span>
              </div>
            )}
          </div>
          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

### 6.2 TeamMemberCard Component

```typescript
// File: apps/admin/components/manager/team/member-card.tsx

interface TeamMemberCardProps {
  member: TeamMember;
  onView: () => void;
  onEdit: () => void;
  onRedistribute: () => void;
}

export function TeamMemberCard({
  member,
  onView,
  onEdit,
  onRedistribute,
}: TeamMemberCardProps) {
  const statusColors = {
    online: "bg-green-500",
    away: "bg-yellow-500",
    offline: "bg-gray-400",
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Avatar className="h-12 w-12">
                <AvatarImage src={member.avatar_url} />
                <AvatarFallback>{member.name[0]}</AvatarFallback>
              </Avatar>
              <div
                className={cn(
                  "absolute bottom-0 left-0 h-3 w-3 rounded-full border-2 border-white",
                  statusColors[member.status]
                )}
              />
            </div>
            <div>
              <h3 className="font-medium">{member.name}</h3>
              <p className="text-sm text-muted-foreground">
                {member.role === "support_agent" ? "وكيل دعم" : "مدير دعم"} •{" "}
                {member.email}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mt-4 text-center">
          <div>
            <p className="text-2xl font-bold">{member.assigned_tickets}</p>
            <p className="text-xs text-muted-foreground">التذاكر</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{member.resolved_today}</p>
            <p className="text-xs text-muted-foreground">تم الحل اليوم</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{member.sla_compliance}%</p>
            <p className="text-xs text-muted-foreground">SLA</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          <Button variant="ghost" size="sm" onClick={onView}>
            عرض
          </Button>
          <Button variant="ghost" size="sm" onClick={onEdit}>
            تعديل
          </Button>
          <Button variant="outline" size="sm" onClick={onRedistribute}>
            إعادة توزيع
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
```

### 6.3 InviteUserModal Component

```typescript
// File: apps/admin/components/manager/users/invite-modal.tsx

interface InviteUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  teams: Array<{ id: string; name: string }>;
}

const inviteSchema = z.object({
  email: z.string().email("بريد إلكتروني غير صالح"),
  name: z.string().min(2, "الاسم مطلوب"),
  role: z.enum(["customer", "support_agent", "support_manager"]),
  team_id: z.string().uuid().optional(),
});

export function InviteUserModal({
  open,
  onOpenChange,
  onSuccess,
  teams,
}: InviteUserModalProps) {
  // Implementation following existing modal patterns
  // See: apps/admin/components/tenants/edit-user-modal.tsx
}
```

---

## 7. Database Functions

### Function: Get Manager Dashboard Stats

```sql
CREATE OR REPLACE FUNCTION get_manager_dashboard_stats(manager_tenant_id UUID)
RETURNS JSON AS $$
DECLARE
  result JSON;
  yesterday_open INTEGER;
  today_open INTEGER;
BEGIN
  -- Get today's open tickets
  SELECT COUNT(*) INTO today_open
  FROM tickets
  WHERE tenant_id = manager_tenant_id
  AND status IN ('open', 'in_progress', 'pending');

  -- Compare with yesterday for change calculation
  -- ... additional logic

  SELECT json_build_object(
    'open_tickets', today_open,
    'open_tickets_change', calculate_change(today_open, yesterday_open),
    'resolved_today', (
      SELECT COUNT(*) FROM tickets
      WHERE tenant_id = manager_tenant_id
      AND status = 'resolved'
      AND resolved_at >= CURRENT_DATE
    ),
    'sla_compliance_percentage', (
      SELECT ROUND(
        COUNT(*) FILTER (WHERE first_response_at <= sla_deadline)::NUMERIC /
        NULLIF(COUNT(*) FILTER (WHERE first_response_at IS NOT NULL), 0) * 100
      )
      FROM tickets
      WHERE tenant_id = manager_tenant_id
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

- [ ] Dashboard displays accurate tenant-scoped stats
- [ ] Team management shows all tenant agents
- [ ] User management lists all tenant users
- [ ] Can invite new user to tenant
- [ ] Can change user role (agent <-> manager)
- [ ] Can deactivate user
- [ ] Escalations page shows escalated tickets
- [ ] Can claim escalated ticket
- [ ] Analytics show correct data for date range
- [ ] Settings changes persist correctly

### Security Tests

- [ ] Manager cannot see other tenants' data
- [ ] Manager cannot promote user to system_admin
- [ ] Manager cannot access system admin routes
- [ ] API validates tenant context on all requests

### Integration Tests

- [ ] Changes to team reflect in real-time
- [ ] User invitation sends email
- [ ] Ticket redistribution updates assignments

---

## 9. Acceptance Criteria

### Definition of Done

1. ✅ Dashboard shows accurate real-time tenant metrics
2. ✅ Team management provides full agent visibility
3. ✅ User management supports full CRUD operations
4. ✅ Escalation workflow allows manager intervention
5. ✅ Analytics provide actionable insights
6. ✅ Settings allow tenant customization
7. ✅ All actions respect tenant boundaries
8. ✅ RTL Arabic interface displays correctly
9. ✅ Mobile responsive design works
10. ✅ No cross-tenant data leakage

---

## 10. Reference Files

| Purpose             | File Path                                                    |
| ------------------- | ------------------------------------------------------------ |
| Tenant Detail Tabs  | `apps/admin/app/tenants/[id]/page.tsx`                       |
| User Management Tab | `apps/admin/components/tenants/tabs/user-management-tab.tsx` |
| Team Management Tab | `apps/admin/components/tenants/tabs/team-management-tab.tsx` |
| Dashboard Charts    | `apps/admin/components/dashboard/*`                          |
| Analytics Page      | `apps/admin/app/analytics/page.tsx`                          |
| Edit User Modal     | `apps/admin/components/tenants/edit-user-modal.tsx`          |
