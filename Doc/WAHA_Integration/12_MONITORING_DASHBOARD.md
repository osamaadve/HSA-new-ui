# 12 — WhatsApp Compliance Monitoring Dashboard

> **System admin** cross-tenant monitoring dashboard for real-time visibility into WAHA compliance, health, and behavioral patterns across **all tenants**.
>
> Follows the admin system pattern: `(admin)` route group → `systemAdminNavigation` sidebar → `withPermissionCheck` API routes → cross-tenant RPCs.
> The manager gets a **simplified read-only** per-tenant view derived from the same components (see section 11).

---

## Dashboard Location & Access

| Property          | Value                                                                     |
| ----------------- | ------------------------------------------------------------------------- |
| **Route**         | `/whatsapp-monitoring` under `app/(admin)/` layout                        |
| **Access**        | System admin only — `withPermissionCheck('whatsapp_monitoring.view')`     |
| **Sidebar**       | Added to `systemAdminNavigation` in `lib/navigation.tsx`                  |
| **Page metadata** | Added to `admin-shell.tsx` `pageMetadata` object                          |
| **Permission**    | `whatsapp_monitoring.view` (read), `whatsapp_monitoring.manage` (actions) |

---

## 1. Dashboard Layout — Two Levels

The dashboard has two navigation levels:

- **Level 1 — Cross-Tenant Overview** (default): Summary strip + tenant table + aggregated alerts
- **Level 2 — Tenant Detail Drill-Down**: Click a tenant row → full per-tenant detail with 4 tabs

### Level 1 Wireframe: Cross-Tenant Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│  مراقبة واتساب — نظرة عامة على جميع المستأجرين                         │
│  WhatsApp Monitoring — All Tenants Overview                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐  ┌──────────┐  │
│  │ إجمالي WAHA   │  │ 🟢 سليم       │  │ 🟡 تحذير      │  │ 🔴 حرج   │  │
│  │   12 مستأجر   │  │   9 مستأجرين  │  │   2 مستأجرين  │  │ 1 مستأجر │  │
│  └───────────────┘  └───────────────┘  └───────────────┘  └──────────┘  │
│                                                                          │
│  [🔍 بحث]  [حالة: الكل ▼]  [خطر الحظر: الكل ▼]  [الترتيب: الخطر ▼]   │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ المستأجر  │ النقاط │ خطر الحظر │ الجلسة  │ التهيئة │ اليوم │ تنبيه │  │
│  ├───────────┼────────┼───────────┼─────────┼─────────┼───────┼───────┤  │
│  │ شركة أ    │ 🟢 92  │ 🟢 12     │ 🟢 متصل │ أسبوع 3 │ 34/50 │  0   │  │
│  │ شركة ب    │ 🟡 68  │ 🟡 45     │ 🟢 متصل │ إنتاج   │ 180/200│ 2   │  │
│  │ شركة ج    │ 🔴 41  │ 🔴 72     │ 🔴 منقطع │ أسبوع 1 │ 8/10  │  5   │  │
│  │ ...        │        │           │         │         │       │       │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  ─── آخر التنبيهات (جميع المستأجرين) ──────────────────────────────── │
│  🔴 شركة ج  14:32  خطر حظر حرج — تم إيقاف الإرسال تلقائيًا           │
│  🟡 شركة ب  13:45  اقتراب من حد الإرسال اليومي (90%)                  │
│  🟢 شركة أ  12:00  إعادة اتصال ناجحة                                  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### Level 2 Wireframe: Tenant Detail Drill-Down

Clicking a tenant row navigates to `/whatsapp-monitoring/[tenantId]`:

