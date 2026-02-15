# Multi-Platform Messaging Integration Guide

> **Feature:** 24/7 Customer Response  
> **Priority:** High  
> **Status:** Partially Implemented

---

## 1. Overview

Enable the HSA system to receive and respond to customer messages across 8+ platforms:

| Platform              | Current Status | Integration Type              |
| --------------------- | -------------- | ----------------------------- |
| ✅ WhatsApp           | Implemented    | WAHA / Meta Cloud / Twilio    |
| ✅ Facebook Messenger | Implemented    | Meta Graph API                |
| ✅ Website Chat       | Implemented    | Embedded widget + ai-chat-rag |
| ✅ Instagram DM       | Implemented    | Meta Instagram API            |
| ✅ Telegram           | Implemented    | Telegram Bot API              |
| ✅ Facebook Comments  | Implemented    | Meta Graph API                |
| ✅ TikTok             | Implemented    | TikTok for Business API       |
| 🔴 Mobile App         | Not Started    | Native SDK / WebView          |

---

## 2. Current State Analysis

### 2.1 Existing Infrastructure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    CURRENT MESSAGING ARCHITECTURE                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐                  │
│  │  WhatsApp   │────▶│  WEBHOOK    │────▶│   AI RAG    │                  │
│  │  Provider   │     │  Handler    │     │   Engine    │                  │
│  └─────────────┘     └─────────────┘     └─────────────┘                  │
│        │                   │                   │                           │
│        ▼                   ▼                   ▼                           │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐                  │
│  │  WAHA       │     │  Contact    │     │  Knowledge  │                  │
│  │  Meta Cloud │     │  Resolution │     │  Base       │                  │
│  │  Twilio     │     │  (DB)       │     │  (768-dim)  │                  │
│  └─────────────┘     └─────────────┘     └─────────────┘                  │
│                            │                   │                           │
│                            ▼                   ▼                           │
│                      ┌─────────────────────────────────┐                  │
│                      │     Chat Session + Messages     │                  │
│                      │     (per tenant schema)         │                  │
│                      └─────────────────────────────────┘                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Existing Tables

| Table                          | Purpose                                             |
| ------------------------------ | --------------------------------------------------- |
| `messaging_channels`           | Channel configuration (provider, auth, rate limits) |
| `whatsapp_contacts`            | WhatsApp contact registry with auth status          |
| `messenger_contacts`           | Messenger contact registry (PSID-based)             |
| `instagram_contacts`           | Instagram contact registry (IGSID-based)            |
| `telegram_contacts`            | Telegram contact registry (chat_id-based)           |
| `chat_sessions`                | Unified conversation sessions                       |
| `chat_messages`                | Message storage with embeddings                     |
| `processed_whatsapp_messages`  | WhatsApp deduplication tracking                     |
| `processed_messenger_messages` | Messenger deduplication tracking                    |
| `processed_telegram_messages`  | Telegram deduplication tracking (update_id)         |
| `whatsapp_message_queue`       | WhatsApp outgoing message queue                     |
| `messenger_message_queue`      | Messenger outgoing message queue                    |
| `telegram_message_queue`       | Telegram outgoing message queue                     |

### 2.3 Existing Edge Functions

| Function            | File                                            | Purpose                    |
| ------------------- | ----------------------------------------------- | -------------------------- |
| `whatsapp-webhook`  | `supabase/functions/whatsapp-webhook/index.ts`  | Receive WhatsApp messages  |
| `whatsapp-send`     | `supabase/functions/whatsapp-send/index.ts`     | Send WhatsApp messages     |
| `messenger-webhook` | `supabase/functions/messenger-webhook/index.ts` | Receive Messenger messages |
| `messenger-send`    | `supabase/functions/messenger-send/index.ts`    | Send Messenger messages    |
| `instagram-webhook` | `supabase/functions/instagram-webhook/index.ts` | Receive Instagram DMs      |
| `instagram-send`    | `supabase/functions/instagram-send/index.ts`    | Send Instagram messages    |
| `telegram-webhook`  | `supabase/functions/telegram-webhook/index.ts`  | Receive Telegram messages  |
| `telegram-send`     | `supabase/functions/telegram-send/index.ts`     | Send Telegram messages     |
| `ai-chat-rag`       | `supabase/functions/ai-chat-rag/index.ts`       | AI response generation     |

---

## 3. Gap Analysis

### 3.1 New Platforms Needed

| Platform          | API                     | Authentication | Effort |
| ----------------- | ----------------------- | -------------- | ------ |
| TikTok            | TikTok for Business API | OAuth 2.0      | Medium |
| Facebook Comments | Meta Graph API          | Page Token     | Medium |

### 3.2 Missing Features

- ❌ Unified inbox UI for agents
- ❌ Channel priority routing
- ❌ Cross-channel conversation continuity
- ❌ Channel-specific message templates
- ❌ Analytics per channel

---

## 4. Database Schema Changes

### 4.1 New Tables

#### `telegram_contacts` Table

