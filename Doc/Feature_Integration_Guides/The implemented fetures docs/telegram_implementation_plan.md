# Telegram Bot Integration - Implementation Plan

> **Feature:** Telegram Bot Messaging Support  
> **Priority:** High (⭐⭐⭐⭐⭐)  
> **Status:** ✅ Implemented  
> **Estimated Effort:** 5 days

---

## 🚀 Quick Reference Card

| Item                     | Value                                            |
| ------------------------ | ------------------------------------------------ |
| **API Base URL**         | `https://api.telegram.org/bot<TOKEN>/`           |
| **Authentication**       | Bot Token from @BotFather                        |
| **Webhook Setup**        | `setWebhook` API method                          |
| **Webhook Verification** | `X-Telegram-Bot-Api-Secret-Token` header         |
| **User ID Format**       | Integer `chat_id` (stored as varchar)            |
| **Rate Limit**           | ~30 msg/sec globally, 1 msg/sec per chat         |
| **Message Limit**        | 4096 characters                                  |
| **Media Support**        | Photo, Video, Audio, Document, Sticker, Location |
| **Messaging Window**     | None (no time restrictions)                      |

---

## 🤖 AI Development Instructions

> [!NOTE]
> **For AI Assistants - READ FIRST**
>
> 1. **Copy patterns from Messenger** — Don't regenerate, adapt existing code
> 2. **Check existing files** before creating new ones
> 3. **Run completion checklist** after each phase
> 4. **Follow the dependency graph** — implement in order
> 5. **Use diff-style changes** when modifying existing code

### Key Files to Reference

| Purpose        | Copy From                                          | Adapt To                                         |
| -------------- | -------------------------------------------------- | ------------------------------------------------ |
| Provider Types | `_shared/messenger-providers/types.ts`             | `_shared/telegram-providers/types.ts`            |
| Provider Impl  | `_shared/messenger-providers/meta-messenger.ts`    | `_shared/telegram-providers/telegram-bot.ts`     |
| Factory        | `_shared/messenger-providers/factory.ts`           | `_shared/telegram-providers/factory.ts`          |
| Webhook        | `messenger-webhook/index.ts`                       | `telegram-webhook/index.ts`                      |
| Send           | `messenger-send/index.ts`                          | `telegram-send/index.ts`                         |
| Migration      | `templates/create_messenger_tables_and_rpcs.sql`   | `templates/create_telegram_tables_and_rpcs.sql`  |
| Config Dialog  | `components/messenger/messenger-config-dialog.tsx` | `components/telegram/telegram-config-dialog.tsx` |
| Settings Page  | `(manager)/manager-messenger-settings/page.tsx`    | `(manager)/manager-telegram-settings/page.tsx`   |
| API Route      | `app/api/messenger/send/route.ts`                  | `app/api/telegram/send/route.ts`                 |

### Key Differences from Messenger

```diff
- Meta Graph API (v18.0)
+ Telegram Bot API (https://api.telegram.org/bot<token>/...)

- PSID (Page-Scoped ID)
+ chat_id (Telegram Chat ID, integer stored as varchar)

- entry[].messaging[] webhook structure
+ Update object with message, callback_query, etc.

- HMAC-SHA256 (X-Hub-Signature-256) verification
+ Secret Token header (X-Telegram-Bot-Api-Secret-Token)

- Page Access Token authentication
+ Bot Token from @BotFather

- 24-hour messaging window / HUMAN_AGENT tag
+ No messaging window restrictions (can message anytime)

- GET webhook verification challenge
+ No GET verification (webhook set via setWebhook API call)

- 2000 character message limit
+ 4096 character message limit
```

---

## 📊 Dependency Graph

```mermaid
graph TD
    subgraph "Phase 1: Database"
        A["create_telegram_tables_and_rpcs.sql"]
    end

    subgraph "Phase 2: Providers"
        A --> B["telegram-providers/types.ts"]
        B --> C["telegram-providers/telegram-bot.ts"]
        C --> D["telegram-providers/factory.ts"]
        D --> E["telegram-providers/mod.ts"]
    end

    subgraph "Phase 3-4: Edge Functions"
        E --> F["telegram-webhook/index.ts"]
        E --> G["telegram-send/index.ts"]
    end

    subgraph "Phase 5-6: Admin"
        F --> H["Admin UI Components"]
        G --> H
        H --> I["Settings Page"]
        H --> J["API Routes"]
    end

    subgraph "Phase 7: Testing"
        I --> K["Integration Tests"]
        J --> K
    end
```

**Implementation Order:**

1. Database migration template (tables + RPCs)
2. Provider layer (types → implementation → factory → mod)
3. Webhook handler
4. Send function
5. Admin components (config dialog)
6. Settings page + API routes
7. Testing & validation

---

## 1. Overview

Enable the HSA system to receive and respond to Telegram messages through a bot, using the Telegram Bot API. This allows businesses to engage with customers on Telegram with 24/7 automated AI responses through the existing chatbot infrastructure.

### Business Value

- **Expand Platform Coverage**: Reach customers on Telegram (900M+ monthly active users)
- **Low Implementation Cost**: Reuses 75% of existing Messenger patterns
- **No Messaging Window**: Unlike Meta platforms, can message customers anytime
- **Simple Setup**: Just a Bot Token from @BotFather — no OAuth flows
- **Rich Features**: Inline keyboards, reply keyboards, stickers, location sharing

### Technical Advantages

- Simpler authentication (single Bot Token vs OAuth + Page Tokens)
- No webhook verification challenge GET flow needed
- No 24-hour messaging window restrictions
- Higher message character limit (4096 vs 2000)
- Straightforward webhook secret validation via header