```
┌─────────────────────────────────────────────────────────────────────────┐
│  ← العودة للنظرة العامة     مراقبة واتساب — شركة أ                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐     │
│  │                    TOP BAR: COMPLIANCE SCORE                    │     │
│  │  [🟢 92/100]  Ban Risk: [🟢 Low 12/100]  Session: [🟢 Connected]│    │
│  │  Warmup: [Week 3 — 67%]  Daily: [34/50 remaining]              │     │
│  └─────────────────────────────────────────────────────────────────┘     │
│                                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐   │
│  │ Tab 1:       │  │ Tab 2:       │  │ Tab 3:       │  │ Tab 4:     │   │
│  │ Overview     │  │ Ban Triggers │  │ Technical    │  │ Alerts     │   │
│  └──────────────┘  └──────────────┘  └──────────────┘  └────────────┘   │
│                                                                          │
│  [Active Tab Content Below]                                              │
│                                                                          │
│  [ إعدادات الامتثال لهذا المستأجر ↗ ]   ← Link to doc 13 settings tab  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Level 1 — Cross-Tenant Summary Strip

Always visible at the top of the overview page. Aggregates health across all active WAHA tenants.

### Component: `CrossTenantSummaryStrip`

```tsx
interface CrossTenantSummaryStripProps {
  totalWahaTenants: number;
  healthyCount: number; // compliance score ≥ 80
  warningCount: number; // compliance score 60-79
  criticalCount: number; // compliance score < 60
  totalUnacknowledgedAlerts: number;
  disconnectedSessions: number;
}
```

**4 Summary Cards:**

| Card               | Display         | Color Logic                  |
| ------------------ | --------------- | ---------------------------- |
| Total WAHA Tenants | Count with icon | Neutral blue                 |
| Healthy (سليم)     | Count + `✓`     | Green                        |
| Warning (تحذير)    | Count + `⚠`     | Yellow (pulse if > 0)        |
| Critical (حرج)     | Count + `✕`     | Red (pulse animation if > 0) |

---

## 3. Level 1 — Tenant Compliance Table

Main view. Sortable, filterable table showing every active WAHA tenant at a glance.

### Component: `TenantComplianceTable`

```tsx
interface TenantComplianceRow {
  tenantId: string;
  tenantName: string;
  complianceScore: number; // 0-100
  banRiskScore: number; // 0-100
  sessionStatus: "connected" | "disconnected" | "qr_needed";
  warmupPhase: string; // label: "أسبوع 3", "إنتاج", etc.
  dailyUsage: { sent: number; limit: number };
  unacknowledgedAlerts: number;
  lastAlertSeverity: "info" | "warning" | "error" | "critical" | null;
  lastHealthCheck: string; // ISO timestamp
}
```

**Table Columns:**

| Column            | Content                           | Sortable | Color Logic                       |
| ----------------- | --------------------------------- | -------- | --------------------------------- |
| المستأجر (Tenant) | Tenant name (clickable → Level 2) | ✅ A-Z   |                                   |
| نقاط الامتثال     | Score badge `92/100`              | ✅ desc  | Green ≥80, Yellow ≥60, Red <60    |
| خطر الحظر         | Risk badge `12/100`               | ✅ desc  | Green ≤20, Yellow ≤50, Red >50    |
| الجلسة            | Status icon + label               | ✅       | Green/Yellow/Red per status       |
| التهيئة           | Phase label + progress            | ✅       | Blue gradient                     |
| الاستخدام اليومي  | `34/50` with mini bar             | ✅       | Green <70%, Yellow <90%, Red ≥90% |
| التنبيهات         | Unack'd count badge               | ✅ desc  | Red badge if > 0                  |
| آخر فحص           | Relative time `منذ 3 دقائق`       | ✅       | Red if > 10 min stale             |

**Filters:**

- **بحث (Search):** By tenant name
- **الحالة (Status):** All / Healthy / Warning / Critical
- **الجلسة (Session):** All / Connected / Disconnected / QR Needed
- **التهيئة (Warmup):** All / Warming Up / Production

**Bulk Actions** (require `whatsapp_monitoring.manage` permission):

- **إيقاف إرسال مستأجر** — Pause sends for a selected tenant
- **تخطي التهيئة** — Override warmup for a selected tenant
- **إعادة تشغيل الجلسة** — Restart WAHA session for a selected tenant

---

## 4. Level 1 — Cross-Tenant Alert Feed

Below the table: scrollable feed of the most recent alerts across all tenants, sorted by time.

```
─── آخر التنبيهات (جميع المستأجرين) ────────────────────────────────
🔴 CRITICAL  شركة ج   14:32  خطر حظر حرج (72/100) — إيقاف إرسال تلقائي
🟡 WARNING   شركة ب   13:45  اقتراب من حد الإرسال اليومي (90%)
🟢 INFO      شركة أ   12:00  إعادة اتصال جلسة ناجحة
🔴 CRITICAL  شركة ج   11:15  جلسة منقطعة — محاولة إعادة تشغيل 1/3
🟡 WARNING   شركة د   10:30  توقيع webhook غير صالح — تم رفض الطلب
```

Each alert row shows tenant name, making it easy to see which tenant needs attention. Clicking an alert navigates to that tenant's detail page (Level 2) Alerts tab.

---

## 5. Level 2 — Tenant Detail View

When admin clicks a tenant row, they see the full per-tenant compliance detail at `/whatsapp-monitoring/[tenantId]`. A "← العودة للنظرة العامة" back link returns to Level 1.

The detail page receives the `tenantId` from the URL and fetches data using the same per-tenant RPCs, but through admin API routes (not manager routes).

### 5.1 Top Bar — Compliance Score Strip

Always visible. Shows at-a-glance health of this specific tenant's WhatsApp integration.

#### Component: `ComplianceScoreBar`

```tsx
interface ComplianceScoreBarProps {
  tenantName: string;
  overallScore: number; // 0-100
  banRiskScore: number; // 0-100
  sessionStatus: "connected" | "disconnected" | "qr_needed";
  warmupPhase: {
    label: string; // "الأسبوع الأول" etc.
    percentComplete: number; // 0-100
    isWarmingUp: boolean;
  };
  dailyUsage: {
    sent: number;
    limit: number;
  };
  unacknowledgedAlerts: number;
}
```

**Visual Design:**

| Metric           | Display                        | Color Logic                                  |
| ---------------- | ------------------------------ | -------------------------------------------- |
| Compliance Score | Large circular gauge `92/100`  | Green ≥80, Yellow ≥60, Red <60               |
| Ban Risk         | Shield icon + score            | Green ≤20, Yellow ≤50, Red >50               |
| Session Status   | Wifi icon + status badge       | Green=connected, Yellow=QR, Red=disconnected |
| Warmup Phase     | Progress bar + label           | Blue gradient, full green when complete      |
| Daily Usage      | `34/50` with mini progress bar | Green <70%, Yellow <90%, Red ≥90%            |
| Alerts           | Bell icon + red badge count    | Pulse animation if unacknowledged            |

### 5.2 Tab 1: Overview

#### 5.2.1 Category Score Breakdown

Radar chart or horizontal bar chart showing all 7 compliance categories:

```
المحاكاة البشرية (Humanization)     ████████████████████░░  95%
الالتزام بالحدود (Rate Compliance)   ██████████████████░░░░  85%
أمان المحتوى (Content Safety)        ████████████████████░░  92%
الأمان التقني (Security)             ████████████████████░░  98%
صحة الجلسة (Session Health)          ████████████████████░░  100%
نسبة التسليم (Delivery Rate)         ████████████████░░░░░░  78%
التهيئة التدريجية (Warmup)           ██████████████░░░░░░░░  67%
```

#### 5.2.2 Key Metrics Cards (4 cards in a row)

```
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ رسائل اليوم      │  │ نسبة التسليم      │  │ متوسط التأخير    │  │ جهات فريدة       │
│ Today's Messages  │  │ Delivery Rate     │  │ Avg Delay        │  │ Unique Contacts  │
│                   │  │                   │  │                   │  │                   │
│    34 / 50        │  │    96.2%          │  │    2.3s           │  │     18            │
│  ▲ 12% vs yday   │  │  ▼ 1.8% vs yday  │  │  ✓ in range      │  │  ▲ 3 new today   │
└──────────────────┘  └──────────────────┘  └──────────────────┘  └──────────────────┘
```

#### 5.2.3 Activity Timeline (Last 24 Hours)

Stacked area chart:

- **Blue line:** Messages received (inbound)
- **Green line:** Messages sent (outbound)
- **Red dots:** Failed deliveries
- **Yellow bars:** Rate limit hits
- **Gray zone:** Quiet hours (shaded based on tenant's configured quiet hours from doc 13 settings)

#### 5.2.4 Recent Compliance Events

Scrollable list of last 20 events with severity badges:

```
🔴 CRITICAL  14:32  webhook_invalid_signature — توقيع webhook غير صالح
🟡 WARNING   14:15  burst_blocked — 5 رسائل في 60 ثانية (محظور)
🟢 INFO      14:10  humanization.complete — تأخير 2.1s قبل الإرسال
🟢 INFO      14:08  delivery.read — رسالة مقروءة ✓✓
```

### 5.3 Tab 2: Ban Triggers Monitor

#### 5.3.1 Ban Risk Score History

Line chart showing `banRiskScore` over the last 7 days:

- Green zone: 0-20 (safe)
- Yellow zone: 20-50 (caution)
- Red zone: 50+ (danger)
- Critical line at 70 (auto-pause threshold from tenant settings)

#### 5.3.2 Active Patterns Detected

| #   | النمط            | الشدة    | التفاصيل                     | زيادة الخطر | آخر اكتشاف   |
| --- | ---------------- | -------- | ---------------------------- | ----------- | ------------ |
| 1   | رسائل متطابقة    | 🔴 عالي  | 4 رسائل متطابقة لجهات مختلفة | +25         | منذ 5 دقائق  |
| 2   | إرسال بلا محاكاة | 🟡 متوسط | رسالة واحدة بدون sendSeen    | +20         | منذ 15 دقيقة |

#### 5.3.3 Ban Trigger Checklist

Live checklist with real-time status for each ban trigger:

```
✅ لا يوجد إرسال لجهات لم تراسلنا أولاً (Unsolicited Messages)
    آخر فحص: منذ 2 دقيقة — 0 انتهاكات اليوم

