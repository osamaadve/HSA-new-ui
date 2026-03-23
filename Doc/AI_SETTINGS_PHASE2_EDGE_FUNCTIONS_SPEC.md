# Phase 2: Edge Functions Integration Specification

**Purpose:** Connect the DB-driven AI settings to the production `ai-chat-rag/index.ts`  
**Depends on:** Phase 1 (DB migration) must be complete first  
**Files to modify:** 2 files  
**Files unchanged:** `_shared/` modules (used by other edge functions, keep separate)

**Implementation Status: ✅ COMPLETE (2026-03-18, updated 2026-03-19)**

- ✅ **Section 1 COMPLETE** — `ai-settings-loader.ts` updated: +23 fields in types + parsing, +4 context toggles in features, `tokensRemaining` in QuotaCheckResult, `getProviderApiUrl()` + `callOpenAICompatible()` helpers added
- ✅ **Section 2 COMPLETE** — `index.ts` fully integrated: loadAIConfig import, config-driven models/temps/tokens/limits, 4-provider fallback loop (gemini/groq/openai/anthropic), tenant API keys, 13 cache TTLs, response formatting, 14 feature enforcement fields, channel_hints in response

**Pre-Integration Readiness (2026-03-19):**

- ✅ Phase 1 (DB) — Complete, all 6 tables + 19 RPCs + seed data
- ✅ Phase 3 (API Routes) — Complete, all routes secured, 3 new routes added
- ✅ Phase 4 (Admin UI) — Complete, all controls implemented, validation schemas aligned
- ✅ **All phases complete — system is fully operational**

---

## 1. FILE: `ai-settings-loader.ts` — Type & Parsing Updates — ✅ COMPLETE

### 1.1 Add 23 New Fields to `TenantAILimits` Interface

Add after the existing fields in the interface (line ~108):

```typescript
// Feature toggles (NEW — from Phase 1 migration)
enableCategoryContext: boolean;
enableServiceContext: boolean;
enableDistrictContext: boolean;
enableProductContext: boolean;

// Knowledge Base search params
kbMatchCount: number;
kbMatchThreshold: number;

// Duplicate detection params
duplicateCheckHoursBack: number;
duplicateSimilarityThreshold: number;
duplicateBlockThreshold: number;
duplicateBlockHours: number;

// Context display limits
maxServicesInContext: number;
maxDistrictsInContext: number;
maxProductCategoriesInContext: number;
maxProductsPerCategoryInContext: number;
customerProfileTicketLimit: number;

// Cache TTLs (NEW)
servicesCacheTtlMs: number;
districtsCacheTtlMs: number;
productsCacheTtlMs: number;
multiProblemCacheTtlMs: number;

// Other
summaryMaxChars: number;
embeddingMaxInputChars: number;
multiProblemConfidenceThreshold: number;
minMessagesForTicketAnalysis: number;
```

### 1.2 Add Parsing for 23 New Fields in `loadTenantAILimits()`

Add after the existing parsing block (line ~399), before the closing `}` of the limits object:

```typescript
// NEW Phase 1 fields
enableCategoryContext: data.enableCategoryContext ?? true,
enableServiceContext: data.enableServiceContext ?? true,
enableDistrictContext: data.enableDistrictContext ?? false,
enableProductContext: data.enableProductContext ?? true,

kbMatchCount: data.kbMatchCount || 5,
kbMatchThreshold: parseFloat(data.kbMatchThreshold) || 0.70,

duplicateCheckHoursBack: data.duplicateCheckHoursBack || 24,
duplicateSimilarityThreshold: parseFloat(data.duplicateSimilarityThreshold) || 0.40,
duplicateBlockThreshold: parseFloat(data.duplicateBlockThreshold) || 0.60,
duplicateBlockHours: data.duplicateBlockHours || 2,

maxServicesInContext: data.maxServicesInContext || 15,
maxDistrictsInContext: data.maxDistrictsInContext || 20,
maxProductCategoriesInContext: data.maxProductCategoriesInContext || 10,
maxProductsPerCategoryInContext: data.maxProductsPerCategoryInContext || 8,
customerProfileTicketLimit: data.customerProfileTicketLimit || 5,

servicesCacheTtlMs: data.servicesCacheTtlMs || 900000,
districtsCacheTtlMs: data.districtsCacheTtlMs || 1800000,
productsCacheTtlMs: data.productsCacheTtlMs || 900000,
multiProblemCacheTtlMs: data.multiProblemCacheTtlMs || 1800000,

summaryMaxChars: data.summaryMaxChars || 500,
embeddingMaxInputChars: data.embeddingMaxInputChars || 2000,
multiProblemConfidenceThreshold: parseFloat(data.multiProblemConfidenceThreshold) || 0.30,
minMessagesForTicketAnalysis: data.minMessagesForTicketAnalysis || 3,
```

