# 11 — WAHA Compliance Engine

> Runtime enforcement system that **forces** best practices to be applied automatically.
> The system prevents violations before they happen, not just documents them.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                     COMPLIANCE ENGINE                                │
│                                                                      │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐   │
│  │   GUARD LAYER    │  │  MONITOR LAYER   │  │   ALERT LAYER    │   │
│  │  (Enforcement)   │  │  (Observation)   │  │  (Notification)  │   │
│  │                  │  │                  │  │                  │   │
│  │ • Rate Guard     │  │ • Event Logger   │  │ • Ban Risk Alert │   │
│  │ • Humanize Guard │  │ • Health Checker │  │ • Health Alert   │   │
│  │ • Content Guard  │  │ • Pattern Detect │  │ • Quota Alert    │   │
│  │ • Window Guard   │  │ • Metric Agg     │  │ • Anomaly Alert  │   │
│  │ • Warm-up Guard  │  │ • Audit Trail    │  │ • Digest Report  │   │
│  │ • Security Guard │  │ • Score Calc     │  │                  │   │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘   │
│           │                     │                      │            │
│  ┌────────┴─────────────────────┴──────────────────────┴─────────┐  │
│  │                    COMPLIANCE STATE STORE                      │  │
│  │         (DB tables + in-memory counters per tenant)           │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
         │                    │                     │
    Edge Functions      API Routes           Cron / Scheduled
    (webhook/send)      (admin panel)        (health checks)
```

---

## 1. GUARD LAYER — Runtime Enforcement

Guards are **interceptors** embedded in edge functions that **block or modify** behavior to enforce compliance. They are not optional — they execute automatically.

### 1.1 Humanization Guard

**Location:** `supabase/functions/_shared/compliance/humanization-guard.ts`

**Purpose:** Forces the sendSeen → typing → delay → stopTyping → send sequence on every outgoing message for WAHA providers.

```typescript
/**
 * HumanizationGuard wraps every outgoing message with human-like behavior.
 * It CANNOT be bypassed — it's built into the message pipeline.
 */
export class HumanizationGuard {
  private config: HumanizationConfig;
  private provider: WAHAProvider;
  private metrics: ComplianceMetrics;

  constructor(
    provider: WAHAProvider,
    config: HumanizationConfig,
    metrics: ComplianceMetrics,
  ) {
    this.provider = provider;
    this.config = config;
    this.metrics = metrics;
  }

  /**
   * Execute the full humanization sequence before sending a message.
   * This is NOT optional — it wraps the actual send call.
   */
  async sendWithHumanization(
    chatId: string,
    messageId: string, // Incoming message to mark as read
    sendFn: () => Promise<SendResult>,
    responseText: string,
  ): Promise<SendResult> {
    const startTime = Date.now();

    // Step 1: Mark as seen (ALWAYS)
    try {
      await this.provider.sendSeen(chatId, messageId);
      this.metrics.record("humanization.seen_sent", { chatId });
    } catch (err) {
      this.metrics.record("humanization.seen_failed", {
        chatId,
        error: String(err),
      });
      // Continue — don't block message on seen failure
    }

    // Step 2: Start typing (ALWAYS)
    try {
      await this.provider.startTyping(chatId);
      this.metrics.record("humanization.typing_started", { chatId });
    } catch (err) {
      this.metrics.record("humanization.typing_failed", {
        chatId,
        error: String(err),
      });
    }

    // Step 3: Calculate and wait human-like delay
    const delay = this.calculateDelay(responseText);
    this.metrics.record("humanization.delay_applied", {
      chatId,
      delayMs: delay,
    });
    await sleep(delay);

    // Step 4: Stop typing
    try {
      await this.provider.stopTyping(chatId);
    } catch {
      // Non-critical
    }

    // Step 5: Actually send the message
    const result = await sendFn();

    // Step 6: Record compliance metrics
    const totalTime = Date.now() - startTime;
    this.metrics.record("humanization.complete", {
      chatId,
      delayMs: delay,
      totalMs: totalTime,
      success: result.success,
    });

    return result;
  }

  private calculateDelay(text: string): number {
    const baseTypingMs = (text.length / this.config.charsPerSecond) * 1000;
    const readingMs =
      this.config.readingDelayMinMs +
      Math.random() *
        (this.config.readingDelayMaxMs - this.config.readingDelayMinMs);
    const total =
      (readingMs + baseTypingMs) *
      (1 -
        this.config.jitterPercent / 100 +
        Math.random() * ((2 * this.config.jitterPercent) / 100));
    return Math.max(
      this.config.minDelayMs,
      Math.min(total, this.config.maxDelayMs),
    );
  }
}

interface HumanizationConfig {
  charsPerSecond: number; // Default: 3.3
  readingDelayMinMs: number; // Default: 500
  readingDelayMaxMs: number; // Default: 2000
  jitterPercent: number; // Default: 30
  minDelayMs: number; // Default: 800
  maxDelayMs: number; // Default: 6000
}
```

**Integration in `whatsapp-webhook/index.ts`:**

```typescript
// BEFORE (current — no humanization):
const sendResult = await provider.sendTextMessage(replyTo, responseText);

