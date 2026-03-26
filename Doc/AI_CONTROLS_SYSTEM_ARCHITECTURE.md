# AI Controls System — Full Architecture & Flow

**Generated:** 2026-03-19  
**Status:** ✅ ALL PHASES COMPLETE — DB, Edge Functions, API Routes, Admin UI, Validation, Full Consistency Verified

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        ADMIN DASHBOARD                              │
│                                                                     │
│  ┌─────────────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │  Global AI Settings │  │  Tenant Settings  │  │  Tenant AI    │  │
│  │  /settings/ai-*     │  │  حدود AI Tab     │  │  Credentials  │  │
│  │                     │  │                   │  │  مفاتيح API   │  │
│  │  • Tier Sheet (92)  │  │  • Limits (34)    │  │               │  │
│  │  • Channel Dialog   │  │  • Features (20)  │  │  • Add/Edit   │  │
│  │  • Provider Dialog  │  │  • Suspend/Reset  │  │  • Toggle     │  │
│  │                     │  │  • Token Usage    │  │  • Delete     │  │
│  │                     │  │                   │  │               │  │
│  │  ┌───────────────┐  │  │  ┌─────────────┐ │  │  ┌─────────┐ │  │
│  │  │ Channel AI    │  │  │  │ إعدادات     │ │  │  │ Zod     │ │  │
│  │  │ Settings Tab  │  │  │  │ قنوات AI    │ │  │  │ Valid.  │ │  │
│  │  │ (17 fields)   │  │  │  │ (17 fields) │ │  │  │ Schemas │ │  │
│  │  └───────────────┘  │  │  └─────────────┘ │  │  └─────────┘ │  │
│  └─────────────────────┘  └──────────────────┘  └───────────────┘  │
│           │                        │                     │          │
│           ▼                        ▼                     ▼          │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │              Zod Validation Layer                            │    │
│  │  lib/validations/ai-settings.ts (6 schemas, ~200 fields)   │    │
│  │  z.unknown().transform().pipe() for type-safe coercion      │    │
│  └─────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
                              │
                    fetch() API calls
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         API ROUTES LAYER                            │
│                   (Next.js Route Handlers)                          │
│                                                                     │
│  Global Settings:                                                   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GET  /api/admin/ai-settings/subscription-tiers              │   │
│  │ PUT  /api/admin/ai-settings/subscription-tiers/{tier}       │   │
│  │ GET  /api/admin/ai-settings/channel-defaults                │   │
│  │ PUT  /api/admin/ai-settings/channel-defaults/{type}         │   │
│  │ GET  /api/admin/ai-settings/providers                       │   │
│  │ PUT  /api/admin/ai-settings/providers                       │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  Tenant Settings:                                                   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ GET/PUT/DELETE  /api/tenants/{id}/ai-limits                 │   │
│  │ POST           /api/tenants/{id}/ai-limits/usage            │   │
│  │ POST           /api/tenants/{id}/ai-limits/suspend          │   │
│  │ POST           /api/tenants/{id}/ai-limits/unsuspend        │   │
│  │ GET/PUT         /api/tenants/{id}/ai-settings/{channel}     │   │
│  │ GET/POST        /api/tenants/{id}/ai-credentials            │   │
│  │ PUT/PATCH/DEL   /api/tenants/{id}/ai-credentials/{cid}     │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  All routes wrapped with: withPermissionCheck(permission, handler)  │
└─────────────────────────────────────────────────────────────────────┘
                              │
                     supabase.rpc() calls
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      DATABASE LAYER (Supabase)                      │
│                                                                     │
│  ┌─────────────────────── Tables ──────────────────────────────┐   │
│  │                                                              │   │
│  │  subscription_ai_limits (92 columns)                        │   │
│  │    └── Tier defaults: free / basic / pro / enterprise       │   │
│  │                                                              │   │
│  │  tenant_ai_limits (~98 columns + usage counters)            │   │
│  │    └── Per-tenant overrides (NULL = use tier default)        │   │
│  │    └── Usage tracking: messages_today, tokens_this_month    │   │
│  │    └── Status: ai_enabled, suspended_until                  │   │
│  │                                                              │   │
│  │  ai_channel_defaults (23 columns)                           │   │
│  │    └── Per-channel defaults: web, whatsapp, messenger, etc. │   │
│  │                                                              │   │
│  │  tenant_ai_channel_settings (26 columns)                    │   │
│  │    └── Per-tenant per-channel overrides                      │   │
│  │                                                              │   │
│  │  global_ai_provider_settings (13 columns)                   │   │
│  │    └── Platform-wide: groq, gemini, openai, anthropic       │   │
│  │                                                              │   │
│  │  tenant_ai_credentials (16 columns)                         │   │
│  │    └── Per-tenant API keys (encrypted via Supabase Vault)   │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────── RPC Functions (19) ──────────────────────┐   │
│  │  get_tenant_ai_limits(tenant_id)       → merged config      │   │
│  │  get_ai_channel_settings(tid, channel) → merged channel     │   │
│  │  check_ai_quota(tenant_id)             → can_send boolean   │   │
│  │  increment_ai_usage(tid, msgs, tokens) → update counters    │   │
│  │  get_tenant_api_key(tid, provider)     → key or fallback    │   │
│  │  mark_credential_failed(cid, cooldown) → cooldown key       │   │
│  │  upsert_tenant_ai_limits(tid, json)    → save overrides     │   │
│  │  upsert_tenant_ai_channel_settings()   → save channel       │   │
│  │  update_subscription_tier(tier, json)  → save tier defaults  │   │
│  │  update_channel_default(channel, json) → save ch defaults    │   │
│  │  update_global_ai_provider(prov, json) → save provider       │   │
│  │  + 8 more helper functions                                   │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  Merge Strategy: subscription_ai_limits                             │
│                    └── tenant_ai_limits (COALESCE override)         │
│                          └── ai_channel_defaults                    │
│                                └── tenant_ai_channel_settings       │
└─────────────────────────────────────────────────────────────────────┘
                              │
              RPC output (JSON) consumed by
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│              EDGE FUNCTION: ai-chat-rag/index.ts                    │
│              (Production AI Chat — THE INTEGRATION POINT)           │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                ai-settings-loader.ts                          │   │
│  │                                                              │   │
│  │  Exports:                                                    │   │
│  │  ┌────────────────────────────────────────────────────────┐  │   │
│  │  │ loadAIConfig(supabase, tenantId, channel)              │  │   │
│  │  │   → Returns AIConfig with:                             │  │   │
│  │  │     • limits (92 fields from merged tier+tenant)       │  │   │
│  │  │     • channel (32 fields from merged defaults+tenant)  │  │   │
│  │  │     • provider, model, temperature, maxTokens          │  │   │
│  │  │     • features (20 booleans, channel-aware merge)      │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ checkQuota(supabase, tenantId)                         │  │   │
│  │  │   → { canSend, reason, dailyRemaining, ... }          │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ incrementUsage(supabase, tenantId, {msgs, tokens})     │  │   │
│  │  │   → Updates counters + invalidates cache               │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ getApiKey(supabase, tenantId, provider)                │  │   │
│  │  │   → Tenant key (Vault) or fallback to global env vars  │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ markCredentialFailed(supabase, credId, cooldownMs)     │  │   │
│  │  │   → Puts key on cooldown after failure                 │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ buildChannelPromptAddition(channel)                    │  │   │
│  │  │   → Generates prompt rules for response style, emoji,  │  │   │
│  │  │     message length, forbidden topics, escalation       │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ callOpenAICompatible(url, key, model, prompt, ...)     │  │   │
│  │  │   → Unified API for Groq/OpenAI/compatible providers   │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │ getProviderApiUrl(provider)                            │  │   │
│  │  │   → Base URL for each provider                         │  │   │
│  │  └────────────────────────────────────────────────────────┘  │   │
│  │                                                              │   │
│  │  In-Memory Cache: 1-minute TTL per tenant                    │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Request Flow — What Happens When a Message Arrives

