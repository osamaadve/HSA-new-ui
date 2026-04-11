# 09 — Edge Function Changes

> Detailed change specifications for Supabase Edge Functions and shared provider modules.

---

## 1. Shared Provider Layer Changes

### 1.1 `_shared/whatsapp-providers/types.ts`

#### Add Presence Methods to WhatsAppProvider Interface

```typescript
// Add after getQRCode in the interface:

// =====================================================
// PRESENCE & HUMANIZATION (for WAHA-like providers)
// =====================================================

/**
 * Mark a message as "seen" (read receipt)
 * Critical for ban avoidance — must be called before processing
 */
sendSeen?(chatId: string, messageId: string, participant?: string): Promise<void>

/**
 * Show typing indicator to the customer
 */
startTyping?(chatId: string): Promise<void>

/**
 * Stop typing indicator
 */
stopTyping?(chatId: string): Promise<void>

/**
 * Set online/offline presence
 */
setPresence?(online: boolean): Promise<void>
```

#### Add Media Methods to WhatsAppProvider Interface

```typescript
// Add after sendTemplateMessage in the interface:

/**
 * Send an image message
 * @param to Phone number or chatId
 * @param media Image URL or base64 data
 * @param caption Optional caption text
 */
sendImage?(to: string, media: string | MediaPayload, caption?: string): Promise<SendResult>

/**
 * Send a document/file message
 */
sendFile?(to: string, media: string | MediaPayload, filename?: string, caption?: string): Promise<SendResult>

/**
 * Send a voice message (OGG opus format)
 */
sendVoice?(to: string, media: string | MediaPayload): Promise<SendResult>

/**
 * Send a video message
 */
sendVideo?(to: string, media: string | MediaPayload, caption?: string): Promise<SendResult>

/**
 * Send a location pin
 */
sendLocation?(to: string, lat: number, lng: number, title?: string, address?: string): Promise<SendResult>

/**
 * Send a reaction emoji to a message
 */
sendReaction?(chatId: string, messageId: string, emoji: string): Promise<SendResult>

/**
 * Download media from a received message
 * Returns the media as a blob/buffer with mime type
 */
downloadMedia?(messageId: string): Promise<MediaDownloadResult | null>

/**
 * Check if a phone number exists on WhatsApp
 */
checkPhoneExists?(phone: string): Promise<{ exists: boolean; chatId?: string }>

/**
 * Ping the provider server for health check
 */
ping?(): Promise<boolean>
```

#### Add New Type Definitions

```typescript
/** Media payload for sending */
export interface MediaPayload {
  url?: string; // Public URL to media file
  data?: string; // Base64-encoded media data
  mimetype?: string; // MIME type (e.g., 'image/jpeg')
  filename?: string; // Original filename
}

/** Result of downloading media */
export interface MediaDownloadResult {
  data: Uint8Array;
  mimetype: string;
  filename?: string;
}

/** Extended message types for sending */
export type SendMessageType =
  | "text"
  | "image"
  | "video"
  | "voice"
  | "file"
  | "location"
  | "template"
  | "reaction"
  | "poll"
  | "buttons"
  | "list";
```

---

### 1.2 `_shared/whatsapp-providers/waha.ts`

#### Fix Webhook Signature Verification

```typescript
// Replace the current sync verifyWebhookSignature with proper async HMAC:

async verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> {
    if (!this.webhookSecret) {
        console.warn('WAHA: Webhook secret not configured, skipping verification')
        return true
    }

    if (!signature) {
        console.error('WAHA: Missing webhook signature')
        return false
    }

    try {
        const expectedSignature = await hmacSha256(this.webhookSecret, payload)
        const providedHash = signature.replace('sha256=', '')

        // Constant-time comparison
        if (expectedSignature.length !== providedHash.length) {
            return false
        }

        let result = 0
        for (let i = 0; i < expectedSignature.length; i++) {
            result |= expectedSignature.charCodeAt(i) ^ providedHash.charCodeAt(i)
        }

        return result === 0
    } catch (error) {
        console.error('WAHA: Signature verification error:', error)
        return false
    }
}
```

#### Add Presence/Humanization Methods

