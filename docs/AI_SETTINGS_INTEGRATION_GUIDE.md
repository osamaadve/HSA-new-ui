# AI Settings Integration Guide

> **Comprehensive guide for integrating AI Settings, Limits, Credentials, and Channel Customizations into the `ai-chat-rag` Edge Function**

## Overview

This document provides a complete integration guide for the AI platform customization system created in migration `20260228_add_channel_type_enum.sql`. The system enables:

- **Tier-based defaults** (free, basic, pro, enterprise)
- **Per-tenant overrides** for limits and features
- **Per-channel customization** (web, WhatsApp, Messenger, etc.)
- **Tenant-owned API credentials** with rotation support
- **Usage tracking** and quota enforcement

---

## Architecture Summary

```
┌─────────────────────────────────────────────────────────────────┐
│                    SETTINGS HIERARCHY                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  subscription_ai_limits (tier defaults)                         │
│       │                                                         │
│       └── tenant_ai_limits (tenant overrides)                   │
│               │                                                 │
│               ├── tenant_ai_credentials (API keys)              │
│               │                                                 │
│               └── ai_channel_defaults (channel defaults)        │
│                       │                                         │
│                       └── tenant_ai_channel_settings (overrides)│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Database Tables (6 Tables)

| Table                         | Purpose                           | Scope                    |
| ----------------------------- | --------------------------------- | ------------------------ |
| `subscription_ai_limits`      | Tier-based defaults               | Global (4 tiers)         |
| `tenant_ai_limits`            | Tenant overrides + usage tracking | Per-tenant               |
| `tenant_ai_credentials`       | Tenant API keys with rotation     | Per-tenant, per-provider |
| `global_ai_provider_settings` | Platform-wide provider config     | Global                   |
| `ai_channel_defaults`         | Default AI behavior per channel   | Global (6 channels)      |
| `tenant_ai_channel_settings`  | Per-tenant channel customization  | Per-tenant, per-channel  |

---

## RPC Functions (18 Functions)

### Category 1: Tenant AI Limits (Core)

| Function                          | Purpose                              | Used By       |
| --------------------------------- | ------------------------------------ | ------------- |
| `get_tenant_ai_limits(tenant_id)` | Get merged limits (tier + overrides) | Edge Function |
| `check_ai_quota(tenant_id)`       | Check if tenant can send messages    | Edge Function |
| `increment_ai_usage(...)`         | Track message/token usage            | Edge Function |
| `upsert_tenant_ai_limits(...)`    | Admin: Update tenant limits          | Admin Panel   |

### Category 2: Channel Settings

| Function                                      | Purpose                     | Used By       |
| --------------------------------------------- | --------------------------- | ------------- |
| `get_ai_channel_settings(tenant_id, channel)` | Get merged channel settings | Edge Function |
| `get_tenant_ai_settings(tenant_id)`           | Get all channel settings    | Admin Panel   |
| `upsert_tenant_ai_channel_settings(...)`      | Update channel settings     | Admin Panel   |

### Category 3: Global Admin (Subscription Tiers)

| Function                                    | Purpose                     | Used By     |
| ------------------------------------------- | --------------------------- | ----------- |
| `get_subscription_tiers()`                  | Get all tier defaults       | Admin Panel |
| `update_subscription_tier(tier, settings)`  | Update tier defaults        | Admin Panel |
| `get_channel_defaults()`                    | Get all channel defaults    | Admin Panel |
| `update_channel_default(channel, settings)` | Update channel defaults     | Admin Panel |
| `get_global_ai_providers()`                 | Get provider configurations | Admin Panel |

### Category 4: Tenant Credentials

| Function                                          | Purpose                  | Used By       |
| ------------------------------------------------- | ------------------------ | ------------- |
| `get_tenant_ai_credentials(tenant_id)`            | Get credentials (masked) | Admin Panel   |
| `upsert_tenant_ai_credential(...)`                | Add/update API key       | Admin Panel   |
| `delete_tenant_ai_credential(...)`                | Remove API key           | Admin Panel   |
| `toggle_tenant_ai_credential(...)`                | Enable/disable key       | Admin Panel   |
| `get_tenant_api_key(tenant_id, provider)`         | Get key for API call     | Edge Function |
| `mark_credential_failed(credential_id, cooldown)` | Mark key as failed       | Edge Function |

---

## Admin API Routes (12 Routes)

### Global Settings Routes

| Route                                                   | Method   | RPC Function               |
| ------------------------------------------------------- | -------- | -------------------------- |
| `/api/admin/ai-settings/subscription-tiers`             | GET      | `get_subscription_tiers`   |
| `/api/admin/ai-settings/subscription-tiers/[tier]`      | GET, PUT | `update_subscription_tier` |
| `/api/admin/ai-settings/channel-defaults`               | GET      | `get_channel_defaults`     |
| `/api/admin/ai-settings/channel-defaults/[channelType]` | GET, PUT | `update_channel_default`   |
| `/api/admin/ai-settings/providers`                      | GET      | `get_global_ai_providers`  |

### Tenant-Specific Routes

| Route                                                   | Method           | RPC Function                                                   |
| ------------------------------------------------------- | ---------------- | -------------------------------------------------------------- |
| `/api/tenants/[tenantId]/ai-limits`                     | GET, PUT, DELETE | `get_tenant_ai_limits`, `upsert_tenant_ai_limits`              |
| `/api/tenants/[tenantId]/ai-limits/usage`               | GET, POST        | Direct table query                                             |
| `/api/tenants/[tenantId]/ai-settings`                   | GET              | `get_tenant_ai_settings`                                       |
| `/api/tenants/[tenantId]/ai-settings/[channelType]`     | GET, PUT, DELETE | `get_ai_channel_settings`, `upsert_tenant_ai_channel_settings` |
| `/api/tenants/[tenantId]/ai-credentials`                | GET, POST        | `get_tenant_ai_credentials`, `upsert_tenant_ai_credential`     |
| `/api/tenants/[tenantId]/ai-credentials/[credentialId]` | DELETE, PATCH    | `delete_tenant_ai_credential`, `toggle_tenant_ai_credential`   |
| `/api/tenants/[tenantId]/ai-quota`                      | GET              | `check_ai_quota`                                               |

---

## Integration into ai-chat-rag

### Step 1: Fetch Effective Settings at Request Start

```typescript
// At the beginning of each chat request, fetch tenant settings
async function getTenantAIConfig(
  supabase: any,
  tenantId: string,
  channelType: string,
) {
  // 1. Get tenant AI limits (merged with tier defaults)
  const { data: limits } = await supabase.rpc("get_tenant_ai_limits", {
    p_tenant_id: tenantId,
  });

  // 2. Get channel-specific settings
  const { data: channelSettings } = await supabase.rpc(
    "get_ai_channel_settings",
    {
      p_tenant_id: tenantId,
      p_channel_type: channelType,
    },
  );

  return { limits, channelSettings };
}
```

### Step 2: Check Quota Before Processing

```typescript
async function canProcessMessage(
  supabase: any,
  tenantId: string,
): Promise<{ allowed: boolean; reason?: string }> {
  const { data: quota } = await supabase.rpc("check_ai_quota", {
    p_tenant_id: tenantId,
  });

  if (!quota?.canSend) {
    return { allowed: false, reason: quota?.reason || "Quota exceeded" };
  }

  return { allowed: true };
}
```

### Step 3: Get API Key (Tenant or Global)

```typescript
async function getApiKeyForProvider(
  supabase: any,
  tenantId: string,
  provider: string,
): Promise<{ key: string; credentialId?: string; isGlobal: boolean }> {
  // Try tenant's own key first
  const { data: keyData } = await supabase.rpc("get_tenant_api_key", {
    p_tenant_id: tenantId,
    p_provider: provider,
  });

  if (keyData?.useGlobalKeys) {
    // Use platform's global API keys
    return {
      key: getGlobalApiKey(provider), // From env vars
      isGlobal: true,
    };
  }

  return {
    key: keyData.apiKey,
    credentialId: keyData.credentialId,
    isGlobal: false,
  };
}
```

### Step 4: Apply Settings to AI Configuration

```typescript
interface AIConfig {
  // Model settings
  primaryProvider: string;
  fallbackEnabled: boolean;
  temperature: number;
  maxResponseTokens: number;