// AFTER (enforced — cannot be skipped):
const guard = new HumanizationGuard(
  provider,
  tenantConfig.humanization,
  metrics,
);
const sendResult = await guard.sendWithHumanization(
  chatId,
  message.messageId,
  () => provider.sendTextMessage(replyTo, responseText),
  responseText,
);
```

---

### 1.2 Rate Guard

**Location:** `supabase/functions/_shared/compliance/rate-guard.ts`

**Purpose:** Enforces message rate limits with automatic warm-up scaling and quiet hours.

```typescript
export class RateGuard {
  /**
   * Check if a message can be sent RIGHT NOW.
   * Returns: { allowed: true } or { allowed: false, reason, retryAfterMs }
   */
  async checkSendAllowed(
    tenantId: string,
    schemaName: string,
    context: SendContext,
  ): Promise<RateCheckResult> {
    // 1. Quiet hours check
    const quietCheck = this.checkQuietHours(context.timezone);
    if (!quietCheck.allowed) {
      this.metrics.record("rate_guard.quiet_hours_blocked", { tenantId });
      return quietCheck;
    }

    // 2. Warm-up phase check (new accounts)
    const warmupCheck = await this.checkWarmupLimits(tenantId, schemaName);
    if (!warmupCheck.allowed) {
      this.metrics.record("rate_guard.warmup_blocked", { tenantId });
      return warmupCheck;
    }

    // 3. Burst detection (too many messages in short window)
    const burstCheck = await this.checkBurstLimit(tenantId, schemaName);
    if (!burstCheck.allowed) {
      this.metrics.record("rate_guard.burst_blocked", { tenantId });
      return burstCheck;
    }

    // 4. Per-contact frequency check (don't spam same person)
    const contactCheck = await this.checkContactFrequency(
      tenantId,
      schemaName,
      context.contactPhone,
    );
    if (!contactCheck.allowed) {
      this.metrics.record("rate_guard.contact_frequency_blocked", { tenantId });
      return contactCheck;
    }

    // 5. Daily limit check
    const dailyCheck = await this.checkDailyLimit(tenantId, schemaName);
    if (!dailyCheck.allowed) {
      this.metrics.record("rate_guard.daily_limit_blocked", { tenantId });
      return dailyCheck;
    }

    return { allowed: true };
  }

  private checkQuietHours(timezone: string): RateCheckResult {
    const now = new Date().toLocaleString("en-US", { timeZone: timezone });
    const hour = new Date(now).getHours();
    // Default quiet hours: 9 PM - 8 AM
    if (hour >= 21 || hour < 8) {
      const nextAllowed =
        hour >= 21
          ? new Date(new Date(now).setHours(32, 0, 0, 0)) // 8 AM next day
          : new Date(new Date(now).setHours(8, 0, 0, 0));
      return {
        allowed: false,
        reason: "quiet_hours",
        message: "الرسائل متوقفة خلال ساعات الهدوء (9 مساءً - 8 صباحًا)",
        retryAfterMs: nextAllowed.getTime() - Date.now(),
      };
    }
    return { allowed: true };
  }

  private async checkWarmupLimits(
    tenantId: string,
    schema: string,
  ): Promise<RateCheckResult> {
    // Get account age (days since first message sent)
    const accountAge = await this.getAccountAgeDays(tenantId, schema);

    // Warm-up schedule
    const warmupLimits: Record<number, number> = {
      7: 10, // Week 1: 10 msgs/day
      14: 25, // Week 2: 25 msgs/day
      21: 50, // Week 3: 50 msgs/day
      28: 100, // Week 4: 100 msgs/day
    };

    let dailyLimit = 200; // Default (post warm-up)
    for (const [days, limit] of Object.entries(warmupLimits)) {
      if (accountAge <= Number(days)) {
        dailyLimit = limit;
        break;
      }
    }

    const todayCount = await this.getTodayMessageCount(tenantId, schema);
    if (todayCount >= dailyLimit) {
      return {
        allowed: false,
        reason: "warmup_limit",
        message: `حد التهيئة: ${dailyLimit} رسالة/يوم (عمر الحساب: ${accountAge} يوم)`,
        retryAfterMs: this.msUntilMidnight(),
      };
    }
    return { allowed: true };
  }

  private async checkBurstLimit(
    tenantId: string,
    schema: string,
  ): Promise<RateCheckResult> {
    // No more than 5 messages in 60 seconds
    const recentCount = await this.getRecentMessageCount(tenantId, schema, 60);
    if (recentCount >= 5) {
      return {
        allowed: false,
        reason: "burst_limit",
        message: "تم إرسال عدد كبير من الرسائل في وقت قصير. انتظر قليلاً.",
        retryAfterMs: 15000,
      };
    }
    return { allowed: true };
  }