### 1.3 Add New Fields to `AIConfig.features`

Add to the `features` object in `loadAIConfig()` (line ~767):

```typescript
// NEW context toggles
categoryContext: limits.enableCategoryContext,
serviceContext: limits.enableServiceContext,
districtContext: limits.enableDistrictContext,
productContext: limits.enableProductContext,
```

### 1.4 Add `QuotaCheckResult.tokensRemaining` field

```typescript
export interface QuotaCheckResult {
  canSend: boolean;
  reason?: string;
  limit?: number;
  used?: number;
  dailyRemaining?: number | null;
  monthlyRemaining?: number | null;
  tokensRemaining?: number | null; // NEW
  suspendedUntil?: string;
}
```

### 1.5 Add New Helper: `getProviderApiUrl()`

```typescript
export function getProviderApiUrl(provider: string): string {
  // These match global_ai_provider_settings.api_base_url defaults
  switch (provider) {
    case "gemini":
      return "https://generativelanguage.googleapis.com/v1beta";
    case "groq":
      return "https://api.groq.com/openai/v1";
    case "openai":
      return "https://api.openai.com/v1";
    case "anthropic":
      return "https://api.anthropic.com/v1";
    default:
      return "";
  }
}
```

### 1.6 Add New Helper: `callOpenAICompatible()`

Generic function for OpenAI-compatible providers (Groq, OpenAI, and potentially others):

```typescript
export async function callOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: Array<{ role: string; parts: Array<{ text: string }> }>,
  currentMessage: string,
  temperature: number,
  maxTokens: number,
): Promise<string | null> {
  const chatMessages = [
    { role: "system", content: systemPrompt },
    ...messages.map((msg) => ({
      role: msg.role === "model" ? "assistant" : "user",
      content: msg.parts?.[0]?.text || "",
    })),
    { role: "user", content: currentMessage },
  ];

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: chatMessages,
      max_tokens: maxTokens,
      temperature,
    }),
  });

  if (!response.ok) return null;
  const data = await response.json();
  return data.choices?.[0]?.message?.content || null;
}
```

---

## 2. FILE: `index.ts` — Production Handler Changes

This is the largest and most critical set of changes. Organized by location in the file.

### 2.1 Add Import (top of file, after line 2)

```typescript
import {
  loadAIConfig,
  checkQuota,
  incrementUsage,
  getApiKey,
  markCredentialFailed,
  buildChannelPromptAddition,
  getModelForProvider,
  clearSettingsCache,
  callOpenAICompatible,
  type AIConfig,
  type TenantAILimits,
  type ChannelSettings,
} from "./ai-settings-loader.ts";
```

### 2.2 Keep Hardcoded Constants as FALLBACK Defaults (lines 30-439)

Do NOT delete the existing constants. They serve as fallbacks if `loadAIConfig()` fails. But rename them with a `DEFAULT_` prefix to clarify their role:

```typescript
// FALLBACK defaults - used only when DB settings unavailable
const DEFAULT_KEY_COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_MAX_MESSAGE_LENGTH = 5000;
const DEFAULT_MAX_HISTORY_MESSAGES = 20;
// ... etc
```

### 2.3 Add Config Loading in serve() Handler (after line 3050)

Insert after `effectiveChannel` is determined:

```typescript
// ===== LOAD AI CONFIG FROM DB =====
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
let aiConfig: AIConfig | null = null;

try {
  aiConfig = await loadAIConfig(supabase, tenant_id, effectiveChannel);
  if (aiConfig) {
    console.log(
      `AI config loaded for tenant ${tenant_id}: provider=${aiConfig.provider}, model=${aiConfig.model}, tier=${aiConfig.limits.subscriptionTier}`,
    );
  }
} catch (err) {
  console.warn("Failed to load AI config, using fallbacks:", err);
}

// Extract effective values (DB config or fallback defaults)
const cfg = aiConfig?.limits;
const ch = aiConfig?.channel;
```

### 2.4 Replace Toggle Merge Logic (lines 3052-3058)

Replace the current toggle merge:

```typescript
// OLD:
const envToggles = getContextToggles();
const toggles = {
  ...DEFAULT_CONTEXT_TOGGLES,
  ...envToggles,
  ...requestToggles,
};

// NEW:
const dbToggles: ContextFeatureToggles = aiConfig
  ? {
      enableConversationState: aiConfig.features.conversationState,
      enableMultiProblemDetection: aiConfig.features.multiProblemDetection,
      enableProblemRefinement: aiConfig.features.problemRefinement,
      enableCustomerProfile: aiConfig.features.customerProfile,
      enableConversationSummary: aiConfig.features.conversationSummary,
      enableEntityExtraction: aiConfig.features.entityExtraction,
      enableKnowledgeSearch: aiConfig.features.knowledgeBase,
      enableSmartContext: aiConfig.features.smartContext,
      enableCategoryContext: aiConfig.features.categoryContext,
      enableServiceContext: aiConfig.features.serviceContext,
      enableDistrictContext: aiConfig.features.districtContext,
      enableProductContext: aiConfig.features.productContext,
      enableDuplicateDetection: aiConfig.features.duplicateDetection,
      enableIntentClassification: aiConfig.features.intentClassification,
      enableFewShotLearning: aiConfig.features.fewShotLearning,
      enableStructuredOutput: aiConfig.features.structuredOutput,
    }
  : DEFAULT_CONTEXT_TOGGLES;

// Priority: request > DB > env > hardcoded
const envToggles = getContextToggles();
const toggles: ContextFeatureToggles = {
  ...DEFAULT_CONTEXT_TOGGLES,
  ...dbToggles,
  ...envToggles,
  ...requestToggles,
};
```

### 2.5 Add Quota Check (after rate limit check, ~line 3107)

```typescript
// ===== DB-BACKED QUOTA CHECK =====
if (aiConfig) {
  // Check if AI is enabled
  if (!cfg?.aiEnabled) {
    return new Response(
      JSON.stringify({ error: "AI is disabled for this tenant" }),
      {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // Check suspension
  if (cfg?.suspendedUntil && new Date(cfg.suspendedUntil) > new Date()) {
    return new Response(
      JSON.stringify({
        error: cfg.suspensionReason || "AI access suspended",
        suspended_until: cfg.suspendedUntil,
      }),
      {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // Check channel enabled
  if (ch && !ch.aiEnabled) {
    return new Response(
      JSON.stringify({ error: `AI is disabled for ${ch.displayName} channel` }),
      {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // Check channel allowed
  if (cfg?.allowedChannels && !cfg.allowedChannels.includes(effectiveChannel)) {
    return new Response(
      JSON.stringify({
        error: `Channel ${effectiveChannel} not enabled for your plan`,
      }),
      {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // Check quota (daily/monthly/tokens)
  const quota = await checkQuota(supabase, tenant_id);
  if (!quota.canSend) {
    return new Response(
      JSON.stringify({ error: quota.reason || "Quota exceeded", ...quota }),
      {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}
```

### 2.6 Replace Hardcoded Values with Config Throughout Handler

Each replacement follows the pattern: `cfg?.field ?? HARDCODED_DEFAULT`

| Line | Current                                                     | Replace With                                                                                    |
| ---- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 3076 | `message.length > 5000`                                     | `message.length > (cfg?.maxInputMessageLength ?? 5000)`                                         |
| 3113 | `.slice(0, 5000)`                                           | `.slice(0, cfg?.maxInputMessageLength ?? 5000)`                                                 |
| 3246 | `p_match_count: 5`                                          | `p_match_count: cfg?.kbMatchCount ?? 5`                                                         |
| 3247 | `p_match_threshold: 0.7`                                    | `p_match_threshold: cfg?.kbMatchThreshold ?? 0.7`                                               |
| 3259 | `p_limit: 20`                                               | `p_limit: cfg?.maxHistoryMessages ?? 20`                                                        |
| 3278 | `.slice(0, MAX_HISTORY_MESSAGES)`                           | `.slice(0, cfg?.maxHistoryMessages ?? MAX_HISTORY_MESSAGES)`                                    |
| 3282 | `truncateMessage(h.content, MAX_HISTORY_CHARS_PER_MESSAGE)` | `truncateMessage(h.content, cfg?.maxHistoryCharsPerMessage ?? MAX_HISTORY_CHARS_PER_MESSAGE)`   |
| 3289 | `RECENT_MESSAGES_TO_KEEP`                                   | `cfg?.recentMessagesToKeep ?? RECENT_MESSAGES_TO_KEEP`                                          |
| 3289 | `MAX_RELEVANT_OLDER_MESSAGES`                               | `cfg?.maxRelevantOlderMessages ?? MAX_RELEVANT_OLDER_MESSAGES`                                  |
| 3302 | `MAX_CONTEXT_CHARS`                                         | `cfg?.maxContextChars ?? MAX_CONTEXT_CHARS`                                                     |
| 3302 | `RECENT_MESSAGES_TO_KEEP`                                   | `cfg?.recentMessagesToKeep ?? RECENT_MESSAGES_TO_KEEP`                                          |
| 915  | `p_limit: 5`                                                | `p_limit: cfg?.customerProfileTicketLimit ?? 5`                                                 |
| 983  | `p_limit: 5`                                                | `p_limit: cfg?.customerProfileTicketLimit ?? 5`                                                 |
| 1021 | `p_hours_back: 24`                                          | `p_hours_back: cfg?.duplicateCheckHoursBack ?? 24`                                              |
| 1032 | `>= 0.4 \|\| hoursAgo < 2`                                  | `>= (cfg?.duplicateSimilarityThreshold ?? 0.4) \|\| hoursAgo < (cfg?.duplicateBlockHours ?? 2)` |
| 3946 | `>= 0.6 && hoursAgo < 2`                                    | `>= (cfg?.duplicateBlockThreshold ?? 0.6) && hoursAgo < (cfg?.duplicateBlockHours ?? 2)`        |
| 1547 | `confidence >= 0.3`                                         | `confidence >= (cfg?.multiProblemConfidenceThreshold ?? 0.3)`                                   |
| 3921 | `totalMessages >= 3`                                        | `totalMessages >= (cfg?.minMessagesForTicketAnalysis ?? 3)`                                     |
| 507  | `text.slice(0, 2000)`                                       | `text.slice(0, cfg?.embeddingMaxInputChars ?? 2000)`                                            |

