# AI Chat RAG — Hardcoded Code, Dead Code & Inconsistencies Report

**Generated:** 2026-03-19  
**Last Updated:** 2026-03-19 (DB migration complete)  
**Scope:** `supabase/functions/ai-chat-rag/index.ts`, `ai-settings-loader.ts`, `_shared/channel-types.ts`, `_shared/response-formatter.ts`  
**Total Lines Audited:** ~6,300

## Migration Status: ✅ COMPLETED

All items below have been resolved through a full DB-driven migration:

| Phase              | Change                                                                                                                                                      | Status |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Tier 1             | Delete 13 orphaned `*_CACHE_TTL_MS` constants                                                                                                               | ✅     |
| Tier 1             | Remove duplicate startup log                                                                                                                                | ✅     |
| Tier 1             | Remove unused imports (`clearSettingsCache`, types)                                                                                                         | ✅     |
| Tier 1             | Fix `fetchWithRetry()` network error delay bug                                                                                                              | ✅     |
| Tier 1             | Extract `DEFAULT_MODELS` constant, replace all hardcoded model strings                                                                                      | ✅     |
| Tier 2             | Unify `generateEmbedding()` → thin wrapper around `getTextEmbedding()`                                                                                      | ✅     |
| Tier 2             | Delete `callGroqFallback()` → replaced with `callOpenAICompatible()` in provider loop                                                                       | ✅     |
| Tier 2             | Thread embedding config through smart context scoring                                                                                                       | ✅     |
| Tier 2             | Fix `effectiveTTL` race condition → per-tenant `TENANT_TTL_CACHE`                                                                                           | ✅     |
| Tier 3             | Extract `KeyRotator` class (replaced ~115 lines of duplicate code)                                                                                          | ✅     |
| Tier 3             | Define `ChatMessage` interface, replace `any[]` in 9 core functions                                                                                         | ✅     |
| Tier 3             | Fix `error: unknown` + implicit `any` lint errors                                                                                                           | ✅     |
| Tier 3             | Remove redundant `const key = userId`                                                                                                                       | ✅     |
| **DB Migration**   | **Eliminate `ContextFeatureToggles` + `DEFAULT_CONTEXT_TOGGLES` + `getContextToggles()`** — replaced with `FeatureToggles` + `DEFAULT_FEATURES` from loader | ✅     |
| **DB Migration**   | **Remove `PRIMARY_AI_PROVIDER` env var** — provider selection fully DB-driven                                                                               | ✅     |
| **DB Migration**   | **Remove `effectiveTTL` mutable global** — replaced with `getEffectiveTTL(tenantId)`                                                                        | ✅     |
| **DB Migration**   | **Remove `getProviderApiUrl()`** from loader entirely                                                                                                       | ✅     |
| **DB Migration**   | **Remove 21 `CONTEXT_DISABLE_*` env var overrides** — eliminated entirely                                                                                   | ✅     |
| **DB Migration**   | **Consolidate 15 scattered constants** into single `DEFAULTS` object                                                                                        | ✅     |
| **DB Migration**   | **Export `FeatureToggles` + `DEFAULT_FEATURES`** from loader as single source of truth                                                                      | ✅     |
| **Shared Modules** | **`channel-types.ts`: Add `ChannelConfigOverrides` + `buildOverridesFromDB()` + `getChannelConfigWithOverrides()`**                                         | ✅     |
| **Shared Modules** | **`response-formatter.ts`: `formatResponseForChannel()` now accepts DB `ChannelConfigOverrides`**                                                           | ✅     |
| **Shared Modules** | **`index.ts`: Handler passes `buildOverridesFromDB(ch)` to formatter** — tenant channel config overrides platform defaults                                  | ✅     |

### Remaining (acceptable)

- `Cannot find name 'Deno'` — pre-existing, inherent to Deno runtime not available in VS Code TypeScript

---

### Original Audit Findings (below)

---

## 1. Dead Code — Imported/Exported but Never Used

| #   | Item                                                        | File:Line                       | Severity |
| --- | ----------------------------------------------------------- | ------------------------------- | -------- |
| 1.1 | `clearSettingsCache` imported but never called              | `index.ts:11`                   | Medium   |
| 1.2 | `type TenantAILimits` imported but never referenced         | `index.ts:14`                   | Low      |
| 1.3 | `type ChannelSettings` imported but never referenced        | `index.ts:15`                   | Low      |
| 1.4 | `getProviderApiUrl()` exported, zero consumers              | `ai-settings-loader.ts:942`     | Medium   |
| 1.5 | Duplicate startup log `P6-07: Initialized...` printed twice | `index.ts:41` + `index.ts:3160` | Low      |

