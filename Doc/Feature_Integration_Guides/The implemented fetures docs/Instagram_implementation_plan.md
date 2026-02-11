# Instagram DM Integration - Implementation Plan

> **Feature:** Instagram Direct Messaging Support  
> **Priority:** High (⭐⭐⭐⭐⭐)  
> **Status:** Ready for Implementation  
> **Estimated Effort:** 6 days

---

## 🚀 Quick Reference Card

| Item                             | Value                                        |
| -------------------------------- | -------------------------------------------- |
| **API Version**                  | v18.0+                                       |
| **Base URL**                     | `graph.facebook.com` / `graph.instagram.com` |
| **Rate Limit (Text)**            | 100 calls/second per IG Business Account     |
| **Rate Limit (Media)**           | 10 calls/second per IG Business Account      |
| **Rate Limit (Private Replies)** | 750 calls/hour (posts/reels)                 |
| **Message Window**               | 24h standard, 7 days with `human_agent` tag  |
| **Key Permission**               | `instagram_manage_messages`                  |
| **Webhook Signature**            | HMAC-SHA256 (X-Hub-Signature-256)            |
| **User ID Format**               | IGSID (Instagram-Scoped ID)                  |

---

## 🤖 AI Development Instructions

> [!NOTE]
> **For AI Assistants - READ FIRST**
>
> 1. **Copy patterns from Messenger** - Don't regenerate, adapt existing code
> 2. **Check existing files** before creating new ones
> 3. **Run completion checklist** after each phase
> 4. **Follow the dependency graph** - implement in order
> 5. **Use diff-style changes** when modifying existing code

### Key Files to Reference

| Purpose        | Copy From                                       | Adapt To                                        |
| -------------- | ----------------------------------------------- | ----------------------------------------------- |
| Provider Types | `_shared/messenger-providers/types.ts`          | `_shared/instagram-providers/types.ts`          |
| Provider Impl  | `_shared/messenger-providers/meta-messenger.ts` | `_shared/instagram-providers/meta-instagram.ts` |
| Webhook        | `messenger-webhook/index.ts`                    | `instagram-webhook/index.ts`                    |
| Send           | `messenger-send/index.ts`                       | `instagram-send/index.ts`                       |

### Key Differences from Messenger

```diff
- PSID (Page-Scoped ID)
+ IGSID (Instagram-Scoped ID)

- entry[].messaging[]
+ entry[].changes[].value

- pages_messaging permission
+ instagram_manage_messages permission

- messenger-webhook
+ instagram-webhook
```

---

## 📊 Dependency Graph

```mermaid
graph TD
    subgraph "Phase 1: Database"
        A[056_instagram_contacts.sql] --> B[057_message_tracking.sql]
        B --> C[058_chat_sessions.sql]
        C --> D[059_rpc_functions.sql]
    end

    subgraph "Phase 2: Providers"
        D --> E[instagram-providers/types.ts]
        E --> F[instagram-providers/meta-instagram.ts]
        F --> G[instagram-providers/factory.ts]
    end

    subgraph "Phase 3-4: Edge Functions"
        G --> H[instagram-webhook/index.ts]
        G --> I[instagram-send/index.ts]
    end

    subgraph "Phase 5-7: Admin"
        H --> J[Admin UI Components]
        I --> J
        J --> K[Settings Page]
        J --> L[API Routes]
    end

    subgraph "Phase 8: Testing"
        K --> M[Integration Tests]
        L --> M
    end
```

**Implementation Order:**

1. Database migrations (056 → 057 → 058 → 059)
2. Provider layer (types → implementation → factory)
3. Webhook handler
4. Send function
5. Admin components
6. API routes
7. Settings page
8. Testing & validation

---

## 1. Overview

Enable the HSA system to receive and respond to Instagram Direct Messages through Meta's Instagram Graph API. This feature allows businesses to engage with customers who reach out via Instagram DMs, providing 24/7 automated responses through the existing AI chatbot infrastructure.

### Business Value

- **Expand Platform Coverage**: Reach customers on Instagram, one of the most popular social platforms
- **Low Implementation Cost**: Reuses 80% of existing Messenger patterns and Meta API infrastructure
- **Unified Customer Experience**: Same AI knowledge base responds across all platforms
- **Story Engagement**: Support story mentions and replies for increased engagement
- **Private Replies to Comments**: Convert public commenters into private conversations for personalized support
- **Comment-to-DM Conversion**: Proactively engage customers who comment on posts/reels/stories

### Technical Advantages

- Leverages existing Meta Graph API authentication (same as Messenger)
- Reuses provider architecture and webhook patterns
- Integrates seamlessly with current AI chat RAG system
- No additional API costs (included in Meta Business Suite)

---

## 2. Current State Analysis

### 2.1 What Already Exists

✅ **Meta API Infrastructure**

- Working Messenger integration with Meta Graph API
- Page Access Token authentication system
- Webhook signature verification (X-Hub-Signature-256)
- Meta provider abstraction pattern

✅ **Core Messaging Components**

- Unified chat session management
- AI chat RAG integration
- Contact resolution system
- Message deduplication logic
- Rate limiting implementation

✅ **Database Tables**

- `messaging_channels` - Channel configuration
- `chat_sessions` - Conversation sessions
- `chat_messages` - Message storage
- Message processing tracking tables

### 2.2 What's Missing

❌ **Instagram-Specific Components**

- `instagram_contacts` table
- Instagram webhook handler
- Instagram send function
- Instagram provider implementation
- Admin UI for Instagram configuration