  private async checkContactFrequency(
    tenantId: string,
    schema: string,
    phone: string,
  ): Promise<RateCheckResult> {
    // No more than 3 outgoing messages to same contact without reply
    const unansweredCount = await this.getUnansweredOutboundCount(
      tenantId,
      schema,
      phone,
    );
    if (unansweredCount >= 3) {
      return {
        allowed: false,
        reason: "contact_frequency",
        message: "تم إرسال 3 رسائل متتالية بدون رد. انتظر رد العميل.",
        retryAfterMs: 0, // No auto-retry — wait for customer reply
      };
    }
    return { allowed: true };
  }
}
```

---

### 1.3 Content Guard

**Location:** `supabase/functions/_shared/compliance/content-guard.ts`

**Purpose:** Scans outgoing messages for patterns that trigger WhatsApp spam detection.

```typescript
export class ContentGuard {
  /**
   * Analyze message content for ban-risk patterns.
   * Returns warnings and optionally blocks high-risk messages.
   */
  analyze(message: string, context: ContentContext): ContentAnalysis {
    const warnings: ContentWarning[] = [];
    let riskScore = 0;

    // 1. Suspicious URL detection
    const urls = message.match(/https?:\/\/[^\s]+/gi) || [];
    if (urls.length > 0) {
      const suspiciousUrls = urls.filter(
        (u) =>
          u.includes("bit.ly") ||
          u.includes("tinyurl") ||
          u.includes("goo.gl") ||
          u.includes("t.co") ||
          !u.includes(context.businessDomain || ""),
      );
      if (suspiciousUrls.length > 0) {
        warnings.push({
          code: "SUSPICIOUS_URL",
          severity: "high",
          message: "رسالة تحتوي على روابط مختصرة أو غير معروفة",
          details: suspiciousUrls,
        });
        riskScore += 30;
      }
    }

    // 2. Message too similar to recent sends (duplicate content)
    if (context.recentOutboundMessages) {
      const similarity = this.checkSimilarity(
        message,
        context.recentOutboundMessages,
      );
      if (similarity > 0.85) {
        warnings.push({
          code: "DUPLICATE_CONTENT",
          severity: "medium",
          message: "رسالة مشابهة جدًا لرسالة سابقة",
          details: { similarity: Math.round(similarity * 100) + "%" },
        });
        riskScore += 20;
      }
    }

    // 3. Excessive formatting / special characters
    const specialCharRatio =
      (message.match(/[^\w\s\u0600-\u06FF]/g) || []).length / message.length;
    if (specialCharRatio > 0.3) {
      warnings.push({
        code: "EXCESSIVE_FORMATTING",
        severity: "low",
        message: "رسالة تحتوي على نسبة عالية من الرموز الخاصة",
      });
      riskScore += 10;
    }

    // 4. All-caps detection (Latin text)
    const latinText = message.replace(/[^\x00-\x7F]/g, "");
    if (latinText.length > 10 && latinText === latinText.toUpperCase()) {
      warnings.push({
        code: "ALL_CAPS",
        severity: "low",
        message: "رسالة بأحرف كبيرة بالكامل (قد تُعتبر صراخ/سبام)",
      });
      riskScore += 10;
    }

    // 5. Promotional keywords detection
    const promoPatterns = [
      /عرض\s*(خاص|حصري|محدود)/,
      /خصم\s*\d+%/,
      /اشتر[يك]?\s*(الآن|اليوم)/,
      /free|discount|offer|limited/i,
    ];
    const promoHits = promoPatterns.filter((p) => p.test(message));
    if (promoHits.length >= 2) {
      warnings.push({
        code: "PROMOTIONAL_CONTENT",
        severity: "medium",
        message: "رسالة تحتوي على محتوى ترويجي مكثف",
      });
      riskScore += 15;
    }

    // 6. Message length check (too long = suspicious)
    if (message.length > 3000) {
      warnings.push({
        code: "MESSAGE_TOO_LONG",
        severity: "low",
        message: "رسالة طويلة جدًا — قد يتم تقسيمها أو تصنيفها كسبام",
      });
      riskScore += 5;
    }

    // 7. Phone numbers in message body (potential spam signal)
    const phoneNumbers = message.match(/\+?\d[\d\s-]{8,}/g) || [];
    if (phoneNumbers.length > 1) {
      warnings.push({
        code: "EMBEDDED_PHONES",
        severity: "medium",
        message: "رسالة تحتوي على أرقام هواتف متعددة",
      });
      riskScore += 15;
    }

    return {
      allowed: riskScore < 60, // Block if risk score >= 60
      riskScore,
      warnings,
      suggestedAction:
        riskScore >= 60
          ? "block"
          : riskScore >= 40
            ? "warn_and_log"
            : riskScore >= 20
              ? "log"
              : "allow",
    };
  }

  private checkSimilarity(a: string, recentMessages: string[]): number {
    // Simple Jaccard similarity on word sets
    const wordsA = new Set(a.toLowerCase().split(/\s+/));
    let maxSim = 0;
    for (const b of recentMessages) {
      const wordsB = new Set(b.toLowerCase().split(/\s+/));
      const intersection = new Set([...wordsA].filter((w) => wordsB.has(w)));
      const union = new Set([...wordsA, ...wordsB]);
      const sim = intersection.size / union.size;
      if (sim > maxSim) maxSim = sim;
    }
    return maxSim;
  }
}
```

---

### 1.4 Security Guard

**Location:** `supabase/functions/_shared/compliance/security-guard.ts`

**Purpose:** Enforces webhook signature verification, tenant isolation, and credential safety.

```typescript
export class SecurityGuard {
  /**
   * Verify webhook authenticity. BLOCKS request if invalid.
   * This replaces the broken stub in waha.ts.
   */
  async verifyWebhook(
    provider: WhatsAppProvider,
    signature: string | null,
    rawBody: string,
    tenantId: string,
    metrics: ComplianceMetrics,
  ): Promise<{ valid: boolean; reason?: string }> {
    // Track all verification attempts
    metrics.record("security.webhook_verify_attempt", { tenantId });

    if (!signature) {
      metrics.record("security.webhook_no_signature", {
        tenantId,
        severity: "critical",
      });
      return { valid: false, reason: "missing_signature" };
    }

    const isValid = await provider.verifyWebhookSignature(signature, rawBody);
    if (!isValid) {
      metrics.record("security.webhook_invalid_signature", {
        tenantId,
        severity: "critical",
        signaturePrefix: signature.substring(0, 10),
      });
      return { valid: false, reason: "invalid_signature" };
    }

    metrics.record("security.webhook_verified", { tenantId });
    return { valid: true };
  }