### 2.7 Replace Hardcoded Model Names in API Calls

| Line      | Current                                     | Replace With                                                               |
| --------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| 501       | `models/text-embedding-004:embedContent`    | `` `models/${cfg?.embeddingModel ?? 'text-embedding-004'}:embedContent` `` |
| 506       | `model: 'models/text-embedding-004'`        | `` model: `models/${cfg?.embeddingModel ?? 'text-embedding-004'}` ``       |
| 1665      | `'models/gemini-2.0-flash:generateContent'` | `` `models/${cfg?.geminiModel ?? 'gemini-2.0-flash'}:generateContent` ``   |
| 1799      | `'models/gemini-2.0-flash:generateContent'` | Same pattern                                                               |
| 2129      | `model: 'llama-3.3-70b-versatile'`          | `model: cfg?.groqModel ?? 'llama-3.3-70b-versatile'`                       |
| 2332-2334 | `models/text-embedding-004`                 | Same as 501/506                                                            |
| 2956      | `'models/gemini-2.0-flash:generateContent'` | Same pattern                                                               |
| 3000      | `model: 'llama-3.3-70b-versatile'`          | Same as 2129                                                               |
| 3751      | `'models/gemini-2.0-flash:generateContent'` | Same pattern                                                               |
| 3786      | `'models/gemini-2.0-flash:generateContent'` | Same pattern                                                               |

### 2.8 Replace Hardcoded Temperatures and Token Limits

| Line | Current                 | Replace With                                           |
| ---- | ----------------------- | ------------------------------------------------------ |
| 1669 | `temperature: 0.1`      | `temperature: cfg?.classificationTemperature ?? 0.1`   |
| 1670 | `maxOutputTokens: 100`  | `maxOutputTokens: cfg?.classificationMaxTokens ?? 100` |
| 1803 | `temperature: 0.3`      | `temperature: cfg?.summarizationTemperature ?? 0.3`    |
| 1804 | `maxOutputTokens: 200`  | `maxOutputTokens: cfg?.summarizationMaxTokens ?? 200`  |
| 2131 | `max_tokens: 1024`      | `max_tokens: cfg?.maxResponseTokens ?? 1024`           |
| 2132 | `temperature: 0.4`      | `temperature: cfg?.modelTemperature ?? 0.4`            |
| 2960 | `temperature: 0.2`      | `temperature: cfg?.analysisTemperature ?? 0.2`         |
| 2961 | `maxOutputTokens: 1000` | `maxOutputTokens: cfg?.analysisMaxTokens ?? 1000`      |
| 3004 | `temperature: 0.2`      | Same as 2960                                           |
| 3005 | `max_tokens: 1000`      | Same as 2961                                           |
| 3759 | `temperature: 0.4`      | `temperature: cfg?.modelTemperature ?? 0.4`            |
| 3760 | `maxOutputTokens: 1000` | `maxOutputTokens: cfg?.maxResponseTokens ?? 1000`      |
| 3794 | `temperature: 0.4`      | Same as 3759                                           |
| 3795 | `maxOutputTokens: 1000` | Same as 3760                                           |

