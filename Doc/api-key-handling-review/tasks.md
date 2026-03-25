# Implementation Plan: API Key Handling System Review

## Overview

This implementation plan covers the complete API key handling system for the AI chat RAG Edge Function. The system implements hierarchical key resolution (tenant keys → global keys → error), rate limiting at multiple levels, automatic failover between providers, key rotation with priority-based selection, and failure handling with cooldown periods.

The implementation follows a bottom-up approach: database schema and RPC functions first, then Edge Function integration, and finally comprehensive testing with both unit tests and property-based tests.

## Tasks

- [x] 1. Database Schema and RPC Functions
  - [x] 1.1 Create or update database tables for API key management
    - Create/update `tenant_ai_credentials` table with all required fields (priority, rate limits, cooldown, vault integration)
    - Create/update `global_ai_credentials` table with same structure as tenant credentials
    - Create/update `global_ai_provider_settings` table for provider configuration
    - Create/update `tenant_ai_limits` table with provider failover configuration
    - Add indexes for performance: (tenant_id, provider, priority), (provider, is_active), (cooldown_until)
    - _Requirements: 1.5, 2.1, 3.6, 9.1, 10.1, 14.2, 16.2_
  - [x] 1.2 Implement get_tenant_api_key RPC function
    - Reset stale counters (daily, hourly, monthly) based on timestamps
    - Filter credentials by: is_active=true, vault_secret_id IS NOT NULL, cooldown_until check, rate limits, model restrictions
    - Order by priority ASC, last_used_at NULLS FIRST for round-robin selection
    - Increment requests_today and requests_this_hour counters
    - Update last_used_at timestamp
    - Decrypt API key from vault using vault_secret_id
    - Return {apiKey, credentialId, useGlobalKeys, reason}
    - _Requirements: 1.6, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 7.1, 7.2, 8.1, 8.2, 9.1, 10.1, 10.2, 10.3, 11.1, 19.1, 19.2, 19.3, 27.1, 27.2, 27.3_
  - [x] 1.3 Implement get_global_api_key RPC function
    - Apply same logic as get_tenant_api_key but query global_ai_credentials table
    - Return {apiKey, credentialId, reason}
    - _Requirements: 1.7, 3.6, 11.2_
  - [x] 1.4 Implement mark_credential_failed RPC function
    - Update tenant_ai_credentials SET cooldown_until, failure_count, last_failed_at
    - Accept credential_id and cooldown_ms parameters
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 11.6_
  - [x] 1.5 Implement mark_global_credential_failed RPC function
    - Update global_ai_credentials with same logic as mark_credential_failed
    - _Requirements: 8.8, 11.7_
  - [x] 1.6 Implement get_global_ai_providers RPC function
    - Query global_ai_provider_settings table
    - Return provider configuration (isEnabled, apiBaseUrl, availableModels, etc.)
    - _Requirements: 2.1, 14.2, 14.4_
  - [x] 1.7 Implement credential management RPC functions
    - Implement upsert_tenant_ai_credential (create/update with vault integration)
    - Implement delete_tenant_ai_credential (remove credential and vault secret)
    - Implement toggle_tenant_ai_credential (change is_active status)
    - Implement similar functions for global credentials
    - _Requirements: 9.5, 9.6, 22.3, 22.4, 23.3, 23.4, 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 25.1, 25.2, 25.3_

- [ ] 2. Checkpoint - Verify database schema and RPC functions
  - Run migration to create/update tables
  - Test RPC functions with sample data
  - Verify vault integration works correctly
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. AI Settings Loader Module
  - [x] 3.1 Implement loadGlobalProviders function
    - Query global_ai_provider_settings via RPC
    - Cache results for 5 minutes
    - Return GlobalProviderConfig array
    - _Requirements: 2.1, 2.5, 2.6, 14.1, 14.2, 14.3, 14.4_
  - [x] 3.2 Implement provider validation helper functions
    - Implement isProviderEnabled(providers, providerName)
    - Implement isModelAvailable(providers, providerName, modelName)
    - Implement getProviderBaseUrl(providers, providerName)
    - _Requirements: 2.2, 2.7, 14.5, 15.1, 15.2, 15.3, 30.1, 30.2, 30.3_
  - [x] 3.3 Implement loadTenantAILimits function
    - Query tenant_ai_limits table
    - Merge tenant overrides with subscription tier defaults
    - Cache results for 1 minute
    - Return TenantAILimits object with use_own_api_keys, primary_ai_provider, fallback configuration
    - _Requirements: 1.5, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7_
  - [x] 3.4 Implement getApiKey function (tenant key resolution)
    - Check use_own_api_keys flag from tenant limits
    - Call get_tenant_api_key RPC if use_own_api_keys=true
    - Handle useGlobalKeys flag in response
    - Return ApiKeyResult with apiKey, credentialId, isGlobal flag
    - _Requirements: 1.1, 1.3, 1.8_
  - [x] 3.5 Implement getGlobalApiKey function
    - Call get_global_api_key RPC
    - Handle null apiKey response with reason
    - Return ApiKeyResult
    - _Requirements: 1.2, 1.7_
  - [x] 3.6 Implement credential failure tracking functions
    - Implement markCredentialFailed(supabase, credentialId, cooldownMs)
    - Implement markGlobalCredentialFailed(supabase, credentialId, cooldownMs)
    - Call appropriate RPC function based on credential type
    - _Requirements: 8.3, 8.7, 11.4, 11.6, 11.7_
  - [x] 3.7 Implement quota checking and usage tracking functions
    - Implement checkQuota(supabase, tenantId) for pre-request validation
    - Implement incrementUsage(supabase, tenantId, options) for post-request tracking
    - Invalidate cache after usage updates
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7_