```typescript
async sendSeen(chatId: string, messageId: string, participant?: string): Promise<void> {
    try {
        const body: Record<string, unknown> = {
            session: this.sessionName,
            chatId,
            messageId,
        }
        if (participant) body.participant = participant

        await fetch(`${this.serverUrl}/api/sendSeen`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': this.apiKey,
            },
            body: JSON.stringify(body),
        })
    } catch (error) {
        // Non-critical — log but don't throw
        console.warn('WAHA sendSeen failed:', error)
    }
}

async startTyping(chatId: string): Promise<void> {
    try {
        await fetch(`${this.serverUrl}/api/startTyping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': this.apiKey,
            },
            body: JSON.stringify({
                session: this.sessionName,
                chatId,
            }),
        })
    } catch (error) {
        console.warn('WAHA startTyping failed:', error)
    }
}

async stopTyping(chatId: string): Promise<void> {
    try {
        await fetch(`${this.serverUrl}/api/stopTyping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': this.apiKey,
            },
            body: JSON.stringify({
                session: this.sessionName,
                chatId,
            }),
        })
    } catch (error) {
        console.warn('WAHA stopTyping failed:', error)
    }
}
```

#### Add Media Send Methods

```typescript
async sendImage(to: string, media: string | MediaPayload, caption?: string): Promise<SendResult> {
    const chatId = to.includes('@') ? to : this.formatChatId(to)

    try {
        const body: Record<string, unknown> = {
            session: this.sessionName,
            chatId,
        }

        if (typeof media === 'string') {
            body.file = { url: media }
        } else {
            body.file = {
                url: media.url,
                data: media.data,
                mimetype: media.mimetype,
                filename: media.filename,
            }
        }

        if (caption) body.caption = caption

        const response = await fetch(`${this.serverUrl}/api/sendImage`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': this.apiKey,
            },
            body: JSON.stringify(body),
        })

        if (!response.ok) {
            const errorText = await response.text()
            return { success: false, error: errorText, errorCode: `HTTP_${response.status}` }
        }

        const data = await response.json()
        return { success: true, messageId: data.id || data.key?.id }
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
            errorCode: 'EXCEPTION',
        }
    }
}

// sendFile, sendVoice, sendVideo follow the same pattern
// with their respective WAHA endpoints:
// POST /api/sendFile, POST /api/sendVoice, POST /api/sendVideo
```

#### Add Health Check

```typescript
async ping(): Promise<boolean> {
    try {
        const response = await fetch(`${this.serverUrl}/ping`, {
            method: 'GET',
            headers: { 'X-Api-Key': this.apiKey },
            signal: AbortSignal.timeout(5000), // 5s timeout
        })
        return response.ok
    } catch {
        return false
    }
}
```

#### Add Phone Verification

```typescript
async checkPhoneExists(phone: string): Promise<{ exists: boolean; chatId?: string }> {
    const normalized = this.formatPhoneNumber(phone)
    const chatId = this.formatChatId(normalized)

    try {
        const response = await fetch(
            `${this.serverUrl}/api/contacts/check-exists?phone=${encodeURIComponent(normalized)}&session=${this.sessionName}`,
            {
                method: 'GET',
                headers: { 'X-Api-Key': this.apiKey },
            }
        )

        if (!response.ok) return { exists: false }

        const data = await response.json()
        return {
            exists: data.numberExists || false,
            chatId: data.chatId || chatId,
        }
    } catch {
        return { exists: false }
    }
}
```

#### Fix startSession Webhook Configuration

```typescript
async startSession(webhookUrl?: string): Promise<SessionResult> {
    try {
        const sessionConfig: Record<string, unknown> = {
            name: this.sessionName,
        }

        // Only set config if we have webhook URL
        if (webhookUrl || this.webhookSecret) {
            const webhook: Record<string, unknown> = {
                url: webhookUrl || '',
                events: [
                    'message', 'message.ack', 'message.reaction',
                    'session.status', 'call.received',
                ],
            }

            if (this.webhookSecret) {
                webhook.hmac = { key: this.webhookSecret }
            }

            sessionConfig.config = { webhooks: [webhook] }
        }

        const response = await fetch(`${this.serverUrl}/api/sessions/start`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': this.apiKey,
            },
            body: JSON.stringify(sessionConfig),
        })

        if (!response.ok) {
            const error = await response.text()
            return { success: false, error }
        }

        return { success: true, sessionName: this.sessionName }
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        }
    }
}
```

---

### 1.3 `_shared/whatsapp-providers/factory.ts`

#### Update PROVIDER_FEATURES

```typescript
export const PROVIDER_FEATURES = {
  waha: {
    textMessages: true,
    templateMessages: false, // WAHA doesn't use Meta templates
    mediaMessages: true, // Updated from false
    sessionManagement: true,
    qrCodeAuth: true,
    webhookSignature: true,
    // New flags:
    messagingWindow: false, // No 24h window restriction
    presenceControl: true,
    reactionSupport: true,
    interactiveMessages: true, // polls, buttons, lists (NOWEB)
    labelsSupport: true,
    healthCheck: true,
  },
  meta_cloud: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    webhookSignature: true,
    messagingWindow: true,
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    healthCheck: false,
  },
  twilio: {
    textMessages: true,
    templateMessages: true,
    mediaMessages: true,
    sessionManagement: false,
    qrCodeAuth: false,
    webhookSignature: true,
    messagingWindow: true,
    presenceControl: false,
    reactionSupport: false,
    interactiveMessages: false,
    labelsSupport: false,
    healthCheck: false,
  },
} as const;
```

---

### 1.4 New: `_shared/media-handler.ts`

Shared utility for downloading media from WAHA and uploading to Supabase Storage:

```typescript
/**
 * Download media from WAHA and upload to Supabase Storage
 *
 * @param mediaUrl - URL from WAHA webhook payload (payload.media.url)
 * @param tenantSchema - Tenant schema name for storage path
 * @param contactId - Contact ID for organizing files
 * @param mimetype - MIME type of the media
 * @param filename - Original filename (optional)
 * @returns Public URL of the uploaded file in Supabase Storage
 */
export async function downloadAndStoreMedia(
  mediaUrl: string,
  supabase: SupabaseClient,
  tenantSchema: string,
  contactId: string,
  mimetype: string,
  filename?: string,
): Promise<string | null> {
  try {
    // 1. Download from WAHA
    const response = await fetch(mediaUrl);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);

    const blob = await response.blob();
    const buffer = new Uint8Array(await blob.arrayBuffer());

    // 2. Generate storage path
    const ext = getExtFromMime(mimetype) || "bin";
    const storageName =
      filename || `${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const storagePath = `${tenantSchema}/chat-media/${contactId}/${storageName}`;

    // 3. Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from("chat-media")
      .upload(storagePath, buffer, {
        contentType: mimetype,
        upsert: false,
      });

    if (error) throw error;

    // 4. Get public URL
    const { data: urlData } = supabase.storage
      .from("chat-media")
      .getPublicUrl(storagePath);

    return urlData.publicUrl;
  } catch (error) {
    console.error("Media download/store failed:", error);
    return null;
  }
}

function getExtFromMime(mime: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "docx",
  };
  return map[mime] || mime.split("/")[1] || "bin";
}
```

---

### 1.5 `_shared/channel-types.ts`

```typescript
// Update WhatsApp channel config:
whatsapp: {
    // ... existing fields ...
    typingIndicatorSupported: true,  // Changed from false — WAHA supports typing
    // Note: This is a platform-level default. Whether the active provider
    // supports it is determined by PROVIDER_FEATURES.
}
```

---

## 2. Webhook Edge Function Changes

### `supabase/functions/whatsapp-webhook/index.ts`

#### 2.1 Add Humanization to Message Processing

In the `handleMessageEventAsync` function, after deduplication and before AI processing:

```typescript
// After: const claimed = await tryClaimMessage(...)
// Before: const aiResponse = await callAIChatRAG(...)

// === HUMANIZATION (WAHA only) ===
const isWAHA = provider.name === "waha";
const wahaProvider = isWAHA ? (provider as WAHAProvider) : null;

if (wahaProvider?.sendSeen) {
  // Mark message as read immediately
  await wahaProvider.sendSeen(
    parsedMessage.rawChatId || wahaProvider.formatChatId(parsedMessage.from),
    parsedMessage.messageId,
  );
}

if (wahaProvider?.startTyping) {
  // Show typing indicator while processing
  await wahaProvider.startTyping(
    parsedMessage.rawChatId || wahaProvider.formatChatId(parsedMessage.from),
  );
}

// ... [AI processing happens here] ...

// Calculate human-like delay before sending response
if (isWAHA && aiResponseText) {
  const delay = calculateHumanDelay(aiResponseText);
  await new Promise((resolve) => setTimeout(resolve, delay));
}

if (wahaProvider?.stopTyping) {
  await wahaProvider.stopTyping(
    parsedMessage.rawChatId || wahaProvider.formatChatId(parsedMessage.from),
  );
}

// ... [Send response] ...
```

#### 2.2 Add Media Message Handling

```typescript
// In handleMessageEventAsync, after text processing:

if (parsedMessage.hasMedia && parsedMessage.mediaUrl) {
  // Download media from WAHA and store in Supabase
  const storedUrl = await downloadAndStoreMedia(
    parsedMessage.mediaUrl,
    supabaseAdmin,
    tenantSchema,
    contactId,
    parsedMessage.mediaMimeType || "application/octet-stream",
    undefined,
  );

  // Store message with media metadata
  await supabaseAdmin.rpc("store_media_message", {
    p_session_id: sessionId,
    p_role: "user",
    p_content: parsedMessage.mediaCaption || parsedMessage.text || "[media]",
    p_media_type: parsedMessage.mediaType || "document",
    p_media_url: storedUrl || parsedMessage.mediaUrl,
    p_media_mime_type: parsedMessage.mediaMimeType,
    p_media_filename: parsedMessage.mediaFilename,
    p_media_caption: parsedMessage.mediaCaption,
    p_external_message_id: parsedMessage.messageId,
    p_channel: "whatsapp",
  });

  // For AI processing: include caption text if available
  // Skip AI if message is media-only with no caption
  if (!parsedMessage.text && !parsedMessage.mediaCaption) {
    // Send acknowledgment for media-only messages
    const ackMessage = "شكرًا، تم استلام الملف. هل تحتاج مساعدة إضافية؟";
    await provider.sendTextMessage(replyTo, ackMessage);
    return;
  }
}
```

#### 2.3 Handle Reaction Events

```typescript
// Add to the event type switch in the main handler:

case 'message.reaction': {
    const reaction = webhookEvent.rawPayload as {
        payload: {
            id: string
            reaction: { text: string }
            from: string
        }
    }

    if (reaction?.payload) {
        await supabaseAdmin.rpc('update_message_reaction', {
            p_external_message_id: reaction.payload.id,
            p_emoji: reaction.payload.reaction?.text || '',
            p_reactor_phone: normalizePhoneNumber(reaction.payload.from),
        })
    }
    break
}
```

#### 2.4 Handle Call Events

```typescript
// Add to the event type switch:

case 'call.received': {
    const call = webhookEvent.rawPayload as {
        payload: {
            id: string
            from: string
            isVideo: boolean
            isGroup: boolean
        }
    }

    if (call?.payload) {
        // Auto-reject if configured
        const autoReject = channelConfig?.config?.waha_auto_reject_calls

        if (autoReject && wahaProvider) {
            await fetch(`${wahaProvider.serverUrl}/api/${wahaProvider.sessionName}/calls/reject`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Api-Key': wahaProvider.apiKey,
                },
                body: JSON.stringify({
                    from: call.payload.from,
                    id: call.payload.id,
                }),
            })
        }

        // Log the call event
        await supabaseAdmin.from(`${tenantSchema}.call_events`).insert({
            channel: 'whatsapp',
            caller_phone: normalizePhoneNumber(call.payload.from),
            call_waha_id: call.payload.id,
            is_video: call.payload.isVideo,
            is_group: call.payload.isGroup,
            action: autoReject ? 'rejected' : 'received',
        })
    }
    break
}
```

---

## 3. Send Edge Function Changes

### `supabase/functions/whatsapp-send/index.ts`

#### 3.1 Add Media Message Type Support

```typescript
// In the main handler, after text message handling:

const messageType = body.message_type || "text";

switch (messageType) {
  case "text":
    // Existing text send logic
    result = await provider.sendTextMessage(replyTo, message);
    break;

  case "image":
    if (!provider.sendImage) {
      return respond({ error: "Media not supported by provider" }, 400);
    }
    result = await provider.sendImage(replyTo, body.media_url, body.caption);
    break;

  case "file":
    if (!provider.sendFile) {
      return respond({ error: "File send not supported by provider" }, 400);
    }
    result = await provider.sendFile(
      replyTo,
      body.media_url,
      body.filename,
      body.caption,
    );
    break;

  case "voice":
    if (!provider.sendVoice) {
      return respond({ error: "Voice send not supported by provider" }, 400);
    }
    result = await provider.sendVoice(replyTo, body.media_url);
    break;

  case "video":
    if (!provider.sendVideo) {
      return respond({ error: "Video send not supported by provider" }, 400);
    }
    result = await provider.sendVideo(replyTo, body.media_url, body.caption);
    break;

  case "location":
    if (!provider.sendLocation) {
      return respond({ error: "Location send not supported by provider" }, 400);
    }
    result = await provider.sendLocation(
      replyTo,
      body.lat,
      body.lng,
      body.title,
      body.address,
    );
    break;

  case "template":
    // Existing template logic — but skip for WAHA
    if (!provider.sendTemplateMessage) {
      // WAHA: Send as regular text (no window restriction)
      result = await provider.sendTextMessage(replyTo, message);
    } else {
      result = await provider.sendTemplateMessage(
        replyTo,
        body.template_name,
        body.template_params,
        body.template_language,
        body.template_header_params,
      );
    }
    break;

  default:
    return respond({ error: `Unknown message type: ${messageType}` }, 400);
}