---

## 2. Current State Analysis

### 2.1 What Already Exists

✅ **Messaging Infrastructure**

- Working Messenger + Instagram integrations with provider patterns
- Webhook handler edge functions
- Send edge functions
- Provider abstraction (types → implementation → factory)

✅ **Core Components**

- Unified chat session management
- AI chat RAG integration
- Contact resolution system
- Message deduplication logic
- Rate limiting implementation

✅ **Database Tables**

- `messaging_channels` — Channel configuration
- `chat_sessions` — Conversation sessions (already supports `telegram` in channel constraint)
- `chat_messages` — Message storage

### 2.2 What's Missing

❌ **Telegram-Specific Components**

- `telegram_contacts` table
- `processed_telegram_messages` table
- `telegram_message_queue` table
- Telegram provider (types, implementation, factory)
- Telegram webhook handler edge function
- Telegram send edge function
- Admin UI for Telegram configuration
- Admin API routes for Telegram

---

## 3. Gap Analysis

### 3.1 Database Schema

**New Tables Needed:**

| Table                         | Purpose                                                           |
| ----------------------------- | ----------------------------------------------------------------- |
| `telegram_contacts`           | Store Telegram user profiles (chat_id, username, first/last name) |
| `processed_telegram_messages` | Deduplication tracking (keyed on update_id)                       |
| `telegram_message_queue`      | Outgoing message queue with retry support                         |

**Schema Modifications:**

| Table           | Change                           |
| --------------- | -------------------------------- |
| `chat_sessions` | Add `telegram_contact_id` column |
| `tickets`       | Add `telegram_contact_id` column |

### 3.2 Edge Functions

**New Functions Required:**

| Function           | Purpose                  | Pattern Source                 |
| ------------------ | ------------------------ | ------------------------------ |
| `telegram-webhook` | Receive Telegram updates | Clone from `messenger-webhook` |
| `telegram-send`    | Send Telegram messages   | Clone from `messenger-send`    |

### 3.3 Provider Layer

**New Provider Files:**

```
supabase/functions/_shared/telegram-providers/
├── types.ts           # Telegram provider interfaces
├── telegram-bot.ts    # Telegram Bot API implementation
├── factory.ts         # Provider factory
└── mod.ts             # Module exports
```

### 3.4 Admin Components

**New UI Components:**

| Component                      | Purpose                                 |
| ------------------------------ | --------------------------------------- |
| `telegram-config-dialog.tsx`   | Configure Telegram Bot                  |
| Manager Telegram Settings Page | Full settings with webhook instructions |

---

## 4. Database Schema Changes

### 4.1 Migration Template

**File:** `supabase/migrations/templates/create_telegram_tables_and_rpcs.sql`

#### `telegram_contacts` Table

```sql
CREATE TABLE IF NOT EXISTS template.telegram_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    telegram_chat_id character varying(50) NOT NULL,  -- Telegram Chat ID
    username character varying(100),                   -- @username (optional)
    first_name character varying(100),
    last_name character varying(100),
    user_id uuid,                                      -- Link to users table
    auth_status character varying(20) NOT NULL DEFAULT 'unauthenticated',
    verification_code character varying(10),
    verification_expires_at timestamp with time zone,
    verification_attempts integer DEFAULT 0,
    pending_email character varying(255),
    last_verified_at timestamp with time zone,
    preferred_language character varying(10) DEFAULT 'ar',
    last_message_at timestamp with time zone,
    total_messages integer DEFAULT 0,
    total_sessions integer DEFAULT 0,
    current_session_id uuid,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT telegram_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT telegram_contacts_chat_id_key UNIQUE (telegram_chat_id)
);

CREATE INDEX IF NOT EXISTS idx_telegram_contacts_chat_id ON template.telegram_contacts(telegram_chat_id);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_username ON template.telegram_contacts(username);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_user_id ON template.telegram_contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_telegram_contacts_auth_status ON template.telegram_contacts(auth_status);

-- Trigger for updated_at timestamp
CREATE TRIGGER set_telegram_contacts_updated_at
    BEFORE UPDATE ON template.telegram_contacts
    FOR EACH ROW EXECUTE FUNCTION template.set_updated_at();
```

#### `processed_telegram_messages` Table

```sql
CREATE TABLE IF NOT EXISTS template.processed_telegram_messages (
    message_id character varying(100) NOT NULL,  -- update_id from Telegram
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_telegram_messages_pkey PRIMARY KEY (message_id)
);

CREATE INDEX IF NOT EXISTS idx_processed_telegram_messages_processed_at
    ON template.processed_telegram_messages(processed_at);
```

#### `telegram_message_queue` Table

```sql
CREATE TABLE IF NOT EXISTS template.telegram_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    telegram_chat_id character varying(50) NOT NULL,
    message_text text NOT NULL,
    message_type character varying(20) DEFAULT 'text',
    status character varying(20) DEFAULT 'pending',
    external_message_id character varying(100),
    retry_count integer DEFAULT 0,
    max_retries integer DEFAULT 5,
    last_error text,
    scheduled_at timestamp with time zone DEFAULT now(),
    sent_at timestamp with time zone,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT telegram_message_queue_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_status ON template.telegram_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_scheduled_at ON template.telegram_message_queue(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_telegram_message_queue_chat_id ON template.telegram_message_queue(telegram_chat_id);
```

#### Add `channel` column to `chat_messages`

```sql
-- Add channel column to chat_messages if not exists (same as Messenger migration)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template'
        AND table_name = 'chat_messages'
        AND column_name = 'channel'
    ) THEN
        ALTER TABLE template.chat_messages ADD COLUMN channel character varying(30) DEFAULT 'web';
        CREATE INDEX IF NOT EXISTS idx_chat_messages_channel ON template.chat_messages(channel);
    END IF;
END $$;
```

