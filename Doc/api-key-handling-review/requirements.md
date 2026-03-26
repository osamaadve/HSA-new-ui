# Requirements Document: API Key Handling System Review

## Introduction

This document defines the requirements for reviewing and improving the API key handling system in the AI chat RAG Edge Function. The system manages API credentials for multiple AI providers (Groq, Gemini, OpenAI, Anthropic) with support for tenant-specific keys, global fallback keys, key rotation, rate limiting, and failure handling with cooldown periods.

The system implements a hierarchical key resolution strategy: tenant-specific keys → global platform keys → error. It enforces rate limits at multiple levels (daily, hourly, monthly token limits), handles key failures with automatic cooldown, and supports model-specific key restrictions.

## Glossary

- **Edge_Function**: The Supabase Edge Function (ai-chat-rag) that processes AI chat requests
- **Tenant**: A customer organization using the platform
- **API_Key**: Authentication credential for an AI provider (Groq, Gemini, OpenAI, Anthropic)
- **Credential**: A stored API key with associated metadata (priority, limits, cooldown status)
- **Global_Credential**: Platform-wide API key used as fallback when tenant has no own keys
- **Tenant_Credential**: Tenant-specific API key stored in tenant_ai_credentials table
- **Key_Resolution**: The process of selecting an appropriate API key for a request
- **Cooldown**: Temporary suspension of a credential after failure
- **Rate_Limit**: Maximum number of requests or tokens allowed in a time period
- **Priority**: Numeric value determining key selection order (lower = higher priority)
- **Vault**: Supabase Vault for encrypted credential storage
- **Provider**: AI service provider (groq, gemini, openai, anthropic)
- **Model**: Specific AI model name (e.g., llama-3.3-70b-versatile, gemini-2.0-flash)
- **RPC_Function**: Remote Procedure Call function in the database
- **AI_Settings_Loader**: TypeScript module that loads tenant AI configuration
- **Key_Rotation**: Automatic selection of different keys based on priority and availability

## Requirements

### Requirement 1: API Key Resolution Hierarchy

**User Story:** As a platform operator, I want the system to resolve API keys in a predictable hierarchy (tenant keys → global keys → error), so that tenants can use their own keys when available and fall back to platform keys when needed.

#### Acceptance Criteria

1. WHEN a tenant has use_own_api_keys = true AND has active tenant credentials, THE Edge_Function SHALL use tenant-specific API keys
2. WHEN a tenant has use_own_api_keys = false, THE Edge_Function SHALL use global platform API keys
3. WHEN a tenant has use_own_api_keys = true BUT has no available tenant credentials, THE Edge_Function SHALL fall back to global platform API keys
4. WHEN no tenant credentials AND no global credentials are available, THE Edge_Function SHALL return an error indicating no API keys available
5. THE Key_Resolution SHALL check the use_own_api_keys flag from tenant_ai_limits table before attempting tenant key lookup
6. THE Edge_Function SHALL call get_tenant_api_key RPC function to retrieve tenant credentials
7. THE Edge_Function SHALL call get_global_api_key RPC function when tenant keys are unavailable
8. THE Edge_Function SHALL respect the useGlobalKeys flag returned by get_tenant_api_key RPC function

### Requirement 2: Provider Enable/Disable Status

**User Story:** As a platform administrator, I want to enable or disable AI providers globally, so that I can control which providers are available across the platform.

#### Acceptance Criteria

1. THE Edge_Function SHALL load global provider settings from global_ai_provider_settings table
2. WHEN a provider has is_enabled = false, THE Edge_Function SHALL skip that provider during key resolution
3. THE Edge_Function SHALL check provider enabled status before attempting to use any credentials for that provider
4. WHEN the primary provider is disabled, THE Edge_Function SHALL attempt fallback providers if fallback_enabled = true
5. THE Edge_Function SHALL cache global provider settings for 5 minutes to reduce database queries
6. THE Edge_Function SHALL call loadGlobalProviders function to retrieve provider configuration
7. THE Edge_Function SHALL use isProviderEnabled function to validate provider status before key selection

### Requirement 3: Key Rotation with Priority-Based Selection

**User Story:** As a tenant administrator, I want to configure multiple API keys with different priorities, so that the system can rotate between keys and handle failures gracefully.

#### Acceptance Criteria