---

## 3. Gap Analysis

### 3.1 Database Schema

**New Tables Needed:**

| Table                          | Purpose                                                      |
| ------------------------------ | ------------------------------------------------------------ |
| `instagram_contacts`           | Store Instagram user profiles (IGSID, username, profile pic) |
| `processed_instagram_messages` | Deduplication tracking for Instagram messages                |

**Schema Modifications:**

| Table                | Change                                         |
| -------------------- | ---------------------------------------------- |
| `chat_sessions`      | Add 'instagram' to channel constraint          |
| `messaging_channels` | Already supports Instagram (no changes needed) |

### 3.2 Edge Functions

**New Functions Required:**

| Function            | Purpose                 | Pattern Source                 |
| ------------------- | ----------------------- | ------------------------------ |
| `instagram-webhook` | Receive Instagram DMs   | Clone from `messenger-webhook` |
| `instagram-send`    | Send Instagram messages | Clone from `messenger-send`    |

### 3.3 Provider Layer

**New Provider Files:**

```
supabase/functions/_shared/instagram-providers/
├── types.ts              # Instagram provider interfaces
├── meta-instagram.ts     # Meta Instagram Graph API implementation
├── factory.ts            # Provider factory
└── mod.ts               # Module exports
```

### 3.4 Admin Components

**New UI Components:**

| Component                          | Purpose                              |
| ---------------------------------- | ------------------------------------ |
| `instagram-config-dialog.tsx`      | Configure Instagram Business Account |
| `instagram-conversation-panel.tsx` | Display Instagram conversations      |
| Manager Instagram Settings Page    | Instagram integration settings       |

---

## 4. Database Schema Changes

### 4.1 Migration: Create Instagram Contacts Table

**File:** `supabase/migrations/056_instagram_contacts.sql`

```sql
-- Create instagram_contacts table for each tenant
CREATE TABLE IF NOT EXISTS template.instagram_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Instagram identifiers
  instagram_scoped_id varchar(100) NOT NULL UNIQUE,  -- IGSID from Meta API
  instagram_username varchar(100),
  profile_picture_url text,

  -- User mapping
  user_id uuid REFERENCES template.users(id),
  auth_status varchar(20) DEFAULT 'unauthenticated'
    CHECK (auth_status IN ('authenticated', 'unauthenticated', 'pending')),

  -- Session tracking
  current_session_id uuid REFERENCES template.chat_sessions(id),

  -- Metadata
  last_message_at timestamptz,
  total_messages integer DEFAULT 0,
  metadata jsonb DEFAULT '{}',

  -- Timestamps
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Indexes for performance
CREATE INDEX idx_instagram_contacts_scoped_id
  ON template.instagram_contacts(instagram_scoped_id);
CREATE INDEX idx_instagram_contacts_user_id
  ON template.instagram_contacts(user_id);
CREATE INDEX idx_instagram_contacts_session
  ON template.instagram_contacts(current_session_id);

-- Auto-update timestamp trigger
CREATE TRIGGER set_timestamp_instagram_contacts
  BEFORE UPDATE ON template.instagram_contacts
  FOR EACH ROW
  EXECUTE FUNCTION template.update_updated_at_column();
```

### 4.2 Migration: Message Deduplication

**File:** `supabase/migrations/057_instagram_message_tracking.sql`

```sql
-- Track processed Instagram messages to prevent duplicates
CREATE TABLE IF NOT EXISTS template.processed_instagram_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  message_id varchar(255) NOT NULL,
  contact_id uuid REFERENCES template.instagram_contacts(id),
  processed_at timestamptz DEFAULT now(),
  UNIQUE(tenant_id, message_id)
);

-- Fast lookup index
CREATE INDEX idx_processed_instagram_messages_lookup
  ON template.processed_instagram_messages(tenant_id, message_id);

-- Cleanup old entries index (keep 30 days)
CREATE INDEX idx_processed_instagram_messages_cleanup
  ON template.processed_instagram_messages(processed_at);
```

### 4.3 Migration: Update Chat Sessions

**File:** `supabase/migrations/058_update_chat_sessions_instagram.sql`

```sql
-- Add 'instagram' to allowed channel types
ALTER TABLE template.chat_sessions
  DROP CONSTRAINT IF EXISTS chat_sessions_channel_check;

ALTER TABLE template.chat_sessions
  ADD CONSTRAINT chat_sessions_channel_check
  CHECK (channel IN ('web', 'whatsapp', 'telegram', 'sms', 'messenger', 'instagram', 'tiktok'));
```

### 4.4 Migration: RPC Functions

**File:** `supabase/migrations/059_instagram_rpc_functions.sql`