✅ لا يوجد رسائل متطابقة متكررة (Duplicate Content)
    آخر فحص: منذ 2 دقيقة — 0 انتهاكات اليوم

⚠️ سرعة الإرسال مرتفعة نسبيًا (Rapid Sends)
    آخر فحص: منذ 2 دقيقة — 1 تحذير اليوم (14:15)

✅ الالتزام بساعات الهدوء (Quiet Hours)
✅ كل الرسائل تُقرأ قبل الرد (Read Receipts)
✅ محاكاة الكتابة قبل كل رسالة (Typing Simulation)
✅ لا يوجد محتوى ترويجي مكثف (Promotional Content)
✅ الحساب ضمن حدود التهيئة (Warmup Compliance)
```

#### 5.3.4 Warm-up Progress

```
التهيئة التدريجية (Warm-up Progress)
═══════════════════════════════════════════

الأسبوع 1          الأسبوع 2          الأسبوع 3          الأسبوع 4          الإنتاج
10 رسالة/يوم       25 رسالة/يوم       50 رسالة/يوم       100 رسالة/يوم      200 رسالة/يوم
████████████        ████████████        ████████░░░░        ░░░░░░░░░░░░        ░░░░░░░░░░░░
✓ مكتمل            ✓ مكتمل            ← الحالي (يوم 18)   قادم                قادم

