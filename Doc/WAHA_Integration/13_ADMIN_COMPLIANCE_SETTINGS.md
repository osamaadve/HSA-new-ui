# 13 — Admin Compliance Settings (Per-Tenant)

> Allows the **system admin** to customize and control all Compliance Engine parameters
> on a **per-tenant basis**, giving each tenant flexible, independent compliance configuration.
>
> Follows the existing HSA tenant settings pattern: sidebar tab → react-hook-form + zod → API route → RPC → JSONB column.

---

## Design Principles

1. **Consistency** — Uses the same `withPermissionCheck` + `withSystemAdminContext` pattern as `business-settings`, `ai-limits`, etc.
2. **Sensible Defaults** — Every field has a safe default from `11_COMPLIANCE_ENGINE.md`. Admins only override what they need.
3. **Merge-on-Read** — Runtime reads `DEFAULTS ← tenant overrides` so unconfigured fields always fall back to safe values.
4. **Validation** — Zod schema with cross-field consistency checks (e.g., `minDelayMs < maxDelayMs`).
5. **Provider-Aware** — Settings UI only appears when the tenant's WhatsApp provider is `waha`. Meta/Twilio tenants see a disabled notice.
6. **Arabic-First RTL** — All labels and descriptions in Arabic, matching existing admin panel.

---

## 1. Settings Schema — TypeScript Types

```typescript
// lib/types/compliance-settings.ts

export interface ComplianceSettings {
  /** Top-level toggle — disables ALL compliance enforcement */
  enabled: boolean;

  humanization: HumanizationSettings;
  rateLimits: RateLimitSettings;
  warmup: WarmupSettings;
  contentSafety: ContentSafetySettings;
  security: SecuritySettings;
  patternDetection: PatternDetectionSettings;
  alerts: AlertSettings;
}

// ─── 1. Humanization ───────────────────────────────────────────

export interface HumanizationSettings {
  enabled: boolean;
  charsPerSecond: number; // Default: 3.3
  readingDelayMinMs: number; // Default: 500
  readingDelayMaxMs: number; // Default: 2000
  jitterPercent: number; // Default: 30  (0-50)
  minDelayMs: number; // Default: 800
  maxDelayMs: number; // Default: 6000
}

// ─── 2. Rate Limits ────────────────────────────────────────────

export interface RateLimitSettings {
  enabled: boolean;

  quietHours: {
    enabled: boolean;
    startHour: number; // Default: 21 (9 PM)
    endHour: number; // Default: 8  (8 AM)
    timezone: string; // Default: inherit from business settings or 'Asia/Riyadh'
  };

  burstLimit: {
    enabled: boolean;
    maxMessages: number; // Default: 5
    windowSeconds: number; // Default: 60
    cooldownSeconds: number; // Default: 15
  };

  contactFrequency: {
    enabled: boolean;
    maxUnansweredOutbound: number; // Default: 3
  };

  dailyLimit: {
    enabled: boolean;
    maxPerDay: number; // Default: 200  (post-warmup cap)
  };
}

// ─── 3. Warmup ─────────────────────────────────────────────────

export interface WarmupPhaseConfig {
  maxDays: number;
  dailyLimit: number;
  broadcastBatchSize: number;
  label: string;
}

export interface WarmupSettings {
  enabled: boolean;
  overrideSkip: boolean; // Admin bypass — skip warmup entirely
  phases: WarmupPhaseConfig[]; // Customizable phase schedule
}

// ─── 4. Content Safety ─────────────────────────────────────────

export interface ContentSafetySettings {
  enabled: boolean;
  blockThresholdScore: number; // Default: 60  (0-100, block if riskScore >= this)

  checks: {
    suspiciousUrls: boolean; // Default: true
    duplicateContent: boolean; // Default: true
    duplicateSimilarityThreshold: number; // Default: 0.85
    promotionalContent: boolean; // Default: true
    excessiveFormatting: boolean; // Default: true — special char ratio > threshold
    excessiveFormattingThreshold: number; // Default: 0.3  (0.0-1.0)
    messageLengthLimit: number; // Default: 3000
    embeddedPhones: boolean; // Default: true
    allCaps: boolean; // Default: true
  };

  businessDomain: string; // URLs containing this domain are whitelisted
}

// ─── 5. Security ───────────────────────────────────────────────

export interface SecuritySettings {
  hmacVerificationRequired: boolean; // Default: true — NEVER recommend false
  maxPayloadSizeBytes: number; // Default: 10_000_000
  tenantIsolationStrict: boolean; // Default: true
}

// ─── 6. Pattern Detection ──────────────────────────────────────

export interface PatternDetectionSettings {
  enabled: boolean;

  checks: {
    identicalMessages: {
      enabled: boolean;
      windowMinutes: number; // Default: 30
      minCount: number; // Default: 3
    };
    rapidSends: {
      enabled: boolean;
      windowSeconds: number; // Default: 30
      minCount: number; // Default: 5
    };
    unsolicitedMessages: {
      enabled: boolean; // Default: true — critical for ban avoidance
    };
    missingHumanization: {
      enabled: boolean;
    };
    highFailureRate: {
      enabled: boolean;
      thresholdPercent: number; // Default: 15
      windowMinutes: number; // Default: 60
    };
    quietHoursViolation: {
      enabled: boolean;
    };
  };
}

// ─── 7. Alerts ─────────────────────────────────────────────────

export interface AlertSettings {
  channels: {
    inApp: boolean; // Default: true — always recommended
    email: boolean;
    emailAddresses: string[]; // Admin emails for alerts
    whatsapp: boolean;
    whatsappNumber: string; // Admin WhatsApp number
    externalWebhook: boolean;
    externalWebhookUrl: string; // Slack/Discord/PagerDuty
  };

  minimumSeverity: "info" | "warning" | "error" | "critical"; // Default: 'warning'
  cooldownMinutes: number; // Default: 15

  autoRemediation: {
    pauseSendsAtBanRisk: {
      enabled: boolean; // Default: true
      threshold: number; // Default: 70
      pauseDurationMinutes: number; // Default: 30
    };
    autoRestartSession: {
      enabled: boolean; // Default: true
      maxAttempts: number; // Default: 3
    };
    throttleBroadcasts: {
      enabled: boolean; // Default: true
      banRiskThreshold: number; // Default: 40
    };
    phoneVerificationOnHighFailure: {
      enabled: boolean; // Default: false
      failureRateThreshold: number; // Default: 15
    };
  };
}
```

---

## 2. Default Values