### 2.9 Replace Context Display Limits

| Line | Current                   | Replace With                                                    |
| ---- | ------------------------- | --------------------------------------------------------------- |
| 2500 | `svcList.slice(0, 15)`    | `svcList.slice(0, cfg?.maxServicesInContext ?? 15)`             |
| 2574 | `svcList.length > 15`     | `svcList.length > (cfg?.maxServicesInContext ?? 15)`            |
| 2658 | `districts.slice(0, 20)`  | `districts.slice(0, cfg?.maxDistrictsInContext ?? 20)`          |
| 2663 | `districts.length > 20`   | `districts.length > (cfg?.maxDistrictsInContext ?? 20)`         |
| 2806 | `categories.slice(0, 10)` | `categories.slice(0, cfg?.maxProductCategoriesInContext ?? 10)` |
| 2829 | `prodList.slice(0, 8)`    | `prodList.slice(0, cfg?.maxProductsPerCategoryInContext ?? 8)`  |
| 2843 | `prodList.length > 8`     | `prodList.length > (cfg?.maxProductsPerCategoryInContext ?? 8)` |

### 2.10 Replace Cache TTLs

All cache TTL constants at the top of the file need to become dynamic. Two approaches:

**Approach A (Recommended): Keep constants, override per-request**
Keep the global `const` declarations. In the handler, after loading config, set local variables:

```typescript
const effectiveCacheTTLs = {
  summary: cfg?.summaryCacheTtlMs ?? SUMMARY_CACHE_TTL_MS,
  category: cfg?.categoryCacheTtlMs ?? CATEGORY_CACHE_TTL_MS,
  entity: cfg?.entityCacheTtlMs ?? ENTITY_CACHE_TTL_MS,
  state: cfg?.stateCacheTtlMs ?? STATE_CACHE_TTL_MS,
  profile: cfg?.profileCacheTtlMs ?? PROFILE_CACHE_TTL_MS,
  problem: cfg?.problemCacheTtlMs ?? PROBLEM_CACHE_TTL_MS,
  multiProblem: cfg?.multiProblemCacheTtlMs ?? MULTI_PROBLEM_CACHE_TTL_MS,
  intent: cfg?.intentCacheTtlMs ?? INTENT_CACHE_TTL_MS,
  examples: cfg?.examplesCacheTtlMs ?? EXAMPLES_CACHE_TTL_MS,
  services: cfg?.servicesCacheTtlMs ?? SERVICES_CACHE_TTL_MS,
  districts: cfg?.districtsCacheTtlMs ?? DISTRICTS_CACHE_TTL_MS,
  products: cfg?.productsCacheTtlMs ?? PRODUCTS_CACHE_TTL_MS,
  businessHours: cfg?.businessHoursCacheTtlMs ?? BUSINESS_HOURS_CACHE_TTL_MS,
};
```

Then pass these into the cache-checking functions. This requires modifying cache check calls to accept TTL as parameter.

**Approach B: Simple — skip for initial integration**
Cache TTLs are a low-priority optimization. For initial integration, keep hardcoded TTLs and defer this to a follow-up. The DB values exist for future use.

### 2.11 Add Channel Prompt Addition to System Prompt

In the system prompt builder (~line 3442), add the channel-specific rules:

```typescript
// After the existing system prompt construction
const channelPromptAddition = aiConfig
  ? buildChannelPromptAddition(aiConfig.channel)
  : "";

// Insert into systemInstruction before the closing sections:
// ${channelPromptAddition}
```

This replaces the hardcoded WhatsApp-only block at lines 3513-3529 with dynamic per-channel rules covering ALL 6 channels.

### 2.12 Add Forbidden Topics & Escalation Keywords Checks

After message sanitization (~line 3113):

```typescript
// Check forbidden topics
if (ch?.forbiddenTopics?.length) {
  const lowerMsg = sanitizedMessage.toLowerCase();
  const matchedTopic = ch.forbiddenTopics.find((t) =>
    lowerMsg.includes(t.toLowerCase()),
  );
  if (matchedTopic) {
    console.warn(`Forbidden topic detected: ${matchedTopic}`);
    // Don't block — let AI handle it, but add to system prompt
  }
}

// Check escalation keywords
if (ch?.escalationKeywords?.length) {
  const lowerMsg = sanitizedMessage.toLowerCase();
  const matchedKeyword = ch.escalationKeywords.find((k) =>
    lowerMsg.includes(k.toLowerCase()),
  );
  if (matchedKeyword) {
    console.log(`Escalation keyword detected: ${matchedKeyword}`);
    // Will be handled by buildChannelPromptAddition adding ESCALATION TRIGGERS
  }
}
```