---

## 2. Dead Cache TTL Constants (13 orphaned)

After introducing `effectiveTTL` (line 160), all individual constants became dead code:

| #    | Constant                      | Line | Replaced By                  |
| ---- | ----------------------------- | ---- | ---------------------------- |
| 2.1  | `SUMMARY_CACHE_TTL_MS`        | 187  | `effectiveTTL.summary`       |
| 2.2  | `CATEGORY_CACHE_TTL_MS`       | 195  | `effectiveTTL.category`      |
| 2.3  | `ENTITY_CACHE_TTL_MS`         | 210  | `effectiveTTL.entity`        |
| 2.4  | `STATE_CACHE_TTL_MS`          | 231  | `effectiveTTL.state`         |
| 2.5  | `PROFILE_CACHE_TTL_MS`        | 253  | `effectiveTTL.profile`       |
| 2.6  | `PROBLEM_CACHE_TTL_MS`        | 280  | `effectiveTTL.problem`       |
| 2.7  | `MULTI_PROBLEM_CACHE_TTL_MS`  | 299  | `effectiveTTL.multiProblem`  |
| 2.8  | `INTENT_CACHE_TTL_MS`         | 325  | `effectiveTTL.intent`        |
| 2.9  | `EXAMPLES_CACHE_TTL_MS`       | 340  | `effectiveTTL.examples`      |
| 2.10 | `SERVICES_CACHE_TTL_MS`       | 416  | `effectiveTTL.services`      |
| 2.11 | `DISTRICTS_CACHE_TTL_MS`      | 419  | `effectiveTTL.districts`     |
| 2.12 | `PRODUCTS_CACHE_TTL_MS`       | 423  | `effectiveTTL.products`      |
| 2.13 | `BUSINESS_HOURS_CACHE_TTL_MS` | 472  | `effectiveTTL.businessHours` |

---

## 3. Hardcoded Model Names

| #   | Value                       | File:Line                      | DB Field         | Severity                                       |
| --- | --------------------------- | ------------------------------ | ---------------- | ---------------------------------------------- |
| 3.1 | `'llama-3.3-70b-versatile'` | `index.ts:2229`                | `groqModel`      | **High** — `callGroqFallback()` ignores config |
| 3.2 | `'gemini-2.0-flash'`        | `index.ts:1756,1841,3087,4151` | `geminiModel`    | Medium — repeated in 4 places                  |
| 3.3 | `'llama-3.3-70b-versatile'` | `index.ts:3131,4151`           | `groqModel`      | Medium — repeated fallback                     |
| 3.4 | `'text-embedding-004'`      | `index.ts:534,2435`            | `embeddingModel` | Medium — 2 functions                           |
| 3.5 | `'text-embedding-3-small'`  | `index.ts:554,2449`            | —                | Low — no DB field for OpenAI embedding model   |

**Fix:** Extract into a single `DEFAULT_MODELS` constant block.

---

## 4. Hardcoded Thresholds & Limits

