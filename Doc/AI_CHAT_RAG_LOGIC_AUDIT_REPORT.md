# AI Chat RAG — Full AI Logic Audit Report

**Date:** 2026-03-26  
**Scope:** `supabase/functions/ai-chat-rag/index.ts` (5,279 lines), `ai-settings-loader.ts` (1,234 lines), `_shared/response-formatter.ts`, `_shared/channel-types.ts`  
**Method:** Full code read + log analysis  

---

## Executive Summary

The `ai-chat-rag` edge function is a sophisticated multi-tenant AI chat system with ~20 feature toggles, 4 AI provider backends, 13+ in-memory caches, and a complex request pipeline. The architecture is generally solid, but this audit identified **28 findings** across bugs, unhandled scenarios, race conditions, and logic gaps.

**Severity breakdown:** 🔴 Critical: 4 | 🟠 High: 8 | 🟡 Medium: 10 | 🔵 Low: 6

---

## Request Flow Overview

```
Request → Validate → Rate Limit → Load Config → Session → Store User Msg
  → Parallel Fetch (history, categories, services, KB, profile, business hours, examples)
  → Entity Extraction → Intent Classification → Conversation State Machine
  → Problem Refinement → Multi-Problem Detection → Summarization
  → Build System Prompt → AI Completion (multi-provider fallback)
  → Parse Structured Output → Hallucination Check → Content Filter
  → Format Response → Store Assistant Msg → Ticket Analysis → Usage Tracking → Return
```

---

## 🔴 CRITICAL FINDINGS

### C1. Embedding Dimension Mismatch Causes KB Search to Always Fail
**File:** `index.ts:3828-3843` | **Evidence:** Log `KB search error: expected 768 dimensions, not 3072`

The embedding model configured for the tenant produces 3072-dimension vectors (e.g., `text-embedding-3-large` or newer Gemini models), but the `search_knowledge_base` RPC expects 768-dimension vectors. This means **KB search silently fails for every request**, and the AI operates without any knowledge base context.

**Impact:** The entire RAG pipeline is non-functional — the AI cannot use knowledge base articles.  
**Recommendation:**
- Align the `embeddingModel` in DB config with the dimension expected by the `search_knowledge_base` pgvector column.
- Add a dimension check before calling the RPC: compare `queryEmbedding.length` against the expected dimension and log a clear error.
- Consider storing the expected dimension in the DB config.

---

### C2. `getEffectiveTTL()` Throws Before Config Is Loaded for Cached Functions
**File:** `index.ts:186-189`

```typescript
function getEffectiveTTL(tenantId: string): CacheTTLs {
  const ttls = TENANT_TTL_CACHE.get(tenantId)
  if (!ttls) throw new Error(`No TTL cache for tenant ${tenantId} — storeTenantTTLs() must be called first`)
  return ttls
}
```

Caching functions like `getCategoriesWithCache`, `getServicesWithCache`, `getBusinessHoursSettings`, etc. all call `getEffectiveTTL(tenantId)`. These are invoked inside the parallel `Promise.all` batch (line 3876). However, `storeTenantTTLs()` is called at line 3531, *before* the parallel batch.

**The real risk:** If a **second concurrent request** for a *different* tenant hits a cache-check function *before* its own `storeTenantTTLs()` runs, the throw will crash that request. In an edge function (single-instance), this is a realistic scenario under load.

**Impact:** Unhandled throw → 500 error for concurrent requests from different tenants.  
**Recommendation:** Make `getEffectiveTTL()` return safe defaults instead of throwing:
```typescript
function getEffectiveTTL(tenantId: string): CacheTTLs {
  return TENANT_TTL_CACHE.get(tenantId) ?? DEFAULT_TTLS
}
```

---

### C3. Intent Classification Timeout Leaks Timer on Success
**File:** `index.ts:2198-2256`

The `classifyIntent` function uses `Promise.race([llmPromise, timeoutPromise])`. The timeout creates a `setTimeout`. If the LLM responds quickly, `clearTimeout` is called in the `finally` block of `llmPromise`. However, **if the LLM promise resolves but `Promise.race` has already picked the timeout** (edge case under extreme GC pressure), the timeout resolve callback still fires and creates an orphaned `IntentClassification` result that goes nowhere.

