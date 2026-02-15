# Order Confirmation & Notifications Guide

> **Feature:** Order Confirmation & Notifications  
> **Priority:** High  
> **Status:** Partially Implemented

---

## 1. Overview

Send alerts to customers about:

- Order status changes
- Booking confirmations and reminders
- Special offers and promotions
- Event-related campaigns

---

## 2. Current State Analysis

### 2.1 What Already Exists ✅

#### In-App Notifications

```sql
-- From AI_SCHEMA_REFERENCE.sql
CREATE TABLE tenant_{name}.notifications (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  type varchar NOT NULL,  -- 30+ notification types
  title varchar NOT NULL,
  content text NOT NULL,
  priority varchar DEFAULT 'medium',
  is_read boolean DEFAULT false,
  data jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);
```

#### Notification Types (Current)

| Type               | Purpose                 |
| ------------------ | ----------------------- |
| `ticket_created`   | New ticket notification |
| `ticket_assigned`  | Ticket assignment       |
| `ticket_updated`   | Status changes          |
| `message_received` | New message             |
| `sla_breach`       | SLA violation           |
| `sla_warning`      | SLA at risk             |
| `escalation_*`     | Escalation events       |
| `transfer_*`       | Transfer events         |

#### WhatsApp Message Queue

```sql
CREATE TABLE tenant_{name}.whatsapp_message_queue (
  id uuid PRIMARY KEY,
  phone_number varchar NOT NULL,
  message_text text NOT NULL,
  message_type varchar DEFAULT 'text',
  status varchar DEFAULT 'pending',
  retry_count integer DEFAULT 0,
  scheduled_at timestamptz DEFAULT now()
);
```

### 2.2 What's Missing / Updated Status

| Feature                 | Status       | Priority | Notes                                                          |
| ----------------------- | ------------ | -------- | -------------------------------------------------------------- |
| Order notifications     | 🔴 Missing   | High     |                                                                |
| Booking reminders       | 🔴 Missing   | High     |                                                                |
| Promotional campaigns   | ✅ Available | Medium   | Mass Messaging feature provides broadcast/campaign infra       |
| Email notifications     | ✅ Available | High     | `email-send` edge function + `email_config` table (Feb 2026)   |
| Scheduled notifications | � Partial    | High     | Broadcast scheduling exists; per-event scheduling still needed |
| Offer management        | 🔴 Missing   | Medium   |                                                                |
| Template management     | 🔴 Partial   | Medium   |                                                                |

> **Note:** The Mass Messaging feature (implemented Feb 2026) provides the infrastructure for promotional campaigns and email delivery. See [06_Mass_Messaging.md](./06_Mass_Messaging.md) for details.

---

## 3. Database Schema Design

### 3.1 New Tables

#### `notification_templates` Table

```sql
CREATE TABLE tenant_{name}.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identification
  code varchar(50) NOT NULL UNIQUE,  -- 'order_confirmed', 'booking_reminder'
  name_ar varchar(200) NOT NULL,
  name_en varchar(200),
  category varchar(50) NOT NULL
    CHECK (category IN (
      'order', 'booking', 'ticket', 'promotion', 'system', 'reminder'
    )),

  -- Content Templates (supports {{variable}} placeholders)
  subject_ar text,
  subject_en text,
  body_ar text NOT NULL,
  body_en text,

  -- Channel Support
  channels jsonb DEFAULT '["in_app"]'::jsonb,
  -- ["in_app", "whatsapp", "email", "sms", "messenger", "push"]

  -- WhatsApp Template (for Meta Cloud API)
  whatsapp_template_name varchar(100),
  whatsapp_template_params jsonb,  -- Parameter mapping

  -- Settings
  is_active boolean DEFAULT true,
  priority varchar(20) DEFAULT 'medium',

  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `scheduled_notifications` Table

```sql
CREATE TABLE tenant_{name}.scheduled_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Target
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  phone_number varchar(20),
  email varchar(200),

  -- Template
  template_id uuid REFERENCES notification_templates(id),
  template_code varchar(50),

  -- Content (rendered from template)
  channels jsonb NOT NULL,       -- ["whatsapp", "email"]
  subject text,
  body text NOT NULL,

  -- Context
  context_type varchar(30),      -- 'order', 'booking', 'campaign'
  context_id uuid,               -- order_id, booking_id, etc.
  variables jsonb DEFAULT '{}',  -- Template variables

  -- Schedule
  scheduled_at timestamptz NOT NULL,
  timezone varchar(50) DEFAULT 'Asia/Riyadh',

  -- Status
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'partial', 'failed', 'cancelled')),
  attempts integer DEFAULT 0,
  max_attempts integer DEFAULT 3,

  -- Results
  sent_at timestamptz,
  results jsonb DEFAULT '{}',  -- Per-channel results
  error_message text,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_scheduled_notifications_pending
  ON tenant_{name}.scheduled_notifications(scheduled_at)
  WHERE status = 'pending';
