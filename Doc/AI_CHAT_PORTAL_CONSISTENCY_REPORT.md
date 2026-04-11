# AI Chat Portal & Integration Consistency Report

## Executive Summary

This report analyzes the internal AI chat portal (`manager-ai-conversations`), the enhanced `ai-chat-rag` edge function, the legacy `ai-chat` edge function, and the WhatsApp webhook/send integrations. The goal is to identify inconsistencies, gaps, and areas where the system is not fully leveraging the updated `ai-chat-rag` capabilities.

**Overall Assessment:** The WhatsApp webhook → ai-chat-rag integration is **well-architected** at the core level (correct parameters, session management, message deduplication). However, there are **12 significant gaps** where the webhook and portal do not consume the rich data that ai-chat-rag now returns, and **3 critical issues** related to the legacy `ai-chat` function coexistence and message storage inconsistencies.

---

## 1. Component Architecture Overview

### 1.1 ai-chat-rag Edge Function (5,901 lines)

**Location:** `supabase/functions/ai-chat-rag/index.ts`

The fully migrated and enhanced AI function. Key capabilities:

- **Multi-provider AI** — Gemini, Groq, OpenAI, Anthropic with automatic fallback
- **Conversation State Machine** — 7 phases: greeting → problem_discovery → info_gathering → solution_offering → confirmation → resolution → escalation
- **Entity Extraction** — Phone numbers, room numbers, dates, times, customer names
- **Smart Context Selection** — Embedding-based relevance scoring for conversation history
- **Knowledge Base (RAG)** — Vector search with configurable match count/threshold
- **Feature Toggles** — 20+ DB-driven toggles (conversationState, entityExtraction, knowledgeBase, ticketCreation, etc.)
- **Channel-Aware Formatting** — Response formatting per channel with message splitting
- **Ticket Analysis** — Smart confirmation detection, duplicate checking, auto-creation
- **Anti-Hallucination** — Response validation, grounding checks, content filtering
- **Auto-Escalation** — Turn count and sentiment-based
- **DB-Driven Configuration** — All settings from `ai-settings-loader.ts` (1,006 lines)

**Request Interface (`ChatRequest`):**

```
message, tenant_id, session_id, ticket_id, user_id, context, channel, analyze_for_ticket, context_toggles
```

**Response Fields (JSON):**

```
message, sources, session_id, ticket_suggestion, similar_tickets, multi_problem,
conversation_phase, intent_classification, structured_response, auto_escalated,
context_toggles, response_chunks, channel_hints, ai_config_used
```

### 1.2 ai-chat Edge Function (287 lines) — LEGACY

**Location:** `supabase/functions/ai-chat/index.ts`

A simpler, older function that:

- Uses only OpenAI `gpt-4` (hardcoded)
- Fetches history from `chat_messages` table via direct query
- Has basic system prompt based on tenant name + user role
- No state machine, entity extraction, RAG, or feature toggles
- Uses environment variable API key (not DB-driven)
- No channel awareness or formatting
- Stores messages via direct `supabase.from('chat_messages').insert()`

### 1.3 Manager AI Conversations Portal (2,082 lines)

**Location:** `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`

A monitoring and management portal that:

- Lists conversations via `get_unified_conversations` RPC
- Shows conversation detail via `get_conversation_detail` + `get_conversation_messages` RPCs
- Has real-time subscriptions (list + detail level)
- Supports human takeover (Phase 7) with optimistic UI updates
- Sends agent replies via platform-specific send edge functions
- Supports WhatsApp template picker for closed messaging windows
- Offers message search, CSV export, escalation to ticket, internal notes
- AI quality scoring (thumbs up/down)
- Contact tier badges, messaging window indicator, tags

**Key Point:** The portal is a **read-only monitoring + human intervention tool**. It does NOT initiate AI conversations — it observes conversations started from social channels or web.

### 1.4 WhatsApp Webhook (1,196 lines)

**Location:** `supabase/functions/whatsapp-webhook/index.ts`

Receives incoming WhatsApp messages and:

- Supports WAHA, Meta Cloud, Twilio providers
- Uses async processing via `EdgeRuntime.waitUntil()` for fast 200 OK acknowledgment
- Implements atomic message deduplication (`try_claim_message`)
- Resolves contacts with auth tier detection (anonymous/recognized/authenticated)
- Manages sessions via `create_whatsapp_session` RPC
- Checks session mode (ai/human/paused) before calling AI
- **Calls ai-chat-rag** via HTTP with correct parameters
- Handles ticket creation from AI suggestions
- Auto-tags contact interests, auto-recognizes contacts

### 1.5 WhatsApp Send (566 lines)

**Location:** `supabase/functions/whatsapp-send/index.ts`

Sends outbound WhatsApp messages:

- Supports text and template messages
- Rate limiting and message queuing
- Stores agent messages in `chat_messages`
- Template usage tracking and contact message logging
- Session/contact linkage for template reopens

### 1.6 Social Conversations API Routes

**Location:** `apps/admin/app/api/manager/social-conversations/`

| Route                                         | Purpose                                            |
| --------------------------------------------- | -------------------------------------------------- |
| `route.ts` (GET)                              | List conversations via `get_unified_conversations` |
| `[sessionId]/route.ts` (GET)                  | Detail + messages via RPCs                         |
| `[sessionId]/send/route.ts` (POST)            | Send via platform edge functions                   |
| `[sessionId]/takeover/route.ts` (POST/DELETE) | Human takeover management                          |
| `[sessionId]/escalate/route.ts` (POST)        | Escalate to ticket                                 |
| `[sessionId]/note/route.ts` (POST)            | Internal notes                                     |
| `[sessionId]/tags/route.ts`                   | Tag management                                     |
| `search/route.ts`                             | Message search                                     |
| `export/route.ts`                             | CSV export                                         |

---

## 2. Integration Analysis: WhatsApp Webhook → ai-chat-rag

### 2.1 What Works Correctly ✅

| Aspect                | Status | Details                                                                                                                                  |
| --------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Channel parameter     | ✅     | Passes `channel: 'whatsapp'` correctly                                                                                                   |
| Context object        | ✅     | Includes `contact_tier`, `contact_id`, `platform`, `auth_status`, `recognized_tags`, `customer_name`, `customer_email`, `recent_tickets` |
| analyze_for_ticket    | ✅     | Set to `true` for automatic ticket creation                                                                                              |
| Session management    | ✅     | Uses `create_whatsapp_session` RPC; ai-chat-rag trusts social channel sessions                                                           |
| Message deduplication | ✅     | Atomic claim before processing                                                                                                           |
| Human mode bypass     | ✅     | Checks session mode before calling AI; stores user msg directly in human/paused mode                                                     |
| User message storage  | ✅     | In AI mode, trusts ai-chat-rag to store (avoids duplicates)                                                                              |
| Ticket creation       | ✅     | Handles `ticket_suggestion.should_create_ticket` from response                                                                           |
| Error fallback        | ✅     | Sends fallback message + creates escalation ticket on AI failure                                                                         |
| User ID synthesis     | ✅     | Uses `whatsapp:{contact_id}` for unauthenticated contacts                                                                                |

### 2.2 Gaps in Webhook ↔ ai-chat-rag Integration ⚠️

#### GAP-01: Response Chunks Not Used (Severity: MEDIUM)

**ai-chat-rag returns:** `response_chunks` — an array of pre-split message chunks for platforms with message length limits.
**Webhook does:** Sends the entire `responseText` as a single message via `provider.sendTextMessage(replyTo, responseText)`.
**Impact:** Long AI responses may be cut off or display poorly on WhatsApp (4096 char limit per message).
**Fix:** Iterate over `response_chunks` when available, sending each chunk sequentially with a small delay.

#### GAP-02: No Humanization Layer (Severity: HIGH)