```typescript
// lib/types/compliance-settings.ts (continued)

export const COMPLIANCE_SETTINGS_DEFAULTS: ComplianceSettings = {
  enabled: true,

  humanization: {
    enabled: true,
    charsPerSecond: 3.3,
    readingDelayMinMs: 500,
    readingDelayMaxMs: 2000,
    jitterPercent: 30,
    minDelayMs: 800,
    maxDelayMs: 6000,
  },

  rateLimits: {
    enabled: true,
    quietHours: {
      enabled: true,
      startHour: 21,
      endHour: 8,
      timezone: "Asia/Riyadh",
    },
    burstLimit: {
      enabled: true,
      maxMessages: 5,
      windowSeconds: 60,
      cooldownSeconds: 15,
    },
    contactFrequency: {
      enabled: true,
      maxUnansweredOutbound: 3,
    },
    dailyLimit: {
      enabled: true,
      maxPerDay: 200,
    },
  },

  warmup: {
    enabled: true,
    overrideSkip: false,
    phases: [
      {
        maxDays: 7,
        dailyLimit: 10,
        broadcastBatchSize: 5,
        label: "الأسبوع الأول",
      },
      {
        maxDays: 14,
        dailyLimit: 25,
        broadcastBatchSize: 10,
        label: "الأسبوع الثاني",
      },
      {
        maxDays: 21,
        dailyLimit: 50,
        broadcastBatchSize: 25,
        label: "الأسبوع الثالث",
      },
      {
        maxDays: 28,
        dailyLimit: 100,
        broadcastBatchSize: 50,
        label: "الأسبوع الرابع",
      },
      {
        maxDays: 99999, // Sentinel for "no limit" — Infinity is not JSON-serializable
        dailyLimit: 200,
        broadcastBatchSize: 100,
        label: "وضع الإنتاج",
      },
    ],
  },

  contentSafety: {
    enabled: true,
    blockThresholdScore: 60,
    checks: {
      suspiciousUrls: true,
      duplicateContent: true,
      duplicateSimilarityThreshold: 0.85,
      promotionalContent: true,
      excessiveFormatting: true,
      excessiveFormattingThreshold: 0.3,
      messageLengthLimit: 3000,
      embeddedPhones: true,
      allCaps: true,
    },
    businessDomain: "",
  },

  security: {
    hmacVerificationRequired: true,
    maxPayloadSizeBytes: 10_000_000,
    tenantIsolationStrict: true,
  },

  patternDetection: {
    enabled: true,
    checks: {
      identicalMessages: { enabled: true, windowMinutes: 30, minCount: 3 },
      rapidSends: { enabled: true, windowSeconds: 30, minCount: 5 },
      unsolicitedMessages: { enabled: true },
      missingHumanization: { enabled: true },
      highFailureRate: {
        enabled: true,
        thresholdPercent: 15,
        windowMinutes: 60,
      },
      quietHoursViolation: { enabled: true },
    },
  },

  alerts: {
    channels: {
      inApp: true,
      email: false,
      emailAddresses: [],
      whatsapp: false,
      whatsappNumber: "",
      externalWebhook: false,
      externalWebhookUrl: "",
    },
    minimumSeverity: "warning",
    cooldownMinutes: 15,
    autoRemediation: {
      pauseSendsAtBanRisk: {
        enabled: true,
        threshold: 70,
        pauseDurationMinutes: 30,
      },
      autoRestartSession: { enabled: true, maxAttempts: 3 },
      throttleBroadcasts: { enabled: true, banRiskThreshold: 40 },
      phoneVerificationOnHighFailure: {
        enabled: false,
        failureRateThreshold: 15,
      },
    },
  },
};
```

---

## 3. Zod Validation Schema

```typescript
// lib/validations/compliance-settings.ts

import { z } from "zod";

const humanizationSchema = z
  .object({
    enabled: z.boolean(),
    charsPerSecond: z.number().min(0.5).max(10),
    readingDelayMinMs: z.number().min(0).max(5000),
    readingDelayMaxMs: z.number().min(500).max(10000),
    jitterPercent: z.number().min(0).max(50),
    minDelayMs: z.number().min(0).max(10000),
    maxDelayMs: z.number().min(500).max(30000),
  })
  .refine((d) => d.readingDelayMinMs <= d.readingDelayMaxMs, {
    message:
      "الحد الأدنى لتأخير القراءة يجب أن يكون أقل من أو يساوي الحد الأقصى",
    path: ["readingDelayMinMs"],
  })
  .refine((d) => d.minDelayMs <= d.maxDelayMs, {
    message: "الحد الأدنى للتأخير يجب أن يكون أقل من أو يساوي الحد الأقصى",
    path: ["minDelayMs"],
  });

const quietHoursSchema = z.object({
  enabled: z.boolean(),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(0).max(23),
  timezone: z.string().min(1),
});

const burstLimitSchema = z.object({
  enabled: z.boolean(),
  maxMessages: z.number().int().min(1).max(50),
  windowSeconds: z.number().int().min(10).max(300),
  cooldownSeconds: z.number().int().min(5).max(120),
});

const contactFrequencySchema = z.object({
  enabled: z.boolean(),
  maxUnansweredOutbound: z.number().int().min(1).max(20),
});

const dailyLimitSchema = z.object({
  enabled: z.boolean(),
  maxPerDay: z.number().int().min(1).max(5000),
});

const rateLimitsSchema = z.object({
  enabled: z.boolean(),
  quietHours: quietHoursSchema,
  burstLimit: burstLimitSchema,
  contactFrequency: contactFrequencySchema,
  dailyLimit: dailyLimitSchema,
});

const warmupPhaseSchema = z.object({
  maxDays: z.number().min(1),
  dailyLimit: z.number().int().min(1).max(5000),
  broadcastBatchSize: z.number().int().min(1).max(1000),
  label: z.string().min(1),
});

const warmupSchema = z
  .object({
    enabled: z.boolean(),
    overrideSkip: z.boolean(),
    phases: z.array(warmupPhaseSchema).min(1).max(10),
  })
  .refine(
    (d) => {
      // Phases must have ascending dailyLimit
      for (let i = 1; i < d.phases.length; i++) {
        if (d.phases[i].dailyLimit < d.phases[i - 1].dailyLimit) return false;
      }
      return true;
    },
    {
      message: "حدود الإرسال اليومية يجب أن تكون تصاعدية عبر المراحل",
      path: ["phases"],
    },
  );

const contentChecksSchema = z.object({
  suspiciousUrls: z.boolean(),
  duplicateContent: z.boolean(),
  duplicateSimilarityThreshold: z.number().min(0.5).max(1.0),
  promotionalContent: z.boolean(),
  excessiveFormatting: z.boolean(),
  excessiveFormattingThreshold: z.number().min(0.1).max(0.8),
  messageLengthLimit: z.number().int().min(100).max(50000),
  embeddedPhones: z.boolean(),
  allCaps: z.boolean(),
});

const contentSafetySchema = z.object({
  enabled: z.boolean(),
  blockThresholdScore: z.number().int().min(10).max(100),
  checks: contentChecksSchema,
  businessDomain: z.string().max(255),
});

const securitySchema = z.object({
  hmacVerificationRequired: z.boolean(),
  maxPayloadSizeBytes: z.number().int().min(1_000_000).max(50_000_000),
  tenantIsolationStrict: z.boolean(),
});

const patternChecksSchema = z.object({
  identicalMessages: z.object({
    enabled: z.boolean(),
    windowMinutes: z.number().int().min(5).max(120),
    minCount: z.number().int().min(2).max(20),
  }),
  rapidSends: z.object({
    enabled: z.boolean(),
    windowSeconds: z.number().int().min(10).max(120),
    minCount: z.number().int().min(2).max(20),
  }),
  unsolicitedMessages: z.object({ enabled: z.boolean() }),
  missingHumanization: z.object({ enabled: z.boolean() }),
  highFailureRate: z.object({
    enabled: z.boolean(),
    thresholdPercent: z.number().min(1).max(50),
    windowMinutes: z.number().int().min(10).max(360),
  }),
  quietHoursViolation: z.object({ enabled: z.boolean() }),
});

const patternDetectionSchema = z.object({
  enabled: z.boolean(),
  checks: patternChecksSchema,
});

const alertChannelsSchema = z
  .object({
    inApp: z.boolean(),
    email: z.boolean(),
    emailAddresses: z.array(z.string().email("بريد إلكتروني غير صالح")).max(5),
    whatsapp: z.boolean(),
    whatsappNumber: z.string().max(20),
    externalWebhook: z.boolean(),
    externalWebhookUrl: z.string().url("رابط غير صالح").or(z.literal("")),
  })
  .refine((d) => !d.email || d.emailAddresses.length > 0, {
    message: "يجب إدخال بريد إلكتروني واحد على الأقل عند تفعيل تنبيهات البريد",
    path: ["emailAddresses"],
  })
  .refine((d) => !d.whatsapp || d.whatsappNumber.length > 0, {
    message: "يجب إدخال رقم واتساب عند تفعيل تنبيهات واتساب",
    path: ["whatsappNumber"],
  })
  .refine((d) => !d.externalWebhook || d.externalWebhookUrl.length > 0, {
    message: "يجب إدخال رابط Webhook عند تفعيل التنبيهات الخارجية",
    path: ["externalWebhookUrl"],
  });

const autoRemediationSchema = z.object({
  pauseSendsAtBanRisk: z.object({
    enabled: z.boolean(),
    threshold: z.number().int().min(30).max(100),
    pauseDurationMinutes: z.number().int().min(5).max(120),
  }),
  autoRestartSession: z.object({
    enabled: z.boolean(),
    maxAttempts: z.number().int().min(1).max(10),
  }),
  throttleBroadcasts: z.object({
    enabled: z.boolean(),
    banRiskThreshold: z.number().int().min(20).max(90),
  }),
  phoneVerificationOnHighFailure: z.object({
    enabled: z.boolean(),
    failureRateThreshold: z.number().min(5).max(50),
  }),
});

const alertsSchema = z.object({
  channels: alertChannelsSchema,
  minimumSeverity: z.enum(["info", "warning", "error", "critical"]),
  cooldownMinutes: z.number().int().min(1).max(120),
  autoRemediation: autoRemediationSchema,
});

export const complianceSettingsSchema = z.object({
  enabled: z.boolean(),
  humanization: humanizationSchema,
  rateLimits: rateLimitsSchema,
  warmup: warmupSchema,
  contentSafety: contentSafetySchema,
  security: securitySchema,
  patternDetection: patternDetectionSchema,
  alerts: alertsSchema,
});

export type ComplianceSettingsFormValues = z.infer<
  typeof complianceSettingsSchema
>;
```

