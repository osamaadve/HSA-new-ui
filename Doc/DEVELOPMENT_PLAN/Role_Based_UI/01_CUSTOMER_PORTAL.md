# Priority 1: Customer Portal Implementation

**Assignee:** ******\_******  
**Start Date:** ******\_******  
**Target Completion:** 3-4 days  
**Dependencies:** None (Can start immediately)

---

## 1. Objective

Create a **simplified, customer-facing portal** that allows end-users (customers) within a tenant to:

- View their own tickets
- Create new support tickets
- Add messages/replies to existing tickets
- Track ticket status and history
- Update their profile

This portal must be **tenant-scoped** - customers only see data from their assigned tenant.

---

## 2. Prerequisites

Before starting, ensure:

- [ ] Access to the codebase at `apps/admin/`
- [ ] Understanding of existing `AppShell` component
- [ ] Review of existing ticket detail page (`app/tickets/[id]/page.tsx`)
- [ ] Local development environment working
- [ ] Access to test tenant with customer user

---

## 3. Architecture

### 3.1 Folder Structure

```
apps/admin/app/
├── (customer)/                    # Route group for customer role
│   ├── layout.tsx                 # Customer-specific layout wrapper
│   ├── page.tsx                   # Redirect to /tickets (dashboard)
│   ├── tickets/
│   │   ├── page.tsx              # My Tickets list
│   │   ├── new/
│   │   │   └── page.tsx          # Create new ticket
│   │   └── [id]/
│   │       └── page.tsx          # Ticket detail view
│   └── profile/
│       └── page.tsx              # Customer profile page
├── api/
│   └── customer/                  # Customer-specific API routes
│       ├── tickets/
│       │   ├── route.ts          # GET (list), POST (create)
│       │   └── [id]/
│       │       ├── route.ts      # GET (detail), PATCH (update)
│       │       └── messages/
│       │           └── route.ts  # GET, POST messages
│       └── profile/
│           └── route.ts          # GET, PATCH profile
```

### 3.2 Component Structure

```
apps/admin/components/
└── customer/                      # Customer-specific components
    ├── customer-layout.tsx        # Layout with customer navigation
    ├── ticket-card.tsx            # Ticket card for list view
    ├── ticket-form.tsx            # Create ticket form
    ├── ticket-detail.tsx          # Ticket detail display
    ├── message-input.tsx          # Reply input component
    ├── message-bubble.tsx         # Message display component
    └── status-timeline.tsx        # Ticket status history
```

---

## 4. Screen Specifications

### 4.1 Customer Layout (`layout.tsx`)

**Purpose:** Wrap all customer pages with role-specific navigation and branding.

```typescript
// File: apps/admin/app/(customer)/layout.tsx

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers";
import { AppShell } from "@/components/layout/app-shell";
import { customerNavigation } from "@/lib/navigation";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && user.role !== "customer") {
      // Redirect non-customers to their appropriate dashboard
      router.replace("/dashboard");
    }
  }, [user, loading, router]);

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <AppShell
      navigation={customerNavigation}
      title="مركز المساعدة"
      description="تتبع طلبات الدعم الخاصة بك"
    >
      {children}
    </AppShell>
  );
}
```

**Navigation Items (from `lib/navigation.tsx`):**

```typescript
export const customerNavigation: NavigationItem[] = [
  {
    label: "تذاكري", // My Tickets
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "طلب جديد", // New Request
    href: "/tickets/new",
    icon: <Upload className="h-4 w-4" />,
  },
];
```

---

### 4.2 My Tickets Page (`tickets/page.tsx`)

**Purpose:** Display list of customer's own tickets with filtering and search.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ مركز المساعدة > تذاكري                           [+ طلب جديد]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  🔍 [البحث في التذاكر..............................]            │
│                                                                 │
│  الفلاتر: [الحالة ▼] [الأولوية ▼]                               │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ #1234 - مشكلة في تسجيل الدخول                            │   │
│  │ 🟢 مفتوحة  •  🔴 عاجل  •  منذ ساعتين                     │   │
│  │ آخر رد: فريق الدعم - "نعمل على حل المشكلة..."           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ #1233 - استفسار عن الفاتورة                               │   │
│  │ 🟡 قيد المعالجة  •  🟡 متوسط  •  منذ يوم                  │   │
│  │ آخر رد: أنت - "شكراً على التوضيح"                        │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ #1230 - طلب ميزة جديدة                                   │   │
│  │ ✅ تم الحل  •  🟢 منخفض  •  منذ أسبوع                    │   │
│  │ آخر رد: فريق الدعم - "تم إضافة الميزة"                  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  [< السابق]                              [التالي >]            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
// File: apps/admin/app/(customer)/tickets/page.tsx