| #    | Value                                      | Line      | DB Field                     | Severity                      |
| ---- | ------------------------------------------ | --------- | ---------------------------- | ----------------------------- |
| 4.1  | `max_tokens: 1024` in `callGroqFallback()` | 2231      | `maxResponseTokens`          | **High**                      |
| 4.2  | `temperature: 0.4` in `callGroqFallback()` | 2232      | `modelTemperature`           | **High**                      |
| 4.3  | `MAX_MESSAGE_LENGTH = 5000`                | 177       | `maxInputMessageLength`      | Low (DoS safety net)          |
| 4.4  | `MAX_HISTORY_MESSAGES = 20`                | 178       | `maxHistoryMessages`         | Low (duplicate default)       |
| 4.5  | `MAX_HISTORY_CHARS_PER_MESSAGE = 1500`     | 179       | `maxHistoryCharsPerMessage`  | Low                           |
| 4.6  | `MAX_CONTEXT_TOKENS = 8000`                | 182       | —                            | Medium — no DB equivalent     |
| 4.7  | `CHARS_PER_TOKEN = 4`                      | 183       | `charsPerToken`              | Low                           |
| 4.8  | `RECENT_MESSAGES_TO_KEEP = 6`              | 185       | `recentMessagesToKeep`       | Low                           |
| 4.9  | `MAX_RELEVANT_OLDER_MESSAGES = 4`          | 190       | `maxRelevantOlderMessages`   | Low                           |
| 4.10 | `RELEVANCE_THRESHOLD = 0.3`                | 191       | `relevanceThreshold`         | Low                           |
| 4.11 | `RATE_LIMIT_MAX_REQUESTS = 20`             | 476       | `messagesPerMinute`          | Medium                        |
| 4.12 | `KEY_COOLDOWN_MS = 5*60*1000`              | 49        | `keyCooldownMs`              | Medium — only for global keys |
| 4.13 | `maxKeyAttempts = Math.min(len, 3)`        | 572       | —                            | Low                           |
| 4.14 | `sleep(500)` embedding retry delay         | 598       | —                            | Low                           |
| 4.15 | `sleep(100)` sequential embedding delay    | 655       | —                            | Low                           |
| 4.16 | `message.length < 500` clarification cap   | 1435      | —                            | Low                           |
| 4.17 | `.slice(0, 3)` profile tickets in prompt   | 1027      | `customerProfileTicketLimit` | Low                           |
| 4.18 | `.slice(0, 3)` duplicate tickets display   | 1143      | —                            | Low                           |
| 4.19 | `.slice(0, 8)` service conditions/docs     | 2659,2671 | —                            | Low                           |
| 4.20 | `.slice(0, 6)` workflow steps              | 2684      | —                            | Low                           |
| 4.21 | `'Asia/Riyadh'` timezone fallback          | 1199,1219 | —                            | Low                           |
| 4.22 | Various `.slice(0, N)` truncation limits   | Multiple  | —                            | Low                           |

---

## 5. Hardcoded Strings

| #   | Value                                                            | Line      | Details                                         |
| --- | ---------------------------------------------------------------- | --------- | ----------------------------------------------- |
| 5.1 | WhatsApp-specific prompt block                                   | 3896-3912 | Should come from `buildChannelPromptAddition()` |
| 5.2 | Tier-specific prompt blocks (anonymous/recognized/authenticated) | 3913-3936 | Hardcoded tier instructions                     |
| 5.3 | Arabic escalation messages                                       | 4503,4511 | Not localizable                                 |
| 5.4 | Arabic handoff message                                           | 4334      | Not localizable                                 |
| 5.5 | `'web'` default channel                                          | Multiple  | Should be `DEFAULT_CHANNEL` constant            |
| 5.6 | `'2023-06-01'` Anthropic API version                             | 4154      | Should be a constant                            |
| 5.7 | Gemini API URL repeated                                          | Multiple  | `getProviderApiUrl()` exists but is unused      |
| 5.8 | Groq API URL in `callGroqFallback()`                             | 2222      | Same — loader has helper but unused             |

---

## 6. Duplicate / Redundant Code

| #   | Issue                                                                                                                                                   | Severity |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 6.1 | **Two embedding functions** — `getTextEmbedding()` (line 532) and `generateEmbedding()` (line 2433) do the same thing with different signatures         | **High** |
| 6.2 | **Gemini/Groq key rotation duplicated** — `getNextApiKey()`/`markKeyFailed()` and `getNextGroqApiKey()`/`markGroqKeyFailed()` are near-identical        | Medium   |
| 6.3 | **`callGroqFallback()` duplicates provider loop** — hardcodes model/temp/tokens; main provider loop handles Groq correctly via `callOpenAICompatible()` | **High** |
| 6.4 | **`ContextFeatureToggles` vs `AIConfig.features`** — two interfaces for same concept with different naming, requires mapping step                       | Medium   |
| 6.5 | **`DEFAULT_CONTEXT_TOGGLES` vs DB defaults** — duplicates `?? true`/`?? false` defaults in `loadTenantAILimits()`                                       | Medium   |
| 6.6 | **Redundant `const key = userId`** in `checkRateLimit()` line 481                                                                                       | Low      |

---

## 7. Inconsistencies Between Files