### Cross-Field Consistency Checks (Client-Side)

In addition to Zod schema validation, the UI component runs cross-field checks (matching the `AILimitsTab` pattern):

```typescript
function validateCrossFieldConsistency(settings: ComplianceSettings): string[] {
  const errors: string[] = [];

  // Warmup final phase dailyLimit should match rateLimits.dailyLimit.maxPerDay
  const lastPhase = settings.warmup.phases[settings.warmup.phases.length - 1];
  if (
    lastPhase &&
    settings.rateLimits.dailyLimit.enabled &&
    lastPhase.dailyLimit > settings.rateLimits.dailyLimit.maxPerDay
  ) {
    errors.push("الحد اليومي في مرحلة الإنتاج يتجاوز حد الإرسال اليومي العام");
  }

  // Auto-remediation ban risk threshold should be > throttle threshold
  const pause = settings.alerts.autoRemediation.pauseSendsAtBanRisk;
  const throttle = settings.alerts.autoRemediation.throttleBroadcasts;
  if (
    pause.enabled &&
    throttle.enabled &&
    pause.threshold <= throttle.banRiskThreshold
  ) {
    errors.push("عتبة إيقاف الإرسال يجب أن تكون أعلى من عتبة تقليل سرعة البث");
  }

  // Humanization delays: maxDelayMs should be reachable
  const h = settings.humanization;
  if (h.enabled) {
    const minPossible = h.readingDelayMinMs + (1 / h.charsPerSecond) * 1000;
    if (minPossible > h.maxDelayMs) {
      errors.push(
        "إعدادات المحاكاة البشرية: الحد الأقصى للتأخير منخفض جداً مقارنة بسرعة الكتابة",
      );
    }
  }

  // Quiet hours: start != end
  if (
    settings.rateLimits.quietHours.enabled &&
    settings.rateLimits.quietHours.startHour ===
      settings.rateLimits.quietHours.endHour
  ) {
    errors.push("ساعة بداية الهدوء لا يمكن أن تساوي ساعة النهاية");
  }

  return errors;
}
```

---

## 4. Database Schema

### 4.1 Storage Strategy

Compliance settings are stored in a **dedicated `compliance_settings` table** within each tenant schema, using a **JSONB `settings` column** for flexibility. This avoids bloating the frequently-read `messaging_channels` table with rarely-changed compliance configuration (see section 12 — Design Decisions).

### 4.2 Migration: `compliance_settings` Table

```sql
-- supabase/migrations/YYYYMMDD_compliance_settings_table.sql

-- Per-tenant compliance settings — stored in tenant schema
-- One row per channel (currently only 'whatsapp')
-- Uses JSONB for flexibility — new settings can be added without migration

CREATE TABLE IF NOT EXISTS {schema}.compliance_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    settings JSONB NOT NULL DEFAULT '{}',
    updated_by UUID,                        -- Auth user who last modified
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(channel)                         -- One config per channel
);

-- Trigger for updated_at
CREATE TRIGGER set_compliance_settings_updated_at
    BEFORE UPDATE ON {schema}.compliance_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- RLS: service_role only (settings are read by edge functions via service_role)
ALTER TABLE {schema}.compliance_settings ENABLE ROW LEVEL SECURITY;
```

### 4.3 RPC: Get Settings (with defaults merge)

```sql
-- supabase/migrations/YYYYMMDD_compliance_settings_rpcs.sql

CREATE OR REPLACE FUNCTION public.admin_get_compliance_settings(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_settings JSONB;
BEGIN
    -- Resolve tenant schema
    SELECT schema_name INTO v_schema
    FROM public.tenants
    WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Fetch settings (may be empty or partial)
    EXECUTE format(
        'SELECT settings FROM %I.compliance_settings WHERE channel = $1',
        v_schema
    ) INTO v_settings USING 'whatsapp';

    -- Return whatever is stored (client merges with defaults)
    RETURN jsonb_build_object(
        'success', true,
        'data', COALESCE(v_settings, '{}'::JSONB)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_compliance_settings(UUID) TO service_role;
```

### 4.4 RPC: Update Settings