```

#### `promotional_campaigns` Table

```sql
CREATE TABLE tenant_{name}.promotional_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Campaign Info
  name_ar varchar(200) NOT NULL,
  name_en varchar(200),
  description text,

  -- Targeting
  audience_type varchar(30) DEFAULT 'all'
    CHECK (audience_type IN (
      'all',              -- All customers
      'segment',          -- Specific segment
      'list',             -- Uploaded list
      'filter'            -- Dynamic filter
    )),
  audience_filter jsonb DEFAULT '{}',
  -- Example: {"district_id": "uuid", "last_order_days": 30}

  -- Content
  template_id uuid REFERENCES notification_templates(id),
  subject_ar text,
  body_ar text NOT NULL,

  -- Offer/Promotion
  offer_type varchar(30),
    -- 'discount_percent', 'discount_amount', 'free_item', 'announcement'
  offer_value decimal(10,2),
  offer_code varchar(50),
  offer_valid_until timestamptz,

  -- Channels
  channels jsonb DEFAULT '["whatsapp"]'::jsonb,

  -- Schedule
  schedule_type varchar(20) DEFAULT 'immediate'
    CHECK (schedule_type IN ('immediate', 'scheduled', 'recurring')),
  scheduled_at timestamptz,
  recurrence_pattern jsonb,  -- For recurring campaigns

  -- Status
  status varchar(20) DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled')),

  -- Metrics
  total_recipients integer DEFAULT 0,
  sent_count integer DEFAULT 0,
  delivered_count integer DEFAULT 0,
  read_count integer DEFAULT 0,
  clicked_count integer DEFAULT 0,
  converted_count integer DEFAULT 0,

  started_at timestamptz,
  completed_at timestamptz,

  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `campaign_recipients` Table

```sql
CREATE TABLE tenant_{name}.campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES promotional_campaigns(id) ON DELETE CASCADE,

  -- Recipient
  user_id uuid REFERENCES users(id),
  phone_number varchar(20),
  email varchar(200),

  -- Status per channel
  status jsonb DEFAULT '{}'::jsonb,
  -- {"whatsapp": "delivered", "email": "read"}

  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  clicked_at timestamptz,
  converted_at timestamptz,

  error_message text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_campaign_recipients_campaign
  ON tenant_{name}.campaign_recipients(campaign_id);
```

### 3.2 Seed Notification Templates

```sql
INSERT INTO notification_templates (code, name_ar, category, body_ar, channels) VALUES
-- Order Templates
('order_confirmed', 'تأكيد الطلب', 'order',
 'تم تأكيد طلبك رقم #{{order_number}}. الإجمالي: {{total}} ريال.',
 '["in_app", "whatsapp"]'),

('order_processing', 'الطلب قيد التجهيز', 'order',
 'طلبك رقم #{{order_number}} قيد التجهيز الآن.',
 '["in_app", "whatsapp"]'),

('order_ready', 'الطلب جاهز', 'order',
 'طلبك رقم #{{order_number}} جاهز للاستلام.',
 '["in_app", "whatsapp", "sms"]'),

('order_shipped', 'تم الشحن', 'order',
 'طلبك رقم #{{order_number}} في الطريق! رقم التتبع: {{tracking}}',
 '["in_app", "whatsapp"]'),

('order_delivered', 'تم التسليم', 'order',
 'تم تسليم طلبك رقم #{{order_number}} بنجاح. شكراً لك!',
 '["in_app", "whatsapp"]'),

-- Booking Templates
('booking_confirmed', 'تأكيد الحجز', 'booking',
 'تم تأكيد حجزك رقم #{{booking_number}} ليوم {{date}} الساعة {{time}}.',
 '["in_app", "whatsapp", "email"]'),

('booking_reminder_24h', 'تذكير قبل 24 ساعة', 'reminder',
 'تذكير: موعدك غداً {{date}} الساعة {{time}}.',
 '["whatsapp", "sms"]'),

('booking_reminder_1h', 'تذكير قبل ساعة', 'reminder',
 'تذكير: موعدك بعد ساعة الساعة {{time}}.',
 '["whatsapp"]'),

-- Promotional Templates
('welcome_offer', 'عرض ترحيبي', 'promotion',
 'مرحباً {{name}}! احصل على خصم {{discount}}% على أول طلب. الكود: {{code}}',
 '["whatsapp", "email"]'),

('special_offer', 'عرض خاص', 'promotion',
 'عرض خاص! {{offer_description}}. صالح حتى {{valid_until}}.',
 '["whatsapp"]');
```

