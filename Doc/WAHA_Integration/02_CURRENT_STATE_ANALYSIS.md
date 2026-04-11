# 02 — Current State Analysis

## Architecture Overview

The HSA WhatsApp integration follows a clean **provider abstraction pattern**:

```
┌─────────────────────────────────────────────────────────┐
│                    Admin UI (Next.js)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │ WhatsApp     │  │ AI Convo     │  │ Broadcasts    │  │
│  │ Config Dialog│  │ Manager Page │  │ Manager Page  │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬────────┘  │
│         │                 │                  │           │
│  ┌──────┴─────────────────┴──────────────────┴────────┐  │
│  │          API Routes (Next.js Route Handlers)       │  │
│  │  /api/manager/social-conversations/                │  │
│  │  /api/broadcasts/                                  │  │
│  │  /api/agent/whatsapp/session-status|qr-code|send   │  │
│  └──────────────────────┬─────────────────────────────┘  │
└─────────────────────────┼────────────────────────────────┘
                          │ HTTP (Supabase Edge Function calls)
┌─────────────────────────┼────────────────────────────────┐
│              Supabase Edge Functions                      │
│  ┌──────────────────┐  ┌──────────────────┐              │
│  │ whatsapp-webhook │  │ whatsapp-send    │              │
│  │ (incoming msgs)  │  │ (outgoing msgs)  │              │
│  └────────┬─────────┘  └────────┬─────────┘              │
│           │                     │                        │
│  ┌────────┴─────────────────────┴─────────┐              │
│  │    _shared/whatsapp-providers/         │              │
│  │  ┌─────────┐ ┌──────┐ ┌────────┐      │              │
│  │  │ waha.ts │ │meta.ts│ │twilio.ts│     │              │
│  │  └────┬────┘ └───┬──┘ └────┬───┘      │              │
│  │       │          │         │           │              │
│  │  ┌────┴──────────┴─────────┴───┐       │              │
│  │  │  types.ts (WhatsAppProvider │       │              │
│  │  │  interface + utilities)     │       │              │
│  │  └─────────────────────────────┘       │              │
│  │  factory.ts (createProvider,           │              │
│  │  createProviderFromChannelConfig)      │              │
│  └────────────────────────────────────────┘              │
└──────────────────────────────────────────────────────────┘
                          │
                    External APIs
            ┌─────────────┼─────────────┐
            │             │             │
        WAHA Server   Meta Cloud   Twilio API
        (self-hosted) API (v21.0)
```

---

## File-by-File Analysis

### 1. Shared Provider Layer

#### `_shared/whatsapp-providers/types.ts` (377 lines)
- Defines `WhatsAppProvider` interface — the contract all providers must implement
- Core methods: `sendTextMessage`, `parseWebhookPayload`, `verifyWebhookSignature`
- Optional methods: `sendTemplateMessage`, `listMessageTemplates`, `getSessionStatus`, `startSession`, `stopSession`, `getQRCode`
- `ParsedMessage` struct includes: `messageId`, `from`, `to`, `text`, `hasMedia`, `mediaType`, `mediaUrl`, `rawChatId`
- `WebhookEventType` covers: `message`, `message.ack`, `message.reaction`, `session.status`, `qr`
- Utility functions: `normalizePhoneNumber` (Saudi-focused), `sanitizeMessageContent`, `FALLBACK_MESSAGES`

**Findings:**
- `ParsedMessage.mediaType` supports image/video/audio/document/location/contact — good coverage
- No support for polls, lists, buttons, reactions payloads in the parsed message
- `WebhookEventType` is missing: `group.*`, `label.*`, `presence.*`, `call.*`, `state-change`, `poll.*`
- `normalizePhoneNumber` is Saudi-centric — needs to support international numbers for WAHA

#### `_shared/whatsapp-providers/waha.ts` (511 lines)
- Implements `WAHAProvider` class
- **sendTextMessage**: Uses `POST /api/sendText` — correct WAHA endpoint
- **parseWebhookPayload**: Handles `message`, `message.ack`, `session.status`, `qr` events
- **Message parsing**: Handles both WEBJS (`from`/`to`/`body`) and NOWEB (`chatId`/`text`/`from_name`) formats
- **Session management**: `getSessionStatus`, `startSession`, `stopSession`, `getQRCode` — all implemented
- **verifyWebhookSignature**: **SECURITY ISSUE** — sync version only checks format (64-char hex), does NOT actually verify HMAC. Async version exists but isn't called by webhook handler.

**Critical Findings:**
1. **No media sending** — only `sendTextMessage` implemented. Missing: `sendImage`, `sendVideo`, `sendVoice`, `sendFile`, `sendPoll`, `sendLocation`, `sendContactCard`, `sendButtons`, `sendList`
2. **No media downloading** — `hasMedia` flag is parsed but no code to call `GET /api/files/{filename}` for media retrieval
3. **No presence/typing** — No `sendSeen`, `startTyping`, `stopTyping` calls (critical for ban avoidance)
4. **HMAC verification is broken** — `verifyWebhookSignature()` returns `true` if signature is 64 chars long, regardless of content
5. **startSession** sends empty webhook URL — config webhooks URL is `''`
6. **No reaction handling** — `message.reaction` event type exists in types but not parsed in waha.ts

