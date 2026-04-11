# 12 — Monitoring Dashboard

> Admin UI for real-time visibility into WAHA compliance, health, and behavioral patterns.

---

## Dashboard Location

**Route:** `/manager-whatsapp-monitoring` (new manager page)

**Access:** Manager role only (uses `withManagerContext`)

---

## 1. Dashboard Layout

```
┌─────────────────────────────────────────────────────────────────────────┐
│  مراقبة واتساب — لوحة الامتثال                                          │
│  WhatsApp Monitoring — Compliance Dashboard                              │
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
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Top Bar — Compliance Score Strip

Always visible at the top. Shows at-a-glance health of the WhatsApp integration.

### Component: `ComplianceScoreBar`

```tsx
interface ComplianceScoreBarProps {
  overallScore: number          // 0-100
  banRiskScore: number          // 0-100
  sessionStatus: 'connected' | 'disconnected' | 'qr_needed'
  warmupPhase: {
    label: string               // "الأسبوع الأول" etc.
    percentComplete: number     // 0-100
    isWarmingUp: boolean
  }
  dailyUsage: {
    sent: number
    limit: number
  }
  unacknowledgedAlerts: number
}
```

**Visual Design:**

| Metric | Display | Color Logic |
|--------|---------|-------------|
| Compliance Score | Large circular gauge `92/100` | Green ≥80, Yellow ≥60, Red <60 |
| Ban Risk | Shield icon + score | Green ≤20, Yellow ≤50, Red >50 |
| Session Status | Wifi icon + status badge | Green=connected, Yellow=QR, Red=disconnected |
| Warmup Phase | Progress bar + label | Blue gradient, full green when complete |
| Daily Usage | `34/50` with mini progress bar | Green <70%, Yellow <90%, Red ≥90% |
| Alerts | Bell icon + red badge count | Pulse animation if unacknowledged |

---

## 3. Tab 1: Overview

### 3.1 Category Score Breakdown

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

### 3.2 Key Metrics Cards (4 cards in a row)

```
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ رسائل اليوم      │  │ نسبة التسليم      │  │ متوسط التأخير    │  │ جهات فريدة       │
│ Today's Messages  │  │ Delivery Rate     │  │ Avg Delay        │  │ Unique Contacts  │
│                   │  │                   │  │                   │  │                   │
│    34 / 50        │  │    96.2%          │  │    2.3s           │  │     18            │
│  ▲ 12% vs yday   │  │  ▼ 1.8% vs yday  │  │  ✓ in range      │  │  ▲ 3 new today   │
└──────────────────┘  └──────────────────┘  └──────────────────┘  └──────────────────┘
```

### 3.3 Activity Timeline (Last 24 Hours)

Stacked area chart showing:
- **Blue line:** Messages received (inbound)
- **Green line:** Messages sent (outbound)
- **Red dots:** Failed deliveries
- **Yellow bars:** Rate limit hits
- **Gray zone:** Quiet hours (9PM-8AM shaded)

### 3.4 Recent Compliance Events

Scrollable list of last 20 events with severity badges:

```
🔴 CRITICAL  14:32  webhook_invalid_signature — توقيع webhook غير صالح
🟡 WARNING   14:15  burst_blocked — 5 رسائل في 60 ثانية (محظور)
🟢 INFO      14:10  humanization.complete — تأخير 2.1s قبل الإرسال
🟢 INFO      14:08  delivery.read — رسالة مقروءة ✓✓
```

---

## 4. Tab 2: Ban Triggers Monitor

### 4.1 Ban Risk Score History

Line chart showing `banRiskScore` over the last 7 days:
- Green zone: 0-20 (safe)
- Yellow zone: 20-50 (caution)
- Red zone: 50+ (danger)
- Critical line at 70 (auto-pause threshold)

### 4.2 Active Patterns Detected

Table of currently detected negative patterns:

| # | النمط | الشدة | التفاصيل | زيادة الخطر | آخر اكتشاف |
|---|-------|-------|----------|-------------|-------------|
| 1 | رسائل متطابقة | 🔴 عالي | 4 رسائل متطابقة لجهات مختلفة | +25 | منذ 5 دقائق |
| 2 | إرسال بلا محاكاة | 🟡 متوسط | رسالة واحدة بدون sendSeen | +20 | منذ 15 دقيقة |

### 4.3 Ban Trigger Checklist

Live checklist with real-time status for each ban trigger:

```
✅ لا يوجد إرسال لجهات لم تراسلنا أولاً (Unsolicited Messages)
    آخر فحص: منذ 2 دقيقة — 0 انتهاكات اليوم