  // Context settings
  maxHistoryMessages: number;
  maxContextChars: number;

  // Feature toggles
  enableConversationState: boolean;
  enableEntityExtraction: boolean;
  enableIntentClassification: boolean;
  enableSmartContext: boolean;
  enableDuplicateDetection: boolean;
  enableKnowledgeBase: boolean;
  // ... more features

  // Channel-specific
  responseStyle: string;
  useEmojis: boolean;
  emojiFrequency: string;
  maxMessageLength: number;
}

function buildAIConfig(limits: any, channelSettings: any): AIConfig {
  return {
    // From tenant limits
    primaryProvider: limits.primaryAiProvider,
    fallbackEnabled: limits.fallbackEnabled,
    temperature: parseFloat(limits.modelTemperature),
    maxResponseTokens: limits.maxResponseTokens,
    maxHistoryMessages: limits.maxHistoryMessages,
    maxContextChars: limits.maxContextChars,

    // Feature toggles from limits
    enableConversationState: limits.enableConversationState,
    enableEntityExtraction: limits.enableEntityExtraction,
    enableIntentClassification: limits.enableIntentClassification,
    enableSmartContext: limits.enableSmartContext,
    enableDuplicateDetection: limits.enableDuplicateDetection,
    enableKnowledgeBase: limits.enableKnowledgeBase,

    // From channel settings
    responseStyle: channelSettings.responseStyle,
    useEmojis: channelSettings.useEmojis,
    emojiFrequency: channelSettings.emojiFrequency,
    maxMessageLength: channelSettings.maxMessageLength,
  };
}
```

### Step 5: Track Usage After Response

```typescript
async function trackUsage(
  supabase: any,
  tenantId: string,
  tokensUsed: number,
  isNewSession: boolean,
  ticketCreated: boolean,
  escalated: boolean,
) {
  await supabase.rpc("increment_ai_usage", {
    p_tenant_id: tenantId,
    p_messages: 1,
    p_tokens: tokensUsed,
    p_session_started: isNewSession,
    p_ticket_created: ticketCreated,
    p_escalated: escalated,
  });
}
```

### Step 6: Handle API Key Failures

```typescript
async function handleKeyFailure(
  supabase: any,
  credentialId: string,
  cooldownMs: number = 300000,
) {
  if (credentialId) {
    await supabase.rpc("mark_credential_failed", {
      p_credential_id: credentialId,
      p_cooldown_ms: cooldownMs,
    });
  }
}
```

---

## Complete Integration Flow

```typescript
serve(async (req) => {
  // 1. Parse request
  const { tenant_id, user_id, message, session_id, channel } = await req.json();

  // 2. Initialize Supabase client
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // 3. Get tenant configuration
  const { limits, channelSettings } = await getTenantAIConfig(
    supabase,
    tenant_id,
    channel || "web",
  );

  // 4. Check if AI is enabled
  if (!limits?.aiEnabled) {
    return new Response(
      JSON.stringify({ error: "AI is disabled for this tenant" }),
      { status: 403 },
    );
  }

  // 5. Check quota
  const quotaCheck = await canProcessMessage(supabase, tenant_id);
  if (!quotaCheck.allowed) {
    return new Response(JSON.stringify({ error: quotaCheck.reason }), {
      status: 429,
    });
  }

  // 6. Build AI configuration from settings
  const config = buildAIConfig(limits, channelSettings);

  // 7. Get API key for primary provider
  const {
    key: apiKey,
    credentialId,
    isGlobal,
  } = await getApiKeyForProvider(supabase, tenant_id, config.primaryProvider);

  try {
    // 8. Process message with configured settings
    const response = await generateAIResponse(message, {
      apiKey,
      provider: config.primaryProvider,
      temperature: config.temperature,
      maxTokens: config.maxResponseTokens,
      // Apply all feature toggles...
    });

    // 9. Track usage
    await trackUsage(
      supabase,
      tenant_id,
      response.tokensUsed,
      isNewSession,
      false,
      false,
    );

    return new Response(JSON.stringify({ response: response.text }));
  } catch (error) {
    // 10. Handle API key failure
    if (!isGlobal && credentialId) {
      await handleKeyFailure(supabase, credentialId);
    }

    // 11. Try fallback if enabled
    if (config.fallbackEnabled) {
      // Retry with fallback provider...
    }

    throw error;
  }
});
```

---

## Settings Categories Reference

### 1. Usage Quotas

- `messagesPerDay` - Daily message limit (null = unlimited)
- `messagesPerMonth` - Monthly message limit
- `aiTokensPerMonth` - Monthly token limit

### 2. Rate Limits

- `messagesPerMinute` - Rate limit per minute
- `messagesPerHour` - Rate limit per hour
- `cooldownAfterLimitSeconds` - Cooldown when limit hit
- `contactMessagesPerDay` - Per-contact limit (social)

### 3. Model Configuration

- `primaryAiProvider` - Primary provider (groq, gemini, openai, anthropic)
- `fallbackEnabled` - Enable fallback providers
- `modelTemperature` - Response creativity (0-2)
- `maxResponseTokens` - Max tokens in response
- `maxInputMessageLength` - Max input length
- `geminiModel`, `groqModel`, `openaiModel`, `anthropicModel` - Model names
- `embeddingModel`, `embeddingProvider` - Embedding configuration
- `fallbackProviderOrder` - Fallback order array

### 4. Context & History

- `maxHistoryMessages` - Messages to include in context
- `maxContextChars` - Max context size
- `maxMessagesPerSession` - Session message limit
- `maxHistoryCharsPerMessage` - Truncation per message
- `recentMessagesToKeep` - Recent messages to always keep
- `charsPerToken` - Estimation ratio

### 5. Smart Context (Semantic Search)

- `maxRelevantOlderMessages` - Relevant older messages
- `relevanceThreshold` - Similarity threshold (0-1)

### 6. Cache TTLs (milliseconds)

- `summaryCacheTtlMs`, `categoryCacheTtlMs`, `entityCacheTtlMs`
- `stateCacheTtlMs`, `profileCacheTtlMs`, `problemCacheTtlMs`
- `intentCacheTtlMs`, `examplesCacheTtlMs`, `businessHoursCacheTtlMs`

### 7. Feature Toggles

- `enableConversationState` - Track conversation phases
- `enableMultiProblemDetection` - Detect multiple issues
- `enableProblemRefinement` - Refine problem across turns
- `enableEntityExtraction` - Extract names, phones, etc.
- `enableIntentClassification` - Classify customer intent
- `enableFewShotLearning` - Use example conversations
- `enableSmartContext` - Semantic message selection
- `enableDuplicateDetection` - Detect duplicate tickets
- `enableStructuredOutput` - JSON response mode
- `enableCivilServices` - Civil services integration
- `enableConversationSummary` - Summarize long conversations
- `enableCustomerProfile` - Fetch customer history
- `enableBusinessHoursContext` - Business hours awareness
- `enableKnowledgeBase` - Knowledge base search
- `enableTicketCreation` - Allow ticket creation
- `enableHumanHandoff` - Allow escalation

### 8. Safety & Quality

- `contentFilterLevel` - off, standard, strict
- `autoEscalateAfterTurns` - Auto-escalate turn count
- `escalateOnNegativeSentiment` - Escalate on frustration

### 9. Channel-Specific (from channel settings)

- `responseStyle` - concise, detailed, adaptive
- `useEmojis` - Enable emojis
- `emojiFrequency` - none, minimal, moderate, frequent
- `maxMessageLength` - Platform limit
- `typingIndicatorEnabled` - Show typing
- `responseDelayMinMs`, `responseDelayMaxMs` - Human-like delays
- `customGreeting`, `customGreetingAr` - Custom greetings
- `customPromptAddition` - Additional system prompt
- `forbiddenTopics` - Topics to avoid
- `escalationKeywords` - Keywords triggering escalation
- `autoTicketCreation` - Auto-create tickets
- `aiEnabled` - Channel AI toggle
- `kbSearchEnabled` - KB search for channel
- `ticketFlowEnabled` - Ticket flow for channel
- `humanHandoffEnabled` - Handoff for channel

---

## Migration Checklist

### Current State (ai-chat-rag)

The function currently uses hardcoded constants:

- `MAX_MESSAGE_LENGTH = 5000`
- `MAX_HISTORY_MESSAGES = 20`
- `MAX_CONTEXT_CHARS = 32000`
- `PRIMARY_AI_PROVIDER = 'groq'`
- etc.

### Required Changes

1. **Fetch settings at request start** - Replace constants with DB values
2. **Use tenant API keys** - Call `get_tenant_api_key` before API calls
3. **Check quotas** - Call `check_ai_quota` before processing
4. **Track usage** - Call `increment_ai_usage` after response
5. **Apply channel settings** - Use channel-specific formatting
6. **Handle key failures** - Call `mark_credential_failed` on errors
7. **Respect feature toggles** - Check settings before each feature

---

## TypeScript Interfaces

> **Note:** These interfaces match `ai-settings-loader.ts` exactly. Import from there for type safety.

```typescript
import type {
  TenantAILimits,
  ChannelSettings,
  AIConfig,
  QuotaCheckResult,
  ApiKeyResult,
} from "./ai-settings-loader";
```

### TenantAILimits (Complete)

```typescript
interface TenantAILimits {
  subscriptionTier: "free" | "basic" | "pro" | "enterprise";