// Store message with media metadata if applicable
if (result.success && messageType !== "text" && messageType !== "template") {
  await storeMediaMessage(supabaseAdmin, {
    sessionId,
    role: "agent",
    content: body.caption || body.message || `[${messageType}]`,
    mediaType: messageType,
    mediaUrl: body.media_url,
    agentId: body.agent_id,
    externalMessageId: result.messageId,
  });
}
```

#### 3.2 Add Humanization Before Agent Send (Optional)

For agent-initiated messages, optionally add humanization:

```typescript
// Before sending agent message (if WAHA and humanization enabled):
const isWAHA = provider.name === "waha";
const humanizationEnabled =
  channelConfig?.config?.waha_humanization_enabled !== false;

if (isWAHA && humanizationEnabled && provider.startTyping) {
  await provider.startTyping(replyTo);
  // Short delay for agent messages (1-2s)
  await new Promise((r) => setTimeout(r, 1000 + Math.random() * 1000));
  await provider.stopTyping?.(replyTo);
}
```

---

## 4. Utility: Humanization Delay Calculator

### New: `_shared/humanization.ts`

```typescript
/**
 * Calculate a human-like delay based on response text length.
 * Simulates reading the customer's message + typing the response.
 */
export function calculateHumanDelay(responseText: string): number {
  // Average human types ~3.3 characters per second
  const typingTimeMs = (responseText.length / 3.3) * 1000;

  // Reading time for the customer's message (0.5-2s)
  const readingTimeMs = 500 + Math.random() * 1500;

  // Total with jitter (±30%)
  const total = (readingTimeMs + typingTimeMs) * (0.7 + Math.random() * 0.6);

  // Clamp between 800ms and 6000ms
  return Math.max(800, Math.min(total, 6000));
}