✅ لا يوجد رسائل متطابقة متكررة (Duplicate Content)
    آخر فحص: منذ 2 دقيقة — 0 انتهاكات اليوم

⚠️ سرعة الإرسال مرتفعة نسبيًا (Rapid Sends)
    آخر فحص: منذ 2 دقيقة — 1 تحذير اليوم (14:15)

✅ الالتزام بساعات الهدوء (Quiet Hours)
    آخر فحص: منذ 2 دقيقة — 0 انتهاكات اليوم

✅ كل الرسائل تُقرأ قبل الرد (Read Receipts)
    آخر فحص: منذ 2 دقيقة — 100% التزام اليوم

✅ محاكاة الكتابة قبل كل رسالة (Typing Simulation)
    آخر فحص: منذ 2 دقيقة — 100% التزام اليوم

✅ لا يوجد محتوى ترويجي مكثف (Promotional Content)
    آخر فحص: منذ 2 دقيقة — 0 حظر اليوم

✅ الحساب ضمن حدود التهيئة (Warmup Compliance)
    الأسبوع الثالث — 34/50 رسالة (68%)
```

### 4.4 Warm-up Progress

Visual warm-up tracker:

```
التهيئة التدريجية (Warm-up Progress)
═══════════════════════════════════════════

الأسبوع 1          الأسبوع 2          الأسبوع 3          الأسبوع 4          الإنتاج
10 رسالة/يوم       25 رسالة/يوم       50 رسالة/يوم       100 رسالة/يوم      200 رسالة/يوم
████████████        ████████████        ████████░░░░        ░░░░░░░░░░░░        ░░░░░░░░░░░░
✓ مكتمل            ✓ مكتمل            ← الحالي (يوم 18)   قادم                قادم

[ ] تخطي التهيئة (للحسابات الحالية)    ← Admin override checkbox
```

### 4.5 Per-Contact Frequency Heatmap

Grid showing message frequency per contact (last 7 days):

```
الجهة              اليوم   أمس    -2     -3     -4     -5     -6
+966501234567      ██      ░░     ██     ░░     █░     ░░     ░░     (5 msgs)
+966509876543      ████    ██     ██     ██     ██     █░     ░░     (12 msgs) ⚠️
+966507771234      █░      ░░     ░░     █░     ░░     ░░     ░░     (2 msgs)
```
Yellow/red highlight for contacts receiving too many messages.

---

## 5. Tab 3: Technical Monitor

### 5.1 WAHA Server Health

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

### 5.2 Webhook Verification History

Table showing last 50 webhook requests:

| الوقت | الحدث | التوقيع | النتيجة | وقت المعالجة |
|-------|-------|---------|---------|-------------|
| 14:32 | message | sha256=a3f... | ✅ صالح | 245ms |
| 14:31 | message.ack | sha256=b2e... | ✅ صالح | 12ms |
| 14:15 | message | (مفقود) | ❌ مرفوض | 2ms |

### 5.3 Architecture Anti-Pattern Detection

Live checklist for technical best practices:

```
WAHA Server Security:
✅ لوحة تحكم WAHA معطلة (Dashboard disabled)
⚠️ لم يتم التحقق من IP whitelist
✅ مفتاح API قوي (32+ حرف)
✅ HTTPS مُفعّل

Webhook Security:
✅ التحقق من HMAC مُفعّل ويعمل
✅ حجم الطلبات ضمن الحدود (< 10MB)
⚠️ لا يوجد rate limiting على الـ webhook endpoint

Tenant Isolation:
✅ اسم جلسة فريد لكل مستأجر
✅ webhook secret مختلف لكل مستأجر
✅ بيانات الاعتماد مخزنة بأمان (JSONB مشفر)

Message Processing:
✅ Message deduplication يعمل (0 تكرارات اليوم)
✅ Edge functions تستجيب بـ 200 قبل المعالجة (async)
✅ معالجة الأخطاء بمحاولات إعادة (retry with backoff)
⚠️ Media messages غير مدعومة حاليًا