#### Schema Modifications

```sql
-- Add telegram_contact_id to chat_sessions
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template'
        AND table_name = 'chat_sessions'
        AND column_name = 'telegram_contact_id'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN telegram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_telegram_contact_id
            ON template.chat_sessions(telegram_contact_id);
    END IF;
END $$;

-- Add telegram_contact_id to tickets
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template'
        AND table_name = 'tickets'
        AND column_name = 'telegram_contact_id'
    ) THEN
        ALTER TABLE template.tickets ADD COLUMN telegram_contact_id uuid;
        CREATE INDEX IF NOT EXISTS idx_tickets_telegram_contact_id
            ON template.tickets(telegram_contact_id);
    END IF;
END $$;
```

### 4.2 Template RPC Functions

```sql
-- Get Telegram configuration for tenant
CREATE OR REPLACE FUNCTION template.get_telegram_config()
RETURNS TABLE(
    id uuid, provider_type text, is_enabled boolean,
    bot_token text, bot_username text,
    auth_settings jsonb, rate_limits jsonb,
    config jsonb, webhook_secret text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        mc.id, mc.provider_type::text, mc.is_enabled,
        (mc.config->>'bot_token')::text,
        (mc.config->>'bot_username')::text,
        mc.auth_settings, mc.rate_limits, mc.config,
        mc.webhook_secret::text
    FROM template.messaging_channels mc
    WHERE mc.channel_type = 'telegram'
    LIMIT 1;
END;
$function$;

-- Resolve or create Telegram contact
CREATE OR REPLACE FUNCTION template.resolve_telegram_contact(
    p_chat_id text,
    p_username text DEFAULT NULL,
    p_first_name text DEFAULT NULL,
    p_last_name text DEFAULT NULL
)
RETURNS TABLE(
    contact_id uuid, user_id uuid, auth_status text,
    customer_name text, customer_email text,
    recent_tickets jsonb, is_new_contact boolean,
    current_session_id uuid
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_contact_id UUID; v_user_id UUID; v_auth_status TEXT;
    v_customer_name TEXT; v_customer_email TEXT;
    v_is_new BOOLEAN := FALSE; v_current_session UUID;
    v_recent_tickets JSONB;
BEGIN
    SELECT tc.id, tc.user_id, tc.auth_status, tc.current_session_id
    INTO v_contact_id, v_user_id, v_auth_status, v_current_session
    FROM template.telegram_contacts tc
    WHERE tc.telegram_chat_id = p_chat_id;

    IF v_contact_id IS NULL THEN
        INSERT INTO template.telegram_contacts
            (telegram_chat_id, username, first_name, last_name)
        VALUES (p_chat_id, p_username, p_first_name, p_last_name)
        RETURNING template.telegram_contacts.id, template.telegram_contacts.auth_status
        INTO v_contact_id, v_auth_status;
        v_is_new := TRUE;
    ELSE
        UPDATE template.telegram_contacts tc SET
            last_message_at = now(),
            total_messages = tc.total_messages + 1,
            username = COALESCE(p_username, tc.username),
            first_name = COALESCE(p_first_name, tc.first_name),
            last_name = COALESCE(p_last_name, tc.last_name),
            updated_at = now()
        WHERE tc.id = v_contact_id;
    END IF;

    IF v_user_id IS NOT NULL THEN
        SELECT u.full_name, u.email INTO v_customer_name, v_customer_email
        FROM template.users u WHERE u.id = v_user_id;
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id', t.id, 'ticket_number', t.ticket_number,
            'subject', t.subject, 'status', t.status,
            'created_at', t.created_at
        ) ORDER BY t.created_at DESC), '[]'::jsonb)
        INTO v_recent_tickets FROM (
            SELECT id, ticket_number, subject, status, created_at
            FROM template.tickets WHERE requester_id = v_user_id
            ORDER BY created_at DESC LIMIT 5
        ) t;
    ELSE
        v_recent_tickets := '[]'::jsonb;
    END IF;

    RETURN QUERY SELECT v_contact_id, v_user_id, v_auth_status,
        v_customer_name, v_customer_email, v_recent_tickets,
        v_is_new, v_current_session;
END;
$function$;

-- Update Telegram config
CREATE OR REPLACE FUNCTION template.update_telegram_config(
    p_provider_type text DEFAULT NULL,
    p_is_enabled boolean DEFAULT NULL,
    p_bot_token text DEFAULT NULL,
    p_bot_username text DEFAULT NULL,
    p_auth_settings jsonb DEFAULT NULL,
    p_rate_limits jsonb DEFAULT NULL,
    p_config jsonb DEFAULT NULL,
    p_webhook_secret text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_channel_id UUID; v_current_config JSONB;
BEGIN
    SELECT id, config INTO v_channel_id, v_current_config
    FROM template.messaging_channels WHERE channel_type = 'telegram' LIMIT 1;

    IF v_channel_id IS NULL THEN
        INSERT INTO template.messaging_channels (
            channel_type, provider, provider_type, is_enabled,
            auth_settings, rate_limits, config, webhook_secret
        ) VALUES (
            'telegram', 'telegram_bot',
            COALESCE(p_provider_type, 'telegram_bot'),
            COALESCE(p_is_enabled, false),
            COALESCE(p_auth_settings, '{"allow_guest_tickets":true,"session_timeout_minutes":30}'::jsonb),
            COALESCE(p_rate_limits, '{"messages_per_minute":30,"messages_per_hour":500}'::jsonb),
            COALESCE(p_config, jsonb_build_object(
                'bot_token', p_bot_token, 'bot_username', p_bot_username
            )),
            p_webhook_secret
        );
    ELSE
        v_current_config := COALESCE(v_current_config, '{}'::jsonb);
        IF p_bot_token IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('bot_token', p_bot_token);
        END IF;
        IF p_bot_username IS NOT NULL THEN
            v_current_config := v_current_config || jsonb_build_object('bot_username', p_bot_username);
        END IF;
        IF p_config IS NOT NULL THEN
            v_current_config := v_current_config || p_config;
        END IF;

        UPDATE template.messaging_channels SET
            provider_type = COALESCE(p_provider_type, provider_type),
            is_enabled = COALESCE(p_is_enabled, is_enabled),
            auth_settings = COALESCE(p_auth_settings, auth_settings),
            rate_limits = COALESCE(p_rate_limits, rate_limits),
            config = v_current_config,
            webhook_secret = COALESCE(p_webhook_secret, webhook_secret),
            updated_at = now()
        WHERE id = v_channel_id;
    END IF;
    RETURN TRUE;
END;
$function$;

-- Deduplication functions
CREATE OR REPLACE FUNCTION template.check_telegram_processed(p_message_id text)
RETURNS boolean LANGUAGE plpgsql AS $function$
DECLARE v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(SELECT 1 FROM template.processed_telegram_messages
        WHERE message_id = p_message_id) INTO v_exists;
    RETURN v_exists;
END;
$function$;

CREATE OR REPLACE FUNCTION template.mark_telegram_processed(
    p_message_id text, p_contact_id uuid
) RETURNS void LANGUAGE plpgsql AS $function$
BEGIN
    INSERT INTO template.processed_telegram_messages (message_id, contact_id)
    VALUES (p_message_id, p_contact_id) ON CONFLICT (message_id) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION template.cleanup_processed_telegram_messages()
RETURNS integer LANGUAGE plpgsql AS $function$
DECLARE v_deleted INTEGER;
BEGIN
    DELETE FROM template.processed_telegram_messages
    WHERE processed_at < now() - interval '24 hours';
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$function$;

-- Contact details lookup
CREATE OR REPLACE FUNCTION template.get_telegram_contact_by_id(p_contact_id uuid)
RETURNS TABLE(
    id uuid, telegram_chat_id character varying,
    username character varying, first_name character varying,
    last_name character varying, auth_status character varying,
    user_id uuid, customer_name character varying,
    customer_email character varying,
    last_message_at timestamp with time zone,
    current_session_id uuid,
    total_messages integer, total_sessions integer
)
LANGUAGE plpgsql SET search_path TO 'template'
AS $function$
BEGIN
    RETURN QUERY
    SELECT tc.id, tc.telegram_chat_id, tc.username, tc.first_name,
        tc.last_name, tc.auth_status, tc.user_id,
        COALESCE(u.full_name, (tc.first_name || ' ' || COALESCE(tc.last_name, ''))::character varying) as customer_name,
        u.email as customer_email, tc.last_message_at,
        tc.current_session_id, tc.total_messages, tc.total_sessions
    FROM template.telegram_contacts tc
    LEFT JOIN template.users u ON tc.user_id = u.id
    WHERE tc.id = p_contact_id;
END;
$function$;

-- Session management
CREATE OR REPLACE FUNCTION template.create_telegram_session(
    p_contact_id uuid,
    p_session_timeout_minutes integer DEFAULT 30
)
RETURNS TABLE(session_id uuid, is_new_session boolean, user_id uuid)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_session_id UUID; v_is_new BOOLEAN := FALSE;
    v_user_id UUID; v_current_session UUID;
    v_last_activity TIMESTAMP WITH TIME ZONE;
BEGIN
    SELECT tc.current_session_id, tc.user_id
    INTO v_current_session, v_user_id
    FROM template.telegram_contacts tc WHERE tc.id = p_contact_id;

    IF v_current_session IS NOT NULL THEN
        SELECT cs.last_message_at INTO v_last_activity
        FROM template.chat_sessions cs WHERE cs.id = v_current_session;

        IF v_last_activity IS NOT NULL AND
           v_last_activity > (now() - (p_session_timeout_minutes || ' minutes')::interval) THEN
            UPDATE template.chat_sessions SET last_message_at = now()
            WHERE id = v_current_session;
            v_session_id := v_current_session;
        ELSE
            UPDATE template.chat_sessions SET ended_at = now()
            WHERE id = v_current_session;
            v_current_session := NULL;
        END IF;
    END IF;

    IF v_current_session IS NULL THEN
        INSERT INTO template.chat_sessions (
            user_id, channel, telegram_contact_id,
            started_at, last_message_at, metadata
        ) VALUES (
            v_user_id, 'telegram', p_contact_id,
            now(), now(),
            jsonb_build_object('source', 'telegram', 'contact_id', p_contact_id::text)
        ) RETURNING id INTO v_session_id;

        UPDATE template.telegram_contacts SET
            current_session_id = v_session_id,
            total_sessions = total_sessions + 1, updated_at = now()
        WHERE id = p_contact_id;
        v_is_new := TRUE;
    END IF;

    RETURN QUERY SELECT v_session_id, v_is_new, v_user_id;
END;
$function$;
```