**ai-chat-rag returns:** `channel_hints.typing_indicator_enabled`, `channel_hints.response_delay_min_ms`, `channel_hints.response_delay_max_ms`
**Webhook does:** Sends response immediately with no typing indicator or delay.
**Impact:** Instant bot responses increase WhatsApp ban risk. Meta's anti-spam systems flag accounts that respond faster than humanly possible.
**Fix:** Before sending, call `provider.sendSeen()` → wait → call `provider.startTyping()` → wait `response_delay_min_ms` to `response_delay_max_ms` → send response.

#### GAP-03: Auto-Escalation Flag Ignored (Severity: MEDIUM)

**ai-chat-rag returns:** `auto_escalated: true` when turn-count or negative-sentiment escalation triggers.
**Webhook does:** Nothing — the escalation message is appended to the text, but the session mode is NOT changed to `human`.
**Impact:** The AI appends "سأقوم بتحويلك لأحد ممثلي خدمة العملاء" but continues responding as AI in subsequent messages. The promise of human handoff is broken.
**Fix:** When `auto_escalated === true`, call the session mode update RPC to switch to `human` or `paused` mode.

#### GAP-04: Ticket Suggestion Interface Mismatch (Severity: LOW)

**ai-chat-rag returns:** Full ticket suggestion with `subcategory_id`, `subcategory_name`, `category_name`, `priority_id`, `priority_name`, `confidence`, `reasoning`, `missing_info`.
**Webhook's `AIResponse.ticket_suggestion` interface:** Only defines `should_create_ticket`, `subject`, `description`, `category_id`, `priority`, `problem_summary`.
**Impact:** The webhook's `handleTicketSuggestion` does an extra DB query to resolve priority when `priority_id` is already in the response. `subcategory_id` (more specific than `category_id`) is lost.
**Fix:** Update the `AIResponse` interface to include all fields and use them in `handleTicketSuggestion`.

#### GAP-05: Delivery Status Update Uses Raw SQL (Severity: LOW)

**Current:** `execute_sql` with `UPDATE ${schemaName}.chat_messages SET external_message_id = $1 ...`
**Risk:** Relies on `ORDER BY created_at DESC LIMIT 1` which could update the wrong message if two assistant messages are stored close together.
**Fix:** Use a dedicated RPC like `update_message_delivery_status` that matches by session_id + role + most recent without external_message_id.

#### GAP-06: Structured Response Metadata Not Used (Severity: LOW)

**ai-chat-rag returns:** `structured_response.suggested_action`, `action_confidence`, `needs_clarification`, `detected_sentiment`
**Webhook does:** Ignores entirely.
**Impact:** Opportunities missed for:

- Logging sentiment trends per contact
- Triggering proactive alerts to managers for angry customers
- Adjusting response strategy based on confidence

---

## 3. Integration Analysis: Portal ↔ ai-chat-rag

### 3.1 What Works Correctly ✅

| Aspect               | Status | Details                                                          |
| -------------------- | ------ | ---------------------------------------------------------------- |
| Conversation listing | ✅     | Uses unified RPC, supports all channels                          |
| Real-time updates    | ✅     | Supabase realtime subscriptions for list + detail                |
| Message display      | ✅     | Shows user, assistant, agent, system messages with correct roles |
| Human takeover       | ✅     | Atomic with conflict handling, optimistic updates, mode changes  |
| Agent send           | ✅     | Routes through platform-specific send edge functions correctly   |
| Template support     | ✅     | Template picker for closed WhatsApp windows                      |
| Messaging window     | ✅     | Tracks 24h window, unlocks on user message                       |
| Contact tiers        | ✅     | Displays tier badges (anonymous/recognized/authenticated)        |
| Export/search        | ✅     | CSV export, cross-session message search                         |

### 3.2 Gaps in Portal ↔ ai-chat-rag ⚠️

#### GAP-07: Rich AI Metadata Not Displayed (Severity: MEDIUM)

The portal displays messages as plain text but doesn't visualize any of the rich metadata that ai-chat-rag returns:

| ai-chat-rag Field                        | Portal Usage           | Opportunity                                                   |
| ---------------------------------------- | ---------------------- | ------------------------------------------------------------- |
| `conversation_phase`                     | ❌ Not shown           | Show phase badge (greeting, info_gathering, etc.) per session |
| `intent_classification`                  | ❌ Not shown           | Show intent + confidence on each user message                 |
| `structured_response.detected_sentiment` | ❌ Not shown           | Sentiment indicator (emoji/color) on AI responses             |
| `structured_response.suggested_action`   | ❌ Not shown           | Action badge (answer, escalate, create_ticket)                |
| `multi_problem`                          | ❌ Not shown           | Multi-problem indicator for complex conversations             |
| `similar_tickets`                        | ❌ Not shown           | Duplicate ticket warnings                                     |
| `context_toggles`                        | ❌ Not shown           | Which features were active (debugging aid)                    |
| `ai_config_used`                         | ❌ Not shown           | Provider/model/tier used (debugging aid)                      |
| `sources`                                | ❌ Not shown in detail | KB article references used for the response                   |

**Impact:** Managers lack visibility into AI decision-making, making quality assurance harder.
**Fix:** Store metadata in `chat_messages.metadata` column and display in the portal's message detail view.

#### GAP-08: No Web Channel AI Chat (Severity: INFO)

The portal is purely a monitoring tool. There is no web-based chat interface where a user can directly converse with ai-chat-rag via `channel: 'web'`. This may be by design (web chat handled elsewhere), but worth confirming.

---

## 4. Critical Issues

### CRITICAL-01: Legacy `ai-chat` Function Still Exists

**Location:** `supabase/functions/ai-chat/index.ts`

The old `ai-chat` function (287 lines) still exists alongside `ai-chat-rag` (5,901 lines). If any part of the system still calls `ai-chat` instead of `ai-chat-rag`, those conversations will:

| Feature            | ai-chat (old)        | ai-chat-rag (new)                                       |
| ------------------ | -------------------- | ------------------------------------------------------- |
| AI Providers       | OpenAI gpt-4 only    | Gemini, Groq, OpenAI, Anthropic with fallback           |
| API Key            | Environment variable | DB-driven with rotation + cooldown                      |
| RAG/Knowledge Base | ❌ None              | ✅ Vector search                                        |
| State Machine      | ❌ None              | ✅ 7-phase conversation flow                            |
| Entity Extraction  | ❌ None              | ✅ Names, phones, dates, rooms                          |
| Feature Toggles    | ❌ None              | ✅ 20+ DB-driven toggles                                |
| Channel Awareness  | ❌ None              | ✅ Channel-specific formatting                          |
| Rate Limiting      | ❌ None              | ✅ Multi-layer (DoS, per-minute, per-hour, per-contact) |
| Quota Management   | ❌ None              | ✅ Daily/monthly/token quotas                           |
| Ticket Creation    | ❌ Basic analysis    | ✅ Smart confirmation + duplicate detection             |
| Content Filtering  | ❌ None              | ✅ Configurable filter levels                           |
| Anti-Hallucination | ❌ None              | ✅ Response validation + grounding rules                |
| Message Storage    | Direct INSERT        | RPC `store_chat_message`                                |

**Recommendation:** Audit all callers of `ai-chat` and migrate them to `ai-chat-rag`. Then deprecate/remove `ai-chat`.

### CRITICAL-02: Message Storage Inconsistency

Messages are stored through **4 different methods** across the system:

| Component                            | Storage Method                            | Role Values         | Channel Field    |
| ------------------------------------ | ----------------------------------------- | ------------------- | ---------------- |
| ai-chat-rag                          | `store_chat_message` RPC                  | `user`, `assistant` | ✅ Set correctly |
| ai-chat (legacy)                     | `supabase.from('chat_messages').insert()` | `user`, `assistant` | ❌ Not set       |
| whatsapp-webhook (human/paused mode) | `execute_sql` direct INSERT               | `user`              | ✅ `'whatsapp'`  |
| whatsapp-send (agent replies)        | `execute_sql` direct INSERT               | `agent`             | ❌ Not in INSERT |

