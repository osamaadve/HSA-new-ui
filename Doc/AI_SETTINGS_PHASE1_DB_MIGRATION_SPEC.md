# Phase 1: Database Migration Specification

**Purpose:** Complete all DB-level changes so the feature handles ALL production hardcoded values  
**Must be done BEFORE:** Edge function integration (Phase 2), API routes (Phase 3), UI (Phase 4)  
**Status:** ✅ COMPLETE — Migration deployed, 6 tables + 12 RPCs + 4 tier rows + 6 channel defaults

**Decisions Made (2026-03-18):**

- Column count: **23 per table** (46 total) — corrected from earlier estimate of 22
- Encryption: **Supabase Vault** — pgcrypto rejected (Supabase blocks `ALTER DATABASE SET` for `app.encryption_key`)
- Enterprise `model_temperature`: **stays at 0.70** (intentional premium flexibility)
- `upsert_tenant_ai_limits`: must use **COALESCE** pattern to prevent data loss on partial updates

**Security Fixes Applied (from external review):**

- **RLS enabled** on all 6 tables (defense-in-depth — all access goes through SECURITY DEFINER RPCs)
- **`SET search_path = public`** added to all 19 SECURITY DEFINER functions (was missing on 14)
- **`api_key_encrypted` column replaced** with `vault_secret_id uuid` referencing `vault.secrets`
- **`CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE`** added to migration

**Implementation Status: ✅ COMPLETE** — All changes applied to `20260228_add_channel_type_enum.sql`

---

## 1. NEW COLUMNS — `subscription_ai_limits` Table

Add these columns to the tier-based defaults table. Each column needs a default value matching what production currently uses.

### 1.1 Missing Feature Toggles (4 columns)

```sql
-- Context feature toggles missing from DB
enable_category_context boolean NOT NULL DEFAULT true,
enable_service_context boolean NOT NULL DEFAULT true,
enable_district_context boolean NOT NULL DEFAULT false,
enable_product_context boolean NOT NULL DEFAULT true,
```

### 1.2 Knowledge Base Search Parameters (2 columns)

```sql
-- KB search tuning (used in search_knowledge_base RPC call)
kb_match_count integer NOT NULL DEFAULT 5 CHECK (kb_match_count > 0),
kb_match_threshold numeric(3,2) NOT NULL DEFAULT 0.70 CHECK (kb_match_threshold BETWEEN 0 AND 1),
```

### 1.3 Duplicate Detection Parameters (4 columns)

```sql
-- Duplicate ticket detection tuning
duplicate_check_hours_back integer NOT NULL DEFAULT 24 CHECK (duplicate_check_hours_back > 0),
duplicate_similarity_threshold numeric(3,2) NOT NULL DEFAULT 0.40 CHECK (duplicate_similarity_threshold BETWEEN 0 AND 1),
duplicate_block_threshold numeric(3,2) NOT NULL DEFAULT 0.60 CHECK (duplicate_block_threshold BETWEEN 0 AND 1),
duplicate_block_hours integer NOT NULL DEFAULT 2 CHECK (duplicate_block_hours > 0),
```

> Note: Added `duplicate_block_hours` (the "< 2 hours" check at line 3946) — 4 columns total, not 3.

### 1.4 Context Display Limits (5 columns)

```sql
-- How many items from each catalog to include in AI prompt context
max_services_in_context integer NOT NULL DEFAULT 15 CHECK (max_services_in_context > 0),
max_districts_in_context integer NOT NULL DEFAULT 20 CHECK (max_districts_in_context > 0),
max_product_categories_in_context integer NOT NULL DEFAULT 10 CHECK (max_product_categories_in_context > 0),
max_products_per_category_in_context integer NOT NULL DEFAULT 8 CHECK (max_products_per_category_in_context > 0),
customer_profile_ticket_limit integer NOT NULL DEFAULT 5 CHECK (customer_profile_ticket_limit > 0),
```

