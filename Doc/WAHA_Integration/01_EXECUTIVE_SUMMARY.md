# 01 — Executive Summary

## Current State

The HSA platform already has a **well-architected provider abstraction layer** for WhatsApp integration. The system supports three providers (WAHA, Meta Cloud, Twilio) through a unified `WhatsAppProvider` interface defined in `supabase/functions/_shared/whatsapp-providers/types.ts`.

### What's Working Well

- **Provider factory pattern** (`factory.ts`) correctly instantiates providers from tenant channel config
- **Webhook handler** (`whatsapp-webhook/index.ts`) is provider-agnostic — uses `provider.parseWebhookPayload()` and `provider.sendTextMessage()`
- **Send function** (`whatsapp-send/index.ts`) supports text and template messages with provider abstraction
- **UI config dialog** (`whatsapp-config-dialog.tsx`) allows switching between WAHA/Meta/Twilio with provider-specific fields
- **Session management** UI exists for WAHA (start/stop/restart/delete/QR code)
- **Multi-channel architecture** — conversations page handles WhatsApp, Messenger, Instagram, Telegram, TikTok uniformly
- **Channel types system** (`channel-types.ts`) defines per-platform characteristics

### Critical Gaps

Despite the solid foundation, the **WAHA provider implementation is minimal** — it only covers:

| Feature                                    | Status                                             |
| ------------------------------------------ | -------------------------------------------------- |
| Send text messages                         | ✅ Implemented                                     |
| Receive text messages                      | ✅ Implemented                                     |
| Session management (start/stop/status/QR)  | ✅ Implemented                                     |
| Message ACK (delivery status)              | ✅ Implemented                                     |
| Session status events                      | ✅ Implemented                                     |
| **Send media messages**                    | ❌ Not implemented                                 |
| **Receive media with download**            | ⚠️ Partial (hasMedia flag parsed, but no download) |
| **Send template-equivalent messages**      | ❌ N/A for WAHA (no Meta templates)                |
| **Presence (typing/online/seen)**          | ❌ Not implemented                                 |
| **Contacts management**                    | ❌ Not implemented                                 |
| **Labels management**                      | ❌ Not implemented                                 |
| **Groups management**                      | ❌ Not implemented                                 |
| **Polls/Lists/Buttons**                    | ❌ Not implemented                                 |
| **Status (Stories)**                       | ❌ Not implemented                                 |
| **Event messages**                         | ❌ Not implemented                                 |
| **Calls (reject/events)**                  | ❌ Not implemented                                 |
| **Chat operations** (archive, delete, pin) | ❌ Not implemented                                 |
| **Webhook HMAC verification**              | ⚠️ Stub only (format check, no actual HMAC)        |
| **Ban avoidance (humanization)**           | ❌ Not implemented                                 |
| **Health check / observability**           | ❌ Not implemented                                 |
| **Compliance enforcement (guards)**        | ❌ Not implemented                                 |
| **Monitoring dashboard**                   | ❌ Not implemented                                 |
| **Warm-up management**                     | ❌ Not implemented                                 |

### Strategic Recommendations

1. **Phase the implementation** — Don't try to add everything at once. Prioritize by business value.
2. **Media messages are P0** — Customers expect image/voice/video/document support.
3. **Humanization layer is P0** — Without send-seen → typing → send flow, WAHA accounts face ban risk.
4. **Presence/typing indicators are P1** — Improves UX and reduces ban risk simultaneously.
5. **HMAC webhook verification must be fixed** — Current implementation is a security hole.
6. **Labels and contacts sync are P2** — Nice for CRM but not blocking.
7. **Groups, polls, status, events, calls are P3** — Future feature expansions.
8. **Compliance Engine is P4** — Runtime enforcement of all best practices via guard layer + pattern detection + alerts. See `11_COMPLIANCE_ENGINE.md`.
9. **Monitoring Dashboard is P4** — Admin UI for real-time compliance scoring, ban risk tracking, health checks, and alert management. See `12_MONITORING_DASHBOARD.md`.

### Provider Switching Assessment

The current architecture **already supports switching** at the tenant level. The `messaging_channels` table stores `provider_type` per tenant, and the factory pattern creates the right provider. However:

- Some features are **Meta-only** (e.g., Meta-approved templates, 24h messaging window enforcement)
- Some features are **WAHA-only** (e.g., session management, QR code auth, groups, labels, polls)
- The UI and edge functions need to **conditionally show/hide features** based on the active provider
- Template messaging when window is closed needs a **WAHA-specific alternative** (WAHA doesn't have Meta templates, but can always send free-form messages)

---

## Estimated Scope

| Phase                                        | Effort     | Business Value            |
| -------------------------------------------- | ---------- | ------------------------- |
| P0: Media + Humanization + Security          | 3-5 days   | Critical                  |
| P1: Presence + Enhanced Events               | 2-3 days   | High                      |
| P2: Contacts/Labels Sync + Chat Ops          | 3-4 days   | Medium                    |
| P3: Groups/Polls/Status/Events/Calls         | 5-7 days   | Future                    |
| P4: Compliance Engine + Monitoring Dashboard | 14-19 days | Critical (ban prevention) |

**Total estimated effort: 27-38 developer days** for full WAHA feature parity + compliance enforcement.

> **Note:** P4 (Compliance Engine) can be parallelized with P0-P1 since the guard layer integrates at the same injection points as the humanization work. The monitoring dashboard (part of P4) depends on the compliance DB tables and can begin once those are in place.