  // Quotas (null = unlimited)
  messagesPerDay: number | null;
  messagesPerMonth: number | null;
  aiTokensPerMonth: number | null;

  // Rate limits
  messagesPerMinute: number;
  messagesPerHour: number;
  cooldownAfterLimitSeconds: number;
  contactMessagesPerDay: number;

  // Model settings
  primaryAiProvider: "groq" | "gemini" | "openai" | "anthropic";
  fallbackEnabled: boolean;
  modelTemperature: number;
  maxResponseTokens: number;
  maxInputMessageLength: number;

  // Model names
  geminiModel: string;
  groqModel: string;
  openaiModel: string;
  anthropicModel: string;
  embeddingModel: string;
  embeddingProvider: "gemini" | "openai";
  fallbackProviderOrder: string[];

  // System prompt
  baseSystemPrompt: string | null;
  systemPromptLanguage: "auto" | "en" | "ar" | "bilingual";

  // Temperature per task
  classificationTemperature: number;
  summarizationTemperature: number;
  analysisTemperature: number;

  // Token limits per task
  classificationMaxTokens: number;
  summarizationMaxTokens: number;
  analysisMaxTokens: number;

  // Retry & Failover
  maxRetries: number;
  initialRetryDelayMs: number;
  keyCooldownMs: number;