interface CustomerTicket {
  id: string;
  ticket_number: string;
  subject: string;
  status: "open" | "in_progress" | "pending" | "resolved" | "closed";
  priority: {
    name: string;
    color: string;
    level: number;
  };
  category: {
    name: string;
  };
  created_at: string;
  updated_at: string;
  last_message?: {
    content: string;
    sender_name: string;
    is_from_customer: boolean;
    created_at: string;
  };
  unread_count: number;
}

interface TicketsPageState {
  tickets: CustomerTicket[];
  loading: boolean;
  searchQuery: string;
  statusFilter: string;
  priorityFilter: string;
  currentPage: number;
  totalPages: number;
}
```

#### Required Features

| Feature              | Description                                | Priority |
| -------------------- | ------------------------------------------ | -------- |
| Ticket List          | Display paginated list of user's tickets   | Required |
| Search               | Filter tickets by subject/description      | Required |
| Status Filter        | Filter by open/in_progress/resolved/closed | Required |
| Priority Filter      | Filter by priority level                   | Optional |
| Click to View        | Navigate to ticket detail on click         | Required |
| Last Message Preview | Show truncated last message                | Required |
| Unread Badge         | Show count of unread agent replies         | Required |
| Empty State          | Show helpful message when no tickets       | Required |
| Loading State        | Skeleton loader while fetching             | Required |

---

### 4.3 Create Ticket Page (`tickets/new/page.tsx`)

**Purpose:** Allow customers to submit new support requests.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ مركز المساعدة > تذاكري > طلب جديد                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                   إرسال طلب دعم جديد                     │   │
│  │                                                         │   │
│  │  الموضوع *                                              │   │
│  │  [_______________________________________________]      │   │
│  │                                                         │   │
│  │  التصنيف *                                              │   │
│  │  [اختر التصنيف...                              ▼]      │   │
│  │                                                         │   │
│  │  الأولوية                                               │   │
│  │  ○ منخفض   ○ متوسط   ● عادي   ○ عاجل                   │   │
│  │                                                         │   │
│  │  وصف المشكلة *                                          │   │
│  │  ┌─────────────────────────────────────────────────┐   │   │
│  │  │                                                 │   │   │
│  │  │ اشرح مشكلتك بالتفصيل...                        │   │   │
│  │  │                                                 │   │   │
│  │  │                                                 │   │   │
│  │  └─────────────────────────────────────────────────┘   │   │
│  │                                                         │   │
│  │  المرفقات (اختياري)                                     │   │
│  │  [📎 إرفاق ملف]                                        │   │
│  │  • صورة_الخطأ.png (2.4 MB) [✕]                         │   │
│  │                                                         │   │
│  │  ─────────────────────────────────────────────────     │   │
│  │                                                         │   │
│  │              [إلغاء]        [إرسال الطلب]              │   │
│  │                                                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Form Specification

```typescript
// Validation schema using zod (matching existing pattern)
import { z } from "zod";