```sql
CREATE TABLE tenant_{name}.telegram_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_user_id varchar(50) NOT NULL UNIQUE,
  telegram_username varchar(100),
  first_name varchar(100),
  last_name varchar(100),
  user_id uuid REFERENCES users(id),
  auth_status varchar(20) DEFAULT 'unauthenticated',
  current_session_id uuid REFERENCES chat_sessions(id),
  last_message_at timestamptz,
  total_messages integer DEFAULT 0,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `instagram_contacts` Table

```sql
CREATE TABLE tenant_{name}.instagram_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instagram_scoped_id varchar(100) NOT NULL UNIQUE, -- IGSID
  instagram_username varchar(100),
  profile_picture_url text,
  user_id uuid REFERENCES users(id),
  auth_status varchar(20) DEFAULT 'unauthenticated',
  current_session_id uuid REFERENCES chat_sessions(id),
  last_message_at timestamptz,
  total_messages integer DEFAULT 0,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `facebook_comments` Table

```sql
CREATE TABLE tenant_{name}.facebook_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id varchar(100) NOT NULL UNIQUE,
  post_id varchar(100) NOT NULL,
  page_id varchar(100) NOT NULL,
  from_user_id varchar(100),
  from_user_name varchar(200),
  message text NOT NULL,
  parent_comment_id varchar(100),
  replied_at timestamptz,
  reply_message text,
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'replied', 'ignored', 'hidden')),
  ticket_id uuid REFERENCES tickets(id),
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);
```

### 4.2 Modify Existing Tables

#### Add Channels to `chat_sessions`

```sql
ALTER TABLE tenant_{name}.chat_sessions
  ALTER COLUMN channel TYPE varchar(30);

-- Update check constraint to include new channels
ALTER TABLE tenant_{name}.chat_sessions
  DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;

ALTER TABLE tenant_{name}.chat_sessions
  ADD CONSTRAINT chat_sessions_channel_check
  CHECK (channel IN ('web', 'whatsapp', 'telegram', 'sms', 'messenger', 'instagram', 'tiktok'));
```

#### Add Columns to `messaging_channels`

```sql
ALTER TABLE tenant_{name}.messaging_channels
  ADD COLUMN display_name varchar(100),
  ADD COLUMN icon_url text,
  ADD COLUMN priority integer DEFAULT 1,
  ADD COLUMN auto_reply_enabled boolean DEFAULT true,
  ADD COLUMN business_hours_only boolean DEFAULT false;
```

---

## 5. API Design

### 5.1 New Edge Functions

```
supabase/functions/
├── telegram-webhook/         # New: Receive Telegram messages
│   └── index.ts
├── telegram-send/            # New: Send Telegram messages
│   └── index.ts
├── instagram-webhook/        # New: Receive Instagram DMs
│   └── index.ts
├── instagram-send/           # New: Send Instagram messages
│   └── index.ts
├── tiktok-webhook/           # New: Receive TikTok messages
│   └── index.ts
├── tiktok-send/              # New: Send TikTok messages
│   └── index.ts
├── facebook-comments/        # New: Handle FB comments
│   └── index.ts
└── _shared/
    ├── telegram-providers/   # New: Telegram provider abstraction
    ├── instagram-providers/  # New: Instagram provider
    └── tiktok-providers/     # New: TikTok provider
```

### 5.2 Admin API Routes

```
apps/admin/app/api/
├── agent/
│   ├── telegram/             # New
│   │   ├── session/route.ts
│   │   └── config/route.ts
│   ├── instagram/            # New
│   │   └── config/route.ts
│   └── tiktok/               # New
│       └── config/route.ts
└── admin/
    └── channels/             # New: Unified channel management
        ├── route.ts
        └── [channelId]/route.ts
```

---

## 6. Integration Points

### 6.1 Unified Message Processing

All channels should route through the same AI processing pipeline:

```
                    ┌─────────────────────────────────────┐
                    │          UNIFIED PROCESSOR          │
                    ├─────────────────────────────────────┤
Telegram ──────────▶│                                     │
Instagram ─────────▶│  1. Parse incoming message          │
TikTok ────────────▶│  2. Resolve/create contact          │
WhatsApp ──────────▶│  3. Get/create session              │──▶ AI RAG
Messenger ─────────▶│  4. Store message                   │
FB Comments ───────▶│  5. Call AI for response            │
                    │  6. Send response via channel       │
                    └─────────────────────────────────────┘
```

### 6.2 Shared Services

| Service            | Purpose                          | Location      |
| ------------------ | -------------------------------- | ------------- |
| `ai-chat-rag`      | AI response generation           | Edge function |
| Contact Resolution | Find/create contact for channel  | RPC function  |
| Session Management | Unified sessions across channels | RPC function  |
| Ticket Creation    | Create tickets from any channel  | Existing      |

---

## 7. Implementation Steps

### Phase 1: Telegram ✅ Complete