### 4.3 Public Schema Wrapper Functions

All template functions above need public schema wrappers with `p_tenant_id` parameter and dynamic schema routing — **follow the exact same pattern as `create_messenger_tables_and_rpcs.sql`** lines 517–883.

> [!IMPORTANT]
> **Tenant Lookup Design Difference:**
> Messenger webhooks contain `entry[0].id` (page_id) to identify the tenant.
> Telegram Updates do **NOT** contain any bot identifier.
>
> **Solution:** Use a URL query parameter approach:
> `https://project.supabase.co/functions/v1/telegram-webhook?tenant_id=<UUID>`
>
> Each tenant's webhook URL is unique. The `tenant_id` is extracted from the URL,
> then validated against the `X-Telegram-Bot-Api-Secret-Token` header.
> This is set when calling `setWebhook` for each tenant's bot.

Key public functions needed:

- `public.get_telegram_config(p_tenant_id uuid)` — returns channel config for tenant
- `public.resolve_telegram_contact(p_tenant_id, p_chat_id, p_username, p_first_name, p_last_name)`
- `public.update_telegram_config(p_tenant_id, ...)`
- `public.check_telegram_processed(p_tenant_id, p_message_id)`
- `public.mark_telegram_processed(p_tenant_id, p_message_id, p_contact_id)`
- `public.cleanup_processed_telegram_messages(p_tenant_id)` — scheduled cleanup
- `public.create_telegram_session(p_tenant_id, p_contact_id, p_timeout)`
- `public.get_telegram_contact_by_id(p_tenant_id, p_contact_id)`

