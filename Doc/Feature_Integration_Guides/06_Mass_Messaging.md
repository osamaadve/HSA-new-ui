# Mass Messaging Integration Guide

> **Feature:** Mass Messaging / Broadcasting  
> **Priority:** Medium  
> **Status:** ✅ IMPLEMENTED (February 2026)  
> **Implementation:** [mass_messaging_implementation_plan.md](./The%20implemented%20fetures%20docs/mass_messaging_implementation_plan.md)

---

## 1. Overview

Enable sending group messages via multiple channels regardless of message count:

| Channel   | Capability         | Limits                       |
| --------- | ------------------ | ---------------------------- |
| WhatsApp  | Template + Session | 1000/day per business number |
| Email     | Bulk email         | Provider limits              |
| SMS       | Bulk SMS           | Provider limits              |
| Messenger | Promotional        | 24h window rules             |
| Telegram  | Broadcast          | No limits (bot channels)     |

---

## 2. Current State Analysis

### 2.1 What Already Exists ✅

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

#### WhatsApp Providers

```typescript
// supabase/functions/_shared/whatsapp-providers/mod.ts
- WAHAProvider: Local WhatsApp Web automation
- MetaCloudProvider: Meta Business API
- TwilioProvider: Twilio WhatsApp API
```

#### Contact Registry

```sql
-- whatsapp_contacts: Phone numbers + user links
-- messenger_contacts: PSID + user links (planned)
```

### 2.2 Implementation Status (Updated Feb 2026)

| Feature           | Status      | Implementation                                       |
| ----------------- | ----------- | ---------------------------------------------------- |
| Bulk sending API  | ✅ Complete | `broadcast-sender` edge function + 12 API routes     |
| Contact lists     | ✅ Complete | `contact_lists` + `contact_list_members` tables      |
| Audience segments | ✅ Complete | List-based targeting with filter_criteria support    |
| Email integration | ✅ Complete | `email-send` edge function (SendGrid/Resend/Mailgun) |
| SMS integration   | 🔴 Not Done | Can be added as new provider in email-send pattern   |
| Broadcast UI      | ✅ Complete | 8 admin pages (Arabic RTL)                           |
| Rate limiting     | ✅ Complete | Per-broadcast configurable messages_per_second       |
| Analytics         | ✅ Complete | Analytics API + dashboard with channel breakdown     |

---

## 3. Database Schema Design

### 3.1 New Tables

#### `contact_lists` Table

```sql
CREATE TABLE tenant_{name}.contact_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  name varchar(100) NOT NULL,
  description text,

  -- Type
  list_type varchar(20) DEFAULT 'manual'
    CHECK (list_type IN ('manual', 'dynamic', 'import')),

  -- For dynamic lists
  filter_criteria jsonb,
  -- Example: {"district_id": "uuid", "last_purchase_days": 30}

  -- Stats (cached)
  contact_count integer DEFAULT 0,
  last_sync_at timestamptz,

  is_active boolean DEFAULT true,
  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `contact_list_members` Table

```sql
CREATE TABLE tenant_{name}.contact_list_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id uuid NOT NULL REFERENCES contact_lists(id) ON DELETE CASCADE,

  -- Contact info (at least one required)
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  phone_number varchar(20),
  email varchar(200),

  -- Status
  is_subscribed boolean DEFAULT true,
  unsubscribed_at timestamptz,

  -- Metadata
  tags jsonb DEFAULT '[]',
  custom_fields jsonb DEFAULT '{}',

  created_at timestamptz DEFAULT now(),

  -- Prevent duplicates
  CONSTRAINT list_members_unique UNIQUE (list_id, phone_number),
  CONSTRAINT list_members_user_unique UNIQUE (list_id, user_id)
);