  // Context & History
  maxHistoryMessages: number;
  maxContextChars: number;
  maxMessagesPerSession: number;
  maxHistoryCharsPerMessage: number;
  recentMessagesToKeep: number;
  charsPerToken: number;

  // Smart Context
  maxRelevantOlderMessages: number;
  relevanceThreshold: number;

  // Cache TTLs (milliseconds)
  summaryCacheTtlMs: number;
  categoryCacheTtlMs: number;
  entityCacheTtlMs: number;
  stateCacheTtlMs: number;
  profileCacheTtlMs: number;
  problemCacheTtlMs: number;
  intentCacheTtlMs: number;
  examplesCacheTtlMs: number;
  businessHoursCacheTtlMs: number;

  // Feature toggles
  enableConversationState: boolean;
  enableMultiProblemDetection: boolean;
  enableProblemRefinement: boolean;
  enableEntityExtraction: boolean;
  enableIntentClassification: boolean;
  enableFewShotLearning: boolean;
  enableSmartContext: boolean;
  enableDuplicateDetection: boolean;
  enableStructuredOutput: boolean;
  enableCivilServices: boolean;
  enableConversationSummary: boolean;
  enableCustomerProfile: boolean;
  enableBusinessHoursContext: boolean;
  enableKnowledgeBase: boolean;
  enableTicketCreation: boolean;
  enableHumanHandoff: boolean;

