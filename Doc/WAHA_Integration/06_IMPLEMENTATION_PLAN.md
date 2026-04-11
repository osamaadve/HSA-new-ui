# 06 — Implementation Plan

> Phased implementation plan with file-level change specifications.

---

## Phase 0: Security & Humanization (P0) — 3-5 days

### 0.1 Fix Webhook HMAC Verification

**Goal:** Properly verify WAHA webhook signatures to prevent spoofed requests.

| File                                           | Change                                                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/types.ts`          | Ensure `verifyWebhookSignature` signature is `Promise<boolean>` (already is)                                         |
| `_shared/whatsapp-providers/waha.ts`           | Replace stub `verifyWebhookSignature()` with actual HMAC-SHA256 comparison using `verifyWebhookSignatureAsync` logic |
| `supabase/functions/whatsapp-webhook/index.ts` | Confirm `await provider.verifyWebhookSignature()` is called before processing                                        |

**Validation:** Send a request with invalid signature → should return 401.

---

### 0.2 Implement Humanization Layer

**Goal:** Add send-seen → typing → delay → stop-typing → send flow to avoid bans.

| File                                           | Change                                                                                                                                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/types.ts`          | Add optional methods: `sendSeen?(chatId, messageId)`, `startTyping?(chatId)`, `stopTyping?(chatId)`                                                                                                       |
| `_shared/whatsapp-providers/waha.ts`           | Implement `sendSeen()` → `POST /api/sendSeen`, `startTyping()` → `POST /api/startTyping`, `stopTyping()` → `POST /api/stopTyping`                                                                         |
| `supabase/functions/whatsapp-webhook/index.ts` | In `handleMessageEventAsync`, after deduplication: call `sendSeen`, then `startTyping` before AI processing, then `stopTyping` before sending response. Add random delay (1-4s based on response length). |
| `_shared/channel-types.ts`                     | Set `typingIndicatorSupported: true` for WhatsApp                                                                                                                                                         |

**Humanization delay formula:**

```typescript
const baseDelay = Math.min(responseText.length / 3.3, 4000); // ~3.3 chars/sec typing
const jitter = baseDelay * (0.7 + Math.random() * 0.6); // ±30% randomness
const delay = Math.max(800, Math.min(jitter, 5000)); // Clamp 0.8s – 5s
```

**Validation:** Monitor WAHA server logs — should see sendSeen → startTyping → stopTyping → sendText sequence.

---

### 0.3 Implement Media Message Support

**Goal:** Send and receive images, voice, video, and documents.

#### 0.3a — Provider Interface & WAHA Implementation

| File                                    | Change                                                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `_shared/whatsapp-providers/types.ts`   | Add to `WhatsAppProvider`: `sendImage?(to, url, caption?)`, `sendFile?(to, url, filename?, caption?)`, `sendVoice?(to, url)`, `sendVideo?(to, url, caption?)`, `downloadMedia?(messageId)` |
| `_shared/whatsapp-providers/types.ts`   | Add `MediaMessage` interface: `{ type, url, mimetype, filename?, caption?, data? }`                                                                                                        |
| `_shared/whatsapp-providers/types.ts`   | Extend `ParsedMessage`: add `mediaFilename?: string`                                                                                                                                       |
| `_shared/whatsapp-providers/waha.ts`    | Implement `sendImage()` → `POST /api/sendImage`, `sendFile()` → `POST /api/sendFile`, `sendVoice()` → `POST /api/sendVoice`, `sendVideo()` → `POST /api/sendVideo`                         |
| `_shared/whatsapp-providers/waha.ts`    | Implement `downloadMedia(messageId)` → `GET /api/files/{filename}` or use `payload.media.url`                                                                                              |
| `_shared/whatsapp-providers/factory.ts` | Update `PROVIDER_FEATURES.waha.mediaMessages = true`                                                                                                                                       |

#### 0.3b — Webhook Media Handling

| File                                               | Change                                                                                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `supabase/functions/whatsapp-webhook/index.ts`     | When `parsedMessage.hasMedia`: download media → upload to Supabase Storage → store URL in chat message metadata                    |
| New: `supabase/functions/_shared/media-handler.ts` | Shared utility: download from WAHA → upload to `{tenant_schema}/chat-media/{contactId}/{timestamp}_{filename}` in Supabase Storage |