### 2.13 Add Usage Tracking After Response (before final return, ~line 3964)

```typescript
// ===== TRACK USAGE =====
if (aiConfig) {
  // Non-blocking — don't fail the request if tracking fails
  incrementUsage(supabase, tenant_id, {
    messages: 1,
    tokens: Math.ceil(assistantMessage.length / (cfg?.charsPerToken ?? 4)),
    sessionStarted: !session_id, // New session if no session_id was provided
    ticketCreated: ticketSuggestion?.should_create_ticket ?? false,
    escalated: structuredMetadata?.suggested_action === "escalate",
  }).catch((err) => console.error("Usage tracking failed:", err));
}
```

### 2.14 Add Provider Selection with Fallback Order

Replace the current 2-provider logic (lines 3726-3828) with multi-provider support:

```typescript
// ===== MULTI-PROVIDER AI CALL =====
let rawAssistantMessage: string;
let usedProvider = "";
let usedFallback = false;

// Determine provider order
const providerOrder = cfg?.fallbackProviderOrder ?? [
  PRIMARY_AI_PROVIDER,
  PRIMARY_AI_PROVIDER === "groq" ? "gemini" : "groq",
];

for (const providerName of providerOrder) {
  try {
    console.log(`Trying provider: ${providerName}`);
    const model = cfg
      ? getModelForProvider(cfg, providerName)
      : providerName === "groq"
        ? "llama-3.3-70b-versatile"
        : "gemini-2.0-flash";
    const temp = cfg?.modelTemperature ?? 0.4;
    const tokens = cfg?.maxResponseTokens ?? 1000;

    // Check for tenant API key
    let apiKey: string | undefined;
    let credentialId: string | undefined;
    if (cfg?.useOwnApiKeys) {
      const keyResult = await getApiKey(supabase, tenant_id, providerName);
      if (!keyResult.useGlobalKeys && keyResult.apiKey) {
        apiKey = keyResult.apiKey;
        credentialId = keyResult.credentialId;
      }
    }

    let response: string | null = null;

    if (providerName === "gemini") {
      // Use existing fetchGeminiWithKeyRotation (or tenant key)
      // ... existing Gemini logic with config-driven model/temp/tokens
      response = await callGemini(
        systemInstruction,
        conversationHistory,
        sanitizedMessage,
        model,
        temp,
        tokens,
        apiKey,
      );
    } else if (providerName === "groq" || providerName === "openai") {
      // OpenAI-compatible
      const baseUrl =
        providerName === "groq"
          ? "https://api.groq.com/openai/v1"
          : "https://api.openai.com/v1";
      const key =
        apiKey || (providerName === "groq" ? getNextGroqApiKey() : null);
      if (key) {
        response = await callOpenAICompatible(
          baseUrl,
          key,
          model,
          systemInstruction,
          conversationHistory,
          sanitizedMessage,
          temp,
          tokens,
        );
      }
    } else if (providerName === "anthropic") {
      // Anthropic has different API format — needs its own function
      // ... future implementation
    }

    if (response) {
      rawAssistantMessage = response;
      usedProvider = providerName;
      usedFallback = providerName !== providerOrder[0];
      break;
    }
  } catch (err) {
    console.warn(`Provider ${providerName} failed:`, err);
    if (credentialId) {
      markCredentialFailed(
        supabase,
        credentialId,
        cfg?.keyCooldownMs ?? 300000,
      );
    }
    continue;
  }
}

if (!rawAssistantMessage) {
  throw new Error("All AI providers failed");
}
```

> **Note:** This is the target architecture. For initial integration, it's safer to keep the existing Groq/Gemini functions and just parameterize them. The full multi-provider refactor can be a follow-up.

### 2.15 Add Auto-Escalation Check (after conversation state detection, ~line 3877)

```typescript
// Auto-escalation checks
if (
  cfg?.autoEscalateAfterTurns &&
  updatedState.turnCount >= cfg.autoEscalateAfterTurns
) {
  console.log(
    `Auto-escalation triggered: ${updatedState.turnCount} turns >= ${cfg.autoEscalateAfterTurns}`,
  );
  // Could add escalation metadata to response
}

if (
  cfg?.escalateOnNegativeSentiment &&
  structuredMetadata?.detected_sentiment === "angry"
) {
  console.log("Auto-escalation triggered: negative sentiment detected");
}
```