[ تخطي التهيئة ]  ← Admin override (require whatsapp_monitoring.manage)
```

Phase labels and limits come from the tenant's compliance settings (doc 13 `warmup.phases`).

#### 5.3.5 Per-Contact Frequency Heatmap

Grid showing message frequency per contact (last 7 days):

```
الجهة              اليوم   أمس    -2     -3     -4     -5     -6
+966501234567      ██      ░░     ██     ░░     █░     ░░     ░░     (5 msgs)
+966509876543      ████    ██     ██     ██     ██     █░     ░░     (12 msgs) ⚠️
+966507771234      █░      ░░     ░░     █░     ░░     ░░     ░░     (2 msgs)
```

### 5.4 Tab 3: Technical Monitor

#### 5.4.1 WAHA Server Health

```
┌─────────────────────────────────────────────────────────────┐
│  خادم WAHA — حالة الخادم                                    │
│                                                              │
│  العنوان: https://waha.example.com     الإصدار: 2025.1.0    │
│  الحالة: 🟢 متصل     آخر ping: منذ 45 ثانية                 │
│  الجلسة: default     المحرك: NOWEB                           │
│  وقت التشغيل: 14 يوم 3 ساعات                                │
│                                                              │
│  [Ping Now]  [Restart Session]  [View Logs]                  │
└─────────────────────────────────────────────────────────────┘
```

Action buttons require `whatsapp_monitoring.manage` permission.

#### 5.4.2 Webhook Verification History

Last 50 webhook requests:

| الوقت | الحدث       | التوقيع       | النتيجة  | وقت المعالجة |
| ----- | ----------- | ------------- | -------- | ------------ |
| 14:32 | message     | sha256=a3f... | ✅ صالح  | 245ms        |
| 14:31 | message.ack | sha256=b2e... | ✅ صالح  | 12ms         |
| 14:15 | message     | (مفقود)       | ❌ مرفوض | 2ms          |

#### 5.4.3 Architecture Anti-Pattern Detection

```
WAHA Server Security:
✅ لوحة تحكم WAHA معطلة    ⚠️ لم يتم التحقق من IP whitelist
✅ مفتاح API قوي (32+ حرف)  ✅ HTTPS مُفعّل

Webhook Security:
✅ التحقق من HMAC مُفعّل    ✅ حجم الطلبات ضمن الحدود
⚠️ لا يوجد rate limiting على الـ webhook endpoint

Tenant Isolation:
✅ اسم جلسة فريد            ✅ webhook secret فريد
✅ بيانات الاعتماد مشفرة

