# 04 — Gap Analysis

> Detailed comparison of current WAHA provider implementation vs. full WAHA API capabilities.

---

## Critical Gaps (P0 — Must Fix Before Production)

### GAP-01: No Media Message Support

**Current state:** `waha.ts` only implements `sendTextMessage()`. The `WhatsAppProvider` interface has no methods for media sending. Received media messages have `hasMedia: true` parsed but no download logic.

**Impact:**

- Customers sending images/voice/documents get no acknowledgment of media
- Agents cannot send images, files, or voice messages
- Broadcasts are text-only

**Required WAHA endpoints:**

- `POST /api/sendImage` — image with caption
- `POST /api/sendFile` — document/file
- `POST /api/sendVoice` — voice message (OGG opus)
- `POST /api/sendVideo` — video with caption
- `GET /api/files/{filename}` or `payload.media.url` — download received media

**Files to change:**

- `_shared/whatsapp-providers/types.ts` — Add media methods to `WhatsAppProvider` interface
- `_shared/whatsapp-providers/waha.ts` — Implement media send/download methods
- `supabase/functions/whatsapp-webhook/index.ts` — Handle media in incoming messages
- `supabase/functions/whatsapp-send/index.ts` — Support media send requests
- `apps/admin/components/whatsapp/whatsapp-conversation-panel.tsx` — Render media messages
- `apps/admin/app/(manager)/manager-ai-conversations/page.tsx` — Render media in chat bubbles

---

### GAP-02: No Humanization Layer (Ban Risk)

**Current state:** The webhook handler processes messages and sends responses with zero delay, no "seen" marker, and no typing simulation.

**Impact:**

- High risk of WhatsApp account bans (documented in `ban-avoidance-research-2025-2026.md`)
- Numbers banned within days/weeks even at low volume
- Violates WAHA's own best practices documentation

**Required WAHA endpoints:**

- `POST /api/sendSeen` — Mark message as read before processing
- `POST /api/startTyping` — Show typing indicator
- `POST /api/stopTyping` — Stop typing indicator

**Humanization flow to implement:**

```
receive message → sendSeen → startTyping → [process AI] → stopTyping → sendText
```

**Files to change:**

- `_shared/whatsapp-providers/waha.ts` — Add `sendSeen()`, `startTyping()`, `stopTyping()` methods
- `_shared/whatsapp-providers/types.ts` — Add presence methods to interface
- `supabase/functions/whatsapp-webhook/index.ts` — Integrate humanization flow in `handleMessageEventAsync`
- `_shared/channel-types.ts` — Set `typingIndicatorSupported: true` for WhatsApp (WAHA)

---

### GAP-03: Webhook HMAC Verification is Broken

**Current state:** `waha.ts` `verifyWebhookSignature()` is synchronous and only checks if the signature is 64 hex characters long. It **does not compute or compare HMAC**. The async version `verifyWebhookSignatureAsync()` exists but is **never called**.

**Impact:**

- Any attacker can send fake webhooks to the endpoint
- Potential for message injection, data corruption, spam
- Especially dangerous since WAHA instances can be discovered via Shodan (documented in ban-avoidance research)

**Fix:** The webhook handler at line 196 calls `provider.verifyWebhookSignature()` which returns the sync (broken) version. Must switch to async verification.

**Files to change:**

- `_shared/whatsapp-providers/waha.ts` — Make `verifyWebhookSignature` properly async
- `_shared/whatsapp-providers/types.ts` — Update interface signature to `Promise<boolean>`
- `supabase/functions/whatsapp-webhook/index.ts` — Already calls `await provider.verifyWebhookSignature()` — just needs the provider to actually verify

---

## High Priority Gaps (P1)

### GAP-04: No Session Webhook Auto-Configuration

**Current state:** `startSession()` in `waha.ts` sends an empty webhook URL (`url: ''`). The admin must manually configure the webhook URL in WAHA.

**Impact:** New tenants must manually configure WAHA webhook pointing to `{SUPABASE_URL}/functions/v1/whatsapp-webhook`. Error-prone setup.

**Fix:** Auto-set webhook URL when starting session:

```typescript
webhooks: [
  {
    url: `${SUPABASE_URL}/functions/v1/whatsapp-webhook`,
    events: [
      "message",
      "message.ack",
      "session.status",
      "message.reaction",
      "call.received",
    ],
    hmac: { key: webhookSecret },
  },
];
```

**Files to change:**

- `_shared/whatsapp-providers/waha.ts` — Pass proper webhook config in `startSession()`
- Add env var for webhook base URL or derive from `SUPABASE_URL`

