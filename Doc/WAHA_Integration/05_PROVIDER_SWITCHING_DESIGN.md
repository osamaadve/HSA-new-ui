# 05 — Provider Switching Design

> Architecture for seamless Meta ↔ WAHA ↔ Twilio switching at the tenant level.

---

## Current Architecture (Already Solid)

The HSA platform already has a provider abstraction layer that supports per-tenant provider selection:

```
messaging_channels table
├── tenant_id
├── channel_type = 'whatsapp'
├── provider_type = 'waha' | 'meta_cloud' | 'twilio'
├── config (JSONB) = provider-specific credentials
├── session_name
├── is_enabled
└── webhook_secret
```

The factory pattern in `factory.ts` creates the correct provider instance:

```typescript
// Current flow (already works):
channelConfig = DB.get(tenant_id, 'whatsapp')
provider = createProviderFromChannelConfig(channelConfig)
provider.sendTextMessage(to, text)  // Dispatches to correct API
```

---

## Required Enhancements

### 1. Provider-Aware Feature Flags

Each provider has different capabilities. The system must know **at runtime** what features are available for the active provider.

**Current `PROVIDER_FEATURES` (in factory.ts):**
```typescript
PROVIDER_FEATURES = {
  waha: {
    textMessages: true,
    templateMessages: false,
    mediaMessages: false,      // ← Must become true after P0
    sessionManagement: true,
    qrCodeAuth: true,
    webhookSignature: true,
  },
  meta_cloud: { ... },
  twilio: { ... },
}
```

**Proposed expanded feature flags:**
```typescript
PROVIDER_FEATURES = {
  waha: {
    textMessages: true,
    templateMessages: false,    // WAHA doesn't use Meta templates
    mediaMessages: true,        // After P0 implementation
    sessionManagement: true,
    qrCodeAuth: true,
    webhookSignature: true,
    // New flags:
    messagingWindow: false,     // No 24h window restriction
    presenceControl: true,      // sendSeen, typing indicators
    reactionSupport: true,
    interactiveMessages: true,  // polls, buttons, lists (NOWEB)
    labelsSupport: true,        // WhatsApp Business labels
    groupsSupport: true,
    contactsSync: true,
    callHandling: true,
    statusStories: true,
    eventMessages: true,        // appointment messages (NOWEB)
    healthCheck: true,
  },
  meta_cloud: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    webhookSignature: true,
    messagingWindow: true,      // 24h window enforced
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    groupsSupport: false,
    contactsSync: false,
    callHandling: false,
    statusStories: false,
    eventMessages: false,
    healthCheck: false,
  },
  twilio: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    webhookSignature: true,
    messagingWindow: true,      // Twilio follows Meta window
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    groupsSupport: false,
    contactsSync: false,
    callHandling: false,
    statusStories: false,
    eventMessages: false,
    healthCheck: false,
  },
}
```

### 2. UI Conditional Rendering

The admin UI must adapt based on the tenant's active provider:

| UI Element | Meta Cloud | WAHA | Twilio |
|------------|-----------|------|--------|
| Session controls (start/stop/restart) | Hidden | Shown | Hidden |
| QR code scanner | Hidden | Shown | Hidden |
| Template picker (closed window) | Shown | Hidden | Shown |
| Messaging window indicator | Shown | Hidden | Shown |
| Media send buttons | Shown | Shown (after P0) | Shown |
| Labels management | Hidden | Shown | Hidden |
| Reaction buttons | Hidden | Shown | Hidden |
| Health status | Hidden | Shown | Hidden |
| Engine selector (NOWEB/WEBJS) | Hidden | Shown | Hidden |

**Implementation approach:**

```typescript
// In UI components, use a hook:
const { providerType, features } = useWhatsAppProvider(tenantId)

// Conditional rendering:
{features.sessionManagement && <WhatsAppSessionControls ... />}
{features.messagingWindow && <MessagingWindowIndicator ... />}
{features.presenceControl && <TypingIndicator ... />}
```

### 3. Edge Function Provider-Aware Logic

#### Webhook Handler (whatsapp-webhook/index.ts)

```typescript
// After creating provider:
const isWAHA = provider.name === 'waha'

// Humanization (WAHA only):
if (isWAHA) {
  await (provider as WAHAProvider).sendSeen(chatId, messageId)
  await (provider as WAHAProvider).startTyping(chatId)
}

// ... process AI response ...

if (isWAHA) {
  await (provider as WAHAProvider).stopTyping(chatId)
}

await provider.sendTextMessage(chatId, response)
```

#### Send Function (whatsapp-send/index.ts)

```typescript
// Media messages:
if (messageType === 'image') {
  if (provider.sendImage) {
    result = await provider.sendImage(to, url, caption)
  } else {
    return error('Media not supported by provider')
  }
}

// Template messages (Meta/Twilio only):
if (messageType === 'template') {
  if (!provider.sendTemplateMessage) {
    // WAHA: Send as regular text (no window restriction)
    result = await provider.sendTextMessage(to, messageText)
  } else {
    result = await provider.sendTemplateMessage(to, templateId, params, language)
  }
}
```

#### Conversation Send Route (social-conversations/[sessionId]/send)

```typescript
// Current (broken for WAHA):
if (!windowOpen) {
  if (!template_name) {
    return error('Template required')  // Wrong for WAHA!
  }
}

// Fixed:
const features = PROVIDER_FEATURES[conv.provider_type]
if (features.messagingWindow && !windowOpen) {
  if (!template_name) {
    return error('Template required for closed messaging window')
  }
}
// For WAHA: window check is skipped entirely
```

---

## Provider Switching Workflow

When a tenant switches from Meta Cloud to WAHA (or vice versa):

### 1. Pre-Switch Checklist
- [ ] WAHA server is running and accessible
- [ ] WAHA API key is configured
- [ ] Session name is chosen (e.g., `tenant_{slug}`)
- [ ] Webhook URL is set in WAHA config
- [ ] Phone number is ready for QR pairing

### 2. Switch Process
1. Manager opens WhatsApp Config Dialog
2. Changes provider from "Meta Cloud" to "WAHA"
3. Enters WAHA server URL, API key, session name
4. Saves config → updates `messaging_channels` table
5. Goes to "Status" tab → Scans QR code
6. Session starts → Messages flow through WAHA

### 3. Post-Switch Considerations
- **Conversation history is preserved** — stored in HSA DB, not tied to provider
- **Contact IDs remain the same** — phone numbers are the canonical identifier
- **Templates are not available** — WAHA can send free-form; template picker should be hidden
- **Messaging window indicator should be hidden** — no 24h restriction
- **Delivery status format may differ** — WAHA uses ack numbers (1/2/3), Meta uses named statuses

### 4. Rollback
- Simply switch `provider_type` back to `meta_cloud` in config
- Re-enter Meta credentials
- No QR scan needed (Meta Cloud is always-on)

---

## Multi-Number Support (Future)

Some tenants may want multiple WhatsApp numbers (e.g., sales + support). The current `messaging_channels` table supports this with multiple rows:

```sql
-- Tenant with 2 WhatsApp numbers:
INSERT INTO messaging_channels (tenant_id, channel_type, provider_type, session_name)
VALUES 
  ('tenant_1', 'whatsapp', 'waha', 'sales_line'),
  ('tenant_1', 'whatsapp', 'meta_cloud', 'support_line');
```

This would require:
- Session name routing in webhook handler (already partially implemented)
- UI for managing multiple WhatsApp channels per tenant
- Conversation assignment to specific number/channel