```
Customer sends message (WhatsApp/Web/etc.)
         │
         ▼
┌─────────────────────────────────┐
│ 1. LOAD CONFIG                  │
│                                 │
│ loadAIConfig(supabase,          │
│   tenantId, channelType)        │
│                                 │
│ Loads in parallel:              │
│ • get_tenant_ai_limits (RPC)    │   ← Merges: tier defaults + tenant overrides
│ • get_ai_channel_settings (RPC) │   ← Merges: channel defaults + tenant channel overrides
│                                 │
│ Returns AIConfig with:          │
│ • provider: "groq"              │
│ • model: "llama-3.3-70b"        │
│ • temperature: 0.4              │
│ • features.knowledgeBase: true   │
│ • channel.responseStyle: "concise" │
│ • channel.maxMessageLength: 4096 │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ 2. PRE-FLIGHT CHECKS           │
│                                 │
│ a) AI Enabled?                  │
│    config.limits.aiEnabled      │   ← Admin can disable per-tenant
│    config.channel.aiEnabled     │   ← Admin can disable per-channel
│                                 │
│ b) Suspended?                   │
│    config.limits.suspendedUntil │   ← Temporary suspension with date
│                                 │
│ c) Channel Allowed?             │
│    config.limits.allowedChannels│   ← Tier controls which channels
│                                 │
│ d) Quota Check                  │
│    checkQuota(supabase, tid)    │   ← Daily/monthly/token limits
│    → { canSend: true/false }    │
│                                 │
│ If any fail → Return error msg  │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ 3. GET API KEY                  │
│                                 │
│ getApiKey(supabase, tid,        │
│   config.provider)              │
│                                 │
│ Decision tree:                  │
│ ┌─ useOwnApiKeys = true?       │
│ │   └─ get_tenant_api_key RPC  │   ← Decrypts from Vault
│ │      ├─ Key found → use it   │   ← Round-robin by priority
│ │      └─ No key → fallback    │
│ └─ useOwnApiKeys = false       │
│    └─ Use env var (global)     │   ← GEMINI_API_KEY, GROQ_API_KEY, etc.
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ 4. BUILD PROMPT                 │
│                                 │
│ System prompt assembly:         │
│                                 │
│ a) Base prompt                  │
│    config.limits.baseSystemPrompt │  ← NULL = use built-in default
│    config.limits.systemPromptLanguage │
│                                 │
│ b) Context (feature-gated):     │
│    IF features.knowledgeBase    │  ← KB search results
│    IF features.businessHoursContext │ ← Business hours info
│    IF features.categoryContext  │  ← Service categories
│    IF features.serviceContext   │  ← Available services
│    IF features.customerProfile  │  ← Customer history
│                                 │
│ c) Channel rules               │
│    buildChannelPromptAddition() │  ← Style, emoji, length, forbidden topics
│                                 │
│ d) History (config-gated):      │
│    config.limits.maxHistoryMessages │
│    config.limits.maxContextChars    │
│    config.limits.recentMessagesToKeep │
│    IF features.smartContext     │  ← Relevance-based older messages
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ 5. CALL AI PROVIDER             │
│                                 │
│ Provider selection:             │
│ config.provider → config.model  │
│                                 │
│ With retry & fallback:          │
│ ┌─ Try primary provider         │
│ │  maxRetries: config.limits.maxRetries │
│ │  delay: config.limits.initialRetryDelayMs │
│ │                               │
│ ├─ If fails & fallbackEnabled:  │
│ │  fallbackProviderOrder loop   │   ← ["groq", "gemini"] etc.
│ │  getModelForProvider(limits, p)│
│ │                               │
│ ├─ If tenant key fails:         │
│ │  markCredentialFailed()       │   ← Cooldown for keyCooldownMs
│ │  Try next key by priority     │
│ │                               │
│ └─ API call:                    │
│    callOpenAICompatible() or    │
│    Gemini-specific call         │
│    temperature: config.temperature │
│    maxTokens: config.maxTokens  │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ 6. POST-PROCESSING              │
│                                 │
│ a) Truncate response            │
│    channel.maxMessageLength     │
│                                 │
│ b) Auto-escalation check        │
│    IF autoEscalateAfterTurns    │   ← Turn count threshold
│    IF escalateOnNegativeSentiment │  ← Sentiment detection
│    IF escalationKeywords match  │   ← Channel-specific keywords
│                                 │
│ c) Feature-gated actions:       │
│    IF features.ticketCreation   │   ← Auto-create support ticket
│    IF features.duplicateDetection │  ← Check for duplicate issues
│    IF features.conversationSummary │ ← Generate/update summary
│    IF features.entityExtraction │   ← Extract entities from message
│                                 │
│ d) Update usage                 │
│    incrementUsage(supabase,     │
│      tenantId, {                │
│        messages: 1,             │
│        tokens: tokenCount,      │
│        ticketCreated: bool,     │
│        escalated: bool          │
│      })                         │
└────────────┬────────────────────┘
             │
             ▼
      Response sent to customer
```