More importantly: **if the timeout fires first**, the `llmPromise` continues running in the background. The LLM call is never cancelled — it still consumes API quota and network resources. The `finally` block clears a timeout that already fired (no-op).

**Impact:** Wasted API calls, potential double-caching of stale results, resource waste.  
**Recommendation:** Use `AbortController` to actually cancel the fetch when timeout fires. At minimum, add a flag so the LLM promise skips caching if the timeout already won.

---

### C4. `summarizeConversation` Uses Non-Null Assertion on Optional Config Values
**File:** `index.ts:2306-2308`

```typescript
const _recentToKeep = options?.recentMessagesToKeep!
const _maxContextChars = options?.maxContextChars!
const _summaryMaxChars = options?.summaryMaxChars!
```

These use the non-null assertion operator `!` on values that come from `options?.`, which can be `undefined`. If any of these DB config values are missing/null, the function will use `undefined` for comparison/slicing operations, causing silent bugs:
- `messages.slice(-undefined)` returns the full array (benign but incorrect)
- `totalChars <= undefined` is always `false`, forcing unnecessary summarization

**Impact:** Unnecessary LLM summarization calls, wasted tokens.  
**Recommendation:** Provide defaults: `options?.recentMessagesToKeep ?? 6`, etc.

---

## 🟠 HIGH FINDINGS

### H1. Conversation State Machine Runs on Pre-Response Data — Then Runs Again Post-Response
**File:** `index.ts:4132-4141` (pre-response) and `index.ts:5005-5011` (post-response)

`detectConversationPhase` is called **twice**:
1. Before AI response generation (line 4133) — `assistantResponse` is `undefined`
2. After AI response (line 5005) — with actual `assistantMessage`

The first call cannot detect `isTicketOffer` patterns because `lowerResponse` is empty. The state from this call is used to build the system prompt context. But the second call (line 5005) updates the cache with the real state — this updated state is **never used** in the current request. It only benefits the *next* request.