```sql
-- Get Instagram configuration for a tenant
CREATE OR REPLACE FUNCTION get_instagram_config(p_tenant_id uuid)
RETURNS TABLE (
  channel_id uuid,
  tenant_id uuid,
  tenant_schema_name text,
  provider_type text,
  config jsonb,
  webhook_secret text,
  auth_settings jsonb,
  is_enabled boolean
) AS $$
DECLARE
  v_schema_name text;
BEGIN
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = p_tenant_id;

  IF v_schema_name IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT
      mc.id,
      $1::uuid,
      $2::text,
      mc.provider_type,
      mc.config,
      mc.webhook_secret,
      mc.auth_settings,
      mc.is_enabled
    FROM %I.messaging_channels mc
    WHERE mc.channel_type = ''instagram''
    AND mc.is_enabled = true
    ORDER BY mc.created_at DESC
    LIMIT 1',
    v_schema_name
  ) USING p_tenant_id, v_schema_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get Instagram channel by business account ID
CREATE OR REPLACE FUNCTION get_instagram_channel_by_account_id(
  p_instagram_business_account_id text
)
RETURNS TABLE (
  tenant_id uuid,
  tenant_schema_name text,
  provider_type text,
  config jsonb,
  webhook_secret text,
  auth_settings jsonb,
  is_enabled boolean
) AS $$
DECLARE
  tenant_rec RECORD;
BEGIN
  FOR tenant_rec IN
    SELECT id, schema_name FROM public.tenants WHERE status = 'active'
  LOOP
    RETURN QUERY EXECUTE format(
      'SELECT
        $1::uuid,
        $2::text,
        mc.provider_type,
        mc.config,
        mc.webhook_secret,
        mc.auth_settings,
        mc.is_enabled
      FROM %I.messaging_channels mc
      WHERE mc.channel_type = ''instagram''
      AND mc.config->>''instagram_business_account_id'' = $3
      AND mc.is_enabled = true
      LIMIT 1',
      tenant_rec.schema_name
    ) USING tenant_rec.id, tenant_rec.schema_name, p_instagram_business_account_id;

    IF FOUND THEN
      RETURN;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Resolve or create Instagram contact
CREATE OR REPLACE FUNCTION resolve_instagram_contact(
  p_tenant_id uuid,
  p_igsid text,
  p_username text DEFAULT NULL,
  p_profile_picture_url text DEFAULT NULL
)
RETURNS TABLE (
  contact_id uuid,
  user_id uuid,
  auth_status text,
  username text
) AS $$
DECLARE
  v_schema_name text;
  v_contact_id uuid;
  v_user_id uuid;
  v_auth_status text;
  v_username text;
BEGIN
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = p_tenant_id;

  EXECUTE format(
    'INSERT INTO %I.instagram_contacts
      (instagram_scoped_id, instagram_username, profile_picture_url, last_message_at, total_messages)
    VALUES ($1, $2, $3, NOW(), 1)
    ON CONFLICT (instagram_scoped_id)
    DO UPDATE SET
      instagram_username = COALESCE($2, %I.instagram_contacts.instagram_username),
      profile_picture_url = COALESCE($3, %I.instagram_contacts.profile_picture_url),
      last_message_at = NOW(),
      total_messages = %I.instagram_contacts.total_messages + 1,
      updated_at = NOW()
    RETURNING id, user_id, auth_status, instagram_username',
    v_schema_name, v_schema_name, v_schema_name, v_schema_name
  ) USING p_igsid, p_username, p_profile_picture_url
  INTO v_contact_id, v_user_id, v_auth_status, v_username;

  RETURN QUERY SELECT v_contact_id, v_user_id, v_auth_status, v_username;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Check if Instagram message was already processed
CREATE OR REPLACE FUNCTION check_instagram_processed(
  p_tenant_id uuid,
  p_message_id text
)
RETURNS boolean AS $$
DECLARE
  v_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM template.processed_instagram_messages
    WHERE tenant_id = p_tenant_id AND message_id = p_message_id
  ) INTO v_exists;

  RETURN v_exists;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Mark Instagram message as processed
CREATE OR REPLACE FUNCTION mark_instagram_processed(
  p_tenant_id uuid,
  p_message_id text,
  p_contact_id uuid
)
RETURNS void AS $$
DECLARE
  v_schema_name text;
BEGIN
  SELECT schema_name INTO v_schema_name
  FROM public.tenants WHERE id = p_tenant_id;

  EXECUTE format(
    'INSERT INTO %I.processed_instagram_messages (tenant_id, message_id, contact_id)
    VALUES ($1, $2, $3)
    ON CONFLICT (tenant_id, message_id) DO NOTHING',
    v_schema_name
  ) USING p_tenant_id, p_message_id, p_contact_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 5. API Design

> [!IMPORTANT]
> **Instagram Webhook Structure Differs from Messenger**
>
> Instagram webhooks use a different structure than Messenger:
>
> - **Messenger**: Uses `entry[].messaging[]` array
> - **Instagram**: Uses `entry[].changes[]` array where each change has `field: 'messages'` and `value` containing the message data
>
> The webhook payload structure is:
>
> ```json
> {
>   "object": "instagram",
>   "entry": [
>     {
>       "id": "instagram-business-account-id",
>       "time": 1234567890,
>       "changes": [
>         {
>           "field": "messages",
>           "value": {
>             "sender": { "id": "sender-igsid" },
>             "recipient": { "id": "ig-business-account-id" },
>             "timestamp": 1234567890,
>             "message": {
>               "mid": "message-id",
>               "text": "message text"
>             }
>           }
>         }
>       ]
>     }
>   ]
> }
> ```

> [!NOTE]
> **2024 API Update**
>
> As of July 23, 2024, Instagram API no longer requires Instagram Business Accounts to be linked to a Facebook Page for managing messages. However, Page Access Tokens are still used for authentication.

### 5.1 Instagram Provider Interface

**File:** `supabase/functions/_shared/instagram-providers/types.ts`

```typescript
export interface InstagramProvider {
  readonly name: string;