```sql
CREATE OR REPLACE FUNCTION public.admin_update_compliance_settings(
    p_tenant_id UUID,
    p_settings JSONB,
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
BEGIN
    -- Resolve tenant schema
    SELECT schema_name INTO v_schema
    FROM public.tenants
    WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Upsert settings
    EXECUTE format(
        'INSERT INTO %I.compliance_settings (channel, settings, updated_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (channel)
         DO UPDATE SET settings = $2, updated_by = $3, updated_at = NOW()',
        v_schema
    ) USING 'whatsapp', p_settings, p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (tenant_id, action, entity_type, details, performed_by)
    VALUES (
        p_tenant_id,
        'update_compliance_settings',
        'compliance_settings',
        jsonb_build_object('channel', 'whatsapp'),
        p_user_id
    );

    RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_compliance_settings(UUID, JSONB, UUID) TO service_role;
```

### 4.5 RPC: Get Settings for Edge Functions (Runtime Read)

This is the high-performance RPC used by edge functions (webhook, send) to read tenant compliance settings at request time:

```sql
CREATE OR REPLACE FUNCTION public.get_tenant_compliance_settings(
    p_tenant_id UUID,
    p_channel TEXT DEFAULT 'whatsapp'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE  -- Allows query caching
AS $$
DECLARE
    v_schema TEXT;
    v_settings JSONB;
BEGIN
    SELECT schema_name INTO v_schema
    FROM public.tenants
    WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN '{}'::JSONB;
    END IF;

    EXECUTE format(
        'SELECT settings FROM %I.compliance_settings WHERE channel = $1',
        v_schema
    ) INTO v_settings USING p_channel;

    RETURN COALESCE(v_settings, '{}'::JSONB);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_compliance_settings(UUID, TEXT) TO service_role;
```

---

## 5. API Routes

### 5.1 GET — Fetch Compliance Settings

```typescript
// app/api/admin/tenants/[id]/compliance-settings/route.ts

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";
import { withSystemAdminContext } from "@/lib/api/with-schema-context";
import { createSupabaseAdminClient } from "@/lib/supabase";
import { getRouteId } from "@/lib/utils/route-params";
import { COMPLIANCE_SETTINGS_DEFAULTS } from "@/lib/types/compliance-settings";
import { complianceSettingsSchema } from "@/lib/validations/compliance-settings";
import { deepMerge } from "@/lib/utils/deep-merge";

export const GET = withPermissionCheck(
  "tenant_settings.compliance",
  withSystemAdminContext(
    async (_request: NextRequest, context, routeParams) => {
      try {
        const tenantId = getRouteId(routeParams);
        const supabase = createSupabaseAdminClient();

        const { data, error } = await supabase.rpc(
          "admin_get_compliance_settings",
          {
            p_tenant_id: tenantId,
          },
        );

        if (error) {
          console.error("Error fetching compliance settings:", error);
          // Return defaults if table doesn't exist yet
          if (error.code === "42883" || error.code === "42P01") {
            return NextResponse.json(COMPLIANCE_SETTINGS_DEFAULTS);
          }
          return NextResponse.json(
            { error: "Failed to fetch settings" },
            { status: 500 },
          );
        }

        if (!data?.success) {
          return NextResponse.json(
            { error: data?.error || "Tenant not found" },
            { status: 404 },
          );
        }

        // Deep merge: DEFAULTS ← stored overrides
        const merged = deepMerge(COMPLIANCE_SETTINGS_DEFAULTS, data.data || {});
        return NextResponse.json(merged);
      } catch (error) {
        console.error("API Error:", error);
        return NextResponse.json(
          { error: "Internal server error" },
          { status: 500 },
        );
      }
    },
  ),
  { logAccess: true },
);
```

### 5.2 PUT — Update Compliance Settings

```typescript
export const PUT = withPermissionCheck(
  "tenant_settings.compliance",
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
      const tenantId = getRouteId(routeParams);
      const body = await request.json();

      // Validate with Zod
      const validated = complianceSettingsSchema.parse(body);

      const supabase = createSupabaseAdminClient();

      const { data, error } = await supabase.rpc(
        "admin_update_compliance_settings",
        {
          p_tenant_id: tenantId,
          p_settings: validated,
          p_user_id: context.userId,
        },
      );

      if (error) {
        console.error("Error saving compliance settings:", error);
        return NextResponse.json(
          { error: "Failed to save settings" },
          { status: 500 },
        );
      }

      if (!data?.success) {
        return NextResponse.json(
          { error: data?.error || "Failed" },
          { status: 400 },
        );
      }

      return NextResponse.json({ success: true });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: "Validation failed", details: error.errors },
          { status: 400 },
        );
      }
      console.error("API Error:", error);
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 },
      );
    }
  }),
  { logAccess: true },
);
```

### 5.3 Deep Merge Utility

```typescript
// Used by both API route and edge functions
export function deepMerge<T extends Record<string, unknown>>(
  defaults: T,
  overrides: Record<string, unknown>,
): T {
  const result = { ...defaults };
  for (const key of Object.keys(overrides)) {
    const val = overrides[key];
    if (
      val !== null &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      key in defaults &&
      typeof defaults[key] === "object" &&
      !Array.isArray(defaults[key])
    ) {
      result[key as keyof T] = deepMerge(
        defaults[key] as Record<string, unknown>,
        val as Record<string, unknown>,
      ) as T[keyof T];
    } else {
      result[key as keyof T] = val as T[keyof T];
    }
  }
  return result;
}
```

---

## 6. Sidebar & Permission Integration

### 6.1 New Permission Key

Add to the permission system:

```typescript
// In the permissions registry
"tenant_settings.compliance"; // Read + write compliance settings
```

### 6.2 Add Tab to Sidebar

```typescript
// In tenant-settings-sidebar.tsx — add under "الذكاء الاصطناعي والتكاملات" category

{
  id: "ai-integrations",
  label: "الذكاء الاصطناعي والتكاملات",
  icon: Bot,
  tabs: [
    { id: "integrations", label: "تكامل القنوات", icon: MessageSquare, permission: "tenant_settings.integrations" },
    { id: "ai-settings", label: "إعدادات قنوات AI", icon: Bot, permission: "tenant_settings.ai_channels" },
    { id: "ai-limits", label: "حدود AI", icon: Gauge, permission: "tenant_settings.ai_limits" },
    { id: "ai-credentials", label: "مفاتيح API", icon: Key, permission: "tenant_settings.ai_credentials" },
    // ─── NEW ───
    { id: "whatsapp-compliance", label: "امتثال واتساب", icon: ShieldCheck, permission: "tenant_settings.compliance" },
  ],
},
```

### 6.3 Add Tab Case to Tenant Detail Page

```typescript
// In tenants/[id]/page.tsx — add lazy import + case

const ComplianceSettingsTab = lazy(() =>
  import("@/components/tenants/tabs/compliance-settings-tab")
    .then(m => ({ default: m.ComplianceSettingsTab }))
)

// In renderContent() switch:
case "whatsapp-compliance":
  return (
    <Suspense fallback={<TabLoadingSkeleton />}>
      <ComplianceSettingsTab tenant={tenant} />
    </Suspense>
  )
```

---

## 7. UI Component — `ComplianceSettingsTab`

**File:** `apps/admin/components/tenants/tabs/compliance-settings-tab.tsx`

