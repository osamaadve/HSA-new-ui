# Design Document: API Key Handling System Review

## Overview

This design document specifies the architecture for the API key handling system in the AI chat RAG Edge Function. The system manages API credentials for multiple AI providers (Groq, Gemini, OpenAI, Anthropic) with support for tenant-specific keys, global fallback keys, key rotation, rate limiting, and failure handling with cooldown periods.

The system implements a hierarchical key resolution strategy where tenant-specific keys are tried first, followed by global platform keys, and finally returning an error if no keys are available. This design ensures maximum flexibility for tenants who want to use their own API keys while providing reliable fallback to platform keys.

### Key Design Goals

1. **Hierarchical Resolution**: Tenant keys → Global keys → Error
2. **Rate Limit Enforcement**: Daily, hourly, and monthly limits per credential
3. **Automatic Failover**: Provider-level failover when primary provider is exhausted
4. **Key Rotation**: Priority-based round-robin selection among multiple keys
5. **Failure Handling**: Automatic cooldown periods for failed credentials
6. **Security**: Encrypted storage in Supabase Vault with minimal exposure
7. **Performance**: Caching and optimized database queries
8. **Observability**: Comprehensive logging for monitoring and debugging

### System Context

The API key handling system operates within the Supabase Edge Function environment and interacts with:

- **Database Tables**: `tenant_ai_credentials`, `global_ai_credentials`, `global_ai_provider_settings`, `tenant_ai_limits`
- **Supabase Vault**: Encrypted storage for API keys
- **Edge Function**: `ai-chat-rag` function that processes AI chat requests
- **AI Providers**: Groq, Gemini, OpenAI, Anthropic APIs

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Edge Function"
        Handler[Request Handler]
        Loader[AI Settings Loader]
        KeyResolver[Key Resolution Logic]
    end

    subgraph "Database Layer"
        TenantLimits[tenant_ai_limits]
        TenantCreds[tenant_ai_credentials]
        GlobalCreds[global_ai_credentials]
        GlobalProviders[global_ai_provider_settings]
        Vault[Supabase Vault]
    end

    subgraph "AI Providers"
        Groq[Groq API]
        Gemini[Gemini API]
        OpenAI[OpenAI API]
        Anthropic[Anthropic API]
    end

    Handler --> Loader
    Loader --> KeyResolver
    KeyResolver --> TenantLimits
    KeyResolver --> TenantCreds
    KeyResolver --> GlobalCreds
    KeyResolver --> GlobalProviders
    TenantCreds --> Vault
    GlobalCreds --> Vault

    Handler --> Groq
    Handler --> Gemini
    Handler --> OpenAI
    Handler --> Anthropic
```

### Key Resolution Flow

```mermaid
sequenceDiagram
    participant EF as Edge Function
    participant Loader as AI Settings Loader
    participant DB as Database (RPC)
    participant Vault as Supabase Vault
    participant AI as AI Provider

    EF->>Loader: loadAIConfig(tenantId, channel)
    Loader->>DB: get_tenant_ai_limits(tenantId)
    DB-->>Loader: limits (use_own_api_keys flag)

    alt use_own_api_keys = true
        Loader->>DB: get_tenant_api_key(tenantId, provider, model)
        DB->>Vault: decrypt API key
        Vault-->>DB: decrypted key
        DB-->>Loader: {apiKey, credentialId, useGlobalKeys}

        alt useGlobalKeys = false
            Loader-->>EF: tenant key
        else useGlobalKeys = true
            Loader->>DB: get_global_api_key(provider, model)
            DB->>Vault: decrypt global key
            Vault-->>DB: decrypted key
            DB-->>Loader: {apiKey, credentialId}
            Loader-->>EF: global key
        end
    else use_own_api_keys = false
        Loader->>DB: get_global_api_key(provider, model)
        DB->>Vault: decrypt global key
        Vault-->>DB: decrypted key
        DB-->>Loader: {apiKey, credentialId}
        Loader-->>EF: global key
    end

    EF->>AI: API request with key

    alt request succeeds
        AI-->>EF: response
        EF->>DB: increment_ai_usage(tokens)
    else request fails
        AI-->>EF: error
        EF->>DB: mark_credential_failed(credentialId, cooldownMs)
    end
```

### Provider Failover Flow

```mermaid
flowchart TD
    Start[Incoming Request] --> LoadConfig[Load Tenant Config]
    LoadConfig --> CheckPrimary{Primary Provider<br/>Enabled?}

    CheckPrimary -->|Yes| TryPrimary[Try Primary Provider Key]
    CheckPrimary -->|No| CheckFallback{Fallback<br/>Enabled?}

    TryPrimary --> PrimarySuccess{Key<br/>Available?}
    PrimarySuccess -->|Yes| UseKey[Use Key for Request]
    PrimarySuccess -->|No| CheckFallback

    CheckFallback -->|Yes| GetFallbackList[Get Fallback Provider Order]
    CheckFallback -->|No| Error[Return Error:<br/>No Keys Available]

    GetFallbackList --> NextFallback[Next Provider in List]
    NextFallback --> FallbackEnabled{Provider<br/>Enabled?}

    FallbackEnabled -->|Yes| TryFallback[Try Fallback Provider Key]
    FallbackEnabled -->|No| MoreFallbacks{More<br/>Fallbacks?}

    TryFallback --> FallbackSuccess{Key<br/>Available?}
    FallbackSuccess -->|Yes| UseKey
    FallbackSuccess -->|No| MoreFallbacks

    MoreFallbacks -->|Yes| NextFallback
    MoreFallbacks -->|No| Error

    UseKey --> MakeRequest[Make AI API Request]
    MakeRequest --> RequestSuccess{Request<br/>Succeeds?}

    RequestSuccess -->|Yes| IncrementUsage[Increment Usage Counters]
    RequestSuccess -->|No| MarkFailed[Mark Credential Failed<br/>Set Cooldown]

    IncrementUsage --> Return[Return Response]
    MarkFailed --> Error