---

## 4. API Design

### 4.1 New Edge Functions

```
supabase/functions/
├── notification-scheduler/      # New: Process scheduled notifications
│   └── index.ts
├── campaign-sender/             # New: Send campaign messages
│   └── index.ts
└── email-send/                  # New: Email sending
    └── index.ts
```

### 4.2 Admin API Routes

```
apps/admin/app/api/
├── notifications/
│   ├── templates/
│   │   ├── route.ts               # List/create templates
│   │   └── [templateId]/route.ts  # Get/update template
│   ├── scheduled/
│   │   ├── route.ts               # List scheduled
│   │   └── [id]/cancel/route.ts   # Cancel scheduled
│   └── send/route.ts              # Send immediate notification
├── campaigns/
│   ├── route.ts                   # List/create campaigns
│   ├── [campaignId]/
│   │   ├── route.ts               # Get/update campaign
│   │   ├── start/route.ts         # Start campaign
│   │   ├── pause/route.ts         # Pause campaign
│   │   └── recipients/route.ts    # View recipients
│   └── preview/route.ts           # Preview campaign
```

### 4.3 RPC Functions

```sql
-- Schedule notification for order
CREATE OR REPLACE FUNCTION {schema}.schedule_order_notification(
  p_order_id uuid,
  p_template_code varchar,
  p_delay_minutes integer DEFAULT 0
) RETURNS uuid;

-- Schedule booking reminders
CREATE OR REPLACE FUNCTION {schema}.schedule_booking_reminders(
  p_booking_id uuid
) RETURNS void;
-- Creates: 24h reminder, 1h reminder

-- Send bulk campaign
CREATE OR REPLACE FUNCTION {schema}.start_campaign(
  p_campaign_id uuid
) RETURNS jsonb;

-- Get notification stats
CREATE OR REPLACE FUNCTION {schema}.get_notification_stats(
  p_start_date timestamptz,
  p_end_date timestamptz
) RETURNS TABLE (
  channel varchar,
  total_sent integer,
  delivered integer,
  read integer,
  delivery_rate decimal
);
```

---

## 5. Notification Flow

### 5.1 Order Status → Notification

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      ORDER NOTIFICATION FLOW                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌────────────────┐     ┌────────────────┐     ┌────────────────┐         │
│   │ Order Status   │────▶│ Trigger        │────▶│ Load Template  │         │
│   │ Changed        │     │ Function       │     │                │         │
│   └────────────────┘     └────────────────┘     └────────────────┘         │
│                                                        │                    │
│                                                        ▼                    │
│                               ┌────────────────────────────────────────┐   │
│                               │ Render Template with Variables         │   │
│                               │                                        │   │
│                               │ Variables:                             │   │
│                               │ - order_number: "12345"                │   │
│                               │ - customer_name: "أحمد"                │   │
│                               │ - total: "2,050"                       │   │
│                               │ - tracking: "TRK123"                   │   │
│                               └────────────────────────────────────────┘   │
│                                                        │                    │
│                                                        ▼                    │
│   ┌────────────────────────────────────────────────────────────────────┐   │
│   │                    SEND TO CHANNELS                                 │   │
│   ├──────────────────┬──────────────────┬──────────────────────────────┤   │
│   │    in_app        │    whatsapp      │       email                  │   │
│   │                  │                  │                              │   │
│   │ INSERT INTO      │ Queue message    │ Send via                     │   │
│   │ notifications    │ to whatsapp_     │ email-send                   │   │
│   │                  │ message_queue    │ edge function                │   │
│   └──────────────────┴──────────────────┴──────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Booking Reminder Scheduling

```typescript
// Called when booking is created
async function scheduleBookingReminders(booking: Booking) {
  const reminderTimes = [
    { template: "booking_reminder_24h", hoursBeforeEvent: 24 },
    { template: "booking_reminder_1h", hoursBeforeEvent: 1 },
  ];

  for (const reminder of reminderTimes) {
    const scheduledAt = new Date(booking.scheduled_at);
    scheduledAt.setHours(scheduledAt.getHours() - reminder.hoursBeforeEvent);

    // Only schedule if in the future
    if (scheduledAt > new Date()) {
      await supabase.from("scheduled_notifications").insert({
        user_id: booking.customer_id,
        phone_number: booking.customer_phone,
        template_code: reminder.template,
        channels: ["whatsapp"],
        context_type: "booking",
        context_id: booking.id,
        scheduled_at: scheduledAt.toISOString(),
        variables: {
          booking_number: booking.booking_number,
          date: formatDate(booking.scheduled_date, "ar"),
          time: formatTime(booking.start_time, "ar"),
          service_name: booking.service_name,
        },
      });
    }
  }
}
```