Message Processing:
✅ Message deduplication     ✅ Async processing (200 before handling)
✅ Retry with backoff        ⚠️ Media messages غير مدعومة
```

#### 5.4.4 Message Queue Status & Rate Limit Gauge

```
قائمة الانتظار:  في الانتظار: 3 | قيد الإرسال: 1 | فشل: 0 | مكتمل اليوم: 34
الحدود:  في الدقيقة: 2/5  |  في الساعة: 18/30  |  في اليوم: 34/50
```

### 5.5 Tab 4: Alerts & History

#### 5.5.1 Active Alerts (Unacknowledged)

```
┌────────────────────────────────────────────────────────────────────┐
│ 🔴 CRITICAL — تحذير أمني: توقيع webhook غير صالح                  │
│    14:32 — IP: 203.0.113.42 — الإجراء: تم رفض الطلب              │
│    [ ✓ تم الاطلاع ]  [ تفاصيل ]                                  │
├────────────────────────────────────────────────────────────────────┤
│ 🟡 WARNING — اقتراب من حد الإرسال اليومي                         │
│    13:45 — 80% من الحد اليومي (40/50)                            │
│    [ ✓ تم الاطلاع ]  [ تجاهل ]                                   │
└────────────────────────────────────────────────────────────────────┘
```

#### 5.5.2 Alert History (filterable)

**Filters:** Severity | Date range | Type | Acknowledged/All

| الوقت | النوع            | الشدة | الرسالة        | الإجراء    | الحالة     |
| ----- | ---------------- | ----- | -------------- | ---------- | ---------- |
| 14:32 | webhook_invalid  | 🔴    | توقيع غير صالح | رفض تلقائي | غير مقروء  |
| 13:45 | daily_limit_near | 🟡    | 80% من الحد    | إشعار فقط  | تم الاطلاع |

#### 5.5.3 Alert Settings Link

The alert configuration is managed via the **compliance settings tab** (doc 13). A prominent link is displayed:

```
┌─────────────────────────────────────────────────────────────────┐
│ ℹ️ إعدادات التنبيهات تُدار من إعدادات الامتثال لهذا المستأجر  │
│    [ فتح إعدادات الامتثال ↗ ]                                  │
└─────────────────────────────────────────────────────────────────┘
```

This links to the tenant settings page → `whatsapp-compliance` tab (doc 13), avoiding the duplicate alert settings panel that was previously in the old doc 12. Alert configuration is a **single source of truth** in `compliance_settings` (see doc 13 section 9.2).

---

## 6. Admin Sidebar Integration

Add the monitoring page to `systemAdminNavigation` in `lib/navigation.tsx`:

```typescript
// lib/navigation.tsx — add to systemAdminNavigation array:
{
  label: "مراقبة واتساب",
  href: "/whatsapp-monitoring",
  icon: Activity,  // from lucide-react (or ShieldCheck)
  permission: "whatsapp_monitoring.view",
}
```

Add page metadata to `admin-shell.tsx`:

```typescript
// admin-shell.tsx — add to pageMetadata:
'/whatsapp-monitoring': {
  title: 'مراقبة واتساب',
  description: 'مراقبة امتثال وصحة واتساب عبر جميع المستأجرين',
  breadcrumbs: [
    { label: 'لوحة التحكم', href: '/dashboard' },
    { label: 'مراقبة واتساب' }
  ]
},
'/whatsapp-monitoring/[tenantId]': {
  title: 'تفاصيل مراقبة واتساب',
  description: 'مراقبة مفصلة لمستأجر محدد',
  breadcrumbs: [
    { label: 'لوحة التحكم', href: '/dashboard' },
    { label: 'مراقبة واتساب', href: '/whatsapp-monitoring' },
    { label: 'تفاصيل المستأجر' }
  ]
},
```

**Sidebar badge:** Show total unacknowledged alerts across all tenants as a red badge on the nav item. Use a lightweight polling hook or realtime subscription to keep this count fresh.

---

## 7. API Routes

All routes live under `/api/admin/whatsapp-monitoring/...` and use `withPermissionCheck` — NOT `withManagerContext`.

### 7.1 Cross-Tenant APIs (Level 1)

| Route                                                      | Method | Permission                 | Description                                   |
| ---------------------------------------------------------- | ------ | -------------------------- | --------------------------------------------- |
| `/api/admin/whatsapp-monitoring/overview`                  | GET    | `whatsapp_monitoring.view` | Summary counts + tenant table data            |
| `/api/admin/whatsapp-monitoring/alerts/cross-tenant`       | GET    | `whatsapp_monitoring.view` | Aggregated alerts from all tenants (last 50)  |
| `/api/admin/whatsapp-monitoring/alerts/cross-tenant/count` | GET    | `whatsapp_monitoring.view` | Total unack'd alert count (for sidebar badge) |

### 7.2 Per-Tenant APIs (Level 2)

| Route                                                         | Method | Permission                   | Description                                  |
| ------------------------------------------------------------- | ------ | ---------------------------- | -------------------------------------------- |
| `/api/admin/whatsapp-monitoring/[tenantId]/score`             | GET    | `whatsapp_monitoring.view`   | Compliance score + categories for one tenant |
| `/api/admin/whatsapp-monitoring/[tenantId]/ban-risk`          | GET    | `whatsapp_monitoring.view`   | Ban risk score + detected patterns           |
| `/api/admin/whatsapp-monitoring/[tenantId]/health`            | GET    | `whatsapp_monitoring.view`   | Latest health check results                  |
| `/api/admin/whatsapp-monitoring/[tenantId]/events`            | GET    | `whatsapp_monitoring.view`   | Compliance events (paginated, filtered)      |
| `/api/admin/whatsapp-monitoring/[tenantId]/alerts`            | GET    | `whatsapp_monitoring.view`   | Active and historical alerts                 |
| `/api/admin/whatsapp-monitoring/[tenantId]/alerts/[id]/ack`   | POST   | `whatsapp_monitoring.manage` | Acknowledge an alert                         |
| `/api/admin/whatsapp-monitoring/[tenantId]/warmup`            | GET    | `whatsapp_monitoring.view`   | Warmup state + phase info                    |
| `/api/admin/whatsapp-monitoring/[tenantId]/warmup/override`   | POST   | `whatsapp_monitoring.manage` | Skip warmup for this tenant                  |
| `/api/admin/whatsapp-monitoring/[tenantId]/rate-usage`        | GET    | `whatsapp_monitoring.view`   | Current rate limit consumption               |
| `/api/admin/whatsapp-monitoring/[tenantId]/activity`          | GET    | `whatsapp_monitoring.view`   | Message activity timeline (24h/7d)           |
| `/api/admin/whatsapp-monitoring/[tenantId]/contact-frequency` | GET    | `whatsapp_monitoring.view`   | Per-contact message frequency                |
| `/api/admin/whatsapp-monitoring/[tenantId]/webhook-log`       | GET    | `whatsapp_monitoring.view`   | Recent webhook verification log              |
| `/api/admin/whatsapp-monitoring/[tenantId]/queue`             | GET    | `whatsapp_monitoring.view`   | Message queue status                         |
| `/api/admin/whatsapp-monitoring/[tenantId]/ping`              | POST   | `whatsapp_monitoring.manage` | Trigger WAHA ping now                        |
| `/api/admin/whatsapp-monitoring/[tenantId]/pause-sends`       | POST   | `whatsapp_monitoring.manage` | Pause all outbound sends for this tenant     |
| `/api/admin/whatsapp-monitoring/[tenantId]/restart-session`   | POST   | `whatsapp_monitoring.manage` | Restart WAHA session for this tenant         |

### 7.3 Example Route — Cross-Tenant Overview

```typescript
// app/api/admin/whatsapp-monitoring/overview/route.ts

import { NextRequest, NextResponse } from "next/server";
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";

export const GET = withPermissionCheck(
  "whatsapp_monitoring.view",
  async (_request, { admin, supabase }) => {
    try {
      // Get all active WAHA tenants with their latest compliance data
      const { data, error } = await supabase.rpc(
        "get_cross_tenant_compliance_overview",
        {
          p_admin_tenant_ids: admin.assigned_tenant_ids, // null for super admin = all
        },
      );

      if (error) {
        console.error("Overview fetch error:", error);
        return NextResponse.json(
          { success: false, error: "Failed to fetch overview" },
          { status: 500 },
        );
      }

      return NextResponse.json({ success: true, data });
    } catch (error) {
      console.error("API Error:", error);
      return NextResponse.json(
        { success: false, error: "Internal server error" },
        { status: 500 },
      );
    }
  },
  { logAccess: true },
);
```

### 7.4 Example Route — Per-Tenant Detail

```typescript
// app/api/admin/whatsapp-monitoring/[tenantId]/score/route.ts

import { NextRequest, NextResponse } from "next/server";
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";

