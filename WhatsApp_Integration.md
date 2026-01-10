# WhatsApp Integration with Provider Abstraction

## Overview

This plan outlines the integration of **WhatsApp messaging** into the HSA multi-tenant ticketing system with a **provider abstraction layer** that supports:
- **WAHA** (open-source, self-hosted)
- **Official WhatsApp Business API** (Meta Cloud API)
- **Twilio WhatsApp**
- **360dialog, Vonage**, and other providers

This architecture ensures easy provider switching without code changes to the core chat logic.

### Goals
1. Enable customers to interact with the AI chatbot via WhatsApp
2. Reuse existing `ai-chat-rag` logic for message processing
3. Support ticket creation from WhatsApp conversations
4. Maintain multi-tenant isolation
5. Provide admin/manager configuration UI for WhatsApp settings

---

## 📊 Implementation Status

> **Last Updated:** 2026-01-10 03:00

| Phase | Status | Files |
|-------|--------|-------|
| 1. Database | ✅ Complete | 3 migrations |
| 2. Providers | ✅ Complete | 6 TypeScript files |
| 3. Edge Functions | ✅ Complete | 2 functions |
| 4. AI Chat | ✅ Complete | Modified existing |
| 5. Agent UI | ✅ Complete | 2 components + 1 API |
| 6. Admin UI | ✅ Complete | 1 page |
| 7. Testing | ✅ Complete | 1 doc |
| 8. Deployment | ✅ Complete | 3 configs |

### Complete File Inventory (18 files)

**Database (3 files):**
- `supabase/migrations/20260110000001_whatsapp_integration_schema.sql` - Template schema
- `supabase/migrations/20260110000002_whatsapp_tenant_nojomarwa.sql` - Tenant schema
- `supabase/migrations/20260110000003_whatsapp_public_wrappers.sql` - Public RPCs

**Provider Layer (6 files):**
- `supabase/functions/_shared/whatsapp-providers/types.ts` - Interfaces & utilities
- `supabase/functions/_shared/whatsapp-providers/waha.ts` - WAHA provider
- `supabase/functions/_shared/whatsapp-providers/meta.ts` - Meta Cloud API
- `supabase/functions/_shared/whatsapp-providers/twilio.ts` - Twilio API
- `supabase/functions/_shared/whatsapp-providers/factory.ts` - Provider factory
- `supabase/functions/_shared/whatsapp-providers/mod.ts` - Exports

**Edge Functions (2 files):**
- `supabase/functions/whatsapp-webhook/index.ts` - Incoming messages (21KB)
- `supabase/functions/whatsapp-send/index.ts` - Outgoing messages (14KB)

**AI Updates (1 file modified):**
- `supabase/functions/ai-chat-rag/index.ts` - Added channel field & WhatsApp prompts

**Agent UI (3 files):**
- `apps/admin/components/whatsapp/whatsapp-conversation-panel.tsx` - Chat view
- `apps/admin/components/whatsapp/index.ts` - Exports
- `apps/admin/app/api/agent/whatsapp/send/route.ts` - Send API

**Admin UI (1 file):**
- `apps/admin/app/(manager)/manager-whatsapp-settings/page.tsx` - Config (29KB)

**Documentation (1 file):**
- `docs/whatsapp-test-plan.md` - Test specifications

**Deployment (3 files):**
- `services/waha/docker-compose.yml` - WAHA Docker config
- `services/waha/README.md` - Setup guide
- `services/waha/.env.example` - Environment template

### Deployment Checklist

- [ ] Deploy edge functions: `supabase functions deploy`
- [ ] Deploy WAHA Docker: `cd services/waha && docker-compose up -d`
- [ ] Configure webhook URL in WAHA
- [ ] Scan QR code to link WhatsApp
- [ ] Enable WhatsApp via manager settings page
- [ ] Test with real WhatsApp message

---


## ✅ Finalized Decisions (Phase 1 Scope)

### Confirmed for Phase 1

| Feature | Decision | Details |
|---------|----------|---------|
| **Text Messages** | ✅ Included | Core messaging functionality |
| **Agent WhatsApp Replies** | ✅ Included | Agents can reply via WhatsApp from admin panel |
| **Session Timeout** | 30 minutes | Conversation resets after 30 min inactivity |
| **Rate Limits** | Recommended | 30/min, 500/hr, 1000/day per tenant |
| **Message Queue** | Supabase | Use Supabase for message queuing |
| **Data Retention** | 2 years | Keep messages for 2 years (configurable) |
| **WAHA Hosting** | Render | Deploy WAHA Docker on Render |
| **Secrets Management** | Supabase Vault | Store API keys in Supabase Vault |
| **Alerting** | Supabase + Console | Use structured logging, console alerts |
| **Logging** | Supabase Logs | Supabase built-in logging sufficient |

### Deferred to Phase 2

| Feature | Reason |
|---------|--------|
| Media Messages | Images, voice, documents - defer |
| New Customer Registration | Via WhatsApp - defer |
| Business Hours Auto-Reply | Outside hours handling - defer |
| Satisfaction Surveys | Post-resolution surveys - defer |
| Multi-Language | English support - defer |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                       WHATSAPP INTEGRATION ARCHITECTURE                          │
└─────────────────────────────────────────────────────────────────────────────────┘

                              INCOMING MESSAGE FLOW

    ┌──────────────┐     ┌──────────────────┐     ┌─────────────────────────────┐
    │   WhatsApp   │────▶│   WAHA Server    │────▶│   HSA Supabase Edge Fn      │
    │   Customer   │     │   (Docker)       │     │   whatsapp-webhook          │
    └──────────────┘     └──────────────────┘     └───────────────┬─────────────┘
                                                                   │
                         Webhook Event:                            │
                         - phone number                            │
                         - message text                            ▼
                         - session metadata          ┌─────────────────────────────┐
                                                     │  Customer/Tenant Resolver   │
                                                     │  - Lookup by phone number   │
                                                     │  - Match to tenant          │
                                                     └───────────────┬─────────────┘
                                                                     │
                                                                     ▼
                                                     ┌─────────────────────────────┐
                                                     │   ai-chat-rag (existing)    │
                                                     │   - RAG knowledge search    │
                                                     │   - Gemini response         │
                                                     │   - Ticket suggestion       │
                                                     └───────────────┬─────────────┘
                                                                     │
                              OUTGOING MESSAGE FLOW                  │
                                                                     ▼
    ┌──────────────┐     ┌──────────────────┐     ┌─────────────────────────────┐
    │   WhatsApp   │◀────│   WAHA Server    │◀────│   whatsapp-send             │
    │   Customer   │     │   POST /sendText │     │   Edge Function             │
    └──────────────┘     └──────────────────┘     └─────────────────────────────┘
```

---

## Provider Abstraction Layer

To ensure the implementation can easily switch between providers (WAHA, Official WhatsApp API, Twilio, etc.), we introduce a **WhatsApp Provider Interface** that abstracts all provider-specific logic.

### Architecture with Provider Abstraction

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      PROVIDER ABSTRACTION ARCHITECTURE                           │
└─────────────────────────────────────────────────────────────────────────────────┘

                 ┌──────────────────────────────────────────┐
                 │           HSA Core Logic                 │
                 │  whatsapp-webhook / whatsapp-send        │
                 │             ai-chat-rag                  │
                 └────────────────────┬─────────────────────┘
                                      │
                                      ▼
                 ┌──────────────────────────────────────────┐
                 │      WhatsApp Provider Interface         │
                 │                                          │
                 │  - sendMessage(phone, text)              │
                 │  - parseWebhookEvent(payload)            │
                 │  - verifyWebhook(signature)              │
                 │  - getSessionStatus()                    │
                 │  - formatPhoneNumber(raw)                │
                 └────────────────────┬─────────────────────┘
                                      │
           ┌──────────────────────────┼──────────────────────────┐
           │                          │                          │
           ▼                          ▼                          ▼
┌─────────────────────┐ ┌─────────────────────┐ ┌─────────────────────┐
│   WAHA Provider     │ │  Meta Cloud API     │ │   Twilio Provider   │
│                     │ │                     │ │                     │
│ POST /api/sendText  │ │ POST /messages      │ │ POST /Messages.json │
│ Webhook: message    │ │ Webhook: messages   │ │ Webhook: incoming   │
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘
```