Code Quality:
✅ Provider abstraction مطبق (factory pattern)
⚠️ بعض الدوال تستخدم execute_sql بدل RPCs مخصصة
✅ لا يوجد hardcoded credentials
```

### 5.4 Message Queue Status

```
قائمة الانتظار (Message Queue)
═══════════════════════════════

في الانتظار (Pending):     3
قيد الإرسال (Sending):     1
فشل (Failed):              0
مكتمل اليوم (Completed):  34

[ عرض الرسائل المعلقة ]  [ إعادة محاولة الفاشلة ]
```

### 5.5 Rate Limit Gauge

Visual gauge showing current rate consumption:

```
الحدود الحالية (Current Rate Limits)
═════════════════════════════════════

في الدقيقة:  ██░░░░░░░░  2/5
في الساعة:   ██████░░░░  18/30
في اليوم:    ████████░░  34/50

الفترة القادمة المسموحة: الآن ✓
```

---

## 6. Tab 4: Alerts & History

### 6.1 Active Alerts (Unacknowledged)

```
┌────────────────────────────────────────────────────────────────────┐
│ 🔴 CRITICAL — تحذير أمني: توقيع webhook غير صالح                  │
│    14:32 — تم رفض طلب webhook بتوقيع غير صالح                    │
│    IP: 203.0.113.42                                               │
│    الإجراء التلقائي: تم رفض الطلب                                 │
│    [ ✓ تم الاطلاع ]  [ تفاصيل ]                                  │
├────────────────────────────────────────────────────────────────────┤
│ 🟡 WARNING — اقتراب من حد الإرسال اليومي                         │
│    13:45 — تم استخدام 80% من الحد اليومي (40/50)                 │
│    الإجراء المقترح: تقليل حجم الإرسال أو تأجيل البث              │
│    [ ✓ تم الاطلاع ]  [ تجاهل ]                                   │
└────────────────────────────────────────────────────────────────────┘
```

### 6.2 Alert History (with filters)

Filterable table of all past alerts:

**Filters:** Severity (all/critical/warning/info) | Date range | Type | Acknowledged/All

| الوقت | النوع | الشدة | الرسالة | الإجراء | الحالة |
|-------|-------|-------|---------|---------|--------|
| 14:32 | webhook_invalid | 🔴 | توقيع غير صالح | رفض تلقائي | غير مقروء |
| 13:45 | daily_limit_near | 🟡 | 80% من الحد | إشعار فقط | تم الاطلاع |
| 12:00 | session_reconnect | 🟢 | إعادة اتصال ناجحة | إعادة تشغيل تلقائية | تم الاطلاع |

### 6.3 Alert Configuration

Settings panel for configuring alert delivery:

```
إعدادات التنبيهات (Alert Settings)
═══════════════════════════════════

إشعارات داخل التطبيق:    [✅ مُفعّل]
البريد الإلكتروني:         [✅ مُفعّل]  → admin@company.com
واتساب (رقم المدير):       [⬜ معطل]   → +966501234567
Webhook خارجي:             [⬜ معطل]   → https://hooks.slack.com/...

الشدة الأدنى للتنبيه:     [🟡 تحذير ▼]
فترة الراحة بين التنبيهات: [15 دقيقة ▼]