  // Message sending
  sendTextMessage(
    recipientId: string,
    text: string,
  ): Promise<InstagramSendResult>;
  sendQuickReplies?(
    recipientId: string,
    text: string,
    quickReplies: QuickReply[],
  ): Promise<InstagramSendResult>;
  sendGenericTemplate?(
    recipientId: string,
    elements: TemplateElement[],
  ): Promise<InstagramSendResult>;

  // Story interactions
  sendStoryReply?(
    storyId: string,
    recipientId: string,
    text: string,
  ): Promise<InstagramSendResult>;

  // Private Replies to Comments (NEW)
  sendPrivateReplyToComment?(
    commentId: string,
    text: string,
  ): Promise<InstagramSendResult>;

  // Webhook handling
  parseWebhookPayload(payload: unknown): InstagramWebhookEvent | null;
  verifyWebhookSignature(
    signature: string | null,
    rawBody: string,
  ): Promise<boolean>;

  // User info
  getUserProfile?(userId: string): Promise<InstagramUserProfile | null>;

  // Health check
  checkHealth?(): Promise<{ healthy: boolean; error?: string }>;
}

export interface InstagramParsedMessage {
  messageId: string;
  senderId: string; // Instagram-scoped user ID (IGSID)
  recipientId: string; // Business account ID
  timestamp: number;
  text: string;
  mediaType?: "image" | "video" | "audio" | "file";
  mediaUrl?: string;
  isStoryReply?: boolean;
  storyId?: string;
}

export interface InstagramWebhookEvent {
  type:
    | "message"
    | "message.media"
    | "message.delivery"
    | "message.read"
    | "story_mention"
    | "comment" // NEW: Comment on post/reel
    | "live_comment"; // NEW: Comment during live broadcast
  message?: InstagramParsedMessage;
  comment?: InstagramComment; // NEW
  delivery?: { messageIds: string[]; watermark: number };
  read?: { watermark: number };
  rawPayload: unknown;
}

// NEW: Comment structure for private replies
export interface InstagramComment {
  commentId: string;
  mediaId: string;
  mediaProductType?: string;
  text: string;
  from: {
    id: string; // IGSID of commenter
    username: string;
  };
  timestamp: number;
  isLiveComment: boolean;
}

export interface InstagramSendResult {
  success: boolean;
  messageId?: string;
  recipientId?: string;
  error?: string;
  errorCode?: string;
}

export interface MetaInstagramConfig {
  instagramBusinessAccountId: string;
  pageAccessToken: string;
  appSecret?: string;
  verifyToken: string;
}
```

### 5.2 Instagram Webhook Handler

**File:** `supabase/functions/instagram-webhook/index.ts`

**Endpoint:** `POST /instagram-webhook`

**Flow:**

1. **GET Request** - Webhook verification challenge
2. **POST Request** - Process webhook events
   - Verify signature (X-Hub-Signature-256)
   - Extract Instagram Business Account ID
   - Get tenant configuration
   - Parse webhook event
   - Check deduplication
   - Rate limiting
   - Resolve/create contact
   - Get/create session
   - Store incoming message
   - Call AI chat RAG
   - Send AI response
   - Store bot response
   - Handle ticket creation

**Event Types:**

- `messages` - Regular DM messages
- `messaging_postbacks` - Button clicks (future)
- `message_reactions` - Message reactions
- `story_mentions` - Story mentions/replies

#### Story Mention Webhook Example

When a user mentions your Instagram Business Account in their story, the webhook receives:

```json
{
  "object": "instagram",
  "entry": [
    {
      "id": "instagram-business-account-id",
      "time": 1704067200,
      "changes": [
        {
          "field": "mentions",
          "value": {
            "media_id": "17895695668004550",
            "comment_id": "17873440459014550"
          }
        }
      ]
    }
  ]
}
```

**To fetch full details of the story mention:**

```bash
GET /{media-id}?fields=id,media_type,media_url,owner,timestamp
```

**Response:**

```json
{
  "id": "17895695668004550",
  "media_type": "STORIES",
  "media_url": "https://...",
  "owner": {
    "id": "sender-igsid",
    "username": "sender_username"
  },
  "timestamp": "2024-01-01T12:00:00+0000"
}
```

**To reply to a story mention:**

```typescript
// Use the standard message send endpoint
POST /{ig-business-account-id}/messages
{
  "recipient": { "id": "sender-igsid" },
  "message": { "text": "Thanks for the mention!" }
}
```

#### Regular Message Webhook Example

```json
{
  "object": "instagram",
  "entry": [
    {
      "id": "instagram-business-account-id",
      "time": 1704067200,
      "changes": [
        {
          "field": "messages",
          "value": {
            "from": {
              "id": "sender-igsid",
              "username": "sender_username"
            },
            "to": {
              "id": "recipient-business-account-id"
            },
            "timestamp": "1704067200",
            "message": {
              "mid": "aWdfZAG1faXRlbToxOklHTWVzc2FnZAUlEOjE3ODQxNDAwMDgyMzE1NzI2OjM0MDI4MjM2Njg0MTcxMDMwMTIzMDUwNjE0MToxMDk4",
              "text": "Hello! I need help with my order."
            }
          }
        }
      ]
    }
  ]
}
```

### 5.3 Instagram Send Function

**File:** `supabase/functions/instagram-send/index.ts`

**Endpoint:** `POST /instagram-send`

**Request Body:**

```typescript
{
  tenant_id: string
  recipient_id: string      // Instagram-scoped user ID
  message: string
  message_type?: 'text' | 'quick_reply' | 'generic'
  quick_replies?: Array<{title: string, payload: string}>
  session_id?: string
  agent_id?: string
}
```

**Response:**

```typescript
{
  success: boolean
  message_id?: string
  recipient_id?: string
  error?: string
}
```

---

## 6. UI Components

### 6.1 Instagram Configuration Dialog

**File:** `apps/admin/components/instagram/instagram-config-dialog.tsx`

**Features:**

- Input fields for Instagram Business Account ID
- Page Access Token input (with visibility toggle)
- App Secret input
- Webhook Verify Token input
- Connection test button
- Webhook URL display and copy button
- Setup instructions accordion
- Health status indicator

### 6.2 Instagram Conversation Panel

**File:** `apps/admin/components/instagram/instagram-conversation-panel.tsx`

**Features:**

- Display Instagram username and profile picture
- Show message history
- Send message interface
- Story reply context display
- Typing indicator
- Message delivery status
- Agent assignment controls

### 6.3 Instagram Settings Page

**File:** `apps/admin/app/(manager)/manager-instagram-settings/page.tsx`

**Sections:**

1. **Connection Status**
   - Instagram Business Account info
   - Connection health indicator
   - Last sync timestamp

2. **Configuration**
   - Business Account ID
   - Access Token management
   - Webhook settings

3. **Setup Instructions**
   - Step-by-step Meta app configuration
   - Webhook URL and verification
   - Required permissions list

4. **Integration Settings**
   - Enable/disable Instagram messaging
   - Auto-reply settings
   - Session timeout configuration
   - Greeting messages (Arabic/English)

---

## 7. Integration Points

### 7.1 Unified Message Processing Flow

```
Instagram DM Received
       ↓