### Provider Interface Definition

```typescript
// supabase/functions/_shared/whatsapp-providers/types.ts

/**
 * Unified WhatsApp Provider Interface
 * All providers must implement this interface
 */
export interface WhatsAppProvider {
  // Provider identification
  readonly name: string  // 'waha' | 'meta' | 'twilio' | '360dialog'
  
  // Message Operations
  sendTextMessage(to: string, text: string): Promise<SendResult>
  sendTemplateMessage?(to: string, templateId: string, params: Record<string, string>): Promise<SendResult>
  
  // Webhook Processing
  parseWebhookPayload(rawPayload: unknown): ParsedMessage
  verifyWebhookSignature(signature: string, payload: string): boolean
  
  // Session Management (if applicable)
  getSessionStatus?(): Promise<SessionStatus>
  startSession?(): Promise<SessionResult>
  stopSession?(): Promise<void>
  getQRCode?(): Promise<string>  // For WAHA-like providers
  
  // Utilities
  formatPhoneNumber(raw: string): string  // Normalize to +966XXXXXXXX
  formatChatId(phone: string): string     // Provider-specific chat ID format
}

// Unified message structure (provider-agnostic)
export interface ParsedMessage {
  messageId: string
  from: string           // Normalized phone: +966XXXXXXXX
  to: string
  text: string
  timestamp: Date
  isFromMe: boolean
  hasMedia: boolean
  mediaUrl?: string
  rawPayload: unknown    // Original payload for debugging
}

export interface SendResult {
  success: boolean
  messageId?: string
  error?: string
}

export interface SessionStatus {
  isConnected: boolean
  phoneNumber?: string
  lastSeen?: Date
}
```

### Provider Implementations

#### 1. WAHA Provider (Open Source)

```typescript
// supabase/functions/_shared/whatsapp-providers/waha.ts

export class WAHAProvider implements WhatsAppProvider {
  readonly name = 'waha'
  
  constructor(
    private serverUrl: string,
    private apiKey: string,
    private sessionName: string
  ) {}
  
  async sendTextMessage(to: string, text: string): Promise<SendResult> {
    const chatId = this.formatChatId(to)
    
    const response = await fetch(`${this.serverUrl}/api/sendText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': this.apiKey
      },
      body: JSON.stringify({
        session: this.sessionName,
        chatId,
        text
      })
    })
    
    if (!response.ok) {
      return { success: false, error: await response.text() }
    }
    
    const data = await response.json()
    return { success: true, messageId: data.id }
  }
  
  parseWebhookPayload(rawPayload: unknown): ParsedMessage {
    const payload = rawPayload as WAHAWebhookPayload
    return {
      messageId: payload.payload.id,
      from: this.formatPhoneNumber(payload.payload.from),
      to: this.formatPhoneNumber(payload.payload.to),
      text: payload.payload.body,
      timestamp: new Date(payload.payload.timestamp * 1000),
      isFromMe: payload.payload.fromMe,
      hasMedia: payload.payload.hasMedia,
      rawPayload
    }
  }
  
  formatPhoneNumber(raw: string): string {
    // WAHA format: 966XXXXXXXX@c.us → +966XXXXXXXX
    const cleaned = raw.replace('@c.us', '').replace('@s.whatsapp.net', '')
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`
  }
  
  formatChatId(phone: string): string {
    // +966XXXXXXXX → 966XXXXXXXX@c.us
    return phone.replace('+', '') + '@c.us'
  }
  
  async getSessionStatus(): Promise<SessionStatus> {
    const response = await fetch(
      `${this.serverUrl}/api/sessions/${this.sessionName}`,
      { headers: { 'X-Api-Key': this.apiKey } }
    )
    const data = await response.json()
    return {
      isConnected: data.status === 'WORKING',
      phoneNumber: data.me?.id,
      lastSeen: new Date()
    }
  }
  
  async getQRCode(): Promise<string> {
    const response = await fetch(
      `${this.serverUrl}/api/${this.sessionName}/auth/qr?format=base64`,
      { headers: { 'X-Api-Key': this.apiKey } }
    )
    const data = await response.json()
    return data.value
  }
}
```

#### 2. Meta Cloud API Provider (Official WhatsApp API)

```typescript
// supabase/functions/_shared/whatsapp-providers/meta.ts

export class MetaCloudProvider implements WhatsAppProvider {
  readonly name = 'meta'
  
  private readonly baseUrl = 'https://graph.facebook.com/v18.0'
  
  constructor(
    private phoneNumberId: string,
    private accessToken: string,
    private appSecret: string
  ) {}
  
  async sendTextMessage(to: string, text: string): Promise<SendResult> {
    const response = await fetch(
      `${this.baseUrl}/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: this.formatChatId(to),
          type: 'text',
          text: { body: text }
        })
      }
    )
    
    if (!response.ok) {
      const error = await response.json()
      return { success: false, error: error.error?.message }
    }
    
    const data = await response.json()
    return { success: true, messageId: data.messages?.[0]?.id }
  }
  
  async sendTemplateMessage(
    to: string, 
    templateName: string, 
    params: Record<string, string>
  ): Promise<SendResult> {
    // Official API: Send pre-approved template messages (required for initiating conversations)
    const response = await fetch(
      `${this.baseUrl}/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: this.formatChatId(to),
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'ar' },
            components: [
              {
                type: 'body',
                parameters: Object.values(params).map(v => ({ type: 'text', text: v }))
              }
            ]
          }
        })
      }
    )
    
    const data = await response.json()
    return { success: response.ok, messageId: data.messages?.[0]?.id }
  }
  
  parseWebhookPayload(rawPayload: unknown): ParsedMessage {
    // Meta webhook structure is different from WAHA
    const payload = rawPayload as MetaWebhookPayload
    const message = payload.entry?.[0]?.changes?.[0]?.value?.messages?.[0]
    
    return {
      messageId: message?.id || '',
      from: this.formatPhoneNumber(message?.from || ''),
      to: this.phoneNumberId,
      text: message?.text?.body || '',
      timestamp: new Date(parseInt(message?.timestamp || '0') * 1000),
      isFromMe: false,
      hasMedia: message?.type !== 'text',
      rawPayload
    }
  }
  
  formatPhoneNumber(raw: string): string {
    return raw.startsWith('+') ? raw : `+${raw}`
  }
  
  formatChatId(phone: string): string {
    // Meta uses plain numbers without + or @c.us
    return phone.replace('+', '')
  }
}
```

#### 3. Twilio Provider

```typescript
// supabase/functions/_shared/whatsapp-providers/twilio.ts

export class TwilioProvider implements WhatsAppProvider {
  readonly name = 'twilio'
  
  private readonly baseUrl = 'https://api.twilio.com/2010-04-01'
  
  constructor(
    private accountSid: string,
    private authToken: string,
    private fromNumber: string
  ) {}
  
  async sendTextMessage(to: string, text: string): Promise<SendResult> {
    const formData = new URLSearchParams({
      To: `whatsapp:${to}`,
      From: `whatsapp:${this.fromNumber}`,
      Body: text
    })
    
    const response = await fetch(
      `${this.baseUrl}/Accounts/${this.accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          'Authorization': 'Basic ' + btoa(`${this.accountSid}:${this.authToken}`),
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: formData
      }
    )
    
    const data = await response.json()
    return { 
      success: response.ok, 
      messageId: data.sid,
      error: data.message 
    }
  }
  
  parseWebhookPayload(rawPayload: unknown): ParsedMessage {
    const payload = rawPayload as TwilioWebhookPayload
    return {
      messageId: payload.MessageSid,
      from: this.formatPhoneNumber(payload.From.replace('whatsapp:', '')),
      to: this.formatPhoneNumber(payload.To.replace('whatsapp:', '')),
      text: payload.Body,
      timestamp: new Date(),
      isFromMe: false,
      hasMedia: parseInt(payload.NumMedia || '0') > 0,
      rawPayload
    }
  }
  
  formatPhoneNumber(raw: string): string {
    return raw.startsWith('+') ? raw : `+${raw}`
  }
  
  formatChatId(phone: string): string {
    return phone // Twilio uses plain phone numbers
  }
}
```

### Provider Factory

```typescript
// supabase/functions/_shared/whatsapp-providers/factory.ts