/**
 * Calculate delay for broadcast messages (longer, more variation)
 */
export function calculateBroadcastDelay(): number {
  // 3-10 seconds between broadcast messages
  return 3000 + Math.random() * 7000;
}
```

---

## 5. Compliance Engine Integration (Phase 4)

> Full spec: `11_COMPLIANCE_ENGINE.md`

### 5.1 Guard Integration in `whatsapp-webhook/index.ts`

The `handleMessageEventAsync` function wraps its send logic with the ComplianceEngine:

```typescript
import { ComplianceEngine } from "../_shared/compliance/engine.ts";

// At the start of handleMessageEventAsync:
const compliance = new ComplianceEngine(
  supabase,
  tenantId,
  schemaName,
  channelConfig,
);

// REPLACES direct sendSeen/startTyping/stopTyping calls from Section 2.1:
// Instead of manually calling provider.sendSeen, provider.startTyping, etc.,
// the HumanizationGuard wraps the entire send sequence:

if (compliance.isWAHA()) {
  const sendResult = await compliance.humanize.sendWithHumanization(
    chatId,
    message.messageId,
    () => provider.sendTextMessage(replyTo, responseText),
    responseText,
  );
} else {
  const sendResult = await provider.sendTextMessage(replyTo, responseText);
}

// After send — non-blocking pattern detection:
compliance
  .detectPatterns()
  .catch((err) => console.warn("Pattern detection failed:", err));