### 2.16 Add Response in JSON with Config Metadata

Update the final response JSON (~line 3965) to include config info:

```typescript
// Add to response JSON:
ai_config_used: aiConfig ? {
  provider: usedProvider,
  model: aiConfig.model,
  tier: aiConfig.limits.subscriptionTier,
  fallback: usedFallback,
  quota: {
    dailyRemaining: quota?.dailyRemaining,
    monthlyRemaining: quota?.monthlyRemaining,
  }
} : null,
```

---

## 3. WHAT NOT TO CHANGE (Keep As-Is)

### 3.1 `_shared/ai-settings/` Module

Keep unchanged. It's designed for OTHER edge functions (not ai-chat-rag). The loader serves ai-chat-rag specifically.

### 3.2 `_shared/channel-types.ts`

Keep unchanged. It provides static platform definitions. DB channel settings ADD to it, don't replace it.

### 3.3 `_shared/ai-context.ts`

Keep unchanged. The context system can be integrated in a future phase. Current handler's flat `context` object works.

### 3.4 `_shared/prompt-builder.ts`

Keep unchanged. The production inline prompt is richer. Use `buildChannelPromptAddition()` from the loader instead.

### 3.5 `_shared/response-formatter.ts`

Keep unchanged for now. Response formatting can be added as a follow-up. The channel `maxMessageLength` from config is available but enforcing it with the formatter requires additional testing.

---

## 4. `ContextFeatureToggles` INTERFACE UPDATE

The inline interface in `index.ts` (line 2172) needs 4 new fields:

```typescript
interface ContextFeatureToggles {
  // ... existing 16 toggles ...

  // NEW:
  enableCategoryContext: boolean;
  enableServiceContext: boolean;
  enableDistrictContext: boolean;
  enableProductContext: boolean;
}
```

And `DEFAULT_CONTEXT_TOGGLES` (line 2214) needs matching defaults:

```typescript
enableCategoryContext: true,
enableServiceContext: true,
enableDistrictContext: false,
enableProductContext: true,
```

---

## 5. INTEGRATION ORDER (Step by Step)

Safest integration path — each step is independently testable:

1. **Import loader** — add import, no behavior change yet
2. **Add config loading** — load config, log it, but don't USE it yet
3. **Wire feature toggles** — DB toggles feed into existing toggle merge
4. **Wire input validation** — use config for message length limit
5. **Wire quota check** — add AI enable/suspend/quota checks
6. **Wire model names** — replace hardcoded model names
7. **Wire temperatures & tokens** — replace hardcoded temp/token values
8. **Wire context limits** — replace hardcoded slice limits and search params
9. **Wire channel prompt addition** — add channel rules to system prompt
10. **Wire usage tracking** — add incrementUsage call
11. **Wire forbidden topics / escalation keywords** — add detection
12. **Wire auto-escalation** — add turn/sentiment checks
13. **Test end-to-end** with a test tenant
14. **(Future)** Wire response formatter, cache TTLs, multi-provider order, tenant API keys

---

## 6. ADDITIONAL FINDINGS (Final Verification Pass)

### 6.1 FIX: `ChatRequest.channel` Type Incomplete (line 2294)

Current top-level `channel` field only allows 3 channels:

```typescript
// CURRENT (BROKEN):
channel?: 'web' | 'whatsapp' | 'telegram'

// FIX:
channel?: 'web' | 'whatsapp' | 'telegram' | 'messenger' | 'instagram' | 'tiktok'
```

The `context.channel` at line 2276 already has all 6. The top-level must match.

### 6.2 FIX: Business Hours Ignores Toggle (line 3421)

Business hours are ALWAYS fetched regardless of the `enableBusinessHoursContext` toggle. Must gate:

```typescript
// CURRENT (line 3421):
const businessSettings = await getBusinessHoursSettings(supabase, tenant_id)
if (businessSettings.working_hours) { ... }

// FIX:
let businessHoursContext = ''
if (toggles.enableBusinessHoursContext) {  // ADD THIS
  const businessSettings = await getBusinessHoursSettings(supabase, tenant_id)
  if (businessSettings.working_hours) {
    const hoursStatus = checkBusinessHours(businessSettings)
    businessHoursContext = formatBusinessHoursForPrompt(hoursStatus)
  }
}
```

### 6.3 MISSING: Summarization Prompt Has Hardcoded "500 characters" (line 1789)

The text string `Keep the summary under 500 characters.` must use config:

```typescript
// CURRENT:
`Keep the summary under 500 characters. Use the same language as the conversation.`
// FIX:
`Keep the summary under ${cfg?.summaryMaxChars ?? 500} characters. Use the same language as the conversation.`;
```

### 6.4 CLARIFY: `getTextEmbedding()` Has Separate API Call Path (line 494-544)

This function does NOT use `fetchGeminiWithKeyRotation`. It has its OWN `fetch` call with hardcoded URL+model at line 501:

```typescript
`https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`;
```

AND at line 506:

```typescript
model: 'models/text-embedding-004',
```

BOTH must be replaced. This is a SEPARATE code path from the `generateEmbedding()` function at line 2329 which DOES use `fetchGeminiWithKeyRotation`.

### 6.5 MISSING: No OpenAI Embedding Support

The DB supports `embeddingProvider: 'gemini' | 'openai'` but production code ONLY calls Gemini for embeddings. Both `getTextEmbedding()` and `generateEmbedding()` assume Gemini API format.

**Need to add:** Conditional logic to call OpenAI embedding API (`https://api.openai.com/v1/embeddings`) when `cfg?.embeddingProvider === 'openai'`. The OpenAI embedding format is:

```typescript
// OpenAI embedding call
const response = await fetch("https://api.openai.com/v1/embeddings", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model: cfg?.embeddingModel ?? "text-embedding-3-small",
    input: text,
  }),
});
const data = await response.json();
return data.data?.[0]?.embedding || null;
```

**For initial integration:** Keep Gemini-only. Add OpenAI embedding as follow-up. But the model name replacement still applies.

### 6.6 CLARIFY: Config Loading Position in Handler

The spec section 2.3 must be precise about WHERE config loads:

```
Line 3050: effectiveChannel determined
Line 3052: toggles merged (NEEDS config)
Line 3068: input validation (NEEDS config for maxInputMessageLength)
Line 3091: rate limit check (keep as-is, fast pre-check)
Line 3115: supabase client created ← CONFIG LOAD GOES HERE
Line 3122: session handling
```

**Correct order:**

1. Parse request, determine channel (existing)
2. Fast in-memory rate limit (existing, keep hardcoded — DoS protection layer)
3. Basic input validation with HARDCODED limit (existing, pre-config safety net)
4. Create supabase client (existing, line 3115)
5. **Load AI config** (NEW — right after supabase client, before session)
6. **Re-validate message length** with config value if different from hardcoded
7. **Check quota/suspension/channel** (NEW)
8. Continue with session creation... (existing)

### 6.7 CLARIFY: In-Memory Rate Limiter Stays Hardcoded

The `checkRateLimit()` function (line 441) runs BEFORE config is loaded. This is intentional:

- **In-memory rate limiter** = DoS protection, global, hardcoded `20/min` — stays as-is
- **DB quota check** = Business logic, per-tenant, from config — runs after config load

These are TWO LAYERS, not replacements. The spec should NOT try to use config values in the in-memory rate limiter since config isn't loaded yet at that point.

However, after config loads, we COULD apply the tenant's `messagesPerMinute` as an additional check. This is a future enhancement.

---

## 7. RISK MITIGATION

### 6.1 Fail-Open Strategy

If `loadAIConfig()` returns null, ALL existing behavior continues unchanged via fallback defaults. No tenant is broken.

### 6.2 Gradual Rollout

Can be controlled per-tenant:

- Tenants WITHOUT a `tenant_ai_limits` row → fallback to tier defaults (safe)
- Tenants WITH a row → DB-driven config applies

### 6.3 Emergency Kill Switch

`clearSettingsCache(tenantId)` can force re-fetch. Setting `ai_enabled = false` on a tenant immediately blocks them.

---

## 7. VERIFICATION CHECKLIST

After integration:

- [ ] `loadAIConfig()` returns valid config for a tenant with `tenant_ai_limits` row
- [ ] `loadAIConfig()` returns null gracefully for tenant without row → fallback works
- [ ] Feature toggles from DB override hardcoded defaults
- [ ] Request-level `context_toggles` still override DB toggles
- [ ] Message length uses config value
- [ ] Model names from config appear in API call logs
- [ ] Temperatures from config appear in API calls
- [ ] Quota check blocks when daily limit reached
- [ ] Quota check blocks when AI is disabled
- [ ] `incrementUsage()` is called after every response
- [ ] Channel prompt addition appears in system prompt for non-web channels
- [ ] Forbidden topics from channel settings appear in prompt
- [ ] Escalation keywords from channel settings appear in prompt
- [ ] All hardcoded values still work as fallbacks when config is null