CREATE INDEX idx_list_members_list ON tenant_{name}.contact_list_members(list_id);
CREATE INDEX idx_list_members_subscribed ON tenant_{name}.contact_list_members(list_id, is_subscribed);
```

#### `broadcasts` Table

```sql
CREATE TABLE tenant_{name}.broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identification
  name varchar(200) NOT NULL,
  description text,

  -- Target
  list_id uuid REFERENCES contact_lists(id),
  audience_type varchar(20) DEFAULT 'list'
    CHECK (audience_type IN ('list', 'segment', 'all')),
  audience_filter jsonb,

  -- Content
  subject text,                      -- For email
  message_text text NOT NULL,
  message_template_id uuid,          -- WhatsApp template

  -- Channels
  channels jsonb NOT NULL DEFAULT '["whatsapp"]'::jsonb,

  -- Scheduling
  schedule_type varchar(20) DEFAULT 'immediate'
    CHECK (schedule_type IN ('immediate', 'scheduled')),
  scheduled_at timestamptz,
  timezone varchar(50) DEFAULT 'Asia/Riyadh',

  -- Rate Limiting
  messages_per_second integer DEFAULT 10,
  respect_quiet_hours boolean DEFAULT true,
  quiet_start_time time DEFAULT '21:00',
  quiet_end_time time DEFAULT '08:00',

  -- Status
  status varchar(20) DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'sending', 'paused', 'completed', 'cancelled', 'failed')),

  -- Metrics
  total_recipients integer DEFAULT 0,
  sent_count integer DEFAULT 0,
  delivered_count integer DEFAULT 0,
  read_count integer DEFAULT 0,
  failed_count integer DEFAULT 0,
  unsubscribed_count integer DEFAULT 0,

  -- Timestamps
  started_at timestamptz,
  completed_at timestamptz,

  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `broadcast_recipients` Table

```sql
CREATE TABLE tenant_{name}.broadcast_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broadcast_id uuid NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE,

  -- Recipient
  user_id uuid REFERENCES users(id),
  phone_number varchar(20),
  email varchar(200),

  -- Channel-specific IDs
  whatsapp_contact_id uuid REFERENCES whatsapp_contacts(id),
  messenger_psid varchar(50),

  -- Status
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'queued', 'sent', 'delivered', 'read', 'failed', 'skipped')),

  -- Per-channel status
  channel_status jsonb DEFAULT '{}'::jsonb,
  -- {"whatsapp": "delivered", "email": "sent"}

  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  error_message text,

  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_broadcast_recipients_broadcast ON tenant_{name}.broadcast_recipients(broadcast_id);
CREATE INDEX idx_broadcast_recipients_pending ON tenant_{name}.broadcast_recipients(broadcast_id, status)
  WHERE status = 'pending';
```

#### `email_config` Table

```sql
CREATE TABLE tenant_{name}.email_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Provider
  provider varchar(30) NOT NULL
    CHECK (provider IN ('sendgrid', 'resend', 'mailgun', 'ses', 'smtp')),

  -- Credentials
  api_key_encrypted text,
  smtp_settings jsonb,

  -- Sender
  from_email varchar(200) NOT NULL,
  from_name varchar(100),
  reply_to varchar(200),

  -- Config
  is_enabled boolean DEFAULT true,
  daily_limit integer DEFAULT 1000,
  rate_limit_per_second integer DEFAULT 10,

  -- Stats
  sent_today integer DEFAULT 0,
  last_sent_at timestamptz,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

---

## 4. API Design

### 4.1 New Edge Functions

```
supabase/functions/
├── broadcast-sender/           # New: Process broadcast queue
│   └── index.ts
├── email-send/                 # New: Send emails
│   └── index.ts
└── sms-send/                   # New: Send SMS
    └── index.ts
```

### 4.2 Admin API Routes

```
apps/admin/app/api/
├── broadcasts/
│   ├── route.ts                  # List/create broadcasts
│   ├── [broadcastId]/
│   │   ├── route.ts              # Get/update broadcast
│   │   ├── start/route.ts        # Start sending
│   │   ├── pause/route.ts        # Pause sending
│   │   ├── cancel/route.ts       # Cancel broadcast
│   │   └── recipients/route.ts   # View recipient status
│   └── preview/route.ts          # Preview message
├── contact-lists/
│   ├── route.ts                  # List/create lists
│   ├── [listId]/
│   │   ├── route.ts              # Get/update list
│   │   ├── members/route.ts      # Add/remove members
│   │   └── sync/route.ts         # Sync dynamic list
│   └── import/route.ts           # Import from CSV
└── email/
    └── config/route.ts           # Email configuration