```

## Components and Interfaces

### 1. AI Settings Loader Module

**Location**: `supabase/functions/ai-chat-rag/ai-settings-loader.ts`

**Responsibilities**:

- Load tenant AI configuration from database
- Resolve API keys using hierarchical strategy
- Cache configuration to reduce database queries
- Handle provider failover logic
- Track credential usage and failures

**Key Functions**:

```typescript
// Load global provider configuration (cached 5 minutes)
async function loadGlobalProviders(supabase): Promise<GlobalProviderConfig[]>;

// Check if provider is globally enabled
function isProviderEnabled(providers, providerName): boolean;

// Check if model is available for provider
function isModelAvailable(providers, providerName, modelName): boolean;

// Get API base URL override from global settings
function getProviderBaseUrl(providers, providerName): string | null;

// Load tenant AI limits (cached 1 minute)
async function loadTenantAILimits(
  supabase,
  tenantId,
): Promise<TenantAILimits | null>;

// Get API key for provider (tenant or global)
async function getApiKey(
  supabase,
  tenantId,
  provider,
  model,
): Promise<ApiKeyResult>;

// Get global API key when tenant keys unavailable
async function getGlobalApiKey(
  supabase,
  provider,
  model,
): Promise<ApiKeyResult>;

// Mark credential as failed with cooldown
async function markCredentialFailed(
  supabase,
  credentialId,
  cooldownMs,
): Promise<void>;

// Mark global credential as failed
async function markGlobalCredentialFailed(
  supabase,
  credentialId,
  cooldownMs,
): Promise<void>;

// Check tenant quota before request
async function checkQuota(supabase, tenantId): Promise<QuotaCheckResult>;