  // Safety
  contentFilterLevel: "off" | "standard" | "strict";
  autoEscalateAfterTurns: number | null;
  escalateOnNegativeSentiment: boolean;

  // Channels
  allowedChannels: string[];
  maxChannels: number;

  // Status
  aiEnabled: boolean;
  suspendedUntil: string | null;
  suspensionReason: string | null;
  useOwnApiKeys: boolean;

  // Usage
  usage: {
    messagesToday: number;
    messagesThisMonth: number;
    tokensThisMonth: number;
    lastDailyReset: string;
    lastMonthlyReset: string;
    totalMessagesAllTime: number;
    totalTokensAllTime: number;
    totalSessionsAllTime: number;
    totalTicketsCreated: number;
    totalEscalations: number;
  };
}
```

### ChannelSettings (Complete)

```typescript
interface ChannelSettings {
  channelType: string;
  displayName: string;
  displayNameAr: string;
  category: "internal" | "social_media";

  // Response formatting
  responseStyle: "concise" | "detailed" | "adaptive";
  useEmojis: boolean;
  emojiFrequency: "none" | "minimal" | "moderate" | "frequent";
  maxMessageLength: number;

  // Platform capabilities
  supportsRichText: boolean;
  supportsMarkdown: boolean;
  supportsMedia: boolean;
  supportsButtons: boolean;
  supportsQuickReplies: boolean;