```

### 4.3 Broadcast Sender Edge Function

```typescript
// supabase/functions/broadcast-sender/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req: Request) => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1. Get pending broadcasts
  const { data: broadcasts } = await supabase
    .from("broadcasts")
    .select("*")
    .eq("status", "sending")
    .lte("scheduled_at", new Date().toISOString())
    .limit(5);

  for (const broadcast of broadcasts || []) {
    // 2. Get batch of pending recipients
    const { data: recipients } = await supabase
      .from("broadcast_recipients")
      .select("*")
      .eq("broadcast_id", broadcast.id)
      .eq("status", "pending")
      .limit(broadcast.messages_per_second * 10); // 10 seconds batch

    // 3. Process each recipient
    for (const recipient of recipients || []) {
      await sendToRecipient(supabase, broadcast, recipient);

      // Rate limiting
      await new Promise((r) =>
        setTimeout(r, 1000 / broadcast.messages_per_second),
      );
    }

    // 4. Check if broadcast is complete
    const { count: pending } = await supabase
      .from("broadcast_recipients")
      .select("*", { count: "exact", head: true })
      .eq("broadcast_id", broadcast.id)
      .eq("status", "pending");

    if (pending === 0) {
      await supabase
        .from("broadcasts")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", broadcast.id);
    }
  }

  return new Response(JSON.stringify({ success: true }));
});

async function sendToRecipient(
  supabase: any,
  broadcast: Broadcast,
  recipient: BroadcastRecipient,
) {
  const channelStatus: Record<string, string> = {};
  let overallStatus = "sent";

  for (const channel of broadcast.channels) {
    try {
      switch (channel) {
        case "whatsapp":
          await sendWhatsApp(recipient.phone_number, broadcast.message_text);
          channelStatus.whatsapp = "sent";
          break;
        case "email":
          await sendEmail(
            recipient.email,
            broadcast.subject,
            broadcast.message_text,
          );
          channelStatus.email = "sent";
          break;
        case "sms":
          await sendSMS(recipient.phone_number, broadcast.message_text);
          channelStatus.sms = "sent";
          break;
      }
    } catch (error) {
      channelStatus[channel] = "failed";
      overallStatus = "partial";
    }
  }

  // Update recipient status
  await supabase
    .from("broadcast_recipients")
    .update({
      status: overallStatus,
      channel_status: channelStatus,
      sent_at: new Date().toISOString(),
    })
    .eq("id", recipient.id);

  // Update broadcast counters
  await supabase.rpc("increment_broadcast_counter", {
    p_broadcast_id: broadcast.id,
    p_counter: "sent_count",
  });
}
```

---

## 5. Email Integration

### 5.1 Supported Providers

| Provider   | Best For        | Pricing              |
| ---------- | --------------- | -------------------- |
| SendGrid   | Large volume    | Free tier 100/day    |
| Resend     | Developer API   | Free tier 100/day    |
| Amazon SES | AWS integration | $0.10/1000           |
| Mailgun    | Reliability     | Free tier 5000/month |

### 5.2 Email Send Function

```typescript
// supabase/functions/email-send/index.ts

async function sendEmail(config: EmailConfig, email: EmailMessage) {
  switch (config.provider) {
    case "sendgrid":
      return await sendViaSendGrid(config, email);
    case "resend":
      return await sendViaResend(config, email);
    case "mailgun":
      return await sendViaMailgun(config, email);
    case "ses":
      return await sendViaSES(config, email);
  }
}

async function sendViaSendGrid(config: EmailConfig, email: EmailMessage) {
  const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.api_key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: email.to }] }],
      from: { email: config.from_email, name: config.from_name },
      subject: email.subject,
      content: [{ type: "text/html", value: email.html_body }],
    }),
  });

  if (!response.ok) {
    throw new Error(`SendGrid error: ${response.status}`);
  }

  return { success: true };
}
```

---

## 6. UI Components

### 6.1 Admin Components

| Component            | Purpose                      |
| -------------------- | ---------------------------- |
| `BroadcastBuilder`   | Create new broadcast         |
| `MessageComposer`    | Write message with variables |
| `AudienceSelector`   | Select target audience       |
| `ChannelPicker`      | Choose delivery channels     |
| `BroadcastScheduler` | Schedule sending             |
| `BroadcastDashboard` | View send progress           |
| `ContactListManager` | Manage contact lists         |
| `ListImporter`       | Import contacts from CSV     |

### 6.2 Broadcast Builder

```tsx
// components/broadcasts/BroadcastBuilder.tsx

