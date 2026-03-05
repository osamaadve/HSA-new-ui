# Phase 7: Chat Management Enhancements — Requirements Specification

## Executive Summary

This document defines the requirements for Phase 7 enhancements to the Central Chat Management feature. These requirements address four critical areas discovered during production use:

1. **AI ↔ Human Mode Switching** — Proper state machine, webhook awareness, and conflict prevention
2. **Real-time UX Improvements** — Live updates across all UI surfaces
3. **Platform Messaging Policy Indicators** — Free window tracking, paid template awareness, cost visibility
4. **Additional UX Enhancements** — Typing indicators, read receipts, contact merge, conversation search

---

## 1. AI ↔ Human Mode Switching (Critical)

### 1.1 Problem Statement

The current takeover implementation has critical gaps:

- **Webhook handlers don't check `takeover_active`** — When a manager takes over, the AI still processes incoming messages and sends duplicate responses because `messenger-webhook`, `instagram-webhook`, `telegram-webhook`, `tiktok-webhook`, and `whatsapp-webhook` all call `callAIChatRag()` without checking the session's takeover state.
- **No concurrency protection** — Two managers could take over the same conversation simultaneously.
- **No session state column** — Takeover state is stored in JSONB `metadata` field, which is fragile and not queryable.
- **Webhook handlers don't notify the human agent** — When a customer sends a new message during takeover, the human agent isn't actively notified in the UI.
- **No auto-release timeout** — If a manager forgets to release, the conversation stays in human mode indefinitely.

### 1.2 Requirements

#### 1.2.1 Conversation Mode State Machine

Add a proper `mode` column to `chat_sessions`:

```
┌──────────┐   takeover    ┌──────────┐   release    ┌──────────┐
│    ai    │──────────────→│  human   │──────────────→│    ai    │
│  (auto)  │               │ (manual) │               │  (auto)  │
└──────────┘               └──────────┘               └──────────┘
                                │                          ↑
                                │    auto-release          │
                                │    (timeout/inactivity)  │
                                └──────────────────────────┘
```

**New column on `chat_sessions`:**
```sql
ALTER TABLE template.chat_sessions ADD COLUMN IF NOT EXISTS mode varchar(20) DEFAULT 'ai'
    CHECK (mode IN ('ai', 'human', 'paused'));
ALTER TABLE template.chat_sessions ADD COLUMN IF NOT EXISTS mode_changed_at timestamptz;
ALTER TABLE template.chat_sessions ADD COLUMN IF NOT EXISTS mode_changed_by uuid;
```

**Mode definitions:**
| Mode | AI Responds | Human Can Reply | Description |
|------|-------------|-----------------|-------------|
| `ai` | ✅ Yes | ❌ No | Default — AI handles all responses |
| `human` | ❌ No | ✅ Yes | Manager/agent has taken over |
| `paused` | ❌ No | ❌ No | Conversation paused (e.g., outside business hours) |

#### 1.2.2 Webhook Handler Changes (All 5 Platforms)

Every webhook handler (`messenger-webhook`, `instagram-webhook`, `telegram-webhook`, `tiktok-webhook`, `whatsapp-webhook`) must be updated:

```typescript
// BEFORE calling AI:
// 1. Get session with mode
const session = await getOrCreateSession(...)

// 2. Check mode
if (session.mode === 'human') {
    // Store the incoming user message (so human agent sees it)
    await storeMessage(supabase, schemaName, {
        sessionId: session.session_id,
        role: 'user',
        content: sanitizedText,
        channel: channelName,
    })
    // DO NOT call AI — skip callAIChatRag()
    // Optionally: fire a notification to the human agent
    console.log(`[${channelName}] Session in human mode, skipping AI`)
    return
}

if (session.mode === 'paused') {
    // Store message but don't respond
    await storeMessage(...)
    return
}

// 3. Only call AI in 'ai' mode
aiResponse = await callAIChatRag(...)
```

#### 1.2.3 Concurrency Protection

```sql
-- New RPC: Atomic takeover with conflict check
CREATE OR REPLACE FUNCTION template.takeover_conversation(
    p_session_id uuid,
    p_agent_id uuid,
    p_timeout_minutes integer DEFAULT 60
) RETURNS TABLE(success boolean, error_message text, current_mode text, current_agent_id uuid);
```

- Returns error if already taken over by another agent
- Sets `mode = 'human'`, `mode_changed_by`, `mode_changed_at`
- Auto-records takeover timestamp for timeout tracking

#### 1.2.4 Auto-Release Timeout