#### 0.3c — Send Function Media Support

| File                                        | Change                        |
| ------------------------------------------- | ----------------------------- | ------- | ------- | ----------------------------------------------------------------------------------------------- |
| `supabase/functions/whatsapp-send/index.ts` | Accept `message_type: 'image' | 'voice' | 'video' | 'file'`with`media_url`and`caption`. Route to `provider.sendImage/sendVoice/sendVideo/sendFile`. |

#### 0.3d — UI Media Rendering

| File                                                             | Change                                                                                                          |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `apps/admin/components/whatsapp/whatsapp-conversation-panel.tsx` | Render media messages: images inline, voice with audio player, videos with player, documents with download link |
| `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`     | Same media rendering in the unified conversation view                                                           |

**Validation:**

- Send image from WhatsApp → appears in HSA chat panel
- Agent sends image from HSA → customer receives in WhatsApp

---

## Phase 1: Provider-Aware Logic & Enhanced Events (P1) — 2-3 days

### 1.1 Fix Messaging Window Logic

| File                                                                                        | Change                                                                         |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `_shared/whatsapp-providers/factory.ts`                                                     | Add `messagingWindow: boolean` to `PROVIDER_FEATURES`                          |
| `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts`                 | Skip window check when `PROVIDER_FEATURES[provider].messagingWindow === false` |
| `apps/admin/app/(manager)/manager-ai-conversations/components/MessagingWindowIndicator.tsx` | Hide when provider doesn't have messaging window                               |
| `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`                                | Pass `providerType` to template picker; hide template-only mode for WAHA       |

### 1.2 Auto-Configure Webhook URL

| File                                                        | Change                                                                     |
| ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`                        | Accept `webhookUrl` in config; pass to `startSession()` body               |
| `_shared/whatsapp-providers/types.ts`                       | Add `webhookUrl?: string` to `WAHAConfig`                                  |
| `_shared/whatsapp-providers/factory.ts`                     | Build webhook URL from `SUPABASE_URL` in `createProviderFromChannelConfig` |
| `apps/admin/components/whatsapp/whatsapp-config-dialog.tsx` | Display auto-generated webhook URL for reference                           |

### 1.3 Add Session Logout

| File                                                           | Change                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`                           | Add `logoutSession()` → `POST /api/sessions/logout`             |
| `apps/admin/components/whatsapp/whatsapp-session-controls.tsx` | Add "Logout" button (different from Stop — clears session auth) |

### 1.4 WAHA Health Check

| File                                                        | Change                                                                       |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`                        | Add `ping()` → `GET /ping`, `getServerVersion()` → `GET /api/server/version` |
| `apps/admin/components/whatsapp/whatsapp-config-dialog.tsx` | Display server status and version in status tab                              |

### 1.5 Reply-to-Message Support

| File                                  | Change                                                |
| ------------------------------------- | ----------------------------------------------------- |
| `_shared/whatsapp-providers/types.ts` | Add optional `replyTo?: string` param to send methods |
| `_shared/whatsapp-providers/waha.ts`  | Pass `reply_to` in send requests                      |
| UI components                         | Add reply gesture/button in chat panels               |

---

## Phase 2: Contacts, Labels & Chat Operations (P2) — 3-4 days

### 2.1 Contact Phone Verification

| File                                  | Change                                                           |
| ------------------------------------- | ---------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`  | Add `checkPhoneExists(phone)` → `GET /api/contacts/check-exists` |
| `_shared/whatsapp-providers/types.ts` | Add to interface                                                 |
| Broadcast sender                      | Pre-validate recipients before sending                           |

### 2.2 Contact Profile Sync

| File                                           | Change                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`           | Add `getContactProfilePicture(contactId)` and `getContactAbout(contactId)` |
| `supabase/functions/whatsapp-webhook/index.ts` | On first message from contact: fetch and store profile picture URL         |
| DB migration                                   | Add `avatar_url` column to social contacts table if not present            |

### 2.3 Labels Sync (WAHA → HSA)

| File                                           | Change                                                    |
| ---------------------------------------------- | --------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`           | Add `getLabels()`, `createLabel()`, `assignLabelToChat()` |
| `supabase/functions/whatsapp-webhook/index.ts` | Handle `label.*` events                                   |
| New migration                                  | Map WhatsApp labels to HSA conversation tags              |