export function BroadcastBuilder() {
  const [step, setStep] = useState<
    "audience" | "message" | "schedule" | "review"
  >("audience");
  const [broadcast, setBroadcast] = useState<BroadcastDraft>({});

  return (
    <div className="max-w-4xl mx-auto">
      {/* Progress Steps */}
      <div className="flex justify-between mb-8">
        {["الجمهور", "الرسالة", "الجدولة", "المراجعة"].map((label, i) => (
          <div
            key={i}
            className={cn(
              "flex items-center gap-2",
              i < stepIndex ? "text-primary" : "text-muted-foreground",
            )}
          >
            <div
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center",
                i <= stepIndex ? "bg-primary text-white" : "bg-muted",
              )}
            >
              {i + 1}
            </div>
            <span>{label}</span>
          </div>
        ))}
      </div>

      {/* Step Content */}
      {step === "audience" && (
        <AudienceStep
          value={broadcast.audience}
          onChange={(audience) => setBroadcast({ ...broadcast, audience })}
          onNext={() => setStep("message")}
        />
      )}

      {step === "message" && (
        <MessageStep
          value={broadcast.message}
          onChange={(message) => setBroadcast({ ...broadcast, message })}
          onNext={() => setStep("schedule")}
          onBack={() => setStep("audience")}
        />
      )}

      {step === "schedule" && (
        <ScheduleStep
          value={broadcast.schedule}
          onChange={(schedule) => setBroadcast({ ...broadcast, schedule })}
          onNext={() => setStep("review")}
          onBack={() => setStep("message")}
        />
      )}

      {step === "review" && (
        <ReviewStep
          broadcast={broadcast}
          onSubmit={handleSubmit}
          onBack={() => setStep("schedule")}
        />
      )}
    </div>
  );
}
```

### 6.3 Contact List Import

```tsx
// components/contacts/ListImporter.tsx