1. WHEN multiple credentials exist for a provider, THE RPC_Function SHALL select the credential with the lowest priority value (highest priority)
2. WHEN multiple credentials have the same priority, THE RPC_Function SHALL select the credential with the oldest last_used_at timestamp
3. WHEN a credential has never been used (last_used_at IS NULL), THE RPC_Function SHALL prioritize it over used credentials with the same priority
4. THE RPC_Function SHALL update last_used_at timestamp after selecting a credential
5. THE RPC_Function SHALL increment requests_today and requests_this_hour counters after selecting a credential
6. THE Key_Rotation SHALL apply to both tenant_ai_credentials and global_ai_credentials tables
7. THE RPC_Function SHALL order credentials by priority ASC, last_used_at NULLS FIRST for round-robin selection

### Requirement 4: Daily Request Limit Enforcement

**User Story:** As a platform operator, I want to enforce daily request limits per API key, so that I can prevent excessive usage and control costs.

#### Acceptance Criteria

1. WHEN a credential has daily_request_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where requests_today >= daily_request_limit
2. WHEN a credential has daily_request_limit IS NULL, THE RPC_Function SHALL treat it as unlimited daily requests
3. THE RPC_Function SHALL reset requests_today counter to 0 when last_reset_at date is before current date
4. THE RPC_Function SHALL update last_reset_at to current timestamp when resetting daily counters
5. THE RPC_Function SHALL perform daily counter reset before selecting an available credential
6. THE Edge_Function SHALL track credential_id returned by RPC function for failure reporting
7. WHEN all credentials exceed daily limits, THE RPC_Function SHALL return no available keys

### Requirement 5: Hourly Request Limit Enforcement

**User Story:** As a platform operator, I want to enforce hourly request limits per API key, so that I can prevent burst usage and comply with provider rate limits.

#### Acceptance Criteria

1. WHEN a credential has hourly_request_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where requests_this_hour >= hourly_request_limit
2. WHEN a credential has hourly_request_limit IS NULL, THE RPC_Function SHALL treat it as unlimited hourly requests
3. THE RPC_Function SHALL reset requests_this_hour counter to 0 when last_used_at is more than 1 hour ago
4. THE RPC_Function SHALL perform hourly counter reset before selecting an available credential
5. THE RPC_Function SHALL increment requests_this_hour by 1 after selecting a credential
6. WHEN all credentials exceed hourly limits, THE RPC_Function SHALL return no available keys

### Requirement 6: Monthly Token Limit Enforcement

**User Story:** As a platform operator, I want to enforce monthly token limits per API key, so that I can control costs and prevent budget overruns.

#### Acceptance Criteria

1. WHEN a credential has monthly_token_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where tokens_used_this_month >= monthly_token_limit
2. WHEN a credential has monthly_token_limit IS NULL, THE RPC_Function SHALL treat it as unlimited monthly tokens
3. THE RPC_Function SHALL reset tokens_used_this_month counter to 0 when last_reset_at month is before current month
4. THE RPC_Function SHALL perform monthly token counter reset before selecting an available credential
5. THE Edge_Function SHALL call incrementUsage function with token count after successful AI request
6. THE incrementUsage function SHALL update tokens_this_month in tenant_ai_limits table (per-tenant budget tracking)
7. WHEN all credentials exceed monthly token limits, THE RPC_Function SHALL return no available keys
8. NOTE: Per-credential token tracking (tokens_used_this_month in tenant_ai_credentials / global_ai_credentials) is a separate concern from per-tenant token tracking (tokens_this_month in tenant_ai_limits). The RPC functions enforce per-credential limits during key selection; incrementUsage tracks per-tenant aggregate usage.

### Requirement 7: Model Restriction Validation

**User Story:** As a tenant administrator, I want to restrict API keys to specific models, so that I can control which models are used with each key.

#### Acceptance Criteria

1. WHEN a credential has allowed_models IS NOT NULL, THE RPC_Function SHALL exclude credentials where the requested model is not in allowed_models array
2. WHEN a credential has allowed_models IS NULL, THE RPC_Function SHALL allow the credential for any model
3. WHEN p_model parameter is NULL, THE RPC_Function SHALL skip model validation for that credential
4. THE Edge_Function SHALL pass the model name to get_tenant_api_key and get_global_api_key functions
5. THE RPC_Function SHALL use p_model = ANY(c.allowed_models) for array membership check
6. WHEN no credentials support the requested model, THE RPC_Function SHALL return no available keys

### Requirement 8: Cooldown Period Handling

**User Story:** As a platform operator, I want to temporarily suspend failed API keys with a cooldown period, so that the system doesn't repeatedly attempt to use failing keys.

#### Acceptance Criteria