Follows the same pattern as `AILimitsTab` and `BusinessSettingsTab`:

- `useForm` + `zodResolver` for form state
- Fetch on mount via `GET /api/admin/tenants/[id]/compliance-settings`
- Save via `PUT /api/admin/tenants/[id]/compliance-settings`
- Permission check with `useAdminPermissions()`
- Toast feedback on save success/failure
- Collapsible card sections with enable/disable toggles

### 7.1 Layout Structure

```
┌─────────────────────────────────────────────────────────────────────────┐
│  امتثال واتساب — إعدادات الامتثال لكل مستأجر                            │
│  WhatsApp Compliance — Per-Tenant Compliance Settings                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │ ⚠️ تنبيه: هذه الإعدادات تؤثر مباشرة على سلوك WAHA ومخاطر الحظر   │  │
│  │ Changing these settings affects WAHA behavior and ban risk          │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  ┌─ تفعيل نظام الامتثال ──────────────────────────── [🟢 مفعّل] ───┐  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  [Accordion/Collapsible Sections:]                                       │
│                                                                          │
│  ▼ 1. المحاكاة البشرية (Humanization)          [🟢 مفعّل]              │
│    ├─ سرعة الكتابة: [3.3] حرف/ثانية                                    │
│    ├─ تأخير القراءة: [500]ms — [2000]ms                                 │
│    ├─ نسبة التذبذب: [30]%                                               │
│    └─ حدود التأخير: [800]ms — [6000]ms                                  │
│                                                                          │
│  ▼ 2. حدود الإرسال (Rate Limits)               [🟢 مفعّل]              │
│    ├─ ساعات الهدوء: [🟢] من [21]:00 إلى [08]:00  المنطقة: [Asia/Riyadh]│
│    ├─ حد الاندفاع: [🟢] أقصى [5] رسائل في [60] ثانية                   │
│    ├─ تكرار الجهة: [🟢] أقصى [3] رسائل بدون رد                         │
│    └─ الحد اليومي: [🟢] أقصى [200] رسالة/يوم                           │
│                                                                          │
│  ▼ 3. التهيئة التدريجية (Warmup)               [🟢 مفعّل]              │
│    ├─ [ ] تخطي التهيئة (للحسابات الحالية)                               │
│    ├─ الأسبوع 1: [10] رسالة/يوم — بث: [5]                              │
│    ├─ الأسبوع 2: [25] رسالة/يوم — بث: [10]                             │
│    ├─ الأسبوع 3: [50] رسالة/يوم — بث: [25]                             │
│    ├─ الأسبوع 4: [100] رسالة/يوم — بث: [50]                            │
│    └─ الإنتاج:   [200] رسالة/يوم — بث: [100]                           │
│                                                                          │
│  ▼ 4. أمان المحتوى (Content Safety)            [🟢 مفعّل]              │
│    ├─ عتبة الحظر: درجة خطر ≥ [60]                                      │
│    ├─ نطاق الأعمال: [example.com]                                       │
│    ├─ فحوصات:                                                            │
│    │  [✅] روابط مشبوهة   [✅] محتوى مكرر (تشابه ≥ [85]%)              │
│    │  [✅] محتوى ترويجي   [✅] طول الرسالة (> [3000] حرف)              │
│    │  [✅] رموز خاصة مفرطة (عتبة ≥ [30]%)                              │
│    │  [✅] أرقام مضمنة    [✅] أحرف كبيرة فقط                           │
│    └────────────────────────────────────────────────────────────────────│
│                                                                          │
│  ▼ 5. الأمان (Security)                                                 │
│    ├─ التحقق من HMAC: [🟢 مطلوب] ⚠️ لا يُنصح بتعطيله                  │
│    ├─ حجم أقصى للطلب: [10] ميغابايت                                     │
│    └─ عزل المستأجر الصارم: [🟢 مفعّل]                                  │
│                                                                          │
│  ▼ 6. كشف الأنماط (Pattern Detection)          [🟢 مفعّل]              │
│    ├─ [✅] رسائل متطابقة — نافذة: [30] دقيقة، حد: [3]                  │
│    ├─ [✅] إرسال سريع — نافذة: [30] ثانية، حد: [5]                     │
│    ├─ [✅] رسائل غير مطلوبة                                             │
│    ├─ [✅] غياب المحاكاة البشرية                                        │
│    ├─ [✅] نسبة فشل عالية — عتبة: [15]%، نافذة: [60] دقيقة            │
│    └─ [✅] انتهاك ساعات الهدوء                                          │
│                                                                          │
│  ▼ 7. التنبيهات والإجراءات التلقائية (Alerts)                           │
│    ├─ قنوات التنبيه:                                                     │
│    │  [✅] داخل التطبيق  [⬜] بريد إلكتروني  [⬜] واتساب  [⬜] Webhook │
│    ├─ الحد الأدنى للشدة: [تحذير ▼]                                      │
│    ├─ فترة الراحة: [15] دقيقة                                           │
│    ├─ إجراءات تلقائية:                                                   │
│    │  [✅] إيقاف الإرسال عند خطر حظر ≥ [70] لمدة [30] دقيقة           │
│    │  [✅] إعادة تشغيل الجلسة تلقائياً (أقصى [3] محاولات)              │
│    │  [✅] تقليل سرعة البث عند خطر ≥ [40]                              │
│    │  [⬜] تحقق من الأرقام عند نسبة فشل ≥ [15]%                       │
│    └────────────────────────────────────────────────────────────────────│
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │            [إعادة تعيين للقيم الافتراضية]    [💾 حفظ الإعدادات]    │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Component Props & Structure

```tsx
// components/tenants/tabs/compliance-settings-tab.tsx

interface ComplianceSettingsTabProps {
  tenant: Tenant;
}