Webhook Handler
       ↓
Signature Verification
       ↓
Contact Resolution (instagram_contacts)
       ↓
Session Management (chat_sessions)
       ↓
Store Message (chat_messages)
       ↓
AI Chat RAG (/functions/v1/ai-chat-rag)
       ↓
Send Response (Meta Instagram API)
       ↓
Store Bot Response (chat_messages)
       ↓
Ticket Creation (if suggested)
```

### 7.2 Shared Services

| Service            | Purpose                       | Reused From                    |
| ------------------ | ----------------------------- | ------------------------------ |
| `ai-chat-rag`      | AI response generation        | Existing                       |
| Contact Resolution | Find/create Instagram contact | New RPC function               |
| Session Management | Unified sessions              | Existing `create_chat_session` |
| Ticket Creation    | Create support tickets        | Existing                       |
| Rate Limiting      | Prevent abuse                 | In-memory (Messenger pattern)  |

---

## 8. Implementation Steps

### Phase 1: Database Setup (0.5 day)

<!-- AI: No existing code to copy - create new migrations -->

**Prerequisites:**

- [ ] Supabase CLI installed
- [ ] Database connection working

**Tasks:**

1. Create `056_instagram_contacts.sql` migration
2. Create `057_instagram_message_tracking.sql` migration
3. Create `058_update_chat_sessions_instagram.sql` migration
4. Create `059_instagram_rpc_functions.sql` migration
5. Test migrations in development environment
6. Verify indexes created correctly

**Verification:**

```bash
# Run migrations
npm run migrate:dev

# Verify tables
psql -d hsa_dev -c "\d template.instagram_contacts"
psql -d hsa_dev -c "\d template.processed_instagram_messages"

# Test RPC functions
psql -d hsa_dev -c "SELECT * FROM resolve_instagram_contact('tenant-uuid', 'test-igsid', 'testuser');"
```

**✅ Completion Checklist:**

- [ ] All 4 migrations created in `supabase/migrations/`
- [ ] `instagram_contacts` table exists with indexes
- [ ] `processed_instagram_messages` table exists
- [ ] `chat_sessions` channel constraint updated
- [ ] All RPC functions work: `get_instagram_config`, `resolve_instagram_contact`, `check_instagram_processed`, `mark_instagram_processed`
- [ ] No TypeScript/SQL errors

---

### Phase 2: Instagram Provider (1 day)

<!-- AI: COPY from messenger-providers/, adapt types and endpoints -->

**Prerequisites:**

- [ ] Phase 1 complete
- [ ] `_shared/messenger-providers/` exists as reference

**AI Context - Copy These Files:**
| Source | Destination | Key Changes |
|--------|-------------|-------------|
| `messenger-providers/types.ts` | `instagram-providers/types.ts` | PSID→IGSID, add story/comment types |
| `messenger-providers/meta-messenger.ts` | `instagram-providers/meta-instagram.ts` | Update API endpoints, webhook parsing |
| `messenger-providers/factory.ts` | `instagram-providers/factory.ts` | Change provider type enum |

**Tasks:**

1. Create `_shared/instagram-providers/` directory
2. Implement `types.ts` with all interfaces
3. Implement `meta-instagram.ts` provider class
   - Constructor and configuration
   - `sendTextMessage()` method
   - `sendQuickReplies()` method
   - `sendGenericTemplate()` method
   - `sendStoryReply()` method
   - `sendPrivateReplyToComment()` method (NEW)
   - `parseWebhookPayload()` method
   - `verifyWebhookSignature()` method
   - `getUserProfile()` method
   - `checkHealth()` method
4. Implement `factory.ts` provider factory
5. Implement `mod.ts` exports
6. Add unit tests for provider methods

**Key Implementation Notes:**

- Use Instagram Graph API v18.0
- Base URL: `https://graph.facebook.com/v18.0`
- Endpoints:
  - `POST /{ig-user-id}/messages` - Send messages
  - `GET /{ig-user-id}` - Get account info
  - `GET /{ig-user-id}/conversations` - List conversations