import { WhatsAppProvider } from './types.ts'
import { WAHAProvider } from './waha.ts'
import { MetaCloudProvider } from './meta.ts'
import { TwilioProvider } from './twilio.ts'

export function createProvider(config: MessagingChannelConfig): WhatsAppProvider {
  switch (config.provider) {
    case 'waha':
      return new WAHAProvider(
        config.config.waha_server_url,
        config.config.waha_api_key,
        config.config.waha_session_name
      )
    
    case 'meta':
      return new MetaCloudProvider(
        config.config.phone_number_id,
        config.config.access_token,
        config.config.app_secret
      )
    
    case 'twilio':
      return new TwilioProvider(
        config.config.account_sid,
        config.config.auth_token,
        config.config.from_number
      )
    
    default:
      throw new Error(`Unknown WhatsApp provider: ${config.provider}`)
  }
}
```

### Usage in Edge Functions (Provider-Agnostic)

With this abstraction, the edge functions become **completely provider-agnostic**:

```typescript
// supabase/functions/whatsapp-webhook/index.ts

import { createProvider } from '../_shared/whatsapp-providers/factory.ts'

serve(async (req) => {
  // 1. Get tenant config from database
  const channelConfig = await getMessagingChannel(tenantId, 'whatsapp')
  
  // 2. Create provider instance (works for ANY provider)
  const provider = createProvider(channelConfig)
  
  // 3. Parse webhook (provider handles the format differences)
  const message = provider.parseWebhookPayload(await req.json())
  
  // 4. Process message (same logic for all providers)
  const aiResponse = await processWithAIChatRag(message.text, tenantId, message.from)
  
  // 5. Send response (provider handles API differences)
  await provider.sendTextMessage(message.from, aiResponse.text)
})
```

### Migration Path: WAHA → Official API

When ready to switch from WAHA to Official WhatsApp API:

| Step | Action |
|------|--------|
| 1 | Update config in Admin UI: Change provider from `waha` to `meta` |
| 2 | Enter Meta Business credentials (Phone Number ID, Access Token, etc.) |
| 3 | Update webhook URL in Meta Developer Portal (same HSA endpoint) |
| 4 | **No code changes required** - abstraction handles everything |
| 5 | Database preservation - All chat history, contacts, sessions remain intact |

### Provider Comparison

| Feature | WAHA | Meta Cloud API | Twilio |
|---------|------|----------------|--------|
| **Cost** | Free (self-hosted) | Free tier + pay per conversation | Pay per message |
| **Setup** | Docker + QR scan | Meta Business verification | Account setup |
| **Session Management** | QR code required | Long-lived tokens | N/A |
| **Template Messages** | Not needed | Required for initiating | Optional |
| **Rate Limits** | Self-managed | Meta's limits | Twilio's limits |
| **Blocking Risk** | Higher (unofficial) | None (official) | None (official) |
| **Best For** | Development/Testing | Production | Quick integration |

---

## User Review Required



> [!IMPORTANT]
> **Customer-Tenant Association Strategy**
> 
> Unlike the web chatbot where the tenant is known from the URL/widget configuration, WhatsApp messages arrive without tenant context. We need to determine how to associate a WhatsApp number with a specific tenant. Options:
> 
> 1. **Dedicated WhatsApp Number per Tenant** - Each tenant has their own WhatsApp business number configured in WAHA. The tenant is determined by which WAHA session receives the message.
> 
> 2. **Customer Phone Lookup** - Store customer phone numbers in the users table. When a message arrives, lookup the phone across all tenant schemas to find the matching customer.
> 
> 3. **Onboarding Flow** - New WhatsApp users must first "register" by providing a tenant code or link before they can chat.
> 
> **Recommendation:** Option 1 (Dedicated Number per Tenant) is cleanest and most scalable. Each tenant configures their WAHA session with metadata containing their `tenant_id`.

> [!WARNING]
> **WAHA Hosting Decision Required**
> 
> WAHA must be self-hosted (Docker). Options:
> - **Alongside existing infrastructure** - Railway, Render, or VPS
> - **Dedicated WhatsApp server** - Separate instance for stability
> 
> WAHA has specific requirements for WhatsApp session persistence.

---

## Customer Authentication Modes

### Overview

WhatsApp customers can be in two distinct modes:

| Mode | Description | Context Available | Capabilities |
|------|-------------|-------------------|--------------|
| **Authenticated** | Phone linked to existing user account | Full profile, ticket history, preferences | Full ticket creation, account access |
| **Unauthenticated** | New/unknown phone number | None (anonymous) | Limited ticket creation, basic support |

### Architecture for Dual-Mode Support

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                    CUSTOMER AUTHENTICATION FLOW                                  │
└─────────────────────────────────────────────────────────────────────────────────┘

     Incoming WhatsApp Message
              │
              ▼
     ┌────────────────┐
     │ Lookup Contact │───────────────────────────────────────────┐
     │ by Phone       │                                           │
     └───────┬────────┘                                           │
             │                                                     │
     ┌───────▼────────┐                                           │
     │ Contact Exists?│                                           │
     └───────┬────────┘                                           │
             │                                                     │
       ┌─────┴─────┐                                               │
       │           │                                               │
       ▼           ▼                                               ▼
     Yes          No                                        New Contact
       │           │                                               │
       ▼           ▼                                               ▼
┌──────────┐ ┌──────────────┐                            ┌─────────────────┐
│ Has      │ │ Create New   │                            │ Create Contact  │
│ user_id? │ │ Contact      │◀───────────────────────────│ auth_status:    │
└────┬─────┘ │ (unauth)     │                            │ 'unauthenticated'│
     │       └──────────────┘                            └─────────────────┘
     │
┌────┴────┐
│         │
▼         ▼
Yes       No
│         │
▼         ▼
┌─────────────────┐  ┌─────────────────┐
│ AUTHENTICATED   │  │ UNAUTHENTICATED │
│                 │  │                 │
│ • Full profile  │  │ • Phone only    │
│ • Ticket history│  │ • No history    │
│ • Personalized  │  │ • Generic AI    │
│ • Auto-link     │  │ • Auth prompts  │
│   tickets       │  │ • Limited       │
└─────────────────┘  └─────────────────┘
```

### Database Schema Updates

#### Enhanced `whatsapp_contacts` Table