---

## 6. UI Components

### 6.1 Admin Components

| Component           | Purpose                       |
| ------------------- | ----------------------------- |
| `TemplateEditor`    | Edit notification templates   |
| `TemplatePreview`   | Preview rendered template     |
| `CampaignBuilder`   | Create promotional campaigns  |
| `AudienceSelector`  | Target audience for campaigns |
| `CampaignDashboard` | View campaign metrics         |
| `NotificationLog`   | View sent notifications       |

### 6.2 Campaign Builder

```tsx
// components/campaigns/CampaignBuilder.tsx
interface CampaignBuilderProps {
  onSave: (campaign: Campaign) => void;
}

export function CampaignBuilder({ onSave }: CampaignBuilderProps) {
  return (
    <div className="space-y-6">
      {/* Step 1: Campaign Info */}
      <Card>
        <CardHeader>
          <CardTitle>معلومات الحملة</CardTitle>
        </CardHeader>
        <CardContent>
          <Input label="اسم الحملة" />
          <Select label="نوع العرض">
            <SelectItem value="discount_percent">خصم نسبة</SelectItem>
            <SelectItem value="discount_amount">خصم مبلغ</SelectItem>
            <SelectItem value="announcement">إعلان</SelectItem>
          </Select>
        </CardContent>
      </Card>

      {/* Step 2: Audience */}
      <Card>
        <CardHeader>
          <CardTitle>الجمهور المستهدف</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup>
            <Radio value="all">جميع العملاء</Radio>
            <Radio value="segment">شريحة محددة</Radio>
            <Radio value="list">قائمة مخصصة</Radio>
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Step 3: Message */}
      <Card>
        <CardHeader>
          <CardTitle>محتوى الرسالة</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea label="نص الرسالة" />
          <ChannelSelector />
        </CardContent>
      </Card>

      {/* Step 4: Schedule */}
      <Card>
        <CardHeader>
          <CardTitle>الجدولة</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup>
            <Radio value="immediate">إرسال الآن</Radio>
            <Radio value="scheduled">جدولة</Radio>
          </RadioGroup>
          <DateTimePicker />
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 7. Implementation Steps

### Phase 1: Core Infrastructure (1 week)

1. Create `notification_templates` table migration
2. Create `scheduled_notifications` table migration
3. Seed default templates
4. Implement template rendering engine

### Phase 2: Order Notifications (3 days)

1. Create order status change trigger
2. Implement `schedule_order_notification` function
3. Add notifications to WhatsApp queue
4. Test order lifecycle notifications

### Phase 3: Email Integration (1 week)

1. Create `email-send` edge function
2. Configure email provider (SendGrid/Resend)
3. Create email templates
4. Implement email queue processing

### Phase 4: Campaign System (1.5 weeks)

1. Create campaign tables
2. Build CampaignBuilder UI
3. Implement audience targeting
4. Create campaign sender edge function
5. Build campaign analytics dashboard

### Phase 5: Scheduled Notifications (3 days)

1. Create `notification-scheduler` edge function
2. Set up cron job for processing
3. Implement booking reminders
4. Add retry logic

---

## 8. Advantages

### 8.1 Customer Experience

| Benefit                     | Description                  |
| --------------------------- | ---------------------------- |
| **Real-Time Updates**       | Instant order/booking status |
| **Never Miss Appointments** | Automated reminders          |
| **Personalized Offers**     | Targeted promotions          |
| **Multi-Channel Reach**     | Reach via preferred channel  |

### 8.2 Business Benefits

| Benefit                  | Description                    |
| ------------------------ | ------------------------------ |
| **Increased Engagement** | Proactive communication        |
| **Reduced No-Shows**     | Booking reminders              |
| **Marketing Automation** | Schedule campaigns             |
| **Analytics Insights**   | Track notification performance |
| **Brand Consistency**    | Template-based messaging       |

---

## 9. Verification Plan

### 9.1 Unit Tests

- [ ] Template variable replacement
- [ ] Channel selection logic
- [ ] Scheduling calculations
- [ ] Audience filtering

### 9.2 Integration Tests

- [ ] Order → Notification flow
- [ ] Booking → Reminders scheduling
- [ ] Campaign → Bulk sending
- [ ] WhatsApp delivery tracking

### 9.3 Manual Testing

- [ ] Create and save template
- [ ] Schedule notification manually
- [ ] Create and run campaign
- [ ] Verify notifications received

---

## 10. Related Documentation

- [WhatsApp Integration](./01_Multi_Platform_Messaging.md)
- [Order Management](./02_Booking_Order_Management.md)
- [Mass Messaging](./06_Mass_Messaging.md)