```sql
-- New RPC: Release stale takeovers (called by cron or webhook)
CREATE OR REPLACE FUNCTION template.auto_release_stale_takeovers(
    p_timeout_minutes integer DEFAULT 60
) RETURNS integer;
-- Releases conversations where mode='human' AND mode_changed_at < now() - interval
```

#### 1.2.5 Takeover UI Improvements

- **Lock indicator** — Show who has taken over and when in the conversation list
- **Conflict warning** — If another manager already owns the conversation, show their name
- **Timeout countdown** — Show remaining time before auto-release
- **Notification to human** — When a customer sends a new message during takeover, show a prominent in-UI notification

#### 1.2.6 Session RPCs Updates Required

The following existing RPCs need to return `mode` in their output:
- `get_unified_conversations` — Add `mode` to return columns
- `get_conversation_detail` — Add `mode`, `mode_changed_at`, `mode_changed_by`
- `create_*_session` (all platforms) — Initialize with `mode = 'ai'`

---

## 2. Real-time UX Improvements

### 2.1 Problem Statement

Current real-time implementation only refreshes the conversation list. Several areas lack live updates:

- **Conversation detail modal** — Only gets new messages from the realtime hook if the modal is open at the time. No reconnection on modal re-open.
- **Contact info sidebar** — Static after initial load, doesn't update message counts.
- **Conversation list cards** — Only refresh via debounced polling, not true real-time per-card updates.
- **Analytics page** — Completely static, no live data.
- **Takeover state** — Other managers don't see when a conversation is taken over in real-time.

### 2.2 Requirements

#### 2.2.1 Modal Real-time

| Requirement | Description |
|---|---|
| **Live message stream** | New messages appear instantly in open modal without page refresh |
| **Delivery status updates** | Message checkmarks update in real-time (sent → delivered → read) |
| **Typing indicators** | Show "العميل يكتب..." when customer is typing (platforms that support it) |
| **Mode change sync** | If another manager takes over while modal is open, show alert and disable reply |
| **Auto-scroll** | New messages trigger smooth auto-scroll to bottom |

#### 2.2.2 Conversation List Real-time

| Requirement | Description |
|---|---|
| **Last message preview** | Update card's last message text when new message arrives |
| **Unread badge** | Show unread indicator on cards with new messages since last viewed |
| **Mode badge** | Show 🤖/👤 mode indicator on each card, updated in real-time |
| **Sort on activity** | Most recently active conversations float to top |
| **New conversation toast** | Toast when a brand new conversation starts on any platform |

#### 2.2.3 Contact Panel Real-time

| Requirement | Description |
|---|---|
| **Message count** | Update total messages count in real-time |
| **Last activity** | Update "آخر نشاط" timestamp live |
| **Online status** | Show if customer is currently in an active messaging session |

#### 2.2.4 Cross-Tab Sync

| Requirement | Description |
|---|---|
| **Takeover sync** | If Manager A takes over in Tab 1, Manager B's Tab 2 shows the lock |
| **Note sync** | Internal notes appear in all open tabs |
| **Mode change** | Mode changes broadcast to all connected clients |

---

## 3. Platform Messaging Policy Indicators

### 3.1 Problem Statement

Each social media platform has specific messaging window policies that determine when messages can be sent for free, when paid templates are needed, and associated costs. Currently there are no indicators in the UI showing:

- Whether the free messaging window is still open
- How much time remains in the window
- Whether a paid template is required
- Estimated cost per message

### 3.2 Platform Policy Reference

| Platform | Free Window | Extended Window | Paid Templates | Cost Model |
|---|---|---|---|---|
| **WhatsApp** (Business API) | 24h from last user message | N/A | Required outside 24h window | Per-message pricing by category |
| **Messenger** | 24h from last user message | 7 days with `human_agent` tag | Sponsored messages | Per-message |
| **Instagram** | 24h from last user message | 7 days with `human_agent` tag | N/A (no template messages) | Free within window |
| **Telegram** | Unlimited (no window) | N/A | N/A | Free always |
| **TikTok** | 24h from last user message | N/A | N/A | Limited API access |

### 3.3 Requirements

#### 3.3.1 Messaging Window Indicator Component

A visual component shown in the conversation modal header:

```
┌────────────────────────────────────────────┐
│ 📱 واتساب • نافذة الرسائل المجانية          │
│ ━━━━━━━━━━━━━━━━━━━━░░░░░  16:42 متبقي     │
│ ✅ يمكن الرد مجاناً                         │
└────────────────────────────────────────────┘
```

When window expires:
```
┌────────────────────────────────────────────┐
│ 📱 واتساب • انتهت نافذة الرسائل             │
│ ━━━━━━━━━━━━━━━━━━━━━━━━━  منتهية          │
│ ⚠️ يتطلب قالب رسالة مدفوع (تكلفة تقديرية)  │
└────────────────────────────────────────────┘
```