**Issues:**

1. `ai-chat` doesn't set a `channel` field — messages lack channel attribution.
2. `whatsapp-send`'s `storeAgentMessage` doesn't include `channel` in the INSERT columns.
3. Direct SQL INSERTs bypass any triggers or validation that the `store_chat_message` RPC may have.
4. Metadata format varies: ai-chat-rag uses `p_sources`, whatsapp-send uses `metadata` JSON, ai-chat stores nothing.

**Recommendation:** Standardize all message storage to use `store_chat_message` RPC (or a unified variant that supports all roles including `agent` and `system`).

### CRITICAL-03: Session Timeout Discrepancy

| Component         | Default Timeout                                                   | Source    |
| ----------------- | ----------------------------------------------------------------- | --------- |
| ai-chat-rag (web) | `channel.sessionTimeoutMinutes` or 1440 min (24h)                 | DB config |
| whatsapp-webhook  | `channelConfig.auth_settings.session_timeout_minutes` or 1440 min | DB config |
| ai-chat (legacy)  | ❌ No session management                                          | N/A       |

The legacy `ai-chat` function has no concept of sessions — it just loads the last N messages from `chat_messages` for the given `session_id`. If a caller passes a stale session_id, the old function will happily use it without timeout validation.

---

## 5. Data Flow Diagrams

### 5.1 WhatsApp Message Flow (AI Mode)

```
Customer → WhatsApp → WAHA/Meta → whatsapp-webhook
  │
  ├── 1. tryClaimMessage (dedup)
  ├── 2. Return 200 OK immediately
  ├── 3. resolveContact → contact_id, auth_status
  ├── 4. getOrCreateSession → session_id
  ├── 5. getSessionMode → 'ai'
  ├── 6. buildAIContext → { channel, contact_tier, ... }
  ├── 7. callAIChatRag(tenant_id, session_id, user_id, message, context)
  │       │
  │       └── ai-chat-rag:
  │           ├── store_chat_message (user)
  │           ├── loadAIConfig + loadGlobalProviders
  │           ├── Parallel fetch (KB, history, profile, categories, etc.)
  │           ├── State machine + entity extraction
  │           ├── AI completion (multi-provider fallback)
  │           ├── Post-processing (formatting, filtering, escalation)
  │           ├── store_chat_message (assistant)
  │           ├── Ticket analysis (if applicable)
  │           └── Return { message, ticket_suggestion, response_chunks, ... }
  │
  ├── 8. provider.sendTextMessage(response)    ← GAP-01: ignores response_chunks
  │                                             ← GAP-02: no typing/delay
  ├── 9. Update delivery status (raw SQL)       ← GAP-05
  ├── 10. handleTicketSuggestion (if any)       ← GAP-04: partial fields
  ├── 11. Auto-tag interests
  └── 12. Auto-recognize contact
```

### 5.2 Human Takeover Send Flow

```
Manager → Portal UI → /api/manager/social-conversations/[sessionId]/send
  │
  ├── 1. get_conversation_detail → channel, contact, window_open
  ├── 2. Map channel → edge function (whatsapp-send, messenger-send, etc.)
  ├── 3. Build payload (message, template if needed, agent_id, session_id)
  ├── 4. Fetch edge function with service_role key
  │       │
  │       └── whatsapp-send:
  │           ├── Validate + get channel config
  │           ├── Resolve phone number
  │           ├── Check rate limits
  │           ├── provider.sendTextMessage / sendTemplateMessage
  │           ├── storeAgentMessage (execute_sql)     ← CRITICAL-02
  │           ├── Track template usage
  │           └── Return { success, message_id }
  │
  └── 5. Return result to portal
```

---

## 6. Recommendations

### Priority 0 — Must Fix (Before production)