### 1.5 Missing Cache TTLs (4 columns)

```sql
-- Cache TTLs for services, districts, products (missing from original 9)
services_cache_ttl_ms integer NOT NULL DEFAULT 900000,      -- 15 minutes
districts_cache_ttl_ms integer NOT NULL DEFAULT 1800000,     -- 30 minutes
products_cache_ttl_ms integer NOT NULL DEFAULT 900000,       -- 15 minutes
multi_problem_cache_ttl_ms integer NOT NULL DEFAULT 1800000, -- 30 minutes (was sharing problem_cache_ttl_ms)
```

### 1.6 Summarization Config (1 column)

```sql
-- Max characters for conversation summary output
summary_max_chars integer NOT NULL DEFAULT 500 CHECK (summary_max_chars > 0),
```

### 1.7 Embedding Config (1 column)

```sql
-- Max input text length for embedding API calls
embedding_max_input_chars integer NOT NULL DEFAULT 2000 CHECK (embedding_max_input_chars > 0),
```

### 1.8 Multi-Problem Detection Config (1 column)

```sql
-- Minimum confidence to consider a detected problem significant
multi_problem_confidence_threshold numeric(3,2) NOT NULL DEFAULT 0.30 CHECK (multi_problem_confidence_threshold BETWEEN 0 AND 1),
```

### 1.9 Ticket Analysis Config (1 column)

```sql
-- Minimum messages in conversation before ticket analysis runs
min_messages_for_ticket_analysis integer NOT NULL DEFAULT 3 CHECK (min_messages_for_ticket_analysis > 0),
```

### TOTAL: 23 new columns in `subscription_ai_limits`

---

## 2. NEW COLUMNS — `tenant_ai_limits` Table

Add corresponding `_override` columns for every new `subscription_ai_limits` column above. All nullable (NULL = use tier default).

### 2.1 Feature Toggle Overrides (4 columns)

```sql
enable_category_context_override boolean,
enable_service_context_override boolean,
enable_district_context_override boolean,
enable_product_context_override boolean,
```

### 2.2 KB Search Overrides (2 columns)

```sql
kb_match_count_override integer CHECK (kb_match_count_override IS NULL OR kb_match_count_override > 0),
kb_match_threshold_override numeric(3,2) CHECK (kb_match_threshold_override IS NULL OR kb_match_threshold_override BETWEEN 0 AND 1),
```

### 2.3 Duplicate Detection Overrides (4 columns)

```sql
duplicate_check_hours_back_override integer CHECK (duplicate_check_hours_back_override IS NULL OR duplicate_check_hours_back_override > 0),
duplicate_similarity_threshold_override numeric(3,2) CHECK (duplicate_similarity_threshold_override IS NULL OR duplicate_similarity_threshold_override BETWEEN 0 AND 1),
duplicate_block_threshold_override numeric(3,2) CHECK (duplicate_block_threshold_override IS NULL OR duplicate_block_threshold_override BETWEEN 0 AND 1),
duplicate_block_hours_override integer CHECK (duplicate_block_hours_override IS NULL OR duplicate_block_hours_override > 0),
```

### 2.4 Context Display Limit Overrides (5 columns)

```sql
max_services_in_context_override integer CHECK (max_services_in_context_override IS NULL OR max_services_in_context_override > 0),
max_districts_in_context_override integer CHECK (max_districts_in_context_override IS NULL OR max_districts_in_context_override > 0),
max_product_categories_in_context_override integer CHECK (max_product_categories_in_context_override IS NULL OR max_product_categories_in_context_override > 0),
max_products_per_category_in_context_override integer CHECK (max_products_per_category_in_context_override IS NULL OR max_products_per_category_in_context_override > 0),
customer_profile_ticket_limit_override integer CHECK (customer_profile_ticket_limit_override IS NULL OR customer_profile_ticket_limit_override > 0),
```