### 2.4 Reaction Support

| File                                 | Change                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts` | Parse `message.reaction` events; add `sendReaction(chatId, messageId, emoji)` |
| DB migration                         | Add `reactions` JSONB column to chat_messages                                 |
| UI                                   | Display reactions on messages; add reaction picker                            |

### 2.5 Call Auto-Reject

| File                                 | Change                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts` | Handle `call.received` event; auto-reject via `POST /api/{session}/calls/reject` |
| Webhook handler                      | Process call events, log for analytics                                           |
| DB migration                         | Add `call_events` table or log to audit                                          |

### 2.6 Interactive Messages (Polls/Buttons/Lists)

| File                                  | Change                                          |
| ------------------------------------- | ----------------------------------------------- |
| `_shared/whatsapp-providers/waha.ts`  | Add `sendPoll()`, `sendButtons()`, `sendList()` |
| `_shared/whatsapp-providers/types.ts` | Add interfaces for interactive message payloads |
| Webhook handler                       | Parse poll vote events                          |
| UI                                    | Render interactive messages in chat panels      |

---

## Phase 3: Advanced Features (P3) — 5-7 days

### 3.1 Group Management

### 3.2 Status/Stories

### 3.3 Event Messages (Appointments)

### 3.4 Chat History Backfill

### 3.5 Message Edit/Delete

### 3.6 Contact Block/Unblock

### 3.7 Advanced Session Config (Proxy, Engine Selection)

---

## Phase 4: Compliance Engine + Monitoring Dashboard (P4) — 14-19 days

> **Full specs:** `11_COMPLIANCE_ENGINE.md` and `12_MONITORING_DASHBOARD.md`
> **Can be parallelized with P0-P1** — guard layer integrates at the same injection points as humanization.

### 4.1 Compliance Engine — Guard Layer (3-4 days)

| File                                            | Change                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| New: `_shared/compliance/engine.ts`             | ComplianceEngine facade class                                                       |
| New: `_shared/compliance/humanization-guard.ts` | Forces sendSeen→typing→delay→send on every WAHA message                             |
| New: `_shared/compliance/rate-guard.ts`         | Quiet hours, warm-up, burst, per-contact frequency enforcement                      |
| New: `_shared/compliance/content-guard.ts`      | Scans outgoing messages for ban-risk patterns                                       |
| New: `_shared/compliance/security-guard.ts`     | HMAC verification, tenant isolation, payload size                                   |
| New: `_shared/compliance/warmup-guard.ts`       | Progressive volume scaling (10→25→50→100→200/day)                                   |
| New: `_shared/compliance/types.ts`              | Shared types                                                                        |
| New: `_shared/compliance/mod.ts`                | Barrel exports                                                                      |
| `whatsapp-webhook/index.ts`                     | Wrap `handleMessageEventAsync` with `ComplianceEngine` guards                       |
| `whatsapp-send/index.ts`                        | Replace `checkRateLimit` with `compliance.rate.checkSendAllowed`, add content guard |

### 4.2 Compliance Engine — Monitor Layer (2-3 days)

| File                                                 | Change                                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| New: `_shared/compliance/metrics.ts`                 | Buffered event collector (50+ event types)                                                                             |
| New: `_shared/compliance/pattern-detector.ts`        | Post-send behavioral pattern analysis                                                                                  |
| New: `_shared/compliance/health-checker.ts`          | WAHA server health check logic                                                                                         |
| New: `supabase/functions/waha-health-check/index.ts` | Scheduled cron function (every 5 min)                                                                                  |
| DB migration                                         | 5 new tables: `compliance_events`, `compliance_scores`, `waha_health_checks`, `compliance_alerts`, `waha_warmup_state` |

### 4.3 Compliance Engine — Alert Layer (2 days)

| File                                | Change                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| New: `_shared/compliance/alerts.ts` | Alert triggering, delivery (in-app, email, WhatsApp, webhook), auto-remediation         |
| 10 alert rules                      | Ban risk critical, session disconnected, server down, signature fail, daily limit, etc. |
| Auto-remediation                    | Pause sends at ban risk ≥70, auto-restart sessions, throttle broadcasts                 |