**✅ Completion Checklist:**

- [ ] Directory created: `supabase/functions/_shared/instagram-providers/`
- [ ] `types.ts` compiles without errors
- [ ] `meta-instagram.ts` implements `InstagramProvider` interface
- [ ] Webhook parsing handles `entry[].changes[]` structure
- [ ] Signature verification works with test payload
- [ ] All methods have proper TypeScript types
- [ ] `mod.ts` exports all necessary items

---

### Phase 3: Instagram Webhook (1 day)

<!-- AI: COPY from messenger-webhook/, adapt parsing for entry[].changes[] -->

**Prerequisites:**

- [ ] Phase 2 complete
- [ ] `instagram-providers/` ready to import

**AI Context - Copy These Files:**
| Source | Destination | Key Changes |
|--------|-------------|-------------|
| `messenger-webhook/index.ts` | `instagram-webhook/index.ts` | `changes[]` instead of `messaging[]`, IGSID |

**Tasks:**

1. Create `instagram-webhook/` directory
2. Create `index.ts` with main handler
3. Implement GET handler for webhook verification
4. Implement POST handler for webhook events
5. Add message event handling
6. Add story mention handling
7. Add comment handling (for Private Replies)
8. Add delivery/read receipt handling
9. Integrate with AI chat RAG
10. Add error handling and logging

> [!WARNING]
> **Rate Limit:** Webhook must respond in < 3 seconds or Meta will retry

**Testing:**

```bash
# Test locally
supabase functions serve instagram-webhook

# Send test webhook (verification)
curl "http://localhost:54321/functions/v1/instagram-webhook?hub.mode=subscribe&hub.verify_token=TEST_TOKEN&hub.challenge=CHALLENGE"

# Send test message event
curl -X POST http://localhost:54321/functions/v1/instagram-webhook \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: sha256=..." \
  -d @test-instagram-webhook.json
```

**✅ Completion Checklist:**

- [ ] Directory created: `supabase/functions/instagram-webhook/`
- [ ] GET handler returns challenge correctly
- [ ] POST handler verifies signature
- [ ] Message events processed successfully
- [ ] AI response generated and sent
- [ ] Contact resolution working
- [ ] Deduplication prevents reprocessing
- [ ] Function responds in < 3 seconds

---

### Phase 4: Instagram Send Function (0.5 day)

<!-- AI: COPY from messenger-send/, minimal changes needed -->

**Prerequisites:**

- [ ] Phase 2 complete (providers ready)
- [ ] `instagram-providers/` imports working

**AI Context - Copy These Files:**
| Source | Destination | Key Changes |
|--------|-------------|-------------|
| `messenger-send/index.ts` | `instagram-send/index.ts` | Provider type, IGSID parameter |

**Tasks:**

1. Create `instagram-send/` directory
2. Create `index.ts` with send handler
3. Implement text message sending
4. Implement quick reply sending
5. Implement generic template sending
6. Implement private reply to comment
7. Add message logging to database
8. Add error handling

> [!WARNING]
> **Rate Limit:** 100 calls/second for text, 10/second for media

**Testing:**

```bash
# Test sending a message
curl -X POST http://localhost:54321/functions/v1/instagram-send \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id": "tenant-uuid",
    "recipient_id": "instagram-scoped-id",
    "message": "Hello from HSA!",
    "message_type": "text"
  }'
```

**✅ Completion Checklist:**

- [ ] Directory created: `supabase/functions/instagram-send/`
- [ ] Text messages send successfully
- [ ] Quick replies work
- [ ] Messages logged to database
- [ ] Error responses are proper JSON
- [ ] Rate limiting handled gracefully

---

### Phase 5: Admin UI Components (1.5 days)

**Tasks:**

1. Create `instagram-config-dialog.tsx`
   - Form inputs for configuration
   - Connection test functionality
   - Webhook URL display
2. Create `instagram-conversation-panel.tsx`
   - Message list display
   - Send message form
   - Story reply context
3. Add Instagram icon to assets
4. Update channel selector to include Instagram
5. Add Instagram to conversation filters

---

### Phase 6: Admin Settings Page (0.5 day)

**Tasks:**

1. Create `manager-instagram-settings/page.tsx`
2. Add connection status section
3. Add configuration form
4. Add setup instructions
5. Add enable/disable toggle
6. Add greeting message configuration

---

### Phase 7: Admin API Routes (0.5 day)

**Tasks:**

1. Create `/api/instagram/send/route.ts`
2. Create `/api/instagram/status/route.ts`
3. Create `/api/instagram/config/route.ts`
4. Add authentication middleware
5. Add request validation

---

### Phase 8: Testing & Validation (1 day)

**Tasks:**

1. **Instagram App Setup**
   - Create Facebook App
   - Add Instagram product
   - Configure webhook subscriptions
2. **Connection Testing**
   - Test webhook verification
   - Test message receiving
   - Test message sending
   - Test AI integration
3. **Story Reply Testing**
   - Test story mention webhooks
   - Test story reply sending
4. **Admin UI Testing**
   - Test configuration dialog
   - Test conversation panel
   - Test settings page
5. **End-to-End Testing**
   - Send DM from Instagram → Verify AI response
   - Send story mention → Verify reply
   - Agent sends message → Verify delivery
   - Test deduplication
   - Test rate limiting