  /**
   * Validate tenant isolation — session belongs to claiming tenant.
   */
  validateTenantIsolation(
    sessionName: string,
    tenantId: string,
    channelConfig: ChannelConfig,
  ): boolean {
    // Session name should match tenant or be explicitly configured
    const expectedSession = channelConfig.session_name;
    if (expectedSession && sessionName !== expectedSession) {
      return false;
    }
    return true;
  }

  /**
   * Check payload size to prevent DoS.
   */
  validatePayloadSize(rawBody: string, maxBytes: number = 10_000_000): boolean {
    return new TextEncoder().encode(rawBody).length <= maxBytes;
  }
}
```

---

### 1.5 Warm-up Guard

**Location:** `supabase/functions/_shared/compliance/warmup-guard.ts`

**Purpose:** Enforces progressive volume increase for new WAHA accounts.

```typescript
export class WarmupGuard {
  private schedule: WarmupSchedule = {
    // Day ranges → daily message limit
    phases: [
      { maxDays: 7, dailyLimit: 10, label: "الأسبوع الأول" },
      { maxDays: 14, dailyLimit: 25, label: "الأسبوع الثاني" },
      { maxDays: 21, dailyLimit: 50, label: "الأسبوع الثالث" },
      { maxDays: 28, dailyLimit: 100, label: "الأسبوع الرابع" },
      { maxDays: Infinity, dailyLimit: 200, label: "وضع الإنتاج" },
    ],
    // Per-broadcast limits during warmup
    broadcastBatchSize: [
      { maxDays: 7, batchSize: 5 },
      { maxDays: 14, batchSize: 10 },
      { maxDays: 21, batchSize: 25 },
      { maxDays: 28, batchSize: 50 },
      { maxDays: Infinity, batchSize: 100 },
    ],
  };

  async getCurrentPhase(
    tenantId: string,
    schema: string,
    supabase: any,
  ): Promise<WarmupPhase> {
    const accountAgeDays = await this.getAccountAgeDays(
      tenantId,
      schema,
      supabase,
    );
    const todaySent = await this.getTodaySentCount(tenantId, schema, supabase);

    const phase = this.schedule.phases.find(
      (p) => accountAgeDays <= p.maxDays,
    )!;
    const batchLimit = this.schedule.broadcastBatchSize.find(
      (p) => accountAgeDays <= p.maxDays,
    )!;

    return {
      ageDays: accountAgeDays,
      label: phase.label,
      dailyLimit: phase.dailyLimit,
      dailyUsed: todaySent,
      dailyRemaining: Math.max(0, phase.dailyLimit - todaySent),
      broadcastBatchSize: batchLimit.batchSize,
      isWarmingUp: accountAgeDays <= 28,
      percentComplete: Math.min(100, Math.round((accountAgeDays / 28) * 100)),
    };
  }
}
```

---

## 2. MONITOR LAYER — Observation & Metrics

### 2.1 Compliance Metrics Collector

**Location:** `supabase/functions/_shared/compliance/metrics.ts`

Every guard emits structured events to a central metrics collector:

```typescript
export class ComplianceMetrics {
  private buffer: ComplianceEvent[] = [];
  private flushInterval = 5000; // Flush every 5 seconds

  /**
   * Record a compliance event. Non-blocking, buffered.
   */
  record(eventType: string, data: Record<string, unknown> = {}): void {
    this.buffer.push({
      event_type: eventType,
      tenant_id: (data.tenantId as string) || this.defaultTenantId,
      channel: "whatsapp",
      severity: (data.severity as string) || "info",
      data: JSON.stringify(data),
      created_at: new Date().toISOString(),
    });

    // Auto-flush if buffer is large
    if (this.buffer.length >= 50) {
      this.flush();
    }
  }

  /**
   * Flush buffered events to database.
   */
  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;

    const events = [...this.buffer];
    this.buffer = [];