All wrappers follow the identical pattern: resolve `schema_name` from `tenants` table using `p_tenant_id`, then `EXECUTE format('SELECT * FROM %I.function_name($1, ...)', v_schema) USING ...`

---

## 5. API Design

### 5.1 Telegram Provider Interface

**File:** `supabase/functions/_shared/telegram-providers/types.ts`

```typescript
export type TelegramProviderType = "telegram_bot";

export interface TelegramParsedMessage {
  updateId: number;
  messageId: number;
  chatId: string; // Chat ID (stored as string)
  text: string;
  timestamp: Date;
  hasMedia: boolean;
  mediaType?: "photo" | "video" | "audio" | "document" | "sticker" | "location";
  mediaFileId?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  rawPayload: unknown;
}

export interface TelegramSendResult {
  success: boolean;
  messageId?: number;
  chatId?: string;
  error?: string;
  errorCode?: number;
}

export type TelegramWebhookEventType =
  | "message"
  | "message.media"
  | "callback_query"
  | "edited_message"
  | "command";

export interface TelegramWebhookEvent {
  type: TelegramWebhookEventType;
  updateId: number;
  message?: TelegramParsedMessage;
  callbackQuery?: {
    id: string;
    chatId: string;
    data: string;
    messageId: number;
  };
  command?: { command: string; args: string };
  rawPayload: unknown;
}

export interface TelegramProvider {
  readonly name: TelegramProviderType;
  sendTextMessage(chatId: string, text: string): Promise<TelegramSendResult>;
  sendReplyKeyboard?(
    chatId: string,
    text: string,
    keyboard: Array<Array<{ text: string }>>,
  ): Promise<TelegramSendResult>;
  sendInlineKeyboard?(
    chatId: string,
    text: string,
    keyboard: Array<Array<{ text: string; callback_data: string }>>,
  ): Promise<TelegramSendResult>;
  parseWebhookPayload(rawPayload: unknown): TelegramWebhookEvent | null;
  verifyWebhookSecret(secretHeader: string | null): boolean;
  sendAction?(chatId: string, action: "typing"): Promise<void>;
  getBotInfo?(): Promise<{
    id: number;
    username: string;
    firstName: string;
  } | null>;
  checkHealth?(): Promise<{
    healthy: boolean;
    error?: string;
    botUsername?: string;
  }>;
}

export interface TelegramBotConfig {
  providerType: "telegram_bot";
  botToken: string;
  secretToken: string; // For X-Telegram-Bot-Api-Secret-Token
  botUsername?: string;
}

export interface TelegramProviderConfig {
  providerType: TelegramProviderType;
}

export function sanitizeTelegramContent(text: string): string {
  if (!text) return "";
  let sanitized = text.replace(
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    "",
  );
  sanitized = sanitized.replace(/<[^>]*>/g, "");
  return sanitized.slice(0, 4096).trim();
}

export const TELEGRAM_FALLBACK_MESSAGES = {
  ar: {
    ai_error:
      "عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.",
    rate_limited: "شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.",
    invalid_message: "عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.",
    media_unsupported:
      "شكراً لرسالتك. حالياً، أستطيع معالجة الرسائل النصية فقط.",
  },
  en: {
    ai_error:
      "Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.",
    rate_limited:
      "Thank you for reaching out. We have received your message and will respond shortly.",
    invalid_message:
      "Sorry, I could not understand your message. Please try again.",
    media_unsupported:
      "Thank you for your message. Currently, I can only process text messages.",
  },
} as const;
```

### 5.2 Telegram Webhook Handler

**File:** `supabase/functions/telegram-webhook/index.ts`

**Endpoint:** `POST /telegram-webhook`

> [!IMPORTANT]
> **No GET verification** — Unlike Meta webhooks, Telegram doesn't use a GET verification challenge.
> The webhook URL is set via `setWebhook` API call, and each POST request is verified via the
> `X-Telegram-Bot-Api-Secret-Token` header.

**Flow:**

1. CORS + OPTIONS handling
2. Only accept POST requests
3. Extract `tenant_id` from URL query parameter (`?tenant_id=<UUID>`)
4. Get tenant config via `get_telegram_config(tenant_id)`
5. Verify `X-Telegram-Bot-Api-Secret-Token` header against stored `webhook_secret`
6. Parse Telegram Update object
7. Determine event type (message, callback_query, command)
8. Check deduplication (`check_telegram_processed` with `update_id`)
9. Rate limiting (in-memory sliding window)
10. Resolve/create contact (`resolve_telegram_contact`)
11. Get/create session (`create_telegram_session`)
12. Store incoming message in `chat_messages`
13. Send typing action (`sendChatAction`)
14. Call AI chat RAG for response
15. Send AI response via provider
16. Store bot response in `chat_messages`
17. Handle ticket creation if suggested
18. Mark message processed