---

## 9. Instagram vs Messenger: Key Differences

| Aspect                      | Messenger                               | Instagram DM                               |
| --------------------------- | --------------------------------------- | ------------------------------------------ |
| **User ID**                 | PSID (Page-Scoped ID)                   | IGSID (Instagram-Scoped ID)                |
| **Account Type**            | Facebook Page                           | Instagram Business/Creator Account         |
| **Permissions**             | `pages_messaging`                       | `instagram_manage_messages`                |
| **Webhook Structure**       | `entry[].messaging[]`                   | `entry[].changes[]` with `field: messages` |
| **Event Data Location**     | Direct in `messaging` object            | In `changes[].value` object                |
| **Story Features**          | ❌ No stories                           | ✅ Story mentions/replies                  |
| **Templates**               | Button, Generic, Receipt, etc.          | Generic template, Ice Breakers only        |
| **Media Support**           | Images, Videos, Audio, Files            | Images (8MB max), Videos (25MB max)        |
| **Message Character Limit** | 2000 characters                         | 1000 characters                            |
| **Message Tags**            | Supported for 24h+ messaging            | Not supported                              |
| **Webview**                 | Full Messenger Extensions support       | Limited support                            |
| **API Endpoint Base**       | `/me/messages` or `/{page-id}/messages` | `/{ig-user-id}/messages`                   |
| **Conversation Start**      | Can initiate anytime                    | Only after user sends first message        |
| **Facebook Page Link**      | Required                                | Not required (as of July 2024 update)      |
| **Sender Action**           | `typing_on`, `typing_off`, `mark_seen`  | Same actions supported                     |
| **Quick Replies**           | Fully supported                         | Supported with limitations                 |

---

## 10. Configuration Example

### 10.1 Messaging Channel Record

```json
{
  "channel_type": "instagram",
  "provider_type": "meta_instagram",
  "is_enabled": true,
  "config": {
    "instagram_business_account_id": "17841400000000000",
    "page_access_token": "EAAxxxxxxxxxxxxxxx...",
    "app_secret": "xxxxxxxxxxxxxxxxx",
    "verify_token": "my_instagram_webhook_token_2024"
  },
  "auth_settings": {
    "session_timeout_minutes": 30,
    "allow_guest_tickets": true,
    "require_name_for_guest": true,
    "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك عبر Instagram؟",
    "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي على Instagram."
  }
}
```

### 10.2 Instagram App Webhook Configuration

**Webhook URL:**

```
https://your-project.supabase.co/functions/v1/instagram-webhook
```

**Verify Token:**

```
my_instagram_webhook_token_2024
```

**Webhook Fields to Subscribe:**

- `messages`
- `messaging_postbacks`
- `message_reactions`
- `story_mentions`

### 10.3 Reusable Code Patterns from Messenger

The following patterns and code from the Messenger implementation can be directly reused:

| Pattern                            | Messenger Code                    | Instagram Adaptation                    |
| ---------------------------------- | --------------------------------- | --------------------------------------- |
| **Webhook Signature Verification** | HMAC-SHA256 algorithm             | ✅ Exact same algorithm                 |
| **Rate Limiting**                  | In-memory map with sliding window | ✅ Same logic, different key prefix     |
| **Message Deduplication**          | RPC function pattern              | ✅ Same pattern, instagram tables       |
| **Contact Resolution**             | `resolve_messenger_contact()`     | ✅ Clone to resolve_instagram_contact() |
| **Session Management**             | `create_chat_session()`           | ✅ Reuse as-is with 'instagram' channel |
| **AI Chat Integration**            | fetch() call to ai-chat-rag       | ✅ Identical integration                |
| **Fallback Messages**              | Arabic/English error messages     | ✅ Same messages                        |
| **Sanitization**                   | HTML/script tag removal           | ⚠️ Adjust max length to 1000 chars      |
| **Typing Indicators**              | `sendAction('typing_on')`         | ✅ Same API                             |
| **Message Storage**                | chat_messages insert              | ✅ Same schema, instagram channel       |

**Code Reuse Estimate: ~80%**

- Webhook handler structure: 70% reusable
- Provider interface: 85% reusable (adjust webhook parsing)
- Send function: 90% reusable
- Admin UI: 60% reusable (different branding/icons)

---

## 11. Advantages

### 11.1 Business Benefits

| Benefit                   | Impact                                          |
| ------------------------- | ----------------------------------------------- |
| **Instagram Reach**       | Access 2B+ monthly active Instagram users       |
| **Visual Engagement**     | Support story replies and visual content        |
| **Youth Demographics**    | Reach younger customer segments                 |
| **Brand Presence**        | Maintain consistent brand voice on Instagram    |
| **24/7 Availability**     | Automated responses even outside business hours |
| **Reduced Response Time** | Instant AI responses under 1 minute             |

### 11.2 Technical Benefits

| Benefit                     | Description                            |
| --------------------------- | -------------------------------------- |
| **Code Reuse**              | 80% of Messenger code patterns reused  |
| **Same API**                | Meta Graph API used for both platforms |
| **Unified Authentication**  | Same Page Access Tokens work for both  |
| **Consistent Architecture** | Follows established provider patterns  |
| **Multi-Tenant Ready**      | Each tenant configures independently   |

---

## 12. Verification Plan

### 12.1 Database Tests