    try {
      await this.supabase.rpc("bulk_insert_compliance_events", {
        p_events: events,
      });
    } catch (err) {
      console.error("Compliance metrics flush failed:", err);
      // Re-add to buffer for next flush attempt
      this.buffer.unshift(...events);
    }
  }
}
```

### 2.2 Event Categories

All compliance events are categorized:

| Category          | Event Types                                                                                                  | Severity         |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | ---------------- |
| `humanization.*`  | `seen_sent`, `seen_failed`, `typing_started`, `typing_failed`, `delay_applied`, `complete`                   | info/warning     |
| `rate_guard.*`    | `quiet_hours_blocked`, `warmup_blocked`, `burst_blocked`, `contact_frequency_blocked`, `daily_limit_blocked` | warning/error    |
| `content_guard.*` | `suspicious_url`, `duplicate_content`, `promotional_blocked`, `message_blocked`                              | warning/critical |
| `security.*`      | `webhook_verified`, `webhook_no_signature`, `webhook_invalid_signature`, `tenant_isolation_fail`             | info/critical    |
| `session.*`       | `connected`, `disconnected`, `qr_needed`, `restart_attempt`, `restart_failed`                                | info/error       |
| `health.*`        | `ping_success`, `ping_failed`, `version_check`, `degraded`                                                   | info/error       |
| `delivery.*`      | `sent`, `delivered`, `read`, `failed`, `failure_rate_high`                                                   | info/error       |
| `warmup.*`        | `phase_changed`, `limit_reached`, `broadcast_limited`                                                        | info/warning     |
| `pattern.*`       | `identical_messages_detected`, `rapid_send_detected`, `unsolicited_send_detected`, `odd_hours_send`          | warning/critical |

### 2.3 Health Checker (Scheduled)

**Location:** `supabase/functions/waha-health-check/index.ts`

A **scheduled edge function** (runs every 5 minutes via cron) that monitors all active WAHA sessions:

```typescript
// Cron schedule: */5 * * * * (every 5 minutes)
// Checks:
// 1. WAHA server reachability (GET /ping)
// 2. Session connection status (GET /api/sessions/{name})
// 3. Message delivery failure rate (last 1 hour)
// 4. Unprocessed webhook queue depth
// 5. Rate limit proximity (approaching daily limit)

async function healthCheck(supabase: SupabaseClient): Promise<void> {
  // Get all active WAHA tenants
  const { data: channels } = await supabase.rpc("get_active_waha_channels");

  for (const channel of channels || []) {
    const checks: HealthCheckResult[] = [];

    // 1. Server reachable?
    const pingOk = await pingWahaServer(
      channel.config.waha_server_url,
      channel.config.waha_api_key,
    );
    checks.push({
      check: "server_reachable",
      passed: pingOk,
      severity: pingOk ? "ok" : "critical",
    });

    // 2. Session connected?
    if (pingOk) {
      const sessionStatus = await getSessionStatus(channel);
      checks.push({
        check: "session_connected",
        passed: sessionStatus === "WORKING",
        severity:
          sessionStatus === "WORKING"
            ? "ok"
            : sessionStatus === "SCAN_QR_CODE"
              ? "warning"
              : "critical",
        details: { status: sessionStatus },
      });
    }

    // 3. Delivery failure rate
    const failureRate = await getDeliveryFailureRate(
      supabase,
      channel.tenant_id,
      60,
    );
    checks.push({
      check: "delivery_failure_rate",
      passed: failureRate < 0.1,
      severity:
        failureRate < 0.05 ? "ok" : failureRate < 0.1 ? "warning" : "critical",
      details: { rate: Math.round(failureRate * 100) + "%" },
    });

    // 4. Warm-up compliance
    const warmup = await getWarmupPhase(
      supabase,
      channel.tenant_id,
      channel.schema_name,
    );
    const warmupUsagePercent = (warmup.dailyUsed / warmup.dailyLimit) * 100;
    checks.push({
      check: "warmup_compliance",
      passed: warmupUsagePercent < 90,
      severity:
        warmupUsagePercent < 70
          ? "ok"
          : warmupUsagePercent < 90
            ? "warning"
            : "critical",
      details: { ...warmup },
    });

    // Store health check results
    await supabase.rpc("store_health_check", {
      p_tenant_id: channel.tenant_id,
      p_channel: "whatsapp",
      p_checks: checks,
      p_overall_status: checks.some((c) => c.severity === "critical")
        ? "critical"
        : checks.some((c) => c.severity === "warning")
          ? "warning"
          : "healthy",
    });

    // Trigger alerts for critical issues
    for (const check of checks.filter((c) => c.severity === "critical")) {
      await triggerAlert(supabase, channel.tenant_id, check);
    }
  }
}
```

### 2.4 Pattern Detector

**Location:** `supabase/functions/_shared/compliance/pattern-detector.ts`

Runs **after each send** to detect ban-risk behavioral patterns:

```typescript
export class PatternDetector {
  /**
   * Analyze recent sending patterns for ban risk.
   * Called after each message send.
   */
  async analyze(
    tenantId: string,
    schemaName: string,
    supabase: SupabaseClient,
  ): Promise<PatternAnalysis> {
    const patterns: DetectedPattern[] = [];

    // Pattern 1: Identical messages to multiple contacts
    const duplicates = await this.detectDuplicateContent(
      tenantId,
      schemaName,
      supabase,
    );
    if (duplicates.detected) {
      patterns.push({
        type: "identical_messages",
        severity: "high",
        description: `${duplicates.count} رسائل متطابقة أُرسلت لجهات مختلفة خلال ${duplicates.windowMinutes} دقيقة`,
        banRiskIncrease: 25,
      });
    }

    // Pattern 2: Rapid sequential sends (machine-gun pattern)
    const rapid = await this.detectRapidSends(tenantId, schemaName, supabase);
    if (rapid.detected) {
      patterns.push({
        type: "rapid_sequential",
        severity: "high",
        description: `${rapid.count} رسائل في ${rapid.windowSeconds} ثانية — نمط آلي واضح`,
        banRiskIncrease: 30,
      });
    }

    // Pattern 3: Unsolicited messages (outbound without prior inbound)
    const unsolicited = await this.detectUnsolicitedSends(
      tenantId,
      schemaName,
      supabase,
    );
    if (unsolicited.detected) {
      patterns.push({
        type: "unsolicited_messages",
        severity: "critical",
        description: `${unsolicited.count} رسائل أُرسلت لجهات لم تراسلنا أولاً`,
        banRiskIncrease: 40,
      });
    }

    // Pattern 4: Sends during quiet hours
    const quietHour = this.checkCurrentQuietHours();
    if (quietHour.isQuiet) {
      patterns.push({
        type: "quiet_hours_violation",
        severity: "medium",
        description: "إرسال رسائل خلال ساعات الهدوء",
        banRiskIncrease: 10,
      });
    }

    // Pattern 5: No humanization detected (messages sent without seen/typing)
    const noHumanize = await this.detectMissingHumanization(
      tenantId,
      schemaName,
      supabase,
    );
    if (noHumanize.detected) {
      patterns.push({
        type: "no_humanization",
        severity: "high",
        description: `${noHumanize.count} رسائل أُرسلت بدون محاكاة بشرية (بدون قراءة/كتابة)`,
        banRiskIncrease: 20,
      });
    }

    // Pattern 6: High bounce/failure rate
    const failRate = await this.getFailureRate(
      tenantId,
      schemaName,
      supabase,
      60,
    );
    if (failRate > 0.15) {
      patterns.push({
        type: "high_failure_rate",
        severity: "high",
        description: `نسبة فشل التسليم ${Math.round(failRate * 100)}% — قد يشير لأرقام غير صحيحة`,
        banRiskIncrease: 15,
      });
    }

    // Calculate overall ban risk score (0-100)
    const banRiskScore = Math.min(
      100,
      patterns.reduce((sum, p) => sum + p.banRiskIncrease, 0),
    );

    return {
      patterns,
      banRiskScore,
      banRiskLevel:
        banRiskScore >= 70
          ? "critical"
          : banRiskScore >= 40
            ? "high"
            : banRiskScore >= 20
              ? "medium"
              : "low",
      recommendation:
        banRiskScore >= 70
          ? "إيقاف الإرسال فورًا ومراجعة الأنماط"
          : banRiskScore >= 40
            ? "تقليل حجم الإرسال ومراجعة المحتوى"
            : "الوضع طبيعي",
    };
  }
}
```

### 2.5 Compliance Score Calculator

Aggregates all metrics into a single **compliance score** per tenant:

```typescript
export interface ComplianceScore {
  overall: number; // 0-100 (100 = fully compliant)
  categories: {
    humanization: number; // Are we simulating human behavior?
    rateCompliance: number; // Are we respecting rate limits?
    contentSafety: number; // Is message content safe?
    security: number; // Are webhooks verified, credentials safe?
    sessionHealth: number; // Is session stable and connected?
    deliveryRate: number; // Are messages being delivered?
    warmupCompliance: number; // Are we following warm-up schedule?
  };
  banRiskScore: number; // 0-100 (0 = no risk, 100 = imminent ban)
  recommendations: string[]; // Arabic action items
  lastUpdated: string;
}