الإجراءات التلقائية:
[✅] إيقاف الإرسال عند خطر حظر حرج (درجة ≥ 70)
[✅] إعادة تشغيل الجلسة تلقائيًا عند الانقطاع
[✅] تقليل سرعة البث عند خطر حظر عالي (درجة ≥ 40)
[⬜] تفعيل التحقق من الأرقام عند ارتفاع نسبة الفشل
```

---

## 7. API Routes Needed

### 7.1 Compliance Data APIs

| Route | Method | Description |
|-------|--------|-------------|
| `/api/manager/whatsapp-monitoring/score` | GET | Current compliance score + categories |
| `/api/manager/whatsapp-monitoring/ban-risk` | GET | Ban risk score + detected patterns |
| `/api/manager/whatsapp-monitoring/health` | GET | Latest health check results |
| `/api/manager/whatsapp-monitoring/events` | GET | Compliance events (paginated, filtered) |
| `/api/manager/whatsapp-monitoring/alerts` | GET | Active and historical alerts |
| `/api/manager/whatsapp-monitoring/alerts/[id]/acknowledge` | POST | Acknowledge an alert |
| `/api/manager/whatsapp-monitoring/warmup` | GET | Warmup state + phase info |
| `/api/manager/whatsapp-monitoring/warmup/override` | POST | Skip warmup (admin) |
| `/api/manager/whatsapp-monitoring/rate-usage` | GET | Current rate limit consumption |
| `/api/manager/whatsapp-monitoring/activity` | GET | Message activity timeline (24h/7d) |
| `/api/manager/whatsapp-monitoring/contact-frequency` | GET | Per-contact message frequency |
| `/api/manager/whatsapp-monitoring/webhook-log` | GET | Recent webhook verification log |
| `/api/manager/whatsapp-monitoring/queue` | GET | Message queue status |
| `/api/manager/whatsapp-monitoring/settings` | GET/PUT | Alert configuration |
| `/api/manager/whatsapp-monitoring/ping` | POST | Trigger WAHA ping now |

### 7.2 Example Route Implementation

```typescript
// /api/manager/whatsapp-monitoring/score/route.ts
export const GET = withManagerContext(async (_request, context) => {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Get latest compliance score
    const { data: score } = await supabase.rpc('get_latest_compliance_score', {
        p_tenant_id: context.tenantId,
        p_channel: 'whatsapp',
    })

    // Get latest health check
    const { data: health } = await supabase.rpc('get_latest_health_check', {
        p_tenant_id: context.tenantId,
        p_channel: 'whatsapp',
    })

    // Get warmup state
    const { data: warmup } = await supabase.rpc('get_warmup_state', {
        p_tenant_id: context.tenantId,
    })

    // Get unacknowledged alert count
    const { data: alertCount } = await supabase.rpc('count_unacknowledged_alerts', {
        p_tenant_id: context.tenantId,
        p_channel: 'whatsapp',
    })

    return NextResponse.json({
        score: score?.[0] || null,
        health: health?.[0] || null,
        warmup: warmup?.[0] || null,
        unacknowledgedAlerts: alertCount || 0,
    })
})
```

---

## 8. Real-Time Updates

The dashboard should use **Supabase Realtime** subscriptions for live updates:

```typescript
// Subscribe to compliance_alerts for this tenant
const alertSubscription = supabase
    .channel('compliance-alerts')
    .on('postgres_changes', {
        event: 'INSERT',
        schema: tenantSchema,
        table: 'compliance_alerts',
    }, (payload) => {
        // Show toast notification for new alerts
        toast({
            variant: payload.new.severity === 'critical' ? 'destructive' : 'default',
            title: payload.new.alert_type,
            description: payload.new.message,
        })
        // Refresh alert list
        refetchAlerts()
    })
    .subscribe()

// Subscribe to health_checks for live status updates
const healthSubscription = supabase
    .channel('health-checks')
    .on('postgres_changes', {
        event: 'INSERT',
        schema: tenantSchema,
        table: 'waha_health_checks',
    }, (payload) => {
        setLatestHealth(payload.new)
    })
    .subscribe()
```

---

## 9. Manager Sidebar Integration

Add the monitoring page to the manager sidebar navigation:

```typescript
// In sidebar nav items for manager role:
{
    title: 'مراقبة واتساب',
    href: '/manager-whatsapp-monitoring',
    icon: Shield,  // or Activity icon
    badge: unacknowledgedAlerts > 0 ? unacknowledgedAlerts : undefined,
    badgeVariant: 'destructive',
}
```

---

## 10. Component File Structure

```
apps/admin/app/(manager)/manager-whatsapp-monitoring/
├── page.tsx                              # Main dashboard page with tabs
├── components/
│   ├── ComplianceScoreBar.tsx            # Top-bar score strip
│   ├── OverviewTab.tsx                   # Tab 1: Overview
│   │   ├── CategoryBreakdown.tsx         # Radar/bar chart of 7 categories
│   │   ├── MetricCards.tsx               # 4 key metric cards
│   │   ├── ActivityTimeline.tsx          # 24h activity chart
│   │   └── RecentEvents.tsx             # Scrollable event list
│   ├── BanTriggersTab.tsx               # Tab 2: Ban triggers
│   │   ├── BanRiskChart.tsx             # 7-day risk score chart
│   │   ├── PatternTable.tsx             # Detected patterns table
│   │   ├── ComplianceChecklist.tsx       # Live checklist
│   │   ├── WarmupProgress.tsx           # Warmup tracker
│   │   └── ContactFrequencyHeatmap.tsx  # Per-contact heatmap
│   ├── TechnicalTab.tsx                 # Tab 3: Technical monitor
│   │   ├── ServerHealth.tsx             # WAHA server status card
│   │   ├── WebhookLog.tsx              # Webhook verification table
│   │   ├── AntiPatternChecklist.tsx     # Architecture checks
│   │   ├── MessageQueueStatus.tsx       # Queue display
│   │   └── RateLimitGauge.tsx          # Rate consumption gauge
│   └── AlertsTab.tsx                    # Tab 4: Alerts
│       ├── ActiveAlerts.tsx             # Unacknowledged alerts
│       ├── AlertHistory.tsx             # Filterable history table
│       └── AlertSettings.tsx            # Alert configuration panel
├── hooks/
│   ├── use-compliance-score.ts          # Fetch + realtime score
│   ├── use-compliance-events.ts         # Paginated events
│   ├── use-compliance-alerts.ts         # Alerts with realtime
│   └── use-warmup-state.ts             # Warmup phase data
└── lib/
    └── monitoring-types.ts              # Shared types