export function ComplianceSettingsTab({ tenant }: ComplianceSettingsTabProps) {
  const { toast } = useToast();
  const { hasPermission } = useAdminPermissions();
  const canEdit = hasPermission("tenant_settings.compliance");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [providerType, setProviderType] = useState<string | null>(null);

  const form = useForm<ComplianceSettingsFormValues>({
    resolver: zodResolver(complianceSettingsSchema),
    defaultValues: COMPLIANCE_SETTINGS_DEFAULTS,
  });

  // Fetch current settings on mount
  useEffect(() => {
    fetchSettings();
    fetchProviderType();
  }, [tenant.id]);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/tenants/${tenant.id}/compliance-settings`,
      );
      if (res.ok) {
        const data = await res.json();
        form.reset(data);
      }
    } catch {
      toast({
        title: "خطأ",
        description: "فشل تحميل إعدادات الامتثال",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchProviderType = async () => {
    // Read from messaging_channels to determine if WAHA is active
    try {
      const res = await fetch(
        `/api/admin/tenants/${tenant.id}/whatsapp-provider-type`,
      );
      if (res.ok) {
        const data = await res.json();
        setProviderType(data.providerType);
      }
    } catch {
      /* fallback: show settings anyway */
    }
  };

  const onSubmit = async (data: ComplianceSettingsFormValues) => {
    // Run cross-field consistency checks
    const crossErrors = validateCrossFieldConsistency(data);
    if (crossErrors.length > 0) {
      toast({
        title: "أخطاء في الإعدادات",
        description: crossErrors.join("\n"),
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/tenants/${tenant.id}/compliance-settings`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!res.ok) throw new Error();
      toast({
        title: "تم بنجاح",
        description: "تم حفظ إعدادات الامتثال",
        variant: "success",
      });
    } catch {
      toast({
        title: "خطأ",
        description: "فشل حفظ الإعدادات",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  // If provider is not WAHA, show informational message
  if (providerType && providerType !== "waha") {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <ShieldCheck className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            إعدادات الامتثال خاصة بمزود WAHA
          </h3>
          <p className="text-sm text-muted-foreground">
            مزود الخدمة الحالي هو <Badge>{providerType}</Badge>. إعدادات
            الامتثال تنطبق فقط على مزود WAHA (المستضاف ذاتياً).
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Impact Alert Banner */}
        <div className="p-4 rounded-lg bg-warning/10 border border-warning/30">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
            <div>
              <h4 className="font-semibold text-warning mb-1">تنبيه مهم</h4>
              <p className="text-sm text-warning">
                تغيير هذه الإعدادات يؤثر مباشرة على سلوك إرسال واتساب ومخاطر
                الحظر. القيم الافتراضية مصممة لتوفير أقصى حماية من الحظر.
              </p>
            </div>
          </div>
        </div>

        {/* Master Toggle */}
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <Label className="text-base font-semibold">نظام الامتثال</Label>
              <p className="text-sm text-muted-foreground">
                تفعيل أو تعطيل جميع فحوصات الامتثال
              </p>
            </div>
            <FormField
              control={form.control}
              name="enabled"
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={!canEdit}
                />
              )}
            />
          </CardContent>
        </Card>

        {/* Section 1-7: Collapsible Cards (Accordion pattern) */}
        {/* Each section follows the same pattern: */}
        {/* Card → CardHeader with toggle → Collapsible CardContent with fields */}
        {/* ... See section 7.3 for per-section field mapping ... */}

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={() => form.reset(COMPLIANCE_SETTINGS_DEFAULTS)}
          >
            إعادة تعيين للقيم الافتراضية
          </Button>
          <Button type="submit" disabled={saving || !canEdit}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin me-2" />
            ) : (
              <Save className="h-4 w-4 me-2" />
            )}
            حفظ الإعدادات
          </Button>
        </div>
      </form>
    </Form>
  );
}
```

### 7.3 Section-to-Field Mapping

Each collapsible section maps to a top-level key in `ComplianceSettings`:

| #   | Section Title (AR) | Form Prefix        | Toggle Field               | Fields                                                                                                  |
| --- | ------------------ | ------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | المحاكاة البشرية   | `humanization`     | `humanization.enabled`     | `charsPerSecond`, `readingDelayMinMs`, `readingDelayMaxMs`, `jitterPercent`, `minDelayMs`, `maxDelayMs` |
| 2   | حدود الإرسال       | `rateLimits`       | `rateLimits.enabled`       | `quietHours.*`, `burstLimit.*`, `contactFrequency.*`, `dailyLimit.*`                                    |
| 3   | التهيئة التدريجية  | `warmup`           | `warmup.enabled`           | `overrideSkip`, `phases[]` (editable table)                                                             |
| 4   | أمان المحتوى       | `contentSafety`    | `contentSafety.enabled`    | `blockThresholdScore`, `businessDomain`, `checks.*` (7 toggles + 3 number inputs)                       |
| 5   | الأمان             | `security`         | — (always visible)         | `hmacVerificationRequired`, `maxPayloadSizeBytes`, `tenantIsolationStrict`                              |
| 6   | كشف الأنماط        | `patternDetection` | `patternDetection.enabled` | `checks.identicalMessages.*`, `checks.rapidSends.*`, `checks.unsolicitedMessages.*`, etc.               |
| 7   | التنبيهات          | `alerts`           | — (always visible)         | `channels.*`, `minimumSeverity`, `cooldownMinutes`, `autoRemediation.*`                                 |

### 7.4 UI Components Used

All from the existing HSA design system — no new UI primitives needed:

- `Card`, `CardHeader`, `CardContent`, `CardTitle`, `CardDescription`
- `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormMessage`
- `Switch` — for boolean toggles
- `Input` — for number and text fields
- `Select`, `SelectTrigger`, `SelectContent`, `SelectItem` — for dropdowns (timezone, severity)
- `Slider` — optional for percentage fields (jitter, similarity threshold)
- `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent` — for accordion sections
- `Badge` — for status indicators
- `Button` — save, reset
- `Alert`, `AlertDescription` — for warning banner
- `Separator` — between sub-sections

### 7.5 Danger Zone UX for Security Settings

The Security section includes a danger-zone pattern for `hmacVerificationRequired`:

```tsx
{
  /* HMAC Verification — with danger warning if toggled off */
}
<FormField
  control={form.control}
  name="security.hmacVerificationRequired"
  render={({ field }) => (
    <FormItem
      className={cn(
        "flex items-center justify-between p-3 rounded-lg border",
        !field.value && "border-destructive/50 bg-destructive/5",
      )}
    >
      <div>
        <FormLabel>التحقق من توقيع HMAC</FormLabel>
        {!field.value && (
          <p className="text-xs text-destructive mt-1">
            ⚠️ تعطيل التحقق من HMAC يعرض النظام لخطر أمني كبير. لا يُنصح بذلك
            أبداً.
          </p>
        )}
      </div>
      <FormControl>
        <Switch
          checked={field.value}
          onCheckedChange={field.onChange}
          disabled={!canEdit}
        />
      </FormControl>
    </FormItem>
  )}
/>;
```

---

## 8. Runtime Integration — How Edge Functions Read Settings

The Compliance Engine (doc 11) must read per-tenant settings at runtime. The key integration point is the `ComplianceEngine` constructor.

### Scope Notes (differences from doc 11)

- **HealthChecker not included** — Doc 11's `HealthChecker` runs as a scheduled cron job (`waha-health-check`) across all tenants. Its check intervals and thresholds are system-level operational parameters, not per-tenant configurable settings. It is therefore excluded from `ComplianceSettings` and from the updated `ComplianceEngine` constructor below.
- **Warmup phases consolidated** — Doc 11 stores `broadcastBatchSize` as a separate parallel array. Doc 13 consolidates it into `WarmupPhaseConfig` so each phase has `{ maxDays, dailyLimit, broadcastBatchSize, label }` as a single struct, simplifying both the admin UI and the runtime lookup.
- **`maxDays: 99999` sentinel** — Doc 11 uses `Infinity` for the production phase. Since `Infinity` is not JSON-serializable (JSONB storage), doc 13 uses `99999` as a sentinel meaning "no day limit".

### 8.1 Settings Loader (Edge Function Utility)

```typescript
// supabase/functions/_shared/compliance/settings-loader.ts

import { COMPLIANCE_SETTINGS_DEFAULTS } from "./defaults.ts";
import { deepMerge } from "./utils.ts";
import type { ComplianceSettings } from "./types.ts";

