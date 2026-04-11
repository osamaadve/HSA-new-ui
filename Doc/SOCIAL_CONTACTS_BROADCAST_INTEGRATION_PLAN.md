# Social Media Contacts & Broadcast Integration — Comprehensive Analysis & Implementation Plan

> **Date:** March 7, 2025  
> **Scope:** AI Conversations → Social Contacts → Users → Products/Services → Contact Lists → Broadcasts  
> **Goal:** Capture every social media interaction as a reusable contact, optionally convert contacts into authenticated system users, leverage product/service catalogs for social commerce, wire everything into the broadcast/contact-list engine, and unlock world-class business automation.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current System Architecture](#2-current-system-architecture)
3. [Feature Analysis — AI Conversations](#3-feature-analysis--ai-conversations)
4. [Feature Analysis — Social Media Webhooks & Send Functions](#4-feature-analysis--social-media-webhooks--send-functions)
5. [Feature Analysis — Broadcasts & Contact Lists](#5-feature-analysis--broadcasts--contact-lists)
6. [Feature Analysis — Users, Products & Services](#6-feature-analysis--users-products--services)
7. [Gap Analysis — What's Missing](#7-gap-analysis--whats-missing)
8. [Business Features & Opportunities](#8-business-features--opportunities)
9. [Technical Implementation Plan](#9-technical-implementation-plan)
10. [Database Changes](#10-database-changes)
11. [Edge Function Changes](#11-edge-function-changes)
12. [API Route Changes](#12-api-route-changes)
13. [UI Changes](#13-ui-changes)
14. [Migration Strategy](#14-migration-strategy)
15. [Priority & Phasing](#15-priority--phasing)

---

## 1. Executive Summary

The HSA platform has a mature, multi-tenant social media AI conversation engine (WhatsApp, Messenger, Instagram, Telegram, TikTok), a broadcast/contact-list system, a full users table with Supabase Auth integration, and rich product/service catalogs — **but these pillars are not wired together**. Platform contacts created by webhooks live in siloed `*_contacts` tables. The broadcast system's `contact_list_members` table has optional `*_contact_id` foreign keys, but **no automated pipeline fills them**. Social contacts cannot be promoted to system users. Products and services exist but have no social commerce channel.

### The Opportunity

Every inbound social media message already creates a contact record (`whatsapp_contacts`, `messenger_contacts`, etc.). Each tenant already has a `users` table (Supabase Auth-backed, with roles), a `products` catalog (with pricing, inventory, media), and a `service_catalog` (with fees, documents, workflows). By wiring these together, we can:

- **Turn every conversation into a reachable broadcast recipient** — zero manual data entry
- **Convert high-value contacts into authenticated system users** — unlocking personalized service, order history, and loyalty features
- **Send product/service catalogs via social media** — WhatsApp product cards, Instagram catalogs, Telegram rich messages
- **Run targeted promotional broadcasts** — "New product launch" to contacts who asked about that category
- **Enable social commerce flows** — browse catalog → inquire via chat → place order → get status updates
- **Power re-engagement campaigns** — drip sequences, abandoned-interest follow-ups, seasonal promotions
- **Provide a single CRM-like contacts view** across all platforms with purchase/service history

### Key Numbers

| Metric                                        | Current State                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| Platform contact tables                       | 5 (WhatsApp, Messenger, Instagram, Telegram, TikTok)                      |
| Contact list members columns for platform IDs | ✅ Present but never populated automatically                              |
| Webhook → contact auto-creation               | ✅ Working per platform                                                   |
| Webhook → contact list sync                   | ❌ Missing                                                                |
| Unified contacts view                         | ❌ Missing (unified_conversations exists, but for sessions, not contacts) |
| Dynamic list evaluation                       | ❌ Schema only, no evaluator                                              |
| Cross-channel contact merging                 | ❌ Missing                                                                |
| Contact → System user conversion              | ❌ Missing (manual auth verification only)                                |
| Products table                                | ✅ Full catalog with pricing, inventory, media, categories                |
| Service catalog                               | ✅ Full catalog with fees, documents, workflows                           |
| Product/Service → Social broadcast            | ❌ Missing                                                                |
| Social commerce flow                          | ❌ Missing                                                                |

---

## 2. Current System Architecture

### 2.1 Data Flow Overview

```
Customer sends message on WhatsApp/Messenger/Instagram/Telegram/TikTok
        │
        ▼
  [Platform Webhook Edge Function]
  (whatsapp-webhook, messenger-webhook, etc.)
        │
        ├── 1. Verify signature
        ├── 2. Resolve tenant
        ├── 3. Resolve/Create contact  ← CONTACT CREATED HERE
        │       └── resolve_*_contact() RPC
        ├── 4. Create/resume chat session
        ├── 5. Check session mode (ai/human/paused)
        ├── 6. Call AI (ai-chat-rag) if mode=ai
        ├── 7. Send response via *-send function
        └── 8. Store messages in chat_messages
```

```
Manager creates broadcast
        │
        ▼
  [Admin UI] → [API /api/broadcasts] → create_broadcast RPC
        │
        ▼
  [Start Broadcast] → start_broadcast RPC
        │  └── Copies contact_list_members → broadcast_recipients
        ▼
  [broadcast-sender Edge Function]
        │
        ├── Gets batch of pending recipients
        ├── For each recipient + each channel:
        │   ├── Resolve platform contact ID → platform identifier
        │   └── Call *-send edge function
        └── Update counters & status
```

### 2.2 Core Tables (Per Tenant Schema)

| Table                  | Purpose                    | Key Columns                                                                  |
| ---------------------- | -------------------------- | ---------------------------------------------------------------------------- |
| `whatsapp_contacts`    | WhatsApp contact records   | `phone_number`, `user_id`, `auth_status`, `display_name`                     |
| `messenger_contacts`   | Messenger contact records  | `psid`, `user_id`, `auth_status`, `display_name`, `profile_pic_url`          |
| `instagram_contacts`   | Instagram contact records  | `igsid`, `username`, `user_id`, `auth_status`                                |
| `telegram_contacts`    | Telegram contact records   | `telegram_chat_id`, `username`, `first_name`, `last_name`, `user_id`         |
| `tiktok_contacts`      | TikTok contact records     | `open_id`, `username`, `user_id`                                             |
| `chat_sessions`        | Conversation sessions      | `channel`, `whatsapp_contact_id`, `messenger_contact_id`, etc., `mode`       |
| `chat_messages`        | All messages               | `session_id`, `role`, `content`, `channel`, `delivery_status`                |
| `contact_lists`        | Named broadcast lists      | `name`, `list_type`, `filter_criteria`, `contact_count`                      |
| `contact_list_members` | Members of a list          | `phone_number`, `email`, `whatsapp_contact_id`, `messenger_contact_id`, etc. |
| `broadcasts`           | Campaign definitions       | `list_id`, `channels`, `message_text`, `status`, sent/delivered counts       |
| `broadcast_recipients` | Per-recipient tracking     | `phone_number`, `*_contact_id`, `status`, `channel_status`                   |
| `users`                | Authenticated system users | `auth_user_id`, `full_name`, `email`, `role`, `district_id`                  |
| `products`             | Product catalog            | `name_ar`, `price`, `sale_price`, `images`, `sku`, `stock_quantity`          |
| `service_catalog`      | Service catalog            | `service_name_ar`, `fees_amount`, `conditions`, `workflow`                   |
| `product_categories`   | Hierarchical categories    | `name_ar`, `parent_id`, `icon`, `color`                                      |

**Public Schema Tables:**

| Table                 | Purpose                 | Key Columns                                                |
| --------------------- | ----------------------- | ---------------------------------------------------------- |
| `tenants`             | Tenant registry         | `id`, `schema_name`, `status`, `subscription_tier`         |
| `user_tenant_mapping` | Auth user ↔ Tenant link | `user_id` (→ auth.users), `tenant_id`, `role`, `is_active` |

### 2.3 Key RPC Functions

| Function                    | Layer             | Purpose                             |
| --------------------------- | ----------------- | ----------------------------------- |
| `resolve_whatsapp_contact`  | Template + Public | Upsert contact from webhook         |
| `resolve_messenger_contact` | Template + Public | Upsert contact from webhook         |
| `get_unified_conversations` | Template + Public | List sessions across platforms      |
| `get_conversation_detail`   | Template + Public | Session detail with contact info    |
| `takeover_conversation`     | Template + Public | Agent takes over from AI            |
| `release_conversation`      | Template + Public | Return session to AI                |
| `create_contact_list`       | Template + Public | Create a named list                 |
| `add_list_members`          | Template + Public | Batch add members to list           |
| `create_broadcast`          | Template + Public | Create a campaign                   |
| `start_broadcast`           | Template + Public | Populate recipients & begin sending |
| `get_next_broadcast_batch`  | Template + Public | Get pending recipients for sender   |

### 2.4 Edge Functions

| Function            | Type      | Purpose                                        |
| ------------------- | --------- | ---------------------------------------------- |
| `whatsapp-webhook`  | Webhook   | Inbound WhatsApp messages → AI → response      |
| `messenger-webhook` | Webhook   | Inbound Messenger messages → AI → response     |
| `instagram-webhook` | Webhook   | Inbound Instagram messages → AI → response     |
| `telegram-webhook`  | Webhook   | Inbound Telegram messages → AI → response      |
| `whatsapp-send`     | Sender    | Send WhatsApp message (agent/system/broadcast) |
| `messenger-send`    | Sender    | Send Messenger message                         |
| `instagram-send`    | Sender    | Send Instagram message                         |
| `telegram-send`     | Sender    | Send Telegram message                          |
| `tiktok-send`       | Sender    | Send TikTok message                            |
| `broadcast-sender`  | Processor | Process broadcast queue, dispatch to \*-send   |
| `broadcast-webhook` | Webhook   | Delivery status callbacks from providers       |

---

## 3. Feature Analysis — AI Conversations

### 3.1 Manager AI Conversations (`manager-ai-conversations`)

- **72 KB page** — full-featured conversation management UI
- Lists all social media conversations via `get_unified_conversations` RPC
- Filters by: channel, search, auth status, date range, mode, tags
- Conversation detail view with: contact info, messaging window status, session mode
- **Takeover/Release**: Manager can take over from AI (human mode) or release back to AI
- **Templates**: Pre-written response templates for agent replies during takeover
- **Tags**: Tagging conversations for organization
- **Analytics**: Conversation analytics dashboard
- **Notifications**: Keyword alerts, unread tracking

### 3.2 Agent AI Conversations (`agent-ai-conversations`)

- **27 KB page** — simplified agent view
- Same core functionality but scoped to agent permissions
- Can takeover conversations assigned to them

### 3.3 Session Mode State Machine

```
        ┌──────┐
 ───────►  AI  ◄───────
        └──┬───┘       │
  takeover │    release │
        ┌──▼───┐       │
        │HUMAN ├───────┘
        └──┬───┘
  pause    │
        ┌──▼───┐
        │PAUSED│
        └──────┘
```

- **AI mode**: Webhook processes message through ai-chat-rag, sends auto-response
- **Human mode**: Webhook stores user message only, no AI response; agent replies manually
- **Paused mode**: Messages stored but no response
- Auto-release after configurable timeout (default 60 min)

### 3.4 Messaging Window

- WhatsApp/Messenger/Instagram: **24-hour window** from last user message
- Telegram: **Unlimited** (no window restriction)
- Window status calculated in `get_conversation_detail` and `get_unified_conversations`

---

## 4. Feature Analysis — Social Media Webhooks & Send Functions

### 4.1 Webhook Flow (All Platforms)

Each webhook follows the same pattern:

1. **Signature verification** — platform-specific (HMAC-SHA256 for Meta, etc.)
2. **Tenant resolution** — map platform identifier (session name, page ID, bot token) to tenant
3. **Contact resolution** — `resolve_*_contact()` RPC: find or create contact
4. **Session management** — `create_*_session()` RPC: find active session or create new
5. **Mode check** — `get_session_mode()`: if human/paused, store message and skip AI
6. **AI processing** — call `ai-chat-rag` edge function
7. **Response delivery** — send via platform provider
8. **Status tracking** — delivery status updates

### 4.2 Contact Resolution Detail

The `resolve_*_contact()` functions:

- Look up contact by platform identifier (phone_number, PSID, IGSID, chat_id, open_id)
- If not found: **INSERT new contact** with platform ID and display name
- If found: **UPDATE** last_message_at, total_messages, display_name
- Return: `contact_id`, `user_id` (if authenticated), `auth_status`, `is_new_contact`
- **Key insight**: New contacts are created with `auth_status = 'unauthenticated'` and `user_id = NULL`

### 4.3 Send Functions

Each `*-send` function:

- Accepts `tenant_id` + platform identifier (phone, PSID, chat_id, etc.) + message
- Resolves channel configuration (API keys, tokens)
- Sends via provider API
- Supports message queuing for rate limits
- Can store messages in `chat_messages` (for agent replies)

### 4.4 What Contacts Look Like

```sql
-- WhatsApp contact (created by webhook)
{
  id: uuid,
  phone_number: '+966501234567',
  display_name: 'محمد',
  user_id: NULL,              -- Not linked to a system user
  auth_status: 'unauthenticated',
  total_messages: 15,
  total_sessions: 3,
  last_message_at: '2025-03-06T...',
  last_user_message_at: '2025-03-06T...'  -- Phase 7 addition
}
```

---

## 5. Feature Analysis — Broadcasts & Contact Lists

### 5.1 Contact Lists

- **Types**: `manual` (hand-picked), `dynamic` (filter-based), `import` (CSV)
- **Members** have: `phone_number`, `email`, `display_name`, `user_id`, and platform-specific contact IDs (`whatsapp_contact_id`, `messenger_contact_id`, `instagram_contact_id`, `telegram_contact_id`)
- **Subscription management**: `is_subscribed`, `unsubscribed_at`
- **Tags & custom fields** per member

### 5.2 Broadcasts

- **Multi-channel**: WhatsApp, Messenger, Instagram, Telegram, Email
- **Scheduling**: Immediate or scheduled
- **Rate limiting**: Configurable messages/second
- **Quiet hours**: Configurable start/end with timezone
- **Status lifecycle**: `draft → scheduled → sending → completed/paused/cancelled/failed`
- **Metrics**: total_recipients, sent, delivered, read, failed, skipped counts
- **Batch processing**: `broadcast-sender` processes in batches of 50 via `get_next_broadcast_batch`

### 5.3 Broadcast Sender Flow

```
broadcast-sender (cron or manual trigger)
  │
  ├── getActiveBroadcasts() — find broadcasts with status='sending'
  │
  └── For each broadcast:
      ├── Check quiet hours
      ├── getNextBatch() — get_next_broadcast_batch RPC (50 recipients)
      │
      └── For each recipient:
          ├── Check broadcast still 'sending' (pause-aware)
          ├── For each channel in broadcast.channels:
          │   ├── Resolve platform contact ID → platform identifier
          │   │   └── SQL: SELECT psid/phone/chat_id FROM *_contacts WHERE id = contact_id
          │   └── Call *-send edge function
          ├── Update recipient status
          └── Increment broadcast counters
```

### 5.4 Current Contact List Population

**Manual only** — contacts are added via:

- `add_list_members` RPC with JSON array of members
- CSV import via `/api/contact-lists/import`
- No automatic population from social media contacts

---

## 6. Feature Analysis — Users, Products & Services

### 6.1 Users Table (Full Schema)

Each tenant has a `users` table backed by Supabase Auth (`auth.users`). Key details:

```sql
users (
  id uuid PRIMARY KEY,
  auth_user_id uuid NOT NULL,          -- FK to auth.users (Supabase Auth)
  email varchar(255) NOT NULL,
  full_name varchar(255),
  role varchar(50) DEFAULT 'customer', -- system_admin | support_manager | support_agent | customer
  team_id uuid → teams(id),
  avatar_url text,
  is_active boolean DEFAULT true,
  notification_preferences jsonb,      -- granular per-event notification config
  last_login_at timestamptz,
  district_id uuid → districts(id),
  created_at, updated_at
)
```

**Auth flow**: When a user is created, a corresponding `auth.users` record exists in Supabase Auth. The `auth_user_id` links the tenant-scoped user to the global auth identity. The `custom-access-token` edge function enriches JWTs with `tenant_id`, `schema_name`, `tenant_role` on every login.

**Roles**: `system_admin`, `support_manager`, `support_agent`, `customer` — the `customer` role is the one relevant for social media contact conversion.

### 6.2 User-Tenant Mapping Table (`public.user_tenant_mapping`)

A **public schema** table that links Supabase Auth users to specific tenants. This is the multi-tenancy glue — without a row here, a user cannot access any tenant.

```sql
public.user_tenant_mapping (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,             -- FK to auth.users (Supabase Auth ID)
  tenant_id uuid NOT NULL → tenants(id),
  role varchar(50) DEFAULT 'customer', -- same role set as tenant.users
  is_active boolean DEFAULT true,
  joined_at timestamptz DEFAULT now(),
  last_login timestamptz,
  created_at, updated_at,
  UNIQUE (user_id, tenant_id)         -- one mapping per user per tenant
)
```

**How it works in the auth flow:**

1. User logs in via Supabase Auth → `custom-access-token` edge function fires
2. Edge function calls `get_custom_claims(auth_user_id)` which queries `user_tenant_mapping` to find the user's tenant
3. JWT is enriched with `tenant_id`, `schema_name`, `tenant_role`
4. All subsequent API calls use these JWT claims for tenant-scoped access

**Critical for Contact → User conversion:** When converting a social contact to a system user, we must create **three records**:

1. `auth.users` (Supabase Auth identity)
2. `public.user_tenant_mapping` (links auth user to tenant with role)
3. `tenant.users` (tenant-scoped user profile with email, name, district, etc.)

Without the `user_tenant_mapping` row, the converted user would have an auth account but **no tenant access** — the JWT hook would return no tenant context and the user couldn't log in.

### 6.3 Contact ↔ User Linking (Current State)

- Each `*_contacts` table has a `user_id` column referencing `users.id`
- When a social media contact authenticates (email verification flow in webhook), `user_id` is set and `auth_status` becomes `authenticated`
- `auth_status` transitions: `unauthenticated → pending_verification → authenticated`
- **Most social contacts remain `unauthenticated` with `user_id = NULL`**
- The current auth flow requires the **customer to initiate** verification by providing their email in the chat

### 6.4 Contact → User Conversion Opportunity

**Currently missing**: A manager/system-initiated flow to convert a social contact into a system user. This would:

1. Create an `auth.users` record via `supabase.auth.admin.createUser()` (email + auto-generated password or magic link)
2. Insert a `public.user_tenant_mapping` row linking `auth.users.id` → `tenants.id` with `role = 'customer'`
3. Create a `tenant.users` record with `role = 'customer'`, `auth_user_id`, `email`, `full_name`
4. Update the `*_contacts` record to set `user_id` and `auth_status = 'authenticated'`
5. Optionally notify the contact via their social channel ("You now have an account!")

**Why this matters**:

- Authenticated users can access the customer portal (view tickets, track orders)
- User records have `notification_preferences`, `district_id`, `team_id` — enabling richer segmentation
- The broadcast system's `contact_list_members.user_id` becomes populated, unlocking user-based targeting
- Features requiring `requester_id` (tickets, orders, favorites) now work for social contacts

### 6.5 Products Table (Full Schema)

Each tenant has a rich `products` catalog:

```sql
products (
  id uuid PRIMARY KEY,
  category_id uuid → product_categories(id),
  name_ar varchar(200) NOT NULL,       -- Arabic name (primary)
  name_en varchar(200),                -- English name
  description_ar text,
  description_en text,
  short_description_ar varchar(500),

  -- Pricing
  price decimal(10,2),
  sale_price decimal(10,2),            -- Promotional price
  currency varchar(3) DEFAULT 'SAR',

  -- Media
  thumbnail_url text,
  images jsonb DEFAULT '[]',           -- Array of image objects
  video_url text,

  -- Inventory
  sku varchar(50),
  stock_quantity integer DEFAULT 0,
  track_inventory boolean DEFAULT false,
  low_stock_threshold integer DEFAULT 5,

  -- Metadata
  tags jsonb DEFAULT '[]',
  specifications jsonb DEFAULT '[]',   -- Key-value product specs
  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,
  display_order integer DEFAULT 0,
  created_at, updated_at
)
```

**Product Categories** support hierarchical nesting (`parent_id`), with Arabic/English names, icons, colors, images, and featured flags.

**Key capabilities already built**: Full-text Arabic search (`gin` index on `name_ar`), SKU lookup, featured/active filtering, inventory tracking.

### 6.6 Service Catalog Table (Full Schema)

Each tenant has a `service_catalog` for government/enterprise services:

```sql
service_catalog (
  id uuid PRIMARY KEY,
  section_code varchar(20) NOT NULL,    -- Department/section code
  section_name_ar varchar(100) NOT NULL,
  agency_name_ar varchar(200),
  service_name_ar varchar(200) NOT NULL,
  description_ar text,

  -- Requirements
  conditions jsonb DEFAULT '[]',        -- List of conditions/prerequisites
  required_documents jsonb DEFAULT '[]', -- Required documents list

  -- Pricing & Duration
  fees_text varchar(100),
  fees_amount integer,
  duration_text varchar(100),
  duration_hours integer,

  -- Process
  workflow jsonb DEFAULT '[]',          -- Step-by-step workflow

  -- Linking
  category_id uuid → ticket_categories(id),
  knowledge_article_id uuid → knowledge_articles(id),
  legal_reference text,

  -- Media
  images jsonb DEFAULT '[]',
  thumbnail_url text,
  video_url text,
  gallery_enabled boolean DEFAULT true,
  is_featured boolean DEFAULT false,

  display_order integer, is_active boolean,
  created_at, updated_at
)
```

**Key capabilities**: Section-based organization, Arabic full-text search, linked to knowledge articles and ticket categories, detailed workflow steps, required documents tracking.

### 6.7 Supporting Tables

| Table                | Purpose                                                  |
| -------------------- | -------------------------------------------------------- |
| `product_categories` | Hierarchical product categorization (parent_id self-ref) |
| `customer_favorites` | User-product favorites tracking                          |
| `service_views`      | Service page view analytics                              |
| `ticket_categories`  | Service → ticket category linking                        |
| `knowledge_articles` | Service → knowledge base linking                         |
| `districts`          | Geographic segmentation for users                        |
| `teams`              | Agent team organization                                  |

### 6.8 What Products & Services Unlock for Social Commerce

```
┌─────────────────────────────────────────────────────────────┐
│                    CURRENT STATE                             │
│                                                              │
│  Products ──── Admin Panel only (manager views/edits)        │
│  Services ──── Admin Panel + Customer Portal (web only)      │
│  Social ────── AI Chat only (no catalog awareness)           │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                    TARGET STATE                               │
│                                                              │
│  Products ──┬── Admin Panel (manage)                         │
│             ├── Social channels (browse, inquire, order)     │
│             ├── Broadcast (promotional campaigns)            │
│             └── AI Chat (product recommendations)            │
│                                                              │
│  Services ──┬── Admin Panel (manage)                         │
│             ├── Social channels (inquire, apply, track)      │
│             ├── Broadcast (service announcements)            │
│             └── AI Chat (service guidance + ticket creation) │
│                                                              │
│  Contacts ──┬── Auto-captured from social                    │
│             ├── Optionally converted to system users         │
│             ├── Tagged with product/service interests        │
│             └── Targeted by purchase/inquiry history         │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. Gap Analysis — What's Missing

### 7.1 Critical Gaps

| #   | Gap                                                      | Impact                                                                             | Severity    |
| --- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------- |
| G1  | **No auto-sync from platform contacts to contact lists** | Every contact requires manual entry for broadcasts                                 | 🔴 Critical |
| G2  | **No unified contacts table/view**                       | Can't see all contacts across platforms in one place                               | 🔴 Critical |
| G3  | **Dynamic list filter_criteria never evaluated**         | `list_type='dynamic'` exists but has no evaluator                                  | 🟡 High     |
| G4  | **No cross-platform contact merging**                    | Same person on WhatsApp + Instagram = 2 unlinked contacts                          | 🟡 High     |
| G5  | **No contact-to-contact-list auto-population**           | Webhook creates contact but doesn't add to any list                                | 🔴 Critical |
| G6  | **No "All Contacts" list / smart segment**               | Can't broadcast to all contacts without manual list creation                       | 🟡 High     |
| G7  | **No opt-in/consent tracking**                           | Compliance risk for broadcast messaging                                            | 🟡 High     |
| G8  | **No contact activity/engagement scoring**               | Can't segment by engagement level                                                  | 🟠 Medium   |
| G9  | **No auto-responder / drip sequence engine**             | Only immediate or scheduled one-shot broadcasts                                    | 🟠 Medium   |
| G10 | **No webhook-triggered contact list sync**               | New contacts don't appear in lists until manually added                            | 🔴 Critical |
| G11 | **No manager-initiated contact → user conversion**       | Social contacts can't become authenticated users without self-service verification | 🔴 Critical |
| G12 | **No product catalog sharing via social channels**       | Products exist but can't be sent as rich messages on WhatsApp/Messenger/Telegram   | 🟡 High     |
| G13 | **No service catalog sharing via social channels**       | Services exist but can't be browsed or applied for via social media                | 🟡 High     |
| G14 | **No product/service-based broadcast campaigns**         | Can't send "New product" or "Service update" broadcasts with rich catalog data     | 🟡 High     |
| G15 | **No interest/inquiry tagging from AI conversations**    | AI knows what the customer asked about but doesn't tag their contact profile       | 🟡 High     |
| G16 | **No order/inquiry tracking for social contacts**        | No way to track what a social contact is interested in or has purchased            | 🟠 Medium   |
| G17 | **No product-interest-based segments**                   | Can't create lists like "contacts who asked about electronics"                     | 🟡 High     |

### 7.2 Wiring Gaps

| Component                  | Has                               | Missing                               |
| -------------------------- | --------------------------------- | ------------------------------------- |
| Webhook → Contact          | ✅ resolve\_\*\_contact           | —                                     |
| Contact → Contact List     | ❌                                | Auto-sync pipeline                    |
| Contact → System User      | ❌                                | Manager-initiated conversion RPC      |
| Contact List → Broadcast   | ✅ start_broadcast copies members | —                                     |
| Broadcast → Send           | ✅ broadcast-sender → \*-send     | —                                     |
| Contact → Unified View     | ❌                                | unified_contacts view/table           |
| Dynamic List → Evaluation  | ❌                                | Filter evaluator function             |
| Products → Social Channels | ❌                                | Product card message formatter + send |
| Services → Social Channels | ❌                                | Service info message formatter + send |
| Products → Broadcast       | ❌                                | Product-aware broadcast template      |
| AI Chat → Contact Tags     | ❌                                | Auto-tagging from conversation topics |
| Contact Tags → Segments    | ❌                                | Tag-based dynamic list filters        |

---

## 8. Business Features & Opportunities

### 8.1 Tier 1 — Foundation (Unlocks Everything)

| Feature                           | Business Value                                                                                                                                                          | Revenue Impact                                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Unified Social Contacts CRM**   | Single view of all social media contacts across 5 platforms. Search, filter, tag, view conversation history.                                                            | Operational efficiency, reduces manual lookup by 80%                                                         |
| **Auto-Capture to Contact Lists** | Every new WhatsApp/Messenger/Instagram/Telegram contact automatically added to a "master" list per channel and an "All Contacts" list                                   | Zero-effort list building, turns every conversation into a reachable prospect                                |
| **Smart Contact Segments**        | Dynamic lists based on filters: "WhatsApp contacts who messaged in last 7 days", "Authenticated contacts", "Contacts with 5+ messages"                                  | Targeted campaigns increase engagement 3-5x vs. blast messaging                                              |
| **Contact → User Conversion**     | One-click promotion of a social contact to an authenticated system user (`role='customer'`). Creates Supabase Auth account + tenant user record, links back to contact. | Unlocks portal access, order history, ticket tracking — turns anonymous contacts into identifiable customers |

### 8.2 Tier 2 — Social Commerce & Catalog Integration

| Feature                            | Business Value                                                                                                                                   | Revenue Impact                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| **Product Catalog Broadcast**      | Send product cards (image + name + price + "Order" CTA) via WhatsApp/Messenger/Instagram/Telegram. Use existing `products` table data.           | Direct revenue: each broadcast becomes a shoppable experience         |
| **Service Announcement Broadcast** | Send service updates (new service, fee change, deadline) with structured info from `service_catalog` to relevant contact segments.               | Citizen/customer awareness, reduces call center load by 30-50%        |
| **Product Interest Tagging**       | AI auto-tags contacts based on conversation topics: "asked about electronics", "interested in delivery service". Tags stored on contact profile. | Build rich customer profiles automatically from natural conversations |
| **Interest-Based Segments**        | Dynamic lists: "All contacts who asked about Category X", "Contacts interested in Service Y". Powered by AI-generated tags.                      | Precision targeting: right product to right person                    |
| **Cross-Channel Contact Merging**  | Link the same person across WhatsApp + Instagram + Telegram using email/phone matching                                                           | True 360° customer view, prevents duplicate messaging                 |
| **Engagement Scoring**             | Score contacts by: message frequency, recency, session count, response rate, product inquiries                                                   | Identify VIP customers, prioritize high-value leads                   |

### 8.3 Tier 3 — Automation & Intelligence

| Feature                                | Business Value                                                                                          | Revenue Impact                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Welcome Sequence with Catalog**      | New contact gets a welcome message + featured products/services carousel                                | 40% higher engagement; immediate value demonstration          |
| **Product Launch Campaigns**           | When a new product is added, auto-create broadcast to interested segment with product card              | Instant market reach for new offerings                        |
| **Re-engagement with Offers**          | Auto-target dormant contacts with sale_price products or seasonal services                              | Recover 15-25% of dormant contacts with compelling offers     |
| **Abandoned Interest Follow-up**       | Contact asked about a product but didn't order? Auto-follow-up after X days with a reminder or discount | Recover lost sales, proven 10-15% conversion lift             |
| **Service Deadline Reminders**         | For services with deadlines (renewal, expiry), auto-notify contacts who used that service               | Reduce missed deadlines, increase service utilization         |
| **Drip Sequences**                     | Multi-message campaigns triggered by events (new contact, tag added, user converted, product viewed)    | Nurture leads automatically through the funnel                |
| **AI-Powered Product Recommendations** | AI analyzes conversation history and recommends relevant products via social channel                    | Cross-sell/upsell: "Customers who asked about X also liked Y" |
| **Broadcast A/B Testing**              | Test message variants (with/without product image, different CTAs), track which performs better         | Optimize message effectiveness, compound gains over time      |
| **Low Stock Alerts**                   | When `stock_quantity < low_stock_threshold`, auto-notify contacts who showed interest                   | Create urgency, drive immediate purchases                     |

### 8.4 Tier 4 — Full Social Commerce Platform

| Feature                                | Business Value                                                                                     | Revenue Impact                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **In-Chat Product Browsing**           | Customer types "show me products" → AI displays category picker → product cards with "Add to Cart" | Full social storefront experience without leaving the chat    |
| **In-Chat Service Application**        | Customer types "apply for service X" → AI shows requirements, collects documents, creates ticket   | Reduce in-person visits, enable 24/7 digital service delivery |
| **Order Management via Social**        | Customer can check order status, request changes, get shipping updates via WhatsApp/Telegram       | Reduce support tickets by 40%, improve customer satisfaction  |
| **Customer Portal Access**             | Converted users can log in to web portal to see full order history, favorites, tickets             | Omni-channel customer experience                              |
| **Revenue Attribution**                | Track: broadcast → click → inquiry → order. Know exactly which campaign drove which sale           | ROI measurement for every marketing dollar                    |
| **Contact Import from External CRMs**  | Sync contacts from Salesforce, HubSpot, etc.                                                       | Enterprise integration                                        |
| **Webhook/API for External Systems**   | Expose contact events (new contact, tag change, order placed) via webhooks                         | Platform ecosystem, connect to ERP/accounting                 |
| **Multi-Language Broadcast Templates** | WhatsApp-approved templates in Arabic + English with product/service variables                     | Regulatory compliance + broader reach                         |

### 8.5 Business Impact Matrix

```
                        LOW EFFORT ◄──────────────────► HIGH EFFORT
                    ┌─────────────────────────────────────────────┐
HIGH               │                                              │
IMPACT             │  ★ Auto-Capture Lists    ★ Product Broadcasts│
                   │  ★ Contact→User Convert  ★ Interest Tagging  │
                   │  ★ Unified CRM View      ★ In-Chat Catalog   │
                   │                                              │
                   │  ★ Smart Segments         ★ Drip Sequences   │
                   │  ★ Service Announcements  ★ AI Recommendations│
                   │                                              │
LOW                │  ★ Engagement Scoring    ★ Revenue Attribution│
IMPACT             │  ★ Consent Tracking      ★ External CRM Sync │
                   └─────────────────────────────────────────────┘
```

### 8.6 Revenue Model Unlocked

| Revenue Stream              | How It Works                                                                   | Enabled By                                 |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------ |
| **Direct Product Sales**    | Product broadcast → customer inquiry → order via chat                          | Product catalog + broadcast integration    |
| **Service Fee Collection**  | Service announcement → application via chat → fee payment                      | Service catalog + social commerce          |
| **Upsell / Cross-sell**     | AI recommends higher-tier product or complementary service during conversation | AI + product interest tagging              |
| **Re-engagement Revenue**   | Dormant contact reactivated via personalized offer → purchase                  | Engagement scoring + automated campaigns   |
| **Reduced Support Costs**   | Self-service via social (order status, service info) reduces agent workload    | Contact→User conversion + in-chat browsing |
| **Higher Conversion Rates** | Targeted segments (vs. blast) → relevant content → higher click-through        | Smart segments + interest tagging          |

---

## 9. Technical Implementation Plan

### Phase 1: Unified Social Contacts (Foundation)

#### 9.1 Create `social_contacts` Unified View

A unified view that aggregates all platform contacts into a single queryable interface.

```sql
CREATE OR REPLACE VIEW template.social_contacts AS
SELECT
    'whatsapp' AS platform,
    wc.id AS contact_id,
    wc.phone_number AS platform_identifier,
    wc.display_name,
    wc.user_id,
    wc.auth_status,
    wc.total_messages,
    wc.total_sessions,
    wc.last_message_at,
    wc.last_user_message_at,
    NULL AS profile_pic_url,
    NULL AS username,
    wc.phone_number AS phone,
    NULL AS email,
    wc.metadata,
    wc.created_at
FROM template.whatsapp_contacts wc

UNION ALL

SELECT
    'messenger', mc.id, mc.psid, mc.display_name, mc.user_id, mc.auth_status,
    mc.total_messages, mc.total_sessions, mc.last_message_at, mc.last_user_message_at,
    mc.profile_pic_url, NULL, NULL, NULL, mc.metadata, mc.created_at
FROM template.messenger_contacts mc

UNION ALL

SELECT
    'instagram', ic.id, ic.igsid, ic.display_name, ic.user_id, ic.auth_status,
    ic.total_messages, ic.total_sessions, ic.last_message_at, ic.last_user_message_at,
    ic.profile_pic_url, ic.username, NULL, NULL, ic.metadata, ic.created_at
FROM template.instagram_contacts ic

UNION ALL

SELECT
    'telegram', tc.id, tc.telegram_chat_id, tc.display_name, tc.user_id, tc.auth_status,
    tc.total_messages, tc.total_sessions, tc.last_message_at, tc.last_user_message_at,
    tc.profile_pic_url, tc.username, NULL, NULL, tc.metadata, tc.created_at
FROM template.telegram_contacts tc

UNION ALL

SELECT
    'tiktok', tkc.id, tkc.open_id, tkc.display_name, tkc.user_id, tkc.auth_status,
    tkc.total_messages, tkc.total_sessions, tkc.last_message_at, tkc.last_user_message_at,
    tkc.avatar_url, tkc.username, NULL, NULL, tkc.metadata, tkc.created_at
FROM template.tiktok_contacts tkc;
```

#### 9.2 Create RPC: `get_social_contacts`

Paginated, filterable function to query the unified contacts view.

```sql
CREATE OR REPLACE FUNCTION template.get_social_contacts(
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_auth_status text DEFAULT NULL,
    p_has_user boolean DEFAULT NULL,
    p_min_messages integer DEFAULT NULL,
    p_active_since timestamptz DEFAULT NULL,
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50,
    p_sort_by text DEFAULT 'last_message_at',
    p_sort_dir text DEFAULT 'desc'
)
RETURNS TABLE(
    platform text, contact_id uuid, platform_identifier text,
    display_name text, user_id uuid, auth_status text,
    total_messages integer, total_sessions integer,
    last_message_at timestamptz, last_user_message_at timestamptz,
    profile_pic_url text, username text, phone text, email text,
    created_at timestamptz
)
```

#### 9.3 Create RPC: `count_social_contacts`

For pagination support.

#### 9.4 Create RPC: `sync_contacts_to_list`

Auto-populate a contact list from platform contacts.

```sql
CREATE OR REPLACE FUNCTION template.sync_contacts_to_list(
    p_list_id uuid,
    p_platform text DEFAULT NULL,          -- NULL = all platforms
    p_min_messages integer DEFAULT 1,
    p_active_since timestamptz DEFAULT NULL,
    p_auth_status text DEFAULT NULL
)
RETURNS TABLE(added_count integer, skipped_count integer, total_in_list integer)
```

This function:

1. Queries `social_contacts` with the given filters
2. For each contact, inserts into `contact_list_members` with the appropriate `*_contact_id` set
3. Uses `ON CONFLICT` to skip duplicates
4. Updates the cached `contact_count`

#### 9.5 Create RPC: `evaluate_dynamic_list`

Evaluates `filter_criteria` JSON for dynamic lists.

```sql
CREATE OR REPLACE FUNCTION template.evaluate_dynamic_list(p_list_id uuid)
RETURNS TABLE(added_count integer, removed_count integer, total_count integer)
```

Supports filter keys:

- `platform`: whatsapp, messenger, instagram, telegram, tiktok
- `min_messages`: minimum message count
- `active_since_days`: active in last N days
- `auth_status`: authenticated, unauthenticated
- `has_user_id`: true/false

#### 9.6 Create RPC: `auto_add_contact_to_lists`

Called by webhooks after contact resolution to auto-add new contacts to configured lists.

```sql
CREATE OR REPLACE FUNCTION template.auto_add_contact_to_lists(
    p_platform text,
    p_contact_id uuid,
    p_phone_number text DEFAULT NULL,
    p_email text DEFAULT NULL,
    p_display_name text DEFAULT NULL
)
RETURNS integer  -- number of lists the contact was added to
```

This checks for lists with `filter_criteria` containing `"auto_capture": true` and adds the contact.

### Phase 2: Webhook Integration

#### 9.7 Modify All Webhook Edge Functions

After `resolve_*_contact()` succeeds and returns `is_new_contact = true`, call a new RPC to auto-add the contact to relevant lists.

**Files to modify:**

- `supabase/functions/whatsapp-webhook/index.ts`
- `supabase/functions/messenger-webhook/index.ts`
- `supabase/functions/instagram-webhook/index.ts`
- `supabase/functions/telegram-webhook/index.ts`

**Change (same pattern in each):**

```typescript
// After resolveContact() succeeds
if (contact.is_new_contact) {
  try {
    await supabase.rpc("auto_add_contact_to_lists", {
      p_tenant_id: tenantId,
      p_platform: "whatsapp", // or 'messenger', etc.
      p_contact_id: contact.contact_id,
      p_phone_number: phoneNumber,
      p_display_name: contact.display_name || displayName,
    });
  } catch {
    /* non-critical */
  }
}
```

### Phase 3: Contact List Enhancements

#### 9.8 Add `auto_capture` Config to Contact Lists

```sql
ALTER TABLE template.contact_lists ADD COLUMN IF NOT EXISTS
    auto_capture_config jsonb DEFAULT NULL;
-- Example: {"enabled": true, "platforms": ["whatsapp", "messenger"], "min_messages": 1}
```

#### 9.9 Add "Import from Social Contacts" API

New API endpoint: `POST /api/contact-lists/[listId]/import-social`

```typescript
// Request body:
{
    platform?: string,       // null = all
    min_messages?: number,
    active_since_days?: number,
    auth_status?: string
}
```

Calls `sync_contacts_to_list` RPC.

#### 9.10 Add "Create from Social Contacts" Flow

New API endpoint: `POST /api/contact-lists/create-from-social`

Creates a new list and immediately populates it from social contacts.

### Phase 4: Broadcast Sender Enhancements

#### 9.11 Enhance `broadcast-sender` Contact Resolution

Currently the sender resolves platform contact IDs via raw SQL:

```sql
SELECT psid FROM messenger_contacts WHERE id = $1
```

This already works correctly. No changes needed here — the `contact_list_members.*_contact_id` fields just need to be populated (which Phase 1 handles).

#### 9.12 Add Phone-Based Fallback Resolution

When broadcasting to a `contact_list_member` that has a `phone_number` but no `whatsapp_contact_id`, the sender should:

1. Look up `whatsapp_contacts` by `phone_number`
2. Use the found contact's phone for sending
3. This enables broadcasting to imported CSV contacts who later also have WhatsApp

### Phase 5: Contact → User Conversion

#### 9.13 Create RPC: `convert_contact_to_user`

The core function that promotes a social media contact to a full system user.

```sql
CREATE OR REPLACE FUNCTION template.convert_contact_to_user(
    p_platform text,               -- 'whatsapp', 'messenger', etc.
    p_contact_id uuid,             -- platform contact ID
    p_email text,                  -- required for auth account
    p_full_name text DEFAULT NULL,
    p_district_id uuid DEFAULT NULL,
    p_send_welcome boolean DEFAULT true,
    p_created_by uuid DEFAULT NULL -- manager who initiated conversion
)
RETURNS TABLE(
    success boolean,
    user_id uuid,
    auth_user_id uuid,
    error_message text
)
```

**Logic (5-record creation flow):**

1. Validate contact exists and doesn't already have `user_id`
2. Check email isn't already used by another user in this tenant
3. Create `auth.users` record via Supabase Admin API (called from edge function, not SQL)
4. Insert `public.user_tenant_mapping` row: `user_id = auth.users.id`, `tenant_id`, `role = 'customer'`
5. Insert `tenant.users` with `role='customer'`, `auth_user_id = auth.users.id`, `email`, `full_name`
6. Update `*_contacts` record: set `user_id = tenant.users.id`, `auth_status = 'authenticated'`
7. If contact exists on other platforms (same email/phone), link those too (set their `user_id`)
8. Return the new user record

**Transaction safety:** Steps 4-7 must be atomic. The edge function handles step 3 (Supabase Admin API), then calls a single SQL RPC that performs steps 4-7 in a transaction. If any step fails, the auth user is cleaned up.

#### 9.14 Create RPC: `bulk_convert_contacts_to_users`

For batch operations from the UI.

```sql
CREATE OR REPLACE FUNCTION template.bulk_convert_contacts_to_users(
    p_contacts jsonb  -- [{"platform": "whatsapp", "contact_id": "uuid", "email": "..."}]
)
RETURNS TABLE(total integer, converted integer, skipped integer, errors integer)
```

#### 9.15 Create Edge Function: `convert-contact-to-user`

Since `auth.users` creation requires `supabase.auth.admin.createUser()` (not available in SQL), this edge function orchestrates the full 3-table creation:

1. Receives `tenant_id`, `platform`, `contact_id`, `email`, `full_name`
2. Calls `supabase.auth.admin.createUser({ email, email_confirm: true })` → gets `auth_user_id`
3. Inserts into `public.user_tenant_mapping` (`user_id = auth_user_id`, `tenant_id`, `role = 'customer'`)
4. Calls the tenant-scoped SQL RPC to create `tenant.users` record + link `*_contacts` (steps 5-8 from 9.13)
5. Optionally sends a welcome message via the appropriate `*-send` function
6. On failure: cleans up `auth.users` + `user_tenant_mapping` to avoid orphaned records
7. Returns the created user info

```typescript
// POST /functions/v1/convert-contact-to-user
{
    tenant_id: string,
    platform: 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'tiktok',
    contact_id: string,
    email: string,
    full_name?: string,
    district_id?: string,
    send_welcome?: boolean,    // Send welcome via social channel
    send_portal_link?: boolean // Send portal login link via social channel
}
```

#### 9.16 Create API Route: `/api/manager/social-contacts/convert`

Next.js API route that calls the edge function. Supports single and bulk conversion.

```typescript
// POST /api/manager/social-contacts/convert
// Single: { contact_id, platform, email, full_name }
// Bulk:   { contacts: [{ contact_id, platform, email, full_name }, ...] }
```

### Phase 6: Product & Service Catalog Integration

#### 9.17 Create RPC: `format_product_for_social`

Formats a product record into a platform-appropriate message.

```sql
CREATE OR REPLACE FUNCTION template.format_product_for_social(
    p_product_id uuid,
    p_platform text DEFAULT 'whatsapp',
    p_language text DEFAULT 'ar',
    p_include_price boolean DEFAULT true,
    p_include_image boolean DEFAULT true
)
RETURNS TABLE(
    message_text text,
    image_url text,
    buttons jsonb,       -- Platform-specific button/CTA config
    template_data jsonb  -- For WhatsApp template messages
)
```

**Output examples:**

- **WhatsApp**: Text with product name, price, description + image URL + "اطلب الآن" button
- **Telegram**: Markdown-formatted text with inline keyboard buttons
- **Messenger**: Generic template with image, title, subtitle, buttons

#### 9.18 Create RPC: `format_service_for_social`

Same pattern for services.

```sql
CREATE OR REPLACE FUNCTION template.format_service_for_social(
    p_service_id uuid,
    p_platform text DEFAULT 'whatsapp',
    p_language text DEFAULT 'ar',
    p_include_fees boolean DEFAULT true,
    p_include_requirements boolean DEFAULT false
)
RETURNS TABLE(
    message_text text,
    image_url text,
    buttons jsonb,
    template_data jsonb
)
```

#### 9.19 Create RPC: `create_product_broadcast`

Creates a broadcast pre-populated with product catalog data.

```sql
CREATE OR REPLACE FUNCTION template.create_product_broadcast(
    p_product_ids uuid[],           -- One or more products
    p_list_id uuid,                 -- Target contact list
    p_channels jsonb DEFAULT '["whatsapp"]',
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true,
    p_promo_text text DEFAULT NULL, -- Additional promotional text
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid  -- broadcast_id
```

This function:

1. Fetches product data (name, price, sale_price, thumbnail, short_description)
2. Formats a rich broadcast message with product cards
3. Creates the broadcast record with the formatted message
4. Returns broadcast_id for review/start

#### 9.20 Create RPC: `create_service_broadcast`

Same pattern for service announcements.

#### 9.21 Add `contact_interests` Table

Track what contacts are interested in (auto-tagged from AI conversations).

```sql
CREATE TABLE IF NOT EXISTS template.contact_interests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    platform text NOT NULL,
    contact_id uuid NOT NULL,
    interest_type text NOT NULL CHECK (interest_type IN ('product', 'service', 'category', 'topic')),
    reference_id uuid,            -- product_id, service_id, or category_id
    reference_name text,          -- cached name for quick access
    confidence numeric(3,2) DEFAULT 0.80,  -- AI confidence score
    source text DEFAULT 'ai_chat', -- ai_chat, manual, broadcast_click
    session_id uuid,              -- which conversation generated this
    created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_contact_interests_contact ON template.contact_interests(platform, contact_id);
CREATE INDEX idx_contact_interests_type ON template.contact_interests(interest_type, reference_id);
CREATE INDEX idx_contact_interests_reference ON template.contact_interests(reference_id);
```

#### 9.22 Create RPC: `tag_contact_interest`

Called by AI chat or manually by agents.

```sql
CREATE OR REPLACE FUNCTION template.tag_contact_interest(
    p_platform text,
    p_contact_id uuid,
    p_interest_type text,
    p_reference_id uuid DEFAULT NULL,
    p_reference_name text DEFAULT NULL,
    p_confidence numeric DEFAULT 0.80,
    p_source text DEFAULT 'ai_chat',
    p_session_id uuid DEFAULT NULL
)
RETURNS uuid
```

#### 9.23 Create RPC: `get_contacts_by_interest`

For building interest-based segments.

```sql
CREATE OR REPLACE FUNCTION template.get_contacts_by_interest(
    p_interest_type text DEFAULT NULL,
    p_reference_id uuid DEFAULT NULL,
    p_min_confidence numeric DEFAULT 0.50,
    p_platform text DEFAULT NULL,
    p_limit integer DEFAULT 100
)
RETURNS TABLE(
    platform text, contact_id uuid, display_name text,
    interest_type text, reference_name text, confidence numeric,
    total_messages integer, last_message_at timestamptz
)
```

#### 9.24 Enhance Dynamic List Filters

Update `evaluate_dynamic_list` (from Phase 1) to support new filter keys:

- `interest_type`: product, service, category, topic
- `interest_reference_id`: specific product/service/category UUID
- `interest_min_confidence`: minimum AI confidence
- `is_converted_user`: true/false (has user_id)
- `district_id`: geographic filter (from linked user)
- `product_category_id`: contacts interested in products of this category

### Phase 7: UI — Social Contacts Management

#### 9.25 New Page: `manager-social-contacts`

A CRM-like contact management page:

- **List view**: All social contacts across platforms
- **Filters**: Platform, auth status, date range, message count, search, interests
- **Bulk actions**: Add to list, tag, export, **convert to user**
- **Contact detail**: View all conversations, linked user, platform info, interests, products viewed
- **Quick actions**: Start conversation, add to list, create broadcast, **convert to user**, send product card

#### 9.26 Enhance Contact List UI

- Add "Import from Social Contacts" button
- Show platform icons next to members
- Add "Auto-capture" toggle for lists
- Show real-time contact count from social platforms
- **Add "Interest-based" filter for dynamic lists**
- **Show converted user badge**

#### 9.27 Enhance Broadcast Creation UI

- Add "Quick segment" selection (e.g., "All WhatsApp contacts", "Recent Instagram contacts")
- Show estimated reach based on contact counts
- Preview audience before sending
- **Add "Product Broadcast" creation mode**: select products → auto-generate message with cards
- **Add "Service Announcement" mode**: select services → auto-generate structured announcement
- **Show product/service preview** as it would appear on each channel

---

## 10. Database Changes

### 10.1 Migration A: `create_social_contacts_integration.sql`

```
Views:
  - template.social_contacts (unified view across all 5 platforms)

Columns Added:
  - template.contact_lists.auto_capture_config (jsonb)
  - template.contact_list_members.source_platform (varchar)
  - template.contact_list_members.tiktok_contact_id (uuid)

Functions (Template — 8 new):
  - get_social_contacts(...)
  - count_social_contacts(...)
  - sync_contacts_to_list(...)
  - evaluate_dynamic_list(...)
  - auto_add_contact_to_lists(...)
  - get_contact_platform_details(...)
  - merge_contacts(...)

Functions (Public Wrappers):
  - All above with p_tenant_id routing
```

### 10.2 Migration B: `create_contact_user_conversion.sql`

```
Functions (Template — 3 new):
  - convert_contact_to_user(...)
  - bulk_convert_contacts_to_users(...)
  - link_contact_to_existing_user(...)

Functions (Public Wrappers):
  - All above with p_tenant_id routing
```

### 10.3 Migration C: `create_social_catalog_integration.sql`

```
Tables (1 new):
  - template.contact_interests
    (platform, contact_id, interest_type, reference_id, reference_name,
     confidence, source, session_id, created_at)

Functions (Template — 7 new):
  - format_product_for_social(...)
  - format_service_for_social(...)
  - create_product_broadcast(...)
  - create_service_broadcast(...)
  - tag_contact_interest(...)
  - get_contacts_by_interest(...)
  - get_contact_interests(...)

Functions (Public Wrappers):
  - All above with p_tenant_id routing
```

### 10.4 Column Additions to Existing Tables

```sql
-- contact_lists: auto-capture configuration
ALTER TABLE template.contact_lists ADD COLUMN IF NOT EXISTS
    auto_capture_config jsonb DEFAULT NULL;

-- contact_list_members: add platform field for tracking source
ALTER TABLE template.contact_list_members ADD COLUMN IF NOT EXISTS
    source_platform character varying(20);

-- contact_list_members: add tiktok_contact_id (currently missing)
ALTER TABLE template.contact_list_members ADD COLUMN IF NOT EXISTS
    tiktok_contact_id uuid;
```

---

## 11. Edge Function Changes

### 11.1 Webhook Modifications (All 4 Platforms)

**Scope**: Add ~10 lines to each webhook after contact resolution.

| File                         | Change                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `whatsapp-webhook/index.ts`  | After `resolveContact()`, call `auto_add_contact_to_lists` if `is_new_contact` |
| `messenger-webhook/index.ts` | Same pattern                                                                   |
| `instagram-webhook/index.ts` | Same pattern                                                                   |
| `telegram-webhook/index.ts`  | Same pattern                                                                   |

### 11.2 Broadcast Sender Modifications

**Scope**: Add phone-based fallback resolution (~20 lines).

| File                        | Change                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `broadcast-sender/index.ts` | In `sendViaWhatsApp()`, if no `phone_number` but has `whatsapp_contact_id`, resolve phone from contacts table |

### 11.3 New Edge Function: `convert-contact-to-user`

**Scope**: ~200 lines. New function.

Handles Supabase Auth account creation (requires Admin API, not possible in SQL) + calls tenant-level RPCs to create the user record and link the contact.

### 11.4 New Edge Function: `send-product-card` (optional)

**Scope**: ~150 lines. Sends a product card (image + structured text) via the appropriate `*-send` function. Used for both manual sends from the CRM and product broadcasts.

### 11.5 No Changes Needed

- `*-send` functions — already work correctly for text messages
- `broadcast-webhook` — already handles delivery status updates
- `tiktok-send` — no broadcast support yet (TikTok API limitations)

---

## 12. API Route Changes

### 12.1 New Routes

| Route                                                   | Method | Purpose                                       |
| ------------------------------------------------------- | ------ | --------------------------------------------- |
| `/api/manager/social-contacts`                          | GET    | List unified social contacts                  |
| `/api/manager/social-contacts/[contactId]`              | GET    | Contact detail with interests & conversations |
| `/api/manager/social-contacts/export`                   | GET    | Export contacts as CSV                        |
| `/api/manager/social-contacts/bulk-add-to-list`         | POST   | Add selected contacts to a list               |
| `/api/manager/social-contacts/convert`                  | POST   | Convert contact(s) to system user(s)          |
| `/api/manager/social-contacts/[contactId]/interests`    | GET    | Get contact's product/service interests       |
| `/api/manager/social-contacts/[contactId]/send-product` | POST   | Send product card to contact                  |
| `/api/contact-lists/[listId]/import-social`             | POST   | Import social contacts into a list            |
| `/api/contact-lists/[listId]/sync`                      | POST   | Re-evaluate dynamic list                      |
| `/api/broadcasts/product-broadcast`                     | POST   | Create broadcast from product selection       |
| `/api/broadcasts/service-broadcast`                     | POST   | Create broadcast from service selection       |

### 12.2 Modified Routes

| Route                         | Change                                                   |
| ----------------------------- | -------------------------------------------------------- |
| `/api/contact-lists/route.ts` | Support `auto_capture_config` in POST                    |
| `/api/broadcasts/route.ts`    | Add estimated reach calculation, product/service linking |

---

## 13. UI Changes

### 13.1 New Pages

| Page                                                     | Description                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| `(manager)/manager-social-contacts/page.tsx`             | Unified contacts CRM view with convert-to-user, interests, bulk actions  |
| `(manager)/manager-social-contacts/[contactId]/page.tsx` | Contact detail: conversations, interests, linked user, send product card |

### 13.2 Modified Pages

| Page                                                | Change                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `(manager)/manager-contact-lists/page.tsx`          | Add "Import from Social" button, auto-capture toggle, interest-based filter                          |
| `(manager)/manager-contact-lists/[listId]/page.tsx` | Show platform icons, import social button, converted user badges                                     |
| `(manager)/manager-broadcasts/new/page.tsx`         | Quick segment selection, audience preview, **Product Broadcast mode**, **Service Announcement mode** |
| `(manager)/manager-ai-conversations/page.tsx`       | "Add to List" action, **"Convert to User"** action, **product interest tags** display                |

---

## 14. Migration Strategy

### 14.1 Backward Compatibility

All changes are **additive**:

- New view, new functions, new columns with defaults
- Existing contact lists and broadcasts continue to work unchanged
- Webhooks get optional auto-add (non-critical, wrapped in try/catch)

### 14.2 Data Backfill

After deploying the migration, run a one-time backfill to sync existing contacts:

```sql
-- For each active tenant:
SELECT template.sync_contacts_to_list(
    p_list_id := <auto-created-all-contacts-list-id>,
    p_platform := NULL  -- all platforms
);
```

### 14.3 Rollback Plan

- Drop new view and functions
- Remove added columns (they have defaults, so existing code ignores them)
- Revert webhook changes (remove the ~10 lines added)

---

## 15. Priority & Phasing

### Sprint 1 (Week 1-2): Database Foundation — Contacts & Lists

| Task                                                        | Est.    | Files           |
| ----------------------------------------------------------- | ------- | --------------- |
| Create `social_contacts` view                               | 2h      | Migration A SQL |
| Create `get_social_contacts` + `count_social_contacts` RPCs | 3h      | Migration A SQL |
| Create `sync_contacts_to_list` RPC                          | 3h      | Migration A SQL |
| Create `auto_add_contact_to_lists` RPC                      | 2h      | Migration A SQL |
| Create `evaluate_dynamic_list` RPC                          | 3h      | Migration A SQL |
| Add columns to `contact_lists` and `contact_list_members`   | 1h      | Migration A SQL |
| Public wrappers for all new functions                       | 2h      | Migration A SQL |
| **Total**                                                   | **16h** |                 |

### Sprint 2 (Week 2-3): Database Foundation — User Conversion & Catalog

| Task                                                                    | Est.    | Files             |
| ----------------------------------------------------------------------- | ------- | ----------------- |
| Create `convert_contact_to_user` + `link_contact_to_existing_user` RPCs | 4h      | Migration B SQL   |
| Create `bulk_convert_contacts_to_users` RPC                             | 2h      | Migration B SQL   |
| Create `contact_interests` table                                        | 1h      | Migration C SQL   |
| Create `tag_contact_interest` + `get_contacts_by_interest` RPCs         | 3h      | Migration C SQL   |
| Create `format_product_for_social` + `format_service_for_social` RPCs   | 4h      | Migration C SQL   |
| Create `create_product_broadcast` + `create_service_broadcast` RPCs     | 3h      | Migration C SQL   |
| Public wrappers for all new functions                                   | 2h      | Migration B+C SQL |
| **Total**                                                               | **19h** |                   |

### Sprint 3 (Week 3-4): Webhook Integration, Edge Functions & API

| Task                                                               | Est.    | Files                |
| ------------------------------------------------------------------ | ------- | -------------------- |
| Modify 4 webhook edge functions (auto-add to lists)                | 4h      | `*-webhook/index.ts` |
| Create `convert-contact-to-user` edge function                     | 6h      | New edge function    |
| New API: `/api/manager/social-contacts` (GET + detail)             | 4h      | New route files      |
| New API: `/api/manager/social-contacts/convert`                    | 3h      | New route file       |
| New API: `/api/contact-lists/[listId]/import-social`               | 2h      | New route file       |
| New API: `/api/broadcasts/product-broadcast` + `service-broadcast` | 3h      | New route files      |
| Modify `/api/contact-lists` POST for auto_capture                  | 1h      | Existing route       |
| Backfill script for existing contacts                              | 2h      | One-time script      |
| **Total**                                                          | **25h** |                      |

### Sprint 4 (Week 5-6): UI — Social Contacts CRM

| Task                                                                | Est.    | Files         |
| ------------------------------------------------------------------- | ------- | ------------- |
| `manager-social-contacts` page (list view + filters + bulk actions) | 10h     | New page      |
| Contact detail view (conversations, interests, linked user)         | 5h      | New page      |
| "Convert to User" dialog + flow                                     | 4h      | New component |
| "Import from Social" in contact lists + auto-capture toggle         | 3h      | Modified page |
| "Add to List" + "Convert to User" actions in AI conversations       | 3h      | Modified page |
| **Total**                                                           | **25h** |               |

### Sprint 5 (Week 7-8): UI — Product/Service Broadcasts & Advanced

| Task                                                            | Est.    | Files              |
| --------------------------------------------------------------- | ------- | ------------------ |
| Product Broadcast creation mode in broadcast UI                 | 6h      | Modified page      |
| Service Announcement creation mode in broadcast UI              | 4h      | Modified page      |
| Quick segment selector + audience preview in broadcast creation | 4h      | Modified page      |
| "Send Product Card" action in social contacts CRM               | 3h      | Modified component |
| Dynamic list evaluator + scheduled re-evaluation                | 4h      | RPC + cron         |
| Interest-based filter for dynamic lists UI                      | 3h      | Modified page      |
| **Total**                                                       | **24h** |                    |

### Sprint 6 (Week 9-10): Advanced Features & Polish

| Task                                                            | Est.    | Files             |
| --------------------------------------------------------------- | ------- | ----------------- |
| Cross-platform contact merging (by email/phone)                 | 6h      | New RPC           |
| Contact engagement scoring                                      | 4h      | New RPC           |
| Bulk actions (export, tag, mass-convert)                        | 4h      | API + UI          |
| Contact interest auto-tagging from AI (ai-chat-rag enhancement) | 6h      | Edge function mod |
| Auto-capture list configuration UI                              | 3h      | UI component      |
| **Total**                                                       | **23h** |                   |

### Total Estimated Effort

| Phase                                      | Hours    | Priority     |
| ------------------------------------------ | -------- | ------------ |
| Sprint 1: DB Foundation — Contacts & Lists | 16h      | 🔴 Must-have |
| Sprint 2: DB Foundation — Users & Catalog  | 19h      | 🔴 Must-have |
| Sprint 3: Webhooks, Edge Functions & API   | 25h      | 🔴 Must-have |
| Sprint 4: UI — Social Contacts CRM         | 25h      | 🟡 High      |
| Sprint 5: UI — Product/Service Broadcasts  | 24h      | 🟡 High      |
| Sprint 6: Advanced Features & Polish       | 23h      | 🟠 Medium    |
| **Grand Total**                            | **132h** |              |

### Dependency Graph

```
Sprint 1 (DB: Contacts) ──┬──► Sprint 3 (Webhooks + API) ──► Sprint 4 (UI: CRM)
                           │
Sprint 2 (DB: Users+Cat) ─┘                                ──► Sprint 5 (UI: Catalog)

                                                            ──► Sprint 6 (Advanced)
```

---

## Appendix A: File Reference

### SQL Migrations Analyzed

| File                                                 | Content                                             |
| ---------------------------------------------------- | --------------------------------------------------- |
| `create_unified_chat_management.sql`                 | Unified conversations view + RPCs                   |
| `create_phase7_chat_enhancements.sql`                | Mode state machine, tags, messaging window          |
| `create_mass_messaging_tables_and_rpcs.sql`          | Contact lists, broadcasts, recipients, email config |
| `create_conversation_templates.sql`                  | Response templates for agent takeover               |
| `create_ai_conversation_notifications.sql`           | Keyword alerts, unread tracking                     |
| `create_product_service_display_tables_and_rpcs.sql` | Products, categories, service catalog display       |

### Tables Analyzed

**Public Schema:**

| Table                 | Key Columns                                                             |
| --------------------- | ----------------------------------------------------------------------- |
| `tenants`             | `id`, `schema_name`, `status`, `is_active`, `subscription_tier`         |
| `user_tenant_mapping` | `user_id` (→ auth.users), `tenant_id`, `role`, `is_active`, `joined_at` |

**Tenant Schema:**

| Table                | Key Columns                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `users`              | `auth_user_id`, `email`, `full_name`, `role`, `district_id`, `notification_preferences`            |
| `products`           | `name_ar/en`, `price`, `sale_price`, `images`, `sku`, `stock_quantity`, `tags`, `specifications`   |
| `service_catalog`    | `service_name_ar`, `fees_amount`, `duration_hours`, `conditions`, `required_documents`, `workflow` |
| `product_categories` | `name_ar/en`, `parent_id`, `icon`, `color`, hierarchical                                           |

### Edge Functions Analyzed

| Function              | Lines  | Key Responsibility                        |
| --------------------- | ------ | ----------------------------------------- |
| `whatsapp-webhook`    | 1,079  | Inbound WhatsApp → AI → response          |
| `messenger-webhook`   | 1,284  | Inbound Messenger → AI → response         |
| `instagram-webhook`   | ~1,100 | Inbound Instagram → AI → response         |
| `telegram-webhook`    | ~900   | Inbound Telegram → AI → response          |
| `whatsapp-send`       | 418    | Outbound WhatsApp messages                |
| `messenger-send`      | ~350   | Outbound Messenger messages               |
| `instagram-send`      | ~400   | Outbound Instagram messages               |
| `telegram-send`       | ~350   | Outbound Telegram messages                |
| `tiktok-send`         | ~450   | Outbound TikTok messages                  |
| `broadcast-sender`    | 773    | Broadcast queue processor                 |
| `broadcast-webhook`   | 475    | Delivery status callbacks                 |
| `custom-access-token` | 182    | JWT enrichment with tenant context        |
| `provision-tenant`    | 299    | Tenant provisioning + admin user creation |

### API Routes Analyzed

| Route                                             | Methods         | Purpose                               |
| ------------------------------------------------- | --------------- | ------------------------------------- |
| `/api/manager/social-conversations`               | GET             | List unified conversations            |
| `/api/manager/social-conversations/[sessionId]/*` | GET/POST        | Session detail, messages, notes, tags |
| `/api/agent/social-conversations`                 | GET             | Agent conversation list               |
| `/api/broadcasts`                                 | GET/POST        | List/create broadcasts                |
| `/api/broadcasts/[broadcastId]/*`                 | GET/POST/PATCH  | Manage broadcasts                     |
| `/api/contact-lists`                              | GET/POST        | List/create contact lists             |
| `/api/contact-lists/[listId]/*`                   | GET/POST/DELETE | Manage list members                   |

### UI Pages Analyzed

| Page                                | Size | Purpose                        |
| ----------------------------------- | ---- | ------------------------------ |
| `manager-ai-conversations/page.tsx` | 72KB | Manager conversation dashboard |
| `agent-ai-conversations/page.tsx`   | 27KB | Agent conversation view        |
| `manager-broadcasts/page.tsx`       | 23KB | Broadcast management           |
| `manager-contact-lists/page.tsx`    | 18KB | Contact list management        |

---

## Appendix B: Enhanced Data Model Diagram

```
                    ┌─────────────────────────────────────┐
                    │           auth.users                  │  (Supabase Auth)
                    │  id | email | encrypted_password     │
                    └──────────┬──────────────────────────┘
                               │
              ┌────────────────┼────────────────────┐
              │                │                    │
              ▼                ▼                    │
┌─────────────────────┐  ┌──────────────────────┐  │
│ user_tenant_mapping │  │  tenant.users         │  │
│ (PUBLIC SCHEMA)     │  │  (TENANT SCHEMA)      │  │
│                     │  │                       │  │
│ user_id ──► auth.id │  │ auth_user_id ──► auth │  │
│ tenant_id ──► tenant│  │ email | full_name     │  │
│ role = 'customer'   │  │ role | district_id    │  │
│ is_active | joined  │  │ notification_prefs    │  │
└─────────────────────┘  └──────────┬───────────┘  │
                                    │              │
                         convert_contact_to_user() │ ◄── NEW (creates all 3)
                                    │              │
┌──────────────────┐  ┌─────────────┼──┐  ┌───────┼──────────┐  ┌────────────────┐
│whatsapp_contacts │  │messenger_   │  │  │instagram_        │  │telegram_       │
│ phone_number     │  │contacts     │  │  │contacts          │  │contacts        │
│ display_name     │  │ psid        │  │  │ igsid | username │  │ chat_id        │
│ user_id ─────────┼──┤ user_id ────┼──┤  │ user_id ─────────┼──┤ user_id ───────┤
│ total_msgs       │  │ total_msgs  │  │  │ total_msgs       │  │ total_msgs     │
└──────┬───────────┘  └──────┬──────┘  │  └──────┬───────────┘  └──────┬─────────┘
       │                     │         │         │                     │
  ┌────▼─────────────────────▼─────────▼─────────▼─────────────────────▼──┐
  │                    social_contacts (VIEW)                              │  ◄── NEW
  │  platform | contact_id | platform_identifier | display_name           │
  │  user_id | total_messages | last_message_at | phone | email | username│
  └──────┬────────────────────────────────┬───────────────────────────────┘
         │                                │
    sync/auto-add                    interest tagging
         │                                │
  ┌──────▼──────────────┐   ┌─────────────▼─────────────────┐
  │ contact_list_       │   │    contact_interests            │  ◄── NEW TABLE
  │ members             │   │  platform | contact_id          │
  │ *_contact_id        │   │  interest_type (product/svc)    │
  │ source_platform     │   │  reference_id → products/svcs   │
  └──────┬──────────────┘   │  confidence | source            │
         │                  └─────────────────────────────────┘
    start_broadcast                      │
         │                               │ get_contacts_by_interest()
  ┌──────▼──────────────┐               │
  │ broadcast_          │   ┌────────────▼──────────────┐
  │ recipients          │   │      products              │  (EXISTING)
  │ status | ch_status  │   │  name_ar | price | images  │
  └─────────────────────┘   │  sale_price | sku | stock  │
                            └───────────────────────────┘
                            ┌───────────────────────────┐
                            │   service_catalog          │  (EXISTING)
                            │  name_ar | fees | workflow │
                            │  conditions | docs         │
                            └───────────────────────────┘
```

---

## Appendix C: Complete New Components Summary

| Type                        | Count    | Details                                                       |
| --------------------------- | -------- | ------------------------------------------------------------- |
| **SQL Migrations**          | 3        | Contacts integration, User conversion, Catalog integration    |
| **New Tables**              | 1        | `contact_interests`                                           |
| **New Views**               | 1        | `social_contacts`                                             |
| **New Columns**             | 3        | `auto_capture_config`, `source_platform`, `tiktok_contact_id` |
| **New Template RPCs**       | 18       | See Migrations A, B, C above                                  |
| **New Public Wrappers**     | 18       | One per template RPC                                          |
| **New Edge Functions**      | 1-2      | `convert-contact-to-user`, optionally `send-product-card`     |
| **Modified Edge Functions** | 4        | All webhook functions (auto-add to lists)                     |
| **New API Routes**          | 11       | See Section 12.1                                              |
| **Modified API Routes**     | 2        | See Section 12.2                                              |
| **New UI Pages**            | 2        | Social contacts CRM + detail                                  |
| **Modified UI Pages**       | 4        | Contact lists, broadcasts, conversations                      |
| **Total Estimated Hours**   | **132h** | 6 sprints over ~10 weeks                                      |

---

_This document serves as both analysis report and implementation blueprint. Each phase is independently deployable and backward-compatible. The system transforms from siloed social channels into a unified CRM with social commerce capabilities._