const createTicketSchema = z.object({
  subject: z
    .string()
    .min(5, "الموضوع يجب أن يكون 5 أحرف على الأقل")
    .max(255, "الموضوع طويل جداً"),
  category_id: z.string().uuid("يرجى اختيار تصنيف صحيح"),
  priority_id: z.string().uuid("يرجى اختيار أولوية").optional(),
  description: z
    .string()
    .min(20, "الوصف يجب أن يكون 20 حرف على الأقل")
    .max(5000, "الوصف طويل جداً"),
  attachments: z
    .array(
      z.object({
        file_name: z.string(),
        file_path: z.string(),
        file_size: z.number(),
        mime_type: z.string(),
      })
    )
    .optional(),
});
```

#### Required Features

| Feature              | Description                              | Priority |
| -------------------- | ---------------------------------------- | -------- |
| Subject Input        | Text input with validation               | Required |
| Category Dropdown    | Fetch from tenant's categories           | Required |
| Priority Selection   | Radio buttons or dropdown                | Required |
| Description Textarea | Rich text area with min length           | Required |
| File Upload          | Multiple file attachment support         | Required |
| Form Validation      | Client-side validation with messages     | Required |
| Submit Loading       | Show loading state on submit             | Required |
| Success Redirect     | Redirect to ticket detail after creation | Required |
| Error Handling       | Show toast on API error                  | Required |

---

### 4.4 Ticket Detail Page (`tickets/[id]/page.tsx`)

**Purpose:** Display full ticket conversation and allow customer replies.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ مركز المساعدة > تذاكري > #1234                    [← رجوع]     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ مشكلة في تسجيل الدخول                     #1234         │   │
│  │ ────────────────────────────────────────────────────    │   │
│  │ الحالة: 🟢 مفتوحة    الأولوية: 🔴 عاجل                  │   │
│  │ التصنيف: دعم فني     تم الإنشاء: 2 ديسمبر 2025         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ───────────────── المحادثة ─────────────────                  │
│                                                                 │
│                           ┌───────────────────────────────┐    │
│                           │ أواجه مشكلة في تسجيل الدخول   │    │
│                           │ منذ صباح اليوم. تظهر رسالة   │    │
│                           │ خطأ عند إدخال كلمة المرور.   │    │
│                           │                     أنت 🟢   │    │
│                           │              منذ ساعتين      │    │
│                           └───────────────────────────────┘    │
│                                                                 │
│  ┌───────────────────────────────┐                              │
│  │ شكراً للتواصل معنا.          │                              │
│  │ هل يمكنك تزويدنا بـ:         │                              │
│  │ 1. نوع المتصفح               │                              │
│  │ 2. صورة للخطأ                │                              │
│  │ 🟢 أحمد - فريق الدعم        │                              │
│  │              منذ ساعة        │                              │
│  └───────────────────────────────┘                              │
│                                                                 │
│  ─────────────────────────────────────────────────────────     │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ اكتب ردك هنا...                                         │   │
│  │                                                         │   │
│  │                                                         │   │
│  │ [📎]                                        [إرسال ←]   │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### Component Specification

```typescript
interface TicketDetailProps {
  ticket: {
    id: string;
    ticket_number: string;
    subject: string;
    description: string;
    status: string;
    priority: { name: string; color: string };
    category: { name: string };
    created_at: string;
    updated_at: string;
  };
  messages: Array<{
    id: string;
    content: string;
    is_from_customer: boolean;
    sender: {
      name: string;
      avatar_url?: string;
    };
    attachments: Array<{
      file_name: string;
      file_path: string;
    }>;
    created_at: string;
  }>;
}
```

#### Required Features

| Feature           | Description                              | Priority |
| ----------------- | ---------------------------------------- | -------- |
| Ticket Header     | Show subject, status, priority, category | Required |
| Message History   | Chronological list of all messages       | Required |
| Message Bubbles   | RTL-aware chat bubble design             | Required |
| Reply Input       | Textarea with submit button              | Required |
| File Attachment   | Attach files to reply                    | Required |
| Real-time Updates | Subscribe to new messages                | Optional |
| Status Display    | Clear visual status indicator            | Required |
| Back Navigation   | Return to ticket list                    | Required |

---

### 4.5 Profile Page (`profile/page.tsx`)

**Purpose:** Allow customers to view and update their profile.

#### UI Wireframe

```
┌─────────────────────────────────────────────────────────────────┐
│ مركز المساعدة > الملف الشخصي                                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    👤                                    │   │
│  │                 [تغيير الصورة]                           │   │
│  │                                                         │   │
│  │  الاسم الكامل                                           │   │
│  │  [محمد أحمد____________________________________]       │   │
│  │                                                         │   │
│  │  البريد الإلكتروني                                      │   │
│  │  [mohamed@example.com___________________] (للقراءة)     │   │
│  │                                                         │   │
│  │  رقم الهاتف                                             │   │
│  │  [+966 50 123 4567__________________________]          │   │
│  │                                                         │   │
│  │  ─────────────────────────────────────────────────     │   │
│  │                                                         │   │
│  │                           [حفظ التغييرات]               │   │
│  │                                                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. API Specifications

### 5.1 Customer Tickets API

#### GET `/api/customer/tickets`

**Purpose:** Fetch customer's own tickets with pagination and filters.

```typescript
// Request
GET /api/customer/tickets?page=1&limit=10&status=open&search=login

// Response
{
  "data": [
    {
      "id": "uuid",
      "ticket_number": "1234",
      "subject": "مشكلة في تسجيل الدخول",
      "status": "open",
      "priority": { "name": "عاجل", "color": "#ef4444", "level": 4 },
      "category": { "name": "دعم فني" },
      "created_at": "2025-12-02T10:00:00Z",
      "updated_at": "2025-12-02T12:00:00Z",
      "last_message": {
        "content": "شكراً للتواصل معنا...",
        "sender_name": "أحمد",
        "is_from_customer": false,
        "created_at": "2025-12-02T11:00:00Z"
      },
      "unread_count": 1
    }
  ],
  "meta": {
    "total": 15,
    "page": 1,
    "limit": 10,
    "hasMore": true
  }
}
```