### 4.4 Monitoring Dashboard — UI (5-7 days)

| File                                                      | Change                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| New: `app/(manager)/manager-whatsapp-monitoring/page.tsx` | Main dashboard with 4 tabs                                                                   |
| New: ~25 React components                                 | ComplianceScoreBar, OverviewTab, BanTriggersTab, TechnicalTab, AlertsTab + sub-components    |
| New: 4 custom hooks                                       | `use-compliance-score`, `use-compliance-events`, `use-compliance-alerts`, `use-warmup-state` |
| New: 15 API routes                                        | Under `/api/manager/whatsapp-monitoring/`                                                    |
| New: 17 Supabase RPCs                                     | Data retrieval for dashboard                                                                 |
| `components/layout/sidebar.tsx`                           | Add "مراقبة واتساب" nav item with alert badge                                                |
| Real-time                                                 | Supabase Realtime subscriptions for live alerts and health updates                           |

### 4.5 Compliance DB Migration (1 day)

| File                                                             | Change                            |
| ---------------------------------------------------------------- | --------------------------------- |
| New: `supabase/migrations/YYYYMMDD_compliance_engine_tables.sql` | 5 tables + indexes + auto-cleanup |
| See `08_DATABASE_CHANGES.md` Migration 8-12 for full schemas     |

---

## Testing Strategy

### Unit Tests

- Provider factory: correct provider instantiation for each type
- Phone number normalization: international formats
- Message parsing: WEBJS vs NOWEB payloads
- HMAC verification: valid/invalid signatures

### Integration Tests

- Webhook → provider parse → DB store → realtime notification
- Send API → provider sendText → WAHA API → delivery ACK
- Media upload → Supabase Storage → media URL in message
- Session lifecycle: start → QR → connected → stop → delete

### E2E Tests

- Full conversation flow: customer sends WhatsApp message → AI responds → agent takes over → agent sends media → customer receives
- Broadcast: create → validate → send to WAHA recipients → track delivery

### Ban Avoidance Verification

- Monitor WAHA logs for correct sendSeen → typing → send sequence
- Verify random delays are within expected range
- Test with varying message lengths

### Compliance Engine Tests

- **HumanizationGuard:** Verify every outbound message triggers seen→typing→delay→send
- **RateGuard:** Test quiet hours blocking, warm-up limits, burst detection, per-contact frequency
- **ContentGuard:** Test suspicious URL blocking, duplicate detection, promotional content scoring
- **SecurityGuard:** Test HMAC failure rejection, tenant isolation validation
- **WarmupGuard:** Test phase progression, daily limit enforcement, admin override
- **PatternDetector:** Inject known bad patterns and verify detection scores
- **Health Check cron:** Mock WAHA server down → verify alert triggered + auto-restart attempted
- **Alert delivery:** Verify in-app, email, and webhook alert channels

### Monitoring Dashboard Tests (Doc 12)

- Verify all 3 cross-tenant admin API routes (Level 1) return correct data
- Verify all 16 per-tenant admin API routes (Level 2) return correct data
- Verify all 5 manager API routes return correct data (read-only subset)
- Test Level 1 polling (30s refresh of cross-tenant overview)
- Test Level 2 real-time subscriptions (insert compliance_alert → toast appears)
- Test alert acknowledge flow (admin and manager)
- Test warmup override (admin only — requires `whatsapp_monitoring.manage`)
- Test `isReadOnly` prop hides action buttons for manager view

---

## Rollout Strategy

1. **Dev environment first** — Test with a disposable WhatsApp number
2. **Deploy compliance engine** — Guards active from day 1 (even in dev). Metrics collection begins immediately.
3. **Single tenant pilot** — One real tenant on WAHA, **monitoring dashboard active**, observe compliance score for 1 week
4. **Gradual rollout** — Enable for more tenants. Monitor ban risk scores and delivery rates via dashboard. Tune warm-up schedule based on real data.
5. **Full availability** — Make WAHA the default option for new tenants. Compliance engine enforces warm-up automatically for every new account.
6. **Admin compliance settings** — Deploy per-tenant compliance configuration UI (`13_ADMIN_COMPLIANCE_SETTINGS.md`). Admins can customize guard thresholds, warmup phases, alert channels, and auto-remediation per tenant. ~5 developer days, can overlap with Phase 4.