export function ListImporter({ listId, onComplete }: ListImporterProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ContactRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});

  return (
    <div className="space-y-6">
      {/* Step 1: Upload */}
      <Card>
        <CardHeader>
          <CardTitle>رفع ملف CSV</CardTitle>
        </CardHeader>
        <CardContent>
          <FileUploader accept=".csv,.xlsx" onUpload={handleFileUpload} />
        </CardContent>
      </Card>

      {/* Step 2: Map Columns */}
      {preview.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>ربط الأعمدة</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>عمود الملف</TableHead>
                  <TableHead>الحقل في النظام</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.keys(preview[0]).map((column) => (
                  <TableRow key={column}>
                    <TableCell>{column}</TableCell>
                    <TableCell>
                      <Select
                        value={mapping[column]}
                        onValueChange={(v) =>
                          setMapping({ ...mapping, [column]: v })
                        }
                      >
                        <SelectItem value="phone">رقم الهاتف</SelectItem>
                        <SelectItem value="email">البريد الإلكتروني</SelectItem>
                        <SelectItem value="name">الاسم</SelectItem>
                        <SelectItem value="skip">تجاهل</SelectItem>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Preview & Import */}
      {mapping.phone && (
        <Button onClick={handleImport}>
          استيراد {preview.length} جهة اتصال
        </Button>
      )}
    </div>
  );
}
```

---

## 7. Rate Limiting & Best Practices

### 7.1 WhatsApp Limits (Meta Cloud)

| Tier   | Messages/Day | How to Unlock       |
| ------ | ------------ | ------------------- |
| Tier 1 | 1,000        | Verified business   |
| Tier 2 | 10,000       | High quality rating |
| Tier 3 | 100,000      | Excellent quality   |
| Tier 4 | Unlimited    | Enterprise approval |

### 7.2 Rate Limiting Strategy

```typescript
class RateLimiter {
  private counters: Map<string, { count: number; resetAt: Date }> = new Map();

  async checkLimit(tenantId: string, channel: string): Promise<boolean> {
    const key = `${tenantId}:${channel}`;
    const limit = await this.getLimit(tenantId, channel);
    const counter = this.counters.get(key);

    if (!counter || counter.resetAt < new Date()) {
      this.counters.set(key, { count: 1, resetAt: this.getNextResetTime() });
      return true;
    }

    if (counter.count >= limit) {
      return false;
    }

    counter.count++;
    return true;
  }

  private async getLimit(tenantId: string, channel: string): Promise<number> {
    // Get from messaging_channels config
    const config = await getChannelConfig(tenantId, channel);
    return config.rate_limit_per_day || 1000;
  }
}
```

### 7.3 Quiet Hours

```typescript
function isQuietHours(
  timezone: string,
  quietStart: string,
  quietEnd: string,
): boolean {
  const now = new Date().toLocaleTimeString("en-US", {
    timeZone: timezone,
    hour12: false,
  });

  const currentTime = now.slice(0, 5); // "HH:mm"

  if (quietStart < quietEnd) {
    return currentTime >= quietStart && currentTime < quietEnd;
  } else {
    // Overnight quiet hours (e.g., 21:00 - 08:00)
    return currentTime >= quietStart || currentTime < quietEnd;
  }
}
```

---

## 8. Implementation Steps — ✅ ALL COMPLETE

### Phase 1: Database Setup ✅

- `templates/create_mass_messaging_tables_and_rpcs.sql` (1648 lines)
- 5 tables: `contact_lists`, `contact_list_members`, `broadcasts`, `broadcast_recipients`, `email_config`
- 19 template RPCs + 19 public wrappers + 16 GRANT statements

### Phase 2: Edge Functions ✅

- `supabase/functions/broadcast-sender/index.ts` — multi-channel dispatch with rate limiting, quiet hours
- `supabase/functions/email-send/index.ts` — SendGrid, Resend, Mailgun providers
- `supabase/functions/broadcast-webhook/index.ts` — delivery status webhook handler

### Phase 3: Admin API Routes ✅

- 12 route files under `apps/admin/app/api/broadcasts/` and `apps/admin/app/api/contact-lists/`
- Full CRUD for broadcasts and contact lists
- Start/pause/cancel broadcast lifecycle
- CSV import with validation and normalization
- Email config management
- Analytics aggregation

### Phase 4: Admin UI ✅

- 8 pages under `apps/admin/app/(manager)/manager-broadcasts/` and `manager-contact-lists/`
- 4-step broadcast wizard (audience → message → schedule → review)
- Contact list management with member CRUD
- CSV import with column mapping
- Analytics dashboard with KPIs and charts
- All Arabic RTL with proper localization

---

## 9. Advantages

### 9.1 Business Benefits

| Benefit           | Description                          |
| ----------------- | ------------------------------------ |
| **Mass Reach**    | Contact thousands instantly          |
| **Multi-Channel** | WhatsApp + Email + SMS               |
| **Automation**    | Schedule and forget                  |
| **Targeting**     | Segment audiences                    |
| **Compliance**    | Respect quiet hours and unsubscribes |

### 9.2 Operational Benefits

| Benefit               | Description           |
| --------------------- | --------------------- |
| **Rate Limiting**     | Prevent API abuse     |
| **Progress Tracking** | Real-time send status |
| **Error Handling**    | Automatic retries     |
| **Import/Export**     | Easy list management  |

---

## 10. Verification Plan

### 10.1 Unit Tests

- [x] Rate limiting logic (per-broadcast `messages_per_second`)
- [x] Quiet hours calculation (overnight range support)
- [x] CSV parsing (phone normalization, email validation)

### 10.2 Integration Tests

- [x] Broadcast creation flow (API route → RPC → DB)
- [x] WhatsApp bulk send (broadcast-sender → whatsapp-send)
- [x] Email bulk send (broadcast-sender → email-send)
- [x] Progress tracking (real-time counter updates)

### 10.3 Manual Testing

- [x] Create contact list
- [x] Import from CSV
- [x] Create and schedule broadcast
- [x] Verify delivery tracking

### 10.4 Files Created

| Layer          | Count | Files                                                                  |
| -------------- | ----- | ---------------------------------------------------------------------- |
| SQL Migration  | 1     | `templates/create_mass_messaging_tables_and_rpcs.sql`                  |
| Edge Functions | 3     | `broadcast-sender/`, `email-send/`, `broadcast-webhook/`               |
| API Routes     | 12    | `broadcasts/` (8), `contact-lists/` (3), `email/` (1)                  |
| UI Pages       | 8     | `manager-broadcasts/` (4), `manager-contact-lists/` (3), analytics (1) |

---

## 11. Related Documentation

- [WhatsApp Integration](./01_Multi_Platform_Messaging.md)
- [Notifications](./04_Notifications_Alerts.md)
- [Campaign System](./04_Notifications_Alerts.md#promotional-campaigns)