  // Timing
  typingIndicatorEnabled: boolean;
  responseDelayMinMs: number;
  responseDelayMaxMs: number;
  sessionTimeoutMinutes: number;

  // Language
  languageDetectionEnabled: boolean;
  language: "en" | "ar";

  // Conversation flow
  welcomeFlowEnabled: boolean;
  maxConsecutiveAiMessages: number;

  // Greetings
  defaultGreeting: string | null;
  defaultGreetingAr: string | null;
  customGreeting: string | null;
  customGreetingAr: string | null;

  // Customization
  customPromptAddition: string | null;
  forbiddenTopics: string[];
  escalationKeywords: string[];
  personalityTraits: Record<string, any>;

  // Automation
  autoTicketCreation: boolean;
  requireNameBeforeTicket: boolean;
  sendSatisfactionSurvey: boolean;

  // Rate limit override
  rateLimitOverride: Record<string, any> | null;

  // Feature toggles (channel-level)
  aiEnabled: boolean;
  kbSearchEnabled: boolean;
  ticketFlowEnabled: boolean;
  humanHandoffEnabled: boolean;

  // Platform features
  features: Record<string, any>;
}
```

### AIConfig (Composite)

```typescript
interface AIConfig {
  limits: TenantAILimits;
  channel: ChannelSettings;

  // Computed values for easy access
  provider: string;
  model: string;
  temperature: number;
  maxTokens: number;

  // Feature toggles (merged limits + channel)
  features: {
    conversationState: boolean;
    multiProblemDetection: boolean;
    problemRefinement: boolean;
    entityExtraction: boolean;
    intentClassification: boolean;
    fewShotLearning: boolean;
    smartContext: boolean;
    duplicateDetection: boolean;
    structuredOutput: boolean;
    civilServices: boolean;
    conversationSummary: boolean;
    customerProfile: boolean;
    businessHoursContext: boolean;
    knowledgeBase: boolean; // limits.enableKnowledgeBase && channel.kbSearchEnabled
    ticketCreation: boolean; // limits.enableTicketCreation && channel.ticketFlowEnabled
    humanHandoff: boolean; // limits.enableHumanHandoff && channel.humanHandoffEnabled
  };
}
```

### Helper Interfaces

```typescript
interface QuotaCheckResult {
  canSend: boolean;
  reason?: string;
  limit?: number;
  used?: number;
  dailyRemaining?: number | null;
  monthlyRemaining?: number | null;
  suspendedUntil?: string;
}

interface ApiKeyResult {
  useGlobalKeys: boolean;
  apiKey?: string;
  credentialId?: string;
  reason?: string;
}
```

---

## Next Steps

1. **Run the migration** - Apply `20260228_add_channel_type_enum.sql`
2. **Update ai-chat-rag** - Implement integration as documented above
3. **Test with free tier** - Verify limits are enforced
4. **Test tenant overrides** - Verify overrides work correctly
5. **Test channel settings** - Verify per-channel customization
6. **Test own API keys** - Verify tenant credentials work
7. **Load test** - Verify performance with DB calls

---

## Performance Considerations

1. **Cache settings** - Consider caching tenant settings for 1-5 minutes
2. **Batch RPC calls** - Fetch limits and channel settings in parallel
3. **Skip unnecessary features** - Don't call disabled features
4. **Use connection pooling** - Supabase handles this automatically

---

_Last updated: 2026-03-02_