```sql
CREATE TABLE tenant_{name}.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_number character varying NOT NULL,       -- International format: +966XXXXXXXXX
  user_id uuid,                                  -- FK to users (NULL if unauthenticated)
  display_name character varying,                -- WhatsApp profile name
  
  -- Authentication Status
  auth_status character varying NOT NULL DEFAULT 'unauthenticated'
    CHECK (auth_status IN (
      'unauthenticated',       -- Unknown customer, no account link
      'pending_verification',  -- Customer initiated linking, awaiting OTP
      'authenticated',         -- Phone verified and linked to user account
      'blocked'                -- Contact blocked from service
    )),
  
  -- Verification Fields
  verification_code character varying,           -- OTP for phone linking
  verification_expires_at timestamp with time zone,
  verification_attempts integer DEFAULT 0,
  last_verified_at timestamp with time zone,
  
  -- Context Fields
  preferred_language character varying DEFAULT 'ar',
  last_message_at timestamp with time zone,
  total_messages integer DEFAULT 0,
  total_sessions integer DEFAULT 0,
  
  -- Metadata
  metadata jsonb DEFAULT '{}'::jsonb,            -- WhatsApp profile info
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
  CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) REFERENCES tenant_{name}.users(id)
);

-- Index for quick auth status lookup
CREATE INDEX idx_whatsapp_contacts_auth ON tenant_{name}.whatsapp_contacts(auth_status);
CREATE INDEX idx_whatsapp_contacts_user ON tenant_{name}.whatsapp_contacts(user_id) WHERE user_id IS NOT NULL;
```

### AI Context Differences by Mode

#### Authenticated Customer Context

```typescript
// Full context available for authenticated customers
interface AuthenticatedContext {
  // Customer Identity
  customer_id: string
  customer_name: string
  customer_email: string
  customer_phone: string
  
  // Ticket History (from existing get_customer_recent_tickets RPC)
  recent_tickets: CustomerTicket[]
  open_tickets_count: number
  common_issue_categories: string[]
  
  // Preferences
  preferred_language: 'ar' | 'en'
  notification_preferences: object
  
  // Relationship
  account_created_at: Date
  total_tickets_lifetime: number
  customer_tier?: 'standard' | 'premium' | 'vip'
}
```

#### Unauthenticated Customer Context

```typescript
// Limited context for unauthenticated customers
interface UnauthenticatedContext {
  // Contact Info Only
  phone_number: string
  whatsapp_name?: string     // From WhatsApp profile (may be unreliable)
  
  // Session Context Only
  current_session_messages: number
  session_started_at: Date
  
  // No History Available
  customer_id: null
  recent_tickets: []         // Empty - no history
  
  // Limited Preferences
  preferred_language: 'ar'   // Default, can be detected
}
```

### System Prompt Modifications

#### For Authenticated Customers

```typescript
const authenticatedSystemPrompt = `
أنت مساعد دعم ذكي لشركة ${tenantName}.

معلومات العميل المصادق عليه:
- الاسم: ${customer.name}
- البريد: ${customer.email}
- الهاتف: ${customer.phone}
- عميل منذ: ${customer.created_at}
- التذاكر السابقة: ${customer.totalTickets}