---

## Configuration Hierarchy — How Values Are Resolved

```
                    ┌───────────────────────┐
                    │  Hardcoded Defaults    │   ← Fallback if DB fails
                    │  (in ai-settings-     │
                    │   loader.ts)           │
                    └───────────┬───────────┘
                                │
                    ┌───────────▼───────────┐
                    │  subscription_ai_     │   ← Tier-based: free/basic/pro/enterprise
                    │  limits               │      Set by: Global Settings page
                    │  (92 columns)         │      Example: free → 50 msgs/day, no fallback
                    └───────────┬───────────┘
                                │ COALESCE (tenant override ?? tier default)
                    ┌───────────▼───────────┐
                    │  tenant_ai_limits     │   ← Per-tenant overrides
                    │  (~98 columns)        │      Set by: Tenant → حدود AI tab
                    │  + usage counters     │      Example: Override to 500 msgs/day
                    │  + suspend status     │      Example: Disable smartContext
                    └───────────┬───────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │                                   │
  ┌───────────▼───────────┐           ┌───────────▼───────────┐
  │  ai_channel_defaults  │           │  global_ai_provider_  │
  │  (per channel type)   │           │  settings             │
  │  Set by: Global       │           │  Set by: Global       │
  │  Settings → Channels  │           │  Settings → Providers │
  └───────────┬───────────┘           └───────────────────────┘
              │ COALESCE (tenant channel override ?? channel default)
  ┌───────────▼───────────┐
  │  tenant_ai_channel_   │   ← Per-tenant per-channel overrides
  │  settings             │      Set by: Tenant → إعدادات قنوات AI tab
  │  (26 columns)         │      Example: WhatsApp uses "concise" style
  └───────────────────────┘


  API Key Resolution:
  ┌───────────────────────┐
  │  tenant_ai_credentials│   ← Tenant's own keys (Supabase Vault)
  │  useOwnApiKeys=true   │      Priority-based rotation
  │  Round-robin by       │      Auto-cooldown on failure
  │  priority             │
  └───────────┬───────────┘
              │ If no key → fallback
  ┌───────────▼───────────┐
  │  Environment Variables│   ← Platform global keys
  │  GEMINI_API_KEY       │      GROQ_API_KEY
  │  OPENAI_API_KEY       │      ANTHROPIC_API_KEY
  └───────────────────────┘
```