| #    | Issue                        | Action                                                        | Files                                      |
| ---- | ---------------------------- | ------------------------------------------------------------- | ------------------------------------------ |
| P0-1 | Legacy `ai-chat` coexistence | Audit all callers, migrate to `ai-chat-rag`, deprecate        | `supabase/functions/ai-chat/index.ts`      |
| P0-2 | No humanization in webhook   | Add typing indicators + response delay using `channel_hints`  | `whatsapp-webhook/index.ts` lines 454-455  |
| P0-3 | Auto-escalation not enforced | Switch session mode to `human` when `auto_escalated === true` | `whatsapp-webhook/index.ts` after line 470 |

### Priority 1 — High Value (1-3 days)

| #    | Issue                           | Action                                                                 | Files                                                 |
| ---- | ------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- |
| P1-1 | Response chunks not used        | Send `response_chunks` sequentially instead of single message          | `whatsapp-webhook/index.ts` lines 454-455             |
| P1-2 | Message storage inconsistency   | Migrate all stores to unified `store_chat_message` RPC                 | `whatsapp-webhook/index.ts`, `whatsapp-send/index.ts` |
| P1-3 | Ticket suggestion fields        | Update webhook `AIResponse` interface to match full ai-chat-rag output | `whatsapp-webhook/index.ts` lines 883-901             |
| P1-4 | Portal: show conversation phase | Display `conversation_phase` badge in conversation detail header       | `manager-ai-conversations/page.tsx`                   |

### Priority 2 — Medium Value (3-5 days)

| #    | Issue                            | Action                                                                | Files                                     |
| ---- | -------------------------------- | --------------------------------------------------------------------- | ----------------------------------------- |
| P2-1 | Portal: AI metadata display      | Show intent, sentiment, sources in message detail view                | `manager-ai-conversations/page.tsx`       |
| P2-2 | Portal: AI config transparency   | Show provider/model/tier in conversation info panel                   | `manager-ai-conversations/page.tsx`       |
| P2-3 | Delivery status update           | Replace raw SQL with dedicated RPC                                    | `whatsapp-webhook/index.ts` lines 461-469 |
| P2-4 | Portal: duplicate ticket warning | Show `similar_tickets` alert when viewing ticket-linked conversations | `manager-ai-conversations/page.tsx`       |

### Priority 3 — Nice to Have

| #    | Issue                       | Action                                                    | Files                       |
| ---- | --------------------------- | --------------------------------------------------------- | --------------------------- |
| P3-1 | Structured response logging | Store `structured_response` metadata for analytics        | `whatsapp-webhook/index.ts` |
| P3-2 | Sentiment trending          | Track detected_sentiment per contact for proactive alerts | New analytics module        |
| P3-3 | Feature toggle visibility   | Show which toggles were active per message (debugging)    | Portal UI                   |

---

## 7. Web Channel Integration (Completed)

### 7.1 Overview

A new **web channel** has been added to the AI chat system, enabling `ai-chat-rag` to serve both authenticated customer portal users and anonymous landing page visitors via a floating chat widget. The legacy `ai-chat` edge function has been **deleted**.

### 7.2 Changes Summary