// At end of function — flush metrics:
await compliance.flush();
```

### 5.2 Guard Integration in `whatsapp-send/index.ts`

The send function replaces its existing `checkRateLimit` with the compliance guards:

```typescript
import { ComplianceEngine } from '../_shared/compliance/engine.ts'

// REPLACES existing checkRateLimit() call (lines 186-212):
const compliance = new ComplianceEngine(supabase, body.tenant_id, tenant.schema_name, channelConfig)

// Rate guard (replaces checkRateLimit)
const rateResult = await compliance.rate.checkSendAllowed(body.tenant_id, tenant.schema_name, {
    contactPhone: phoneNumber!,
    timezone: 'Asia/Riyadh',
})
if (!rateResult.allowed) {
    if (body.add_to_queue) {
        await queueMessage(supabase, tenant.schema_name, { ... })
        return respond({ success: true, queued: true, reason: rateResult.reason })
    }
    return respond({ success: false, error: rateResult.message }, 429)
}

// Content guard (NEW — scans message before send)
const contentResult = compliance.content.analyze(sanitizedMessage, {
    businessDomain: channelConfig.config?.business_domain,
    recentOutboundMessages: await getRecentOutbound(supabase, tenant.schema_name, phoneNumber!, 5),
})
if (!contentResult.allowed) {
    compliance.metrics.record('content_guard.message_blocked', {
        tenantId: body.tenant_id,
        riskScore: contentResult.riskScore,
        warnings: contentResult.warnings,
    })
    return respond({ success: false, error: 'رسالة محظورة: ' + contentResult.warnings[0]?.message }, 400)
}

// Warm-up guard
const warmupResult = await compliance.warmup.getCurrentPhase(body.tenant_id, tenant.schema_name, supabase)
if (warmupResult.dailyRemaining <= 0) {
    return respond({ success: false, error: warmupResult.message || 'تم الوصول لحد الإرسال اليومي' }, 429)
}

// After send — flush metrics:
await compliance.flush()
```

### 5.3 New: `supabase/functions/waha-health-check/index.ts`

Scheduled cron function that runs every 5 minutes:

```typescript
// Triggered by Supabase cron: */5 * * * *
// See 11_COMPLIANCE_ENGINE.md Section 2.3 for full implementation

// Summary of what it does:
// 1. Fetches all active WAHA channel configs
// 2. For each tenant:
//    a. Pings WAHA server (GET /ping)
//    b. Checks session status (GET /api/sessions/{name})
//    c. Calculates delivery failure rate (last 1 hour)
//    d. Checks warm-up compliance
//    e. Calculates overall compliance score (7 categories)
// 3. Stores health check results in waha_health_checks table
// 4. Stores compliance score in compliance_scores table
// 5. Triggers alerts for critical issues (inserts into compliance_alerts)
// 6. Auto-remediates: restart disconnected sessions, pause sends at high ban risk
```

### 5.4 New Files Summary (Compliance Module)

| File                                       | Purpose                                          | Lines (est.) |
| ------------------------------------------ | ------------------------------------------------ | ------------ |
| `_shared/compliance/engine.ts`             | Facade class — single entry point for all guards | ~80          |
| `_shared/compliance/humanization-guard.ts` | sendSeen→typing→delay→send wrapper               | ~100         |
| `_shared/compliance/rate-guard.ts`         | Quiet hours, warm-up, burst, contact frequency   | ~200         |
| `_shared/compliance/content-guard.ts`      | Message content risk scanner                     | ~150         |
| `_shared/compliance/security-guard.ts`     | HMAC, tenant isolation, payload size             | ~60          |
| `_shared/compliance/warmup-guard.ts`       | Progressive volume scaling                       | ~100         |
| `_shared/compliance/pattern-detector.ts`   | Post-send behavioral analysis                    | ~150         |
| `_shared/compliance/metrics.ts`            | Buffered event collector                         | ~80          |
| `_shared/compliance/health-checker.ts`     | WAHA server health check logic                   | ~120         |
| `_shared/compliance/alerts.ts`             | Alert triggering and delivery                    | ~100         |
| `_shared/compliance/types.ts`              | Shared interfaces and types                      | ~80          |
| `_shared/compliance/mod.ts`                | Barrel exports                                   | ~15          |
| `waha-health-check/index.ts`               | Scheduled cron function                          | ~150         |