---

## Feature Toggle Matrix — What Each Toggle Controls

| Feature Toggle                | Controls                                           | Tier Default | Tenant Override | Channel Override      |
| ----------------------------- | -------------------------------------------------- | ------------ | --------------- | --------------------- |
| `enableKnowledgeBase`         | RAG search against KB documents                    | Per tier     | ✅              | `kbSearchEnabled`     |
| `enableTicketCreation`        | Auto-create support tickets from AI conversations  | Per tier     | ✅              | `ticketFlowEnabled`   |
| `enableHumanHandoff`          | Allow "talk to agent" escalation                   | Per tier     | ✅              | `humanHandoffEnabled` |
| `enableDuplicateDetection`    | Check for similar existing tickets before creating | Per tier     | ✅              | —                     |
| `enableEntityExtraction`      | Extract names, dates, locations from messages      | Per tier     | ✅              | —                     |
| `enableConversationState`     | Track conversation state machine                   | Per tier     | ✅              | —                     |
| `enableProblemRefinement`     | Refine problem description through follow-up       | Per tier     | ✅              | —                     |
| `enableConversationSummary`   | Auto-generate conversation summaries               | Per tier     | ✅              | —                     |
| `enableMultiProblemDetection` | Detect multiple issues in one conversation         | Per tier     | ✅              | —                     |
| `enableCustomerProfile`       | Include customer history in AI context             | Per tier     | ✅              | —                     |
| `enableSmartContext`          | Relevance-based older message inclusion            | Per tier     | ✅              | —                     |
| `enableCategoryContext`       | Include service categories in prompt               | Per tier     | ✅              | —                     |
| `enableServiceContext`        | Include available services in prompt               | Per tier     | ✅              | —                     |
| `enableProductContext`        | Include product catalog in prompt                  | Per tier     | ✅              | —                     |
| `enableDistrictContext`       | Include district/area info in prompt               | Per tier     | ✅              | —                     |
| `enableBusinessHoursContext`  | Include business hours in prompt                   | Per tier     | ✅              | —                     |
| `enableIntentClassification`  | Classify user intent (complaint, inquiry, etc.)    | Per tier     | ✅              | —                     |
| `enableFewShotLearning`       | Include example conversations in prompt            | Per tier     | ✅              | —                     |
| `enableStructuredOutput`      | Force structured JSON responses                    | Per tier     | ✅              | —                     |
| `enableCivilServices`         | Government/civil services mode                     | Per tier     | ✅              | —                     |