| Component                       | File(s)                                                                     | Change                                                                                                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **API Routes (authenticated)**  | `app/api/chat/rag/route.ts`, `app/api/chat/rag/stream/route.ts`             | Pass `channel: 'web'` and enhanced context to `ai-chat-rag`                                                                                                                            |
| **API Routes (public/visitor)** | `app/api/public/chat/config/route.ts`, `send/route.ts`, `stream/route.ts`   | New public endpoints for unauthenticated visitor chat via service role key                                                                                                             |
| **SQL Migration**               | `supabase/migrations/20260410_web_chat_channel.sql`                         | Adds `web_chat_settings` JSONB to `landing_page_configs`, creates `get_web_chat_config` + `create_web_session` RPCs, inserts default web channel in `messaging_channels`, adds indexes |
| **Types**                       | `lib/types/landing-page.ts`                                                 | Added `WebChatSettings` interface + `WEB_CHAT_SETTINGS_DEFAULTS` + `web_chat_settings` field on `LandingPageConfig`                                                                    |
| **Landing Page Chat Widget**    | `components/landing/sections/LandingChatWidget.tsx`                         | Visitor-facing floating chat widget with SSE streaming, theme-aware styling, rate limiting, localStorage session/visitor ID                                                            |
| **Landing Page Renderer**       | `app/landing/[tenantSlug]/page.tsx`, `components/landing/sections/index.ts` | Integrated `LandingChatWidget` after footer, exported from barrel                                                                                                                      |
| **Admin Chat Settings Editor**  | `components/tenants/tabs/landing-page/web-chat-settings.tsx`                | React form for configuring widget appearance (position, icon, colors, messages, toggles) with zod validation                                                                           |
| **Landing Page Admin Tab**      | `components/tenants/tabs/landing-page-tab.tsx`                              | Added "المحادثة" (Chat) tab rendering `WebChatSettingsEditor`                                                                                                                          |
| **Integrations Tab**            | `components/tenants/tabs/integrations-tab.tsx`                              | Added web channel card with status fetch from `channel-status` API                                                                                                                     |
| **Web Channel Config Dialog**   | `components/web-chat/web-chat-config-dialog.tsx`                            | Admin dialog for web channel enable/disable, access control, rate limits, session timeout                                                                                              |
| **Customer Shell**              | `app/(customer)/customer-shell.tsx`                                         | ChatWidget now conditionally rendered based on web channel `is_enabled` + `show_on_customer_portal` config                                                                             |
| **Legacy Deletion**             | `supabase/functions/ai-chat/`                                               | Deleted legacy `ai-chat` edge function                                                                                                                                                 |

### 7.3 Architecture

```
┌─────────────────────────────────────┐
│        Landing Page (Visitor)       │
│  LandingChatWidget → /api/public/   │
│  chat/stream (SSE) → ai-chat-rag   │
│  Identity: UUID in localStorage     │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│     Customer Portal (Authenticated) │
│  ChatWidget → /api/chat/rag/stream  │
│  → ai-chat-rag (channel: 'web')    │
│  Identity: Supabase auth user       │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│      Admin Configuration            │
│  Integrations Tab: enable/disable   │
│  LP Editor Chat Tab: widget style   │
│  WebChatConfigDialog: access/rates  │
└─────────────────────────────────────┘
```

### 7.4 Resolved Issues from Original Report

| Issue                                       | Resolution                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **CRITICAL-01: Legacy ai-chat coexistence** | ✅ Deleted — all web chat now uses `ai-chat-rag` exclusively                                  |
| **Portal uses legacy ai-chat**              | ✅ Both `/api/chat/rag` and `/api/chat/rag/stream` now pass `channel: 'web'` to `ai-chat-rag` |
| **No web channel in messaging_channels**    | ✅ Migration inserts default web channel for all tenant schemas                               |
| **No visitor/anonymous chat support**       | ✅ Public API routes + `create_web_session` RPC + visitor UUID                                |

---

## 8. File Reference

| File                                                                        | Lines | Role                                 |
| --------------------------------------------------------------------------- | ----- | ------------------------------------ |
| `supabase/functions/ai-chat-rag/index.ts`                                   | 5,901 | Enhanced AI chat (primary)           |
| `supabase/functions/ai-chat-rag/ai-settings-loader.ts`                      | 1,006 | AI config/settings loader            |
| `supabase/functions/ai-chat/`                                               | —     | **DELETED** — Legacy AI chat removed |
| `supabase/functions/whatsapp-webhook/index.ts`                              | 1,196 | WhatsApp incoming handler            |
| `supabase/functions/whatsapp-send/index.ts`                                 | 566   | WhatsApp outbound sender             |
| `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`                | 2,082 | Portal UI                            |
| `apps/admin/app/api/manager/social-conversations/route.ts`                  | 90    | List API                             |
| `apps/admin/app/api/manager/social-conversations/[sessionId]/route.ts`      | 93    | Detail API                           |
| `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts` | 159   | Send API                             |

---

_Report generated from source code analysis. All line numbers reference current codebase state._