---

### GAP-05: No Contact Phone Verification

**Current state:** Broadcasts and sends go to phone numbers without verifying they're active on WhatsApp.

**Impact:** Sending to non-WhatsApp numbers wastes resources and increases ban risk.

**WAHA endpoint:** `GET /api/contacts/check-exists?phone=XXXX&session=default`

**Files to change:**

- `_shared/whatsapp-providers/waha.ts` — Add `checkPhoneExists()` method
- `_shared/whatsapp-providers/types.ts` — Add to interface
- `supabase/functions/whatsapp-send/index.ts` — Optional pre-send validation
- Broadcast sender edge function — Validate before sending

---

### GAP-06: Messaging Window Logic Incorrect for WAHA

**Current state:** The conversation send API (`social-conversations/[sessionId]/send/route.ts`) checks `window_open` and forces template selection when closed. The AI conversations page shows a "messaging window" indicator.

**Impact:** WAHA doesn't have a 24h messaging window restriction (that's Meta-only). WAHA tenants are unnecessarily blocked from sending free-form messages.

**Fix:** Make window logic provider-aware:

- Meta Cloud: Enforce 24h window + template requirement
- WAHA: No window restriction, always allow free-form
- Twilio: Follow Twilio's window rules

**Files to change:**

- `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts` — Skip window check for WAHA
- `apps/admin/app/(manager)/manager-ai-conversations/page.tsx` — Hide window indicator for WAHA
- `apps/admin/app/(manager)/manager-ai-conversations/components/MessagingWindowIndicator.tsx` — Provider-aware

---

### GAP-07: No WAHA Health Monitoring

**Current state:** No health check or ping to WAHA server. Session status is only checked on-demand via UI.

**Impact:** No alerting when WAHA server goes down. Silent message loss.

**Fix:**

- Add `GET /ping` check to session status endpoint
- Add `GET /health` check (WAHA Plus)
- Display WAHA server status in admin UI
- Optional: periodic background health check

**Files to change:**

- `_shared/whatsapp-providers/waha.ts` — Add `ping()` and `getHealth()` methods
- Config dialog or dedicated monitoring component in UI

---

## Medium Priority Gaps (P2)

### GAP-08: No Reaction Support

**Current state:** `WebhookEventType` includes `message.reaction` but `waha.ts` doesn't parse it. No UI for displaying or sending reactions.

**Fix:**

- Parse `message.reaction` events in `waha.ts`
- Add `sendReaction()` method
- Store reactions in DB
- Display in chat UI

---

### GAP-09: No Labels Synchronization

**Current state:** HSA has a tags/labels system for conversations, but it's not synced with WhatsApp Business labels.

**Fix:**

- Bi-directional sync between HSA conversation tags and WhatsApp labels
- Handle `label.upsert`, `label.deleted`, `label.chat.added`, `label.chat.deleted` events

---

### GAP-10: No Contact Profile Sync

**Current state:** Contact display names come from initial `notifyName` / `from_name` in the webhook. No profile picture sync.

**Fix:**

- Fetch profile pictures via `GET /api/contacts/{id}/profile-picture`
- Sync "about" info via `GET /api/contacts/{id}/about`
- Display in conversation panel

---

### GAP-11: No Interactive Messages (Polls/Lists/Buttons)

**Current state:** No support for WAHA's interactive message types.

**Fix:**

- Add `sendPoll()`, `sendList()`, `sendButtons()` to provider
- Parse poll vote events
- AI could use buttons for quick-reply options

---

### GAP-12: No Event Messages (Appointments)

**Current state:** WAHA supports native WhatsApp event/appointment messages but HSA doesn't use them.

**Fix:**

- Add `sendEventMessage()` to provider
- Handle `event.response` / `event.response.failed` events
- Integrate with ticket system for appointment-based businesses

---

### GAP-13: No Call Handling

**Current state:** Incoming WhatsApp calls are not detected or handled.

**Fix:**

- Parse `call.received` events
- Optionally auto-reject calls via `POST /api/{session}/calls/reject`
- Log call events for analytics

---

### GAP-14: No Chat History Backfill

**Current state:** HSA only has messages received after webhook integration. No historical message import.

**Fix:**

- Use `GET /api/{session}/chats/{chatId}/messages` to fetch historical messages
- One-time sync tool for new WAHA connections

---

### GAP-15: No Compliance Enforcement System

**Current state:** Best practices (humanization, rate limits, content safety, warm-up) are documented but **not enforced at runtime**. There is no guard layer that prevents violations before they happen.

**Impact:**