#### `_shared/whatsapp-providers/factory.ts` (212 lines)
- `createProviderFromChannelConfig` maps DB config to provider instances
- `PROVIDER_FEATURES` matrix exists but is incomplete:
  - WAHA shows `mediaMessages: false` (marked "Phase 2") — needs to be enabled
  - WAHA shows `templateMessages: false` — correct (WAHA doesn't use Meta templates)
- `getProviderFromEnv()` provides fallback WAHA config from env vars

#### `_shared/whatsapp-providers/meta.ts` (17,709 bytes)
- Full Meta Cloud API implementation — sends text, templates, lists templates
- Uses Graph API v21.0
- Proper HMAC-SHA256 webhook verification

#### `_shared/channel-types.ts` (369 lines)
- WhatsApp channel config: `maxMessageLength: 4096`, `typingIndicatorSupported: false`
- **Issue**: `typingIndicatorSupported: false` for WhatsApp — should be `true` for WAHA (WAHA supports typing indicators via `POST /api/startTyping`)

---

### 2. Edge Functions

#### `whatsapp-webhook/index.ts` (1,196 lines)
- **Strengths:**
  - Fast acknowledgment pattern (200 OK → async processing via `EdgeRuntime.waitUntil`)
  - Atomic message deduplication via `tryClaimMessage` RPC
  - Contact resolution with auth tiers (anonymous → recognized → authenticated)
  - Session management (30-min timeout, configurable)
  - AI chat integration via `ai-chat-rag`
  - Ticket creation from AI suggestions
  - Auto-tagging contact interests
  - Auto-recognize anonymous contacts
  - Human takeover mode support (ai/human/paused)
  - Template delivery status tracking

- **Gaps for WAHA:**
  - No media message handling (images, voice, docs received via WAHA are ignored)
  - No `sendSeen` before processing (ban risk)
  - No typing indicator before response (ban risk)
  - No handling for group messages
  - No handling for `message.reaction` events
  - No handling for presence events
  - No handling for call events

#### `whatsapp-send/index.ts` (566 lines)
- Supports text and template message types
- Rate limiting with per-minute/hour/day limits
- Message queuing for reliability
- Template usage tracking and logging
- Agent message storage in chat history

- **Gaps for WAHA:**
  - No media sending (image, voice, video, document, location, contact)
  - No `sendSeen` / typing simulation before sending
  - No poll/list/button message types
  - Template messages return error for WAHA (`sendTemplateMessage` not implemented) — this is correct behavior since WAHA doesn't have Meta templates, but the error message could be more helpful

---

### 3. Admin UI Components

#### `whatsapp-config-dialog.tsx` (543 lines)
- Provider selector (WAHA / Meta Cloud / Twilio)
- WAHA-specific fields: server URL, API key, session name
- Meta-specific fields: Phone Number ID, Access Token, Business Account ID, Verify Token
- Session status polling with QR code display
- Enable/disable toggle

**Gaps:**
- No WAHA engine selection (NOWEB/WEBJS/GOWS)
- No webhook URL auto-configuration
- No WAHA health check display
- No WAHA storage configuration
- No proxy configuration for WAHA session

#### `whatsapp-session-controls.tsx` (187 lines)
- Start, stop, restart, delete session buttons
- Calls `/api/agent/whatsapp/session/{action}`
- Delete confirmation dialog

**Gaps:**
- No logout (different from stop — clears session auth)
- No session name display
- No engine type display

#### `whatsapp-conversation-panel.tsx` (476 lines)
- Chat bubble UI with delivery status icons (sent/delivered/read/failed)
- Real-time subscription via Supabase Realtime
- Agent reply input with send via `whatsapp-send`

**Gaps:**
- Text-only — no media message rendering (images, voice, video, documents)
- No typing indicator display
- No message reactions display
- No media send capability (attach image, voice, file)

#### `WhatsAppTemplatePreview.tsx` (191 lines)
- Renders WhatsApp-style template bubbles
- Supports header (text/image/video/document), body with params, footer, buttons
- Used in AI conversations and broadcast pages

---

### 4. Manager Pages

#### `manager-ai-conversations/page.tsx` (2,082 lines)
- Unified conversation list across all channels (WhatsApp, Messenger, Instagram, Telegram, TikTok)
- Platform-specific badges and icons
- Conversation detail modal with message history
- Human takeover mode (ai → human → ai)
- Template picker for closed-window messages
- Messaging window indicator
- Export, escalation, tagging, notes
- Contact tier management
- Real-time updates

**WAHA-specific gaps:**
- No indicator for WAHA vs Meta provider
- Messaging window indicator assumes Meta 24h window — WAHA has no window restriction
- Template picker forces template selection when "window closed" — unnecessary for WAHA
- No media message rendering in chat bubbles
- No typing/presence status display

#### `manager-broadcasts/page.tsx` (27,863 bytes)
- Broadcast list with status, stats, scheduling
- Multi-channel support (validates channel configs before send)

**WAHA-specific gaps:**
- Template validation assumes Meta templates — WAHA can send free-form to anyone
- No WAHA-specific broadcast options (e.g., send to groups)

---

### 5. API Routes

#### `social-conversations/route.ts`
- Lists unified conversations via `get_unified_conversations` RPC
- Pagination, filtering by channel/search/auth_status/date

#### `social-conversations/[sessionId]/send/route.ts`
- Sends messages through platform-specific edge functions
- Handles closed messaging window (requires template for WhatsApp)
- **WAHA gap:** Forces template when `window_open === false` — WAHA doesn't need this

#### `social-conversations/[sessionId]/takeover/route.ts`
- Atomic takeover/release via RPCs
- Concurrency protection

#### `broadcasts/route.ts`
- Creates broadcasts with multi-channel support
- Server-side validation of channel configs and templates
- **WAHA gap:** Template validation block assumes Meta templates exist