1. WHEN a credential has cooldown_until IS NOT NULL AND cooldown_until > now(), THE RPC_Function SHALL exclude that credential from selection
2. WHEN a credential has cooldown_until IS NULL OR cooldown_until <= now(), THE RPC_Function SHALL include that credential in selection
3. THE Edge_Function SHALL call mark_credential_failed function when an API request fails
4. THE mark_credential_failed function SHALL set cooldown_until to now() + cooldown_ms milliseconds
5. THE mark_credential_failed function SHALL increment failure_count by 1
6. THE mark_credential_failed function SHALL update last_failed_at to current timestamp
7. THE Edge_Function SHALL use key_cooldown_ms from tenant_ai_limits as default cooldown duration (default: 300000ms = 5 minutes)
8. THE Edge_Function SHALL call mark_global_credential_failed for global credentials that fail

### Requirement 9: Active Status Validation

**User Story:** As a tenant administrator, I want to enable or disable API keys without deleting them, so that I can temporarily suspend keys and reactivate them later.

#### Acceptance Criteria

1. THE RPC_Function SHALL exclude credentials where is_active = false from selection
2. THE RPC_Function SHALL include credentials where is_active = true in selection
3. THE Edge_Function SHALL respect the is_active flag for both tenant and global credentials
4. WHEN all credentials have is_active = false, THE RPC_Function SHALL return no available keys
5. THE toggle_tenant_ai_credential function SHALL allow administrators to change is_active status
6. THE toggle_global_ai_credential function SHALL allow platform admins to change global credential is_active status

### Requirement 10: Vault Secret Validation

**User Story:** As a platform operator, I want to ensure that only credentials with valid vault secrets are used, so that the system doesn't attempt to use credentials without actual API keys.

#### Acceptance Criteria

1. THE RPC_Function SHALL exclude credentials where vault_secret_id IS NULL from selection
2. THE RPC_Function SHALL include credentials where vault_secret_id IS NOT NULL in selection
3. THE RPC_Function SHALL decrypt the API key from vault.decrypted_secrets using vault_secret_id
4. WHEN vault decryption fails, THE RPC_Function SHALL return an error
5. THE Edge_Function SHALL validate that the returned apiKey is not null before using it
6. WHEN apiKey is null in the response, THE Edge_Function SHALL treat it as no available keys

### Requirement 11: Credential ID Tracking for Failure Reporting

**User Story:** As a platform operator, I want to track which specific credential was used for each request, so that I can report failures back to the correct credential.

#### Acceptance Criteria

1. THE get_tenant_api_key function SHALL return credentialId in the response JSON
2. THE get_global_api_key function SHALL return credentialId in the response JSON
3. THE Edge_Function SHALL store the credentialId from the key resolution response
4. WHEN an API request fails, THE Edge_Function SHALL pass the stored credentialId to mark_credential_failed
5. THE Edge_Function SHALL distinguish between tenant credentials and global credentials for failure reporting
6. THE Edge_Function SHALL call mark_credential_failed for tenant credential failures
7. THE Edge_Function SHALL call mark_global_credential_failed for global credential failures

### Requirement 12: Error Handling for Exhausted Keys

**User Story:** As a user, I want to receive a clear error message when all API keys are exhausted, so that I understand why my request cannot be processed.

#### Acceptance Criteria

1. WHEN get_tenant_api_key returns useGlobalKeys = true with reason, THE Edge_Function SHALL attempt global key resolution
2. WHEN get_global_api_key returns apiKey = null with reason, THE Edge_Function SHALL return an error to the user
3. THE Edge_Function SHALL include the reason from the RPC function in the error message
4. THE error message SHALL indicate whether tenant keys or global keys were exhausted
5. THE error message SHALL suggest possible actions (e.g., "All API keys are rate limited. Please try again later.")
6. THE Edge_Function SHALL log the exhaustion event for monitoring and alerting
7. THE Edge_Function SHALL return HTTP 503 Service Unavailable when all keys are exhausted

### Requirement 13: Provider Failover Support

**User Story:** As a platform operator, I want the system to automatically fail over to alternative providers when the primary provider's keys are exhausted, so that service remains available.

#### Acceptance Criteria