### 2.5 Cache TTL Overrides (4 columns)

```sql
services_cache_ttl_ms_override integer CHECK (services_cache_ttl_ms_override IS NULL OR services_cache_ttl_ms_override > 0),
districts_cache_ttl_ms_override integer CHECK (districts_cache_ttl_ms_override IS NULL OR districts_cache_ttl_ms_override > 0),
products_cache_ttl_ms_override integer CHECK (products_cache_ttl_ms_override IS NULL OR products_cache_ttl_ms_override > 0),
multi_problem_cache_ttl_ms_override integer CHECK (multi_problem_cache_ttl_ms_override IS NULL OR multi_problem_cache_ttl_ms_override > 0),
```

### 2.6 Other Overrides (3 columns)

```sql
summary_max_chars_override integer CHECK (summary_max_chars_override IS NULL OR summary_max_chars_override > 0),
embedding_max_input_chars_override integer CHECK (embedding_max_input_chars_override IS NULL OR embedding_max_input_chars_override > 0),
multi_problem_confidence_threshold_override numeric(3,2) CHECK (multi_problem_confidence_threshold_override IS NULL OR multi_problem_confidence_threshold_override BETWEEN 0 AND 1),
min_messages_for_ticket_analysis_override integer CHECK (min_messages_for_ticket_analysis_override IS NULL OR min_messages_for_ticket_analysis_override > 0),
```

### TOTAL: 23 new columns in `tenant_ai_limits`

---

## 3. SEED DATA UPDATES — Tier Defaults

Update the 4 tier rows with values for the new columns. These should match what production currently uses as hardcoded defaults, adjusted per tier.

```sql
UPDATE public.subscription_ai_limits SET
  -- New feature toggles (match production DEFAULT_CONTEXT_TOGGLES)
  enable_category_context = true,
  enable_service_context = true,
  enable_district_context = false,
  enable_product_context = true,
  -- KB search
  kb_match_count = 5,
  kb_match_threshold = 0.70,
  -- Duplicate detection
  duplicate_check_hours_back = 24,
  duplicate_similarity_threshold = 0.40,
  duplicate_block_threshold = 0.60,
  duplicate_block_hours = 2,
  -- Context display limits
  max_services_in_context = 15,
  max_districts_in_context = 20,
  max_product_categories_in_context = 10,
  max_products_per_category_in_context = 8,
  customer_profile_ticket_limit = 5,
  -- Cache TTLs
  services_cache_ttl_ms = 900000,
  districts_cache_ttl_ms = 1800000,
  products_cache_ttl_ms = 900000,
  multi_problem_cache_ttl_ms = 1800000,
  -- Other
  summary_max_chars = 500,
  embedding_max_input_chars = 2000,
  multi_problem_confidence_threshold = 0.30,
  min_messages_for_ticket_analysis = 3
WHERE subscription_tier IN ('basic', 'pro', 'enterprise');

-- Free tier: more restricted
UPDATE public.subscription_ai_limits SET
  enable_category_context = true,
  enable_service_context = false,   -- Disabled for free
  enable_district_context = false,
  enable_product_context = false,   -- Disabled for free
  kb_match_count = 3,               -- Fewer results for free
  kb_match_threshold = 0.75,        -- Higher threshold = stricter matching
  duplicate_check_hours_back = 12,
  duplicate_similarity_threshold = 0.40,
  duplicate_block_threshold = 0.60,
  duplicate_block_hours = 2,
  max_services_in_context = 5,      -- Fewer for free
  max_districts_in_context = 10,
  max_product_categories_in_context = 5,
  max_products_per_category_in_context = 3,
  customer_profile_ticket_limit = 3,
  services_cache_ttl_ms = 900000,
  districts_cache_ttl_ms = 1800000,
  products_cache_ttl_ms = 900000,
  multi_problem_cache_ttl_ms = 1800000,
  summary_max_chars = 300,          -- Shorter for free
  embedding_max_input_chars = 1000, -- Shorter for free
  multi_problem_confidence_threshold = 0.30,
  min_messages_for_ticket_analysis = 3
WHERE subscription_tier = 'free';
```