#### Telegram Update Webhook Example

```json
{
  "update_id": 123456789,
  "message": {
    "message_id": 456,
    "from": {
      "id": 987654321,
      "is_bot": false,
      "first_name": "Ahmed",
      "last_name": "Ali",
      "username": "ahmed_ali",
      "language_code": "ar"
    },
    "chat": {
      "id": 987654321,
      "first_name": "Ahmed",
      "last_name": "Ali",
      "username": "ahmed_ali",
      "type": "private"
    },
    "date": 1704067200,
    "text": "مرحباً، أحتاج مساعدة"
  }
}
```

#### Bot Command Example (`/start`)

```json
{
  "update_id": 123456790,
  "message": {
    "message_id": 457,
    "from": { "id": 987654321, "first_name": "Ahmed" },
    "chat": { "id": 987654321, "type": "private" },
    "date": 1704067201,
    "text": "/start",
    "entities": [{ "offset": 0, "length": 6, "type": "bot_command" }]
  }
}
```

### 5.3 Telegram Send Function

**File:** `supabase/functions/telegram-send/index.ts`

**Endpoint:** `POST /telegram-send`

**Request Body:**

```typescript
{
    tenant_id: string
    recipient_id: string      // Telegram chat_id
    message: string
    message_type?: 'text' | 'reply_keyboard' | 'inline_keyboard'
    reply_keyboard?: Array<Array<{ text: string }>>
    inline_keyboard?: Array<Array<{ text: string; callback_data: string }>>
    session_id?: string
    agent_id?: string
}
```

**Telegram sendMessage API:**

```bash
POST https://api.telegram.org/bot<TOKEN>/sendMessage
Content-Type: application/json

{
    "chat_id": "987654321",
    "text": "مرحباً! كيف يمكنني مساعدتك؟",
    "parse_mode": "HTML"
}
```

---

## 6. UI Components

### 6.1 Telegram Configuration Dialog

**File:** `apps/admin/components/telegram/telegram-config-dialog.tsx`

**Features:**

- Bot Token input (with visibility toggle)
- Bot Username display (auto-fetched via `getMe`)
- Webhook Secret Token input
- Webhook URL display (auto-generated with tenant_id parameter, copyable)
- Connection test button (calls `getMe` API)
- "Set Webhook" button (calls `setWebhook` API)
- Save/Cancel buttons

### 6.2 Telegram Conversation Panel

**File:** `apps/admin/components/telegram/telegram-conversation-panel.tsx`

**Features:**

- Display Telegram username and name
- Show message history
- Send message interface
- Typing indicator
- Message delivery status
- Agent assignment controls

### 6.3 Telegram Settings Page

**File:** `apps/admin/app/(manager)/manager-telegram-settings/page.tsx`

**Sections:**

1. **Connection Status** — Bot info, health indicator, last sync
2. **Bot Configuration** — Bot token, username, webhook URL
3. **Auth Settings** — Guest tickets, session timeout, greetings
4. **Rate Limits** — Messages per minute/hour/day
5. **Setup Instructions** — Step-by-step @BotFather guide

---

## 7. Integration Points

### 7.1 Unified Message Processing Flow

```
Telegram Message Received
       ↓
Webhook Handler (POST /telegram-webhook)
       ↓
Secret Token Verification
       ↓
Contact Resolution (telegram_contacts)
       ↓
Session Management (chat_sessions)
       ↓
Store Message (chat_messages)
       ↓
AI Chat RAG (/functions/v1/ai-chat-rag)
       ↓
Send Response (Telegram Bot API)
       ↓
Store Bot Response (chat_messages)
       ↓
Ticket Creation (if suggested)
```

### 7.2 Shared Services

| Service            | Purpose                      | Reused From                   |
| ------------------ | ---------------------------- | ----------------------------- |
| `ai-chat-rag`      | AI response generation       | Existing                      |
| Contact Resolution | Find/create Telegram contact | New RPC function              |
| Session Management | Unified sessions             | Existing pattern              |
| Ticket Creation    | Create support tickets       | Existing                      |
| Rate Limiting      | Prevent abuse                | In-memory (Messenger pattern) |

---

## 8. Implementation Steps

### Phase 1: Database Setup (0.5 day)

**Tasks:**

1. Create `create_telegram_tables_and_rpcs.sql` migration template
2. Include all tables, indexes, template RPCs, and public wrappers
3. Verify SQL syntax against Messenger template

**✅ Completion Checklist:**

- [ ] Migration template created
- [ ] `telegram_contacts` table with indexes
- [ ] `processed_telegram_messages` table
- [ ] `telegram_message_queue` table
- [ ] `telegram_contact_id` columns on `chat_sessions` + `tickets`
- [ ] All template RPC functions
- [ ] All public wrapper functions

---

### Phase 2: Telegram Provider (1 day)

<!-- AI: COPY from messenger-providers/, adapt for Telegram Bot API -->

**Tasks:**

1. Create `_shared/telegram-providers/` directory
2. Implement `types.ts` with all interfaces
3. Implement `telegram-bot.ts` provider class
   - Constructor with bot token
   - `sendTextMessage()` → `POST /sendMessage`
   - `sendReplyKeyboard()` → `POST /sendMessage` with reply_markup
   - `sendInlineKeyboard()` → `POST /sendMessage` with inline_keyboard
   - `sendAction()` → `POST /sendChatAction`
   - `parseWebhookPayload()` → parse Update object
   - `verifyWebhookSecret()` → compare header
   - `getBotInfo()` → `GET /getMe`
   - `checkHealth()` → `GET /getMe`