#### 3.3.2 Data Requirements

**New column on platform contact tables:**
```sql
-- Already exists: last_message_at on all contact tables
-- Need to track: last USER message (not bot response)
ALTER TABLE template.whatsapp_contacts ADD COLUMN IF NOT EXISTS last_user_message_at timestamptz;
ALTER TABLE template.messenger_contacts ADD COLUMN IF NOT EXISTS last_user_message_at timestamptz;
ALTER TABLE template.instagram_contacts ADD COLUMN IF NOT EXISTS last_user_message_at timestamptz;
ALTER TABLE template.tiktok_contacts ADD COLUMN IF NOT EXISTS last_user_message_at timestamptz;
-- Telegram: no window needed (unlimited)
```

**New RPC function:**
```sql
CREATE OR REPLACE FUNCTION template.get_messaging_window_status(
    p_session_id uuid
) RETURNS TABLE(
    channel text,
    last_user_message_at timestamptz,
    window_hours integer,          -- 24 for most, 0 for telegram (unlimited)
    window_expires_at timestamptz,
    is_window_open boolean,
    remaining_minutes integer,
    requires_paid_template boolean,
    extended_window_available boolean,  -- human_agent tag for Meta platforms
    extended_window_hours integer
);
```

#### 3.3.3 Cost Estimation (WhatsApp)

For WhatsApp Business API, show estimated cost per message:

| Category | Price (SAR est.) | Description |
|---|---|---|
| Utility | ~0.15 | Order updates, account alerts |
| Authentication | ~0.15 | OTP, verification |
| Marketing | ~0.35 | Promotions, offers |
| Service | Free (in window) | Customer-initiated replies |

This should be configurable per tenant in `messaging_channels.config`:
```json
{
  "cost_per_template": {
    "utility": 0.15,
    "authentication": 0.15,
    "marketing": 0.35,
    "currency": "SAR"
  }
}
```

#### 3.3.4 UI Requirements

- **Window indicator** in conversation modal header (always visible)
- **Warning before send** if outside free window (modal confirmation)
- **Cost badge** next to send button when paid template is required
- **Window column** in conversation list (colored dot: 🟢 open, 🟡 expiring soon, 🔴 expired)
- **Platform policy info tooltip** accessible from the indicator

---

## 4. Additional Enhancements

### 4.1 Conversation Search (Full-Text)

- **Search within messages** — Not just contact name, but actual message content
- **New RPC**: `search_conversation_messages(p_query, p_channel, p_date_range)` using PostgreSQL full-text search or `ILIKE`
- **UI**: Search bar in conversation detail modal to find specific messages
- **Highlight**: Matched keywords highlighted in search results

### 4.2 Typing Indicators

- **WhatsApp**: WAHA provides `message.typing` webhook events
- **Messenger/Instagram**: Meta provides `messaging_typing` webhook events
- **Telegram**: `ChatAction` events
- **UI**: Show "يكتب..." indicator below last message when customer is typing

### 4.3 Contact Merging

When the same customer contacts through multiple platforms:
- **Detection**: Same phone number, email, or linked `user_id` across platforms
- **UI**: Show "هذا العميل أيضاً على واتساب" in contact panel
- **Unified history**: Option to view all conversations from same customer across platforms

### 4.4 Conversation Tags / Labels

- **Custom tags**: Managers can add tags to conversations (e.g., "VIP", "عاجل", "متابعة")
- **Filter by tag** in conversation list
- **Color-coded** for visual scanning

### 4.5 Canned Quick Actions

- **End conversation**: Sends closing template + releases takeover + marks session ended
- **Transfer to agent**: Creates handoff request for specific agent
- **Create ticket + continue**: Creates ticket but keeps conversation active
- **Schedule follow-up**: Set a reminder to check back on this conversation

### 4.6 Conversation Summary (AI-Generated)

- **Auto-summary**: AI generates a brief summary of the conversation so far
- **Visible in list card**: Short summary instead of/alongside last message
- **Used in escalation**: Pre-populate ticket description with AI summary

### 4.7 Performance Optimizations

- **Virtual scrolling** for long message histories (100+ messages)
- **Lazy loading** of contact panel data
- **Optimistic UI** for sent messages (show immediately, update on confirmation)
- **Connection status indicator** for real-time (connected/reconnecting/offline)

---

## 5. Implementation Priority Matrix