| #   | Issue                                                                                                                                        | Severity |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 7.1 | `callGroqFallback()` ignores all config (model, temp, tokens) while provider loop respects it                                                | **High** |
| 7.2 | `getTextEmbedding()` doesn't receive config params; `generateEmbedding()` does                                                               | **High** |
| 7.3 | Inconsistent nullable config access — `cfg?.field` vs `aiConfig.limits.field`                                                                | Medium   |
| 7.4 | OpenAI embedding missing-key handling differs between the two embedding functions                                                            | Low      |
| 7.5 | **Bug:** `fetchWithRetry()` network error retry uses `INITIAL_RETRY_DELAY_MS` constant (line 2131) instead of the `initialDelayMs` parameter | Medium   |
| 7.6 | `channel-types.ts` `CHANNEL_CONFIG` hardcoded vs DB `ChannelSettings` — two config sources                                                   | Medium   |
| 7.7 | `formatResponseForChannel()` uses hardcoded channel config, ignores DB `ChannelSettings`                                                     | Medium   |
| 7.8 | `PRIMARY_AI_PROVIDER` env var stale — DB `primaryAiProvider` overrides it silently                                                           | Low      |

---

## 8. Type Safety — Excessive `any` Usage

~20 functions use `any` for `supabase`, `messages`, `matches`, and `history` parameters. Key groups:

- **`supabase: any`** — 8 functions (getCustomerProfile, getContactProfile, checkSimilarTickets, etc.)
- **`messages: any[]`** — 7 functions (scoreMessagesByRelevance, selectSmartContext, detectConversationPhase, etc.)
- **`matches: any[]`** — KB search results variable
- **History mapping** `(h: any) =>` — line 3622

**Fix:** Define `ChatMessage` interface and `SupabaseClient` type alias.

---

## 9. Race Conditions & Concurrency

| #   | Issue                                                                                                                           | Severity       |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 9.1 | **`effectiveTTL` is mutable global state** — overwritten per-request; concurrent requests for different tenants leak TTL values | **High**       |
| 9.2 | `currentKeyIndex`/`currentGroqKeyIndex` global counters — minor rotation imbalance under concurrency                            | Low            |
| 9.3 | All 13+ `Map` caches are global — not shared across instances, lost on cold start                                               | Low (expected) |

---

## 10. Env Var Overrides Duplicating DB Config

21 env vars (`CONTEXT_DISABLE_*` / `CONTEXT_ENABLE_*` + `PRIMARY_AI_PROVIDER`) at lines 150, 2338-2364 duplicate DB feature toggles. They create a confusing override layer.

**Recommendation:** Deprecate. Keep only as emergency kill-switches with deprecation warnings.

---

## 11. Channel Config Duplication

`_shared/channel-types.ts` has hardcoded `CHANNEL_CONFIG` with per-channel defaults. DB `ai_channel_settings` stores the same fields per-tenant. `formatResponseForChannel()` uses the hardcoded config, ignoring DB values.

**Fix:** Pass DB `ChannelSettings` into `formatResponseForChannel()`.

---

## 12. Verbose Production Logging

~70+ console.log/warn/error statements. Many are debug-level:

- Key rotation details logged every request
- Entity extraction may log PII (names, phones)
- Message content leaked via "Last history message" log
- Boolean dumps on every request (`aiPreparingTicket=...`)

**Fix:** Introduce log level system (`DEBUG`/`INFO`/`WARN`/`ERROR`).

---

## 13. Refactoring Priorities

### Tier 1 — Quick Wins (< 30 min)

1. Delete 13 unused `*_CACHE_TTL_MS` constants
2. Remove duplicate startup log at line 3160
3. Remove unused imports (`clearSettingsCache`, `type TenantAILimits`, `type ChannelSettings`)
4. Remove/deprecate `getProviderApiUrl()` in loader
5. Fix `fetchWithRetry()` network error delay bug (use param not constant)
6. Extract default model names into `DEFAULT_MODELS` constant

### Tier 2 — Medium Effort (~2 hours)

7. Unify `getTextEmbedding()` and `generateEmbedding()` into one function
8. Delete `callGroqFallback()` — provider loop already handles Groq correctly
9. Pass config to `getTextEmbedding()` calls in smart context scoring
10. Fix `effectiveTTL` race condition — make it a local variable per request
11. Unify `ContextFeatureToggles` with `AIConfig.features` interface

### Tier 3 — Larger Refactoring (~4 hours)

12. Extract key rotation into reusable `KeyRotator` class
13. Deprecate env var toggle overrides in favor of DB-only config
14. Pass DB `ChannelSettings` to `formatResponseForChannel()`
15. Define proper TypeScript interfaces to replace `any` usage
16. Introduce structured logging with configurable log levels
17. Extract hardcoded Arabic UI strings into a localization module