- [ ] 4. Edge Function Request Handler Integration
  - [x] 4.1 Implement provider failover logic
    - Check if primary provider is enabled globally
    - If primary provider has no keys and fallback_enabled=true, iterate through fallback_provider_order
    - For each fallback provider: check enabled status, check model availability, attempt key resolution
    - Skip disabled providers during failover
    - Log provider failover events
    - _Requirements: 2.2, 2.4, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_
  - [x] 4.2 Integrate key resolution into request handler
    - Load global providers and tenant limits at request start
    - Check quota before processing request
    - Determine provider and model based on configuration
    - Call getApiKey to resolve tenant or global key
    - Handle useGlobalKeys flag and attempt global key resolution
    - Track credentialId for failure reporting
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 1.8, 11.3, 11.4, 11.5_
  - [x] 4.3 Implement AI provider request handling with failure tracking
    - Make API request to AI provider with resolved key
    - On success: call incrementUsage with token count
    - On failure: call markCredentialFailed or markGlobalCredentialFailed
    - Attempt provider failover if enabled
    - Return appropriate error responses
    - _Requirements: 8.3, 8.7, 17.1, 17.6, 21.4, 21.5_
  - [x] 4.4 Implement structured error handling and logging
    - Define ErrorResponse interface: `{ error: { code: string, message: string, details?: object } }`
    - Handle "no keys available" errors with HTTP 503 and code "NO_KEYS_AVAILABLE"
    - Handle quota exceeded errors with HTTP 403 and code "QUOTA_EXCEEDED"
    - Handle vault decryption failures gracefully (skip credential, try next)
    - Log all key resolution failures with structured data (tenantId, provider, model, credentialId, reason)
    - Return appropriate HTTP status codes (503 for no keys, 403 for quota exceeded, 429 for rate limits, 500 for internal errors)
    - Update catch-all error handler (index.ts:4782-4790) to use structured format
    - _Requirements: 1.4, 10.4, 10.5, 10.6, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 36.7_
  - [x] 4.5 Implement request-scoped API key caching
    - Create a RequestKeyCache class/map that lives for the duration of a single HTTP request
    - Cache resolved API keys per provider (keyed by "provider:model") to avoid duplicate DB calls
    - Update all getApiKey() call sites to check request cache first: embedding (line 3487), intent (line 3827), main AI call (line 4247), ticket analysis (lines 4603-4607)
    - Store credentialId alongside apiKey in cache for failure reporting
    - Ensure cache is NOT shared across requests (create per-request, not module-level)
    - _Requirements: 33.1, 33.2, 33.3, 33.4, 33.5_
  - [x] 4.6 Replace all hardcoded API URLs with getProviderBaseUrl
    - Update fetchGeminiWithKeyRotation (index.ts:2304) to accept and use a baseUrl parameter from getProviderBaseUrl
    - Update getTextEmbedding Gemini path (index.ts:588) to use getProviderBaseUrl for URL construction
    - Update getTextEmbedding OpenAI path (index.ts:554) to use getProviderBaseUrl for URL construction
    - Update summarizeConversation tenant key path (index.ts:2019) to use getProviderBaseUrl
    - Update classifyIntent Gemini tenant key path (index.ts:1861) to use getProviderBaseUrl
    - Update main AI call Gemini tenant key path (index.ts:4266) to use getProviderBaseUrl
    - Pass globalProviders (or resolved URLs) as parameters to all affected functions
    - _Requirements: 30.1, 30.2, 30.3, 30.4, 35.1, 35.2, 35.3, 35.4, 35.5, 35.6, 35.7_
  - [x] 4.7 Update callOpenAICompatible to return token usage
    - Change return type from `string | null` to `{ text: string | null, usage?: { prompt_tokens: number, completion_tokens: number, total_tokens: number } }`
    - Extract `data.usage` from OpenAI-compatible response body
    - Update all callers of callOpenAICompatible to destructure the new return type
    - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5_
  - [x] 4.8 Add isProviderEnabled check for embedding calls
    - Pass globalProviders to getTextEmbedding function (or add an isEnabled parameter)
    - Check isProviderEnabled before Gemini embedding path
    - Check isProviderEnabled before OpenAI embedding path
    - Return null immediately if provider is disabled; let caller handle gracefully (skip KB search)
    - _Requirements: 34.1, 34.2, 34.3, 34.4_
  - [x] 4.9 Implement sub-call token usage accumulation
    - Main AI call token usage now tracked via `mainCallTokenUsage` (actual tokens from OpenAI-compatible APIs via Task 4.7)
    - `incrementUsage` now uses actual token count when available, falls back to character-based estimation for Gemini
    - NOTE: Full sub-call accumulation (embedding, intent, summarization, ticket analysis) deferred — Gemini API returns `usageMetadata` in a different format than OpenAI. Parsing it would require updating every raw Gemini `fetch` call. Current implementation tracks the main call accurately for Groq/OpenAI providers.
    - _Requirements: 31.1, 31.5, 31.6 (partial: 31.2, 31.3, 31.4 deferred for Gemini sub-calls)_
  - [x] 4.10 Add isProviderEnabled check for sub-calls (intent, summarization, ticket analysis)
    - classifyIntent: check isProviderEnabled for the chosen provider before LLM call
    - summarizeConversation: check isProviderEnabled for Gemini before summarization
    - analyzeForTicket: already checks (line 3048) — verify consistency with other call sites
    - _Requirements: 2.2, 34.1_
  - [x] 4.11 Make classifyIntent provider-agnostic (support all 4 providers)
    - **Problem:** Currently only has Groq and Gemini code paths. If `primaryAiProvider` is `openai` or `anthropic`, the code silently falls into the Gemini `else` branch. If no Gemini keys are available either, intent classification fails silently and returns `UNKNOWN`.
    - Refactor classifyIntent to use the same `providerOrder` / `fallbackProviderOrder` pattern as the main AI call
    - Add OpenAI path: use `callOpenAICompatible` with the resolved OpenAI key (tenant → global) and `getProviderBaseUrl(globalProviders, 'openai')`
    - Add Anthropic path: use Anthropic Messages API with the resolved Anthropic key (tenant → global) and `getProviderBaseUrl(globalProviders, 'anthropic')`
    - Accept `fallbackProviderOrder` and `fallbackEnabled` in the options parameter so intent classification can fall through to alternative providers when the primary has no keys
    - Use `getCachedApiKey` (request-scoped cache from Task 4.5) to avoid inflating rate-limit counters
    - On provider failure or no keys, iterate to the next provider in the order instead of returning UNKNOWN immediately
    - Preserve the existing heuristic bypass and 5-second timeout behavior
    - _Requirements: 13.1, 13.2, 13.6_
  - [x] 4.12 Make summarizeConversation provider-agnostic (support all 4 providers)
    - **Problem:** Currently Gemini-only. If no Gemini keys are available (tenant or global), summarization silently fails and the system uses unsummarized recent messages, losing conversation context.
    - Refactor summarizeConversation to accept a `providerOrder` (or derive it from `cfg.fallbackProviderOrder`)
    - Add Groq path: use `callOpenAICompatible` with resolved Groq key and `getProviderBaseUrl(globalProviders, 'groq')`
    - Add OpenAI path: use `callOpenAICompatible` with resolved OpenAI key and `getProviderBaseUrl(globalProviders, 'openai')`
    - Add Anthropic path: use Anthropic Messages API with resolved Anthropic key and `getProviderBaseUrl(globalProviders, 'anthropic')`
    - Iterate through providers in order: try primary provider first, on failure/no keys try next
    - Use `getCachedApiKey` for key resolution to avoid inflating rate-limit counters
    - Preserve existing cache behavior (SUMMARY_CACHE) and graceful degradation (return null summary on total failure)
    - _Requirements: 13.1, 13.2, 13.6_
  - [x] 4.13 Make analyzeForTicket provider-agnostic (support all 4 providers)
    - **Problem:** Currently only has Gemini and Groq code paths. The provider loop hardcodes `secondaryProvider = primaryProvider === 'gemini' ? 'groq' : 'gemini'`, so OpenAI/Anthropic primaries silently skip to Gemini. If only OpenAI or Anthropic keys are available, ticket analysis fails.
    - Refactor the provider loop to use `cfg.fallbackProviderOrder` (or a derived order) instead of hardcoded primary/secondary
    - Add OpenAI path: use `callOpenAICompatible` with resolved OpenAI key and `getProviderBaseUrl(globalProviders, 'openai')`
    - Add Anthropic path: use Anthropic Messages API with resolved Anthropic key and `getProviderBaseUrl(globalProviders, 'anthropic')`
    - Use `getCachedApiKey` for key resolution
    - Preserve existing `parseTicketSuggestion` helper and global provider enabled checks
    - _Requirements: 13.1, 13.2, 13.6_
  - [x] 4.14 Extract shared multi-provider sub-call helper
    - **Problem:** Tasks 4.11–4.13 each need the same pattern: iterate providers, resolve key (tenant → global), call the appropriate API format (OpenAI-compatible for Groq/OpenAI, Gemini REST for Gemini, Anthropic Messages API for Anthropic), handle failure and try next.
    - Create a reusable helper function `callWithProviderFallback(options)` that encapsulates this pattern:
      - Accepts: `supabase`, `tenantId`, `providerOrder`, `globalProviders`, `cfg` (for model names, base URLs, temperatures, maxTokens), `prompt` (string or messages array), `getCachedApiKey`, `purpose` (for logging, e.g. 'intent', 'summarization', 'ticket-analysis')
      - Returns: `{ text: string | null, provider: string, usage?: TokenUsage }`
      - Internally: loops through `providerOrder`, skips disabled providers via `isProviderEnabled`, resolves keys via `getCachedApiKey` → `getGlobalApiKey`, calls the provider-specific API, marks failed credentials, returns first successful response
    - Refactor classifyIntent, summarizeConversation, and analyzeForTicket to use this helper
    - This eliminates duplicated key resolution + provider switching code across 4+ call sites
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_
  - [x] 4.15 Review free-tier fallback_enabled default
    - **Problem:** The free tier in `subscription_ai_limits` has `fallback_enabled = false`, meaning free-tier tenants are locked to a single provider (`groq`). If the global Groq key is exhausted, rate-limited, or in cooldown, the entire AI chat is unavailable for all free tenants — even if Gemini, OpenAI, or Anthropic keys are available globally.
    - Evaluate whether `fallback_enabled` should default to `true` for all tiers (including free) so that at least the main AI chat can fail over
    - If cost/abuse control is the concern, consider alternative mitigations: lower `max_retries` for free tier, limit fallback to 1 alternative provider, or add a `max_fallback_attempts` setting
    - If changing the default: update the `INSERT INTO subscription_ai_limits` for the free tier row in migration `20260228_ai_platform_customization_settings.sql`
    - Document the decision and rationale in this file's Notes section
    - _Requirements: 13.1, 13.5_

  - [x] 4.16 Fix `check_ai_quota` stale counter bug (Finding 1 — CRITICAL)
    - **Problem:** `check_ai_quota` reads raw `messages_today`/`messages_this_month`/`tokens_this_month` without resetting stale counters. If a tenant hit their daily limit yesterday, the first request today is rejected because the counter is still at yesterday's value. `increment_ai_usage` (which resets counters) never runs because the request was rejected — creating a permanent deadlock.
    - Add daily counter reset to `check_ai_quota`: `UPDATE tenant_ai_limits SET messages_today = 0, last_daily_reset = now() WHERE tenant_id = p_tenant_id AND last_daily_reset::date < CURRENT_DATE`
    - Add monthly counter reset to `check_ai_quota`: `UPDATE tenant_ai_limits SET messages_this_month = 0, tokens_this_month = 0, last_monthly_reset = now() WHERE tenant_id = p_tenant_id AND date_trunc('month', last_monthly_reset) < date_trunc('month', now())`
    - Place resets BEFORE the usage reads (before line 1779 in migration)
    - _Requirements: 18.2, 18.3, 18.4, 27.1, 27.3_
  - [x] ~~4.17~~ REMOVED — Finding 2 was incorrect; `fetchGeminiWithKeyRotation` already uses `getGlobalApiKey` RPC (index.ts:2506). No action needed.
  - [x] 4.18 Extend request-scoped cache to cover global key calls (Finding 3 — MEDIUM)
    - **Problem:** `getCachedApiKey` only caches tenant key results. For tenants using global keys (`use_own_api_keys = false`, the majority), each sub-call calls `getGlobalApiKey` directly, incrementing `requests_today`/`requests_this_hour` on the global credential each time. A single request with 3 sub-calls consumes 3 rate-limit slots.
    - Expand `getCachedApiKey` to handle the full resolution flow: call `getApiKey` → if `useGlobalKeys = true`, call `getGlobalApiKey` → cache the final result (including global key + credentialId)
    - Always pass `getCachedApiKey` to sub-call functions regardless of `useOwnApiKeys` flag (remove the `cfg?.useOwnApiKeys ?` guard at index.ts:3868, 4766, 3983)
    - Cache key should differentiate tenant vs global: e.g., `tenant:${provider}:${model}` vs `global:${provider}:${model}`
    - _Requirements: 33.1, 33.2, 33.4, 33.5_
  - [x] 4.19 Fix monthly token reset to update `last_reset_at` (Finding 4 — LOW)
    - **Problem:** In both `get_tenant_api_key` and `get_global_api_key`, the monthly token counter reset (`SET tokens_used_this_month = 0`) does not update `last_reset_at`, unlike the daily reset which does.
    - In `get_tenant_api_key` (migration line 2831–2836): change `SET tokens_used_this_month = 0` to `SET tokens_used_this_month = 0, last_reset_at = now()`
    - In `get_global_api_key` (migration line 2925–2930): same change
    - _Requirements: 27.3, 27.5_
  - [x] 4.20 Wire sub-call token usage into `incrementUsage` (Finding 5 — LOW)
    - **Problem:** `callWithProviderFallback` returns `{ text, provider, usage }` with actual token counts for Groq/OpenAI, but callers discard `usage`. Only `mainCallTokenUsage` is passed to `incrementUsage`.
    - Update `classifyIntent` to return `{ ...classification, tokenUsage?: TokenUsage }` when available
    - Update `summarizeConversation` to return `{ summary, tokenUsage?: TokenUsage }` (or add to existing return shape)
    - Update `analyzeForTicket` to return `{ ...result, tokenUsage?: TokenUsage }`
    - In the main handler, accumulate: `let totalSubCallTokens = 0; totalSubCallTokens += intentResult.tokenUsage?.total_tokens ?? 0; ...`
    - Pass to incrementUsage: `tokens: mainCallTokenUsage + totalSubCallTokens`
    - _Requirements: 31.1, 31.2, 31.3, 31.4, 31.5, 31.6_
  - [x] 4.21 Add global key retry loop for OpenAI and Anthropic in main AI call (Finding 7 — MEDIUM)
    - **Problem:** In the main AI call loop, Groq retries up to 3 global keys (`MAX_GROQ_ATTEMPTS = 3`, index.ts:4472–4487). OpenAI and Anthropic only try ONE global key (index.ts:4495–4510 and 4516–4561). If you have multiple global keys for OpenAI/Anthropic and the first one fails, the rest are never tried — the provider is skipped and failover kicks in.
    - Similarly in `callWithProviderFallback`: Groq/OpenAI loop `maxGlobalKeyAttempts` times (index.ts:1914–1926), but Anthropic only tries ONE key (index.ts:1937–1941) with no loop.
    - Add a `MAX_OPENAI_ATTEMPTS` / `MAX_ANTHROPIC_ATTEMPTS` loop (matching Groq's pattern) to the main AI call loop for OpenAI and Anthropic
    - Add a retry loop for Anthropic in `callWithProviderFallback` matching the Groq/OpenAI pattern
    - _Requirements: 3.1, 3.6, 8.8_
  - [x] 4.22 Prevent embedding calls from bypassing request-scoped key cache (Finding 8 — LOW)
    - **Problem:** `getTextEmbedding` calls `getGlobalApiKey(supabase, 'gemini', embeddingModel)` directly at index.ts:639 and `getGlobalApiKey(supabase, 'openai', embeddingModel)` at index.ts:558. These bypass the request-scoped cache. Each embedding call (KB search + smart context scoring) inflates global key counters independently.
    - Option A: Pass `getCachedApiKey` (or a new `getCachedGlobalApiKey`) to `getTextEmbedding` and use it for the global key fallback path
    - Option B: Resolve the global embedding key once in the main handler (alongside the tenant key at index.ts:3618–3631) and pass it as a parameter, avoiding `getGlobalApiKey` calls inside `getTextEmbedding`
    - This is closely related to Task 4.18 and could be addressed together
    - _Requirements: 33.1, 33.5_
  - [x] 4.23 Align quota exceeded HTTP status with spec (Finding 9 — LOW)
    - **Problem:** Requirement 36.3 specifies HTTP 403 for quota exceeded. The implementation (index.ts:3434) returns HTTP 429 with `Retry-After` header and error code `QUOTA_EXCEEDED`.
    - Decide: keep 429 (better UX — tells client to retry) or change to 403 (matches spec). If keeping 429, update Requirement 36.3 in `requirements.md` to match implementation.
    - Note: 429 is arguably more correct semantically (RFC 6585) since quotas are temporary rate limits, not authorization failures. The `Retry-After` header is only meaningful with 429/503.
    - _Requirements: 36.3_
  - [x] 4.24 Fix `upsert_tenant_ai_limits` COALESCE pattern to allow clearing overrides (Finding 10 — MEDIUM)
    - **Problem:** The `ON CONFLICT DO UPDATE` in `upsert_tenant_ai_limits` (migration line 2015–2133) uses `COALESCE(EXCLUDED.value, tenant_ai_limits.value)` for every override field. This means once an override is set, it can **never be cleared back to NULL** (to revert to tier default). Sending `{"messagesPerDay": null}` in `p_settings` results in COALESCE keeping the old value.
    - Example: admin sets `messages_per_day_override = 500`, later wants to revert to tier default → sends null → COALESCE preserves 500.
    - Fix: Change pattern to `CASE WHEN p_settings ? 'messagesPerDay' THEN (p_settings->>'messagesPerDay')::integer ELSE tenant_ai_limits.messages_per_day_override END` — this distinguishes between "field not in request" (preserve) vs "field explicitly set to null" (clear).
    - Alternatively, add a separate `clear_tenant_ai_limit_override(tenant_id, field_name)` RPC.
    - _Requirements: 16.3_
  - [x] 4.25 Prevent outer catch from marking credentials failed for non-key errors (Finding 11 — LOW)
    - **Problem:** The main AI call loop's outer `catch` block (index.ts:4574–4580) marks the tenant credential as failed with a 5-minute cooldown for ANY exception — including network timeouts, DNS failures, JSON parse errors, and other transient infrastructure issues unrelated to the API key itself.
    - This causes valid credentials to be temporarily disabled (5-minute cooldown) due to infrastructure blips, reducing availability.
    - Fix: Only mark credential failed for API-key-specific errors (401, 403, invalid_api_key). Move the `markCredentialFailed` call inside the provider-specific blocks where the error type is known (e.g., only after checking `response.status`), not in the outer catch-all.
    - The Groq path (index.ts:4484–4486) already does this correctly — it only marks failed after checking `result.text` is null. The Gemini path (index.ts:4427–4429) also correctly checks `geminiResp.status`. The issue is the outer catch at 4574–4580 which is a blanket fallback.
    - _Requirements: 8.3, 8.4_
  - [x] 4.26 Add authorization checks to SECURITY DEFINER RPCs (Finding 12 — HIGH)
    - **Problem:** All credential management and admin RPCs have SECURITY DEFINER + GRANT EXECUTE to `authenticated` but NO `auth.uid()` or role checks. Any authenticated user can manage any tenant's credentials, modify global settings, or delete platform API keys.
    - For tenant-scoped RPCs (`upsert_tenant_ai_credential`, `delete_tenant_ai_credential`, `toggle_tenant_ai_credential`, `get_tenant_ai_credentials`, `upsert_tenant_ai_limits`): add a check that `auth.uid()` belongs to the tenant (e.g., `EXISTS (SELECT 1 FROM tenants WHERE id = p_tenant_id AND owner_id = auth.uid())` or via a membership/permissions table)
    - For global admin RPCs (`update_subscription_tier`, `update_global_ai_provider`, `upsert_global_ai_credential`, `delete_global_ai_credential`, `get_ai_usage_dashboard_stats`, `get_ai_usage_warnings`, `get_ai_tenant_usage_list`): add a system admin role check (e.g., `EXISTS (SELECT 1 FROM system_users WHERE user_id = auth.uid() AND role = 'admin')`)
    - For Edge Function-only RPCs (`get_tenant_api_key`, `get_global_api_key`, `mark_credential_failed`, `mark_global_credential_failed`, `increment_ai_usage`, `check_ai_quota`): consider restricting GRANT EXECUTE to `service_role` only, since these are only called by the Edge Function which uses `SUPABASE_SERVICE_ROLE_KEY`
    - _Requirements: 24.2, 25.2, Non-functional "Security"_
  - [x] 4.27 Mark Groq/OpenAI tenant key failures as failed in main AI call loop (Finding 13 — MEDIUM)
    - **Problem:** When a tenant's Groq or OpenAI key fails in the main AI call, `callOpenAICompatible` returns `{ text: null }` but `markCredentialFailed` is never called. The bad key is retried on every request without cooldown.
    - Groq path (index.ts:4462–4469): after `response = groqResult.text`, add `if (!response && tenantCredentialId) markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000).catch(() => {})`
    - OpenAI path (index.ts:4500–4510): add the same check for tenant key (currently only marks global key failures)
    - Match the pattern already used by Gemini path (index.ts:4423–4430) and `callWithProviderFallback` (index.ts:1910)
    - _Requirements: 8.3, 8.6, 11.6_
  - [x] 4.28 Extract token usage for Anthropic and Gemini in main AI call loop (Finding 14 — MEDIUM)
    - **Problem:** Only Groq (4469) and OpenAI (4507) set `mainCallTokenUsage` from actual API response data. Anthropic and Gemini leave it at 0, triggering the fallback character-based estimate.
    - Anthropic path (after index.ts:4551): extract `data.usage?.input_tokens + data.usage?.output_tokens` and set `mainCallTokenUsage`
    - Gemini tenant key path (after index.ts:4417): extract `data.usageMetadata?.totalTokenCount` (or `promptTokenCount + candidatesTokenCount`) and set `mainCallTokenUsage`
    - Gemini global key path (after index.ts:4452): same extraction from `fetchGeminiWithKeyRotation` response data
    - Enterprise tier defaults to Gemini, so this affects the highest-usage tenants most
    - _Requirements: 31.1, 31.6, 32.1_
  - [x] 4.29 Add Anthropic message role deduplication in main AI call loop (Finding 16 — LOW)
    - **Problem:** Anthropic Messages API requires strict user/assistant role alternation. The main loop maps `conversationHistory` directly without deduplication (index.ts:4528–4534). Consecutive same-role messages cause HTTP 400.
    - Add a pre-processing step before the `fetch` call: merge consecutive same-role messages by concatenating content with `\n`
    - Example: `[{role:'user', content:'A'}, {role:'user', content:'B'}]` → `[{role:'user', content:'A\nB'}]`
    - The `callWithProviderFallback` Anthropic path avoids this by sending single-message payloads
    - _Requirements: 13.6_
  - [x] 4.30 Pass `keyCooldownMs` to `markCredentialFailed` in `callWithProviderFallback` (Finding 17 — MEDIUM)
    - **Problem:** All `markCredentialFailed` calls inside `callWithProviderFallback` (index.ts:1862, 1866, 1910) use the default 300000ms cooldown. The tenant's configured `keyCooldownMs` (e.g., enterprise 120000ms) is never passed. Only the main AI call loop passes `cfg?.keyCooldownMs`.
    - Add a `keyCooldownMs` parameter to `SubCallOptions` interface
    - Pass it through to all `markCredentialFailed` and `markGlobalCredentialFailed` calls inside `callWithProviderFallback`
    - Update callers (`classifyIntent`, `summarizeConversation`, `analyzeForTicket`) to pass `cfg?.keyCooldownMs`
    - Also update `fetchGeminiWithKeyRotation` (index.ts:2522, 2529, 2536) which has the same issue for global keys
    - _Requirements: 8.4, 8.7_
  - [x] 4.31 Fix `'embedding'` provider value being unreachable in TypeScript (Finding 18 — MEDIUM)
    - **Problem:** The DB schema allows `provider = 'embedding'` in `tenant_ai_credentials`, `global_ai_credentials`, and `global_ai_provider_settings` (seeded at migration line 445–448). But TypeScript always looks up embedding keys by the underlying provider name ('gemini' or 'openai'), never 'embedding'. If a tenant/admin stores a key with `provider = 'embedding'`, it's unreachable.
    - At index.ts:3620–3622: `getCachedApiKey(embProvider, cfg!.embeddingModel)` where `embProvider` is 'gemini' or 'openai'
    - At index.ts:639: `getGlobalApiKey(supabase, 'gemini', embeddingModel)` — never 'embedding'
    - At index.ts:558: `getGlobalApiKey(supabase, 'openai', embeddingModel)` — never 'embedding'
    - Decision needed: either (A) remove `'embedding'` from DB CHECK constraints and delete the seeded row (simplify), or (B) update TypeScript to look up `provider = 'embedding'` first, then fall back to the underlying provider name
    - Option A is simpler and avoids confusion. Embedding keys would be stored under their actual provider ('gemini' or 'openai').
    - _Requirements: 7.1, 10.1_
  - [x] 4.32 Fix session message limit error to use structured error format (Finding 19 — LOW)
    - **Problem:** Index.ts:3774–3781 returns `{ error: '...', limit: ..., used: ... }` (plain object) instead of `buildErrorResponse('RATE_LIMITED', ...)` (structured `{ error: { code, message, details } }` format).
    - Replace with: `JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Session message limit reached. Please start a new conversation.', { limit: cfg.maxMessagesPerSession, used: sessionMsgCount }))`
    - _Requirements: 36.1, 36.5_
  - [x] 4.33 Pass `keyCooldownMs` to `fetchGeminiWithKeyRotation` for global key failures (Finding 20 — LOW)
    - **Problem:** `fetchGeminiWithKeyRotation` (index.ts:2522, 2529, 2536) calls `markGlobalCredentialFailed(supabase, credentialId)` without a cooldown value. Always uses the SQL default (300000ms). The function doesn't accept a `cooldownMs` parameter.
    - Add `cooldownMs?: number` to the function signature
    - Pass it to `markGlobalCredentialFailed` calls
    - Callers in the main loop should pass `cfg?.keyCooldownMs`
    - Note: overlaps with Task 4.30 — can be addressed together
    - _Requirements: 8.4, 8.7_
  - [x] 4.34 Add early return when `aiConfig` is null (Finding 21 — MEDIUM)
    - **Problem:** If `loadAIConfig` returns null (non-existent `tenant_id`, missing subscription tier), `cfg = aiConfig?.limits` is `undefined`. The code continues past pre-flight checks (which are gated by `if (aiConfig)`) and crashes at `cfg!.maxHistoryMessages` (index.ts:3807) or `getEffectiveTTL(tenantId)` (which throws because `storeTenantTTLs` was never called). The crash is an unhandled TypeError/Error that gets caught by the outer try/catch (index.ts:4922) and returns a generic `INTERNAL_ERROR` 500 instead of a clean "tenant not found" error.
    - Add an early return after the config loading block (after index.ts:3384): `if (!aiConfig) { return new Response(JSON.stringify(buildErrorResponse('CONFIG_UNAVAILABLE', 'AI configuration not found for this tenant')), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }) }`
    - This also protects against all the `cfg!` non-null assertions downstream (lines 3807, 3811, 3818, 3845, etc.)
    - _Requirements: 12.2, 36.1_
  - [x] 4.35 Extend Finding 13 (Task 4.27) to include Anthropic tenant key failure (Finding 22)
    - **Problem:** Task 4.27 covers Groq/OpenAI tenant key failure not being marked. The same bug exists for Anthropic. In the Anthropic path (index.ts:4512–4562), `anthropicCredentialId` is only set when using a GLOBAL key (line 4518–4519). When a TENANT key fails (non-OK response at line 4553, or exception at line 4556–4560), `anthropicCredentialId` is `undefined`, so neither `markCredentialFailed` nor `markGlobalCredentialFailed` is called.
    - Unlike Groq/OpenAI, the Anthropic path has its own inner try/catch (line 4527–4561), so the outer catch (4574–4580) is NOT reached for Anthropic API errors — meaning even the blanket fallback from Finding 11 doesn't apply here.
    - Fix: After the Anthropic `else if (anthropicCredentialId)` at line 4553, add an `else if (tenantCredentialId)` branch to call `markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000)`. Same in the catch block at line 4556.
    - _Requirements: 8.3, 8.6, 11.6_
  - [x] 4.36 Call `isModelAvailable` before key selection in main AI call and sub-calls (Finding 23 — MEDIUM)
    - **Problem:** `isModelAvailable` is defined and exported in `ai-settings-loader.ts` (line 418–421) but is **never imported or used** in `index.ts`. Requirement 15 says "THE Edge_Function SHALL call isModelAvailable function before key selection." If an admin configures `available_models = ['gemini-2.0-flash']` for Gemini but a tenant's `geminiModel` is `'gemini-2.5-flash'`, the system will try to use it — getting a 404/400 from the API.
    - Import `isModelAvailable` in index.ts (add to import list at line 15)
    - Before the main AI call provider loop (after index.ts:4376), filter `activeProviderOrder` to exclude providers where `!isModelAvailable(globalProviders, provider, model)`
    - In `callWithProviderFallback` (after index.ts:1818), skip providers where `!isModelAvailable(globalProviders, providerName, model)`
    - Log when a provider is skipped due to model unavailability
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6_
  - [x] 4.37 Implement per-credential `tokens_used_this_month` increment (Finding 24 — MEDIUM)
    - **Problem:** Both `tenant_ai_credentials` and `global_ai_credentials` have a `tokens_used_this_month` column, and `get_tenant_api_key`/`get_global_api_key` check it against `monthly_token_limit` during key selection. But **nothing ever increments this counter**. `incrementUsage` only updates `tenant_ai_limits.tokens_this_month` (per-tenant aggregate). The per-credential `monthly_token_limit` is effectively dead — the counter is always 0.
    - Option A: Create an `increment_credential_token_usage(p_credential_id UUID, p_tokens INTEGER, p_is_global BOOLEAN)` RPC that updates `tokens_used_this_month += p_tokens` on the appropriate table
    - Option B: Extend `increment_ai_usage` to accept `p_credential_id` and `p_is_global` parameters and update the credential counter alongside the tenant counter
    - In the Edge Function, call the new function after the main AI call with `mainCallTokenUsage` and the `credentialId`/`isGlobal` from key resolution
    - _Requirements: 6.1, 6.5, 6.8_

- [ ] 5. Checkpoint - Verify Edge Function integration
  - Test complete request flow with tenant keys
  - Test fallback to global keys
  - Test provider failover
  - Test error handling for exhausted keys
  - Ensure all tests pass, ask the user if questions arise.

- [ ]\* 6. Property-Based Tests for Correctness Properties
  - [ ]\* 6.1 Write property test for hierarchical key resolution - tenant keys first
    - **Property 1: Hierarchical Key Resolution - Tenant Keys First**
    - **Validates: Requirements 1.1**
    - Generate random tenants with use_own_api_keys=true and available credentials
    - Verify key resolution returns tenant credential, not global
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.2 Write property test for hierarchical key resolution - global keys when configured
    - **Property 2: Hierarchical Key Resolution - Global Keys When Configured**
    - **Validates: Requirements 1.2**
    - Generate random tenants with use_own_api_keys=false
    - Verify key resolution attempts global credentials
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.3 Write property test for hierarchical key resolution - fallback to global
    - **Property 3: Hierarchical Key Resolution - Fallback to Global**
    - **Validates: Requirements 1.3**
    - Generate tenants with use_own_api_keys=true but no available tenant credentials
    - Verify key resolution falls back to global credentials
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.4 Write property test for error when all keys exhausted
    - **Property 4: Error When All Keys Exhausted**
    - **Validates: Requirements 1.4, 12.2**
    - Generate scenarios with no available credentials (all filtered out)
    - Verify key resolution returns error with reason
    - _Requirements: 26.6, 26.7, 29.5, 29.6_
  - [ ]\* 6.5 Write property test for disabled providers are skipped
    - **Property 5: Disabled Providers Are Skipped**
    - **Validates: Requirements 2.2**
    - Generate providers with is_enabled=false
    - Verify key resolution does not return credentials for disabled providers
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.6 Write property test for priority-based selection
    - **Property 6: Priority-Based Selection**
    - **Validates: Requirements 3.1**
    - Generate random credential sets with different priorities
    - Verify key resolution selects credential with lowest priority value
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.7 Write property test for tie-breaking by last used timestamp
    - **Property 7: Tie-Breaking by Last Used Timestamp**
    - **Validates: Requirements 3.2, 3.3**
    - Generate credentials with same priority but different last_used_at values
    - Verify key resolution selects oldest last_used_at (NULL prioritized first)
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.8 Write property test for rate limit enforcement
    - **Property 8: Rate Limit Enforcement**
    - **Validates: Requirements 4.1, 5.1, 6.1**
    - Generate credentials with various rate limits and usage counters
    - Verify credentials at/over limit are excluded from selection
    - _Requirements: 26.2, 26.5, 26.6_
  - [ ]\* 6.9 Write property test for unlimited credentials never rate limited
    - **Property 9: Unlimited Credentials Never Rate Limited**
    - **Validates: Requirements 4.2, 5.2, 6.2**
    - Generate credentials with NULL rate limits and high usage counters
    - Verify these credentials are never excluded due to rate limiting
    - _Requirements: 26.2, 26.5_
  - [ ]\* 6.10 Write property test for model restriction enforcement
    - **Property 10: Model Restriction Enforcement**
    - **Validates: Requirements 7.1**
    - Generate credentials with allowed_models arrays
    - Verify credentials are excluded when requested model not in allowed_models
    - _Requirements: 26.4, 26.5_
  - [ ]\* 6.11 Write property test for unrestricted models
    - **Property 11: Unrestricted Models**
    - **Validates: Requirements 7.2**
    - Generate credentials with allowed_models=NULL
    - Verify these credentials are not excluded based on model restrictions
    - _Requirements: 26.4, 26.5_
  - [ ]\* 6.12 Write property test for cooldown period exclusion
    - **Property 12: Cooldown Period Exclusion**
    - **Validates: Requirements 8.1**
    - Generate credentials with cooldown_until set to future timestamps
    - Verify these credentials are excluded from selection
    - _Requirements: 26.3, 26.5_
  - [ ]\* 6.13 Write property test for active status filtering
    - **Property 13: Active Status Filtering**
    - **Validates: Requirements 9.1**
    - Generate credentials with is_active=false
    - Verify these credentials are excluded from selection
    - _Requirements: 26.6, 26.5_
  - [ ]\* 6.14 Write property test for vault secret requirement
    - **Property 14: Vault Secret Requirement**
    - **Validates: Requirements 10.1**
    - Generate credentials with vault_secret_id=NULL
    - Verify these credentials are excluded from selection
    - _Requirements: 26.6, 26.5, 29.3_
  - [ ]\* 6.15 Write property test for provider failover activation
    - **Property 15: Provider Failover Activation**
    - **Validates: Requirements 13.1**
    - Generate tenants with fallback_enabled=true and exhausted primary provider
    - Verify system attempts fallback providers in order
    - _Requirements: 26.1, 26.5_
  - [ ]\* 6.16 Write property test for counter reset idempotence (daily)
    - **Property 16: Counter Reset Idempotence (Daily)**
    - **Validates: Requirements 27.1, 27.5**
    - Generate credentials with stale daily counters
    - Reset counters multiple times, verify idempotent behavior
    - _Requirements: 27.6_
  - [ ]\* 6.17 Write property test for counter reset idempotence (hourly)
    - **Property 17: Counter Reset Idempotence (Hourly)**
    - **Validates: Requirements 27.2, 27.5**
    - Generate credentials with stale hourly counters
    - Reset counters multiple times, verify idempotent behavior
    - _Requirements: 27.6_
  - [ ]\* 6.18 Write property test for counter reset idempotence (monthly)
    - **Property 18: Counter Reset Idempotence (Monthly)**
    - **Validates: Requirements 27.3, 27.5**
    - Generate credentials with stale monthly counters
    - Reset counters multiple times, verify idempotent behavior
    - _Requirements: 27.6_
  - [ ]\* 6.19 Write property test for usage counters never exceed limits (metamorphic)
    - **Property 19: Usage Counters Never Exceed Limits**
    - **Validates: Requirements 28.1, 28.2, 28.3**
    - Generate random sequences of operations (selections, increments, resets)
    - Verify usage counters never exceed their respective limits
    - _Requirements: 28.1, 28.2, 28.3, 28.4_
  - [ ]\* 6.20 Write property test for available credentials subset (metamorphic)
    - **Property 20: Available Credentials Subset**
    - **Validates: Requirements 28.6**
    - Generate random credential sets and query parameters
    - Verify len(available_credentials) <= len(total_credentials)
    - _Requirements: 28.6_

- [ ]\* 7. Unit Tests for Specific Scenarios
  - [ ]\* 7.1 Write unit tests for key resolution scenarios
    - Test tenant with own keys (use_own_api_keys=true)
    - Test tenant using global keys (use_own_api_keys=false)
    - Test fallback from tenant to global keys
    - Test no keys available error
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [ ]\* 7.2 Write unit tests for rate limiting
    - Test daily limit reached
    - Test hourly limit reached
    - Test monthly token limit reached
    - Test unlimited credentials (NULL limits)
    - _Requirements: 4.1, 4.2, 5.1, 5.2, 6.1, 6.2_
  - [ ]\* 7.3 Write unit tests for filtering logic
    - Test inactive credentials excluded
    - Test cooled-down credentials excluded
    - Test credentials without vault secrets excluded
    - Test model restrictions enforced
    - _Requirements: 7.1, 7.2, 8.1, 8.2, 9.1, 10.1_
  - [ ]\* 7.4 Write unit tests for priority and rotation
    - Test lowest priority selected
    - Test tie-breaking by last_used_at
    - Test NULL last_used_at prioritized
    - _Requirements: 3.1, 3.2, 3.3_
  - [ ]\* 7.5 Write unit tests for counter resets
    - Test daily reset when date changes
    - Test hourly reset when hour changes
    - Test monthly reset when month changes
    - _Requirements: 4.3, 5.3, 6.3_
  - [ ]\* 7.6 Write unit tests for error conditions
    - Test non-existent tenant
    - Test invalid provider name
    - Test vault decryption failure
    - Test all credentials in cooldown
    - _Requirements: 29.1, 29.2, 29.3, 29.4, 29.5_
  - [ ]\* 7.7 Write unit tests for provider failover
    - Test primary provider exhausted, fallback succeeds
    - Test all providers exhausted
    - Test disabled providers skipped during failover
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_
  - [ ]\* 7.8 Write unit tests for usage tracking
    - Test incrementUsage updates counters correctly
    - Test checkQuota validates limits correctly
    - Test quota exceeded returns error
    - _Requirements: 17.1, 17.2, 17.3, 18.1, 18.2, 18.3, 18.4_

- [ ]\* 8. Integration Tests
  - [ ]\* 8.1 Write integration test for complete request flow
    - Test end-to-end flow from request to AI provider response
    - Verify key resolution, API call, usage tracking
    - _Requirements: 1.1, 17.1, 17.6_
  - [ ]\* 8.2 Write integration test for provider failover
    - Test failover triggered on provider failure
    - Verify cooldown set on failed credential
    - Verify fallback provider used successfully
    - _Requirements: 8.3, 13.1, 13.6_
  - [ ]\* 8.3 Write integration test for quota enforcement
    - Test request rejected when quota exceeded
    - Verify error message includes quota information
    - _Requirements: 18.4, 18.5, 18.6_
  - [ ]\* 8.4 Write integration test for concurrent requests
    - Test multiple concurrent requests from same tenant
    - Verify no race conditions in counter updates
    - Verify rate limits enforced correctly under load
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5_

- [ ] 9. Final Checkpoint - Comprehensive Testing
  - Run all unit tests and verify they pass
  - Run all property-based tests with 100+ iterations
  - Run integration tests
  - Verify performance requirements (key resolution < 100ms)
  - Verify cache hit rates meet targets
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property-based tests use fast-check library with minimum 100 iterations
- Database schema changes require migration file creation
- Edge Function changes require deployment to test environment
- All API keys must be stored encrypted in Supabase Vault
- Comprehensive logging required for all key resolution failures
- Cache invalidation strategy ensures configuration changes take effect quickly

### Provider-Agnostic Gap Analysis (Tasks 4.11–4.15)

A full review of the codebase revealed that while the **main AI chat call** correctly supports all 4 providers (Groq, Gemini, OpenAI, Anthropic) with a configurable fallback chain, several sub-call functions are hardcoded to specific providers:

| Feature               | Current Providers               | Gap                                                 |
| --------------------- | ------------------------------- | --------------------------------------------------- |
| Main AI Chat          | Groq, Gemini, OpenAI, Anthropic | None (fully provider-agnostic)                      |
| Intent Classification | Groq, Gemini only               | Missing OpenAI, Anthropic paths                     |
| Summarization         | Gemini only                     | Missing Groq, OpenAI, Anthropic paths               |
| Ticket Analysis       | Gemini, Groq only               | Missing OpenAI, Anthropic paths                     |
| Embedding             | Gemini, OpenAI only             | Correct — only these providers offer embedding APIs |

**Impact scenarios:**

- _Only Groq key available globally_ → Summarization fails, embedding fails
- _Only OpenAI key available globally_ → Intent/summarization/ticket analysis fail, embedding works
- _Only Anthropic key available globally_ → All sub-features fail, only main chat works
- _Only Gemini key available globally_ → Everything works (Gemini paths exist everywhere)

Tasks 4.11–4.13 add the missing provider paths. Task 4.14 extracts a shared helper to avoid code duplication. Task 4.15 addresses the free-tier single-provider lock-in risk.

**Embedding is intentionally excluded** from this effort — embedding requires vector-specific APIs that only Gemini and OpenAI provide. Groq and Anthropic do not offer embedding endpoints.

### Consistency & Gaps Audit (Post-Implementation Review)

A full cross-reference of the migration SQL, `ai-settings-loader.ts`, `index.ts`, and the spec documents surfaced the following findings:

#### Finding 1 — CRITICAL: `check_ai_quota` does not reset stale counters

**Affected:** `check_ai_quota` RPC (migration line 1740–1823), Requirement 18, Requirement 27.

**Problem:** `check_ai_quota` reads raw `messages_today` / `messages_this_month` / `tokens_this_month` from `tenant_ai_limits` via `get_tenant_ai_limits`. It does **not** reset daily/monthly counters before comparing against limits. Counter resets only happen inside `increment_ai_usage` — but that function only runs _after_ a request passes the quota check.

**Impact:** If a tenant hits their daily limit (e.g., `messages_today = 100`, `daily_limit = 100`) on Day 1, then on Day 2 the counter is still 100. `check_ai_quota` sees `100 >= 100` → rejects. `increment_ai_usage` never runs → counter never resets → **tenant is permanently blocked** until an admin manually resets or the monthly reset in `increment_ai_usage` eventually fires via a different code path.

**Fix:** Add daily/monthly counter resets to `check_ai_quota` (same pattern as `increment_ai_usage` lines 1858–1868), or create a dedicated `reset_stale_counters` SQL function called by both `check_ai_quota` and `increment_ai_usage`.

#### Finding 2 — CORRECTED: Gemini global keys DO use `get_global_api_key` RPC

**Status:** Initially reported as Gemini bypassing the DB. **On deeper inspection, `fetchGeminiWithKeyRotation` (index.ts:2505–2506) DOES call `getGlobalApiKey(supabase, 'gemini', model)`** — it uses the DB-driven `global_ai_credentials` table, not environment variables. Both `callWithProviderFallback` (Gemini path) and the main AI call loop correctly go through the RPC. Gemini global keys ARE tracked, rate-limited, and have failure reporting via `markGlobalCredentialFailed` (index.ts:2522, 2529, 2536).

**No action required.**

#### Finding 3 — MEDIUM: Request-scoped cache doesn't cover global key calls

**Affected:** `getCachedApiKey` (index.ts:3522–3530), `callWithProviderFallback` (index.ts:1914–1926), Requirement 33.

**Problem:** `getCachedApiKey` caches tenant key results only (calls `getApiKey` → `get_tenant_api_key` RPC). For tenants with `use_own_api_keys = false` (the majority), `getCachedApiKey` is not even passed to sub-call functions (see index.ts:3868, 4766: `getCachedApiKey: cfg?.useOwnApiKeys ? getCachedApiKey : undefined`). For these tenants, each sub-call in `callWithProviderFallback` calls `getGlobalApiKey` directly, incrementing `requests_today`/`requests_this_hour` on the global credential every time.

**Impact:** A single request with 3 sub-calls (intent + summarization + ticket analysis) consumes 3 rate-limit slots on the global key, even though it's one logical request. Requirement 33.5 says this "SHALL be reduced to at most 1 call per provider per request" — currently only achieved for tenant keys, not global keys.

**Fix:** Extend the request-scoped cache to also cache `getGlobalApiKey` results. Add a `getCachedGlobalApiKey` wrapper or expand `getCachedApiKey` to handle the `useGlobalKeys = true` → `getGlobalApiKey` fallback internally, caching the global result too.

#### Finding 4 — LOW: Monthly token reset doesn't update `last_reset_at`

**Affected:** `get_tenant_api_key` (migration line 2831–2836), `get_global_api_key` (migration line 2925–2930), Requirement 27.5.

**Problem:** Both RPC functions reset `tokens_used_this_month = 0` when the month changes, but do NOT update `last_reset_at` in the same statement. Compare with daily resets which DO update `last_reset_at = now()`.

**Impact:** Functionally benign because the `AND tokens_used_this_month > 0` guard makes it idempotent — the reset won't fire twice. But it violates Requirement 27.5 ("THE RPC_Function SHALL update last_reset_at timestamp when resetting counters") and creates inconsistency between daily and monthly reset behavior.

**Fix:** Add `last_reset_at = now()` to the monthly token reset UPDATE in both `get_tenant_api_key` and `get_global_api_key`.

#### Finding 5 — LOW: Sub-call token usage from `callWithProviderFallback` is discarded

**Affected:** `callWithProviderFallback` return value, `classifyIntent`, `summarizeConversation`, `analyzeForTicket`, Requirement 31.

**Problem:** `callWithProviderFallback` returns `{ text, provider, usage }` where `usage` contains actual token counts from OpenAI-compatible APIs. But callers (`classifyIntent`, `summarizeConversation`, `analyzeForTicket`) do not extract or propagate `usage`. The main handler's `incrementUsage` call (index.ts:4843) only uses `mainCallTokenUsage` — tokens from sub-calls are never accumulated.

**Impact:** Token tracking under-reports actual usage. For Groq/OpenAI sub-calls, accurate token data IS available but thrown away. Task 4.9 documents this as "deferred for Gemini sub-calls" but doesn't note that the infrastructure for Groq/OpenAI sub-calls is already in place and just needs wiring.

**Fix:** Have `classifyIntent`, `summarizeConversation`, and `analyzeForTicket` return `usage` alongside their current return values. Accumulate into a `totalSubCallTokens` counter in the main handler. Pass to `incrementUsage` as `tokens: mainCallTokenUsage + totalSubCallTokens`.

#### Finding 6 — INFO: Credential selection + counter increment are not atomic

**Affected:** `get_tenant_api_key` (migration line 2840–2862), `get_global_api_key` (migration line 2932–2954), Requirement 20.3.

**Problem:** Credential selection (SELECT with rate-limit WHERE clauses) and counter increment (separate UPDATE) are two statements, not an atomic UPDATE...RETURNING. Under PostgreSQL READ COMMITTED isolation, two concurrent requests can both SELECT the same credential when 1 slot remains, then both UPDATE — resulting in the counter exceeding the limit by 1.

**Impact:** Minor. Under typical load, at most 1–2 extra requests per burst. The design doc (Req 20.3) mentions "atomic UPDATE + RETURNING semantics" but the implementation uses SELECT-then-UPDATE. Acceptable trade-off for simplicity, but noted for awareness.

**No action required** — document as known limitation.

#### Finding 7 — MEDIUM: OpenAI and Anthropic global key paths only try ONE key (no rotation)

**Affected:** Main AI call loop (index.ts:4489–4561), `callWithProviderFallback` Anthropic path (index.ts:1928–1981), Requirements 3.1, 3.6.

**Problem:** In the main AI call loop, provider key rotation is inconsistent:

- **Groq:** loops up to 3 keys (`MAX_GROQ_ATTEMPTS = 3`, index.ts:4472–4487) ✓
- **OpenAI:** calls `getGlobalApiKey` ONCE (index.ts:4495–4498), if it fails → provider skipped ✗
- **Anthropic:** calls `getGlobalApiKey` ONCE (index.ts:4516–4520), if it fails → provider skipped ✗

Similarly in `callWithProviderFallback`:

- **Groq/OpenAI:** loop `maxGlobalKeyAttempts` times (index.ts:1914–1926) ✓
- **Anthropic:** single `getGlobalApiKey` call (index.ts:1937–1941), no loop ✗

**Impact:** If you have 3 global OpenAI keys and the first one is rate-limited or in cooldown, the other 2 are never tried. Instead, the system skips to the next provider in the fallback chain. This defeats the purpose of having multiple global keys per provider.

**Fix:** Add retry loops for OpenAI and Anthropic matching Groq's pattern.

#### Finding 8 — LOW: Embedding calls `getGlobalApiKey` directly, bypassing request-scoped cache

**Affected:** `getTextEmbedding` (index.ts:558, 639), Requirement 33.

**Problem:** `getTextEmbedding` calls `getGlobalApiKey(supabase, 'gemini', embeddingModel)` at index.ts:639 and `getGlobalApiKey(supabase, 'openai', embeddingModel)` at index.ts:558. These calls are NOT routed through the request-scoped `getCachedApiKey`. If smart context scoring (`scoreMessagesByRelevance`) also calls embedding, multiple global key slots are consumed per request for embedding alone.

**Fix:** Resolve the global embedding key once in the main handler and pass it as a parameter, or route through a cached wrapper. Related to Task 4.18.

#### Finding 9 — LOW: Quota exceeded returns HTTP 429 instead of spec'd HTTP 403

**Affected:** index.ts:3426–3442, Requirement 36.3.

**Problem:** Requirement 36.3 says "THE Edge_Function SHALL return HTTP 403 when tenant quota is exceeded." The implementation returns HTTP 429 with `Retry-After` header. The error code `QUOTA_EXCEEDED` matches Requirement 36.5.

**Impact:** Spec/implementation mismatch. HTTP 429 is arguably more correct semantically (temporary rate limit vs permanent authorization failure), but violates the spec.

**Fix:** Either update the implementation to 403 or update the spec to 429. Recommend updating the spec since 429 with `Retry-After` is better UX.

#### Finding 10 — MEDIUM: `upsert_tenant_ai_limits` COALESCE prevents clearing overrides to NULL

**Affected:** `upsert_tenant_ai_limits` RPC (migration line 2015–2133), Requirement 16.3.

**Problem:** The `ON CONFLICT DO UPDATE` clause uses `COALESCE(EXCLUDED.value, tenant_ai_limits.value)` for all override fields. COALESCE returns the first non-NULL argument, so sending `null` for a field preserves the old override instead of clearing it. Once an admin sets `messages_per_day_override = 500`, there is no way to revert it to NULL (tier default) through this RPC.

**Impact:** Admins cannot revert tenant overrides to tier defaults via the API. The only fix is a direct SQL UPDATE, which defeats the purpose of the RPC abstraction.

**Fix:** Replace COALESCE with `CASE WHEN p_settings ? 'fieldName' THEN (p_settings->>'fieldName')::type ELSE tenant_ai_limits.field END` to distinguish "field absent" (preserve) from "field explicitly null" (clear).

#### Finding 11 — LOW: Outer catch marks credentials failed for any error, not just key errors

**Affected:** Main AI call loop outer catch (index.ts:4574–4580), Requirements 8.3, 8.4.

**Problem:** The outer `catch` block unconditionally calls `markCredentialFailed` with a 5-minute cooldown for ANY exception — including network timeouts, DNS failures, JSON parse errors, and other transient issues unrelated to the API key. This puts valid credentials into cooldown due to infrastructure blips.

**Impact:** Transient infrastructure issues (e.g., 30s network timeout) cause valid tenant credentials to be disabled for 5 minutes. Under intermittent network conditions, all tenant credentials could enter cooldown simultaneously.

**Fix:** Only mark credential failed inside provider-specific blocks where the HTTP status code is known (401, 403, 429). The Groq and Gemini paths already do this correctly — the issue is the blanket fallback in the outer catch.

#### Finding 12 — HIGH: SECURITY DEFINER RPCs have no authorization checks

**Affected:** All credential management RPCs, all admin RPCs, Requirements 24.2, 25.2, Non-functional Requirement "Security".

**Problem:** Every SECURITY DEFINER RPC in this migration grants `EXECUTE` to the `authenticated` role but performs **zero authorization checks** inside the function body. There is no `auth.uid()` validation, no role check, no tenant membership verification. Any authenticated Supabase user can call:

- `upsert_tenant_ai_credential(any_tenant_id, ...)` — create/modify API keys for ANY tenant
- `delete_tenant_ai_credential(any_tenant_id, ...)` — delete keys for ANY tenant
- `get_tenant_ai_credentials(any_tenant_id)` — see key hints for ANY tenant
- `upsert_tenant_ai_limits(any_tenant_id, ...)` — modify AI limits for ANY tenant
- `increment_ai_usage(any_tenant_id, ...)` — manipulate usage counters
- `mark_credential_failed(any_credential_id, ...)` — put ANY credential into cooldown
- `update_subscription_tier(...)` — modify tier settings (platform-wide)
- `update_global_ai_provider(...)` — modify global provider config
- `upsert_global_ai_credential(...)` — add/modify platform API keys
- `delete_global_ai_credential(...)` — delete platform API keys

The `p_user_id` parameter is accepted but never validated against `auth.uid()`.

**Mitigation note:** The Edge Function uses `service_role` key (index.ts:36–39), so it bypasses auth entirely. The admin panel may have its own auth layer. But the RPCs are directly callable by any Supabase client using the `anon` or `authenticated` key + valid JWT.

**Impact:** A malicious authenticated user could: delete all global API keys (DoS), put all credentials into permanent cooldown, escalate a free tenant to unlimited quotas, or exfiltrate key hints.

**Fix:** Add `auth.uid()` checks to tenant-scoped RPCs (verify user belongs to tenant via `tenants` or a membership table). Add role checks (e.g., `is_system_admin`) to global RPCs. Alternatively, restrict GRANT EXECUTE to a custom `admin` role instead of `authenticated`.

#### Finding 13 — MEDIUM: Groq/OpenAI tenant key failures in main AI loop never mark credential as failed

**Affected:** Main AI call loop Groq path (index.ts:4462–4469), OpenAI path (index.ts:4500–4510), Requirements 8.3, 8.6, 11.6.

**Problem:** When a tenant's Groq or OpenAI key fails in the main AI call loop:

- **Groq** (4462–4469): `callOpenAICompatible` returns `{ text: null }`. Code sets `response = groqResult.text` (null) and continues. No `markCredentialFailed` call.
- **OpenAI** (4500–4510): Same pattern. The `markGlobalCredentialFailed` at line 4508–4509 only fires for GLOBAL keys (`openaiCredentialId` is only set when using a global key, not a tenant key).

**Contrast:** The Gemini path (4423–4430) correctly checks `geminiResp.ok` and calls `markCredentialFailed`. The `callWithProviderFallback` helper (1910) also correctly marks tenant keys as failed.

**Impact:** A revoked or invalid Groq/OpenAI tenant key is never put into cooldown. It will be tried (and fail) on every single request, wasting latency and rate-limit slots before falling through to global keys or next provider.

**Fix:** After `callOpenAICompatible` returns `{ text: null }` for a tenant key, add `if (!response && tenantCredentialId) markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000)` — matching the Gemini pattern.

#### Finding 14 — MEDIUM: Anthropic and Gemini don't extract token usage in main AI call loop

**Affected:** Main AI call loop Anthropic path (index.ts:4550–4552), Gemini path (index.ts:4416–4418), Requirement 31, Requirement 32.

**Problem:** Only Groq (4469) and OpenAI (4507) extract `usage.total_tokens` from the response and set `mainCallTokenUsage`. For the other two providers:

- **Anthropic:** Response body contains `usage.input_tokens` + `usage.output_tokens` but these are never read. `mainCallTokenUsage` stays 0.
- **Gemini:** Response body contains `usageMetadata.totalTokenCount` (or `promptTokenCount` + `candidatesTokenCount`) but these aren't extracted either.

When `mainCallTokenUsage` is 0, the fallback `Math.ceil(assistantMessage.length / charsPerToken)` is used (index.ts:4845), which is a rough character-based estimate.

**Impact:** Token tracking for Anthropic and Gemini is inaccurate. Since enterprise tier defaults to Gemini as primary provider, the most active tier has the least accurate token tracking.

**Fix:** Extract `data.usage.input_tokens + data.usage.output_tokens` for Anthropic. Extract `data.usageMetadata?.totalTokenCount` (or `promptTokenCount + candidatesTokenCount`) for Gemini. Set `mainCallTokenUsage` accordingly.

#### Finding 15 — LOW: `get_tenant_ai_limits` fallback path missing `useOwnApiKeys` field

**Affected:** `get_tenant_ai_limits` RPC (migration line 1714–1730).

**Problem:** When no `tenant_ai_limits` row exists for a tenant, the fallback result (line 1716–1730) includes `aiEnabled`, `suspendedUntil`, `suspensionReason`, and `usage` — but does NOT include `useOwnApiKeys`. The TypeScript loader defaults to `false` via `data.useOwnApiKeys ?? false` (ai-settings-loader.ts:602), so behavior is correct. But the JSON data contract is inconsistent between the "has row" and "no row" paths.

**Impact:** Negligible in practice — the auto-create trigger and backfill ensure every tenant has a row. But if those mechanisms fail, the missing field could cause confusion when debugging.

**Fix:** Add `'useOwnApiKeys', false` to the fallback `jsonb_build_object` at migration line 1716.

#### Finding 16 — LOW: Anthropic Messages API may reject consecutive same-role messages

**Affected:** Main AI call loop Anthropic path (index.ts:4528–4534).

**Problem:** The Anthropic Messages API requires strict alternation between `user` and `assistant` roles. The code maps `conversationHistory` directly:

```typescript
const anthropicMessages = [
  ...conversationHistory.map((msg) => ({
    role: msg.role === "model" ? "assistant" : "user",
    content: msg.parts?.[0]?.text || "",
  })),
  { role: "user", content: sanitizedMessage },
];
```

If `conversationHistory` contains consecutive same-role messages (e.g., two user messages before AI responded, or system/tool messages mapped to 'user'), Anthropic returns HTTP 400. No deduplication or role-merging is performed.

**Impact:** Edge case — normally history alternates correctly. But if a user double-sends before the AI responds, or if the session history is corrupted, the Anthropic path will fail silently and fall through to the next provider.

**Fix:** Add a pre-processing step that merges consecutive same-role messages into one (concatenating content with newlines), matching the `callWithProviderFallback` Anthropic path which only sends single-message payloads and avoids this issue.

#### Finding 17 — MEDIUM: `callWithProviderFallback` ignores tenant-configured `keyCooldownMs`

**Affected:** `callWithProviderFallback` (index.ts:1862, 1866, 1910, 1925, 1970, 1977), `fetchGeminiWithKeyRotation` (index.ts:2522, 2529, 2536), Requirements 8.4, 8.7.

**Problem:** Every `markCredentialFailed` and `markGlobalCredentialFailed` call inside `callWithProviderFallback` omits the `cooldownMs` parameter, using the SQL default of 300000ms (5 min). The tenant's configured `keyCooldownMs` from `tenant_ai_limits` (e.g., enterprise tier uses 120000ms) is never propagated to sub-call failure handling. Only the main AI call loop (index.ts:4428, 4578) correctly passes `cfg?.keyCooldownMs`.

Same issue in `fetchGeminiWithKeyRotation` — it calls `markGlobalCredentialFailed` without any cooldown parameter.

**Impact:** Tenant-configured cooldown durations have no effect on sub-call failures (intent, summarization, ticket analysis) or Gemini global key rotation. A tenant that configured 2-minute cooldown still gets 5-minute cooldowns on these paths.

**Fix:** Add `keyCooldownMs` to `SubCallOptions` and propagate to all `markCredentialFailed`/`markGlobalCredentialFailed` calls. Add `cooldownMs` parameter to `fetchGeminiWithKeyRotation`.

#### Finding 18 — MEDIUM: `'embedding'` provider value in DB schema is dead code

**Affected:** `tenant_ai_credentials` (migration line 287), `global_ai_credentials` (migration line 382), `global_ai_provider_settings` (migration line 338, seed line 445–448), Requirements 7.1, 10.1.

**Problem:** The DB schema defines `'embedding'` as a valid provider value in CHECK constraints, and a `global_ai_provider_settings` row is seeded for it (with `api_base_url`, `default_embedding_model`, `available_models`). However, the TypeScript code **never** looks up credentials or provider settings by `provider = 'embedding'`:

- Tenant embedding key lookup (index.ts:3620): `getCachedApiKey(embProvider, ...)` where `embProvider` is `'gemini'` or `'openai'` (from `cfg.embeddingProvider`)
- Global embedding key lookup (index.ts:639): `getGlobalApiKey(supabase, 'gemini', embeddingModel)`
- Global embedding key lookup (index.ts:558): `getGlobalApiKey(supabase, 'openai', embeddingModel)`

If an admin creates a credential with `provider = 'embedding'` via `upsert_global_ai_credential('embedding', ...)`, it will never be found by any code path.

**Impact:** Confusing schema — the `'embedding'` provider suggests a dedicated credential type for embeddings, but it's unreachable. Admin UI might let users create these orphan credentials.

**Fix:** Either (A) remove `'embedding'` from CHECK constraints and delete the seeded provider row, or (B) update TypeScript to check `provider = 'embedding'` first when resolving embedding keys.

#### Finding 19 — LOW: Session message limit error doesn't use structured error format

**Affected:** index.ts:3774–3781, Requirement 36.1, Task 4.4.

**Problem:** The session message limit response uses `{ error: 'Session message limit reached...', limit: ..., used: ... }` — a plain object instead of the `buildErrorResponse` structured format `{ error: { code, message, details } }`. Every other error in the handler uses `buildErrorResponse`.

**Fix:** Replace with `buildErrorResponse('RATE_LIMITED', 'Session message limit reached. Please start a new conversation.', { limit, used })`.

#### Finding 20 — LOW: `fetchGeminiWithKeyRotation` ignores `keyCooldownMs` for global key failures

**Affected:** `fetchGeminiWithKeyRotation` (index.ts:2522, 2529, 2536), Requirement 8.7.

**Problem:** `markGlobalCredentialFailed(supabase, credentialId)` is called without a cooldown value at three locations. The SQL default (300000ms) is always used, regardless of the tenant's `key_cooldown_ms` setting. The function signature doesn't accept a `cooldownMs` parameter.

**Fix:** Add `cooldownMs?: number` parameter and pass it to all `markGlobalCredentialFailed` calls. Overlaps with Finding 17 / Task 4.30.

#### Finding 21 — MEDIUM: Invalid `tenant_id` causes unhandled crash instead of clean error

**Affected:** Main request handler (index.ts:3370–3384, 3807, 3818), `getEffectiveTTL` (index.ts:184–186).

**Problem:** If `loadAIConfig` returns null (non-existent tenant, missing subscription tier), the code continues with:

- `cfg = aiConfig?.limits` → `undefined`
- `storeTenantTTLs` is NOT called (gated by `if (aiConfig)` at line 3370)
- Pre-flight checks are skipped (gated by `if (aiConfig)` at line 3391 — no error return)
- Code proceeds to line 3807: `cfg!.maxHistoryMessages` → **TypeError: Cannot read properties of undefined**
- Or earlier at line 3882: `extractEntities` → `getEffectiveTTL(tenantId)` → **throws Error** ("No TTL cache for tenant")

Both crash paths are caught by the outer try/catch (line 4922) and return a generic `INTERNAL_ERROR` 500 — not a helpful "tenant not found" error.

**Impact:** Any request with a non-existent `tenant_id` returns HTTP 500 with `INTERNAL_ERROR` instead of 404. Logs show an unhelpful TypeError. This makes debugging difficult and gives callers no guidance on what went wrong.

**Fix:** Add `if (!aiConfig) return new Response(JSON.stringify(buildErrorResponse('CONFIG_UNAVAILABLE', ...)), { status: 404, ... })` after the config loading block.

#### Finding 22 — MEDIUM: Anthropic tenant key failure in main loop also never marked as failed (extends Finding 13)

**Affected:** Main AI call loop Anthropic path (index.ts:4512–4562), Requirements 8.3, 8.6.

**Problem:** Finding 13 identified that Groq/OpenAI tenant key failures aren't marked. The same bug exists for Anthropic, but with an additional wrinkle:

In the Anthropic path, `anthropicCredentialId` is only set when using a global key (line 4518–4519). When a tenant key fails:

- Non-OK response (line 4553): `else if (anthropicCredentialId)` → undefined → skipped
- Exception (line 4556–4560): `if (anthropicCredentialId)` → undefined → skipped

**Crucially, the Anthropic path has its own inner try/catch** (line 4527–4561), which means the outer catch-all at line 4574–4580 is **never reached** for Anthropic errors. So even the blanket `markCredentialFailed` from Finding 11 doesn't apply to Anthropic — it's a complete gap.

This means a bad Anthropic tenant key is tried (and fails) on every request with zero cooldown, forever.

**Fix:** Add `else if (tenantCredentialId) markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000)` after the `else if (anthropicCredentialId)` checks at lines 4553 and 4558.

#### Finding 23 — MEDIUM: `isModelAvailable` is defined but never called

**Affected:** Main AI call loop, `callWithProviderFallback`, ai-settings-loader.ts:418–421, Requirements 15.1–15.6.

**Problem:** `isModelAvailable(providers, providerName, modelName)` is defined and exported in `ai-settings-loader.ts` but is **never imported or used** in `index.ts`. The import list (lines 3–23) includes `isProviderEnabled` but not `isModelAvailable`.

Requirement 15 says: "THE Edge_Function SHALL call isModelAvailable function before key selection" and "WHEN the model is not in available_models, THE Edge_Function SHALL skip that provider."

**Impact:** If an admin configures `available_models = ['gemini-2.0-flash']` for Gemini in `global_ai_provider_settings`, but a tenant's DB config has `geminiModel = 'gemini-2.5-flash'`, the system will attempt to use the unsupported model — resulting in a 404/400 from the provider API. The provider is then skipped via failover, wasting latency and a rate-limit counter increment.

**Fix:** Import `isModelAvailable` and filter provider order to skip providers whose model isn't in `available_models`.

#### Finding 24 — MEDIUM: Per-credential `tokens_used_this_month` is never incremented (dead feature)

**Affected:** `tenant_ai_credentials.tokens_used_this_month`, `global_ai_credentials.tokens_used_this_month`, `monthly_token_limit` enforcement, Requirements 6.1, 6.5.

**Problem:** Both credential tables have `tokens_used_this_month` and `monthly_token_limit` columns. The RPC functions `get_tenant_api_key` and `get_global_api_key` correctly:

- Reset `tokens_used_this_month` monthly ✓
- Check `tokens_used_this_month < monthly_token_limit` during key selection ✓

But **nothing ever increments `tokens_used_this_month`**. No RPC function, no Edge Function code, no trigger — the counter stays at 0 forever. The `increment_ai_usage` function only updates `tenant_ai_limits.tokens_this_month` (per-tenant aggregate), not the per-credential counter.

**Impact:** Setting `monthly_token_limit = 100000` on a credential has zero effect — the key will never be excluded for exceeding monthly tokens because the counter never exceeds 0. This defeats a key cost-control feature described in Requirement 6.

**Fix:** Create an RPC that increments `tokens_used_this_month` on the specific credential used for a request, and call it from the Edge Function after each AI call with the actual token count and credential ID.