**Backend Logic:**

```typescript
// File: apps/admin/app/api/customer/tickets/route.ts

export async function GET(request: NextRequest) {
  // 1. Get authenticated user from session
  const { user, tenant } = await getCustomerSession();

  if (!user || user.role !== "customer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Query tickets where requester_id = user.id
  const { data, error } = await supabase
    .from("tickets")
    .select(
      `
      id, ticket_number, subject, status, created_at, updated_at,
      priority:ticket_priorities(name, color, level),
      category:ticket_categories(name),
      messages:ticket_messages(content, created_at, sender_id)
    `
    )
    .eq("requester_id", user.id) // CRITICAL: Only customer's own tickets
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  // 3. Return formatted response
}
```

#### POST `/api/customer/tickets`

**Purpose:** Create new ticket.

```typescript
// Request
POST /api/customer/tickets
{
  "subject": "مشكلة في تسجيل الدخول",
  "description": "أواجه مشكلة...",
  "category_id": "uuid",
  "priority_id": "uuid" // optional
}

// Response
{
  "data": {
    "id": "uuid",
    "ticket_number": "1235"
  },
  "message": "تم إنشاء التذكرة بنجاح"
}
```

**Backend Logic:**

```typescript
export async function POST(request: NextRequest) {
  const { user, tenant } = await getCustomerSession();

  if (!user || user.role !== "customer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  // Validate input
  const validated = createTicketSchema.parse(body);

  // Create ticket with requester_id = current user
  const { data, error } = await supabase
    .from("tickets")
    .insert({
      subject: validated.subject,
      description: validated.description,
      category_id: validated.category_id,
      priority_id: validated.priority_id || defaultPriorityId,
      requester_id: user.id, // CRITICAL: Set to current user
      status: "open",
      source: "web",
    })
    .select("id, ticket_number")
    .single();
}
```

#### GET `/api/customer/tickets/[id]`

**Purpose:** Get ticket detail with messages.

```typescript
// Response
{
  "data": {
    "id": "uuid",
    "ticket_number": "1234",
    "subject": "مشكلة في تسجيل الدخول",
    "description": "الوصف الكامل...",
    "status": "open",
    "priority": { "name": "عاجل", "color": "#ef4444" },
    "category": { "name": "دعم فني" },
    "created_at": "2025-12-02T10:00:00Z",
    "messages": [
      {
        "id": "uuid",
        "content": "أواجه مشكلة...",
        "is_from_customer": true,
        "sender": { "name": "محمد", "avatar_url": null },
        "attachments": [],
        "created_at": "2025-12-02T10:00:00Z"
      }
    ]
  }
}
```

**Security Check:**

```typescript
// CRITICAL: Verify ticket belongs to customer
const ticket = await supabase
  .from("tickets")
  .select("*")
  .eq("id", ticketId)
  .eq("requester_id", user.id) // Ensure ownership
  .single();

if (!ticket.data) {
  return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
}
```

#### POST `/api/customer/tickets/[id]/messages`

**Purpose:** Add reply to ticket.

```typescript
// Request
POST /api/customer/tickets/{id}/messages
{
  "content": "رد العميل..."
}

// Response
{
  "data": {
    "id": "uuid",
    "content": "رد العميل...",
    "created_at": "2025-12-02T14:00:00Z"
  }
}
```

---

## 6. Component Specifications

### 6.1 TicketCard Component

```typescript
// File: apps/admin/components/customer/ticket-card.tsx

interface TicketCardProps {
  ticket: CustomerTicket;
  onClick: () => void;
}

export function TicketCard({ ticket, onClick }: TicketCardProps) {
  return (
    <Card
      className="cursor-pointer hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm text-muted-foreground">
                #{ticket.ticket_number}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
            </div>
            <h3 className="font-medium text-right">{ticket.subject}</h3>
            {ticket.last_message && (
              <p className="text-sm text-muted-foreground mt-2 line-clamp-1">
                {ticket.last_message.sender_name}: {ticket.last_message.content}
              </p>
            )}
          </div>
          {ticket.unread_count > 0 && (
            <Badge variant="destructive" className="mr-2">
              {ticket.unread_count}
            </Badge>
          )}
        </div>
        <div className="flex justify-end mt-2 text-xs text-muted-foreground">
          {formatRelativeTime(ticket.updated_at)}
        </div>
      </CardContent>
    </Card>
  );
}
```

### 6.2 MessageBubble Component

