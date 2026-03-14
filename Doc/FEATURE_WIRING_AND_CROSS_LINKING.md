# Feature Wiring & Cross-Linking Implementation Plan

## Document Info

| Field      | Value                                                               |
| ---------- | ------------------------------------------------------------------- |
| **Date**   | 2026-03-14                                                          |
| **Status** | Analysis Complete - Ready for Implementation                        |
| **Scope**  | Cross-linking all manager features for consistent navigation and UX |

---

## 1. Current System Map

### 1.1 Manager Pages & Their Data Sources

| Page                         | Route                         | API Route                           | Primary RPC                                               | Key Entity IDs                                                                |
| ---------------------------- | ----------------------------- | ----------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **لوحة التحكم**              | `/manager-dashboard`          | `/api/manager/dashboard`            | `get_manager_dashboard_stats`                             | -                                                                             |
| **التذاكر**                  | `/manager-tickets`            | `/api/manager/tickets`              | `list_tickets`, `get_ticket`                              | `ticket_id`, `requester_id`, `assignee_id`, `chat_session_id`, `*_contact_id` |
| **محادثات الذكاء الاصطناعي** | `/manager-ai-conversations`   | `/api/manager/social-conversations` | `get_ai_conversations`, `get_ai_conversation_detail`      | `session_id`, `contact_id`, `platform_identifier`                             |
| **جهات اتصال سوشل ميديا**    | `/manager-social-contacts`    | `/api/manager/social-contacts`      | `get_social_contacts`, `count_social_contacts`            | `contact_id`, `user_id`, `platform_identifier`                                |
| **المحادثات الداخلية**       | `/manager-conversations`      | `/api/manager/conversations`        | `list_tickets` (as conversations), `list_ticket_messages` | `ticket_id`                                                                   |
| **العملاء**                  | `/manager-customers`          | `/api/manager/customers`            | `get_unified_customers`                                   | `customer_id`, `contact_id`, `user_id`                                        |
| **الفريق**                   | `/manager-team`               | `/api/manager/team`                 | team RPCs                                                 | `user_id`, `team_id`                                                          |
| **الرسائل الجماعية**         | `/manager-broadcasts`         | `/api/manager/messaging-channels`   | broadcast RPCs                                            | `broadcast_id`, `contact_list_id`                                             |
| **قوائم الاتصال**            | `/manager-contact-lists`      | contact-lists APIs                  | contact list RPCs                                         | `list_id`, `member_id`                                                        |
| **كتالوج الخدمات**           | `/manager-services`           | `/api/manager/services`             | service RPCs                                              | `service_id`, `category_id`                                                   |
| **كتالوج المنتجات**          | `/manager-products`           | `/api/manager/products`             | product RPCs                                              | `product_id`, `category_id`                                                   |
| **قوالب واتساب**             | `/manager-whatsapp-templates` | `/api/manager/whatsapp-templates`   | template RPCs                                             | `template_id`                                                                 |

### 1.2 Key Linking Fields in `tickets` Table

The `tickets` table is the central hub. It stores:

```
requester_id        → users table (portal customer)
assignee_id         → users table (agent)
team_id             → teams table
chat_session_id     → chat_sessions table (AI conversation link)
whatsapp_contact_id → whatsapp_contacts table
messenger_contact_id → messenger_contacts table
instagram_contact_id → instagram_contacts table
telegram_contact_id  → telegram_contacts table
tiktok_contact_id    → tiktok_contacts table
district_id         → districts table
service_catalog_id  → service_catalog table
category_id         → ticket_categories table
priority_id         → ticket_priorities table
source              → 'web'|'whatsapp'|'messenger'|'instagram'|'telegram'|'tiktok'|'email'|'chat'|'phone'|'api'
```

### 1.3 Current Cross-Links (Already Working)