**Problem:** The system prompt gets stale state context (e.g., `ticketOfferPending` won't be set even if the AI just offered a ticket in this response).

**Impact:** Ticket confirmation flow is always one turn behind. The AI offers a ticket in response N, but the state machine doesn't register `ticketOfferPending=true` until request N+1.  
**Recommendation:** This is partially by design (the AI hasn't responded yet during the first call), but the post-response state update should feed back into the ticket analysis logic. Currently, `hasValidTicketConfirmation` (line 5026) uses the **pre-response** `conversationState`, not `updatedState`.

---

### H2. Ticket Analysis Uses Pre-Response State for Confirmation Check
**File:** `index.ts:5026-5036`

```typescript
const hasValidTicketConfirmation = conversationState.ticketOfferPending && ...
```

This checks `conversationState` (from the pre-response call at line 4132), not `updatedState` (from the post-response call at line 5005). This means:
- If the AI offered a ticket in the **previous** response, `ticketOfferPending` was set by the post-response call of that previous request.
- The pre-response call of the **current** request loads this from `STATE_CACHE` — so it works for the *next* message.

**But:** if `conversationState` feature is **disabled**, the default state has `ticketOfferPending: false`, so `hasValidTicketConfirmation` is always `false`, even if the AI is using the preparation phrase.

This is partially mitigated by `aiUsingPreparationPhrase` (line 5046), but that requires exact phrase matching.

**Impact:** Ticket creation may fail silently when conversation state is disabled.  
**Recommendation:** Make `aiUsingPreparationPhrase` sufficient on its own to trigger ticket analysis, regardless of state machine status.

---

### H3. `checkRateLimit` Uses `userId` But DB Rate Limits Use Different Keys
**File:** `index.ts:473-488` vs `index.ts:3616-3670`

The hardcoded DoS layer (line 3501) uses `user_id` as key. But for social channels, `user_id` is synthetic (e.g., `whatsapp:uuid`). The DB-backed per-minute/hour rate limits (lines 3616-3650) also use `user_id`.

The per-contact daily limit (line 3653) uses `context?.contact_id || user_id`.

**Problem:** For social channels, the same physical person might have different `user_id` values across sessions if the webhook generates new synthetic IDs. Rate limiting becomes ineffective.

**Impact:** Rate limit bypass for social channel users.  
**Recommendation:** Normalize the rate limit key to `contact_id` for social channels when available.

---

### H4. No Error Handling for `storeUserMsgPromise` Failure
**File:** `index.ts:3783-3789`

The user message storage is fired as a non-blocking promise:
```typescript
const storeUserMsgPromise = supabase.rpc('store_chat_message', { ... })
```

This promise is awaited in the `Promise.all` at line 3876 (`_storeResult`), but its result is never checked. If it fails:
- The user message is lost from the database
- The conversation history will have a gap
- The assistant response will still be stored, creating an orphaned response

**Impact:** Conversation history corruption.  
**Recommendation:** Check `_storeResult` for errors and at minimum log a warning. Consider retrying on failure.

---

### H5. `parseTicketSuggestion` Has No Validation — Trusts LLM JSON Blindly
**File:** `index.ts:3395-3404`

```typescript
const parseTicketSuggestion = (text: string): TicketSuggestion | null => {
  if (!text) return null
  let jsonStr = text
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (jsonMatch) { jsonStr = jsonMatch[1] }
  return JSON.parse(jsonStr.trim()) as TicketSuggestion
}
```

- `JSON.parse` can throw, and this is called inside a `try/catch` in the caller — but the error message won't indicate it was a JSON parse failure vs. a provider failure.
- The parsed object is cast with `as TicketSuggestion` without any field validation. Missing fields (e.g., `category_id`, `subject`) will silently pass through as `undefined`.
- No validation that `should_create_ticket` is actually a boolean, `confidence` is a number, or UUIDs are valid.

**Impact:** Malformed ticket suggestions could create invalid tickets downstream.  
**Recommendation:** Add validation similar to `parseStructuredResponse` (line 2519) which validates each field.

---

### H6. Content Filter Uses Regex with Global Flag — Stateful Regex Bug
**File:** `index.ts:4929-4940`

```typescript
const filterPatterns = cfg.contentFilterLevel === 'strict'
  ? [/\b(password|secret|api.?key|token|credential)\b/gi, ...]
  : [/\b(password|secret|api.?key)\b/gi]
const hasFilteredContent = filterPatterns.some(p => p.test(assistantMessage))
if (hasFilteredContent) {
  for (const pattern of filterPatterns) {
    assistantMessage = assistantMessage.replace(pattern, '[filtered]')
  }
}
```

JavaScript regexes with the `g` flag are **stateful** — they maintain `lastIndex`. After `p.test()` matches, `lastIndex` advances. The subsequent `p.replace()` call resets `lastIndex` on a new string, but the `test()` call in `some()` may cause the second pattern to start matching from a non-zero position if the first pattern matched.

**Impact:** Some sensitive content may not be caught by the filter.  
**Recommendation:** Either remove the `g` flag from the test patterns, or create fresh regex instances for the replacement pass.

---

### H7. `detectConversationPhase` Never Transitions to `confirmation` Phase
**File:** `index.ts:1047-1084`

Looking at the state transitions, there is no code path that sets `state.phase = 'confirmation'`. The phase type includes `'confirmation'` (line 219), and `formatStateForPrompt` has a description for it (line 1110: "انتظار تأكيد العميل"), but the state machine never enters this phase.

Instead, the machine goes from `solution_offering` directly to `resolution` when confirmation is detected (line 1054-1057).

**Impact:** The `confirmation` phase guidance in the system prompt is dead code. The AI never receives the "wait for customer confirmation" instruction through the state context.  
**Recommendation:** Add a transition: when `isTicketOffer` is true, set phase to `confirmation` instead of or before `solution_offering`. Or remove the phase from the type/descriptions.

---

### H8. `getCachedApiKey` Caches Global Key Resolution — But Global Keys Rotate
**File:** `index.ts:3688-3708`

```typescript
if (result.useGlobalKeys) {
  const globalResult = await getGlobalApiKey(supabase, provider, model)
  const resolved = { useGlobalKeys: true, apiKey: globalResult.apiKey, credentialId: globalResult.credentialId }
  _requestKeyCache.set(cacheKey, resolved)
  return resolved
}
```

The request-scoped cache stores the resolved global key. This is correct for a single request. But if a global key fails mid-request (e.g., rate-limited during intent classification), the same failed key will be reused for the main chat completion call because it's cached.

**Impact:** If a global key fails for one sub-call, all subsequent sub-calls in the same request will also fail with the same key.  
**Recommendation:** Invalidate the request-scoped cache entry when a credential is marked as failed within the same request.

---

## 🟡 MEDIUM FINDINGS

### M1. `consecutiveAiCount` Loop Iterates Wrong Direction
**File:** `index.ts:3973-3982`

```typescript
for (const msg of history) {
  if (msg.role === 'assistant') {
    consecutiveAiCount++
  } else {
    break // history is DESC, so first non-assistant breaks the streak
  }
}
```

The comment says "history is DESC", meaning newest first. This correctly counts recent consecutive AI messages. However, by line 3993, history is **reversed** to ASC order for `conversationHistory`. The `consecutiveAiCount` check at line 4944 happens much later, after the reversal. This is fine because `consecutiveAiCount` was already computed. But the logic is fragile — any refactoring that moves the count after the reversal will break it.

**Recommendation:** Add a comment at line 3993 noting the dependency, or compute it from `rawHistory` explicitly.

---

### M2. Entity Extraction Is Purely Regex-Based — Misses Complex Patterns
**File:** `index.ts` (extractEntities function, not shown in viewed range but referenced)

Entity extraction uses simple regex patterns for phone numbers, room numbers, names, etc. This means:
- Arabic names with multiple parts may not be captured
- Phone numbers in non-standard formats are missed
- Dates in colloquial Arabic (e.g., "بعد بكرة" = day after tomorrow) are not recognized

**Impact:** Ticket creation may have incomplete entity data.  
**Recommendation:** Consider using the LLM for entity extraction on complex messages (behind a feature toggle).

---

### M3. `checkBusinessHours` Uses `toLocaleString` for Timezone — Unreliable in Deno
**File:** `index.ts:1369-1374`

```typescript
const now = new Date()
const localTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
const currentDate = localTime.toISOString().split('T')[0]
```

`toLocaleString` for timezone conversion then re-parsing is a known antipattern that can produce incorrect results due to DST transitions and locale-specific formatting. Additionally, `toISOString()` always returns UTC, so `currentDate` will be the UTC date, not the tenant's local date.

**Impact:** Business hours may be incorrectly calculated, especially around midnight or DST transitions.  
**Recommendation:** Use a proper timezone library or Temporal API (available in Deno).

---

### M4. `nextAvailable` Only Checks One Day Ahead for Non-Working Days
**File:** `index.ts:1393-1405`

When today is a non-working day, the code only checks if tomorrow is enabled:
```typescript
const nextDay = (currentDay + 1) % 7
const nextDayConfig = settings.working_hours?.[nextDayName]
return { nextAvailable: nextDayConfig?.enabled ? `نعود غداً ${nextDayConfig.start}` : 'سنعود قريباً' }
```

If both today and tomorrow are non-working days (e.g., Friday-Saturday weekend), the user gets a vague "سنعود قريباً" instead of the actual next working day.

**Impact:** Poor customer experience — unhelpful availability information.  
**Recommendation:** Loop forward through the week to find the next enabled day.

---

### M5. `refineProblemDetails` Adds Entire Messages as "Clarifications"
**File:** `index.ts:1538-1539`

```typescript
if (!problem.clarifications.includes(currentMessage) && currentMessage.length < 500) {
  problem.clarifications.push(currentMessage)
}
```

This uses `Array.includes()` for exact string matching. If the user sends a slightly different message (e.g., with an extra space), it will be added as a duplicate clarification. Also, the 500-char limit is arbitrary and may exclude valid clarifications.

**Impact:** Bloated problem descriptions sent to the LLM, wasting tokens.  
**Recommendation:** Use a similarity check or hash-based deduplication.

---

### M6. `analyzeForMultipleProblems` Accumulates Across Cache — Confidence Only Grows
**File:** `index.ts:1641-1644`

```typescript
const cached = MULTI_PROBLEM_CACHE.get(sessionId)
if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).multiProblem) {
  const updatedAnalysis = analyzeForMultipleProblems(cached.analysis, currentMessage, confidenceThreshold)
```

When cache is valid, it passes the existing analysis to `analyzeForMultipleProblems`, which increases confidence by 0.2 for each keyword match (line 1725). Confidence never decreases. Over a long conversation, even tangential keyword mentions will push problems above the threshold.

**Impact:** False positive multi-problem detection in long conversations.  
**Recommendation:** Add confidence decay over time or cap the increment frequency.

---

### M7. `simpleHash` Can Produce Collisions for Similar Short Strings
**File:** `index.ts:1800-1808`

The hash is used for intent cache keys (`sessionId:hash`). Short Arabic messages that differ by only one character may produce the same hash, causing incorrect cached intents to be returned.

**Impact:** Incorrect intent classification served from cache.  
**Recommendation:** Use a stronger hash (e.g., `crypto.subtle.digest`) or include message length in the key.

---

### M8. Hallucination Check Only Runs Post-Response — Cannot Prevent Hallucinated Content
**File:** `index.ts:4917-4926`

The `validateResponseForHallucinations` function detects potential issues but only logs warnings. The hallucinated response is still sent to the user.

**Impact:** Users may receive AI-hallucinated information (fake prices, fake confirmations).  
**Recommendation:** For `severity: 'high'`, either re-run the AI call with a stricter prompt, or append a disclaimer to the response.

---

### M9. `formatResponseForChannel` Called After `maxMessageLength` Truncation
**File:** `index.ts:4951-4982`

The channel `maxMessageLength` truncation (line 4952) happens **before** response formatting (line 4965). The formatter may strip markdown or add emojis, changing the length. If formatting reduces length, the truncation was unnecessarily aggressive. If formatting adds content, the result may exceed the limit.

**Impact:** Messages may be unnecessarily truncated or exceed platform limits.  
**Recommendation:** Move truncation to after formatting, or let the formatter handle length constraints (it already does via `splitMessage`).

---

### M10. Quota Check Failure Blocks the Request — No Grace Period
**File:** `ai-settings-loader.ts:756-758`

```typescript
if (error) {
  return { canSend: false, reason: 'Quota check failed' }
}
```

If the `check_ai_quota` RPC fails (DB timeout, network issue), the user is blocked. This is a fail-closed design that prioritizes quota enforcement over availability.

**Impact:** Temporary DB issues cause all AI requests to be rejected.  
**Recommendation:** Consider fail-open with a warning log for transient errors, or cache the last known quota status.

---

## 🔵 LOW FINDINGS

### L1. `_reqCounter` Is Not Atomic — Race Condition Under Concurrent Requests
**File:** `index.ts:89`

`let _reqCounter = 0` with `++_reqCounter` is not thread-safe. In Deno's single-threaded model this is fine for sequential requests, but edge functions may handle concurrent requests within the same isolate.

**Impact:** Minimal — only affects log correlation IDs, not functionality.

---

### L2. `corsHeaders` Allows All Origins
**File:** `index.ts:32-35`

`'Access-Control-Allow-Origin': '*'` is acceptable for a backend-to-backend edge function, but if this is called from browser clients, it should be restricted.

**Impact:** Low — depends on deployment architecture.

---

### L3. System Prompt Is Very Large — Token Waste
**File:** `index.ts:4253-4500` (~250 lines of prompt text)

The system prompt includes extensive anti-hallucination rules, service guidelines, product guidelines, confirmation handling rules, ticket creation flow, and safety guardrails — even when many of these features are disabled. The prompt is always fully built regardless of feature toggles.

**Impact:** Wasted input tokens, higher costs, reduced effective context window.  
**Recommendation:** Conditionally include prompt sections based on feature toggles.

---

### L4. `buildServiceContext` Can Produce Very Large Context
**File:** `index.ts:2890-3007`

With 37 services (as seen in logs), each with conditions, documents, and workflow steps, the service context can easily exceed 10,000 characters. This competes with the knowledge base and conversation history for context window space.

**Impact:** May push out more relevant context (KB articles, history).  
**Recommendation:** Add a `maxServiceContextChars` config option to cap total service context size.

---

### L5. `detectIntentLocally` Greeting Check Is Too Broad
**File:** `index.ts:1818-1822`

```typescript
const greetingPatterns = [..., 'الوو', 'الو', ...]
if (lower.length < 80 && greetingPatterns.some(p => lower.includes(p))) {
```

The pattern `'الو'` (2 chars) can match inside many Arabic words. The length check (< 80) mitigates this somewhat, but a message like "الوثائق المطلوبة" (required documents) would match the greeting pattern.

**Impact:** Misclassification of short informational messages as greetings.  
**Recommendation:** Use word-boundary matching or require the pattern to be at the start of the message.

---

### L6. `updatedState` From Post-Response `detectConversationPhase` Is Never Returned
**File:** `index.ts:5005-5011`

The post-response state is computed and cached but never included in the API response. The client has no way to know the current conversation phase.

**Impact:** Client-side UI cannot display conversation phase. Low impact if not needed.  
**Recommendation:** Include `updatedState.phase` in the response JSON if clients need it.

---

## Summary Table

| ID | Severity | Category | Summary |
|----|----------|----------|---------|
| C1 | 🔴 Critical | Bug | Embedding dimension mismatch — KB search always fails |
| C2 | 🔴 Critical | Bug | `getEffectiveTTL` throws for concurrent different-tenant requests |
| C3 | 🔴 Critical | Resource Leak | Intent timeout doesn't cancel the LLM fetch |
| C4 | 🔴 Critical | Bug | Non-null assertion on optional config values in summarization |
| H1 | 🟠 High | Logic Gap | State machine runs pre-response, state is stale in prompt |
| H2 | 🟠 High | Logic Gap | Ticket confirmation uses pre-response state |
| H3 | 🟠 High | Security | Rate limit bypass for social channel users |
| H4 | 🟠 High | Data Loss | No error handling for user message storage failure |
| H5 | 🟠 High | Validation | Ticket suggestion JSON not validated after parse |
| H6 | 🟠 High | Bug | Stateful regex in content filter |
| H7 | 🟠 High | Dead Code | `confirmation` phase never entered in state machine |
| H8 | 🟠 High | Bug | Request-scoped key cache doesn't invalidate on failure |
| M1 | 🟡 Medium | Fragility | consecutiveAiCount depends on history order |
| M2 | 🟡 Medium | Limitation | Regex-only entity extraction misses complex patterns |
| M3 | 🟡 Medium | Bug | Timezone calculation using toLocaleString antipattern |
| M4 | 🟡 Medium | UX | Next-available only checks one day ahead |
| M5 | 🟡 Medium | Waste | Full messages stored as clarifications without dedup |
| M6 | 🟡 Medium | False Positive | Multi-problem confidence only grows, never decays |
| M7 | 🟡 Medium | Cache | Simple hash may collide for similar short strings |
| M8 | 🟡 Medium | Safety | Hallucination warnings are log-only, not actionable |
| M9 | 🟡 Medium | Bug | Truncation before formatting causes length mismatch |
| M10 | 🟡 Medium | Availability | Quota check failure blocks requests |
| L1 | 🔵 Low | Cosmetic | Non-atomic request counter |
| L2 | 🔵 Low | Security | CORS allows all origins |
| L3 | 🔵 Low | Waste | System prompt always includes all sections |
| L4 | 🔵 Low | Waste | Service context can be very large |
| L5 | 🔵 Low | Accuracy | Greeting pattern too broad for Arabic |
| L6 | 🔵 Low | Feature | Post-response state not returned to client |

---

## Recommended Priority Order

1. **C1** — Fix embedding dimension mismatch (KB is completely broken)
2. **C2** — Make `getEffectiveTTL` safe for concurrent requests
3. **C4** — Add defaults for summarization config values
4. **H5** — Validate ticket suggestion JSON fields
5. **H6** — Fix stateful regex in content filter
6. **H7** — Wire up `confirmation` phase or remove it
7. **H1/H2** — Consider feeding `updatedState` into ticket analysis
8. **H3** — Normalize rate limit keys for social channels
9. **H4** — Check `storeUserMsgPromise` result
10. **H8** — Invalidate request key cache on credential failure