${customer.recentTickets.length > 0 ? `
آخر التذاكر:
${customer.recentTickets.map(t => `- #${t.number}: ${t.subject} (${t.status})`).join('\n')}

ملاحظة: إذا اشتكى العميل من نفس المشكلة السابقة، اسأله إذا كانت متعلقة بتذكرة موجودة.
` : ''}

الفئات المتكررة للعميل: ${customer.commonCategories.join('، ')}

تعليمات:
- شخّص الردود باستخدام اسم العميل
- ارجع للتذاكر السابقة عند الحاجة
- يمكنك إنشاء تذاكر باسم العميل مباشرة
- لا حاجة لطلب بيانات التواصل (متوفرة)
`
```

#### For Unauthenticated Customers

```typescript
const unauthenticatedSystemPrompt = `
أنت مساعد دعم ذكي لشركة ${tenantName}.

معلومات الاتصال:
- رقم الواتساب: ${contact.phone}
- اسم الواتساب: ${contact.whatsapp_name || 'غير متوفر'}
- الحالة: عميل غير مسجل

⚠️ هذا العميل غير مسجل في النظام. لا تتوفر معلومات سابقة.

تعليمات للعملاء غير المسجلين:
1. رحّب بالعميل واسأل عن مشكلته
2. اجمع المعلومات الأساسية:
   - الاسم الكامل
   - رقم الغرفة/الوحدة (إن وجد)
   - وصف المشكلة بالتفصيل
3. قبل إنشاء تذكرة، اعرض خيارين:
   أ) إنشاء تذكرة كضيف (بالمعلومات المقدمة)
   ب) ربط رقم الواتساب بحساب موجود (إذا كان لديه حساب)
4. إذا اختار ربط الحساب:
   - اطلب البريد الإلكتروني المسجل
   - أخبره أنه سيتلقى رمز تحقق
5. لإنشاء تذكرة كضيف:
   - يجب الحصول على الاسم
   - رقم الواتساب سيكون رقم التواصل
   - أوضح أنه يمكنه متابعة التذكرة عبر الواتساب

ملاحظة مهمة:
- لا تفترض أي معلومات عن العميل
- كن ودوداً واحترافياً
- اشرح أن ربط الحساب يتيح خدمة أفضل
`
```

### Account Linking Flow

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          ACCOUNT LINKING FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────────┘

Customer: "أريد ربط حسابي"
      │
      ▼
AI: "يمكنني ربط رقم الواتساب بحسابك. 
     ما هو البريد الإلكتروني المسجل؟"
      │
      ▼
Customer: "email@example.com"
      │
      ▼
┌────────────────────┐
│ Lookup user by     │
│ email in tenant    │
└─────────┬──────────┘
          │
    ┌─────┴─────┐
    │           │
    ▼           ▼
  Found      Not Found
    │           │
    ▼           ▼
┌────────────┐  ┌────────────────────────────┐
│ Generate   │  │ AI: "لم أجد حساباً بهذا    │
│ OTP (6dig) │  │ البريد. هل تريد إنشاء     │
│ Store in   │  │ حساب جديد؟"               │
│ contact    │  └────────────────────────────┘
│ Send via   │
│ WhatsApp   │
└─────┬──────┘
      │
      ▼
AI: "تم إرسال رمز تحقق مكون من 6 أرقام.
     الرجاء إدخاله للتأكيد."
      │
      ▼
Customer: "123456"
      │
      ▼
┌────────────────────┐
│ Verify OTP         │
│ - Check match      │
│ - Check expiry     │
│ - Check attempts   │
└─────────┬──────────┘
          │
    ┌─────┴─────┐
    │           │
    ▼           ▼
  Valid      Invalid
    │           │
    ▼           ▼
┌───────────────────┐  ┌───────────────────────┐
│ Link contact to   │  │ AI: "الرمز غير صحيح.  │
│ user account      │  │ لديك 2 محاولات       │
│                   │  │ متبقية."             │
│ Update:           │  └───────────────────────┘
│ - auth_status =   │
│   'authenticated' │
│ - user_id = ...   │
│ - last_verified   │
└─────────┬─────────┘
          │
          ▼
AI: "تم ربط رقم الواتساب بحسابك بنجاح! 🎉
     الآن يمكنني مساعدتك بشكل أفضل.
     
     لديك 3 تذاكر مفتوحة:
     - #123: مشكلة في التكييف
     - #124: طلب صيانة
     ..."
```

### Guest Ticket Creation Flow

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        GUEST TICKET CREATION FLOW                                │
└─────────────────────────────────────────────────────────────────────────────────┘

Unauthenticated customer describes problem
      │
      ▼
AI gathers required info:
- Name (required)
- Problem description
- Category (auto-detected)
- Location/Unit (if applicable)
      │
      ▼
AI: "شكراً [اسم العميل]. لإنشاء تذكرة دعم:

     المشكلة: [ملخص المشكلة]
     الفئة: [الفئة المحددة]
     
     هل تريد:
     1️⃣ إنشاء التذكرة الآن
     2️⃣ ربط حسابك أولاً (للمتابعة الأفضل)"
      │
      ▼
Customer: "1" (create ticket)
      │
      ▼
┌─────────────────────────────────────────┐
│ Create Ticket                           │
│                                         │
│ - requester_id = NULL (guest)           │
│ - requester_name = collected name       │
│ - requester_phone = WhatsApp number     │
│ - source = 'whatsapp'                   │
│ - metadata = {                          │
│     whatsapp_contact_id: '...',         │
│     is_guest: true                      │
│   }                                     │
└────────────────┬────────────────────────┘
                 │
                 ▼
AI: "تم إنشاء تذكرة رقم #1234 ✅

     سنتواصل معك هنا على الواتساب 
     عند أي تحديث.
     
     للاستفسار عن التذكرة، أرسل:
     'حالة 1234' أو 'تذكرة 1234'"
```

### Implementation Details

#### 1. Contact Resolver RPC Function

```sql
-- Resolve contact and determine authentication mode
CREATE FUNCTION {schema}.resolve_whatsapp_contact(
  p_phone_number TEXT,
  p_whatsapp_name TEXT DEFAULT NULL
) RETURNS TABLE(
  contact_id UUID,
  user_id UUID,
  auth_status TEXT,
  customer_name TEXT,
  customer_email TEXT,
  recent_tickets JSONB,
  is_new_contact BOOLEAN
) AS $$
DECLARE
  v_contact_id UUID;
  v_user_id UUID;
  v_auth_status TEXT;
  v_is_new BOOLEAN := FALSE;
BEGIN
  -- Try to find existing contact
  SELECT wc.id, wc.user_id, wc.auth_status
  INTO v_contact_id, v_user_id, v_auth_status
  FROM {schema}.whatsapp_contacts wc
  WHERE wc.phone_number = p_phone_number;
  
  -- Create new contact if not found
  IF v_contact_id IS NULL THEN
    INSERT INTO {schema}.whatsapp_contacts (phone_number, display_name, auth_status)
    VALUES (p_phone_number, p_whatsapp_name, 'unauthenticated')
    RETURNING id, user_id, auth_status INTO v_contact_id, v_user_id, v_auth_status;
    v_is_new := TRUE;
  ELSE
    -- Update last message timestamp
    UPDATE {schema}.whatsapp_contacts
    SET last_message_at = NOW(),
        total_messages = total_messages + 1,
        display_name = COALESCE(p_whatsapp_name, display_name)
    WHERE id = v_contact_id;
  END IF;
  
  -- Return contact info with user details if authenticated
  RETURN QUERY
  SELECT 
    v_contact_id,
    v_user_id,
    v_auth_status,
    u.full_name,
    u.email,
    CASE 
      WHEN v_user_id IS NOT NULL THEN (
        SELECT jsonb_agg(ticket_summary)
        FROM (
          SELECT jsonb_build_object(
            'id', t.id,
            'number', t.ticket_number,
            'subject', t.subject,
            'status', t.status,
            'created_at', t.created_at
          ) as ticket_summary
          FROM {schema}.tickets t
          WHERE t.requester_id = v_user_id
          ORDER BY t.created_at DESC
          LIMIT 5
        ) recent
      )
      ELSE '[]'::jsonb
    END,
    v_is_new
  FROM {schema}.users u
  WHERE u.id = v_user_id
  
  UNION ALL
  
  SELECT 
    v_contact_id,
    NULL::UUID,
    v_auth_status,
    NULL::TEXT,
    NULL::TEXT,
    '[]'::jsonb,
    v_is_new
  WHERE v_user_id IS NULL;
END;
$$ LANGUAGE plpgsql;
```

#### 2. Account Linking RPC Functions

```sql
-- Initiate account linking (send OTP)
CREATE FUNCTION {schema}.initiate_whatsapp_linking(
  p_contact_id UUID,
  p_email TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_found BOOLEAN,
  user_name TEXT,
  error_message TEXT
) AS $$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_otp TEXT;
BEGIN
  -- Find user by email
  SELECT id, full_name INTO v_user_id, v_user_name
  FROM {schema}.users
  WHERE email = LOWER(TRIM(p_email))
    AND role = 'customer';
  
  IF v_user_id IS NULL THEN
    RETURN QUERY SELECT FALSE, FALSE, NULL::TEXT, 'لم يتم العثور على حساب بهذا البريد';
    RETURN;
  END IF;
  
  -- Generate 6-digit OTP
  v_otp := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  
  -- Store OTP in contact
  UPDATE {schema}.whatsapp_contacts
  SET auth_status = 'pending_verification',
      verification_code = v_otp,
      verification_expires_at = NOW() + INTERVAL '10 minutes',
      verification_attempts = 0
  WHERE id = p_contact_id;
  
  RETURN QUERY SELECT TRUE, TRUE, v_user_name, NULL::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Verify OTP and complete linking
CREATE FUNCTION {schema}.verify_whatsapp_linking(
  p_contact_id UUID,
  p_otp TEXT
) RETURNS TABLE(
  success BOOLEAN,
  user_id UUID,
  user_name TEXT,
  error_message TEXT,
  attempts_remaining INTEGER
) AS $$
DECLARE
  v_contact RECORD;
  v_user_id UUID;
  v_user_name TEXT;
BEGIN
  -- Get contact verification data
  SELECT * INTO v_contact
  FROM {schema}.whatsapp_contacts
  WHERE id = p_contact_id;
  
  -- Check if verification is pending
  IF v_contact.auth_status != 'pending_verification' THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'لم يتم طلب ربط الحساب', 0;
    RETURN;
  END IF;
  
  -- Check expiry
  IF v_contact.verification_expires_at < NOW() THEN
    UPDATE {schema}.whatsapp_contacts
    SET auth_status = 'unauthenticated',
        verification_code = NULL
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'انتهت صلاحية الرمز', 0;
    RETURN;
  END IF;
  
  -- Check attempts
  IF v_contact.verification_attempts >= 3 THEN
    UPDATE {schema}.whatsapp_contacts
    SET auth_status = 'unauthenticated',
        verification_code = NULL
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'تم تجاوز عدد المحاولات المسموح', 0;
    RETURN;
  END IF;
  
  -- Verify OTP
  IF v_contact.verification_code != p_otp THEN
    UPDATE {schema}.whatsapp_contacts
    SET verification_attempts = verification_attempts + 1
    WHERE id = p_contact_id;
    RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 
      'الرمز غير صحيح', 3 - v_contact.verification_attempts - 1;
    RETURN;
  END IF;
  
  -- Find the user we're linking to
  SELECT u.id, u.full_name INTO v_user_id, v_user_name
  FROM {schema}.users u
  WHERE u.email = v_contact.pending_email; -- stored during initiate
  
  -- Complete linking
  UPDATE {schema}.whatsapp_contacts
  SET auth_status = 'authenticated',
      user_id = v_user_id,
      verification_code = NULL,
      verification_expires_at = NULL,
      last_verified_at = NOW()
  WHERE id = p_contact_id;
  
  RETURN QUERY SELECT TRUE, v_user_id, v_user_name, NULL::TEXT, 0;
END;
$$ LANGUAGE plpgsql;
```

### Feature Comparison by Mode

| Feature | Authenticated | Unauthenticated |
|---------|--------------|-----------------|
| **Personalized greeting** | ✅ "مرحباً محمد!" | ❌ "مرحباً!" |
| **View ticket history** | ✅ Full access | ❌ Not available |
| **Create tickets** | ✅ Auto-linked to account | ⚠️ As guest (needs name) |
| **Track ticket status** | ✅ All tickets | ⚠️ Only WhatsApp-created |
| **AI context depth** | ✅ Rich (history, patterns) | ❌ Session-only |
| **Duplicate detection** | ✅ Cross-check all tickets | ❌ Current session only |
| **Priority hints** | ✅ Based on history | ❌ Standard priority |
| **Account linking prompt** | ❌ Already linked | ✅ Offered periodically |

### Configuration Options (Admin UI)

Admins can configure per-tenant WhatsApp behavior:

```typescript
interface WhatsAppAuthSettings {
  // Guest mode settings
  allow_guest_tickets: boolean          // Allow unauthenticated ticket creation
  require_name_for_guest: boolean       // Require name before creating guest ticket
  guest_ticket_auto_category: boolean   // Auto-categorize guest tickets
  
  // Account linking
  prompt_linking_after_messages: number // Suggest linking after N messages
  otp_expiry_minutes: number            // OTP validity (default: 10)
  max_otp_attempts: number              // Max wrong attempts (default: 3)
  
  // Welcome messages
  authenticated_greeting: string        // "مرحباً {name}! كيف يمكنني مساعدتك؟"
  unauthenticated_greeting: string      // "مرحباً! أنا مساعدك الذكي..."
  
  // Privacy
  show_auth_prompt_on_first_message: boolean  // Ask to link immediately
}
```

---

## Proposed Changes

### Component 1: Database Schema Extensions
---

#### [MODIFY] [AI_SCHEMA_REFERENCE.sql](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/supabase/AI_SCHEMA_REFERENCE.sql)

Update the `messaging_channels` table and add new tables for WhatsApp-specific data:

**Enhanced `messaging_channels` table:**
```sql
-- Already exists but needs WAHA-specific fields
CREATE TABLE tenant_{name}.messaging_channels (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  channel_type character varying NOT NULL,       -- 'whatsapp'
  provider character varying NOT NULL,           -- 'waha'
  is_enabled boolean DEFAULT false,
  config jsonb DEFAULT '{}'::jsonb,              -- WAHA-specific config (see below)
  webhook_secret text,                           -- HMAC key for webhook verification
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT messaging_channels_pkey PRIMARY KEY (id)
);

-- config JSONB structure for WAHA:
-- {
--   "waha_server_url": "https://waha.yourserver.com",
--   "waha_session_name": "tenant_acme",
--   "waha_api_key": "encrypted_key",
--   "whatsapp_number": "+966XXXXXXXXX",
--   "auto_reply_enabled": true,
--   "greeting_message": "مرحباً! كيف يمكنني مساعدتك؟",
--   "business_hours_only": false
-- }
```

**New `whatsapp_contacts` table:**
```sql
-- Track WhatsApp contacts per tenant
CREATE TABLE tenant_{name}.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_number character varying NOT NULL,       -- International format: +966XXXXXXXXX
  user_id uuid,                                  -- FK to users (if linked to account)
  display_name character varying,                -- WhatsApp profile name
  last_message_at timestamp with time zone,
  metadata jsonb DEFAULT '{}'::jsonb,            -- WhatsApp profile info
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
  CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) REFERENCES tenant_{name}.users(id)
);
```

**Update `chat_sessions` table:**
```sql
-- Add channel source to existing table
ALTER TABLE tenant_{name}.chat_sessions
  ADD COLUMN IF NOT EXISTS channel character varying DEFAULT 'web'::character varying
    CHECK (channel IN ('web', 'whatsapp', 'telegram', 'sms')),
  ADD COLUMN IF NOT EXISTS external_id character varying,  -- WhatsApp chat ID: 966XXXXXXXX@c.us
  ADD COLUMN IF NOT EXISTS contact_id uuid REFERENCES tenant_{name}.whatsapp_contacts(id);