| From                                  | To                                                    | How                 | Status     |
| ------------------------------------- | ----------------------------------------------------- | ------------------- | ---------- |
| Ticket Modal → AI Chat                | `/manager-ai-conversations?session={chat_session_id}` | Button click        | ✅ Working |
| Ticket Modal → Internal Conversations | `/manager-conversations`                              | Button click        | ✅ Working |
| AI Conversations → Social Contacts    | `/manager-social-contacts?search={identifier}`        | Button click        | ✅ Working |
| Social Contacts → AI Conversations    | `/manager-ai-conversations?search={identifier}`       | Button click        | ✅ Working |
| Dashboard → Tickets                   | `/manager-tickets`                                    | Quick action button | ✅ Working |
| Dashboard → Team                      | `/manager-team`                                       | Quick action button | ✅ Working |

### 1.4 Missing Cross-Links (Need Implementation)

| From                                       | To                                                     | Required Data                                          | Priority   |
| ------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------ | ---------- |
| **Ticket Modal → Customer Profile**        | `/manager-customers?search={name}`                     | `requester_id`, `requester_name`, platform contact IDs | **HIGH**   |
| **Ticket Modal → Social Contact Detail**   | `/manager-social-contacts?search={contact_identifier}` | `whatsapp_contact_id`, etc.                            | **HIGH**   |
| **Customers Page → Tickets**               | `/manager-tickets?requester={customer_id}`             | `customer_id` or `user_id`                             | **HIGH**   |
| **Customers Page → AI Conversations**      | `/manager-ai-conversations?search={identifier}`        | `contact_id`, `platform_identifier`                    | **HIGH**   |
| **Customers Page → Social Contact Detail** | `/manager-social-contacts?search={identifier}`         | `contact_id`                                           | **MEDIUM** |
| **AI Conversations → Tickets**             | `/manager-tickets?search={ticket_number}`              | ticket linked to session                               | **HIGH**   |
| **Dashboard → AI Conversations**           | `/manager-ai-conversations`                            | Quick action                                           | **MEDIUM** |
| **Dashboard → Customers**                  | `/manager-customers`                                   | Quick action                                           | **MEDIUM** |
| **Social Contacts → Tickets**              | `/manager-tickets?search={contact_name}`               | tickets by contact                                     | **MEDIUM** |
| **Team Page → Agent Tickets**              | `/manager-tickets?assignee={agent_id}`                 | `agent_id`                                             | **MEDIUM** |

---

## 2. Implementation Tasks

### Task 1: Ticket Detail Modal — Customer Profile Link

**File:** `apps/admin/components/manager/ticket-detail-modal.tsx`

**Current state:** The modal has `requester_id`, `requester_name`, `requester_email`, and all platform `*_contact_id` fields. But clicking the requester name does nothing.

**Changes needed:**

In the Requester section (currently a static display), add clickable navigation:

- If ticket has a `requester_id` (portal user) → link to `/manager-customers?search={requester_email}`
- If ticket has a platform contact ID (e.g., `whatsapp_contact_id`) → link to `/manager-social-contacts?search={platform_identifier}`
- Show the platform icon next to the requester name for social media tickets

**Data already available:** All fields exist in the `TicketDetail` interface and are returned by `get_ticket` RPC. No new RPCs needed.

### Task 2: Ticket Detail Modal — Source-Aware Conversation Link Enhancement

**File:** `apps/admin/components/manager/ticket-detail-modal.tsx`

**Current state:** Two static link cards at the bottom — one for AI chat (social), one for internal conversations.

**Changes needed:**

- For social tickets: show platform badge (WhatsApp/Messenger/etc.) with the AI chat link
- For web/portal tickets: show only the internal conversations link
- Both links should be visually distinct and prominent

**Data already available:** `ticket.source` and `ticket.chat_session_id`. No new RPCs needed.

### Task 3: Unified Customers Page — Action Links

**File:** `apps/admin/app/(manager)/manager-customers/page.tsx`

**Current state:** Customer table rows are clickable (`cursor-pointer hover:bg-muted/50`) but have NO click handler. No navigation actions.

**Changes needed:**

Add a row click handler or action menu with:

1. **عرض التذاكر** → `/manager-tickets?search={display_name}` (filter tickets by this customer)
2. **عرض المحادثات** → `/manager-ai-conversations?search={platform_identifier}` (for social customers)
3. **عرض بيانات الاتصال** → `/manager-social-contacts?search={platform_identifier}` (for social customers)
4. **عرض المحادثات الداخلية** → `/manager-conversations` (for portal customers)