export const GET = withPermissionCheck(
  "whatsapp_monitoring.view",
  async (_request, { admin, supabase, ...routeParams }) => {
    try {
      const tenantId = (await routeParams.params)?.tenantId as string;

      // Tenant access is auto-checked by withPermissionCheck (assertTenantAccess)
      const [score, health, warmup, alertCount] = await Promise.all([
        supabase.rpc("get_latest_compliance_score", {
          p_tenant_id: tenantId,
          p_channel: "whatsapp",
        }),
        supabase.rpc("get_latest_health_check", {
          p_tenant_id: tenantId,
          p_channel: "whatsapp",
        }),
        supabase.rpc("get_warmup_state", { p_tenant_id: tenantId }),
        supabase.rpc("count_unacknowledged_alerts", {
          p_tenant_id: tenantId,
          p_channel: "whatsapp",
        }),
      ]);

      return NextResponse.json({
        success: true,
        data: {
          score: score.data?.[0] || null,
          health: health.data?.[0] || null,
          warmup: warmup.data?.[0] || null,
          unacknowledgedAlerts: alertCount.data || 0,
        },
      });
    } catch (error) {
      console.error("API Error:", error);
      return NextResponse.json(
        { success: false, error: "Internal server error" },
        { status: 500 },
      );
    }
  },
);
```

---

## 8. Database — Cross-Tenant RPCs

### 8.1 New Cross-Tenant RPCs (Level 1)

These RPCs iterate across tenant schemas to aggregate compliance data. They are **admin-only** (SECURITY DEFINER, granted to `service_role`).

| RPC                                        | Parameters                    | Returns | Description                                                                                                                                                     |
| ------------------------------------------ | ----------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_cross_tenant_compliance_overview`     | `p_admin_tenant_ids UUID[]`   | Array   | For each active WAHA tenant: latest score, risk, session, warmup, daily usage, alert count. If `p_admin_tenant_ids` is NULL, returns all tenants (super admin). |
| `get_cross_tenant_alerts`                  | `p_admin_tenant_ids, p_limit` | Array   | Recent alerts across all tenants, ordered by created_at desc                                                                                                    |
| `count_cross_tenant_unacknowledged_alerts` | `p_admin_tenant_ids`          | Integer | Total unack'd alerts for sidebar badge                                                                                                                          |

#### Example: `get_cross_tenant_compliance_overview`

```sql
CREATE OR REPLACE FUNCTION public.get_cross_tenant_compliance_overview(
  p_admin_tenant_ids UUID[] DEFAULT NULL
)
RETURNS TABLE (
  tenant_id UUID,
  tenant_name TEXT,
  compliance_score INTEGER,
  ban_risk_score INTEGER,
  session_status TEXT,
  warmup_phase TEXT,
  daily_sent INTEGER,
  daily_limit INTEGER,
  unacknowledged_alerts INTEGER,
  last_health_check TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  tenant RECORD;
  result RECORD;
BEGIN
  -- Get all active WAHA tenants (filtered by admin access)
  FOR tenant IN
    SELECT t.id, t.name, t.schema_name
    FROM tenants t
    JOIN messaging_channels mc ON mc.tenant_id = t.id
    WHERE mc.provider_type = 'waha'
      AND mc.is_active = true
      AND t.status = 'active'
      AND (p_admin_tenant_ids IS NULL OR t.id = ANY(p_admin_tenant_ids))
    ORDER BY t.name
  LOOP
    -- Query each tenant's schema for latest compliance data
    EXECUTE format('
      SELECT
        (SELECT overall_score FROM %I.compliance_scores ORDER BY created_at DESC LIMIT 1) as score,
        (SELECT ban_risk_score FROM %I.compliance_scores ORDER BY created_at DESC LIMIT 1) as risk,
        (SELECT overall_status FROM %I.waha_health_checks ORDER BY created_at DESC LIMIT 1) as session,
        (SELECT current_phase FROM %I.waha_warmup_state LIMIT 1) as warmup,
        (SELECT created_at FROM %I.waha_health_checks ORDER BY created_at DESC LIMIT 1) as last_check,
        (SELECT COUNT(*) FROM %I.compliance_alerts WHERE acknowledged = false) as alerts,
        (SELECT COUNT(*) FROM %I.compliance_events
         WHERE event_type LIKE ''humanization.%%'' AND created_at >= CURRENT_DATE) as sent_today,
        (SELECT (settings->''rateLimits''->''dailyLimit''->''maxPerDay'')::int
         FROM %I.compliance_settings WHERE channel = ''whatsapp'') as configured_limit
    ', tenant.schema_name, tenant.schema_name, tenant.schema_name,
       tenant.schema_name, tenant.schema_name, tenant.schema_name,
       tenant.schema_name, tenant.schema_name)
    INTO result;

    tenant_id := tenant.id;
    tenant_name := tenant.name;
    compliance_score := COALESCE(result.score, 0);
    ban_risk_score := COALESCE(result.risk, 0);
    session_status := COALESCE(result.session, 'unknown');
    warmup_phase := COALESCE(result.warmup, 'unknown');
    daily_sent := COALESCE(result.sent_today, 0);
    daily_limit := COALESCE(result.configured_limit, 200); -- fallback to default
    unacknowledged_alerts := COALESCE(result.alerts, 0);
    last_health_check := result.last_check;
    RETURN NEXT;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_cross_tenant_compliance_overview TO service_role;
```

### 8.2 Existing Per-Tenant RPCs (Level 2)

These are the same RPCs used by the Compliance Engine (doc 11). They query within a single tenant schema.