---

## Admin UI ↔ DB ↔ Loader Consistency Verification

| Layer                                   | Fields                         | Status                    |
| --------------------------------------- | ------------------------------ | ------------------------- |
| **DB** `subscription_ai_limits`         | 92 data columns                | ✅ Source of truth        |
| **RPC** `get_tenant_ai_limits`          | Returns all 92 as JSON         | ✅ Maps all columns       |
| **Loader** `TenantAILimits` interface   | 92 fields + usage object       | ✅ Parses all RPC output  |
| **Loader** `loadTenantAILimits()`       | Maps all 92 from `data.*`      | ✅ With fallback defaults |
| **Admin UI** Tier Sheet                 | 92 input controls              | ✅ All exposed in 5 tabs  |
| **Validation** `subscriptionTierSchema` | 92 field validators            | ✅ All with type coercion |
|                                         |                                |                           |
| **DB** `tenant_ai_channel_settings`     | 26 data columns                | ✅ Source of truth        |
| **RPC** `get_ai_channel_settings`       | Returns merged JSON            | ✅ COALESCE with defaults |
| **Loader** `ChannelSettings` interface  | 32 fields (merged)             | ✅ Includes both layers   |
| **Loader** `loadChannelSettings()`      | Maps all from `data.*`         | ✅ With fallback defaults |
| **Admin UI** Channel dialog + tab       | 17 + 17 controls               | ✅ Both global + tenant   |
|                                         |                                |                           |
| **DB** `tenant_ai_credentials`          | 16 data columns                | ✅ Source of truth        |
| **Loader** `getApiKey()`                | Calls `get_tenant_api_key` RPC | ✅ Vault decryption       |
| **Admin UI** Credentials tab            | 7 editable + 8 display         | ✅ 100% coverage          |

---

## Loader Readiness Verdict

**✅ `ai-settings-loader.ts` is READY for integration.** It:

1. **Covers all 92 DB columns** in `TenantAILimits` interface with correct field mapping
2. **Covers all 32 channel fields** in `ChannelSettings` interface with COALESCE merge
3. **Provides 9 exported functions** matching all `index.ts` integration needs
4. **Implements in-memory caching** (1-min TTL) to avoid per-request DB calls
5. **Handles fallback defaults** for every field if DB returns null
6. **Merges feature toggles** with channel-level overrides (knowledgeBase AND kbSearchEnabled)
7. **Provides helper functions** for prompt building, provider URLs, OpenAI-compatible calls

**No gaps found between the loader and any other layer.**