// Calculated every 5 minutes per tenant via the health check cron
```

---

## 3. ALERT LAYER — Notifications

### 3.1 Alert Rules

| Rule                    | Trigger                                  | Action                             | Cooldown  |
| ----------------------- | ---------------------------------------- | ---------------------------------- | --------- |
| Ban Risk Critical       | `banRiskScore >= 70`                     | Pause all sends + notify admin     | 30 min    |
| Ban Risk High           | `banRiskScore >= 40`                     | Warn admin, reduce broadcast speed | 15 min    |
| Session Disconnected    | `session.status != WORKING` for 5+ min   | Auto-restart + notify admin        | 10 min    |
| WAHA Server Down        | `ping_failed` 3x consecutive             | Pause sends + critical alert       | 5 min     |
| Delivery Failure Spike  | `failure_rate > 15%` in 1 hour           | Warn admin, log investigation      | 30 min    |
| Webhook Signature Fail  | Any `security.webhook_invalid_signature` | Security alert to admin            | Immediate |
| Daily Limit Approaching | `daily_used/daily_limit > 80%`           | Inform admin                       | 1 hour    |
| Warmup Violation        | Send attempted beyond warm-up limit      | Block send + warn                  | 1 hour    |
| Quiet Hours Violation   | Broadcast scheduled during quiet hours   | Block + reschedule to morning      | Once      |
| Unsolicited Send        | Outbound to non-opted-in contact         | Block + critical alert             | Immediate |

### 3.2 Alert Delivery

> **⚠️ Expanded by `13_ADMIN_COMPLIANCE_SETTINGS.md`:** The `AlertConfig` below is the base design. Doc 13 expands this into a richer `AlertSettings` interface with channel details nested inside `channels` (including `emailAddresses`, `whatsappNumber`, `externalWebhookUrl`), plus `minimumSeverity`, `cooldownMinutes`, and `autoRemediation` sub-objects. Use doc 13's `AlertSettings` structure during implementation.

```typescript
interface AlertConfig {
  // Where to send alerts
  channels: {
    inApp: boolean; // Always true — show in admin dashboard
    email: boolean; // Send email to manager
    whatsapp: boolean; // Send alert via WhatsApp to admin number
    webhook: boolean; // POST to external monitoring webhook
  };
  // External webhook URL (e.g., Slack, Discord, PagerDuty)
  externalWebhookUrl?: string;
  // Admin email(s) for email alerts
  adminEmails?: string[];
  // Admin WhatsApp number for critical alerts
  adminWhatsAppNumber?: string;
}
```

### 3.3 Auto-Remediation Actions

Some alerts trigger **automatic corrective actions**:

| Alert                | Auto-Remediation                             |
| -------------------- | -------------------------------------------- |
| Session disconnected | Auto-restart session (max 3 attempts)        |
| Ban risk critical    | Pause all outbound sends for 30 min          |
| Burst detected       | Throttle to 1 msg/10s for 5 min              |
| High failure rate    | Enable phone verification for next 100 sends |
| WAHA server down     | Queue messages, retry when server back       |

---

## 4. DATABASE SCHEMA

### 4.1 Compliance Events Table

```sql
CREATE TABLE IF NOT EXISTS {schema}.compliance_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,           -- 'humanization.seen_sent', 'rate_guard.blocked', etc.
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    severity TEXT NOT NULL DEFAULT 'info', -- 'info', 'warning', 'error', 'critical'
    data JSONB DEFAULT '{}',            -- Event-specific payload
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partition by month for performance (events are high-volume)
CREATE INDEX idx_compliance_events_type ON {schema}.compliance_events(event_type);
CREATE INDEX idx_compliance_events_severity ON {schema}.compliance_events(severity) WHERE severity IN ('warning', 'error', 'critical');
CREATE INDEX idx_compliance_events_created ON {schema}.compliance_events(created_at);