- Agents and broadcasts can violate best practices unknowingly
- No automated ban risk detection or prevention
- No auto-remediation when dangerous patterns are detected
- Best practices are advisory-only — compliance depends entirely on human discipline

**Fix:** Implement a Compliance Engine with runtime guards:

- `HumanizationGuard` — Forces sendSeen→typing→delay→send on every message
- `RateGuard` — Enforces quiet hours, burst limits, per-contact frequency
- `ContentGuard` — Scans outgoing messages for ban-risk patterns
- `SecurityGuard` — Enforces HMAC verification, tenant isolation
- `WarmupGuard` — Progressive volume scaling for new accounts
- `PatternDetector` — Post-send behavioral analysis

**Full spec:** See `11_COMPLIANCE_ENGINE.md`

**Files to create:**

- `supabase/functions/_shared/compliance/` (12 files — engine, guards, metrics, alerts)
- `supabase/functions/waha-health-check/index.ts` (scheduled cron function)
- `supabase/migrations/YYYYMMDD_compliance_engine_tables.sql`

---

### GAP-16: No Monitoring Dashboard

**Current state:** No admin UI for monitoring WhatsApp health, compliance status, ban risk, or delivery metrics. Session status is only visible in the config dialog.

**Impact:**

- Managers have no visibility into WhatsApp operational health
- No alerting when sessions disconnect or delivery rates drop
- No way to see warm-up progress or rate limit consumption
- Ban risk patterns go undetected until the account is banned

**Fix:** New manager page at `/manager-whatsapp-monitoring` with 4 tabs:

- **Overview** — Compliance score, category breakdown, activity timeline
- **Ban Triggers** — Risk history, detected patterns, compliance checklist, warm-up tracker
- **Technical** — Server health, webhook log, anti-pattern detection, queue status
- **Alerts** — Active alerts, history, configuration

**Full spec:** See `12_MONITORING_DASHBOARD.md`

**Files to create:**

- `apps/admin/app/(manager)/manager-whatsapp-monitoring/` (~25 React components)
- 15 API routes under `/api/manager/whatsapp-monitoring/`
- 17 Supabase RPCs for data retrieval

---

### GAP-17: No Warm-up Management

**Current state:** New WAHA accounts can send messages at full volume immediately with no progressive scaling.

**Impact:** New accounts sending at high volume get flagged and banned within days. WhatsApp expects gradual increase for new numbers.

**Fix:** Implement warm-up schedule:

- Week 1: 10 msgs/day
- Week 2: 25 msgs/day
- Week 3: 50 msgs/day
- Week 4: 100 msgs/day
- Post warm-up: 200 msgs/day

With admin override capability for migrated/existing accounts.

**Files to change:** Integrated into `WarmupGuard` (part of GAP-15 compliance engine)

---

## Low Priority Gaps (P3)

### GAP-18: No Group Management

### GAP-19: No Status/Stories Support

### GAP-20: No Message Edit/Delete from Agent

### GAP-21: No Contact Block/Unblock

### GAP-22: No Message Forwarding

### GAP-23: No Chat Archive/Pin Operations

---

## Provider Feature Parity Matrix

| Feature                | Meta Cloud | WAHA (Current) | WAHA (Target) |
| ---------------------- | ---------- | -------------- | ------------- |
| Send text              | ✅         | ✅             | ✅            |
| Send media             | ✅         | ❌             | ✅            |
| Send template          | ✅         | N/A            | N/A           |
| Receive text           | ✅         | ✅             | ✅            |
| Receive media          | ✅         | ⚠️             | ✅            |
| Delivery status        | ✅         | ✅             | ✅            |
| Typing indicator       | ❌         | ❌             | ✅            |
| Send seen              | ❌         | ❌             | ✅            |
| Session mgmt           | N/A        | ✅             | ✅            |
| QR code auth           | N/A        | ✅             | ✅            |
| Webhook HMAC           | ✅         | ❌ (broken)    | ✅            |
| Reactions              | ❌         | ❌             | ✅            |
| Labels                 | N/A        | ❌             | ✅            |
| Contacts sync          | ❌         | ❌             | ✅            |
| Groups                 | N/A        | ❌             | ✅            |
| Polls/Buttons          | N/A        | ❌             | ✅            |
| Health check           | N/A        | ❌             | ✅            |
| Ban avoidance          | N/A        | ❌             | ✅            |
| Compliance enforcement | N/A        | ❌             | ✅            |
| Monitoring dashboard   | N/A        | ❌             | ✅            |
| Warm-up management     | N/A        | ❌             | ✅            |
| Auto-remediation       | N/A        | ❌             | ✅            |