```typescript
// File: apps/admin/components/customer/message-bubble.tsx

interface MessageBubbleProps {
  message: {
    content: string;
    is_from_customer: boolean;
    sender: { name: string; avatar_url?: string };
    created_at: string;
    attachments?: Array<{ file_name: string; file_path: string }>;
  };
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isCustomer = message.is_from_customer;

  return (
    <div
      className={cn(
        "flex gap-3 mb-4",
        isCustomer ? "flex-row-reverse" : "flex-row"
      )}
    >
      <Avatar className="h-8 w-8">
        <AvatarImage src={message.sender.avatar_url} />
        <AvatarFallback>{message.sender.name[0]}</AvatarFallback>
      </Avatar>
      <div
        className={cn(
          "max-w-[70%] rounded-lg p-3",
          isCustomer ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        {message.attachments?.map((att) => (
          <AttachmentLink key={att.file_path} attachment={att} />
        ))}
        <div
          className={cn(
            "flex items-center gap-2 mt-2 text-xs",
            isCustomer ? "text-primary-foreground/70" : "text-muted-foreground"
          )}
        >
          <span>{message.sender.name}</span>
          <span>•</span>
          <span>{formatRelativeTime(message.created_at)}</span>
        </div>
      </div>
    </div>
  );
}
```

---

## 7. Database Queries Reference

### Query: Customer's Tickets

```sql
-- Supabase RPC or direct query
SELECT
  t.id,
  t.ticket_number,
  t.subject,
  t.status,
  t.created_at,
  t.updated_at,
  json_build_object(
    'name', p.name,
    'color', p.color,
    'level', p.level
  ) as priority,
  json_build_object(
    'name', c.name
  ) as category,
  (
    SELECT json_build_object(
      'content', m.content,
      'sender_name', u.full_name,
      'is_from_customer', u.id = t.requester_id,
      'created_at', m.created_at
    )
    FROM ticket_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.ticket_id = t.id
    ORDER BY m.created_at DESC
    LIMIT 1
  ) as last_message
FROM tickets t
LEFT JOIN ticket_priorities p ON p.id = t.priority_id
LEFT JOIN ticket_categories c ON c.id = t.category_id
WHERE t.requester_id = :current_user_id  -- SECURITY: Only own tickets
ORDER BY t.updated_at DESC
LIMIT :limit OFFSET :offset;
```

---

## 8. Testing Checklist

### Functional Tests

- [ ] Customer can view only their own tickets
- [ ] Customer cannot see other customers' tickets
- [ ] Customer can create new ticket
- [ ] Ticket appears in list after creation
- [ ] Customer can view ticket details
- [ ] Customer can add reply to ticket
- [ ] Reply appears in message history
- [ ] Customer can attach files
- [ ] Pagination works correctly
- [ ] Search filters tickets correctly
- [ ] Status filter works correctly

### Security Tests

- [ ] Verify API returns 401 for unauthenticated requests
- [ ] Verify API returns 404 when accessing other's tickets
- [ ] Verify `requester_id` is always set to current user on create
- [ ] Verify customer cannot change ticket status directly
- [ ] Verify customer cannot assign tickets

### UI Tests

- [ ] RTL layout displays correctly
- [ ] Loading states show properly
- [ ] Empty states show when no tickets
- [ ] Error toasts display on API failures
- [ ] Mobile responsive design works

---

## 9. Acceptance Criteria

### Definition of Done

1. ✅ All screens match wireframes
2. ✅ All API endpoints implemented and tested
3. ✅ Security checks enforce customer-only access
4. ✅ Forms validate input correctly
5. ✅ Error handling shows user-friendly messages
6. ✅ Loading states prevent double-submissions
7. ✅ RTL Arabic text displays correctly
8. ✅ Responsive on mobile devices
9. ✅ Code follows existing patterns (see `apps/admin/app/tickets/[id]/page.tsx`)
10. ✅ No console errors in browser

---

## 10. Reference Files

Study these existing files for patterns:

| Purpose               | File Path                                           |
| --------------------- | --------------------------------------------------- |
| Ticket List Pattern   | `apps/admin/app/tickets/page.tsx`                   |
| Ticket Detail Pattern | `apps/admin/app/tickets/[id]/page.tsx`              |
| Form Pattern          | `apps/admin/components/tenants/edit-user-modal.tsx` |
| Card Component        | `apps/admin/components/ui/card.tsx`                 |
| Badge Component       | `apps/admin/components/ui/badge.tsx`                |
| API Client            | `apps/admin/lib/api.ts`                             |
| Auth Context          | `apps/admin/app/providers.tsx`                      |