---

## 4. DEFAULT VALUE MISMATCHES TO FIX

The existing tier seed data has defaults that DIFFER from what production currently uses. These must be aligned or the integration will change behavior.

| Setting                      | Production `index.ts` | DB `basic` tier | Action                                                                            |
| ---------------------------- | --------------------- | --------------- | --------------------------------------------------------------------------------- |
| `model_temperature`          | `0.4` (main response) | `0.70`          | **Fix DB** → set basic/pro to `0.40`                                              |
| `enableCustomerProfile`      | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `enableConversationSummary`  | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `enableKnowledgeBase`        | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `enableDuplicateDetection`   | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `enableIntentClassification` | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `enableStructuredOutput`     | `false` (disabled)    | `true`          | **Fix DB** → set basic to `false`                                                 |
| `messages_per_minute`        | `20` (in-memory)      | `5` (basic)     | **Keep DB** — 5/min is the intended tier limit; production's 20 was a flat global |

> **Decision (2026-03-18):** Update basic/pro tiers to `0.40` to match production. Enterprise **stays at 0.70** — intentional premium flexibility for more creative responses.

```sql
-- Align tier defaults with production behavior
UPDATE public.subscription_ai_limits SET
  model_temperature = 0.40,
  enable_customer_profile = false,
  enable_conversation_summary = false,
  enable_knowledge_base = false,
  enable_duplicate_detection = false,
  enable_intent_classification = false,
  enable_structured_output = false
WHERE subscription_tier = 'basic';

UPDATE public.subscription_ai_limits SET
  model_temperature = 0.40
  -- Pro keeps advanced features enabled
WHERE subscription_tier = 'pro';
```

---

## 5. RPC FUNCTION FIXES

### 5.1 `get_tenant_ai_limits` — Add new columns to READ path

The existing RPC reads from both tables and applies COALESCE. Need to add the 22 new columns to:

- **Chunk for tier defaults** (read from `subscription_ai_limits`)
- **Chunk for tenant overrides** (read from `tenant_ai_limits` with COALESCE)

Must add to tier read chunks:

```
enableCategoryContext, enableServiceContext, enableDistrictContext, enableProductContext,
kbMatchCount, kbMatchThreshold,
duplicateCheckHoursBack, duplicateSimilarityThreshold, duplicateBlockThreshold, duplicateBlockHours,
maxServicesInContext, maxDistrictsInContext, maxProductCategoriesInContext, maxProductsPerCategoryInContext, customerProfileTicketLimit,
servicesCacheTtlMs, districtsCacheTtlMs, productsCacheTtlMs, multiProblemCacheTtlMs,
summaryMaxChars, embeddingMaxInputChars, multiProblemConfidenceThreshold, minMessagesForTicketAnalysis
```

And corresponding COALESCE override reads from `tenant_ai_limits`.

### 5.2 `upsert_tenant_ai_limits` — Add ALL missing writable fields

Currently handles 28 override fields. Missing **55 fields** total:

**Existing columns in table but NOT in RPC (32):**

- `gemini_model_override`
- `groq_model_override`
- `openai_model_override`
- `anthropic_model_override`
- `embedding_model_override`
- `embedding_provider_override`
- `fallback_provider_order_override`
- `base_system_prompt_override`
- `system_prompt_language_override`
- `classification_temperature_override`
- `summarization_temperature_override`
- `analysis_temperature_override`
- `classification_max_tokens_override`
- `summarization_max_tokens_override`
- `analysis_max_tokens_override`
- `max_retries_override`
- `initial_retry_delay_ms_override`
- `key_cooldown_ms_override`
- `max_history_chars_per_message_override`
- `recent_messages_to_keep_override`
- `chars_per_token_override`
- `max_relevant_older_messages_override`
- `relevance_threshold_override`
- `summary_cache_ttl_ms_override`
- `category_cache_ttl_ms_override`
- `entity_cache_ttl_ms_override`
- `state_cache_ttl_ms_override`
- `profile_cache_ttl_ms_override`
- `problem_cache_ttl_ms_override`
- `intent_cache_ttl_ms_override`
- `examples_cache_ttl_ms_override`
- `business_hours_cache_ttl_ms_override`