/**
 * Load compliance settings for a tenant, merged with defaults.
 * Called once per request in edge functions.
 * Returns full ComplianceSettings — no field is ever undefined.
 */
export async function loadComplianceSettings(
  supabase: SupabaseClient,
  tenantId: string,
  channel: string = "whatsapp",
): Promise<ComplianceSettings> {
  try {
    const { data, error } = await supabase.rpc(
      "get_tenant_compliance_settings",
      {
        p_tenant_id: tenantId,
        p_channel: channel,
      },
    );

    if (error || !data) {
      console.warn(
        "Failed to load compliance settings, using defaults:",
        error?.message,
      );
      return COMPLIANCE_SETTINGS_DEFAULTS;
    }

    // Deep merge: defaults ← tenant overrides
    return deepMerge(
      COMPLIANCE_SETTINGS_DEFAULTS,
      data as Record<string, unknown>,
    );
  } catch (err) {
    console.error("Compliance settings load error:", err);
    return COMPLIANCE_SETTINGS_DEFAULTS;
  }
}
```

### 8.2 Updated ComplianceEngine Constructor

```typescript
// supabase/functions/_shared/compliance/engine.ts (updated from doc 11)

export class ComplianceEngine {
  public readonly humanize: HumanizationGuard;
  public readonly rate: RateGuard;
  public readonly content: ContentGuard;
  public readonly security: SecurityGuard;
  public readonly warmup: WarmupGuard;
  public readonly patterns: PatternDetector;
  public readonly metrics: ComplianceMetrics;
  public readonly settings: ComplianceSettings; // ← NEW: tenant-specific settings
  private readonly channelConfig: ChannelConfig;

  /**
   * Create a ComplianceEngine with tenant-specific settings.
   * Use ComplianceEngine.create() factory for async initialization.
   */
  private constructor(
    supabase: SupabaseClient,
    tenantId: string,
    schemaName: string,
    channelConfig: ChannelConfig,
    settings: ComplianceSettings, // ← loaded from DB + merged with defaults
  ) {
    this.settings = settings;
    this.channelConfig = channelConfig;
    this.metrics = new ComplianceMetrics(supabase, tenantId);

    // Each guard reads its config from tenant settings
    this.humanize = new HumanizationGuard(
      channelConfig.provider,
      settings.humanization, // ← per-tenant humanization config
      this.metrics,
    );
    this.rate = new RateGuard(
      supabase,
      tenantId,
      schemaName,
      settings.rateLimits, // ← per-tenant rate config
      this.metrics,
    );
    this.content = new ContentGuard(
      settings.contentSafety, // ← per-tenant content config
      this.metrics,
    );
    this.security = new SecurityGuard(
      settings.security, // ← per-tenant security config
      this.metrics,
    );
    this.warmup = new WarmupGuard(
      supabase,
      tenantId,
      schemaName,
      settings.warmup, // ← per-tenant warmup config
      this.metrics,
    );
    this.patterns = new PatternDetector(
      supabase,
      tenantId,
      schemaName,
      settings.patternDetection, // ← per-tenant pattern config
      this.metrics,
    );
  }

  /**
   * Async factory — loads settings then constructs engine.
   */
  static async create(
    supabase: SupabaseClient,
    tenantId: string,
    schemaName: string,
    channelConfig: ChannelConfig,
  ): Promise<ComplianceEngine> {
    const settings = await loadComplianceSettings(supabase, tenantId);
    return new ComplianceEngine(
      supabase,
      tenantId,
      schemaName,
      channelConfig,
      settings,
    );
  }

  isEnabled(): boolean {
    return this.settings.enabled;
  }

  isWAHA(): boolean {
    return this.channelConfig.provider_type === "waha";
  }
}
```

### 8.3 Updated Edge Function Usage

```typescript
// In whatsapp-webhook/index.ts — BEFORE (doc 11, hardcoded):
const compliance = new ComplianceEngine(
  supabase,
  tenantId,
  schemaName,
  channelConfig,
);

// AFTER (doc 13, per-tenant settings):
const compliance = await ComplianceEngine.create(
  supabase,
  tenantId,
  schemaName,
  channelConfig,
);

// Guards now automatically use tenant-specific thresholds:
if (compliance.isEnabled() && compliance.isWAHA()) {
  // Humanization uses tenant's charsPerSecond, delay ranges, etc.
  const sendResult = await compliance.humanize.sendWithHumanization(
    chatId,
    message.messageId,
    () => provider.sendTextMessage(replyTo, responseText),
    responseText,
  );
} else {
  const sendResult = await provider.sendTextMessage(replyTo, responseText);
}
```

```typescript
// In whatsapp-send/index.ts — rate and content checks use tenant settings:
const compliance = await ComplianceEngine.create(
  supabase,
  tenantId,
  schemaName,
  channelConfig,
);

if (compliance.isEnabled()) {
  // Rate check uses tenant's quietHours, burstLimit, dailyLimit, warmup phases
  const rateResult = await compliance.rate.checkSendAllowed(
    tenantId,
    schemaName,
    {
      contactPhone: phoneNumber,
      timezone: compliance.settings.rateLimits.quietHours.timezone,
    },
  );
  if (!rateResult.allowed) {
    return respond({ success: false, error: rateResult.message }, 429);
  }

  // Content check uses tenant's blockThresholdScore, check toggles, businessDomain
  const contentResult = compliance.content.analyze(sanitizedMessage, {
    businessDomain: compliance.settings.contentSafety.businessDomain,
    recentOutboundMessages: await getRecentOutbound(
      supabase,
      schemaName,
      phoneNumber,
      5,
    ),
  });
  if (!contentResult.allowed) {
    return respond(
      { success: false, error: contentResult.warnings[0]?.message },
      400,
    );
  }
}
```

### 8.4 Guard Behavior When Section Is Disabled

Each guard checks its `enabled` flag first. When disabled, the guard becomes a pass-through:

```typescript
// Example: RateGuard with per-tenant toggle
export class RateGuard {
  async checkSendAllowed(
    tenantId: string,
    schema: string,
    ctx: SendContext,
  ): Promise<RateCheckResult> {
    // If rate limits disabled by admin, always allow
    if (!this.config.enabled) {
      return { allowed: true };
    }

    // Individual sub-checks also respect their own enabled flags:
    if (this.config.quietHours.enabled) {
      const quietCheck = this.checkQuietHours(ctx.timezone);
      if (!quietCheck.allowed) return quietCheck;
    }

    if (this.config.burstLimit.enabled) {
      const burstCheck = await this.checkBurstLimit(tenantId, schema);
      if (!burstCheck.allowed) return burstCheck;
    }

    // ... etc.
    return { allowed: true };
  }
}
```

---

## 9. Connection to Monitoring Dashboard (Doc 12)

The Monitoring Dashboard (doc 12) is a **system admin cross-tenant dashboard** at `/whatsapp-monitoring` under the `(admin)` route group. It **reads** compliance settings to display current configuration alongside live metrics but does **not** modify settings — that is exclusively done through the admin settings tab (this doc).

### 9.1 Dashboard Reads Settings for Context

The Level 2 detail view (doc 12, section 5.1) shows warmup phase info and daily limits for a specific tenant. These values come from that tenant's compliance settings:

```typescript
// In the admin monitoring dashboard (Level 2 detail):
const { data: settings } = useSWR(
  `/api/admin/tenants/${tenantId}/compliance-settings`,
  fetcher
)