**Data already available:** `customer_id`, `contact_id`, `user_id`, `platform`, `platform_identifier`, `display_name`, `user_email`. No new RPCs needed.

### Task 4: AI Conversations Page — Ticket Link in Chat Detail

**File:** `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`

**Current state:** The chat detail modal shows conversation messages. If a ticket was created from this conversation, there's no link to view it.

**Changes needed:**

- When viewing a conversation, if a ticket was created from it (linked via `chat_session_id`), show a link to the ticket
- Need to check if the conversation detail API returns any ticket reference

**RPC check needed:** The `get_ai_conversation_detail` or similar RPC may not return `ticket_id`. If not, we need to either:

- Add a reverse lookup: given a `chat_session_id`, find the ticket
- Or add ticket info to the conversation detail response

**SQL to verify:**

```sql
SELECT
    'public' AS schema_name,
    p.proname AS function_name,
    pg_get_functiondef(p.oid) || ';' AS ddl_to_run
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname IN (
    'get_ai_conversations',
    'get_ai_conversation_detail',
    'get_social_contacts',
    'count_social_contacts',
    'get_unified_customers'
  )
ORDER BY p.proname;
```

### Task 5: Social Contacts Page — Tickets Link

**File:** `apps/admin/app/(manager)/manager-social-contacts/page.tsx`

**Current state:** Contact detail dialog has a "عرض المحادثات" button linking to AI conversations. No ticket link exists.

**Changes needed:**

Add a "عرض التذاكر" button in the contact detail dialog that navigates to `/manager-tickets?search={display_name}` or filters by the platform contact ID.

**Data already available:** `contact_id`, `platform`, `display_name`. No new RPCs needed.

### Task 6: Dashboard — Quick Access to All Features

**File:** `apps/admin/app/(manager)/manager-dashboard/manager-dashboard-content.tsx`

**Current state:** Quick actions link to Tickets, Team, and Analytics only.

**Changes needed:**

Add quick action buttons for:

- **محادثات الذكاء الاصطناعي** → `/manager-ai-conversations`
- **العملاء** → `/manager-customers`
- **جهات اتصال سوشل ميديا** → `/manager-social-contacts`

Replace the Analytics link (now commented out in navigation) with AI Conversations.

**No new RPCs needed.**

### Task 7: Team Page — Agent Ticket Link

**File:** `apps/admin/app/(manager)/manager-team/page.tsx`

**Current state:** Team member list shows agents. Clicking doesn't navigate to their tickets.

**Changes needed:**

Add a link or action on each agent row to view their assigned tickets: `/manager-tickets?assignee={agent_id}`

**No new RPCs needed.**

---

## 3. RPCs Needing Verification

The following RPCs are used across the features and need to be verified for existence and consistency. Run this query on your production database:

```sql
-- =====================================================
-- Check related RPC function definitions
-- =====================================================
SELECT
    'public' AS schema_name,
    p.proname AS function_name,
    pg_get_functiondef(p.oid) || ';' AS ddl_to_run
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname IN (
    -- Ticket RPCs (verified)
    'list_tickets',
    'get_ticket',
    'list_ticket_messages',
    'create_ticket_message',
    -- Customer RPCs (needs verification)
    'get_unified_customers',
    -- Social contact RPCs (needs verification)
    'get_social_contacts',
    'count_social_contacts',
    -- AI conversation RPCs (needs verification)
    'get_ai_conversations',
    'get_ai_conversation_detail',
    -- Reverse lookup: ticket by chat_session_id (may not exist)
    'get_ticket_by_session'
  )
ORDER BY p.proname;
```

Also check `tenant_template` schema:

```sql
SELECT
    'tenant_template' AS schema_name,
    p.proname AS function_name,
    pg_get_functiondef(p.oid) || ';' AS ddl_to_run
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'template'
  AND p.proname IN (
    'get_unified_customers',
    'get_social_contacts',
    'count_social_contacts'
  )
ORDER BY p.proname;
```