1. ✅ Created `telegram_contacts` table migration
2. ✅ Implemented `telegram-webhook` edge function
3. ✅ Implemented `telegram-send` edge function
4. ✅ Created Telegram provider in `_shared/telegram-providers/`
5. ✅ Added Telegram configuration to `messaging_channels`
6. ✅ Created admin UI for Telegram setup

**Implementation:** See [telegram_implementation_plan.md](./The%20implemented%20fetures%20docs/telegram_implementation_plan.md)

### Phase 2: Instagram DM ✅ Complete

1. ✅ Created `instagram_contacts` table migration
2. ✅ Leveraged existing Meta API patterns from Messenger
3. ✅ Implemented `instagram-webhook` edge function
4. ✅ Implemented `instagram-send` edge function
5. ✅ Added Instagram to admin integrations UI

**Implementation:** See [Instagram_implementation_plan.md](./The%20implemented%20fetures%20docs/Instagram_implementation_plan.md)

### Phase 3: Facebook Comments ✅ Complete

1. ✅ Created `facebook_comments` table migration
2. ✅ Extended `messenger-webhook` to handle comment events
3. ✅ Implemented `facebook-comments-reply` edge function
4. ✅ Created agent UI for comment moderation
5. ✅ Added reply, private reply, hide, and ticket creation actions

**Implementation:** See [facebook_comments_implementation_plan.md](./The%20implemented%20fetures%20docs/facebook_comments_implementation_plan.md)

### Phase 4: TikTok ✅ Complete

1. ✅ Created `tiktok_contacts` table migration
2. ✅ Created `tiktok_comments` table for comment tracking
3. ✅ Implemented `tiktok-webhook` edge function
4. ✅ Implemented `tiktok-send` edge function
5. ✅ Created TikTok provider in `_shared/tiktok-providers/`
6. ✅ Added TikTok configuration UI and comments panel
7. ✅ OAuth flow for account connection

**Implementation:** See [tiktok_implementation_plan.md](./The%20implemented%20fetures%20docs/tiktok_implementation_plan.md)

### Phase 5: Unified Inbox (2 weeks)

1. Create unified inbox component for agents
2. Channel filtering and priority sorting
3. Cross-channel conversation view
4. Real-time updates via Supabase

---

## 8. Advantages

### 8.1 Business Benefits

| Benefit                   | Description                                   |
| ------------------------- | --------------------------------------------- |
| **24/7 Availability**     | AI responds instantly on all channels         |
| **No Lost Leads**         | Capture customers on their preferred platform |
| **Consistent Experience** | Same AI knowledge across all channels         |
| **Reduced Response Time** | Automated first response under 1 minute       |
| **Scale Without Staff**   | Handle 1000+ concurrent conversations         |

### 8.2 Technical Benefits

| Benefit                | Description                                |
| ---------------------- | ------------------------------------------ |
| **Single Codebase**    | Unified processing reduces maintenance     |
| **Reusable Patterns**  | WhatsApp/Messenger code patterns reused    |
| **Multi-tenant Ready** | Each tenant configures own channels        |
| **Provider Agnostic**  | Abstract provider patterns allow switching |

---

## 9. Configuration Example

### 9.1 Telegram Setup

```json
{
  "channel_type": "telegram",
  "provider": "telegram_bot",
  "is_enabled": true,
  "config": {
    "bot_token": "123456789:ABCdefGHIjklMNOpqrsTUVwxyz",
    "bot_username": "@hsa_support_bot",
    "webhook_url": "https://your-project.supabase.co/functions/v1/telegram-webhook"
  },
  "auth_settings": {
    "allow_guest_tickets": true,
    "require_name_for_guest": true,
    "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك؟",
    "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي."
  }
}
```

### 9.2 Instagram Setup

```json
{
  "channel_type": "instagram",
  "provider": "meta_instagram",
  "is_enabled": true,
  "config": {
    "instagram_business_account_id": "17841400000000000",
    "page_access_token": "EAAxxxxxxx...",
    "app_secret": "xxxxx",
    "webhook_verify_token": "my_verify_token"
  }
}
```

---

## 10. Verification Plan

### 10.1 Unit Tests

- [ ] Telegram message parsing
- [ ] Instagram message parsing
- [ ] TikTok message parsing
- [ ] Contact resolution for each channel
- [ ] Session management across channels

### 10.2 Integration Tests

- [ ] Telegram webhook receives and processes messages
- [ ] Instagram DM flow end-to-end
- [ ] AI response generation for each channel
- [ ] Ticket creation from any channel
- [ ] Cross-channel conversation continuity

### 10.3 Manual Testing

- [ ] Configure Telegram bot and test messaging
- [ ] Configure Instagram and test DMs
- [ ] Configure Facebook comments webhook
- [ ] Verify unified inbox displays all channels
- [ ] Test agent reply across channels

---

## 11. Related Documentation

- [WhatsApp Integration](../whatsapp-integration.md)
- [Messenger Integration](../messenger-integration.md)
- [AI Chat RAG](../ai-chat-rag.md)
- [Webhook Security](../webhook-security.md)