1. WHEN the primary provider has no available keys, THE Edge_Function SHALL attempt fallback providers if fallback_enabled = true
2. THE Edge_Function SHALL use fallback_provider_order from tenant_ai_limits to determine fallback sequence
3. THE Edge_Function SHALL check each fallback provider in order until a key is found
4. WHEN a fallback provider is disabled (is_enabled = false), THE Edge_Function SHALL skip that provider
5. WHEN all providers in fallback_provider_order are exhausted, THE Edge_Function SHALL return an error
6. THE Edge_Function SHALL select the appropriate model for each fallback provider (groqModel, geminiModel, etc.)
7. THE Edge_Function SHALL log provider failover events for monitoring

### Requirement 14: Global Provider Configuration Loading

**User Story:** As a platform operator, I want the system to load global provider configuration from the database, so that I can manage provider settings centrally without code changes.

#### Acceptance Criteria

1. THE Edge_Function SHALL call loadGlobalProviders function on startup
2. THE loadGlobalProviders function SHALL query global_ai_provider_settings table
3. THE loadGlobalProviders function SHALL cache provider settings for 5 minutes
4. THE loadGlobalProviders function SHALL return provider configuration including is_enabled, api_base_url, available_models
5. THE Edge_Function SHALL use api_base_url from global settings instead of hardcoded URLs
6. THE Edge_Function SHALL validate requested models against available_models array
7. WHEN available_models is empty, THE Edge_Function SHALL allow any model for that provider

### Requirement 15: Model Availability Validation

**User Story:** As a platform operator, I want to validate that requested models are in the global available_models list, so that the system doesn't attempt to use unsupported models.

#### Acceptance Criteria

1. THE Edge_Function SHALL call isModelAvailable function before key selection
2. THE isModelAvailable function SHALL check if the model is in the provider's available_models array
3. WHEN available_models is empty, THE isModelAvailable function SHALL return true (no restrictions)
4. WHEN the model is not in available_models, THE Edge_Function SHALL skip that provider
5. THE Edge_Function SHALL validate model availability for both primary and fallback providers
6. THE Edge_Function SHALL log model availability check failures for debugging

### Requirement 16: Tenant AI Limits Loading

**User Story:** As a platform operator, I want the system to load tenant-specific AI limits and settings, so that each tenant can have customized configuration.

#### Acceptance Criteria

1. THE Edge_Function SHALL call loadTenantAILimits function for each request
2. THE loadTenantAILimits function SHALL query tenant_ai_limits table with tenant_id
3. THE loadTenantAILimits function SHALL merge tenant overrides with subscription tier defaults
4. THE loadTenantAILimits function SHALL cache tenant limits for 1 minute
5. THE loadTenantAILimits function SHALL return use_own_api_keys flag
6. THE loadTenantAILimits function SHALL return primary_ai_provider, fallback_enabled, and fallback_provider_order
7. THE Edge_Function SHALL use the loaded limits to determine key resolution strategy

### Requirement 17: Usage Counter Increment

**User Story:** As a platform operator, I want to track API usage (messages and tokens) per tenant, so that I can monitor usage and enforce quotas.

#### Acceptance Criteria

1. THE Edge_Function SHALL call incrementUsage function after successful AI request
2. THE incrementUsage function SHALL increment messages_today and messages_this_month counters
3. THE incrementUsage function SHALL increment tokens_this_month counter with actual token usage
4. THE incrementUsage function SHALL update total_messages_all_time and total_tokens_all_time counters
5. THE incrementUsage function SHALL invalidate tenant limits cache after updating usage
6. THE Edge_Function SHALL pass token count from AI provider response to incrementUsage
7. THE incrementUsage function SHALL handle optional parameters (sessionStarted, ticketCreated, escalated)

### Requirement 18: Quota Check Before Request

**User Story:** As a platform operator, I want to check tenant quotas before processing AI requests, so that I can prevent requests that would exceed limits.

#### Acceptance Criteria

1. THE Edge_Function SHALL call checkQuota function before processing AI request
2. THE checkQuota function SHALL validate messages_per_day limit against messages_today usage
3. THE checkQuota function SHALL validate messages_per_month limit against messages_this_month usage
4. THE checkQuota function SHALL validate ai_tokens_per_month limit against tokens_this_month usage
5. WHEN canSend = false, THE Edge_Function SHALL return an error with the reason
6. THE checkQuota function SHALL return remaining quota information (dailyRemaining, monthlyRemaining, tokensRemaining)
7. THE Edge_Function SHALL check for suspended_until status and reject requests during suspension

### Requirement 19: API Key Decryption from Vault

**User Story:** As a platform operator, I want API keys to be stored encrypted in Supabase Vault, so that credentials are protected at rest.

#### Acceptance Criteria