| RPC                             | Parameters                                              | Returns    | Description                               |
| ------------------------------- | ------------------------------------------------------- | ---------- | ----------------------------------------- |
| `get_latest_compliance_score`   | `p_tenant_id, p_channel`                                | Single row | Most recent score                         |
| `get_compliance_score_history`  | `p_tenant_id, p_channel, p_days`                        | Array      | Score over time                           |
| `get_compliance_events`         | `p_tenant_id, p_channel, p_severity, p_limit, p_offset` | Array      | Paginated events                          |
| `get_latest_health_check`       | `p_tenant_id, p_channel`                                | Single row | Most recent health check                  |
| `get_compliance_alerts`         | `p_tenant_id, p_channel, p_acknowledged, p_limit`       | Array      | Filtered alerts                           |
| `acknowledge_compliance_alert`  | `p_tenant_id, p_alert_id, p_user_id`                    | Boolean    | Mark alert as ack'd                       |
| `count_unacknowledged_alerts`   | `p_tenant_id, p_channel`                                | Integer    | Badge count                               |
| `get_warmup_state`              | `p_tenant_id`                                           | Single row | Current warmup phase                      |
| `override_warmup`               | `p_tenant_id, p_user_id`                                | Boolean    | Skip warmup                               |
| `get_daily_rate_usage`          | `p_tenant_id`                                           | Single row | Current rate consumption                  |
| `get_message_activity`          | `p_tenant_id, p_channel, p_hours`                       | Array      | Hourly message counts                     |
| `get_contact_frequency`         | `p_tenant_id, p_channel, p_days`                        | Array      | Per-contact frequency                     |
| `get_webhook_log`               | `p_tenant_id, p_limit`                                  | Array      | Recent webhook verifications              |
| `get_active_waha_channels`      | (none)                                                  | Array      | All active WAHA tenants (for health cron) |
| `bulk_insert_compliance_events` | `p_events`                                              | Void       | Batch insert events                       |
| `store_health_check`            | `p_tenant_id, p_channel, p_checks, p_overall_status`    | UUID       | Store health check                        |

> **Note:** Doc 12 previously defined `get_alert_settings` and `update_alert_settings` RPCs. These are now **superseded** by doc 13's unified `admin_get_compliance_settings` / `admin_update_compliance_settings` RPCs — alert settings are part of the compliance settings JSONB (single source of truth).

---

## 9. Real-Time Updates

### 9.1 Level 1 — Cross-Tenant Polling

The overview page uses **polling** (every 30s) rather than realtime subscriptions, since subscribing to multiple tenant schemas simultaneously would be complex and resource-heavy:

```typescript
// hooks/use-cross-tenant-overview.ts
const { data, isLoading } = useSWR(
  "/api/admin/whatsapp-monitoring/overview",
  fetcher,
  { refreshInterval: 30_000 }, // Poll every 30 seconds
);
```

### 9.2 Level 2 — Per-Tenant Realtime

The detail page uses **Supabase Realtime** subscriptions scoped to the selected tenant's schema:

```typescript
// Subscribe to compliance_alerts for this specific tenant
const alertSubscription = supabase
  .channel(`compliance-alerts-${tenantId}`)
  .on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: tenantSchema,
      table: "compliance_alerts",
    },
    (payload) => {
      toast({
        variant:
          payload.new.severity === "critical" ? "destructive" : "default",
        title: payload.new.alert_type,
        description: payload.new.message,
      });
      refetchAlerts();
    },
  )
  .subscribe();

// Subscribe to health_checks for live status updates
const healthSubscription = supabase
  .channel(`health-checks-${tenantId}`)
  .on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: tenantSchema,
      table: "waha_health_checks",
    },
    (payload) => {
      setLatestHealth(payload.new);
    },
  )
  .subscribe();
```

---

## 10. Component File Structure

```
apps/admin/app/(admin)/whatsapp-monitoring/
├── page.tsx                                    # Level 1: Cross-tenant overview
├── [tenantId]/
│   └── page.tsx                                # Level 2: Per-tenant detail with 4 tabs
├── components/
│   ├── level-1/                                # Cross-tenant overview components
│   │   ├── CrossTenantSummaryStrip.tsx         # 4 aggregate metric cards
│   │   ├── TenantComplianceTable.tsx           # Sortable/filterable tenant table
│   │   └── CrossTenantAlertFeed.tsx            # Aggregated alert feed
│   ├── level-2/                                # Per-tenant detail components
│   │   ├── ComplianceScoreBar.tsx              # Top-bar score strip
│   │   ├── OverviewTab.tsx                     # Tab 1: Overview
│   │   │   ├── CategoryBreakdown.tsx           # Radar/bar chart of 7 categories
│   │   │   ├── MetricCards.tsx                 # 4 key metric cards
│   │   │   ├── ActivityTimeline.tsx            # 24h activity chart
│   │   │   └── RecentEvents.tsx               # Scrollable event list
│   │   ├── BanTriggersTab.tsx                  # Tab 2: Ban triggers
│   │   │   ├── BanRiskChart.tsx               # 7-day risk score chart
│   │   │   ├── PatternTable.tsx               # Detected patterns table
│   │   │   ├── ComplianceChecklist.tsx         # Live checklist
│   │   │   ├── WarmupProgress.tsx             # Warmup tracker
│   │   │   └── ContactFrequencyHeatmap.tsx    # Per-contact heatmap
│   │   ├── TechnicalTab.tsx                    # Tab 3: Technical monitor
│   │   │   ├── ServerHealth.tsx               # WAHA server status card
│   │   │   ├── WebhookLog.tsx                # Webhook verification table
│   │   │   ├── AntiPatternChecklist.tsx       # Architecture checks
│   │   │   └── QueueAndRateStatus.tsx         # Queue + rate gauge
│   │   └── AlertsTab.tsx                       # Tab 4: Alerts
│   │       ├── ActiveAlerts.tsx               # Unacknowledged alerts
│   │       └── AlertHistory.tsx               # Filterable history table
│   └── shared/                                 # Shared between Level 1 and Level 2
│       ├── StatusBadge.tsx                     # Colored status badges
│       ├── ScoreGauge.tsx                      # Circular score gauge
│       └── AlertSeverityIcon.tsx              # Severity-colored alert icons
├── hooks/
│   ├── use-cross-tenant-overview.ts            # SWR: polling cross-tenant data
│   ├── use-tenant-compliance-score.ts          # SWR + realtime: per-tenant score
│   ├── use-compliance-events.ts                # Paginated events
│   ├── use-compliance-alerts.ts                # Alerts with realtime
│   └── use-warmup-state.ts                     # Warmup phase data
└── lib/
    └── monitoring-types.ts                     # Shared types for both levels
```