| # | Requirement | Priority | Complexity | Phase |
|---|---|---|---|---|
| 1.2.1 | Session mode column | **Critical** | Medium | 7a |
| 1.2.2 | Webhook handler takeover check | **Critical** | High | 7a |
| 1.2.3 | Concurrency protection RPC | **Critical** | Medium | 7a |
| 1.2.4 | Auto-release timeout | **High** | Low | 7a |
| 1.2.5 | Takeover UI improvements | **High** | Medium | 7a |
| 1.2.6 | Session RPCs return mode | **High** | Low | 7a |
| 2.2.1 | Modal real-time messages | **High** | Medium | 7b |
| 2.2.2 | Conversation list real-time | **High** | Medium | 7b |
| 2.2.5 | Cross-tab sync | **Medium** | Low | 7b |
| 3.3.1 | Messaging window indicator | **High** | Medium | 7c |
| 3.3.2 | Window data tracking | **High** | Medium | 7c |
| 3.3.3 | Cost estimation | **Medium** | Low | 7c |
| 3.3.4 | Window UI in list + modal | **High** | Medium | 7c |
| 4.1 | Full-text message search | **Medium** | Medium | 7d |
| 4.2 | Typing indicators | **Medium** | High | 7d |
| 4.3 | Contact merging | **Low** | High | Future |
| 4.4 | Conversation tags | **Medium** | Medium | 7d |
| 4.5 | Quick actions | **Medium** | Medium | 7d |
| 4.6 | AI conversation summary | **Low** | Medium | Future |
| 4.7 | Performance optimizations | **Medium** | Medium | 7d |

---

## 6. Sub-Phase Implementation Plan

### Phase 7a: AI ↔ Human Mode Consistency (Week 1-2)

1. Add `mode` column to `chat_sessions` + migration
2. Create atomic `takeover_conversation` and `release_conversation` RPCs
3. Update all 5 webhook handlers to check `session.mode` before AI call
4. Update all session RPCs to return `mode`
5. Update conversation list/detail UI to show mode indicator
6. Implement concurrency protection and auto-release timeout
7. Update takeover API to use new RPCs instead of raw metadata update

### Phase 7b: Real-time UX (Week 2-3)

1. Enhance modal real-time: delivery status, mode changes
2. Conversation list real-time: last message, mode badge, unread
3. Cross-tab mode change broadcast
4. Typing indicator support (platforms that provide it)
5. Connection status indicator component

### Phase 7c: Messaging Window Policies (Week 3-4)

1. Add `last_user_message_at` to contact tables
2. Update webhook handlers to track last user message time
3. Create `get_messaging_window_status` RPC
4. Build `MessagingWindowIndicator` component
5. Add cost estimation config to `messaging_channels`
6. Warning modal before sending outside free window
7. Window status column in conversation list

### Phase 7d: Additional Enhancements (Week 4-5)

1. Conversation tags (table + CRUD + UI)
2. Full-text message search
3. Quick actions (end, transfer, ticket+continue)
4. Performance: virtual scrolling, optimistic UI, lazy loading
5. Connection status indicator

---

## 7. Database Changes Summary

### New Columns
- `chat_sessions.mode` — varchar(20) DEFAULT 'ai'
- `chat_sessions.mode_changed_at` — timestamptz
- `chat_sessions.mode_changed_by` — uuid
- `whatsapp_contacts.last_user_message_at` — timestamptz
- `messenger_contacts.last_user_message_at` — timestamptz
- `instagram_contacts.last_user_message_at` — timestamptz
- `tiktok_contacts.last_user_message_at` — timestamptz

### New Tables
- `conversation_tags` — Tag definitions per tenant
- `conversation_session_tags` — Many-to-many session ↔ tag

### New/Updated RPCs
- `takeover_conversation(session_id, agent_id, timeout)` — Atomic takeover
- `release_conversation(session_id, agent_id)` — Release with validation
- `auto_release_stale_takeovers(timeout_minutes)` — Cron cleanup
- `get_messaging_window_status(session_id)` — Window policy check
- Updated: `get_unified_conversations` — Add `mode`, `window_status`
- Updated: `get_conversation_detail` — Add `mode`, `mode_changed_at/by`, `window_status`

### Webhook Handler Changes (5 files)
- `whatsapp-webhook/index.ts` — Check mode before AI
- `messenger-webhook/index.ts` — Check mode before AI
- `instagram-webhook/index.ts` — Check mode before AI
- `telegram-webhook/index.ts` — Check mode before AI
- `tiktok-webhook/index.ts` — Check mode before AI

---

*Document Version: 1.0*
*Created: 2026-03-03*
*Depends On: CENTRAL_CHAT_MANAGEMENT_FEATURE.md (Phases 1-6)*