1. THE RPC_Function SHALL query vault.decrypted_secrets table to retrieve API keys
2. THE RPC_Function SHALL use vault_secret_id as the foreign key to vault.secrets
3. THE RPC_Function SHALL return the decrypted_secret value as apiKey in the response
4. WHEN vault decryption fails, THE RPC_Function SHALL return null apiKey
5. THE Edge_Function SHALL never log or expose the decrypted API key
6. THE upsert_tenant_ai_credential function SHALL store API keys in vault.secrets
7. THE upsert_global_ai_credential function SHALL store global API keys in vault.secrets

### Requirement 20: Concurrent Request Handling

**User Story:** As a platform operator, I want the system to handle concurrent requests safely, so that race conditions don't cause incorrect rate limit enforcement.

#### Acceptance Criteria

1. THE RPC_Function SHALL use atomic UPDATE statements for counter increments (PostgreSQL's default READ COMMITTED isolation ensures correctness)
2. THE RPC_Function SHALL perform counter resets in UPDATE statements before SELECT to avoid stale data
3. THE RPC_Function SHALL rely on PostgreSQL's atomic UPDATE + RETURNING semantics to prevent race conditions (explicit row-level locking is not required)
4. THE Edge_Function SHALL handle concurrent requests from the same tenant without key conflicts
5. THE RPC_Function SHALL ensure that requests_today and requests_this_hour increments are atomic (single UPDATE statement)
6. THE Edge_Function SHALL handle credential becoming unavailable between selection and use gracefully (mark failed, try next key)

### Requirement 21: Error Logging and Monitoring

**User Story:** As a platform operator, I want comprehensive error logging for key resolution failures, so that I can diagnose and resolve issues quickly.

#### Acceptance Criteria

1. THE Edge_Function SHALL log when tenant key resolution fails with reason
2. THE Edge_Function SHALL log when global key resolution fails with reason
3. THE Edge_Function SHALL log when all providers are exhausted
4. THE Edge_Function SHALL log credential failure events with credential_id and error details
5. THE Edge_Function SHALL log provider failover events
6. THE Edge_Function SHALL include tenant_id, provider, and model in all log messages
7. THE Edge_Function SHALL use structured logging for easy parsing and monitoring

### Requirement 22: API Key Hint Display

**User Story:** As a tenant administrator, I want to see the last 4 characters of my API keys, so that I can identify which key is being used without exposing the full key.

#### Acceptance Criteria

1. THE tenant_ai_credentials table SHALL store api_key_hint with last 4 characters
2. THE global_ai_credentials table SHALL store api_key_hint with last 4 characters
3. THE upsert_tenant_ai_credential function SHALL extract and store the last 4 characters as api_key_hint
4. THE upsert_global_ai_credential function SHALL extract and store the last 4 characters as api_key_hint
5. THE Edge_Function SHALL never return the full API key in responses
6. THE admin UI SHALL display api_key_hint to help administrators identify keys

### Requirement 23: Key Name for Human Identification

**User Story:** As a tenant administrator, I want to assign human-readable names to my API keys, so that I can easily identify and manage them.

#### Acceptance Criteria

1. THE tenant_ai_credentials table SHALL store key_name for each credential
2. THE global_ai_credentials table SHALL store key_name for each credential
3. THE upsert_tenant_ai_credential function SHALL accept key_name parameter
4. THE upsert_global_ai_credential function SHALL accept key_name parameter
5. THE admin UI SHALL display key_name alongside api_key_hint
6. THE Edge_Function SHALL log key_name in failure events for easier debugging

### Requirement 24: Credential Creation and Update

**User Story:** As a tenant administrator, I want to create and update API credentials through a secure interface, so that I can manage my own keys.

#### Acceptance Criteria

1. THE upsert_tenant_ai_credential function SHALL create new credentials or update existing ones
2. THE upsert_tenant_ai_credential function SHALL validate that the user has permission for the tenant
3. THE upsert_tenant_ai_credential function SHALL store the API key in vault.secrets
4. THE upsert_tenant_ai_credential function SHALL extract and store api_key_hint
5. THE upsert_tenant_ai_credential function SHALL set default values for priority, is_active, and limits
6. THE upsert_tenant_ai_credential function SHALL enforce unique constraint on (tenant_id, provider, priority)
7. THE upsert_global_ai_credential function SHALL provide similar functionality for platform administrators

### Requirement 25: Credential Deletion

**User Story:** As a tenant administrator, I want to delete API credentials that are no longer needed, so that I can maintain a clean credential list.

#### Acceptance Criteria

1. THE delete_tenant_ai_credential function SHALL remove credentials from tenant_ai_credentials table
2. THE delete_tenant_ai_credential function SHALL validate that the user has permission for the tenant
3. THE delete_tenant_ai_credential function SHALL remove the associated vault secret
4. THE delete_tenant_ai_credential function SHALL prevent deletion if the credential is currently in use
5. THE delete_global_ai_credential function SHALL provide similar functionality for platform administrators
6. THE Edge_Function SHALL handle credential deletion gracefully during active requests

### Requirement 26: Round-Trip Property Testing for Key Resolution

**User Story:** As a developer, I want to verify that key resolution logic is correct through property-based testing, so that edge cases are automatically discovered.

#### Acceptance Criteria

1. THE test suite SHALL include a property test that verifies key selection respects priority ordering
2. THE test suite SHALL include a property test that verifies rate limit enforcement is consistent
3. THE test suite SHALL include a property test that verifies cooldown periods are respected
4. THE test suite SHALL include a property test that verifies model restrictions are enforced
5. THE test suite SHALL generate random credential configurations and verify correct selection
6. THE test suite SHALL verify that selected credentials always meet all constraints (active, not cooled down, within limits)
7. THE test suite SHALL verify that when no credentials meet constraints, the function returns no available keys

### Requirement 27: Idempotent Counter Resets

**User Story:** As a platform operator, I want counter resets to be idempotent, so that multiple concurrent resets don't cause incorrect counter values.

#### Acceptance Criteria

1. THE RPC_Function SHALL check last_reset_at date before resetting daily counters
2. THE RPC_Function SHALL check last_used_at timestamp before resetting hourly counters
3. THE RPC_Function SHALL check last_reset_at month before resetting monthly counters
4. THE RPC_Function SHALL only reset counters if the time condition is met
5. THE RPC_Function SHALL update last_reset_at timestamp when resetting counters
6. WHEN multiple requests trigger reset simultaneously, THE RPC_Function SHALL ensure counters are reset exactly once
7. THE counter reset logic SHALL be idempotent (f(x) = f(f(x)))

### Requirement 28: Metamorphic Property for Rate Limits

**User Story:** As a developer, I want to verify that rate limit enforcement maintains invariants, so that limits are never exceeded.

#### Acceptance Criteria

1. THE test suite SHALL verify that requests_today never exceeds daily_request_limit
2. THE test suite SHALL verify that requests_this_hour never exceeds hourly_request_limit
3. THE test suite SHALL verify that tokens_used_this_month never exceeds monthly_token_limit
4. THE test suite SHALL verify that selected credentials always have available capacity
5. THE test suite SHALL verify that counter increments are always reflected in subsequent queries
6. THE test suite SHALL verify that len(available_credentials) <= len(total_credentials) (metamorphic property)

### Requirement 29: Error Condition Testing

**User Story:** As a developer, I want to test error conditions with invalid inputs, so that the system handles errors gracefully.

#### Acceptance Criteria

1. THE test suite SHALL test get_tenant_api_key with non-existent tenant_id
2. THE test suite SHALL test get_tenant_api_key with invalid provider name
3. THE test suite SHALL test get_tenant_api_key with null vault_secret_id
4. THE test suite SHALL test mark_credential_failed with non-existent credential_id
5. THE test suite SHALL test key resolution when all credentials are in cooldown
6. THE test suite SHALL test key resolution when all credentials exceed rate limits
7. THE test suite SHALL verify that error responses include descriptive reason messages

### Requirement 30: API Base URL Override

**User Story:** As a platform administrator, I want to override API base URLs from the database, so that I can use custom endpoints or proxies without code changes.

#### Acceptance Criteria

1. THE Edge_Function SHALL call getProviderBaseUrl function to retrieve api_base_url
2. WHEN api_base_url IS NOT NULL, THE Edge_Function SHALL use it instead of hardcoded URLs
3. WHEN api_base_url IS NULL, THE Edge_Function SHALL use default hardcoded URLs
4. THE Edge_Function SHALL apply api_base_url override for all providers (Groq, Gemini, OpenAI, Anthropic)
5. THE global_ai_provider_settings table SHALL store api_base_url for each provider
6. THE update_global_ai_provider function SHALL allow administrators to change api_base_url

### Requirement 31: Token Usage Tracking for Sub-Calls

**User Story:** As a platform operator, I want token usage from all AI sub-calls (embeddings, intent classification, ticket analysis, summarization) to be tracked, so that usage reporting is accurate and quotas are enforced correctly.

#### Acceptance Criteria

1. THE Edge_Function SHALL track token usage from embedding API calls (Gemini and OpenAI)
2. THE Edge_Function SHALL track token usage from intent classification calls
3. THE Edge_Function SHALL track token usage from ticket analysis calls
4. THE Edge_Function SHALL track token usage from conversation summarization calls
5. THE incrementUsage function SHALL receive the aggregate token count from all sub-calls for the request
6. THE current implementation estimates tokens as `assistantMessage.length / charsPerToken` which DOES NOT account for sub-call tokens — this SHALL be corrected

### Requirement 32: callOpenAICompatible Token Usage Return

**User Story:** As a developer, I want the callOpenAICompatible helper to return token usage data alongside the response text, so that token tracking is accurate for Groq and OpenAI providers.

#### Acceptance Criteria

1. THE callOpenAICompatible function SHALL return an object containing both the response text and token usage data
2. THE return type SHALL include `{ text: string | null, usage?: { prompt_tokens: number, completion_tokens: number, total_tokens: number } }`
3. THE function SHALL extract usage from `data.usage` in the OpenAI-compatible response format
4. THE Edge_Function SHALL use the returned token usage for incrementUsage calls instead of character-based estimation
5. WHEN usage data is not available in the response, THE function SHALL return undefined for usage (fallback to estimation)

### Requirement 33: Request-Scoped API Key Caching

**User Story:** As a platform operator, I want API key resolution to be called only once per provider per request, so that rate limit counters are not inflated by multiple internal sub-calls.

#### Acceptance Criteria

1. THE Edge_Function SHALL cache resolved API keys per provider for the duration of a single request
2. WHEN multiple sub-calls need the same provider's key (e.g., embedding + intent + main chat all using Gemini), THE Edge_Function SHALL reuse the cached key
3. THE request-scoped cache SHALL NOT persist across different HTTP requests
4. THE request-scoped cache SHALL store the credentialId alongside the apiKey for failure reporting
5. THE current implementation calls getApiKey() 3-5 times per request (embedding, intent, main chat, ticket analysis) — each call increments requests_today/requests_this_hour in the DB. This SHALL be reduced to at most 1 call per provider per request.

### Requirement 34: Provider Enabled Check for Embedding Calls

**User Story:** As a platform administrator, I want embedding API calls to respect the global provider enabled/disabled status, so that disabled providers are not used for any purpose.

#### Acceptance Criteria

1. THE Edge_Function SHALL check isProviderEnabled before making embedding API calls
2. WHEN the configured embedding_provider is disabled globally, THE Edge_Function SHALL skip embedding and fall back gracefully (e.g., skip KB search)
3. THE Edge_Function SHALL check isProviderEnabled for the embedding provider in getTextEmbedding
4. THE isProviderEnabled check SHALL apply to both Gemini and OpenAI embedding paths

### Requirement 35: Database-Driven API Base URLs for All Call Sites

**User Story:** As a platform administrator, I want all AI API calls to use the database-configured base URLs, so that I can use proxies or custom endpoints without code changes.

#### Acceptance Criteria

1. THE fetchGeminiWithKeyRotation function SHALL use getProviderBaseUrl(globalProviders, 'gemini') instead of hardcoded `https://generativelanguage.googleapis.com/v1beta/`
2. THE getTextEmbedding function (Gemini path) SHALL use getProviderBaseUrl for Gemini embedding URL construction
3. THE getTextEmbedding function (OpenAI path) SHALL use getProviderBaseUrl for OpenAI embedding URL construction
4. THE summarizeConversation function (tenant Gemini key path) SHALL use getProviderBaseUrl instead of hardcoded URL
5. THE classifyIntent function (Gemini tenant key path) SHALL use getProviderBaseUrl instead of hardcoded URL
6. THE main AI call (Gemini tenant key path at index.ts:4266) SHALL use getProviderBaseUrl instead of hardcoded URL
7. ALL hardcoded `https://generativelanguage.googleapis.com/v1beta/` and `https://api.openai.com/v1/` URLs SHALL be replaced with getProviderBaseUrl lookups

### Requirement 36: Structured Error Response Format

**User Story:** As a client developer, I want consistent structured error responses from the Edge Function, so that I can parse and display errors reliably.

#### Acceptance Criteria

1. THE Edge_Function SHALL return errors in a consistent JSON format: `{ error: { code: string, message: string, details?: object } }`
2. THE Edge_Function SHALL return HTTP 503 when all API keys are exhausted (not 500)
3. THE Edge_Function SHALL return HTTP 429 with Retry-After header when tenant quota is exceeded (quotas are temporary limits, not authorization failures)
4. THE Edge_Function SHALL return HTTP 429 when rate limits are hit
5. THE error response SHALL include a `code` field (e.g., "NO_KEYS_AVAILABLE", "QUOTA_EXCEEDED", "PROVIDER_DISABLED", "AI_DISABLED")
6. THE error response SHALL include actionable suggestions in the `message` field
7. THE current catch-all error handler (index.ts:4782-4790) SHALL be updated to use the structured format

## Edge Cases and Error Scenarios

### Edge Case 1: All Credentials in Cooldown

- Scenario: All tenant credentials and all global credentials are in cooldown after failures
- Expected: Return error "All API keys are temporarily unavailable due to failures. Please try again later."
- Handling: Log the event, return HTTP 503, suggest retry after cooldown period

### Edge Case 2: Tenant Switches from Own Keys to Global Keys

- Scenario: Tenant sets use_own_api_keys = false after using own keys
- Expected: Immediately switch to global keys on next request
- Handling: Cache invalidation ensures use_own_api_keys flag is current

### Edge Case 3: Credential Deleted During Active Request

- Scenario: Credential is deleted while an active request is using it
- Expected: Current request completes successfully, subsequent requests use different credential
- Handling: Credential ID is captured at request start, deletion doesn't affect in-flight requests

### Edge Case 4: Monthly Token Limit Reached Mid-Request

- Scenario: Token limit is reached while processing a request
- Expected: Current request completes, subsequent requests skip that credential
- Handling: Token limit check happens before request, increment happens after

### Edge Case 5: Clock Skew Between Database and Edge Function

- Scenario: Database server and Edge Function have different system times
- Expected: Counter resets may be delayed but eventually consistent
- Handling: Use database server time (now()) for all timestamp comparisons

### Edge Case 6: Vault Decryption Failure

- Scenario: Vault secret cannot be decrypted (corrupted, deleted, permission issue)
- Expected: Treat as no available key, attempt next credential or fallback
- Handling: Log vault decryption error, continue with next available credential

### Edge Case 7: Provider Disabled During Failover

- Scenario: Fallback provider is disabled between primary failure and failover attempt
- Expected: Skip disabled provider, continue to next fallback provider
- Handling: Check is_enabled status for each provider during failover

### Edge Case 8: Model Not in Allowed Models

- Scenario: Requested model is not in credential's allowed_models array
- Expected: Skip that credential, select next credential that supports the model
- Handling: Model validation in WHERE clause of credential selection query

### Edge Case 9: Concurrent Requests Exhaust Hourly Limit

- Scenario: Multiple concurrent requests cause hourly limit to be exceeded
- Expected: Some requests may succeed, others fail with rate limit error
- Handling: Atomic counter increments, first N requests succeed, rest fail

### Edge Case 10: Zero Available Credentials After All Filters

- Scenario: All credentials are filtered out by combination of limits, cooldown, model restrictions
- Expected: Return clear error indicating why no credentials are available
- Handling: Aggregate reasons (rate limited, cooled down, model restricted) in error message

## Non-Functional Requirements

### Performance

- Key resolution SHALL complete within 100ms for 95% of requests
- Cache hit rate for tenant limits SHALL be > 90%
- Cache hit rate for global provider settings SHALL be > 95%
- Database queries SHALL use indexes for all credential lookups

### Security

- API keys SHALL be stored encrypted in Supabase Vault
- API keys SHALL never be logged or exposed in error messages
- Only last 4 characters of API keys SHALL be visible to administrators
- RPC functions SHALL use SECURITY DEFINER with explicit search_path

### Reliability

- Key resolution SHALL handle database connection failures gracefully
- Counter resets SHALL be idempotent and safe for concurrent execution
- Credential selection SHALL use row-level locking to prevent race conditions
- System SHALL continue operating when individual credentials fail

### Observability

- All key resolution failures SHALL be logged with structured data
- Credential failure events SHALL include credential_id, provider, model, error details
- Provider failover events SHALL be logged for monitoring
- Usage metrics SHALL be tracked for capacity planning

### Maintainability

- Key resolution logic SHALL be centralized in RPC functions
- Edge Function SHALL use AI_Settings_Loader module for configuration
- Database schema SHALL support adding new providers without code changes
- Configuration changes SHALL not require Edge Function redeployment
