# 07 — Best Practices

> Ban avoidance, security hardening, humanization patterns, and operational guidelines for WAHA integration.
>
> **⚠️ Enforcement:** The practices in this document are **automatically enforced at runtime** by the Compliance Engine described in `11_COMPLIANCE_ENGINE.md`. The monitoring dashboard in `12_MONITORING_DASHBOARD.md` provides real-time visibility into compliance status.

---

## 1. Ban Avoidance (Critical)

### 1.1 The #1 Rule: Only Reply to Messages

WhatsApp's detection systems flag accounts that initiate conversations unprompted. The HSA system must:

- **Never send unsolicited messages** to numbers that haven't messaged first (except via approved broadcasts with opt-in)
- **Never bulk-add contacts** to groups
- **Never send identical messages** to multiple contacts in rapid succession
- **Track opt-in consent** — only broadcast to contacts who explicitly subscribed

### 1.2 Humanization Flow (Must Implement)

Every AI response must follow this sequence to mimic human behavior:

```
[Customer sends message]
     │
     ├─ 1. POST /api/sendSeen          ← Immediately mark as read
     │      { chatId, messageId, participant }
     │
     ├─ 2. POST /api/startTyping        ← Show "typing..." to customer
     │      { chatId }
     │
     ├─ 3. Wait: calculated delay       ← Simulate human reading + typing
     │      delay = f(response_length, random_jitter)
     │
     ├─ 4. POST /api/stopTyping         ← Stop typing indicator
     │      { chatId }
     │
     └─ 5. POST /api/sendText           ← Send the actual response
            { chatId, text }
```

### 1.3 Delay Calculation

```typescript
function calculateHumanDelay(responseText: string): number {
  // Average human types ~3.3 chars/second
  const typingTime = (responseText.length / 3.3) * 1000;

  // Add reading time (customer's message)
  const readingTime = 500 + Math.random() * 1500; // 0.5-2s

  // Total with jitter (±30%)
  const total = (readingTime + typingTime) * (0.7 + Math.random() * 0.6);

  // Clamp between 1s and 8s
  return Math.max(1000, Math.min(total, 8000));
}
```

### 1.4 Message Content Variation

- **Never send identical responses** — even for the same question, vary wording slightly
- **Use spintax patterns** for system messages (greetings, fallbacks):
  ```
  مرحبًا {بك|مجددًا|عزيزي العميل}! {كيف يمكنني مساعدتك|ما الذي تحتاج إليه|كيف أقدر أخدمك} {اليوم|؟}
  ```
- **AI responses naturally vary** — this is a strength of using AI for responses
- **Avoid URLs in messages** — they trigger spam detection. Use WhatsApp's built-in link preview or short links

### 1.5 Rate Limiting

The HSA system already has rate limiting in `whatsapp-send/index.ts`. Recommended limits for WAHA:

| Limit              | Value                                             | Rationale                               |
| ------------------ | ------------------------------------------------- | --------------------------------------- |
| Per minute         | 5 messages                                        | Avoid burst detection                   |
| Per hour           | 30 messages                                       | Sustainable pace                        |
| Per day            | 200 messages                                      | Below detection threshold               |
| Broadcast batch    | 10/minute                                         | With 3-10s random gaps between messages |
| New number warm-up | 10/day (week 1), 20/day (week 2), 50/day (week 3) | Gradual volume increase                 |

### 1.6 Account Warm-Up Strategy

For new WAHA numbers:

| Week | Daily Limit  | Actions                                          |
| ---- | ------------ | ------------------------------------------------ |
| 1    | 10 msgs/day  | Reply only, no broadcasts, join 2-3 groups       |
| 2    | 25 msgs/day  | Start with small broadcast lists (5-10)          |
| 3    | 50 msgs/day  | Increase broadcast size, maintain varied content |
| 4+   | 200 msgs/day | Full operation with all safety measures          |

### 1.7 Profile Setup Requirements

Before using a WAHA number for business:

- [ ] Set a profile picture (company logo)
- [ ] Set a business-appropriate "About" text
- [ ] Register as WhatsApp Business (if using Business features)
- [ ] Enable two-step verification on the phone
- [ ] Keep the phone number active (make occasional personal calls)

---

## 2. Security Hardening

### 2.1 WAHA Server Security

| Risk                               | Mitigation                                                |
| ---------------------------------- | --------------------------------------------------------- |
| WAHA dashboard exposed to internet | **IP whitelist** — only allow HSA server IPs              |
| API key brute force                | **Strong API key** (32+ chars), rate limit login attempts |
| Webhook spoofing                   | **HMAC-SHA256 verification** on every webhook             |
| Session hijacking                  | **Unique session names** per tenant, never share API keys |
| Data exposure                      | **HTTPS only** for WAHA server, TLS 1.2+                  |
| Server discovery                   | **Non-standard port**, no default paths exposed           |
| Media file access                  | **Signed URLs** with expiration for media files           |

### 2.2 Credential Management

```
NEVER store in code:
├── WAHA API keys
├── WAHA webhook secrets
├── WAHA server URLs (in production)
└── Session names with tenant identifiers

ALWAYS store in:
├── Supabase encrypted columns (messaging_channels.config)
├── Environment variables (for default/fallback config)
└── Vault/secrets manager (for high-security deployments)
```

### 2.3 Webhook Security Checklist

- [x] Verify HMAC signature on every request (GAP-03 — must fix)
- [ ] Validate `session` name in payload matches expected tenant
- [ ] Rate limit webhook endpoint (prevent DoS)
- [ ] Reject payloads larger than 10MB
- [ ] Log all failed verification attempts
- [ ] Alert on repeated failed verifications (potential attack)

### 2.4 Multi-Tenant Isolation

```
Tenant A's WAHA session MUST NOT be able to:
├── Read Tenant B's messages
├── Send messages as Tenant B
├── Access Tenant B's contacts
└── View Tenant B's session status

Isolation achieved via:
├── Unique session names (tenant_{slug}_{channel_id})
├── Separate webhook secrets per tenant
├── Tenant ID validation on every webhook
└── Service-role-only DB access in edge functions
```

---

## 3. Operational Guidelines

### 3.1 Monitoring & Alerting

| Metric                          | Threshold     | Action                            |
| ------------------------------- | ------------- | --------------------------------- |
| WAHA server ping failure        | 3 consecutive | Alert admin, pause broadcasts     |
| Session disconnected            | 5 minutes     | Auto-restart, alert if persistent |
| Message delivery failure rate   | >10%          | Alert, check WAHA logs            |
| Webhook processing latency      | >5 seconds    | Scale edge functions              |
| Rate limit hits                 | >50/hour      | Review sending patterns           |
| Signature verification failures | Any           | Security alert                    |

### 3.2 Session Recovery

```
Session disconnects are common. Recovery flow:

1. session.status event (status: STOPPED/FAILED)
2. Update DB: session_connected = false
3. Wait 30 seconds
4. Attempt auto-restart: POST /api/sessions/start
5. If QR needed: notify admin via email/push
6. If 3 restart failures: alert admin, pause auto-restart
7. Store undelivered messages in queue
8. On reconnect: drain message queue
```

### 3.3 Message Queue Management

When WAHA is temporarily unavailable:

```typescript
// Already partially implemented in whatsapp-send/index.ts
// Needs enhancement for WAHA-specific scenarios:

1. Check session status before sending
2. If disconnected → queue message with retry metadata
3. Retry with exponential backoff: 10s, 30s, 1m, 5m, 15m
4. Max retries: 5
5. After max retries: mark as failed, notify agent
6. On session reconnect: drain queue (oldest first, with rate limiting)
```

### 3.4 Engine Selection Guide

| Use Case                           | Recommended Engine | Reason                               |
| ---------------------------------- | ------------------ | ------------------------------------ |
| Standard business bot              | NOWEB              | Lightest, most features              |
| High-value account (ban-sensitive) | WEBJS              | Mimics real browser, lower detection |
| Performance-critical               | GOWS               | Go-based, very fast                  |
| Buttons/Lists/Polls needed         | NOWEB              | Only engine that supports these      |
| Labels needed                      | NOWEB              | Only engine with label support       |

