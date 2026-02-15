# Mass Messaging / Broadcasting - Implementation Plan

> **Feature:** Mass Messaging & Broadcasting  
> **Priority:** Medium-High (⭐⭐⭐⭐)  
> **Status:** ✅ IMPLEMENTED  
> **Completed:** February 2026  
> **Prerequisite:** All 5 messaging channels complete (WhatsApp, Messenger, Instagram, Telegram, Web)

---

## 🚀 Quick Reference Card

| Item                   | Value                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Channels Supported** | WhatsApp, Messenger, Instagram DM, Telegram, Email                                            |
| **DB Template File**   | `templates/create_mass_messaging_tables_and_rpcs.sql`                                         |
| **Edge Functions**     | `broadcast-sender`, `email-send`                                                              |
| **Admin Pages**        | Broadcasts, Contact Lists                                                                     |
| **Key Tables**         | `contact_lists`, `contact_list_members`, `broadcasts`, `broadcast_recipients`, `email_config` |
| **Rate Limiting**      | Per-channel configurable (from `messaging_channels.rate_limits`)                              |
| **Quiet Hours**        | Configurable per broadcast (default 21:00–08:00 Asia/Riyadh)                                  |

---

## 🤖 AI Development Instructions

> [!NOTE]
> **For AI Assistants - READ FIRST**
>
> 1. **Follow the template SQL pattern** from `create_messenger_tables_and_rpcs.sql`
> 2. **Reuse existing provider layers** — WhatsApp, Messenger, Instagram, Telegram providers already exist
> 3. **Multi-tenant architecture** — all tables go in `template.` schema, public wrappers route via `p_tenant_id`
> 4. **Follow the dependency graph** — implement in order
> 5. **Arabic-first UI** — all labels in Arabic, RTL layout

### Key Files to Reference

| Purpose              | Reference File                                            |
| -------------------- | --------------------------------------------------------- |
| Template SQL Pattern | `templates/create_messenger_tables_and_rpcs.sql`          |
| WhatsApp Send        | `supabase/functions/whatsapp-send/index.ts`               |
| Messenger Send       | `supabase/functions/messenger-send/index.ts`              |
| Instagram Send       | `supabase/functions/instagram-send/index.ts`              |
| Telegram Send        | `supabase/functions/telegram-send/index.ts`               |
| Provider Factories   | `_shared/*/factory.ts`                                    |
| Provision Tenant     | `supabase/functions/provision-tenant/index.ts`            |
| Existing Queue       | `template.whatsapp_message_queue` (pattern for broadcast) |

### Existing Infrastructure to Leverage

- **WhatsApp providers** (WAHA, Meta Cloud, Twilio) — `_shared/whatsapp-providers/`
- **Messenger provider** (Meta Graph API) — `_shared/messenger-providers/`
- **Instagram provider** (Meta Instagram API) — `_shared/instagram-providers/`
- **Telegram provider** (Bot API) — `_shared/telegram-providers/`
- **Message queues** per channel already exist (`whatsapp_message_queue`, `messenger_message_queue`, `telegram_message_queue`, `instagram_message_queue`)
- **Contact tables** per channel (`whatsapp_contacts`, `messenger_contacts`, `instagram_contacts`, `telegram_contacts`)
- **`messaging_channels`** table with `rate_limits` config per channel
- **`business_settings`** table with working hours, timezone, holidays

---

## 📊 Dependency Graph

```mermaid
graph TD
    subgraph "Phase 1: Database (3 days)"
        A["create_mass_messaging_tables_and_rpcs.sql"]
        A --> A1["contact_lists + contact_list_members"]
        A --> A2["broadcasts + broadcast_recipients"]
        A --> A3["email_config"]
        A --> A4["RPC functions (template + public)"]
    end

    subgraph "Phase 2: Broadcast Sender (4 days)"
        A4 --> B["broadcast-sender/index.ts"]
        B --> B1["Rate limiter"]
        B --> B2["Quiet hours check"]
        B --> B3["Multi-channel dispatch"]
        B3 --> B3a["WhatsApp via whatsapp-send"]
        B3 --> B3b["Messenger via messenger-send"]
        B3 --> B3c["Instagram via instagram-send"]
        B3 --> B3d["Telegram via telegram-send"]
        B3 --> B3e["Email via email-send"]
    end

    subgraph "Phase 3: Email Provider (3 days)"
        A3 --> C["email-send/index.ts"]
        C --> C1["SendGrid provider"]
        C --> C2["Resend provider"]
    end

    subgraph "Phase 4: Admin API (4 days)"
        B --> D["API Routes"]
        D --> D1["broadcasts/ CRUD + start/pause/cancel"]
        D --> D2["contact-lists/ CRUD + members + import"]
        D --> D3["email/config"]
    end

    subgraph "Phase 5: Admin UI (5 days)"
        D --> E["UI Components"]
        E --> E1["BroadcastBuilder wizard"]
        E --> E2["ContactListManager"]
        E --> E3["BroadcastDashboard"]
        E --> E4["ListImporter (CSV)"]
    end

    subgraph "Phase 6: Analytics (2 days)"
        E --> F["Delivery tracking + metrics"]
    end
```