-- Auto-cleanup: delete events older than 90 days
-- (via scheduled function or pg_cron)
```

### 4.2 Compliance Scores Table (Aggregated)

```sql
CREATE TABLE IF NOT EXISTS {schema}.compliance_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    overall_score INTEGER NOT NULL,     -- 0-100
    ban_risk_score INTEGER NOT NULL,    -- 0-100
    categories JSONB NOT NULL,          -- { humanization: 95, rateCompliance: 80, ... }
    detected_patterns JSONB DEFAULT '[]',
    recommendations JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_scores_created ON {schema}.compliance_scores(created_at);
```

### 4.3 Health Checks Table

```sql
CREATE TABLE IF NOT EXISTS {schema}.waha_health_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    overall_status TEXT NOT NULL,       -- 'healthy', 'warning', 'critical'
    checks JSONB NOT NULL,             -- Array of individual check results
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_health_checks_created ON {schema}.waha_health_checks(created_at);
```

### 4.4 Compliance Alerts Table

```sql
CREATE TABLE IF NOT EXISTS {schema}.compliance_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_type TEXT NOT NULL,           -- 'ban_risk_critical', 'session_disconnected', etc.
    severity TEXT NOT NULL,             -- 'warning', 'error', 'critical'
    message TEXT NOT NULL,              -- Arabic description
    data JSONB DEFAULT '{}',
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by UUID,               -- User who acknowledged
    acknowledged_at TIMESTAMPTZ,
    auto_remediation_applied BOOLEAN DEFAULT FALSE,
    auto_remediation_action TEXT,       -- What was done automatically
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_alerts_unack ON {schema}.compliance_alerts(acknowledged) WHERE acknowledged = FALSE;
CREATE INDEX idx_compliance_alerts_severity ON {schema}.compliance_alerts(severity);
```

### 4.5 Warmup Tracking Table

```sql
CREATE TABLE IF NOT EXISTS {schema}.waha_warmup_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    first_message_at TIMESTAMPTZ,       -- When was the first message ever sent
    current_phase TEXT NOT NULL DEFAULT 'week_1',
    daily_limit INTEGER NOT NULL DEFAULT 10,
    is_warmup_complete BOOLEAN DEFAULT FALSE,
    warmup_override BOOLEAN DEFAULT FALSE, -- Admin can force skip warmup
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 5. INTEGRATION POINTS

### 5.1 Where Guards Are Injected

| Edge Function                | Guards Applied                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `whatsapp-webhook/index.ts`  | SecurityGuard (verify signature), HumanizationGuard (before AI response send)           |
| `whatsapp-send/index.ts`     | RateGuard (before send), ContentGuard (scan message), WarmupGuard (check limits)        |
| `broadcast-sender/index.ts`  | RateGuard (batch pacing), ContentGuard (scan), WarmupGuard, PatternDetector (post-send) |
| `waha-health-check/index.ts` | HealthChecker (scheduled, all tenants)                                                  |

### 5.2 Guard Initialization

> **⚠️ Updated by `13_ADMIN_COMPLIANCE_SETTINGS.md`:** The constructor below shows the base design. Doc 13 section 8.2 updates this to `ComplianceEngine.create(supabase, tenantId, schemaName, channelConfig)` — an async factory that loads per-tenant settings from the `compliance_settings` table and passes them to each guard. Use the doc 13 version during implementation.