```

---

#### [NEW] [20260110_whatsapp_integration.sql](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/supabase/migrations/20260110_whatsapp_integration.sql)

Migration file to add WhatsApp support to all tenant schemas.

---

### Component 2: Edge Functions
---

#### [NEW] [supabase/functions/whatsapp-webhook/index.ts](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/supabase/functions/whatsapp-webhook/index.ts)

Receives webhook events from WAHA server when messages arrive.

**Key responsibilities:**
1. Verify HMAC signature from WAHA
2. Extract tenant from WAHA session metadata
3. Get or create WhatsApp contact record
4. Get or create chat session for the contact
5. Call existing `ai-chat-rag` logic to process message
6. Call `whatsapp-send` to reply

**Event handling:**

```typescript
// WAHA message event structure
interface WAHAMessageEvent {
  event: 'message' | 'message.any' | 'message.ack'
  session: string           // WAHA session name (contains tenant reference)
  engine: string            // webjs, noweb, gows
  payload: {
    id: string              // Message ID
    timestamp: number
    from: string            // Sender: 966XXXXXXXX@c.us
    to: string              // Recipient (our number)
    body: string            // Message text
    fromMe: boolean         // Outgoing message flag
    hasMedia: boolean
    // ... more fields
  }
}
```

**Flow:**
```
WAHA Webhook POST
      │
      ▼
Verify HMAC signature
      │
      ▼
Extract session name → Lookup tenant_id from messaging_channels
      │
      ▼
Parse phone number (from field: 966XXXXXXXX@c.us → +966XXXXXXXX)
      │
      ▼
Get/Create whatsapp_contact (with phone)
      │
      ▼
Get/Create or resume chat_session (by external_id)
      │
      ▼
Call ai-chat-rag processing (reuse existing logic)
      │
      ▼
Call whatsapp-send with AI response
```

---

#### [NEW] [supabase/functions/whatsapp-send/index.ts](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/supabase/functions/whatsapp-send/index.ts)

Sends messages to WhatsApp via WAHA API.

**Key responsibilities:**
1. Fetch WAHA configuration for tenant
2. Send message via WAHA `POST /api/sendText`
3. Handle errors and retries
4. Log sent messages

```typescript
interface SendRequest {
  tenant_id: string
  to_phone: string        // +966XXXXXXXX format
  message: string
  session_id?: string     // HSA chat session for logging
}

// WAHA API call
POST {WAHA_SERVER}/api/sendText
{
  "session": "tenant_acme",
  "chatId": "966XXXXXXXX@c.us",
  "text": "مرحباً! كيف يمكنني مساعدتك؟"
}
```

---

#### [MODIFY] [supabase/functions/ai-chat-rag/index.ts](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/supabase/functions/ai-chat-rag/index.ts)

Minimal modifications to support channel parameter and WhatsApp-specific behavior.

**Changes:**
1. Accept optional `channel` parameter (`web` | `whatsapp`)
2. Accept optional `whatsapp_contact_id` for profile context
3. Adjust system prompt for WhatsApp (shorter responses, no markdown)
4. Return response without sources formatting for WhatsApp

```diff
interface ChatRequest {
  message: string
  tenant_id: string
  session_id?: string
  ticket_id?: string
  user_id: string
+ channel?: 'web' | 'whatsapp'
+ whatsapp_contact_id?: string
  analyze_for_ticket?: boolean
}
```

**WhatsApp-specific system prompt additions:**
```
CHANNEL-SPECIFIC INSTRUCTIONS (WhatsApp):
- Keep responses concise (max 500 characters ideal)
- Use plain text formatting (no markdown)
- Use emoji sparingly for emphasis
- Don't include source citations inline
- If ticket is needed, explain next steps simply
```

---

### Component 3: RPC Functions
---

#### [NEW] RPC Functions for WhatsApp

```sql
-- Get or create WhatsApp contact
CREATE FUNCTION {schema}.get_or_create_whatsapp_contact(
  p_phone_number TEXT,
  p_display_name TEXT DEFAULT NULL
) RETURNS TABLE(contact_id UUID, user_id UUID, is_new BOOLEAN)

-- Link WhatsApp contact to existing user
CREATE FUNCTION {schema}.link_whatsapp_to_user(
  p_contact_id UUID,
  p_user_id UUID
) RETURNS BOOLEAN