// Display warmup phase using tenant's custom phase labels and limits
<WarmupProgress phases={settings.warmup.phases} currentPhase={warmupState} />

// Show daily limit from tenant settings, not hardcoded 200
<MetricCard label="الحد اليومي" value={`${dailyUsed} / ${settings.rateLimits.dailyLimit.maxPerDay}`} />
```

The manager's simplified view (doc 12, section 11) fetches the same data via `/api/manager/whatsapp-monitoring/score`.

### 9.2 Alert Settings — Single Source of Truth

Doc 12's Alerts tab (section 5.5.3) does **not** include an alert configuration panel. Instead, it displays a link to the compliance settings tab (this doc) where alert channels, severity thresholds, and auto-remediation are configured.

This eliminates the overlap: alert settings live exclusively in the `compliance_settings` JSONB (managed by this doc's API), and the monitoring dashboard only reads them for display context. Doc 12's previously planned `get_alert_settings` and `update_alert_settings` RPCs are **not needed** — this doc's unified `admin_get_compliance_settings` / `admin_update_compliance_settings` RPCs are the single source of truth.

---

## 10. Files to Create / Modify

### 10.1 New Files

| File                                                                 | Description                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------ |
| `lib/types/compliance-settings.ts`                                   | TypeScript interfaces + `COMPLIANCE_SETTINGS_DEFAULTS` |
| `lib/validations/compliance-settings.ts`                             | Zod schema + cross-field validation                    |
| `apps/admin/components/tenants/tabs/compliance-settings-tab.tsx`     | Admin UI tab component                                 |
| `apps/admin/app/api/admin/tenants/[id]/compliance-settings/route.ts` | GET + PUT API route                                    |
| `supabase/migrations/YYYYMMDD_compliance_settings_table.sql`         | DB table + trigger                                     |
| `supabase/migrations/YYYYMMDD_compliance_settings_rpcs.sql`          | 3 RPCs (admin_get, admin_update, get_tenant)           |
| `lib/utils/deep-merge.ts`                                            | `deepMerge` utility (used by API route)                |
| `supabase/functions/_shared/compliance/settings-loader.ts`           | Edge function settings loader                          |
| `supabase/functions/_shared/compliance/defaults.ts`                  | COMPLIANCE_SETTINGS_DEFAULTS (Deno-compatible copy)    |
| `supabase/functions/_shared/compliance/utils.ts`                     | `deepMerge` utility (Deno-compatible copy for edge fn) |

### 10.2 Modified Files

| File                                                          | Change                                                                    |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `apps/admin/components/tenants/tenant-settings-sidebar.tsx`   | Add `whatsapp-compliance` tab entry + `ShieldCheck` import                |
| `apps/admin/app/(admin)/tenants/[id]/page.tsx`                | Add lazy import + `case "whatsapp-compliance"`                            |
| `supabase/functions/_shared/compliance/engine.ts`             | Update constructor to accept `ComplianceSettings`, add `create()` factory |
| `supabase/functions/_shared/compliance/humanization-guard.ts` | Read config from settings param instead of hardcoded values               |
| `supabase/functions/_shared/compliance/rate-guard.ts`         | Read config from settings param                                           |
| `supabase/functions/_shared/compliance/content-guard.ts`      | Read config from settings param                                           |
| `supabase/functions/_shared/compliance/security-guard.ts`     | Read config from settings param                                           |
| `supabase/functions/_shared/compliance/warmup-guard.ts`       | Read config from settings param                                           |
| `supabase/functions/_shared/compliance/pattern-detector.ts`   | Read config from settings param                                           |
| `supabase/functions/whatsapp-webhook/index.ts`                | Use `ComplianceEngine.create()` instead of `new ComplianceEngine()`       |
| `supabase/functions/whatsapp-send/index.ts`                   | Use `ComplianceEngine.create()` instead of `new ComplianceEngine()`       |
| Permission registry                                           | Add `tenant_settings.compliance` permission key                           |

---

## 11. Implementation Priority

| Step  | Task                                             | Effort   | Dependency                   |
| ----- | ------------------------------------------------ | -------- | ---------------------------- |
| **1** | Create `compliance-settings` DB table + RPCs     | 0.5 day  | None                         |
| **2** | Create TypeScript types + defaults + Zod schema  | 0.5 day  | None                         |
| **3** | Create API route (GET + PUT)                     | 0.5 day  | Steps 1-2                    |
| **4** | Create `ComplianceSettingsTab` UI component      | 1.5 days | Step 3                       |
| **5** | Add sidebar entry + tenant page case             | 0.5 hour | Step 4                       |
| **6** | Create `settings-loader.ts` for edge functions   | 0.5 day  | Step 1                       |
| **7** | Update `ComplianceEngine` to use loaded settings | 1 day    | Step 6 + doc 11 guards exist |
| **8** | Update monitoring dashboard to read settings     | 0.5 day  | Steps 3, 7 + doc 12 exists   |

**Total: ~5 developer days** (can overlap with doc 11 Compliance Engine implementation)

**Recommended sequencing:**

- Steps 1-5 (admin settings UI) can be built **in parallel** with doc 11 (Compliance Engine guards)
- Steps 6-7 (runtime integration) require both to be ready
- Step 8 (dashboard) is the final connection

---

## 12. Design Decisions & Rationale

| Decision                                                                      | Rationale                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dedicated `compliance_settings` table** (not JSONB on `messaging_channels`) | Separation of concerns — channel config vs. compliance config. Avoids bloating the frequently-read channel config with rarely-changed compliance settings. |
| **JSONB `settings` column** (not individual columns)                          | Schema flexibility — new settings can be added without migration. Matches the platform pattern (e.g., `auth_settings` JSONB on landing pages).             |
| **Deep merge with defaults** (not storing full object)                        | Tenants only store overrides. New defaults added in code automatically apply to all tenants without migration.                                             |
| **`ComplianceEngine.create()` async factory** (not sync constructor)          | Settings load requires an async DB call. Factory pattern keeps the constructor simple and prevents forgotten `await`.                                      |
| **Same API for admin tab and monitoring dashboard**                           | Single source of truth. Avoids divergence between "settings I configured" and "settings the engine uses".                                                  |
| **Guards check `enabled` flag individually**                                  | Granular control — admin can disable humanization for testing without disabling rate limits. Each sub-check also has its own toggle.                       |
| **Zod validation on server AND client**                                       | Defense in depth. Client-side for instant feedback; server-side to prevent API misuse.                                                                     |
| **Permission key `tenant_settings.compliance`**                               | Follows existing HSA permission pattern. Only system admins with this permission can modify compliance settings.                                           |
| **Provider-aware UI** (hidden for non-WAHA)                                   | Compliance Engine is WAHA-specific. Showing settings for Meta Cloud tenants would be confusing.                                                            |
| **Warning banner + danger zone for security**                                 | HMAC and tenant isolation should almost never be disabled. Visual warnings prevent accidental misconfiguration.                                            |