**New columns from this migration (23):**

- All 23 `_override` columns from Section 2

**Total to add: 55 fields** to the INSERT...ON CONFLICT UPDATE statement.

**CRITICAL: Use COALESCE pattern** to prevent data loss on partial updates:

```sql
-- WRONG (current pattern — wipes unset fields to NULL):
field_override = EXCLUDED.field_override

-- CORRECT (preserves existing value when field not in request):
field_override = COALESCE(EXCLUDED.field_override, tenant_ai_limits.field_override)
```

### 5.3 `update_subscription_tier` — Add ALL missing writable fields

Currently handles 28 fields. Missing **51 fields** total:

**Existing columns in table but NOT in RPC (28):**

- `gemini_model`, `groq_model`, `openai_model`, `anthropic_model`
- `embedding_model`, `embedding_provider`
- `fallback_provider_order`
- `base_system_prompt`, `system_prompt_language`
- `classification_temperature`, `summarization_temperature`, `analysis_temperature`
- `classification_max_tokens`, `summarization_max_tokens`, `analysis_max_tokens`
- `max_retries`, `initial_retry_delay_ms`, `key_cooldown_ms`
- `max_history_chars_per_message`, `recent_messages_to_keep`, `chars_per_token`
- `max_relevant_older_messages`, `relevance_threshold`
- All 9 cache TTLs

**New columns from this migration (23):**

- All 23 columns from Section 1

**Total to add: 51 SET clauses.**

### 5.4 `get_subscription_tiers` — Add new columns to output

Add the 23 new columns to the `jsonb_build_object` in the SELECT. Currently returns all existing columns — needs to include the new ones too.

### 5.5 `update_channel_default` — Add 7 missing fields

```sql
-- Add these to the SET clause:
typing_indicator_enabled = COALESCE((p_settings->>'typing_indicator_enabled')::BOOLEAN, typing_indicator_enabled),
response_delay_min_ms = COALESCE((p_settings->>'response_delay_min_ms')::INTEGER, response_delay_min_ms),
response_delay_max_ms = COALESCE((p_settings->>'response_delay_max_ms')::INTEGER, response_delay_max_ms),
language_detection_enabled = COALESCE((p_settings->>'language_detection_enabled')::BOOLEAN, language_detection_enabled),
default_language = COALESCE(p_settings->>'default_language', default_language),
welcome_flow_enabled = COALESCE((p_settings->>'welcome_flow_enabled')::BOOLEAN, welcome_flow_enabled),
max_consecutive_ai_messages = COALESCE((p_settings->>'max_consecutive_ai_messages')::INTEGER, max_consecutive_ai_messages),
```

### 5.6 `check_ai_quota` — Add token quota check

Currently only checks daily/monthly MESSAGE limits. Missing:

- `ai_tokens_per_month` check (token quota)
- Return remaining tokens info

```sql
-- Add after monthly message check:
v_tokens_month := COALESCE((v_limits->'usage'->>'tokensThisMonth')::integer, 0);
v_token_limit := (v_limits->>'aiTokensPerMonth')::integer;

IF v_token_limit IS NOT NULL AND v_tokens_month >= v_token_limit THEN
  RETURN jsonb_build_object(
    'canSend', false,
    'reason', 'Monthly token limit reached',
    'limit', v_token_limit,
    'used', v_tokens_month
  );
END IF;
```

Also add to success return:

```sql
'tokensRemaining', CASE WHEN v_token_limit IS NULL THEN NULL ELSE v_token_limit - v_tokens_month END
```

---

## 6. CREDENTIAL COUNTER RESET

### 6.1 Problem

`tenant_ai_credentials.requests_today` and `requests_this_hour` are incremented by `get_tenant_api_key` but **never reset**. Keys will be permanently rate-limited.

### 6.2 Solution — Add reset logic to `get_tenant_api_key`

Before selecting a key, reset stale counters:

```sql
-- Reset hourly counters (credentials whose last_reset is > 1 hour ago)
UPDATE public.tenant_ai_credentials
SET requests_this_hour = 0
WHERE tenant_id = p_tenant_id
  AND provider = p_provider
  AND last_used_at < now() - interval '1 hour';

-- Reset daily counters (credentials whose last_reset is yesterday or earlier)
UPDATE public.tenant_ai_credentials
SET requests_today = 0, last_reset_at = now()
WHERE tenant_id = p_tenant_id
  AND provider = p_provider
  AND last_reset_at::date < CURRENT_DATE;
```

### 6.3 Alternative — pg_cron job

If Supabase pg_cron is available:

```sql
-- Reset hourly counters every hour
SELECT cron.schedule('reset-credential-hourly', '0 * * * *',
  $$UPDATE public.tenant_ai_credentials SET requests_this_hour = 0 WHERE requests_this_hour > 0$$
);

-- Reset daily counters at midnight
SELECT cron.schedule('reset-credential-daily', '0 0 * * *',
  $$UPDATE public.tenant_ai_credentials SET requests_today = 0, last_reset_at = now() WHERE requests_today > 0$$
);
```

---

## 7. API KEY ENCRYPTION

### 7.1 Problem

`api_key_encrypted` stores plaintext despite the column name.

### 7.2 Solution — pgcrypto (DECIDED 2026-03-18)

**Decision: Use pgcrypto.** Simpler, portable, no Supabase-specific vault setup needed. Can migrate to Vault later if needed.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Store encrypted (in upsert_tenant_ai_credential):
api_key_encrypted = pgp_sym_encrypt(p_api_key, current_setting('app.encryption_key'))