### RPC Verification Results (2026-03-14)

**Verified EXIST (public + template):**

- `get_unified_customers` ✅
- `get_social_contacts` ✅
- `count_social_contacts` ✅
- `get_unified_conversations` ✅ (AI conversations list)
- `count_unified_conversations` ✅ (AI conversations count)
- `get_conversation_detail` ✅ (AI conversation detail)
- `get_conversation_messages` ✅ (AI conversation messages)

**Missing (not needed — workaround available):**

- `get_ticket_by_session` — can use `list_tickets` with `chat_session_id` filter instead
- `get_ai_conversations` / `get_ai_conversation_detail` — these don't exist; the actual RPCs are `get_unified_conversations` and `get_conversation_detail`

**Conclusion: No new RPCs needed. All cross-linking can be done with existing RPCs and URL parameters.**

---

## 4. Tables Needing Verification

If any of the RPCs above are missing, we'll need the following table structures to create them:

```sql
-- Only needed if RPCs are missing
-- Chat sessions table (for AI conversation linking)
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'template'
  AND table_name = 'chat_sessions'
ORDER BY ordinal_position;

-- Social contact tables (for unified customer view)
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'template'
  AND table_name IN ('whatsapp_contacts', 'messenger_contacts', 'instagram_contacts', 'telegram_contacts', 'tiktok_contacts')
ORDER BY table_name, ordinal_position;
```

---

## 5. UI Changes Summary

### 5.1 Ticket Detail Modal (`ticket-detail-modal.tsx`)

```
BEFORE:                          AFTER:
┌──────────────────────┐        ┌──────────────────────┐
│ مقدم الطلب           │        │ مقدم الطلب    [→]    │  ← Clickable link
│ أحمد محمد            │        │ 📱 أحمد محمد         │  ← Platform icon
│                      │        │ ahmed@email.com      │
│                      │        │ [عرض الملف] [تذاكره] │  ← Action buttons
└──────────────────────┘        └──────────────────────┘

┌──────────────────────┐        ┌──────────────────────┐
│ المحادثات            │        │ المحادثات            │
│ [🤖 محادثة الذكاء]   │        │ [🤖 محادثة واتساب]   │  ← Platform name
│ [💬 المحادثات الداخلية]│       │ [💬 المحادثات الداخلية]│
└──────────────────────┘        └──────────────────────┘
```

### 5.2 Unified Customers Page (`manager-customers/page.tsx`)

```
BEFORE:                          AFTER:
┌─────────────────────────┐     ┌─────────────────────────────┐
│ أحمد │ واتساب │ معتمد   │     │ أحمد │ واتساب │ معتمد │ ⋮  │ ← Actions menu
│      │        │         │     │      │        │       │    │
│ (no actions)            │     │ [عرض التذاكر]               │
│                         │     │ [عرض المحادثات]             │
│                         │     │ [عرض بيانات الاتصال]        │
└─────────────────────────┘     └─────────────────────────────┘
```

### 5.3 AI Conversations Chat Detail

```
BEFORE:                          AFTER:
┌──────────────────────┐        ┌──────────────────────┐
│ Header + Messages    │        │ Header + Messages    │
│                      │        │ ┌──────────────────┐ │
│                      │        │ │ 🎫 تذكرة مرتبطة │ │  ← If ticket linked
│                      │        │ │ TKT-000123       │ │
│                      │        │ │ [عرض التذكرة]    │ │
│                      │        │ └──────────────────┘ │
└──────────────────────┘        └──────────────────────┘
```

### 5.4 Dashboard Quick Actions

```
BEFORE:                          AFTER:
[إدارة التذاكر] [الفريق]       [إدارة التذاكر] [محادثات AI] [العملاء]
    [التحليلات]                     [الفريق] [جهات الاتصال]
```

---

## 6. Route Config Verification

All manager routes are already registered in `route-config.ts`. Verified routes:

| Route                         | In Config | Status |
| ----------------------------- | --------- | ------ |
| `/manager-dashboard`          | ✅        | OK     |
| `/manager-tickets`            | ✅        | OK     |
| `/manager-ai-conversations`   | ✅        | OK     |
| `/manager-social-contacts`    | ✅        | OK     |
| `/manager-conversations`      | ✅        | OK     |
| `/manager-customers`          | ✅        | OK     |
| `/manager-team`               | ✅        | OK     |
| `/manager-broadcasts`         | ✅        | OK     |
| `/manager-whatsapp-templates` | ✅        | OK     |
| `/manager-contact-lists`      | ✅        | OK     |
| `/manager-services`           | ✅        | OK     |
| `/manager-products`           | ✅        | OK     |

**No route config changes needed.**

---

## 7. Implementation Order

| Step | Task                                 | Files                               | Difficulty | Dependencies            |
| ---- | ------------------------------------ | ----------------------------------- | ---------- | ----------------------- |
| 1    | Verify RPCs exist (user runs SQL)    | DB                                  | Low        | None                    |
| 2    | Ticket Modal → Customer Profile Link | `ticket-detail-modal.tsx`           | Low        | None                    |
| 3    | Customers Page → Action Links        | `manager-customers/page.tsx`        | Medium     | None                    |
| 4    | Social Contacts → Tickets Link       | `manager-social-contacts/page.tsx`  | Low        | None                    |
| 5    | AI Conversations → Ticket Link       | `manager-ai-conversations/page.tsx` | Medium     | Step 1 (need RPC check) |
| 6    | Dashboard → Quick Access             | `manager-dashboard-content.tsx`     | Low        | None                    |
| 7    | Team Page → Agent Tickets Link       | `manager-team/page.tsx`             | Low        | None                    |

---

## 8. Feature Linking Diagram

```
                    ┌─────────────────────┐
                    │   لوحة التحكم       │
                    │  /manager-dashboard  │
                    └──────┬──────────────┘
                           │
            ┌──────────────┼──────────────────┐
            │              │                  │
            ▼              ▼                  ▼
   ┌────────────┐  ┌──────────────┐  ┌──────────────┐
   │  التذاكر   │  │ محادثات AI   │  │   العملاء    │
   │/m-tickets  │  │/m-ai-conv    │  │/m-customers  │
   └─┬──────┬───┘  └──┬───────┬──┘  └──┬────────┬──┘
     │      │         │       │        │        │
     │      │         │       │        │        │
     ▼      ▼         ▼       ▼        ▼        ▼
┌────────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
│Customer│ │ AI   │ │Social│ │Ticket│ │ AI   │ │Ticket│
│Profile │ │Chat  │ │Cont. │ │Detail│ │Conv. │ │List  │
└────────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘

    ◄───── Bidirectional Links ─────►

Each feature links TO and FROM related features via URL parameters:
- ?search={name}        → Text search filter
- ?session={id}         → Auto-open specific conversation
- ?assignee={agent_id}  → Filter tickets by agent
- ?requester={user_id}  → Filter tickets by requester (future)
- ?source={platform}    → Filter tickets by source (future)
```

---

## 9. URL Parameter Conventions

All cross-linking uses consistent URL parameters:

| Parameter  | Used By                                      | Purpose                                       |
| ---------- | -------------------------------------------- | --------------------------------------------- |
| `search`   | Tickets, AI Conv, Social Contacts, Customers | Text search filter                            |
| `session`  | AI Conversations                             | Auto-open specific conversation by session ID |
| `assignee` | Tickets                                      | Filter by assigned agent                      |
| `status`   | Tickets, Conversations                       | Filter by status                              |
| `platform` | Social Contacts, Customers                   | Filter by platform                            |
| `source`   | Tickets (future)                             | Filter by ticket source                       |

---

## 10. Next Steps

1. **Run the SQL queries in Section 3** to verify which RPCs exist
2. **Provide any missing RPC definitions** so we can assess if new ones are needed
3. **Start implementation** following the order in Section 7
4. Steps 2-4 and 6-7 can be implemented immediately (no DB changes needed)
5. Step 5 may require a new RPC or client-side workaround depending on verification results