```

---

## 11. RPCs Needed

| RPC | Parameters | Returns | Description |
|-----|-----------|---------|-------------|
| `get_latest_compliance_score` | `p_tenant_id, p_channel` | Single row | Most recent score |
| `get_compliance_score_history` | `p_tenant_id, p_channel, p_days` | Array | Score over time |
| `get_compliance_events` | `p_tenant_id, p_channel, p_severity, p_limit, p_offset` | Array | Paginated events |
| `get_latest_health_check` | `p_tenant_id, p_channel` | Single row | Most recent health check |
| `get_compliance_alerts` | `p_tenant_id, p_channel, p_acknowledged, p_limit` | Array | Filtered alerts |
| `acknowledge_compliance_alert` | `p_tenant_id, p_alert_id, p_user_id` | Boolean | Mark alert as ack'd |
| `count_unacknowledged_alerts` | `p_tenant_id, p_channel` | Integer | Badge count |
| `get_warmup_state` | `p_tenant_id` | Single row | Current warmup phase |
| `override_warmup` | `p_tenant_id, p_user_id` | Boolean | Skip warmup |
| `get_daily_rate_usage` | `p_tenant_id` | Single row | Current rate consumption |
| `get_message_activity` | `p_tenant_id, p_channel, p_hours` | Array | Hourly message counts |
| `get_contact_frequency` | `p_tenant_id, p_channel, p_days` | Array | Per-contact frequency |
| `get_webhook_log` | `p_tenant_id, p_limit` | Array | Recent webhook verifications |
| `get_active_waha_channels` | (none) | Array | All active WAHA tenants (for health cron) |
| `bulk_insert_compliance_events` | `p_events` | Void | Batch insert events |
| `store_health_check` | `p_tenant_id, p_channel, p_checks, p_overall_status` | UUID | Store health check |
| `get_alert_settings` | `p_tenant_id` | Single row | Alert config |
| `update_alert_settings` | `p_tenant_id, p_settings` | Boolean | Update config |

---

## 12. Implementation Priority

| Phase | Component | Effort | Value |
|-------|-----------|--------|-------|
| **P0** | Compliance Engine (guards + metrics) | 3-4 days | Critical — prevents bans |
| **P0** | DB tables (events, scores, alerts, warmup) | 1 day | Required for engine |
| **P1** | Overview Tab + Score Bar | 2 days | Visibility |
| **P1** | Ban Triggers Tab | 2 days | Actionable insights |
| **P1** | Alert system + notifications | 2 days | Proactive protection |
| **P2** | Technical Tab | 1-2 days | DevOps visibility |
| **P2** | Health Check cron function | 1 day | Automated monitoring |
| **P2** | Alerts Tab + configuration | 1-2 days | Alert management |
| **P3** | Contact frequency heatmap | 1 day | Analytics |
| **P3** | Warmup override + admin controls | 0.5 day | Convenience |
| **P3** | External webhook alerts (Slack/Discord) | 0.5 day | Integration |

**Total estimated effort: 14-19 developer days** (includes compliance engine from `11_COMPLIANCE_ENGINE.md`)