-- Read decrypted (in get_tenant_api_key):
pgp_sym_decrypt(api_key_encrypted::bytea, current_setting('app.encryption_key'))
```

### 7.3 Setup Required

1. Add `app.encryption_key` to Supabase project settings (Dashboard → Settings → Database → Custom Configuration)
2. Or set via: `ALTER DATABASE postgres SET app.encryption_key = 'your-secret-key-here';`
3. The key must be set BEFORE running the migration that modifies the credential RPCs
4. Store the encryption key securely (not in code, use environment/secrets management)

---

## 8. `get_ai_channel_settings` RPC — Missing fields in output

The channel settings RPC merges defaults with overrides but is missing some fields in the tenant override output:

Currently missing from the override jsonb:

- `typingIndicatorEnabled` — not passed through for overrides
- `responseDelayMinMs` / `responseDelayMaxMs` — IS included but only from override, not COALESCE'd
- `languageDetectionEnabled` — COALESCE'd ✅
- `language` — COALESCE'd ✅

Actually checking more carefully, the RPC DOES include most fields. But it doesn't include `features` from the tenant override (the `features` column on `tenant_ai_channel_settings` doesn't exist — overrides use the default's features). This is OK since features are platform-level.

---

## 9. TRIGGER — Auto-create `tenant_ai_limits` on tenant creation

```sql
CREATE OR REPLACE FUNCTION public.auto_create_tenant_ai_limits()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.tenant_ai_limits (tenant_id)
  VALUES (NEW.id)
  ON CONFLICT (tenant_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_auto_create_tenant_ai_limits
  AFTER INSERT ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_tenant_ai_limits();
```

This ensures every new tenant gets a `tenant_ai_limits` row immediately, so usage tracking works from day one.

---

## 10. COMPLETE COLUMN COUNT SUMMARY

### `subscription_ai_limits` table:

- **Existing:** 69 columns (including id, timestamps)
- **Adding:** 23 new columns
- **New total:** 92 columns

### `tenant_ai_limits` table:

- **Existing:** ~80 columns (including id, timestamps, usage counters)
- **Adding:** 23 new override columns
- **New total:** ~103 columns

### RPC functions to modify:

| RPC                         | Change                                     | Fields Added           |
| --------------------------- | ------------------------------------------ | ---------------------- |
| `get_tenant_ai_limits`      | Add new cols to read                       | +23 tier, +23 override |
| `upsert_tenant_ai_limits`   | Add missing + new cols to write (COALESCE) | +55                    |
| `update_subscription_tier`  | Add missing + new cols to write            | +51                    |
| `get_subscription_tiers`    | Add new cols to output                     | +23                    |
| `update_channel_default`    | Add 7 missing channel fields               | +7                     |
| `check_ai_quota`            | Add token limit check                      | +1 check               |
| `get_tenant_api_key`        | Add credential counter reset               | Fix                    |
| `update_global_ai_provider` | **NEW RPC** — update provider settings     | New (from Phase 3)     |

### Other:

| Item               | Change                                          |
| ------------------ | ----------------------------------------------- |
| Seed data          | Update 4 tier rows with new column values       |
| Default alignment  | Fix 7 mismatched defaults (basic tier)          |
| Credential reset   | Add counter reset logic                         |
| API key encryption | Implement **pgcrypto** (decided)                |
| Tenant trigger     | Auto-create `tenant_ai_limits` on tenant insert |

---

## 11. MIGRATION EXECUTION ORDER

The migration SQL should execute in this order:

1. **ALTER TABLE** `subscription_ai_limits` — add 23 new columns
2. **ALTER TABLE** `tenant_ai_limits` — add 23 new override columns
3. **UPDATE seed data** — set values for 4 tiers
4. **Fix default mismatches** — align basic tier with production
5. **DROP + RECREATE** `get_tenant_ai_limits` — with new columns
6. **DROP + RECREATE** `upsert_tenant_ai_limits` — with all 55 fields + COALESCE pattern
7. **DROP + RECREATE** `update_subscription_tier` — with all 51 fields
8. **DROP + RECREATE** `get_subscription_tiers` — with new columns
9. **DROP + RECREATE** `update_channel_default` — with 7 missing fields
10. **DROP + RECREATE** `check_ai_quota` — with token check
11. **ALTER** `get_tenant_api_key` — add credential counter reset
12. **CREATE** `update_global_ai_provider` — new RPC for provider management
13. **CREATE TRIGGER** `auto_create_tenant_ai_limits`
14. **Backfill** — create `tenant_ai_limits` rows for existing tenants without one

---

## 12. VERIFICATION CHECKLIST

After migration, verify:

- [ ] All 4 tier rows have values for all 23 new columns
- [ ] `get_tenant_ai_limits('some-tenant-id')` returns all new fields
- [ ] `upsert_tenant_ai_limits` uses COALESCE pattern (partial update doesn't wipe other fields)
- [ ] `upsert_tenant_ai_limits(id, '{"kbMatchCount": 10}')` successfully writes
- [ ] `update_subscription_tier('basic', '{"kb_match_count": 10}')` successfully writes
- [ ] `get_subscription_tiers()` returns new fields
- [ ] `check_ai_quota` returns token remaining info
- [ ] `update_channel_default('web', '{"typing_indicator_enabled": false}')` works
- [ ] New tenants get auto-created `tenant_ai_limits` row
- [ ] Existing tenants without `tenant_ai_limits` get backfilled
- [ ] Credential counter reset works (if implemented)
- [ ] `update_global_ai_provider('groq', '{"is_enabled": false}')` works