```bash
# Verify migrations ran successfully
npm run migrate:status

# Test contact resolution
psql -c "SELECT * FROM resolve_instagram_contact('tenant-id', 'test-igsid', 'testuser');"

# Verify deduplication works
psql -c "SELECT check_instagram_processed('tenant-id', 'msg-123');"
psql -c "SELECT mark_instagram_processed('tenant-id', 'msg-123', 'contact-id');"
psql -c "SELECT check_instagram_processed('tenant-id', 'msg-123');"  # Should return true
```

### 12.2 Edge Function Tests

```bash
# Deploy functions
supabase functions deploy instagram-webhook
supabase functions deploy instagram-send

# Test webhook verification
curl "https://your-project.supabase.co/functions/v1/instagram-webhook?hub.mode=subscribe&hub.verify_token=TOKEN&hub.challenge=TEST"

# Monitor logs
supabase functions logs instagram-webhook --follow
```

### 12.3 Integration Tests

**Test Checklist:**

- [ ] Webhook verification succeeds with correct token
- [ ] Webhook verification fails with incorrect token
- [ ] Incoming message creates contact
- [ ] Incoming message creates session
- [ ] AI generates appropriate response
- [ ] Response sent successfully to Instagram
- [ ] Message marked as delivered
- [ ] Duplicate message ignored
- [ ] Rate limiting works after 10 messages
- [ ] Story mention processed correctly
- [ ] Agent can send message through admin UI
- [ ] Configuration dialog saves settings
- [ ] Health check returns accurate status

### 12.4 Manual Testing Steps

1. **Initial Setup**

   ```
   1. Create Facebook App at developers.facebook.com
   2. Add Instagram product
   3. Get Instagram Business Account ID
   4. Generate Page Access Token
   5. Configure webhook in Meta dashboard
   ```

2. **Configuration Testing**

   ```
   1. Open Instagram settings in admin panel
   2. Enter Business Account ID
   3. Enter Page Access Token
   4. Click "Test Connection"
   5. Verify green checkmark appears
   6. Enable Instagram integration
   ```

3. **Messaging Testing**

   ```
   1. Send DM from personal Instagram to Business Account
   2. Verify webhook receives message
   3. Verify AI response sent back
   4. Check message appears in admin inbox
   5. Verify contact created in database
   6. Verify session created
   ```

4. **Story Testing**

   ```
   1. Post Instagram Story mentioning Business Account
   2. Verify story mention webhook received
   3. Verify automated reply sent
   4. Check story reply appears in conversation
   ```

5. **Agent Testing**
   ```
   1. Open Instagram conversation in admin
   2. Type message as agent
   3. Click send
   4. Verify message delivered to Instagram user
   5. Verify message stored in database
   ```

---

## 13. Rollback Plan

If issues arise during implementation:

1. **Database Rollback**

   ```bash
   # Revert migrations
   supabase migration down 059_instagram_rpc_functions
   supabase migration down 058_update_chat_sessions_instagram
   supabase migration down 057_instagram_message_tracking
   supabase migration down 056_instagram_contacts
   ```

2. **Disable Integration**

   ```sql
   UPDATE tenant_hsa.messaging_channels
   SET is_enabled = false
   WHERE channel_type = 'instagram';
   ```

3. **Remove Edge Functions**
   ```bash
   # Functions can be disabled without deletion
   # Simply stop processing events by disabling channel
   ```

---

## 14. Success Criteria

✅ **Database Layer**

- All migrations run successfully
- Tables created with proper indexes
- RPC functions work correctly
- Multi-tenant isolation maintained

✅ **Edge Functions**

- Webhook receives Instagram events
- Signature verification passes
- Messages processed correctly
- AI responses sent successfully

✅ **Admin UI**

- Configuration dialog functional
- Conversation panel displays messages
- Settings page allows full control
- Agent can send messages

✅ **Integration**

- End-to-end message flow works
- Deduplication prevents duplicates
- Rate limiting prevents abuse
- Story replies work correctly
- Tickets created when needed

✅ **Performance**

- Webhook responds within 200ms
- AI response generated within 3s
- Messages sent within 1s
- No memory leaks in edge functions

---

## 15. Timeline Estimate

| Phase                | Duration   | Dependencies  |
| -------------------- | ---------- | ------------- |
| Database Setup       | 0.5 day    | None          |
| Instagram Provider   | 1 day      | Database      |
| Webhook Handler      | 1 day      | Provider      |
| Send Function        | 0.5 day    | Provider      |
| Admin UI Components  | 1.5 days   | Send Function |
| Settings Page        | 0.5 day    | UI Components |
| API Routes           | 0.5 day    | Send Function |
| Testing & Validation | 1 day      | All above     |
| **Total**            | **6 days** | Sequential    |

**With buffer: 1 week (7 days)**

---

## 16. Related Documentation

- [Multi-Platform Messaging Guide](./01_Multi_Platform_Messaging.md)
- [Messenger Integration](./The%20implemented%20fetures%20docs/messenger_gap_analysis.md)
- [Instagram Graph API Documentation](https://developers.facebook.com/docs/instagram-api)
- [Meta Webhook Setup](https://developers.facebook.com/docs/graph-api/webhooks)

---

## 17. Next Steps

After Instagram DM implementation is complete:

1. **Telegram Integration** (next priority)
2. **TikTok Integration**
3. **Facebook Comments**
4. **Unified Inbox UI** (cross-platform view)
5. **Advanced Story Interactions** (polls, questions)

---

**Document Version:** 1.0  
**Last Updated:** February 9, 2026  
**Status:** Ready for Implementation
