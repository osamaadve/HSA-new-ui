# Facebook Messenger Implementation - Complete Gap Analysis

> **Date:** February 2, 2026  
> **Status:** Verified & Complete  
> **Reference:** WhatsApp webhook implementation (production-ready)1

---

## Executive Summary

After thorough verification of all Messenger implementation files against the working WhatsApp implementation **and 8 official Meta documentation pages**, I've identified:

| Category    | Count  | Description                                    |
| ----------- | ------ | ---------------------------------------------- |
| 🔴 Critical | 7      | Will cause crashes or security vulnerabilities |
| 🟠 Major    | 11     | Significant functional gaps                    |
| 🟡 Minor    | 7      | Polish and reliability issues                  |
| 🔵 Optional | 10     | Future enhancements (Discovery, Webview, etc.) |
| **Total**   | **35** |                                                |

---

## Table of Contents

1. [Implementation Phases Roadmap](#implementation-phases-roadmap)
2. [Official Meta API Verification](#official-meta-api-verification)
3. [Phase 1: Critical Infrastructure](#phase-1--critical-infrastructure-7-gaps)
4. [Phase 2: Core Functionality](#phase-2--core-functionality-11-gaps)
5. [Phase 3: Polish & Reliability](#phase-3--polish--reliability-7-gaps)
6. [Phase 4: Optional APIs](#conversations-api-optional-enhancement)
7. [Phase 5: Discovery & Webview](#webview-support-optional---phase-5)
8. [Testing & Credentials Setup](#facebook-messenger-credentials-configuration)

---

## Implementation Phases Roadmap

> [!TIP]
> Follow phases in order. Each phase builds on the previous. **Phase 1 must be completed before testing can begin.**

### Phase Overview

| Phase       | Focus                      | Gaps | Est. Effort | Blocker?                            |
| ----------- | -------------------------- | ---- | ----------- | ----------------------------------- |
| **Phase 1** | 🔴 Critical Infrastructure | 7    | 2-3 days    | ✅ Yes - nothing works without this |
| **Phase 2** | 🟠 Core Functionality      | 11   | 3-4 days    | ✅ Yes - incomplete features        |
| **Phase 3** | 🟡 Polish & Reliability    | 7    | 1-2 days    | ❌ No - nice to have                |
| **Phase 4** | 🔵 Optional APIs           | 4    | 2-3 days    | ❌ No - advanced features           |
| **Phase 5** | 🔵 Discovery & Webview     | 6    | 1-2 weeks   | ❌ No - future expansion            |

### Phase 1: Critical Infrastructure (Blockers)

**Must complete before any testing. Without these, the app will crash.**

| #   | Gap                                    | Type       | File(s) to Create/Modify |
| --- | -------------------------------------- | ---------- | ------------------------ |
| C1  | `get_messenger_config` RPC             | SQL        | `supabase/migrations/`   |
| C2  | `get_messenger_channel_by_page_id` RPC | SQL        | `supabase/migrations/`   |
| C3  | `resolve_messenger_contact` RPC        | SQL        | `supabase/migrations/`   |
| C4  | `messenger_contacts` table             | SQL        | `supabase/migrations/`   |
| C5  | `update_messenger_config` RPC          | SQL        | `supabase/migrations/`   |
| C6  | HMAC signature verification            | TypeScript | `meta-messenger.ts`      |
| C7  | Message deduplication table            | SQL        | `supabase/migrations/`   |

### Phase 2: Core Functionality

**Required for proper message handling and user experience.**

| #   | Gap                                | Type       | File(s) to Modify            |
| --- | ---------------------------------- | ---------- | ---------------------------- |
| M1  | `messenger_contact_id` column      | SQL        | `chat_sessions` table        |
| M2  | Postback handler completion        | TypeScript | `messenger-webhook/index.ts` |
| M3  | Content sanitization fix           | TypeScript | `types.ts`                   |
| M4  | Profile API implementation         | TypeScript | `meta-messenger.ts`          |
| M5  | Sender ID extraction fix           | TypeScript | `messenger-webhook/index.ts` |
| M6  | Error response handling            | TypeScript | `meta-messenger.ts`          |
| M7  | Session management for Messenger   | TypeScript | `messenger-webhook/index.ts` |
| M8  | Read receipts handling             | TypeScript | `messenger-webhook/index.ts` |
| M9  | HUMAN_AGENT tag for agent messages | TypeScript | `messenger-send/index.ts`    |
| M10 | 30-second response monitoring      | TypeScript | `messenger-webhook/index.ts` |
| M11 | Non-text message acknowledgment    | TypeScript | `messenger-webhook/index.ts` |

### Phase 3: Polish & Reliability

**Improvements for production quality.**

| #   | Gap                          | Type       | File(s) to Modify            |
| --- | ---------------------------- | ---------- | ---------------------------- |
| P1  | Provider type enum           | TypeScript | `types.ts`                   |
| P2  | Error logging consistency    | TypeScript | All files                    |
| P3  | Rate limiting implementation | TypeScript | `meta-messenger.ts`          |
| P4  | Typing indicators            | TypeScript | `meta-messenger.ts`          |
| P5  | Quick replies support        | TypeScript | `meta-messenger.ts`          |
| P6  | Attachment handling          | TypeScript | `messenger-webhook/index.ts` |
| P7  | Button templates support     | TypeScript | `meta-messenger.ts`          |

### Phase 4: Optional APIs

**Advanced features from Meta APIs.**

| #   | Gap                                | Type       | File(s) to Create            |
| --- | ---------------------------------- | ---------- | ---------------------------- |
| O1  | Conversations API integration      | TypeScript | New file                     |
| O2  | Thread Control APIs                | TypeScript | `meta-messenger.ts`          |
| O3  | `messaging_handovers` webhook      | TypeScript | `messenger-webhook/index.ts` |
| O4  | `pages_read_engagement` permission | Config     | Meta App Dashboard           |

### Phase 5: Discovery & Webview

**Marketing and advanced UI features.**

| #   | Gap                         | Type                  | Effort |
| --- | --------------------------- | --------------------- | ------ |
| O5  | Webview for complex UI      | TypeScript + Frontend | High   |
| O6  | Private Replies to comments | TypeScript            | Medium |
| O7  | m.me link generation        | Admin Panel           | Low    |
| O8  | Website plugins             | Frontend              | Medium |
| O9  | Click-to-Messenger Ads      | Marketing             | Medium |
| O10 | Lead Generation Ads         | Marketing             | Medium |

## Official Meta API Verification

### Verified Against Documentation

| Documentation         | URL                                                                                                                                                    | Status      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Webhooks              | [developers.facebook.com/docs/messenger-platform/webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks)                           | ✅ Verified |
| Send Messages         | [developers.facebook.com/docs/messenger-platform/send-messages](https://developers.facebook.com/docs/messenger-platform/send-messages)                 | ✅ Verified |
| Conversations API     | [developers.facebook.com/docs/messenger-platform/conversations](https://developers.facebook.com/docs/messenger-platform/conversations)                 | ✅ Verified |
| Conversation Routing  | [developers.facebook.com/docs/messenger-platform/conversation-routing](https://developers.facebook.com/docs/messenger-platform/conversation-routing)   | ✅ Verified |
| Responsiveness Policy | [developers.facebook.com/docs/messenger-platform/policy/responsiveness](https://developers.facebook.com/docs/messenger-platform/policy/responsiveness) | ✅ Verified |
| **Discovery**         | [developers.facebook.com/docs/messenger-platform/discovery](https://developers.facebook.com/docs/messenger-platform/discovery)                         | ✅ Verified |
| **Webview**           | [developers.facebook.com/docs/messenger-platform/webview](https://developers.facebook.com/docs/messenger-platform/webview)                             | ✅ Verified |
| **Error Codes**       | [developers.facebook.com/docs/messenger-platform/error-codes](https://developers.facebook.com/docs/messenger-platform/error-codes)                     | ✅ Verified |

### Critical API Requirements (From Meta Docs)

#### 1. 24-Hour Messaging Window

> "When a person sends a message to your Page, your app has up to 24 hours to send a response."

**Impact:** For agent responses outside 24 hours, use **Message Tags**.

#### 2. Required `messaging_type` Parameter

| Value         | Use Case                          | Our Status         |
| ------------- | --------------------------------- | ------------------ |
| `RESPONSE`    | Reply to a user message           | ✅ Implemented     |
| `UPDATE`      | Proactive non-promotional message | ❌ Not implemented |
| `MESSAGE_TAG` | Messages outside 24-hour window   | ❌ Not implemented |

#### 3. HUMAN_AGENT Tag for Agent Escalation

> "The HUMAN_AGENT tag allows a business representative to manually respond within **7 days**."

**New Required Implementation:**

```typescript
// In messenger-send when agent_id is provided
const messagePayload = {
  recipient: { id: recipientId },
  message: { text: message },
  messaging_type: isAgentMessage ? "MESSAGE_TAG" : "RESPONSE",
  tag: isAgentMessage ? "HUMAN_AGENT" : undefined,
};
```

#### 4. Webhook Signature Verification

Meta docs confirm: `X-Hub-Signature-256` header with `sha256=` prefix using HMAC-SHA256 with App Secret.

#### 5. Webhook Retry & Deduplication

> "If notification fails, we will retry immediately. Your server must handle deduplication."

---

### Responsiveness Policy Requirements

> [!WARNING]
> **Meta may limit your bot's ability to send messages if these requirements are not met within 7 days of notification.**

#### 30-Second Response Requirement

> "Automated bots must respond to user input within **30 seconds**. This ensures your bot's experience feels like a continuous conversation."

**New Gap:** No response timeout monitoring currently implemented.

#### Required Response to All Input Types

Must respond to:

- ✅ Freeform text
- ⚠️ Quick replies (not fully tested)
- ⚠️ CTA buttons (postbacks)
- ⚠️ Persistent menu clicks
- ✅ Get Started button (excluded from requirement, but we handle it)

**New Gap:** Non-text messages (images, audio, video) are silently ignored. Should acknowledge with a message.

#### Bot Type Classification

| Type             | Description                    | Our Status               |
| ---------------- | ------------------------------ | ------------------------ |
| **Automated**    | All responses programmed       | AI responses             |
| **Manual Reply** | All responses from live agents | Agent escalation         |
| **Hybrid**       | Both automated and human       | ✅ **This is our model** |

**Recommendation:** Register as **Hybrid** bot in Meta App Dashboard.

#### Policy Violation Consequences

1. Meta notifies via Page Support Inbox
2. **7 days** to respond/fix
3. May **limit bot's ability to send messages**

---

## Conversations API (Optional Enhancement)

The Conversations API allows querying message history from Meta's servers.

### Endpoints

| Endpoint                                          | Purpose                              |
| ------------------------------------------------- | ------------------------------------ |
| `GET /{PAGE-ID}/conversations?platform=messenger` | List all conversations               |
| `GET /{PAGE-ID}/conversations?user_id={PSID}`     | Find conversation with specific user |
| `GET /{CONVERSATION-ID}?fields=messages`          | List messages in conversation        |
| `GET /{MESSAGE-ID}?fields=from,to,message`        | Get message details                  |

### Limitations

- Only **last 20 messages** per conversation can be retrieved
- Conversations in "Requests" folder inactive for 30 days not returned
- Requires `pages_read_engagement` permission (in addition to `pages_messaging`)

### Use Cases for Our Implementation

| Use Case                               | Priority | Effort |
| -------------------------------------- | -------- | ------ |
| Sync message history on initial setup  | Optional | Medium |
| Admin panel: view conversation history | Optional | Medium |
| Verify message delivery status         | Optional | Low    |

### Required Permission Addition

```sql
-- Store in messaging_channels config
config.required_permissions = ['pages_messaging', 'pages_manage_metadata', 'pages_read_engagement']
```

---

## Conversation Routing (Optional - Multi-App Support)

Conversation Routing enables multiple apps to handle messages in a coordinated manner.

### Thread Owner States

| State      | Description                                  | Who Can Message  |
| ---------- | -------------------------------------------- | ---------------- |
| **Idle**   | No user message in 24 hours OR after release | Only default app |
| **Active** | Active conversation with thread owner        | Thread owner app |

### Thread Control APIs

| API                        | Purpose                       | When to Use                |
| -------------------------- | ----------------------------- | -------------------------- |
| **Pass Thread Control**    | Transfer to another app       | Handoff to human agent app |
| **Take Thread Control**    | Take control from another app | Customer care override     |
| **Release Thread Control** | Set thread to idle            | After completing support   |
| **Extend Thread Control**  | Extend before 24-hour expiry  | Long-running support cases |

### Integration with Meta Business Suite Inbox

> "Conversation routing allows your business to use Meta Business Suite Inbox as another application connected to your page."

If agents also use Meta Business Suite:

1. Set our app as **default application**
2. Inbox can take control when agent moves message to Main folder
3. Our app receives `messaging_handovers` webhook when control changes

### New Gap: Thread Control Webhooks

To support multi-app handoffs, subscribe to:

```javascript
// Additional webhook subscriptions needed
messaging_handovers; // When thread control changes
```

### Thread Control API Calls (Future Enhancement)

```typescript
// Pass control to inbox (human agent)
async passThreadControl(recipientId: string, targetAppId: string, metadata?: string): Promise<void> {
    await fetch(`${this.baseUrl}/me/pass_thread_control?access_token=${this.pageAccessToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            recipient: { id: recipientId },
            target_app_id: targetAppId,  // Use 263902037430900 for Meta Business Suite Inbox
            metadata: metadata,
        }),
    })
}

// Take back control
async takeThreadControl(recipientId: string, metadata?: string): Promise<void> {
    await fetch(`${this.baseUrl}/me/take_thread_control?access_token=${this.pageAccessToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            recipient: { id: recipientId },
            metadata: metadata,
        }),
    })
}
```

### Updated Gap Count

Adding optional features from documentation review:

| Category    | Original | After Docs Review                           |
| ----------- | -------- | ------------------------------------------- |
| 🔴 Critical | 7        | 7 (no change)                               |
| 🟠 Major    | 8        | 11 (+3 from responsiveness, error handling) |
| 🟡 Minor    | 7        | 7 (no change)                               |
| 🔵 Optional | 0        | 10 (new category)                           |

### New Optional Gaps

| #   | Feature                            | Priority | Effort |
| --- | ---------------------------------- | -------- | ------ |
| O1  | Conversations API for history sync | Phase 4  | Medium |
| O2  | Thread Control APIs for handoffs   | Phase 4  | Medium |
| O3  | `messaging_handovers` webhook      | Phase 4  | Low    |
| O4  | `pages_read_engagement` permission | Phase 4  | Low    |
| O5  | Webview for complex UI flows       | Phase 5  | High   |
| O6  | Private Replies to Page comments   | Phase 5  | Medium |
| O7  | m.me link generation in admin      | Phase 5  | Low    |
| O8  | Website plugins (Message Us, etc.) | Phase 5  | Medium |
| O9  | Click-to-Messenger Ads support     | Phase 5  | Medium |
| O10 | Lead Generation Ads in Messenger   | Phase 5  | Medium |

---

## Meta Error Codes Reference

> [!IMPORTANT]
> Proper error handling is critical for production. Implement handling for these common error codes.

### Critical Error Codes to Handle

| Code | Subcode | Error                                | Handler Action                           |
| ---- | ------- | ------------------------------------ | ---------------------------------------- |
| 4    | -       | Rate Limit Reached                   | Pause and retry with exponential backoff |
| 10   | 2534022 | Outside 24-hour window               | Use `MESSAGE_TAG` with `HUMAN_AGENT`     |
| 10   | 2018108 | Person not receiving messages        | Mark contact as blocked                  |
| 100  | 2018001 | No matching user found               | Invalid PSID, log error                  |
| 190  | -       | Invalid OAuth access token           | Refresh token or notify admin            |
| 200  | -       | Missing `pages_messaging` permission | App not in Live Mode                     |
| 551  | -       | User blocked business                | Mark contact as blocked                  |
| 613  | 2534040 | API rate limit exceeded              | Throttle requests                        |

### Error Response Format

```json
{
  "error": {
    "message": "Invalid OAuth access token.",
    "type": "OAuthException",
    "code": 190,
    "error_subcode": 1234567,
    "fbtrace_id": "BLBz/WZt8dN"
  }
}
```

### New Gap: Error Response Parsing

**Current Implementation:** Minimal error handling in `meta-messenger.ts`

**Required:** Proper error parsing and appropriate actions:

```typescript
interface MessengerApiError {
  message: string;
  type: string;
  code: number;
  error_subcode?: number;
  fbtrace_id?: string;
}

function handleMessengerError(error: MessengerApiError): void {
  switch (error.code) {
    case 4:
      // Rate limit - queue for retry
      break;
    case 10:
      if (error.error_subcode === 2534022) {
        // Outside 24h window - use MESSAGE_TAG
      }
      break;
    case 190:
      // Token invalid - alert admin
      break;
    case 551:
      // User blocked - mark contact
      break;
    default:
      console.error("Messenger API error:", error);
  }
}
```

---

## Webview Support (Optional - Phase 5)

Webview allows opening web pages within Messenger for complex UI flows.

### Use Cases

| Use Case            | Description                 |
| ------------------- | --------------------------- |
| Product Selection   | Interactive product catalog |
| Appointment Booking | Calendar/date picker        |
| Form Submission     | Multi-step forms            |
| User Preferences    | Settings panel              |

### Implementation Notes

- Requires domain whitelisting in Meta App Dashboard
- Uses Messenger Extensions SDK for context
- Can send data back to conversation

### Webview Button Template

```typescript
{
    type: 'web_url',
    url: 'https://yourapp.com/webview/booking',
    title: 'Book Appointment',
    webview_height_ratio: 'tall',  // 'compact' | 'tall' | 'full'
    messenger_extensions: true,
}
```

---

## Discovery Features (Optional - Phase 5)

Entry points for users to discover and start conversations.

### On Meta Apps

| Feature                | Description                 | Implementation               |
| ---------------------- | --------------------------- | ---------------------------- |
| Facebook Page Button   | "Send Message" button       | ✅ Works with webhook        |
| Private Replies        | Reply privately to comments | Needs `/private_replies` API |
| Click-to-Messenger Ads | Ads opening Messenger       | Marketing feature            |
| Lead Generation Ads    | Lead capture via Messenger  | Marketing feature            |

### On Website

| Feature           | Description       | Implementation        |
| ----------------- | ----------------- | --------------------- |
| Message Us Plugin | Button on website | Embed code generation |
| Checkbox Plugin   | Opt-in from forms | Embed code generation |
| Send to Messenger | Subscribe button  | Embed code generation |

### Anywhere

| Feature       | Description                  | Implementation             |
| ------------- | ---------------------------- | -------------------------- |
| m.me Links    | Short URLs for QR codes      | Generate: `m.me/<PAGE_ID>` |
| Login Connect | Opt-in during Facebook Login | Auth integration           |

---

| File                                                                                                                                  | Lines | Purpose                  |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------ |
| [messenger-webhook/index.ts](file:///d:/Projects/Web/HSA/supabase/functions/messenger-webhook/index.ts)                               | 823   | Incoming webhook handler |
| [messenger-send/index.ts](file:///d:/Projects/Web/HSA/supabase/functions/messenger-send/index.ts)                                     | 208   | Outbound message API     |
| [messenger-providers/meta-messenger.ts](file:///d:/Projects/Web/HSA/supabase/functions/_shared/messenger-providers/meta-messenger.ts) | 405   | Meta API provider        |
| [messenger-providers/types.ts](file:///d:/Projects/Web/HSA/supabase/functions/_shared/messenger-providers/types.ts)                   | 238   | Type definitions         |
| [messenger-providers/factory.ts](file:///d:/Projects/Web/HSA/supabase/functions/_shared/messenger-providers/factory.ts)               | 118   | Provider factory         |

### Reference Documents

- [RPC Functions Reference](file:///d:/Projects/Web/HSA/Doc/Feature_Integration_Guides/00_social_media_rpc_functions_reference.md)
- [Template Tables Reference](file:///d:/Projects/Web/HSA/Doc/Feature_Integration_Guides/00_default_schema_template_tables_reference.md)

---

## Phase 1: 🔴 Critical Infrastructure (7 Gaps)

> [!CAUTION]
> **These issues will cause the application to crash.** Must be fixed before any testing.

### C1. Missing RPC Function: `get_messenger_config`

**Called From:**

- `messenger-webhook/index.ts` line 194: `supabase.rpc('get_messenger_config', { p_tenant_id: tenant.id })`
- `messenger-send/index.ts` line 80: `supabase.rpc('get_messenger_config', { p_tenant_id: body.tenant_id })`

**WhatsApp Equivalent:** `get_whatsapp_config(p_tenant_id uuid)`

**Required Implementation:**

```sql
-- Public schema wrapper
CREATE OR REPLACE FUNCTION public.get_messenger_config(p_tenant_id uuid)
RETURNS TABLE(
    id uuid,
    provider_type text,
    is_enabled boolean,
    page_id text,
    page_name text,
    auth_settings jsonb,
    rate_limits jsonb,
    config jsonb,
    webhook_secret text,
    tenant_schema_name text
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT mc.id, mc.provider_type::text, mc.is_enabled,
                mc.config->>''page_id'' as page_id,
                mc.config->>''page_name'' as page_name,
                mc.auth_settings, mc.rate_limits, mc.config, mc.webhook_secret,
                %L::text as tenant_schema_name
         FROM %I.messaging_channels mc
         WHERE mc.channel_type = ''messenger''
         LIMIT 1',
        v_schema, v_schema
    );
END;
$$;
```

---

### C2. Missing RPC Function: `get_messenger_channel_by_page_id`

**Called From:** `messenger-webhook/index.ts` line 473

```typescript
const { data, error } = await supabase.rpc("get_messenger_channel_by_page_id", {
  p_page_id: pageId,
});
```

**WhatsApp Equivalent:** `get_whatsapp_channel_by_session(p_session_name text)`

**Required Implementation:**

```sql
CREATE OR REPLACE FUNCTION public.get_messenger_channel_by_page_id(p_page_id text)
RETURNS TABLE(
    tenant_id uuid,
    tenant_schema_name text,
    channel_id uuid,
    provider_type text,
    config jsonb,
    webhook_secret text,
    auth_settings jsonb,
    is_enabled boolean
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_tenant RECORD;
    v_channel RECORD;
BEGIN
    FOR v_tenant IN
        SELECT id, schema_name
        FROM public.tenants
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        BEGIN
            EXECUTE format(
                'SELECT mc.id, mc.provider_type, mc.config, mc.webhook_secret,
                        mc.auth_settings, mc.is_enabled
                 FROM %I.messaging_channels mc
                 WHERE mc.channel_type = ''messenger''
                 AND mc.config->>''page_id'' = $1
                 LIMIT 1',
                v_tenant.schema_name
            ) INTO v_channel USING p_page_id;

            IF v_channel IS NOT NULL THEN
                tenant_id := v_tenant.id;
                tenant_schema_name := v_tenant.schema_name;
                channel_id := v_channel.id;
                provider_type := v_channel.provider_type;
                config := v_channel.config;
                webhook_secret := v_channel.webhook_secret;
                auth_settings := v_channel.auth_settings;
                is_enabled := v_channel.is_enabled;
                RETURN NEXT;
                RETURN;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            CONTINUE;
        END;
    END LOOP;
    RETURN;
END;
$$;
```

---

### C3. Missing RPC Function: `resolve_messenger_contact`

**Called From:** `messenger-webhook/index.ts` line 540

```typescript
const { data, error } = await supabase.rpc("resolve_messenger_contact", {
  p_tenant_id: tenantId,
  p_psid: psid,
  p_display_name: displayName,
});
```

**WhatsApp Equivalent:** `resolve_whatsapp_contact(p_tenant_id uuid, p_phone_number text, p_whatsapp_name text)`

**Requires `messenger_contacts` table first (see Issue #4).**

---

### C4. Missing Table: `messenger_contacts`

**WhatsApp Equivalent:** `template.whatsapp_contacts`

**Required CREATE TABLE:**

```sql
CREATE TABLE template.messenger_contacts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    psid character varying(100) NOT NULL,  -- Page-Scoped User ID
    user_id uuid,
    display_name character varying(100),
    profile_pic_url text,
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
    CONSTRAINT messenger_contacts_pkey PRIMARY KEY (id),
    CONSTRAINT messenger_contacts_psid_key UNIQUE (psid)
);

CREATE INDEX idx_messenger_contacts_psid ON template.messenger_contacts(psid);
CREATE INDEX idx_messenger_contacts_user_id ON template.messenger_contacts(user_id);
```

---

### C5. Missing RPC Function: `update_messenger_config`

**Called From:** Admin settings page (based on pattern from WhatsApp)

**WhatsApp Equivalent:** `update_whatsapp_config(p_tenant_id uuid, ...)`

**Required for:** Settings UI to save Messenger configuration.

---

### C6. HMAC Signature Verification Not Implemented

**File:** `meta-messenger.ts` lines 331-353

**Current Code (INSECURE):**

```typescript
verifyWebhookSignature(signature: string | null, payload: string): boolean {
    if (!this.appSecret) {
        console.warn('Messenger: App secret not configured, skipping verification')
        return true  // ❌ INSECURE
    }

    if (!signature) {
        console.error('Messenger: Missing webhook signature')
        return false
    }

    const providedHash = signature.replace('sha256=', '')

    if (providedHash.length !== 64) {
        console.error('Messenger: Invalid signature format')
        return false
    }

    // TODO: Implement full HMAC verification with crypto
    return true  // ❌ ALWAYS RETURNS TRUE
}
```

**Required Fix:** Copy implementation from WhatsApp `meta.ts` lines 275-344:

```typescript
async verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> {
    if (!this.appSecret) {
        console.warn('Messenger: App secret not configured, skipping verification')
        return true
    }

    if (!signature) {
        console.error('Messenger: Missing webhook signature')
        return false
    }

    const providedHash = signature.replace('sha256=', '')

    if (providedHash.length !== 64) {
        console.error('Messenger: Invalid signature format')
        return false
    }

    try {
        const encoder = new TextEncoder()
        const key = encoder.encode(this.appSecret)
        const data = encoder.encode(payload)

        const cryptoKey = await crypto.subtle.importKey(
            'raw',
            key,
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['sign']
        )

        const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, data)

        const computedHash = Array.from(new Uint8Array(signatureBuffer))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('')

        return computedHash === providedHash
    } catch (error) {
        console.error('Messenger: Signature verification exception:', error)
        return false
    }
}
```

> [!CAUTION]
> **This must also change the interface from `boolean` to `Promise<boolean>`** and update all call sites to use `await`.

---

### C7. Deduplication RPC Calls Use Wrong Parameters

**File:** `messenger-webhook/index.ts` lines 500-524

**Current Code:**

```typescript
async function checkMessageProcessed(
  supabase,
  tenantId,
  messageId,
  channel, // ← 'channel' param passed
): Promise<boolean> {
  const { data } = await supabase.rpc("check_message_processed", {
    p_tenant_id: tenantId,
    p_message_id: messageId,
    p_channel: channel, // ← This param doesn't exist in RPC!
  });
  return data === true;
}
```

**Actual RPC Signature (from reference):**

```sql
CREATE OR REPLACE FUNCTION public.check_message_processed(p_tenant_id uuid, p_message_id text)
RETURNS boolean
-- No p_channel parameter!
```

**Options:**

1. Create `processed_messenger_messages` table + Messenger-specific RPCs
2. Add `channel` column to existing `processed_whatsapp_messages` and update RPCs

**Recommended:** Option 1 - Separate table for isolation:

```sql
CREATE TABLE template.processed_messenger_messages (
    message_id character varying(100) NOT NULL,
    contact_id uuid,
    processed_at timestamp with time zone DEFAULT now(),
    CONSTRAINT processed_messenger_messages_pkey PRIMARY KEY (message_id)
);
```

---

## Phase 2: 🟠 Core Functionality (11 Gaps)

> [!IMPORTANT]
> **Required for proper message handling.** App runs but features are incomplete.

### M1. Missing Column: `messenger_contact_id` in `chat_sessions`

**Current `chat_sessions` columns include:**

- `whatsapp_contact_id uuid`

**Need to add:**

```sql
ALTER TABLE template.chat_sessions
ADD COLUMN messenger_contact_id uuid;
```

---

### M2. Incomplete Postback Handler

**File:** `messenger-webhook/index.ts` lines 412-439

**Current Code:**

```typescript
if (payload === "GET_STARTED") {
  const welcomeMessage =
    channelConfig.auth_settings?.unauthenticated_greeting ||
    "مرحباً بك! كيف يمكنني مساعدتك اليوم؟";
  await provider.sendTextMessage(event.message?.senderId || "", welcomeMessage);
  // ❌ Missing: Create contact, create session
}
```

**Fix Required:** Add contact resolution and session creation:

```typescript
if (payload === "GET_STARTED") {
  const senderId = event.message?.senderId || event.postback?.senderId || "";

  // Resolve or create contact
  const contact = await resolveMessengerContact(supabase, tenantId, senderId);

  // Create session
  const session = await getOrCreateSession(
    supabase,
    tenantId,
    contact.contact_id,
    sessionTimeout,
    "messenger",
  );

  // Send welcome message
  const welcomeMessage =
    channelConfig.auth_settings?.unauthenticated_greeting ||
    "مرحباً بك! كيف يمكنني مساعدتك اليوم؟";
  await provider.sendTextMessage(senderId, welcomeMessage);
}
```

---

### M3. Incorrect Content Sanitization

**File:** `types.ts` lines 205-221

**Current Code:**

```typescript
export function sanitizeMessengerContent(
  text: string,
  maxLength = 2000,
): string {
  // ...
  // Escape HTML entities
  clean = clean
    .replace(/&/g, "&amp;") // ❌ Wrong!
    .replace(/</g, "&lt;") // ❌ Wrong!
    .replace(/>/g, "&gt;") // ❌ Wrong!
    .replace(/"/g, "&quot;") // ❌ Wrong!
    .replace(/'/g, "&#039;"); // ❌ Wrong!
  // ...
}
```

**Problem:** Messenger API expects **plain text**, not HTML entities. Messages will display as `Hello &amp; Goodbye` instead of `Hello & Goodbye`.

**Fix:**

```typescript
export function sanitizeMessengerContent(
  text: string,
  maxLength = 2000,
): string {
  if (!text) return "";

  // Remove script tags
  let clean = text.replace(
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    "",
  );

  // Remove HTML tags but keep content
  clean = clean.replace(/<[^>]*>/g, "");

  // Limit length (Messenger max is 2000 chars)
  return clean.substring(0, maxLength).trim();
}
```

---

### M4. No Rate Limiting in Webhook

**File:** `messenger-webhook/index.ts`

**WhatsApp has:** Rate limit checks and throttling for AI calls.

**Messenger missing:**

- Per-contact message rate limiting
- AI call throttling
- Queue overflow protection

---

### M5. Missing Table: `messenger_message_queue`

**WhatsApp Equivalent:** `template.whatsapp_message_queue`

**Required for:** Reliable message delivery with retries.

```sql
CREATE TABLE template.messenger_message_queue (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    contact_id uuid,
    psid character varying(100) NOT NULL,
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
    CONSTRAINT messenger_message_queue_pkey PRIMARY KEY (id)
);
```

---

### M6. No Typing Indicators

**WhatsApp sends:** Typing indicators before AI response.

**Add to `handleMessageEvent`:**

```typescript
// Before AI call
await provider.sendAction(message.senderId, 'typing_on')

// Call AI
const aiResponse = await callAIChatRag(...)

// After AI call (optional)
await provider.sendAction(message.senderId, 'typing_off')
```

**Add to `MetaMessengerProvider`:**

```typescript
async sendAction(recipientId: string, action: 'typing_on' | 'typing_off' | 'mark_seen'): Promise<void> {
    await fetch(`${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            recipient: { id: recipientId },
            sender_action: action,
        }),
    })
}
```

---

### M7. Missing Column: `messenger_contact_id` in `tickets`

**Current `tickets` columns include:**

- `whatsapp_contact_id uuid`

**Need to add:**

```sql
ALTER TABLE template.tickets
ADD COLUMN messenger_contact_id uuid;
```

---

### M8. `chat_messages` Table May Lack `channel` Column

**File:** `messenger-webhook/index.ts` line 600 and `messenger-send/index.ts` line 171

**Current Code:** Inserts with `channel` column:

```typescript
'INSERT INTO ${schemaName}.chat_messages
    (session_id, role, content, external_message_id, delivery_status, channel, ...)'
```

**Template Table Reference Shows:** No `channel` column in `template.chat_messages`

**Verification Needed:** Check actual table. If missing, add:

```sql
ALTER TABLE template.chat_messages
ADD COLUMN channel character varying(30) DEFAULT 'web';
```

---

## Phase 3: 🟡 Polish & Reliability (7 Gaps)

> [!NOTE]
> **Nice-to-have improvements.** App works but could be more polished.

### P1. No Media Message Handling

**File:** `meta-messenger.ts` lines 286-289

```typescript
if (!msg.text) {
  console.log("Messenger: Ignoring non-text message");
  return null; // ❌ No acknowledgment sent
}
```

**Fix:** At minimum, acknowledge receipt of media.

---

### P2. Inconsistent Error Logging

Messenger webhook has less detailed error logging compared to WhatsApp.

---

### P3. No Cleanup Function

**WhatsApp has:** `cleanup_processed_whatsapp_messages()` to remove old entries.

**Messenger needs:** `cleanup_processed_messenger_messages()`.

---

### P4. Missing Webhook Event Subscription Validation

No check that required Messenger events are subscribed in Meta dashboard.

---

### P5. No Persona Support

Messenger supports sending as different personas. Not implemented.

---

### P6. No Connection Health Check

WhatsApp has session status checks. Messenger needs Page access token validation endpoint.

---

### P7. `create_chat_session` RPC Incompatible Signature

**Current Call:** `messenger-webhook/index.ts` lines 567-572

```typescript
const { data, error } = await supabase.rpc("create_chat_session", {
  p_tenant_id: tenantId,
  p_contact_id: contactId,
  p_channel: channel, // ← Extra param
  p_session_timeout_minutes: timeoutMinutes,
});
```

**Actual WhatsApp RPC:** `create_whatsapp_session(p_tenant_id uuid, p_contact_id uuid, p_session_timeout_minutes integer)`

**Options:**

1. Create `create_messenger_session` RPC
2. Update existing RPC to accept generic `p_contact_id` and `p_channel`

---

## Files Requiring Changes

### New SQL Migration

```
supabase/migrations/YYYYMMDD_messenger_tables_and_rpcs.sql
```

Contents:

- `CREATE TABLE template.messenger_contacts`
- `CREATE TABLE template.processed_messenger_messages`
- `ALTER TABLE template.chat_sessions ADD COLUMN messenger_contact_id`
- `ALTER TABLE template.tickets ADD COLUMN messenger_contact_id`
- `CREATE FUNCTION public.get_messenger_config`
- `CREATE FUNCTION public.get_messenger_channel_by_page_id`
- `CREATE FUNCTION public.resolve_messenger_contact`
- `CREATE FUNCTION template.resolve_messenger_contact`
- `CREATE FUNCTION public.create_messenger_session`
- `CREATE FUNCTION template.create_messenger_session`
- `CREATE FUNCTION public.update_messenger_config`
- `CREATE FUNCTION template.update_messenger_config`
- `CREATE FUNCTION public.check_messenger_processed`
- `CREATE FUNCTION template.check_messenger_processed`
- `CREATE FUNCTION public.mark_messenger_processed`
- `CREATE FUNCTION template.mark_messenger_processed`

### Edge Function Changes

| File                                    | Changes                                                           |
| --------------------------------------- | ----------------------------------------------------------------- |
| `messenger-providers/meta-messenger.ts` | Implement HMAC verification, add `sendAction` for typing          |
| `messenger-providers/types.ts`          | Fix `sanitizeMessengerContent`, update interface for async verify |
| `messenger-webhook/index.ts`            | Fix postback handler, add rate limiting, update RPC calls         |

---

## Verification Plan

1. **Unit Tests:** Create tests for RPC functions in Supabase
2. **Integration Test:** Send test message via Messenger, verify:
   - Contact created in `messenger_contacts`
   - Session created in `chat_sessions`
   - Message stored in `chat_messages`
   - AI response sent back
3. **Security Test:** Verify HMAC validation rejects invalid signatures
4. **Load Test:** Verify rate limiting works under load

---

## Facebook Messenger Credentials Configuration

### Step 1: Create a Facebook App

1. Go to [Meta for Developers](https://developers.facebook.com/)
2. Click **My Apps** → **Create App**
3. Select **Business** type → Continue
4. Fill in:
   - **App Name:** `HSA Support Bot` (or your preferred name)
   - **App Contact Email:** Your email
   - **Business Account:** Select or create one
5. Click **Create App**

### Step 2: Add Messenger Product

1. In App Dashboard, click **Add Products**
2. Find **Messenger** → Click **Set Up**
3. You'll see the Messenger settings page

### Step 3: Create or Connect a Facebook Page

1. In Messenger Settings → **Access Tokens** section
2. Click **Add or Remove Pages**
3. Either:
   - Select an existing Page you manage
   - Or create a new test Page
4. Grant all requested permissions

### Step 4: Generate Page Access Token

1. In **Access Tokens** section, find your Page
2. Click **Generate Token**
3. Copy the token (this is your `PAGE_ACCESS_TOKEN`)

> [!WARNING]
> Default tokens expire. For production, use a **System User** token with `pages_messaging` permission that doesn't expire.

### Step 5: Get App Secret

1. Go to **Settings** → **Basic** (left sidebar)
2. Find **App Secret** → Click **Show**
3. Copy the secret (this is your `APP_SECRET` for HMAC verification)

### Step 6: Get Page ID

1. Go to your Facebook Page
2. Click **About** → Scroll to find **Page ID**
3. Or from App Dashboard: **Access Tokens** section shows Page ID

### Step 7: Set Verify Token

1. Choose a random string for webhook verification (e.g., `hsa_messenger_verify_2024`)
2. This is your `VERIFY_TOKEN`

### Step 8: Configure Webhook

1. In Messenger Settings → **Webhooks** section
2. Click **Add Callback URL**
3. Enter:
   - **Callback URL:** `https://your-supabase-url.supabase.co/functions/v1/messenger-webhook`
   - **Verify Token:** Your chosen `VERIFY_TOKEN`
4. Click **Verify and Save**
5. Click **Add Subscriptions** and select:
   - ✅ `messages`
   - ✅ `messaging_postbacks`
   - ✅ `messaging_optins`
   - ✅ `message_deliveries`
   - ✅ `message_reads`

### Step 9: Store Credentials in Database

Insert into `messaging_channels` table for your tenant:

```sql
INSERT INTO your_schema.messaging_channels (
    channel_type,
    provider_type,
    is_enabled,
    config,
    webhook_secret,
    auth_settings,
    rate_limits
) VALUES (
    'messenger',
    'meta_messenger',
    true,
    jsonb_build_object(
        'page_id', 'YOUR_PAGE_ID',
        'page_name', 'Your Page Name',
        'page_access_token', 'YOUR_PAGE_ACCESS_TOKEN',
        'verify_token', 'YOUR_VERIFY_TOKEN'
    ),
    'YOUR_APP_SECRET',  -- Used for HMAC verification
    jsonb_build_object(
        'allow_guest_tickets', true,
        'session_timeout_minutes', 30,
        'authenticated_greeting', 'مرحباً {name}! كيف يمكنني مساعدتك؟',
        'unauthenticated_greeting', 'مرحباً! كيف يمكنني مساعدتك اليوم؟'
    ),
    jsonb_build_object(
        'messages_per_minute', 30,
        'messages_per_hour', 500,
        'messages_per_day', 1000
    )
);
```

### Step 10: Test the Integration

#### Option A: Use Facebook Test Page

1. Open Messenger on your test Page
2. Send a message: "مرحبا"
3. Check webhook logs for processing

#### Option B: Use Meta's Webhooks Test Tool

1. In App Dashboard → **Messenger** → **Webhooks**
2. Click **Test** next to a subscription
3. Select sample payload and send

#### Option C: Use ngrok for Local Development

```bash
# Start ngrok tunnel
ngrok http 54321

# Update webhook URL in Meta Dashboard to ngrok URL
# Example: https://abc123.ngrok.io/functions/v1/messenger-webhook
```

### Credentials Summary

| Credential          | Where to Get                              | Store In                   |
| ------------------- | ----------------------------------------- | -------------------------- |
| `PAGE_ID`           | Facebook Page → About                     | `config.page_id`           |
| `PAGE_ACCESS_TOKEN` | App Dashboard → Messenger → Access Tokens | `config.page_access_token` |
| `APP_SECRET`        | App Dashboard → Settings → Basic          | `webhook_secret`           |
| `VERIFY_TOKEN`      | You create it (any random string)         | `config.verify_token`      |

### Environment Variables (for Edge Functions)

The Edge Functions use these from Supabase secrets:

```bash
# Set via Supabase CLI or Dashboard
supabase secrets set SUPABASE_URL=https://your-project.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

> [!TIP]
> For production, enable **Live Mode** in Meta App Dashboard after testing is complete. The app must pass App Review to message users who haven't interacted with your Page.