4. Implement `factory.ts` provider factory
5. Implement `mod.ts` exports

**✅ Completion Checklist:**

- [ ] All 4 files created in `_shared/telegram-providers/`
- [ ] `types.ts` compiles without errors
- [ ] `telegram-bot.ts` implements `TelegramProvider` interface
- [ ] Webhook parsing handles Update object structure
- [ ] Secret token verification works
- [ ] `mod.ts` exports all necessary items

---

### Phase 3: Telegram Webhook (1 day)

<!-- AI: COPY from messenger-webhook/, adapt for Telegram Update structure -->

**Tasks:**

1. Create `telegram-webhook/index.ts`
2. Implement POST handler (no GET verification needed)
3. Add secret token validation
4. Add message event handling
5. Add `/start` command handling (greeting)
6. Add callback_query handling (inline keyboard responses)
7. Integrate with AI chat RAG
8. Add error handling and logging

**Testing:**

```bash
# Test locally
supabase functions serve telegram-webhook

# Send test update
curl -X POST http://localhost:54321/functions/v1/telegram-webhook \
  -H "Content-Type: application/json" \
  -H "X-Telegram-Bot-Api-Secret-Token: YOUR_SECRET" \
  -d '{"update_id":1,"message":{"message_id":1,"from":{"id":123,"first_name":"Test"},"chat":{"id":123,"type":"private"},"date":1704067200,"text":"Hello"}}'
```

**✅ Completion Checklist:**

- [ ] POST handler processes messages
- [ ] Secret token verification works
- [ ] `/start` command sends greeting
- [ ] AI response generated and sent
- [ ] Contact resolution working
- [ ] Deduplication prevents reprocessing

---

### Phase 4: Telegram Send Function (0.5 day)

<!-- AI: COPY from messenger-send/, minimal changes -->

**Tasks:**

1. Create `telegram-send/index.ts`
2. Implement text message sending
3. Implement reply keyboard sending
4. Implement inline keyboard sending
5. Add message logging to database

**✅ Completion Checklist:**

- [ ] Text messages send successfully
- [ ] Keyboard messages work
- [ ] Messages logged to database
- [ ] Error responses are proper JSON

---

### Phase 5: Admin UI (1.5 days)

**Tasks:**

1. Create `telegram-config-dialog.tsx`
2. Create `telegram-conversation-panel.tsx`
3. Create `components/telegram/index.ts` (barrel export)
4. Create `manager-telegram-settings/page.tsx`
5. Create `manager-telegram-settings/layout.tsx`
6. Create API routes:
   - `/api/telegram/config/route.ts` (GET/PUT — fetch and update config)
   - `/api/telegram/send/route.ts` (POST — proxy to telegram-send edge function)
   - `/api/telegram/status/route.ts` (GET — bot health check via getMe)

---

### Phase 6: Testing & Validation (0.5 day)

**Tasks:**

1. Create test bot via @BotFather
2. Set webhook URL
3. Test end-to-end message flow
4. Test agent reply from admin
5. Test configuration UI

---

## 9. Telegram vs Messenger vs Instagram: Key Differences

| Aspect               | Messenger                      | Instagram                 | Telegram                       |
| -------------------- | ------------------------------ | ------------------------- | ------------------------------ |
| **User ID**          | PSID                           | IGSID                     | chat_id (integer)              |
| **Auth**             | Page Access Token + App Secret | Same as Messenger         | Bot Token only                 |
| **Webhook Verify**   | GET challenge + HMAC-SHA256    | Same as Messenger         | Secret token header only       |
| **Messaging Window** | 24h (7d with HUMAN_AGENT)      | 24h (7d with human_agent) | None                           |
| **API Base**         | `graph.facebook.com/v18.0`     | Same                      | `api.telegram.org/bot<token>/` |
| **Message Limit**    | 2000 chars                     | 1000 chars                | 4096 chars                     |
| **Templates**        | Button, Generic, Receipt       | Generic, Ice Breakers     | Inline/Reply Keyboards         |
| **Typing**           | `sender_actions` API           | Same                      | `sendChatAction`               |
| **Bot Commands**     | Postbacks/Persistent Menu      | Postbacks                 | Native `/command` support      |

---

## 10. Configuration Example

### 10.1 Messaging Channel Record

```json
{
  "channel_type": "telegram",
  "provider_type": "telegram_bot",
  "is_enabled": true,
  "config": {
    "bot_token": "123456789:ABCdefGHIjklMNOpqrsTUVwxyz",
    "bot_username": "@hsa_support_bot",
    "webhook_secret": "my_telegram_secret_token_2026"
  },
  "auth_settings": {
    "session_timeout_minutes": 30,
    "allow_guest_tickets": true,
    "require_name_for_guest": true,
    "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك عبر Telegram؟",
    "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي على Telegram. 🤖"
  }
}
```

### 10.2 Webhook Setup

**Webhook URL (with tenant ID):**

```
https://your-project.supabase.co/functions/v1/telegram-webhook?tenant_id=<TENANT_UUID>
```

