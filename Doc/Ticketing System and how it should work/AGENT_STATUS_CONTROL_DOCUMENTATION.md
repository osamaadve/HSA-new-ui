# نظام التحكم في حالة التذاكر للوكلاء
# Agent Ticket Status Control System

## نظرة عامة | Overview

يوفر هذا المستند توثيقاً شاملاً لنظام التحكم في حالة التذاكر الذي يحدد القيود والأذونات للوكلاء عند تغيير حالات التذاكر.

This document provides comprehensive documentation for the ticket status control system that defines restrictions and permissions for agents when changing ticket statuses.

---

## جدول المحتويات | Table of Contents

1. [إعدادات صلاحيات الفريق | Team Permission Settings](#إعدادات-صلاحيات-الفريق--team-permission-settings)
2. [آلة الحالة | State Machine](#آلة-الحالة--state-machine)
3. [قيود الوكلاء | Agent Restrictions](#قيود-الوكلاء--agent-restrictions)
4. [سير عمل التعليق | Pending Workflow](#سير-عمل-التعليق--pending-workflow)
5. [صلاحيات المدير | Manager Permissions](#صلاحيات-المدير--manager-permissions)
6. [المكونات التقنية | Technical Components](#المكونات-التقنية--technical-components)
7. [API Reference](#api-reference)

---

## إعدادات صلاحيات الفريق | Team Permission Settings

### الوصول للصفحة | Accessing the Settings

المسار: **القائمة الجانبية → صلاحيات الفريق** أو `/manager-team-permissions`

### الإعدادات المتاحة | Available Settings

| الإعداد | Setting | الوصف | Description | القيمة الافتراضية |
|---------|---------|-------|-------------|-------------------|
| السماح بالتعليق | `allow_agent_pending` | السماح للوكلاء بتعليق التذاكر مع سبب | Allow agents to set tickets to pending | ✅ مفعّل |
| السماح بالإغلاق | `allow_agent_close` | السماح للوكلاء بإغلاق التذاكر مباشرة | Allow agents to close tickets directly | ❌ معطّل |

### كيف تعمل الإعدادات | How Settings Work

```mermaid
flowchart TD
    A[وكيل يحاول تغيير الحالة] --> B{ما الحالة الجديدة؟}
    B -->|معلقة| C{allow_agent_pending؟}
    B -->|مغلقة| D{allow_agent_close؟}
    B -->|غير ذلك| E[تطبيق القيود الثابتة]
    
    C -->|نعم| F[السماح مع سبب + إشعار المدير]
    C -->|لا| G[خطأ: لا يُسمح لك بالتعليق]
    
    D -->|نعم| H[السماح بالإغلاق]
    D -->|لا| I[خطأ: لا يُسمح لك بالإغلاق]
```

### ملاحظات مهمة | Important Notes

> [!WARNING]
> **تفعيل السماح بالإغلاق** يتيح للوكلاء إغلاق التذاكر دون موافقتك. هذا قد يؤثر على جودة الخدمة وتتبع الأداء.

> [!TIP]
> يُنصح بترك **السماح بالتعليق** مفعلاً مع مراجعة الطلبات عبر لوحة طلبات التعليق.

---

## آلة الحالة | State Machine

### الحالات المتاحة | Available Statuses

| الحالة | Status | الوصف | Description |
|--------|--------|-------|-------------|
| مفتوحة | `open` | تذكرة جديدة لم تُسند بعد | New ticket not yet assigned |
| قيد المعالجة | `in_progress` | يعمل عليها وكيل | Being worked on by an agent |
| معلقة | `pending` | بانتظار معلومات/رد العميل | Waiting for customer info/response |
| محلولة | `solved` | تم حلها، بانتظار تقييم العميل | Solved, awaiting client evaluation |
| مغلقة | `closed` | مغلقة نهائياً | Permanently closed |

### مخطط الانتقالات | Transition Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                    TICKET STATUS STATE MACHINE                       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   ┌──────────┐                                                       │
│   │  OPEN    │                                                       │
│   │ (مفتوحة) │                                                        │
│   └────┬─────┘                                                       │
│        │ Agent assigns + starts                                      │
│        ▼                                                             │
│   ┌───────────────┐                                                  │
│   │  IN_PROGRESS  │◄───────────────────────┐                         │
│   │ (قيد المعالجة) │                         │                         │
│   └───────┬───────┘                         │                         │
│           │                                 │                         │
│     ┌─────┴─────┐                    Resume work                     │
│     │           │                    (استئناف العمل)                   │
│     ▼           ▼                           │                         │
│ ┌─────────┐ ┌─────────┐                     │                         │
│ │ PENDING │ │ SOLVED  │─────────────────────┘                         │
│ │ (معلقة) │ │ (محلولة)│        Client rejects (رفض العميل)             │
│ └────┬────┘ └────┬────┘                                              │
│      │           │                                                   │
│      │           │ Client accepts                                    │
│      │           │ (قبول العميل)                                       │
│      │           ▼                                                   │
│      │      ┌─────────┐                                              │
│      │      │ CLOSED  │                                              │
│      │      │ (مغلقة) │                                               │
│      │      └─────────┘                                              │
│      │           ▲                                                   │
│      │           │ Force close                                       │
│      │           │ (إغلاق قسري - مدير فقط)                             │
│      └───────────┘                                                   │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## قيود الوكلاء | Agent Restrictions

### ❌ ما لا يستطيع الوكيل فعله | What Agents CANNOT Do

| الإجراء | Action | السبب | Reason |
|---------|--------|-------|--------|
| فتح تذكرة مغلقة | Reopen closed ticket | التذاكر المغلقة للقراءة فقط | Closed tickets are read-only |
| تغيير حالة المحلولة | Change solved status | يجب انتظار تقييم العميل | Must wait for client evaluation |
| العودة من معالجة إلى مفتوحة | Revert in_progress to open | لا يمكن التراجع عن بدء العمل | Cannot undo starting work |
| إغلاق التذكرة مباشرة | Force close ticket | صلاحية المدير فقط | Manager permission only |

### ✅ ما يستطيع الوكيل فعله | What Agents CAN Do

| الحالة الحالية | Current Status | الانتقالات المسموحة | Allowed Transitions |
|---------------|----------------|--------------------|--------------------|
| `open` | مفتوحة | ← `in_progress` | بدء المعالجة |
| `in_progress` | قيد المعالجة | ← `pending` (مع سبب) | تعليق مع تبرير |
| `in_progress` | قيد المعالجة | ← `solved` (مع ملخص الحل) | وضع علامة محلولة |
| `pending` | معلقة | ← `in_progress` | استئناف العمل |
| `pending` | معلقة | ← `solved` (مع ملخص الحل) | وضع علامة محلولة |

### رسائل الخطأ العربية | Arabic Error Messages

```
"التذاكر المغلقة للقراءة فقط. لا يمكن تغيير حالتها."
"لا يمكن للموظف تغيير حالة التذكرة المحلولة. يجب انتظار تقييم العميل."
"لا يمكن للموظف إعادة التذكرة إلى حالة مفتوحة"
"لا يمكن للموظف إعادة فتح التذاكر المغلقة"
```

---

## سير عمل التعليق | Pending Workflow

### 1. طلب التعليق | Requesting Pending Status

```mermaid
sequenceDiagram
    participant A as Agent (الوكيل)
    participant S as System (النظام)
    participant M as Manager (المدير)

    A->>S: تغيير الحالة إلى "معلقة"
    S->>A: عرض حوار إدخال السبب
    A->>S: إدخال سبب التعليق (10+ أحرف)
    S->>S: تغيير الحالة + تسجيل في pending_status_notifications
    S->>M: إرسال إشعار للمدير
    S->>A: تأكيد التعليق
```

### 2. مراجعة المدير | Manager Review

```mermaid
sequenceDiagram
    participant M as Manager (المدير)
    participant S as System (النظام)
    participant A1 as Agent A (الوكيل أ)
    participant A2 as Agent B (الوكيل ب)

    M->>S: عرض لوحة طلبات التعليق
    S->>M: قائمة التذاكر المعلقة مع الأسباب
    
    alt رفض الطلب (Reject)
        M->>S: رفض + ملاحظات
        S->>S: إعادة الحالة إلى in_progress
        S->>A1: إشعار بالرفض
    else إعادة إسناد (Reassign)
        M->>S: إعادة إسناد + اختيار وكيل آخر
        S->>S: تغيير المُسند + الحالة إلى in_progress
        S->>A1: إشعار بإعادة الإسناد
        S->>A2: إشعار بالتذكرة الجديدة
    end
```

### 3. جدول تتبع طلبات التعليق | Pending Notifications Table

```sql
CREATE TABLE pending_status_notifications (
    id UUID PRIMARY KEY,
    ticket_id UUID NOT NULL,           -- التذكرة
    agent_id UUID NOT NULL,            -- الوكيل الذي طلب التعليق
    reason TEXT NOT NULL,              -- سبب التعليق
    team_id UUID,                      -- الفريق
    manager_id UUID,                   -- المدير المسؤول
    
    -- إجراء المدير
    action VARCHAR(20),                -- 'rejected' | 'reassigned' | NULL
    action_by UUID,                    -- من قام بالإجراء
    action_notes TEXT,                 -- ملاحظات الإجراء
    new_assignee_id UUID,              -- الوكيل الجديد (في حالة الإسناد)
    
    created_at TIMESTAMPTZ,
    reviewed_at TIMESTAMPTZ
);
```

---

## صلاحيات المدير | Manager Permissions

### إجراءات المدير الحصرية | Manager-Only Actions

| الإجراء | Action | الوصف |
|---------|--------|-------|
| إعادة فتح التذكرة المغلقة | Reopen closed ticket | مع تقديم سبب |
| إغلاق قسري | Force close | إغلاق أي تذكرة غير محلولة |
| رفض طلب التعليق | Reject pending request | إعادة التذكرة للمعالجة |
| إعادة إسناد التذكرة | Reassign ticket | نقل لوكيل آخر في الفريق |

### لوحة مراجعة المدير | Manager Review Panel

تظهر في لوحة تحكم المدير وتعرض:
- جميع التذاكر المعلقة في الفرق المُدارة
- اسم الوكيل الذي طلب التعليق
- سبب التعليق
- وقت الطلب
- أزرار الرفض وإعادة الإسناد

---

## المكونات التقنية | Technical Components

### 1. قاعدة البيانات | Database

#### الهجرة الرئيسية
```
supabase/migrations/20260110000003_agent_status_control.sql
```

#### الدوال المُعدّلة/المُنشأة
| الدالة | الوظيفة |
|--------|---------|
| `transition_ticket_status` | التحقق من صلاحيات الانتقال |
| `get_pending_status_notifications` | جلب طلبات التعليق للمدير |
| `review_pending_status` | إجراء المدير (رفض/إسناد) |

### 2. API Endpoints

| Method | Endpoint | الوظيفة |
|--------|----------|---------|
| GET | `/api/manager/pending-status-notifications` | جلب طلبات التعليق |
| POST | `/api/manager/pending-status-notifications/[id]/review` | رفض/إعادة إسناد |
| POST | `/api/tickets/[id]/status` | تغيير حالة التذكرة |

### 3. مكونات الواجهة الأمامية | Frontend Components

| المكون | الموقع | الوظيفة |
|--------|--------|---------|
| `PendingReasonDialog` | `components/tickets/pending-reason-dialog.tsx` | حوار إدخال سبب التعليق |
| `PendingStatusReviewPanel` | `components/manager/pending-status-review-panel.tsx` | لوحة مراجعة المدير |

### 4. تعديلات صفحة تذكرة الوكيل

```
apps/admin/app/(agent)/agent-tickets/[id]/page.tsx
```

التغييرات:
- `getAgentAllowedStatuses()` - تصفية الحالات المسموحة
- `isReadOnlyForAgent` - التحقق من حالة القراءة فقط
- عرض badge بدلاً من dropdown للتذاكر المغلقة/المحلولة
- فتح `PendingReasonDialog` عند اختيار "معلقة"

---

## API Reference

### GET /api/manager/pending-status-notifications

جلب جميع طلبات التعليق للفرق التي يديرها المدير.

**Response:**
```json
{
    "success": true,
    "notifications": [
        {
            "id": "uuid",
            "ticket_id": "uuid",
            "ticket_number": "85",
            "ticket_subject": "مشكلة في الحجز",
            "agent_id": "uuid",
            "agent_name": "أحمد محمد",
            "reason": "بانتظار رد العميل على الإيميل",
            "team_name": "الدعم الفني",
            "created_at": "2026-01-10T10:00:00Z"
        }
    ]
}
```

### POST /api/manager/pending-status-notifications/[id]/review

رفض أو إعادة إسناد طلب تعليق.

**Request Body:**
```json
{
    "action": "reject",  // or "reassign"
    "notes": "يرجى متابعة العميل قبل التعليق",
    "new_assignee_id": "uuid"  // مطلوب فقط مع reassign
}
```

**Response:**
```json
{
    "success": true,
    "result": {
        "success": true,
        "action": "reject",
        "ticket_id": "uuid"
    }
}
```

### POST /api/tickets/[id]/status

تغيير حالة التذكرة مع التحقق من الصلاحيات.

**Request Body:**
```json
{
    "new_status": "pending",
    "reason": "بانتظار معلومات إضافية من العميل"
}
```

**Possible Errors (Arabic):**
```json
{
    "error": "التذاكر المغلقة للقراءة فقط. لا يمكن تغيير حالتها."
}
```

---

## ملخص القواعد | Rules Summary

### للوكيل | For Agent

```
✅ open → in_progress (عند الإسناد)
✅ in_progress → pending (مع سبب)
✅ in_progress → solved (مع ملخص الحل 30+ حرف)
✅ pending → in_progress (استئناف)
✅ pending → solved (مع ملخص الحل)

❌ in_progress → open (ممنوع)
❌ solved → أي حالة (انتظار العميل)
❌ closed → أي حالة (للقراءة فقط)
```

### للمدير | For Manager

```
✅ جميع انتقالات الوكيل
✅ closed → open/in_progress (مع سبب)
✅ أي حالة → closed (إغلاق قسري مع سبب)
✅ رفض طلب التعليق
✅ إعادة إسناد التذكرة
```

### للعميل | For Client

```
✅ solved → closed (قبول الحل)
✅ solved → in_progress (رفض الحل مع سبب 20+ حرف)
```

---

## تاريخ التحديث | Update History

| التاريخ | الإصدار | التغييرات |
|--------|---------|-----------|
| 2026-01-10 | 1.0 | الإصدار الأولي - نظام التحكم في حالة التذاكر |