// Increment usage counters after request
async function incrementUsage(supabase, tenantId, options): Promise<boolean>;
```

### 2. Database RPC Functions

**Location**: `supabase/migrations/20260228_ai_platform_customization_settings.sql`

#### get_tenant_api_key(p_tenant_id, p_provider, p_model)

**Purpose**: Retrieve an available tenant API key with rate limit enforcement

**Logic**:

1. Reset stale counters (daily, hourly, monthly)
2. Filter credentials by:
   - `is_active = true`
   - `vault_secret_id IS NOT NULL`
   - `cooldown_until IS NULL OR cooldown_until <= now()`
   - `requests_today < daily_request_limit` (if limit set)
   - `requests_this_hour < hourly_request_limit` (if limit set)
   - `tokens_used_this_month < monthly_token_limit` (if limit set)
   - `p_model = ANY(allowed_models)` (if models restricted)
3. Order by `priority ASC, last_used_at NULLS FIRST`
4. Select first credential
5. Increment `requests_today` and `requests_this_hour`
6. Update `last_used_at` timestamp
7. Decrypt API key from vault
8. Return `{apiKey, credentialId, useGlobalKeys, reason}`

**Returns**:

- `useGlobalKeys = false` with `apiKey` if tenant key found
- `useGlobalKeys = true` with `reason` if no tenant keys available

#### get_global_api_key(p_provider, p_model)

**Purpose**: Retrieve an available global API key with rate limit enforcement

**Logic**: Same as `get_tenant_api_key` but queries `global_ai_credentials` table

**Returns**:

- `{apiKey, credentialId}` if global key found
- `{apiKey: null, reason}` if no global keys available

#### mark_credential_failed(p_credential_id, p_cooldown_ms)

**Purpose**: Mark a tenant credential as failed and set cooldown period

**Logic**:

1. Update `tenant_ai_credentials` SET:
   - `cooldown_until = now() + (p_cooldown_ms || ' milliseconds')::interval`
   - `failure_count = failure_count + 1`
   - `last_failed_at = now()`
2. WHERE `id = p_credential_id`

#### mark_global_credential_failed(p_credential_id, p_cooldown_ms)

**Purpose**: Mark a global credential as failed and set cooldown period

**Logic**: Same as `mark_credential_failed` but updates `global_ai_credentials` table

#### get_global_ai_providers()

**Purpose**: Retrieve global provider configuration

**Returns**: Array of provider configs with `isEnabled`, `apiBaseUrl`, `availableModels`, etc.

### 3. Edge Function Request Handler

**Location**: `supabase/functions/ai-chat-rag/index.ts`

**Responsibilities**:

- Receive incoming chat requests
- Load AI configuration for tenant
- Resolve API key for selected provider
- Make API request to AI provider
- Handle failures and retry with failover
- Track usage and update counters
- Return response to client

**Key Logic**:

```typescript
// Pseudo-code for request handling
async function handleRequest(request) {
  const { tenantId, channelType, message } = await request.json();

  // 1. Load configuration
  const config = await loadAIConfig(supabase, tenantId, channelType);
  const globalProviders = await loadGlobalProviders(supabase);

  // 2. Check quota
  const quota = await checkQuota(supabase, tenantId);
  if (!quota.canSend) {
    return error(403, quota.reason);
  }

  // 3. Determine provider and model
  let provider = config.limits.primaryAiProvider;
  let model = getModelForProvider(config, provider);

  // 4. Check if provider is enabled
  if (!isProviderEnabled(globalProviders, provider)) {
    if (config.limits.fallbackEnabled) {
      provider = getNextFallbackProvider(config, globalProviders);
      model = getModelForProvider(config, provider);
    } else {
      return error(503, "Primary provider disabled");
    }
  }

  // 5. Resolve API key
  const keyResult = await getApiKey(supabase, tenantId, provider, model);

  if (keyResult.useGlobalKeys) {
    // Try global keys
    const globalKeyResult = await getGlobalApiKey(supabase, provider, model);
    if (!globalKeyResult.apiKey) {
      // Try failover providers
      if (config.limits.fallbackEnabled) {
        return tryFallbackProviders(config, globalProviders);
      }
      return error(503, globalKeyResult.reason);
    }
    keyResult.apiKey = globalKeyResult.apiKey;
    keyResult.credentialId = globalKeyResult.credentialId;
    keyResult.isGlobal = true;
  }

  // 6. Make AI request
  try {
    const response = await callAIProvider(
      provider,
      model,
      keyResult.apiKey,
      message,
    );

    // 7. Track usage
    await incrementUsage(supabase, tenantId, {
      messages: 1,
      tokens: response.usage.totalTokens,
    });

    return success(response);
  } catch (error) {
    // 8. Handle failure
    if (keyResult.isGlobal) {
      await markGlobalCredentialFailed(
        supabase,
        keyResult.credentialId,
        config.limits.keyCooldownMs,
      );
    } else {
      await markCredentialFailed(
        supabase,
        keyResult.credentialId,
        config.limits.keyCooldownMs,
      );
    }

    // Try failover if enabled
    if (config.limits.fallbackEnabled) {
      return tryFallbackProviders(config, globalProviders);
    }

    return error(503, "AI request failed");
  }
}
```

## Data Models

### tenant_ai_credentials Table

```sql
CREATE TABLE tenant_ai_credentials (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),

  -- Provider identification
  provider text NOT NULL CHECK (provider IN ('gemini', 'groq', 'openai', 'anthropic', 'embedding')),

  -- Credential details
  vault_secret_id uuid,              -- Reference to vault.secrets
  api_key_hint text,                 -- Last 4 chars (e.g., "...xK7m")
  key_name text,                     -- Human-readable name

  -- Rotation support
  priority integer NOT NULL DEFAULT 1,  -- Lower = higher priority
  is_active boolean NOT NULL DEFAULT true,

  -- Rate limit tracking
  requests_today integer NOT NULL DEFAULT 0,
  requests_this_hour integer NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  last_failed_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  cooldown_until timestamptz,

  -- Usage limits
  daily_request_limit integer,       -- NULL = unlimited
  hourly_request_limit integer,      -- NULL = unlimited
  monthly_token_limit integer,       -- NULL = unlimited
  tokens_used_this_month integer NOT NULL DEFAULT 0,

  -- Model restrictions
  allowed_models text[],             -- NULL = all models

  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  last_reset_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tenant_ai_credentials_unique UNIQUE(tenant_id, provider, priority)
);
```

### global_ai_credentials Table

Same structure as `tenant_ai_credentials` but without `tenant_id` (platform-wide keys).

### global_ai_provider_settings Table

```sql
CREATE TABLE global_ai_provider_settings (
  id uuid PRIMARY KEY,
  provider text NOT NULL UNIQUE,

  -- Provider status
  is_enabled boolean NOT NULL DEFAULT true,
  is_default_fallback boolean NOT NULL DEFAULT false,

  -- API configuration
  api_base_url text,                 -- Custom base URL override
  api_version text,

  -- Default models
  default_chat_model text NOT NULL,
  default_embedding_model text,
  available_models text[] NOT NULL DEFAULT ARRAY[]::text[],

  -- Rate limiting (platform-wide)
  requests_per_minute_limit integer,
  requests_per_day_limit integer,
  tokens_per_minute_limit integer,

  -- Cost tracking
  cost_per_1k_input_tokens numeric(10,6),
  cost_per_1k_output_tokens numeric(10,6),

  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### tenant_ai_limits Table

```sql
CREATE TABLE tenant_ai_limits (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id),

  -- API key strategy
  use_own_api_keys boolean NOT NULL DEFAULT false,

  -- Provider configuration
  primary_ai_provider text NOT NULL DEFAULT 'groq',
  fallback_enabled boolean NOT NULL DEFAULT true,
  fallback_provider_order text[] NOT NULL DEFAULT ARRAY['groq', 'gemini'],

  -- Model names
  groq_model text NOT NULL DEFAULT 'llama-3.3-70b-versatile',
  gemini_model text NOT NULL DEFAULT 'gemini-2.0-flash',
  openai_model text NOT NULL DEFAULT 'gpt-4o-mini',
  anthropic_model text NOT NULL DEFAULT 'claude-3-haiku-20240307',

  -- Retry & Failover
  max_retries integer NOT NULL DEFAULT 3,
  initial_retry_delay_ms integer NOT NULL DEFAULT 1000,
  key_cooldown_ms integer NOT NULL DEFAULT 300000,  -- 5 minutes

  -- Quotas
  messages_per_day integer,          -- NULL = unlimited
  messages_per_month integer,        -- NULL = unlimited
  ai_tokens_per_month integer,       -- NULL = unlimited

  -- Usage tracking
  messages_today integer NOT NULL DEFAULT 0,
  messages_this_month integer NOT NULL DEFAULT 0,
  tokens_this_month integer NOT NULL DEFAULT 0,
  last_daily_reset timestamptz NOT NULL DEFAULT now(),
  last_monthly_reset timestamptz NOT NULL DEFAULT now(),

  -- Status
  ai_enabled boolean NOT NULL DEFAULT true,
  suspended_until timestamptz,
  suspension_reason text,

  -- ... other configuration fields
);
```

### Key Data Structures

```typescript
interface ApiKeyResult {
  useGlobalKeys: boolean; // true = need to try global keys
  apiKey?: string; // Decrypted API key
  credentialId?: string; // UUID for failure tracking
  reason?: string; // Why no key available
}

interface GlobalProviderConfig {
  provider: string;
  isEnabled: boolean;
  isDefaultFallback: boolean;
  apiBaseUrl: string | null;
  apiVersion: string | null;
  defaultChatModel: string;
  defaultEmbeddingModel: string | null;
  availableModels: string[];
}

interface QuotaCheckResult {
  canSend: boolean;
  reason?: string;
  limit?: number;
  used?: number;
  dailyRemaining?: number | null;
  monthlyRemaining?: number | null;
  tokensRemaining?: number | null;
  suspendedUntil?: string;
}
```

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Acceptance Criteria Testing Prework

Before defining correctness properties, I analyzed each acceptance criterion to determine testability:

**Requirement 1: API Key Resolution Hierarchy**

1.1 WHEN a tenant has use_own_api_keys = true AND has active tenant credentials, THE Edge_Function SHALL use tenant-specific API keys
Thoughts: This is a rule that should apply to all tenants with this configuration. We can generate random tenants with use_own_api_keys=true and active credentials, call the key resolution function, and verify it returns tenant keys.
Testable: yes - property

1.2 WHEN a tenant has use_own_api_keys = false, THE Edge_Function SHALL use global platform API keys
Thoughts: This is a universal rule. For any tenant with use_own_api_keys=false, the system should use global keys.
Testable: yes - property

1.3 WHEN a tenant has use_own_api_keys = true BUT has no available tenant credentials, THE Edge_Function SHALL fall back to global platform API keys
Thoughts: This is a fallback behavior that should hold for all tenants in this state.
Testable: yes - property

1.4 WHEN no tenant credentials AND no global credentials are available, THE Edge_Function SHALL return an error indicating no API keys available
Thoughts: This is an error condition that should be consistent across all cases where no keys exist.
Testable: yes - property

1.5-1.8: These are implementation details about which functions to call, not behavioral properties.
Testable: no

**Requirement 2: Provider Enable/Disable Status**

2.1 THE Edge_Function SHALL load global provider settings from global_ai_provider_settings table
Thoughts: This is an implementation detail about data loading.
Testable: no

2.2 WHEN a provider has is_enabled = false, THE Edge_Function SHALL skip that provider during key resolution
Thoughts: This is a universal rule - for any disabled provider, it should be skipped.
Testable: yes - property

2.3-2.7: Implementation details about checking status and caching.
Testable: no

**Requirement 3: Key Rotation with Priority-Based Selection**

3.1 WHEN multiple credentials exist for a provider, THE RPC_Function SHALL select the credential with the lowest priority value (highest priority)
Thoughts: This is a selection rule that should hold for any set of credentials. We can generate random credential sets and verify the lowest priority is selected.
Testable: yes - property

3.2 WHEN multiple credentials have the same priority, THE RPC_Function SHALL select the credential with the oldest last_used_at timestamp
Thoughts: This is a tie-breaking rule that should be consistent.
Testable: yes - property

3.3 WHEN a credential has never been used (last_used_at IS NULL), THE RPC_Function SHALL prioritize it over used credentials with the same priority
Thoughts: This is a specific ordering rule.
Testable: yes - property

3.4-3.7: These are about updating counters after selection, which are side effects.
Testable: no (but covered by usage tracking properties)

**Requirement 4: Daily Request Limit Enforcement**

4.1 WHEN a credential has daily_request_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where requests_today >= daily_request_limit
Thoughts: This is a filtering rule that should apply to all credentials. We can generate credentials with various limits and verify those at/over limit are excluded.
Testable: yes - property

4.2 WHEN a credential has daily_request_limit IS NULL, THE RPC_Function SHALL treat it as unlimited daily requests
Thoughts: This is a rule about NULL handling - credentials with NULL limits should never be filtered out for this reason.
Testable: yes - property

4.3-4.7: These are about counter reset logic and tracking, which are implementation details.
Testable: no (but reset logic should be tested as idempotent property)

**Requirement 5: Hourly Request Limit Enforcement**

5.1 WHEN a credential has hourly_request_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where requests_this_hour >= hourly_request_limit
Thoughts: Similar to daily limits, this is a filtering rule.
Testable: yes - property

5.2 WHEN a credential has hourly_request_limit IS NULL, THE RPC_Function SHALL treat it as unlimited hourly requests
Thoughts: NULL handling rule.
Testable: yes - property

5.3-5.6: Counter reset and increment logic.
Testable: no

**Requirement 6: Monthly Token Limit Enforcement**

6.1 WHEN a credential has monthly_token_limit IS NOT NULL, THE RPC_Function SHALL exclude credentials where tokens_used_this_month >= monthly_token_limit
Thoughts: Filtering rule for token limits.
Testable: yes - property

6.2 WHEN a credential has monthly_token_limit IS NULL, THE RPC_Function SHALL treat it as unlimited monthly tokens
Thoughts: NULL handling rule.
Testable: yes - property

6.3-6.7: Counter reset and increment logic.
Testable: no

**Requirement 7: Model Restriction Validation**

7.1 WHEN a credential has allowed_models IS NOT NULL, THE RPC_Function SHALL exclude credentials where the requested model is not in allowed_models array
Thoughts: This is a filtering rule based on model restrictions.
Testable: yes - property

7.2 WHEN a credential has allowed_models IS NULL, THE RPC_Function SHALL allow the credential for any model
Thoughts: NULL handling - no restrictions.
Testable: yes - property

7.3-7.6: Implementation details.
Testable: no

**Requirement 8: Cooldown Period Handling**

8.1 WHEN a credential has cooldown_until IS NOT NULL AND cooldown_until > now(), THE RPC_Function SHALL exclude that credential from selection
Thoughts: Filtering rule for cooled-down credentials.
Testable: yes - property

8.2 WHEN a credential has cooldown_until IS NULL OR cooldown_until <= now(), THE RPC_Function SHALL include that credential in selection
Thoughts: Inverse of 8.1 - credentials not in cooldown should be available.
Testable: yes - property

8.3-8.8: Implementation details about marking failures.
Testable: no

**Requirement 9: Active Status Validation**

9.1 THE RPC_Function SHALL exclude credentials where is_active = false from selection
Thoughts: Filtering rule for inactive credentials.
Testable: yes - property

9.2 THE RPC_Function SHALL include credentials where is_active = true in selection
Thoughts: Active credentials should be available (if they pass other filters).
Testable: yes - property

9.3-9.6: Implementation details.
Testable: no

**Requirement 10: Vault Secret Validation**

10.1 THE RPC_Function SHALL exclude credentials where vault_secret_id IS NULL from selection
Thoughts: Filtering rule - credentials without vault secrets are invalid.
Testable: yes - property

10.2 THE RPC_Function SHALL include credentials where vault_secret_id IS NOT NULL in selection
Thoughts: Credentials with vault secrets should be available (if they pass other filters).
Testable: yes - property

10.3-10.6: Implementation details about decryption.
Testable: no

**Requirement 11: Credential ID Tracking for Failure Reporting**

11.1-11.7: These are all about returning and tracking credential IDs, which are implementation details.
Testable: no

**Requirement 12: Error Handling for Exhausted Keys**

12.1-12.7: These are about error message formatting and HTTP status codes, which are implementation details.
Testable: no (but we can test that errors are returned when all keys exhausted)

**Requirement 13: Provider Failover Support**

13.1 WHEN the primary provider has no available keys, THE Edge_Function SHALL attempt fallback providers if fallback_enabled = true
Thoughts: This is a failover behavior that should be consistent.
Testable: yes - property

13.2-13.7: Implementation details about failover order and logging.
Testable: no

**Requirement 14-30**: Most of these are about configuration loading, usage tracking, error logging, and UI display, which are implementation details or integration concerns rather than core correctness properties.

### Property Reflection

After analyzing all acceptance criteria, I identified the following testable properties. Now I'll check for redundancy:

- Properties 4.1 and 5.1 and 6.1 (rate limit filtering) can be combined into a single comprehensive property about rate limit enforcement
- Properties 4.2, 5.2, 6.2 (NULL limit handling) can be combined into a single property about unlimited credentials
- Properties 8.1 and 8.2 are inverses - we only need one property about cooldown filtering
- Properties 9.1 and 9.2 are inverses - we only need one property about active status filtering
- Properties 10.1 and 10.2 are inverses - we only need one property about vault secret validation

After consolidation, here are the unique correctness properties:

### Property 1: Hierarchical Key Resolution - Tenant Keys First

_For any_ tenant with `use_own_api_keys = true` and at least one available tenant credential (active, not cooled down, within limits, with vault secret), the key resolution function should return a tenant credential, not a global credential.

**Validates: Requirements 1.1**

### Property 2: Hierarchical Key Resolution - Global Keys When Configured

_For any_ tenant with `use_own_api_keys = false`, the key resolution function should attempt to use global credentials, regardless of whether tenant credentials exist.

**Validates: Requirements 1.2**

### Property 3: Hierarchical Key Resolution - Fallback to Global

_For any_ tenant with `use_own_api_keys = true` but no available tenant credentials, the key resolution function should fall back to global credentials.

**Validates: Requirements 1.3**

### Property 4: Error When All Keys Exhausted

_For any_ provider and model combination, when no tenant credentials and no global credentials are available (all filtered out or don't exist), the key resolution function should return an error indicating no keys available.

**Validates: Requirements 1.4, 12.2**

### Property 5: Disabled Providers Are Skipped

_For any_ provider with `is_enabled = false` in global settings, the key resolution function should not return credentials for that provider, even if credentials exist.

**Validates: Requirements 2.2**

### Property 6: Priority-Based Selection

_For any_ set of available credentials for a provider, the key resolution function should select the credential with the lowest priority value (highest priority).

**Validates: Requirements 3.1**

### Property 7: Tie-Breaking by Last Used Timestamp

_For any_ set of credentials with the same priority value, the key resolution function should select the credential with the oldest `last_used_at` timestamp, with NULL timestamps prioritized first.

**Validates: Requirements 3.2, 3.3**

### Property 8: Rate Limit Enforcement

_For any_ credential with non-NULL rate limits (`daily_request_limit`, `hourly_request_limit`, or `monthly_token_limit`), the key resolution function should exclude that credential when its usage counters (`requests_today`, `requests_this_hour`, `tokens_used_this_month`) are greater than or equal to the respective limits.

**Validates: Requirements 4.1, 5.1, 6.1**

### Property 9: Unlimited Credentials Never Rate Limited

_For any_ credential with NULL values for all rate limit fields (`daily_request_limit`, `hourly_request_limit`, `monthly_token_limit`), the key resolution function should never exclude that credential due to rate limiting, regardless of usage counter values.

**Validates: Requirements 4.2, 5.2, 6.2**

### Property 10: Model Restriction Enforcement

_For any_ credential with a non-NULL `allowed_models` array and any requested model, the key resolution function should exclude that credential if the requested model is not in the `allowed_models` array.

**Validates: Requirements 7.1**

### Property 11: Unrestricted Models

_For any_ credential with `allowed_models = NULL` and any requested model, the key resolution function should not exclude that credential based on model restrictions.

**Validates: Requirements 7.2**

### Property 12: Cooldown Period Exclusion

_For any_ credential with `cooldown_until` set to a future timestamp (greater than current time), the key resolution function should exclude that credential from selection.

**Validates: Requirements 8.1**

### Property 13: Active Status Filtering

_For any_ credential with `is_active = false`, the key resolution function should exclude that credential from selection, regardless of other conditions.

**Validates: Requirements 9.1**

### Property 14: Vault Secret Requirement

_For any_ credential with `vault_secret_id = NULL`, the key resolution function should exclude that credential from selection, as it has no actual API key.

**Validates: Requirements 10.1**

### Property 15: Provider Failover Activation

_For any_ tenant with `fallback_enabled = true` and a primary provider that has no available keys, the system should attempt to resolve keys from providers in the `fallback_provider_order` array, in order, until a key is found or all fallback providers are exhausted.

**Validates: Requirements 13.1**

### Property 16: Counter Reset Idempotence (Daily)

_For any_ credential, resetting the daily counter (`requests_today = 0`) multiple times on the same day should result in the same state as resetting it once - the counter should be 0 and `last_reset_at` should be set to the current date.

**Validates: Requirements 27.1, 27.5**

### Property 17: Counter Reset Idempotence (Hourly)

_For any_ credential, resetting the hourly counter (`requests_this_hour = 0`) multiple times within the same hour should result in the same state as resetting it once - the counter should be 0.

**Validates: Requirements 27.2, 27.5**

### Property 18: Counter Reset Idempotence (Monthly)

_For any_ credential, resetting the monthly counter (`tokens_used_this_month = 0`) multiple times in the same month should result in the same state as resetting it once - the counter should be 0 and `last_reset_at` month should match the current month.

**Validates: Requirements 27.3, 27.5**

### Property 19: Usage Counters Never Exceed Limits (Metamorphic)

_For any_ credential with defined rate limits, after any sequence of operations (selections, increments, resets), the usage counters should never exceed their respective limits: `requests_today <= daily_request_limit`, `requests_this_hour <= hourly_request_limit`, `tokens_used_this_month <= monthly_token_limit`.

**Validates: Requirements 28.1, 28.2, 28.3**

### Property 20: Available Credentials Subset (Metamorphic)

_For any_ query to the key resolution function, the number of credentials returned as available should be less than or equal to the total number of credentials in the database for that tenant/provider combination: `len(available_credentials) <= len(total_credentials)`.

**Validates: Requirements 28.6**

## Discovered Gaps (Post-Review Additions)

### Gap 1: Request-Scoped API Key Cache

**Problem**: The current code calls `getApiKey()` 3-5 times per request (embedding, intent classification, main chat, ticket analysis). Each call increments `requests_today`/`requests_this_hour` in the DB, artificially inflating rate limit counters.

**Solution**: Introduce a request-scoped `Map<string, ApiKeyResult>` that caches the resolved key per provider for the duration of a single HTTP request. The map is created at request start and discarded after the response is sent.

```typescript
// Request-scoped cache (created per request, not module-level)
interface RequestKeyCache {
  keys: Map<string, ApiKeyResult>; // keyed by "provider:model"
  get(provider: string, model?: string): ApiKeyResult | undefined;
  set(provider: string, model: string | undefined, result: ApiKeyResult): void;
}
```

**Affected call sites** (index.ts):

- Line 3487: Embedding key resolution
- Line 3827: Intent classification key resolution
- Line 4247: Main AI call key resolution
- Line 4603-4607: Ticket analysis key resolution (gemini + groq)

**Validates: Requirement 33**

### Gap 2: Hardcoded URLs Must Use getProviderBaseUrl

**Problem**: Several call sites use hardcoded Gemini/OpenAI URLs instead of `getProviderBaseUrl()`, contradicting Requirement 30/35.

**Affected locations**:

1. `fetchGeminiWithKeyRotation` (index.ts:2304) — hardcodes `https://generativelanguage.googleapis.com/v1beta/`
2. `getTextEmbedding` Gemini path (index.ts:588) — hardcodes Gemini URL
3. `getTextEmbedding` OpenAI path (index.ts:554) — hardcodes `https://api.openai.com/v1/embeddings`
4. `summarizeConversation` tenant key path (index.ts:2019) — hardcodes Gemini URL
5. `classifyIntent` Gemini tenant key path (index.ts:1861) — hardcodes Gemini URL
6. Main AI call Gemini tenant key path (index.ts:4266) — hardcodes Gemini URL

**Solution**: All these functions need access to `globalProviders` (or the resolved base URL) as a parameter. `fetchGeminiWithKeyRotation` should accept an optional `baseUrl` parameter.

**Validates: Requirement 35**

### Gap 3: callOpenAICompatible Does Not Return Token Usage

**Problem**: `callOpenAICompatible` (ai-settings-loader.ts:1075) returns `string | null`, discarding `data.usage` from the response. This makes accurate token tracking impossible for Groq and OpenAI providers.

**Solution**: Change the return type to `{ text: string | null, usage?: { prompt_tokens: number, completion_tokens: number, total_tokens: number } }`. All callers must be updated.

**Validates: Requirement 32**

### Gap 4: Embedding Calls Skip Provider-Enabled Check

**Problem**: `getTextEmbedding` (index.ts:522) does not check `isProviderEnabled()` before making Gemini or OpenAI embedding calls. If a provider is disabled globally, embedding calls will still be attempted and fail.

**Solution**: Pass `globalProviders` to `getTextEmbedding` (or a simple `isEnabled` flag) and check before attempting the call. If the embedding provider is disabled, return null immediately and let the caller handle gracefully (skip KB search).

**Validates: Requirement 34**

### Gap 5: Sub-Call Token Usage Not Tracked

**Problem**: The current token tracking at index.ts:4703-4705 only estimates tokens from the main assistant message: `Math.ceil(assistantMessage.length / charsPerToken)`. Tokens consumed by embeddings, intent classification, ticket analysis, and summarization are not counted.

**Solution**: Accumulate a `totalTokensUsed` counter throughout the request lifecycle. Each sub-call that consumes tokens should add to this counter. The final `incrementUsage` call should use this accumulated value.

```typescript
let totalTokensUsed = 0
// After each AI sub-call:
totalTokensUsed += subCallUsage?.total_tokens ?? estimateTokens(responseLength)
// Final tracking:
incrementUsage(supabase, tenant_id, { messages: 1, tokens: totalTokensUsed, ... })
```

**Validates: Requirement 31**

## Error Handling

### Error Categories

1. **No Keys Available**
   - All credentials filtered out by rate limits, cooldown, or model restrictions
   - No credentials exist for provider
   - All providers disabled
   - Return: HTTP 503 with descriptive reason

2. **Vault Decryption Failure**
   - Vault secret cannot be decrypted
   - Vault secret deleted or corrupted
   - Handle: Log error, skip credential, try next available

3. **Database Connection Failure**
   - Cannot connect to database
   - RPC function timeout
   - Handle: Return HTTP 500, log error, suggest retry

4. **Quota Exceeded**
   - Tenant daily/monthly message limit reached
   - Tenant monthly token limit reached
   - Return: HTTP 403 with quota information

5. **Provider API Failure**
   - AI provider returns error (rate limit, invalid key, etc.)
   - Network timeout
   - Handle: Mark credential as failed, set cooldown, try failover

### Error Response Format

```typescript
interface ErrorResponse {
  error: {
    code: string; // e.g., "NO_KEYS_AVAILABLE", "QUOTA_EXCEEDED"
    message: string; // Human-readable error message
    details?: {
      reason?: string; // Specific reason from RPC function
      provider?: string; // Which provider failed
      quotaInfo?: {
        limit: number;
        used: number;
        remaining: number;
      };
    };
  };
}
```

### Failure Handling Strategy

1. **Credential Failure**: When an API request fails with a credential:
   - Call `mark_credential_failed()` or `mark_global_credential_failed()`
   - Set cooldown period (default 5 minutes, configurable via `key_cooldown_ms`)
   - Increment `failure_count`
   - Update `last_failed_at` timestamp

2. **Provider Failover**: When primary provider has no keys:
   - Check `fallback_enabled` flag
   - Iterate through `fallback_provider_order` array
   - For each fallback provider:
     - Check if provider is enabled globally
     - Check if model is available for provider
     - Attempt key resolution
     - If key found, use it; otherwise continue to next provider
   - If all providers exhausted, return error

3. **Retry Logic**: For transient failures:
   - Use exponential backoff (configurable via `initial_retry_delay_ms`)
   - Maximum retries (configurable via `max_retries`)
   - Only retry on specific error codes (network errors, 5xx responses)
   - Do not retry on authentication errors (401, 403)

### Logging Strategy

All errors should be logged with structured data for monitoring:

```typescript
{
  timestamp: ISO8601,
  level: "error" | "warn" | "info",
  event: "key_resolution_failed" | "provider_failover" | "credential_failed",
  tenantId: string,
  provider: string,
  model: string,
  credentialId?: string,
  reason: string,
  details: object
}
```

## Testing Strategy

### Dual Testing Approach

The API key handling system requires both unit tests and property-based tests for comprehensive coverage:

**Unit Tests** focus on:

- Specific examples of key resolution scenarios
- Edge cases (empty database, single credential, etc.)
- Error conditions (vault failure, invalid provider, etc.)
- Integration points (RPC function calls, vault decryption)
- Specific counter reset scenarios

**Property-Based Tests** focus on:

- Universal properties that hold for all inputs
- Comprehensive input coverage through randomization
- Invariant validation (rate limits never exceeded)
- Metamorphic properties (available ⊆ total)
- Round-trip properties (counter resets are idempotent)

### Property-Based Testing Configuration

**Testing Library**: Use `fast-check` for TypeScript/JavaScript property-based testing

**Test Configuration**:

- Minimum 100 iterations per property test (due to randomization)
- Each property test must reference its design document property
- Tag format: `Feature: api-key-handling-review, Property {number}: {property_text}`

**Example Property Test Structure**:

```typescript
import fc from "fast-check";

describe("Feature: api-key-handling-review", () => {
  test("Property 6: Priority-Based Selection", async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generator: array of credentials with random priorities
        fc.array(
          fc.record({
            id: fc.uuid(),
            provider: fc.constantFrom("groq", "gemini", "openai", "anthropic"),
            priority: fc.integer({ min: 1, max: 10 }),
            is_active: fc.constant(true),
            vault_secret_id: fc.uuid(),
            cooldown_until: fc.constant(null),
            requests_today: fc.integer({ min: 0, max: 50 }),
            daily_request_limit: fc.constant(100),
            // ... other fields
          }),
          { minLength: 2, maxLength: 10 },
        ),
        async (credentials) => {
          // Setup: Insert credentials into test database
          await setupTestCredentials(credentials);

          // Action: Call key resolution
          const result = await getApiKey(supabase, testTenantId, "groq", null);

          // Assert: Selected credential has lowest priority
          const selectedCred = credentials.find(
            (c) => c.id === result.credentialId,
          );
          const minPriority = Math.min(...credentials.map((c) => c.priority));
          expect(selectedCred.priority).toBe(minPriority);

          // Cleanup
          await cleanupTestCredentials();
        },
      ),
      { numRuns: 100 },
    );
  });

  test("Property 8: Rate Limit Enforcement", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          daily_request_limit: fc.integer({ min: 1, max: 100 }),
          requests_today: fc.integer({ min: 0, max: 150 }),
        }),
        async ({ daily_request_limit, requests_today }) => {
          // Setup: Create credential with specific limits
          const credential = await createTestCredential({
            daily_request_limit,
            requests_today,
            is_active: true,
            vault_secret_id: "test-vault-id",
            cooldown_until: null,
          });

          // Action: Call key resolution
          const result = await getApiKey(supabase, testTenantId, "groq", null);

          // Assert: Credential is excluded if at/over limit
          if (requests_today >= daily_request_limit) {
            expect(result.apiKey).toBeNull();
            expect(result.reason).toContain("rate limit");
          } else {
            expect(result.apiKey).toBeDefined();
          }

          // Cleanup
          await cleanupTestCredentials();
        },
      ),
      { numRuns: 100 },
    );
  });

  test("Property 16: Counter Reset Idempotence (Daily)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 100 }),
        async (initialCount) => {
          // Setup: Create credential with usage
          const credential = await createTestCredential({
            requests_today: initialCount,
            last_reset_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
          });

          // Action: Reset counter twice
          await resetDailyCounters(credential.id);
          const stateAfterFirstReset = await getCredential(credential.id);

          await resetDailyCounters(credential.id);
          const stateAfterSecondReset = await getCredential(credential.id);

          // Assert: Both resets produce same state (idempotent)
          expect(stateAfterFirstReset.requests_today).toBe(0);
          expect(stateAfterSecondReset.requests_today).toBe(0);
          expect(stateAfterFirstReset.last_reset_at).toEqual(
            stateAfterSecondReset.last_reset_at,
          );

          // Cleanup
          await cleanupTestCredentials();
        },
      ),
      { numRuns: 100 },
    );
  });
});
```

### Unit Test Coverage

Unit tests should cover:

1. **Key Resolution Scenarios**:
   - Tenant with own keys (use_own_api_keys = true)
   - Tenant using global keys (use_own_api_keys = false)
   - Fallback from tenant to global keys
   - No keys available error

2. **Rate Limiting**:
   - Daily limit reached
   - Hourly limit reached
   - Monthly token limit reached
   - Unlimited credentials (NULL limits)

3. **Filtering Logic**:
   - Inactive credentials excluded
   - Cooled-down credentials excluded
   - Credentials without vault secrets excluded
   - Model restrictions enforced

4. **Priority and Rotation**:
   - Lowest priority selected
   - Tie-breaking by last_used_at
   - NULL last_used_at prioritized

5. **Counter Resets**:
   - Daily reset when date changes
   - Hourly reset when hour changes
   - Monthly reset when month changes

6. **Error Conditions**:
   - Non-existent tenant
   - Invalid provider name
   - Vault decryption failure
   - All credentials in cooldown

7. **Provider Failover**:
   - Primary provider exhausted, fallback succeeds
   - All providers exhausted
   - Disabled providers skipped

### Integration Testing

Integration tests should verify:

1. **Database Integration**:
   - RPC functions execute correctly
   - Transactions handle concurrent requests
   - Indexes are used for queries

2. **Vault Integration**:
   - API keys encrypted and decrypted correctly
   - Vault secrets created and retrieved
   - Decryption failures handled gracefully

3. **Edge Function Integration**:
   - Configuration loaded correctly
   - Key resolution integrated with request handling
   - Usage tracking updates database
   - Failure handling marks credentials correctly

4. **End-to-End Scenarios**:
   - Complete request flow from client to AI provider
   - Failover triggered on provider failure
   - Quota enforcement prevents requests
   - Cooldown prevents repeated failures

### Performance Testing

Performance tests should validate:

1. **Key Resolution Latency**: < 100ms for 95% of requests
2. **Cache Hit Rate**: > 90% for tenant limits, > 95% for global providers
3. **Database Query Performance**: All queries use indexes
4. **Concurrent Request Handling**: No race conditions under load