-- Get messaging channel config
CREATE FUNCTION {schema}.get_whatsapp_config()
RETURNS JSONB

-- Update messaging channel config (managers only)
CREATE FUNCTION {schema}.update_whatsapp_config(
  p_config JSONB
) RETURNS BOOLEAN
```

---

### Component 4: Admin UI
---

#### [NEW] [apps/admin/app/(admin)/admin-whatsapp/page.tsx](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/apps/admin/app/(admin)/admin-whatsapp/page.tsx)

Admin page to configure WhatsApp integration for tenants.

**Features:**
- WAHA server connection settings
- WhatsApp session management (start, stop, QR code)
- Webhook URL display (for WAHA configuration)
- Enable/disable toggle
- Greeting message customization
- Auto-reply settings

---

#### [NEW] [apps/admin/components/whatsapp/whatsapp-config-form.tsx](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/apps/admin/components/whatsapp/whatsapp-config-form.tsx)

Form component for WhatsApp configuration.

---

### Component 5: API Routes
---

#### [NEW] [apps/admin/app/api/admin/whatsapp/config/route.ts](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/apps/admin/app/api/admin/whatsapp/config/route.ts)

API route for managing WhatsApp configuration.

```typescript
// GET - Fetch current configuration
// PUT - Update configuration
// POST - Test WAHA connection
```

#### [NEW] [apps/admin/app/api/admin/whatsapp/session/route.ts](file:///c:/Users/osama/Downloads/HSA-main/HSA-main/apps/admin/app/api/admin/whatsapp/session/route.ts)

API route for managing WAHA session.

```typescript
// POST /start - Start WAHA session
// POST /stop - Stop session
// GET /qr - Get QR code for authentication
// GET /status - Get session status
```

---

## Integration with Existing Features

### Ticket Creation Flow

When a WhatsApp conversation qualifies for ticket creation:

```
1. ai-chat-rag returns ticket_suggestion with should_create_ticket: true
2. whatsapp-webhook receives this response
3. If auto-create enabled:
   - Create ticket via existing RPC
   - Send confirmation to WhatsApp: "تم إنشاء تذكرة رقم #1234"
4. If manual confirmation required:
   - Ask customer: "هل تريد إنشاء تذكرة دعم؟"
   - Store pending action in chat session metadata
   - Wait for confirmation response
```

### Customer-User Mapping

```
New WhatsApp Contact Flow:
1. First message arrives from unknown number
2. Create whatsapp_contact with phone_number
3. Create temporary user (role: 'customer') or use anonymous session
4. Chat proceeds using this context

Account Linking Flow:
1. Customer says "أريد ربط حسابي" or provides email
2. System checks for existing user with that email
3. If found: Link whatsapp_contact.user_id = existing user
4. If not found: Suggest registration
```

---

## WAHA Setup Requirements

### Docker Deployment

```bash
# Basic WAHA setup
docker run -it -d \
  -p 3000:3000/tcp \
  --name waha \
  -e WHATSAPP_API_KEY=your-api-key \
  -v waha_sessions:/app/.sessions \
  devlikeapro/waha

# Environment variables
WHATSAPP_API_KEY=secret-key-for-auth
WHATSAPP_RESTART_ALL_SESSIONS=True  # Auto-restart on container restart
```

### WAHA Session Configuration

For each tenant, create a session with metadata:

```http
POST {WAHA_URL}/api/sessions/
Content-Type: application/json
X-Api-Key: your-api-key

{
  "name": "tenant_acme",
  "config": {
    "metadata": {
      "tenant_id": "uuid-of-tenant",
      "tenant_name": "ACME Corp"
    },
    "webhooks": [
      {
        "url": "https://your-supabase.co/functions/v1/whatsapp-webhook",
        "events": ["message"],
        "hmac": {
          "key": "webhook-secret-key"
        }
      }
    ]
  }
}
```

---

## Verification Plan

### Automated Tests

1. **Webhook Processing Test**
   ```bash
   # Send mock WAHA webhook payload
   curl -X POST https://your-supabase.co/functions/v1/whatsapp-webhook \
     -H "Content-Type: application/json" \
     -d '{"event":"message","session":"tenant_test",...}'
   ```

2. **Message Send Test**
   ```bash
   # Test sending via edge function
   curl -X POST https://your-supabase.co/functions/v1/whatsapp-send \
     -H "Authorization: Bearer ..." \
     -d '{"tenant_id":"...","to_phone":"+966...","message":"Test"}'
   ```

### Manual Verification

1. **End-to-End Flow**
   - Configure WAHA with test tenant
   - Scan QR code to link WhatsApp number
   - Send message from personal WhatsApp
   - Verify AI response is received
   - Verify chat session created in database

2. **Ticket Creation**
   - Report issue via WhatsApp
   - Confirm ticket creation prompt
   - Verify ticket created with correct tenant/customer

3. **Multi-Tenant Isolation**
   - Configure two tenants with different WAHA sessions
   - Send messages to each
   - Verify messages go to correct tenant's chat_sessions

---

## Implementation Timeline

| Phase | Duration | Components |
|-------|----------|------------|
| Phase 1: Database | 2-3 hours | Migrations, RPC functions |
| Phase 2: Edge Functions | 4-5 hours | whatsapp-webhook, whatsapp-send |
| Phase 3: AI Chat Updates | 2-3 hours | Channel support in ai-chat-rag |
| Phase 4: Admin UI | 4-5 hours | Configuration page, API routes |
| Phase 5: Testing | 3-4 hours | E2E testing, multi-tenant verification |
| **Total** | **15-20 hours** | |

---

## Dependencies

### External Services
- **WAHA Docker Container** - Must be deployed and accessible
- **WhatsApp Business Account** - Phone number to link

### Environment Variables (New)
```
# Supabase Secrets
WAHA_DEFAULT_URL=https://waha.yourserver.com
WAHA_DEFAULT_API_KEY=your-api-key
WAHA_WEBHOOK_SECRET=hmac-verification-key
```

### NPM Packages (No new packages required)
The implementation uses existing dependencies.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| WhatsApp account blocking | High | Follow WAHA anti-blocking guidelines, use delays between messages |
| WAHA server downtime | Medium | Implement health checks, queue failed messages for retry |
| Phone number conflicts | Low | Use unique constraint on phone_number per tenant |
| Message delivery failures | Medium | Store failed messages, retry with exponential backoff |

---

## Future Enhancements (Phase 2+)

- [ ] Media message support (images, documents, voice)
- [ ] New customer registration via WhatsApp
- [ ] Business hours auto-reply
- [ ] Satisfaction surveys (post-resolution)
- [ ] Multi-language support (English)
- [ ] WhatsApp Business API templates for marketing
- [ ] WhatsApp groups support
- [ ] Multiple WhatsApp numbers per tenant

---

## Critical Gap Resolutions (Phase 1)

Based on gap analysis, the following must be implemented in Phase 1:

### 1. Security: Webhook Signature Verification

```typescript
// In whatsapp-webhook/index.ts - FIRST check
const signature = req.headers.get('X-Hub-Signature-256') || req.headers.get('X-Waha-Signature')
const rawBody = await req.text()