### 3.5 WAHA Environment Variables

```bash
# Required
WAHA_API_KEY=strong-random-key-32-chars-minimum
WAHA_DEFAULT_SESSION=default

# Recommended
WAHA_LOG_LEVEL=info          # Use 'debug' only for troubleshooting
WAHA_LOG_FORMAT=PRETTY       # Use JSON in production for log parsing
WHATSAPP_DEFAULT_ENGINE=NOWEB
WAHA_WORKER_THREADS=4        # Based on expected concurrent sessions

# Storage (recommended for production)
WAHA_MEDIA_STORAGE=S3        # or LOCAL
WAHA_S3_BUCKET=waha-media
WAHA_S3_REGION=me-south-1
WAHA_S3_ENDPOINT=https://your-s3-endpoint

# Security
WAHA_DASHBOARD_ENABLED=false  # Disable in production
WHATSAPP_HOOK_EVENTS=message,message.ack,session.status,message.reaction,call.received
```

---

## 4. Common Pitfalls to Avoid

### 4.1 Ban Triggers

- ❌ Sending to numbers that haven't messaged you first
- ❌ Sending identical messages to many contacts rapidly
- ❌ Using new accounts for high-volume sending immediately
- ❌ Including suspicious URLs in messages
- ❌ Sending at odd hours (respect quiet hours: 9 PM – 8 AM)
- ❌ Ignoring customer replies (always respond within session)
- ❌ Not marking messages as read

### 4.2 Technical Mistakes

- ❌ Exposing WAHA dashboard to the internet without auth
- ❌ Using the same webhook secret for all tenants
- ❌ Not handling session disconnects gracefully
- ❌ Sending media without checking file size limits
- ❌ Not escaping HTML in message content (WhatsApp uses plain text)
- ❌ Assuming NOWEB and WEBJS payloads have the same structure

### 4.3 Architecture Anti-Patterns

- ❌ Calling WAHA API synchronously in webhook handler (use fire-and-forget)
- ❌ Storing WAHA credentials in client-side code
- ❌ Hardcoding provider-specific logic in shared components
- ❌ Skipping message deduplication (WAHA may send duplicate webhooks)
- ❌ Not implementing message queuing for send failures
- ❌ Implementing best practices as documentation-only without runtime enforcement (see `11_COMPLIANCE_ENGINE.md`)
- ❌ No monitoring or alerting for WhatsApp health (see `12_MONITORING_DASHBOARD.md`)

---

## 5. Enforcement Reference

Each best practice section above maps to a specific compliance guard:

| Best Practice                  | Enforced By                              | Auto-Remediation                    |
| ------------------------------ | ---------------------------------------- | ----------------------------------- |
| 1.1 Only reply to messages     | `RateGuard.checkContactFrequency`        | Blocks unsolicited sends            |
| 1.2 Humanization flow          | `HumanizationGuard.sendWithHumanization` | Wraps every send automatically      |
| 1.3 Rate limits / warm-up      | `RateGuard` + `WarmupGuard`              | Blocks sends exceeding limits       |
| 1.4 Quiet hours                | `RateGuard.checkQuietHours`              | Blocks sends 9PM-8AM                |
| 2.x Security rules             | `SecurityGuard`                          | Rejects invalid webhooks            |
| 3.x Operational rules          | `HealthChecker` (cron)                   | Auto-restarts disconnected sessions |
| 4.1 Ban triggers               | `PatternDetector`                        | Pauses sends at ban risk ≥70        |
| 4.2 Technical mistakes         | `ContentGuard`                           | Blocks high-risk content            |
| 4.3 Architecture anti-patterns | `12_MONITORING_DASHBOARD.md` Tab 3       | Live checklist with status          |

See `11_COMPLIANCE_ENGINE.md` for full guard specifications and `12_MONITORING_DASHBOARD.md` for the admin monitoring UI.