---

## 11. Manager Simplified View

The tenant **manager** sees a **read-only, simplified** version of their own tenant's compliance dashboard. This reuses the **Level 2 components** but:

- Lives at `/manager-whatsapp-monitoring` under `app/(manager)/` layout
- Uses `withManagerContext` (tenant-scoped, not cross-tenant)
- API routes under `/api/manager/whatsapp-monitoring/...`
- **No bulk actions** (pause sends, restart session, override warmup) — managers can only view
- **No alert settings editing** — managed by system admin via doc 13
- Sidebar entry in `supportManagerNavigation`:

```typescript
// lib/navigation.tsx — add to supportManagerNavigation array:
{
  label: "مراقبة واتساب",
  href: "/manager-whatsapp-monitoring",
  icon: Activity,
  // Badge count from use-compliance-alerts hook
}
```

### Manager API Routes

| Route                                              | Method | Description                          |
| -------------------------------------------------- | ------ | ------------------------------------ |
| `/api/manager/whatsapp-monitoring/score`           | GET    | Score + health + warmup (own tenant) |
| `/api/manager/whatsapp-monitoring/events`          | GET    | Compliance events (paginated)        |
| `/api/manager/whatsapp-monitoring/alerts`          | GET    | Alerts for own tenant                |
| `/api/manager/whatsapp-monitoring/alerts/[id]/ack` | POST   | Acknowledge alert (own tenant only)  |
| `/api/manager/whatsapp-monitoring/activity`        | GET    | Message activity timeline            |

These routes wrap `withManagerContext` and reuse the same per-tenant RPCs from section 8.2 — the only difference is the auth wrapper and that `tenantId` comes from the manager's context (not a URL param).

### Component Reuse

```
apps/admin/app/(manager)/manager-whatsapp-monitoring/
├── page.tsx     # Imports Level 2 components from (admin) path
│                # Passes isReadOnly={true} to hide action buttons
└── (no [tenantId] subfolder — manager sees only their own tenant)
```

The Level 2 components accept an `isReadOnly?: boolean` prop that hides action buttons (Ping Now, Restart Session, Override Warmup, Pause Sends) when the viewer is a manager.

---

## 12. Implementation Priority

| Phase  | Component                                     | Effort   | Value                    |
| ------ | --------------------------------------------- | -------- | ------------------------ |
| **P0** | Compliance Engine (guards + metrics) — doc 11 | 3-4 days | Critical — prevents bans |
| **P0** | DB tables (events, scores, alerts, warmup)    | 1 day    | Required for engine      |
| **P1** | Cross-tenant overview RPC + API route         | 1 day    | Admin visibility         |
| **P1** | Level 1: Summary strip + Tenant table         | 2 days   | Admin overview           |
| **P1** | Level 1: Cross-tenant alert feed              | 0.5 day  | Cross-tenant alerts      |
| **P1** | Level 2: Score bar + Overview tab             | 2 days   | Per-tenant detail        |
| **P1** | Level 2: Ban Triggers tab                     | 2 days   | Actionable insights      |
| **P1** | Alert system + notifications                  | 2 days   | Proactive protection     |
| **P2** | Level 2: Technical tab                        | 1-2 days | DevOps visibility        |
| **P2** | Health Check cron function                    | 1 day    | Automated monitoring     |
| **P2** | Level 2: Alerts tab                           | 1 day    | Alert management         |
| **P2** | Manager simplified view (reuse Level 2)       | 1 day    | Manager visibility       |
| **P3** | Contact frequency heatmap                     | 1 day    | Analytics                |
| **P3** | Admin sidebar integration + badge polling     | 0.5 day  | Navigation               |
| **P3** | Bulk admin actions (pause/restart/override)   | 1 day    | Convenience              |
| **P3** | External webhook alerts (Slack/Discord)       | 0.5 day  | Integration              |

**Total estimated effort: 18-23 developer days** (includes compliance engine from `11_COMPLIANCE_ENGINE.md`)

---

## Related Documents

- **`11_COMPLIANCE_ENGINE.md`** — Runtime enforcement system (guards, monitors, alerts) that this dashboard visualizes.
- **`13_ADMIN_COMPLIANCE_SETTINGS.md`** — Per-tenant admin UI for customizing all compliance parameters. The monitoring dashboard **reads** these settings to display current configuration (warmup phases, daily limits, alert channels) alongside live metrics. Alert settings from doc 13 are the **single source of truth** — the monitoring dashboard links to the settings tab rather than providing a duplicate configuration panel.