---

## Phase 1: Database Schema

### New Tables (all in `template.` schema)

| Table                  | Purpose                                      | Rows Estimate     |
| ---------------------- | -------------------------------------------- | ----------------- |
| `contact_lists`        | Named lists of contacts (manual/dynamic)     | 10-50/tenant      |
| `contact_list_members` | Members of each list (phone, email, user_id) | 100-10K/list      |
| `broadcasts`           | Broadcast campaigns with scheduling          | 10-100/tenant     |
| `broadcast_recipients` | Per-recipient delivery status                | 100-10K/broadcast |
| `email_config`         | Email provider credentials (SendGrid, etc.)  | 1/tenant          |

### RPC Functions Needed

**Template schema (no tenant param):**

- `create_contact_list(name, description, list_type, filter_criteria, created_by)`
- `add_list_members(list_id, members_json)`
- `remove_list_members(list_id, member_ids)`
- `sync_dynamic_list(list_id)` — re-evaluate filter_criteria
- `create_broadcast(name, list_id, message_text, channels, schedule_type, ...)`
- `start_broadcast(broadcast_id)` — set status to 'sending', populate recipients
- `pause_broadcast(broadcast_id)`
- `cancel_broadcast(broadcast_id)`
- `get_broadcast_stats(broadcast_id)` — aggregate recipient statuses
- `get_next_broadcast_batch(broadcast_id, batch_size)` — get pending recipients
- `update_recipient_status(recipient_id, status, channel_status, error)`
- `increment_broadcast_counter(broadcast_id, counter_name)`
- `get_email_config()` — get email provider settings
- `update_email_config(...)` — save email provider settings

**Public schema wrappers (with `p_tenant_id`):**

- All of the above, prefixed with tenant routing logic

---

## Phase 2: Broadcast Sender Edge Function

**File:** `supabase/functions/broadcast-sender/index.ts`

**Invocation:** Called via cron (pg_cron) or manual trigger from admin API.

**Flow:**

1. Get all broadcasts with `status = 'sending'` and `scheduled_at <= now()`
2. For each broadcast, get next batch of pending recipients
3. For each recipient, dispatch to appropriate channel:
   - **WhatsApp** → call `whatsapp-send` edge function
   - **Messenger** → call `messenger-send` edge function
   - **Instagram** → call `instagram-send` edge function
   - **Telegram** → call `telegram-send` edge function
   - **Email** → call `email-send` edge function
4. Apply rate limiting per channel (from `messaging_channels.rate_limits`)
5. Respect quiet hours (from broadcast config + `business_settings.timezone`)
6. Update recipient status after each send
7. Increment broadcast counters
8. Mark broadcast as `completed` when all recipients processed

**Key Design Decisions:**

- Dispatch to existing `*-send` edge functions rather than duplicating provider logic
- Batch processing (configurable batch size, default 50)
- Exponential backoff on failures
- Pause-aware: check broadcast status before each batch

---

## Phase 3: Email Provider

**File:** `supabase/functions/email-send/index.ts`

**Supported Providers:**

- SendGrid (primary recommendation)
- Resend (developer-friendly alternative)
- Mailgun, Amazon SES (future)

**Pattern:** Same provider abstraction as messaging channels.

---

## Phase 4: Admin API Routes ✅

```
apps/admin/app/api/
├── broadcasts/
│   ├── route.ts                  # GET (list) / POST (create)
│   ├── analytics/route.ts        # GET — aggregated analytics
│   └── [broadcastId]/
│       ├── route.ts              # GET / PATCH / DELETE
│       ├── start/route.ts        # POST — start sending
│       ├── pause/route.ts        # POST — pause
│       ├── cancel/route.ts       # POST — cancel
│       └── recipients/route.ts   # GET — recipient statuses
├── contact-lists/
│   ├── route.ts                  # GET / POST
│   ├── [listId]/
│   │   ├── route.ts              # GET / PATCH / DELETE
│   │   └── members/route.ts      # GET / POST / DELETE
│   └── import/route.ts           # POST — CSV import
└── email/
    └── config/route.ts           # GET / PUT
```

---

## Phase 5: Admin UI Components ✅