```typescript
// In whatsapp-webhook/index.ts — add at the top of handleMessageEventAsync:

import { ComplianceEngine } from "../_shared/compliance/engine.ts";

// Base design (see doc 13 section 8.2 for async factory version):
const compliance = new ComplianceEngine(
  supabase,
  tenantId,
  schemaName,
  channelConfig,
);

// Security check (already done in main handler, but double-check)
// ... existing signature verification ...

// Before sending AI response — wrap with humanization:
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

// After send — pattern detection (non-blocking):
compliance
  .detectPatterns()
  .catch((err) => console.warn("Pattern detection failed:", err));
```

```typescript
// In whatsapp-send/index.ts — add before provider.sendTextMessage:

// Base design (see doc 13 section 8.2 for async factory version):
const compliance = new ComplianceEngine(
  supabase,
  body.tenant_id,
  tenant.schema_name,
  channelConfig,
);

// Rate check (replaces existing checkRateLimit)
const rateResult = await compliance.rate.checkSendAllowed(
  body.tenant_id,
  tenant.schema_name,
  {
    contactPhone: phoneNumber!,
    timezone: "Asia/Riyadh",
  },
);
if (!rateResult.allowed) {
  return respond(
    {
      success: false,
      error: rateResult.message,
      retryAfterMs: rateResult.retryAfterMs,
    },
    429,
  );
}

// Content check
const contentResult = compliance.content.analyze(sanitizedMessage, {
  businessDomain: channelConfig.config?.business_domain,
  recentOutboundMessages: await getRecentOutbound(
    supabase,
    tenant.schema_name,
    phoneNumber!,
    5,
  ),
});
if (!contentResult.allowed) {
  return respond(
    {
      success: false,
      error: "رسالة محظورة: " + contentResult.warnings[0]?.message,
    },
    400,
  );
}
```

### 5.3 Compliance Engine Facade

```typescript
/**
 * ComplianceEngine — single entry point for all guards and monitors.
 * Created once per request, provides access to all subsystems.
 */
export class ComplianceEngine {
    public readonly humanize: HumanizationGuard
    public readonly rate: RateGuard
    public readonly content: ContentGuard
    public readonly security: SecurityGuard
    public readonly warmup: WarmupGuard
    public readonly patterns: PatternDetector
    public readonly metrics: ComplianceMetrics
    public readonly health: HealthChecker

    constructor(
        supabase: SupabaseClient,
        tenantId: string,
        schemaName: string,
        channelConfig: ChannelConfig,
    ) {
        this.metrics = new ComplianceMetrics(supabase, tenantId)
        // ... initialize all guards with tenant config and metrics
    }

    isWAHA(): boolean {
        return this.channelConfig.provider_type === 'waha'
    }

    /**
     * Get current compliance score (reads last cached score or calculates fresh)
     */
    async getScore(): Promise<ComplianceScore> { ... }

    /**
     * Run pattern detection (call after each send, non-blocking)
     */
    async detectPatterns(): Promise<PatternAnalysis> { ... }

    /**
     * Flush all buffered metrics to DB
     */
    async flush(): Promise<void> {
        await this.metrics.flush()
    }
}
```

---

## 6. FILES TO CREATE

| File                                                          | Description                          |
| ------------------------------------------------------------- | ------------------------------------ |
| `supabase/functions/_shared/compliance/engine.ts`             | ComplianceEngine facade class        |
| `supabase/functions/_shared/compliance/humanization-guard.ts` | Humanization enforcement             |
| `supabase/functions/_shared/compliance/rate-guard.ts`         | Rate limiting with warm-up           |
| `supabase/functions/_shared/compliance/content-guard.ts`      | Content scanning                     |
| `supabase/functions/_shared/compliance/security-guard.ts`     | Webhook and tenant security          |
| `supabase/functions/_shared/compliance/warmup-guard.ts`       | Progressive volume scaling           |
| `supabase/functions/_shared/compliance/pattern-detector.ts`   | Behavioral pattern analysis          |
| `supabase/functions/_shared/compliance/metrics.ts`            | Event collection and buffering       |
| `supabase/functions/_shared/compliance/health-checker.ts`     | WAHA server health checks            |
| `supabase/functions/_shared/compliance/alerts.ts`             | Alert triggering and delivery        |
| `supabase/functions/_shared/compliance/types.ts`              | Shared types for compliance system   |
| `supabase/functions/_shared/compliance/mod.ts`                | Barrel exports                       |
| `supabase/functions/waha-health-check/index.ts`               | Scheduled health check cron function |
| `supabase/migrations/YYYYMMDD_compliance_engine_tables.sql`   | DB schema for compliance system      |

---

## Related Documents

- **`12_MONITORING_DASHBOARD.md`** — System admin cross-tenant monitoring dashboard that visualizes the data produced by this compliance engine. Level 1: cross-tenant overview table. Level 2: per-tenant drill-down with compliance score, ban risk, session health, alerts, and technical monitoring. Also defines a simplified read-only manager view.
- **`13_ADMIN_COMPLIANCE_SETTINGS.md`** — Per-tenant admin UI for customizing all guard parameters, rate limits, warmup phases, alert channels, and auto-remediation. Defines the `ComplianceSettings` schema, DB table, API routes, and how the `ComplianceEngine` reads tenant-specific settings at runtime via `ComplianceEngine.create()` async factory.