**Set Webhook Command:**

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://your-project.supabase.co/functions/v1/telegram-webhook%3Ftenant_id%3D<TENANT_UUID>&secret_token=my_telegram_secret_token_2026"
```

**Verify Webhook:**

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

> [!TIP]
> The `tenant_id` is URL-encoded in the webhook URL (`%3F` = `?`, `%3D` = `=`).
> Telegram will include this parameter with every webhook POST.

### 10.3 Reusable Code Patterns from Messenger

| Pattern                   | Messenger Code                    | Telegram Adaptation                      |
| ------------------------- | --------------------------------- | ---------------------------------------- |
| **Rate Limiting**         | In-memory map with sliding window | ✅ Same logic                            |
| **Message Deduplication** | RPC function pattern              | ✅ Same pattern, update_id key           |
| **Contact Resolution**    | `resolve_messenger_contact()`     | ✅ Clone to `resolve_telegram_contact()` |
| **Session Management**    | `create_messenger_session()`      | ✅ Clone to `create_telegram_session()`  |
| **AI Chat Integration**   | fetch() to ai-chat-rag            | ✅ Identical integration                 |
| **Fallback Messages**     | Arabic/English error messages     | ✅ Same messages                         |
| **Sanitization**          | HTML/script tag removal           | ⚠️ Adjust max length to 4096 chars       |
| **Message Storage**       | chat_messages insert              | ✅ Same schema, telegram channel         |

**Code Reuse Estimate: ~75%**

---

## 11. Advantages

### 11.1 Business Benefits

| Benefit                  | Impact                                    |
| ------------------------ | ----------------------------------------- |
| **Telegram Reach**       | Access 900M+ monthly active users         |
| **No Time Restrictions** | Message customers anytime (no 24h window) |
| **Privacy Focused**      | Appeals to privacy-conscious customers    |
| **Bot Ecosystem**        | Native bot command support                |
| **Simple Setup**         | Just a bot token — no app review process  |

### 11.2 Technical Benefits

| Benefit                       | Description                      |
| ----------------------------- | -------------------------------- |
| **Simplest Auth**             | Single bot token, no OAuth       |
| **No Verification Challenge** | Secret header only, no GET flow  |
| **Higher Limits**             | 4096 chars vs 2000 (Messenger)   |
| **Code Reuse**                | 75% of Messenger patterns reused |
| **Multi-Tenant Ready**        | Each tenant configures own bot   |

---

## 12. Verification Plan

### 12.1 Database Tests

```bash
# Verify migration template syntax
psql -f create_telegram_tables_and_rpcs.sql

# Test contact resolution
psql -c "SELECT * FROM resolve_telegram_contact('tenant-id', '123456789', 'ahmed_ali', 'Ahmed', 'Ali');"

# Verify deduplication
psql -c "SELECT check_telegram_processed('tenant-id', 'update-123');"
psql -c "SELECT mark_telegram_processed('tenant-id', 'update-123', 'contact-id');"
psql -c "SELECT check_telegram_processed('tenant-id', 'update-123');"  -- Should return true
```

### 12.2 Edge Function Tests

```bash
# Deploy
supabase functions deploy telegram-webhook
supabase functions deploy telegram-send

# Monitor
supabase functions logs telegram-webhook --follow
```

### 12.3 Integration Test Checklist

- [ ] Secret token verification succeeds with correct token
- [ ] Secret token verification fails with incorrect token
- [ ] Incoming message creates contact
- [ ] Incoming message creates session
- [ ] AI generates appropriate response
- [ ] Response sent successfully to Telegram
- [ ] Duplicate message (same update_id) ignored
- [ ] Rate limiting works after threshold
- [ ] `/start` command sends greeting
- [ ] Agent can send message through admin UI
- [ ] Configuration dialog saves settings
- [ ] Health check returns accurate bot status

### 12.4 Manual Testing Steps

1. **Bot Setup** — Create bot via @BotFather, get token
2. **Set Webhook** — Call setWebhook API
3. **Configure** — Enter bot token in admin settings page
4. **Test DM** — Send message to bot on Telegram
5. **Verify AI** — Check AI response received
6. **Agent Reply** — Send reply from admin panel
7. **Verify Delivery** — Check message received on Telegram

---

## 13. Rollback Plan

If issues arise during implementation:

1. **Disable Integration**

   ```sql
   UPDATE tenant_schema.messaging_channels
   SET is_enabled = false
   WHERE channel_type = 'telegram';
   ```

2. **Delete Webhook**

   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/deleteWebhook"
   ```

3. **Remove Edge Functions**
   ```bash
   # Functions can be disabled without deletion
   # Simply stop processing events by disabling channel
   ```

---

## 14. Timeline Estimate

| Phase                 | Duration   | Dependencies  |
| --------------------- | ---------- | ------------- |
| Database Setup        | 0.5 day    | None          |
| Telegram Provider     | 1 day      | Database      |
| Webhook Handler       | 1 day      | Provider      |
| Send Function         | 0.5 day    | Provider      |
| Admin UI + API Routes | 1.5 days   | Send Function |
| Testing & Validation  | 0.5 day    | All above     |
| **Total**             | **5 days** | Sequential    |

---

## 15. Related Documentation

- [Multi-Platform Messaging Guide](./01_Multi_Platform_Messaging.md)
- [Messenger Implementation](./The%20implemented%20fetures%20docs/messenger_implementation_plan.md.md)
- [Instagram Implementation](./Instagram_implementation_plan.md)
- [RPC Functions Reference](./00_social_media_rpc_functions_reference.md)
- [Template Tables Reference](./00_default_schema_template_tables_reference.md)
- [Telegram Bot API Documentation](https://core.telegram.org/bots/api)

---

## 16. Next Steps

After Telegram integration is complete:

1. **TikTok Integration** (next priority)
2. **Facebook Comments**
3. **Unified Inbox UI** (cross-platform view)
4. **Mass Messaging** (broadcast feature)

---

**Document Version:** 1.0  
**Last Updated:** February 10, 2026  
**Status:** Ready for Implementation