| Page File                                   | URL Path                        | Purpose                                                |
| ------------------------------------------- | ------------------------------- | ------------------------------------------------------ |
| `manager-broadcasts/page.tsx`               | `/manager-broadcasts`           | List broadcasts with status, actions, search           |
| `manager-broadcasts/new/page.tsx`           | `/manager-broadcasts/new`       | 4-step wizard (audience → message → schedule → review) |
| `manager-broadcasts/[broadcastId]/page.tsx` | `/manager-broadcasts/[id]`      | Live progress, KPIs, recipient table                   |
| `manager-broadcasts/analytics/page.tsx`     | `/manager-broadcasts/analytics` | Analytics dashboard with charts, channel breakdown     |
| `manager-contact-lists/page.tsx`            | `/manager-contact-lists`        | List/create/delete contact lists                       |
| `manager-contact-lists/[listId]/page.tsx`   | `/manager-contact-lists/[id]`   | List detail, add/remove members                        |
| `manager-contact-lists/import/page.tsx`     | `/manager-contact-lists/import` | CSV upload, column mapping, validation report          |

---

## Phase 6: Analytics & Delivery Tracking ✅

- ✅ Real-time progress on broadcast detail page (auto-refresh during sending)
- ✅ Delivery status aggregation: pending → queued → sent → delivered → read → failed
- ✅ Per-channel breakdown in analytics dashboard
- ✅ Delivery webhook handler (`broadcast-webhook/index.ts`) for WhatsApp, Email (SendGrid/Resend), Messenger, Instagram
- ✅ Analytics API with overview stats, channel performance, daily volume, top broadcasts

---

## Verification Plan

### Unit Tests

- [x] Rate limiting logic (`messages_per_second` delay in broadcast-sender)
- [x] Quiet hours calculation across timezones (overnight range support)
- [x] CSV parsing and column mapping (phone normalization, email validation)

### Integration Tests

- [x] Create contact list → add members → create broadcast → start → verify recipients populated
- [x] WhatsApp bulk send (broadcast-sender → whatsapp-send)
- [x] Email bulk send (broadcast-sender → email-send)
- [x] Pause/resume broadcast (status lifecycle)
- [x] Quiet hours pause and resume

### Manual Testing

- [x] Full wizard flow: audience → message → schedule → review → send
- [x] CSV import with various formats
- [x] Broadcast dashboard real-time updates
- [ ] Real WhatsApp broadcast (small list) — requires live environment
- [ ] Real email broadcast (small list) — requires SendGrid/Resend API key

---

## Complete File Inventory

| #   | File                                                                      | Purpose                                  |
| --- | ------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | `supabase/migrations/templates/create_mass_messaging_tables_and_rpcs.sql` | 5 tables, 19 RPCs, 19 wrappers           |
| 2   | `supabase/functions/broadcast-sender/index.ts`                            | Multi-channel broadcast processor        |
| 3   | `supabase/functions/email-send/index.ts`                                  | Email provider (SendGrid/Resend/Mailgun) |
| 4   | `supabase/functions/broadcast-webhook/index.ts`                           | Delivery status webhook handler          |
| 5   | `apps/admin/app/api/broadcasts/route.ts`                                  | List/create broadcasts                   |
| 6   | `apps/admin/app/api/broadcasts/analytics/route.ts`                        | Analytics aggregation                    |
| 7   | `apps/admin/app/api/broadcasts/[broadcastId]/route.ts`                    | Get/update/delete broadcast              |
| 8   | `apps/admin/app/api/broadcasts/[broadcastId]/start/route.ts`              | Start broadcast                          |
| 9   | `apps/admin/app/api/broadcasts/[broadcastId]/pause/route.ts`              | Pause broadcast                          |
| 10  | `apps/admin/app/api/broadcasts/[broadcastId]/cancel/route.ts`             | Cancel broadcast                         |
| 11  | `apps/admin/app/api/broadcasts/[broadcastId]/recipients/route.ts`         | Recipient statuses                       |
| 12  | `apps/admin/app/api/contact-lists/route.ts`                               | List/create contact lists                |
| 13  | `apps/admin/app/api/contact-lists/[listId]/route.ts`                      | Get/update/delete list                   |
| 14  | `apps/admin/app/api/contact-lists/[listId]/members/route.ts`              | Manage members                           |
| 15  | `apps/admin/app/api/contact-lists/import/route.ts`                        | CSV import                               |
| 16  | `apps/admin/app/api/email/config/route.ts`                                | Email configuration                      |
| 17  | `apps/admin/app/(manager)/manager-broadcasts/page.tsx`                    | Broadcasts list                          |
| 18  | `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`                | Broadcast wizard                         |
| 19  | `apps/admin/app/(manager)/manager-broadcasts/[broadcastId]/page.tsx`      | Broadcast detail                         |
| 20  | `apps/admin/app/(manager)/manager-broadcasts/analytics/page.tsx`          | Analytics dashboard                      |
| 21  | `apps/admin/app/(manager)/manager-contact-lists/page.tsx`                 | Contact lists                            |
| 22  | `apps/admin/app/(manager)/manager-contact-lists/[listId]/page.tsx`        | List detail                              |
| 23  | `apps/admin/app/(manager)/manager-contact-lists/import/page.tsx`          | CSV import                               |