if (!provider.verifyWebhookSignature(signature, rawBody)) {
  console.error('SECURITY: Invalid webhook signature', { 
    ip: req.headers.get('x-forwarded-for'),
    session: extractSession(rawBody)
  })
  return new Response('Unauthorized', { status: 401 })
}
```

### 2. Security: Input Sanitization

```typescript
// Sanitize incoming message content
function sanitizeWhatsAppMessage(text: string): string {
  // Remove potential script injections
  let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
  // Escape HTML entities
  clean = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  // Limit length
  return clean.substring(0, 4000)
}
```

### 3. Reliability: Message Deduplication

```sql
-- Add to migration
CREATE TABLE tenant_{name}.processed_whatsapp_messages (
  message_id VARCHAR(100) PRIMARY KEY,
  contact_id UUID REFERENCES whatsapp_contacts(id),
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cleanup job (run daily)
DELETE FROM processed_whatsapp_messages 
WHERE processed_at < NOW() - INTERVAL '24 hours';
```

### 4. Reliability: Graceful Degradation

```typescript
const FALLBACK_MESSAGES = {
  ar: {
    ai_error: "عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.",
    rate_limited: "شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.",
    session_expired: "مرحباً مجدداً! كيف يمكنني مساعدتك اليوم؟"
  }
}

// In webhook handler
try {
  const aiResponse = await callAIChatRag(...)
  await provider.sendTextMessage(contact.phone, aiResponse.message)
} catch (error) {
  console.error('AI processing failed', error)
  await provider.sendTextMessage(contact.phone, FALLBACK_MESSAGES.ar.ai_error)
  // Queue for agent review
  await createEscalationTicket(contact, message, error)
}
```

### 5. Agent Interface: WhatsApp Conversation View

New component for agents to view and reply to WhatsApp conversations:

```tsx
// apps/admin/components/whatsapp/whatsapp-conversation-panel.tsx

interface WhatsAppConversationPanelProps {
  ticketId: string
  contactId: string
}

export function WhatsAppConversationPanel({ ticketId, contactId }: Props) {
  // Features:
  // - View full WhatsApp conversation history
  // - Real-time message updates
  // - Reply text input with send button
  // - Message delivery status indicators
  // - Contact info header (phone, auth status)
}
```

### 6. Agent Reply via WhatsApp

```typescript
// API route: apps/admin/app/api/agent/whatsapp/send/route.ts

export async function POST(request: NextRequest) {
  const { ticketId, contactId, message } = await request.json()
  
  // Verify agent has permission for this ticket
  const agent = await getAuthenticatedAgent(request)
  const ticket = await getTicket(ticketId)
  
  if (ticket.assigned_to !== agent.id && agent.role !== 'manager') {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }
  
  // Get contact and tenant config
  const contact = await getWhatsAppContact(contactId)
  const provider = await getProviderForTenant(ticket.tenant_id)
  
  // Send message
  const result = await provider.sendTextMessage(contact.phone_number, message)
  
  // Store in chat history
  await storeChatMessage({
    tenant_id: ticket.tenant_id,
    session_id: contact.current_session_id,
    role: 'agent',
    content: message,
    agent_id: agent.id
  })
  
  // Add ticket comment
  await addTicketComment({
    ticket_id: ticketId,
    user_id: agent.id,
    content: `[واتساب] ${message}`,
    is_internal: false
  })
  
  return NextResponse.json({ success: true, messageId: result.messageId })
}
```

### 7. Ticket Source Tracking

```sql
-- Add to tickets table
ALTER TABLE tenant_{name}.tickets 
ADD COLUMN IF NOT EXISTS source VARCHAR(20) DEFAULT 'web'
  CHECK (source IN ('web', 'whatsapp', 'email', 'phone', 'api'));

-- Index for filtering
CREATE INDEX IF NOT EXISTS idx_tickets_source ON tenant_{name}.tickets(source);
```

### 8. Proactive Status Notifications

```typescript
// Trigger on ticket status change
// Add to existing ticket update logic or as database trigger

async function notifyCustomerOnTicketUpdate(
  ticket: Ticket, 
  newStatus: string,
  agentComment?: string
) {
  // Only for WhatsApp-originated tickets
  if (ticket.source !== 'whatsapp') return
  
  const contact = await getContactByTicketMetadata(ticket)
  if (!contact) return
  
  const statusMessages: Record<string, string> = {
    'in_progress': `تذكرتك #${ticket.ticket_number} قيد المعالجة الآن.`,
    'pending': `نحتاج معلومات إضافية لتذكرتك #${ticket.ticket_number}. ${agentComment || ''}`,
    'resolved': `تم حل تذكرتك #${ticket.ticket_number}. شكراً لتواصلك معنا!`,
    'closed': `تم إغلاق تذكرتك #${ticket.ticket_number}.`
  }
  
  const message = statusMessages[newStatus]
  if (message) {
    await sendWhatsAppNotification(contact, message)
  }
}
```

---

## Updated Implementation Timeline

| Phase | Duration | Components |
|-------|----------|------------|
| **Phase 1: Database** | 3-4 hours | Migrations, RPC functions, message dedup table, ticket source column |
| **Phase 2: Provider Layer** | 3-4 hours | Interface, WAHA provider, signature verification |
| **Phase 3: Edge Functions** | 5-6 hours | whatsapp-webhook (with dedup, fallbacks), whatsapp-send |
| **Phase 4: AI Chat Updates** | 3-4 hours | Channel support, status notifications trigger |
| **Phase 5: Agent UI** | 5-6 hours | WhatsApp conversation panel, agent reply API |
| **Phase 6: Admin UI** | 4-5 hours | Configuration page, WAHA status dashboard |
| **Phase 7: Testing** | 4-5 hours | E2E testing, security testing, multi-tenant |
| **Total** | **27-34 hours** | |

---

## Deployment Checklist

### Pre-Deployment
- [ ] Deploy WAHA to Render
- [ ] Configure Supabase Vault secrets
- [ ] Run database migrations
- [ ] Deploy edge functions
- [ ] Configure WAHA webhook URL

### WAHA Setup on Render
```yaml
# render.yaml
services:
  - type: web
    name: waha-whatsapp
    runtime: docker
    dockerfilePath: ./Dockerfile
    envVars:
      - key: WHATSAPP_API_KEY
        sync: false
      - key: WHATSAPP_RESTART_ALL_SESSIONS
        value: "true"
      - key: WHATSAPP_LOG_LEVEL
        value: "info"
    disk:
      name: waha-sessions
      mountPath: /app/.sessions
      sizeGB: 1
```

### Post-Deployment Verification
- [ ] Create test WAHA session
- [ ] Scan QR code to link phone
- [ ] Send test message, verify AI response
- [ ] Create ticket via WhatsApp
- [ ] Agent reply via admin panel
- [ ] Verify delivery status tracking
- [ ] Test error fallback messages

---

## Final Architecture Summary

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                    FINAL WHATSAPP INTEGRATION ARCHITECTURE                       │
└─────────────────────────────────────────────────────────────────────────────────┘

                              CUSTOMER FLOW
                              
    Customer          WAHA (Render)        Supabase Edge          HSA Admin
    WhatsApp              │                    │                      │
        │                 │                    │                      │
        │─── Message ────▶│───── Webhook ─────▶│                      │
        │                 │                    │                      │
        │                 │                    │── Verify Signature   │
        │                 │                    │── Deduplicate        │
        │                 │                    │── Resolve Contact    │
        │                 │                    │── Call AI Chat RAG   │
        │                 │                    │                      │
        │◀── AI Reply ───│◀─── Send Text ────│                      │
        │                 │                    │                      │
        │                 │                    │── Store Messages     │
        │                 │                    │── Update Session     │
        │                 │                    │── Create Ticket?     │
        │                 │                    │                      │
        
                              AGENT FLOW
                              
        │                 │                    │                      │
        │                 │                    │      Agent views     │
        │                 │                    │◀─── WhatsApp panel ──│
        │                 │                    │                      │
        │                 │                    │      Agent replies   │
        │◀── Agent Msg ──│◀─── Send Text ────│◀──────────────────────│
        │                 │                    │                      │
        
                         STATUS NOTIFICATIONS
                         
        │                 │                    │      Status change   │
        │◀── Update Msg ─│◀─── Send Text ────│◀──────────────────────│
        │                 │                    │                      │
```

