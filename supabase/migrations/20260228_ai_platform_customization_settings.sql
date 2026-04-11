-- ============================================================
-- Migration: AI Platform Customization Settings
-- Date: 2026-02-28
-- Description: Comprehensive AI settings with tier-based limits, tenant overrides, and channel customization
-- 
-- IMPORTANT: This migration works WITH the existing messaging_channels table
-- in tenant schemas. It adds AI behavior customization as a separate concern.
-- 
-- Architecture:
--   1. subscription_ai_limits: Tier-based defaults (free, basic, pro, enterprise)
--   2. tenant_ai_limits: Per-tenant overrides for global AI settings
--   3. ai_channel_defaults: Default AI behavior per channel type
--   4. tenant_ai_channel_settings: Per-tenant, per-channel customization
-- 
-- Hierarchy: subscription_ai_limits -> tenant_ai_limits -> ai_channel_defaults -> tenant_ai_channel_settings
-- ============================================================

-- ============================================================
-- CLEANUP: Drop existing objects if migration was run partially
-- ============================================================

-- Drop tables first (CASCADE will handle functions and triggers that depend on them)
-- NOTE: subscription_tiers must be dropped AFTER subscription_ai_limits and tenants FK constraints
DROP TABLE IF EXISTS public.tenant_ai_channel_settings CASCADE;
DROP TABLE IF EXISTS public.ai_channel_defaults CASCADE;
DROP TABLE IF EXISTS public.tenant_ai_limits CASCADE;
DROP TABLE IF EXISTS public.tenant_ai_credentials CASCADE;
DROP TABLE IF EXISTS public.global_ai_provider_settings CASCADE;
DROP TABLE IF EXISTS public.global_ai_credentials CASCADE;
DROP TABLE IF EXISTS public.subscription_ai_limits CASCADE;
DROP TABLE IF EXISTS public.subscription_tiers CASCADE;

-- Drop any remaining RPC functions (use DO block to handle any signature)
DO $$ 
BEGIN
  -- Global admin functions
  DROP FUNCTION IF EXISTS public.get_subscription_tiers();
  DROP FUNCTION IF EXISTS public.get_channel_defaults();
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ 
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.update_subscription_tier(TEXT, JSONB)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.update_channel_default(TEXT, JSONB)';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ 
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_tenant_ai_limits(UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.check_ai_quota(UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_tenant_ai_settings(UUID)';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ 
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_ai_channel_settings(UUID, TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.upsert_tenant_ai_channel_settings(UUID, TEXT, JSONB, UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.increment_ai_usage(UUID, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.upsert_tenant_ai_limits(uuid, jsonb, uuid);';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop credential management functions
DO $$ 
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_tenant_ai_credentials(UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.upsert_tenant_ai_credential(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT[])';
  EXECUTE 'DROP FUNCTION IF EXISTS public.delete_tenant_ai_credential(UUID, UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.toggle_tenant_ai_credential(UUID, UUID, BOOLEAN)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_tenant_api_key(UUID, TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_tenant_api_key(UUID, TEXT, TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.mark_credential_failed(UUID, INTEGER)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_global_ai_providers()';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_global_api_key(TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_global_api_key(TEXT, TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.mark_global_credential_failed(UUID, INTEGER)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.update_global_ai_provider(TEXT, JSONB)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.auto_create_tenant_ai_limits()';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop global credential CRUD functions
DO $$
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_global_ai_credentials()';
  EXECUTE 'DROP FUNCTION IF EXISTS public.upsert_global_ai_credential(TEXT, TEXT, TEXT, INTEGER, TEXT[], INTEGER, INTEGER, INTEGER)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.delete_global_ai_credential(UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.toggle_global_ai_credential(UUID, BOOLEAN)';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop usage dashboard functions
DO $$
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_ai_usage_dashboard_stats()';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_ai_usage_warnings(INTEGER)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_ai_tenant_usage_list(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER)';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop dynamic subscription tier management functions
DO $$
BEGIN
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_subscription_tier_list()';
  EXECUTE 'DROP FUNCTION IF EXISTS public.create_subscription_tier(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, BOOLEAN)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.delete_subscription_tier(TEXT, TEXT)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.update_subscription_tier_metadata(TEXT, JSONB)';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop auto-create trigger
DROP TRIGGER IF EXISTS trg_auto_create_tenant_ai_limits ON public.tenants;

-- Drop trigger function
DROP FUNCTION IF EXISTS public.update_updated_at_column() CASCADE;

-- ============================================================
-- STEP 0: Enable required extensions
-- ============================================================
CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;

-- ============================================================
-- STEP 1: Create Subscription AI Limits Table (Tier-Based Defaults)
-- ============================================================
-- These define AI limits based on subscription tier.
-- Each tier has different quotas, rate limits, and feature access.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.subscription_ai_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_tier text NOT NULL UNIQUE,
  
  -- ========== Usage Quotas (NULL = unlimited) ==========
  messages_per_day integer DEFAULT 100,
  messages_per_month integer DEFAULT 3000,
  ai_tokens_per_month integer DEFAULT 500000,
  
  -- ========== Rate Limiting ==========
  messages_per_minute integer NOT NULL DEFAULT 5,
  messages_per_hour integer NOT NULL DEFAULT 60,
  cooldown_after_limit_seconds integer NOT NULL DEFAULT 60,
  
  -- Per-contact limits (social media)
  contact_messages_per_day integer NOT NULL DEFAULT 30,
  
  -- ========== AI Model Settings ==========
  primary_ai_provider text NOT NULL DEFAULT 'groq' CHECK (primary_ai_provider IN ('gemini', 'groq', 'openai', 'anthropic')),
  fallback_enabled boolean NOT NULL DEFAULT true,
  model_temperature numeric(3,2) NOT NULL DEFAULT 0.70 CHECK (model_temperature BETWEEN 0 AND 2),
  max_response_tokens integer NOT NULL DEFAULT 1024,
  max_input_message_length integer NOT NULL DEFAULT 5000,
  
  -- Model names (configurable per tier)
  gemini_model text NOT NULL DEFAULT 'gemini-2.0-flash',
  groq_model text NOT NULL DEFAULT 'llama-3.3-70b-versatile',
  openai_model text NOT NULL DEFAULT 'gpt-4o-mini',
  anthropic_model text NOT NULL DEFAULT 'claude-3-haiku-20240307',
  embedding_model text NOT NULL DEFAULT 'text-embedding-004',
  embedding_provider text NOT NULL DEFAULT 'gemini' CHECK (embedding_provider IN ('gemini', 'openai')),
  fallback_provider_order text[] NOT NULL DEFAULT ARRAY['groq', 'gemini']::text[],
  
  -- System prompt customization
  base_system_prompt text, -- NULL = use default built-in prompt
  system_prompt_language text NOT NULL DEFAULT 'auto' CHECK (system_prompt_language IN ('auto', 'en', 'ar', 'bilingual')),
  
  -- Temperature settings for different tasks
  classification_temperature numeric(3,2) NOT NULL DEFAULT 0.10 CHECK (classification_temperature BETWEEN 0 AND 2),
  summarization_temperature numeric(3,2) NOT NULL DEFAULT 0.30 CHECK (summarization_temperature BETWEEN 0 AND 2),
  analysis_temperature numeric(3,2) NOT NULL DEFAULT 0.20 CHECK (analysis_temperature BETWEEN 0 AND 2),
  
  -- Max tokens for different tasks
  classification_max_tokens integer NOT NULL DEFAULT 100,
  summarization_max_tokens integer NOT NULL DEFAULT 200,
  analysis_max_tokens integer NOT NULL DEFAULT 1000,
  
  -- ========== Retry & Failover ==========
  max_retries integer NOT NULL DEFAULT 3,
  initial_retry_delay_ms integer NOT NULL DEFAULT 1000,
  key_cooldown_ms integer NOT NULL DEFAULT 300000, -- 5 minutes
  
  -- ========== Context & History ==========
  max_history_messages integer NOT NULL DEFAULT 20,
  max_context_chars integer NOT NULL DEFAULT 32000,
  max_messages_per_session integer NOT NULL DEFAULT 100,
  max_history_chars_per_message integer NOT NULL DEFAULT 1500,
  recent_messages_to_keep integer NOT NULL DEFAULT 6,
  chars_per_token integer NOT NULL DEFAULT 4,
  
  -- ========== Smart Context Settings ==========
  max_relevant_older_messages integer NOT NULL DEFAULT 4,
  relevance_threshold numeric(3,2) NOT NULL DEFAULT 0.30 CHECK (relevance_threshold BETWEEN 0 AND 1),
  
  -- ========== Cache TTL Settings (milliseconds) ==========
  summary_cache_ttl_ms integer NOT NULL DEFAULT 300000,      -- 5 minutes
  category_cache_ttl_ms integer NOT NULL DEFAULT 900000,     -- 15 minutes
  entity_cache_ttl_ms integer NOT NULL DEFAULT 1800000,      -- 30 minutes
  state_cache_ttl_ms integer NOT NULL DEFAULT 1800000,       -- 30 minutes
  profile_cache_ttl_ms integer NOT NULL DEFAULT 600000,      -- 10 minutes
  problem_cache_ttl_ms integer NOT NULL DEFAULT 1800000,     -- 30 minutes
  intent_cache_ttl_ms integer NOT NULL DEFAULT 300000,       -- 5 minutes
  examples_cache_ttl_ms integer NOT NULL DEFAULT 900000,     -- 15 minutes
  business_hours_cache_ttl_ms integer NOT NULL DEFAULT 900000, -- 15 minutes
  
  -- ========== Feature Access ==========
  enable_conversation_state boolean NOT NULL DEFAULT true,
  enable_multi_problem_detection boolean NOT NULL DEFAULT false,
  enable_problem_refinement boolean NOT NULL DEFAULT true,
  enable_entity_extraction boolean NOT NULL DEFAULT true,
  enable_intent_classification boolean NOT NULL DEFAULT true,
  enable_few_shot_learning boolean NOT NULL DEFAULT false,
  enable_smart_context boolean NOT NULL DEFAULT false,
  enable_duplicate_detection boolean NOT NULL DEFAULT true,
  enable_structured_output boolean NOT NULL DEFAULT true,
  enable_services boolean NOT NULL DEFAULT false,
  enable_conversation_summary boolean NOT NULL DEFAULT true,
  enable_customer_profile boolean NOT NULL DEFAULT true,
  enable_business_hours_context boolean NOT NULL DEFAULT true,
  enable_knowledge_base boolean NOT NULL DEFAULT true,
  enable_ticket_creation boolean NOT NULL DEFAULT true,
  enable_human_handoff boolean NOT NULL DEFAULT true,
  -- Context feature toggles (Phase 1 - match production DEFAULT_CONTEXT_TOGGLES)
  enable_category_context boolean NOT NULL DEFAULT true,
  enable_service_context boolean NOT NULL DEFAULT true,
  enable_district_context boolean NOT NULL DEFAULT false,
  enable_product_context boolean NOT NULL DEFAULT true,
  
  -- ========== Knowledge Base Search Parameters ==========
  kb_match_count integer NOT NULL DEFAULT 5 CHECK (kb_match_count > 0),
  kb_match_threshold numeric(3,2) NOT NULL DEFAULT 0.70 CHECK (kb_match_threshold BETWEEN 0 AND 1),
  
  -- ========== Duplicate Detection Parameters ==========
  duplicate_check_hours_back integer NOT NULL DEFAULT 24 CHECK (duplicate_check_hours_back > 0),
  duplicate_similarity_threshold numeric(3,2) NOT NULL DEFAULT 0.40 CHECK (duplicate_similarity_threshold BETWEEN 0 AND 1),
  duplicate_block_threshold numeric(3,2) NOT NULL DEFAULT 0.60 CHECK (duplicate_block_threshold BETWEEN 0 AND 1),
  duplicate_block_hours integer NOT NULL DEFAULT 2 CHECK (duplicate_block_hours > 0),
  
  -- ========== Context Display Limits ==========
  max_services_in_context integer NOT NULL DEFAULT 15 CHECK (max_services_in_context > 0),
  max_districts_in_context integer NOT NULL DEFAULT 20 CHECK (max_districts_in_context > 0),
  max_product_categories_in_context integer NOT NULL DEFAULT 10 CHECK (max_product_categories_in_context > 0),
  max_products_per_category_in_context integer NOT NULL DEFAULT 8 CHECK (max_products_per_category_in_context > 0),
  customer_profile_ticket_limit integer NOT NULL DEFAULT 5 CHECK (customer_profile_ticket_limit > 0),
  
  -- ========== Additional Cache TTLs (milliseconds) ==========
  services_cache_ttl_ms integer NOT NULL DEFAULT 900000,      -- 15 minutes
  districts_cache_ttl_ms integer NOT NULL DEFAULT 1800000,     -- 30 minutes
  products_cache_ttl_ms integer NOT NULL DEFAULT 900000,       -- 15 minutes
  multi_problem_cache_ttl_ms integer NOT NULL DEFAULT 1800000, -- 30 minutes
  
  -- ========== Other Config ==========
  summary_max_chars integer NOT NULL DEFAULT 500 CHECK (summary_max_chars > 0),
  embedding_max_input_chars integer NOT NULL DEFAULT 2000 CHECK (embedding_max_input_chars > 0),
  multi_problem_confidence_threshold numeric(3,2) NOT NULL DEFAULT 0.30 CHECK (multi_problem_confidence_threshold BETWEEN 0 AND 1),
  min_messages_for_ticket_analysis integer NOT NULL DEFAULT 3 CHECK (min_messages_for_ticket_analysis > 0),
  
  -- ========== Safety & Quality ==========
  content_filter_level text NOT NULL DEFAULT 'standard' CHECK (content_filter_level IN ('off', 'standard', 'strict')),
  auto_escalate_after_turns integer,
  escalate_on_negative_sentiment boolean NOT NULL DEFAULT false,
  
  -- ========== Channels Allowed ==========
  allowed_channels text[] NOT NULL DEFAULT ARRAY['web']::text[],
  max_channels integer NOT NULL DEFAULT 1,
  
  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.subscription_ai_limits IS 'AI limits and features based on subscription tier';

-- ============================================================
-- STEP 1b: Create Tenant AI Credentials Table (API Keys)
-- ============================================================
-- Per-tenant API credentials. Tenants can use their own API keys.
-- Keys are encrypted at rest. Each provider can have multiple keys for rotation.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tenant_ai_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  
  -- Provider identification
  provider text NOT NULL CHECK (provider IN ('gemini', 'groq', 'openai', 'anthropic')),
  
  -- Credential details (encrypted via Supabase Vault)
  vault_secret_id uuid,             -- Reference to vault.secrets.id (encrypted storage)
  api_key_hint text,                -- Last 4 chars for identification (e.g., "...xK7m")
  key_name text,                    -- Human-readable name (e.g., "Production Key 1")
  
  -- Rotation support
  priority integer NOT NULL DEFAULT 1,  -- Lower = higher priority, for round-robin
  is_active boolean NOT NULL DEFAULT true,
  
  -- Rate limit tracking for this specific key
  requests_today integer NOT NULL DEFAULT 0,
  requests_this_hour integer NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  last_failed_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  cooldown_until timestamptz,
  
  -- Usage limits (if tenant wants to cap usage on specific keys)
  daily_request_limit integer,      -- NULL = unlimited
  hourly_request_limit integer,     -- NULL = unlimited
  monthly_token_limit integer,      -- NULL = unlimited
  tokens_used_this_month integer NOT NULL DEFAULT 0,
  
  -- Model override for this key (some keys may only work with specific models)
  allowed_models text[],            -- NULL = all models for this provider
  
  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  last_reset_at timestamptz NOT NULL DEFAULT now(),
  
  CONSTRAINT tenant_ai_credentials_unique UNIQUE(tenant_id, provider, priority)
);

COMMENT ON TABLE public.tenant_ai_credentials IS 'Per-tenant AI provider API credentials with rotation support';

CREATE INDEX IF NOT EXISTS idx_tenant_ai_credentials_tenant ON public.tenant_ai_credentials(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_ai_credentials_provider ON public.tenant_ai_credentials(tenant_id, provider) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_tenant_ai_credentials_active ON public.tenant_ai_credentials(tenant_id, provider, priority) WHERE is_active = true AND cooldown_until IS NULL;

-- ============================================================
-- STEP 1c: Create Global AI Provider Settings Table
-- ============================================================
-- Platform-wide AI provider configuration (fallback when tenant has no keys)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.global_ai_provider_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL UNIQUE CHECK (provider IN ('gemini', 'groq', 'openai', 'anthropic', 'embedding')),
  
  -- Provider status
  is_enabled boolean NOT NULL DEFAULT true,
  is_default_fallback boolean NOT NULL DEFAULT false,
  
  -- API configuration
  api_base_url text,                -- Custom base URL if needed
  api_version text,                 -- API version string
  
  -- Default models for this provider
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

COMMENT ON TABLE public.global_ai_provider_settings IS 'Platform-wide AI provider configuration';

-- ============================================================
-- STEP 1d: Create Global AI Credentials Table
-- ============================================================
-- Platform-wide API keys for each provider. Used as fallback when
-- a tenant does not have their own keys (or use_own_api_keys = false).
-- Keys are stored encrypted in Supabase Vault.
-- Hierarchy: tenant_ai_credentials (own keys) → global_ai_credentials → error
-- ============================================================

CREATE TABLE IF NOT EXISTS public.global_ai_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Provider identification
  provider text NOT NULL CHECK (provider IN ('gemini', 'groq', 'openai', 'anthropic')),

  -- Credential details (encrypted via Supabase Vault)
  vault_secret_id uuid,             -- Reference to vault.secrets.id (encrypted storage)
  api_key_hint text,                -- Last 4 chars for identification (e.g., "...xK7m")
  key_name text,                    -- Human-readable name (e.g., "Gemini Key 1")

  -- Rotation support
  priority integer NOT NULL DEFAULT 1,  -- Lower = higher priority, for round-robin
  is_active boolean NOT NULL DEFAULT true,

  -- Rate limit tracking for this specific key
  requests_today integer NOT NULL DEFAULT 0,
  requests_this_hour integer NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  last_failed_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  cooldown_until timestamptz,

  -- Usage limits per key
  daily_request_limit integer,      -- NULL = unlimited
  hourly_request_limit integer,     -- NULL = unlimited
  monthly_token_limit integer,      -- NULL = unlimited
  tokens_used_this_month integer NOT NULL DEFAULT 0,

  -- Model restrictions
  allowed_models text[],            -- NULL = all models for this provider

  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_reset_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT global_ai_credentials_unique UNIQUE(provider, priority)
);

COMMENT ON TABLE public.global_ai_credentials IS 'Platform-wide AI provider API credentials with rotation support (fallback when tenant has no own keys)';

CREATE INDEX IF NOT EXISTS idx_global_ai_credentials_provider ON public.global_ai_credentials(provider) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_global_ai_credentials_active ON public.global_ai_credentials(provider, priority) WHERE is_active = true AND cooldown_until IS NULL;

-- Insert default provider settings (with api_base_url as source of truth for DB-driven URL resolution)
INSERT INTO public.global_ai_provider_settings (
  provider, is_enabled, is_default_fallback,
  api_base_url, api_version,
  default_chat_model, default_embedding_model, available_models
) VALUES
  ('groq', true, true,
   'https://api.groq.com/openai/v1', '2024-03-01',
   'llama-3.3-70b-versatile', NULL,
   ARRAY['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768']::text[]),
  ('gemini', true, false,
   'https://generativelanguage.googleapis.com/v1beta', 'v1beta',
   'gemini-2.0-flash', 'text-embedding-004',
   ARRAY['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash', 'gemini-1.5-pro']::text[]),
  ('openai', true, false,
   'https://api.openai.com/v1', '2024-01-01',
   'gpt-4o-mini', 'text-embedding-3-small',
   ARRAY['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo']::text[]),
  ('anthropic', true, false,
   'https://api.anthropic.com/v1', '2023-06-01',
   'claude-3-haiku-20240307', NULL,
   ARRAY['claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307', 'claude-3-opus-20240229']::text[]),
  ('embedding', true, false,
   'https://generativelanguage.googleapis.com/v1beta', 'v1beta',
   'text-embedding-004', 'text-embedding-004',
   ARRAY['text-embedding-004', 'text-embedding-3-small', 'text-embedding-3-large']::text[])
ON CONFLICT (provider) DO UPDATE SET
  is_enabled          = EXCLUDED.is_enabled,
  is_default_fallback = EXCLUDED.is_default_fallback,
  api_base_url        = EXCLUDED.api_base_url,
  api_version         = EXCLUDED.api_version,
  default_chat_model      = EXCLUDED.default_chat_model,
  default_embedding_model = EXCLUDED.default_embedding_model,
  available_models    = EXCLUDED.available_models,
  updated_at          = now();

-- Insert tier defaults (complete — all columns the code reads via cfg.* are explicit here)
INSERT INTO public.subscription_ai_limits (
  subscription_tier,
  -- Quotas
  messages_per_day, messages_per_month, ai_tokens_per_month,
  -- Rate limits
  messages_per_minute, messages_per_hour, cooldown_after_limit_seconds, contact_messages_per_day,
  -- Model settings
  primary_ai_provider, fallback_enabled, model_temperature, max_response_tokens, max_input_message_length,
  -- Model names (explicit — code reads cfg.groqModel, cfg.geminiModel etc. — must come from DB)
  gemini_model, groq_model, openai_model, anthropic_model,
  embedding_model, embedding_provider, fallback_provider_order,
  -- Context
  max_history_messages, max_context_chars, max_messages_per_session,
  max_history_chars_per_message, recent_messages_to_keep, chars_per_token,
  -- Smart context
  max_relevant_older_messages, relevance_threshold,
  -- Per-task temperatures
  classification_temperature, summarization_temperature, analysis_temperature,
  -- Per-task token limits
  classification_max_tokens, summarization_max_tokens, analysis_max_tokens,
  -- Retry & failover
  max_retries, initial_retry_delay_ms, key_cooldown_ms,
  -- Features (16 original)
  enable_conversation_state, enable_multi_problem_detection, enable_problem_refinement,
  enable_entity_extraction, enable_intent_classification, enable_few_shot_learning,
  enable_smart_context, enable_duplicate_detection, enable_structured_output,
  enable_services, enable_conversation_summary, enable_customer_profile,
  enable_business_hours_context, enable_knowledge_base, enable_ticket_creation, enable_human_handoff,
  -- Features (4 context toggles)
  enable_category_context, enable_service_context, enable_district_context, enable_product_context,
  -- KB search
  kb_match_count, kb_match_threshold,
  -- Duplicate detection
  duplicate_check_hours_back, duplicate_similarity_threshold, duplicate_block_threshold, duplicate_block_hours,
  -- Context display limits
  max_services_in_context, max_districts_in_context, max_product_categories_in_context, max_products_per_category_in_context, customer_profile_ticket_limit,
  -- Additional cache TTLs
  services_cache_ttl_ms, districts_cache_ttl_ms, products_cache_ttl_ms, multi_problem_cache_ttl_ms,
  -- Other config
  summary_max_chars, embedding_max_input_chars, multi_problem_confidence_threshold, min_messages_for_ticket_analysis,
  -- Safety
  content_filter_level, auto_escalate_after_turns, escalate_on_negative_sentiment,
  -- Channels
  allowed_channels, max_channels
) VALUES
  -- FREE TIER: Limited, basic features only
  -- Task 4.15: fallback_enabled changed from false→true so free tenants can still get AI
  -- responses when the primary provider (groq) is unavailable. Cost control is handled by
  -- lower quotas (50 msg/day, 100K tokens/month) and strict rate limits instead.
  ('free',
   50, 1000, 100000,
   3, 30, 120, 20,
   'groq', true, 0.70, 512, 2000,
   'gemini-2.0-flash', 'llama-3.3-70b-versatile', 'gpt-4o-mini', 'claude-3-haiku-20240307',
   'text-embedding-004', 'gemini', ARRAY['groq', 'gemini']::text[],
   10, 16000, 50,
   1500, 6, 4,
   4, 0.30,
   0.10, 0.30, 0.20,
   100, 200, 1000,
   3, 1000, 300000,
   true, false, false,
   false, false, false,
   false, false, false,
   false, false, false,
   false, true, true, false,
   true, false, false, false,
   3, 0.75,
   12, 0.40, 0.60, 2,
   5, 10, 5, 3, 3,
   900000, 1800000, 900000, 1800000,
   300, 1000, 0.30, 3,
   'strict', 5, true,
   ARRAY['web']::text[], 1),

  -- BASIC TIER: Standard features
  ('basic',
   200, 5000, 500000,
   5, 60, 60, 30,
   'groq', true, 0.40, 1024, 5000,
   'gemini-2.0-flash', 'llama-3.3-70b-versatile', 'gpt-4o-mini', 'claude-3-haiku-20240307',
   'text-embedding-004', 'gemini', ARRAY['groq', 'gemini']::text[],
   20, 32000, 100,
   1500, 6, 4,
   4, 0.30,
   0.10, 0.30, 0.20,
   100, 200, 1000,
   3, 1000, 300000,
   true, false, true,
   true, false, false,
   false, false, false,
   false, false, false,
   true, false, true, true,
   true, true, false, true,
   5, 0.70,
   24, 0.40, 0.60, 2,
   15, 20, 10, 8, 5,
   900000, 1800000, 900000, 1800000,
   500, 2000, 0.30, 3,
   'standard', 10, false,
   ARRAY['web', 'whatsapp']::text[], 2),

  -- PRO TIER: Advanced features
  ('pro',
   500, 15000, 1500000,
   10, 120, 30, 50,
   'groq', true, 0.40, 2048, 5000,
   'gemini-2.0-flash', 'llama-3.3-70b-versatile', 'gpt-4o-mini', 'claude-3-haiku-20240307',
   'text-embedding-004', 'gemini', ARRAY['groq', 'gemini']::text[],
   30, 48000, 200,
   1500, 6, 4,
   4, 0.30,
   0.10, 0.30, 0.20,
   100, 200, 1000,
   3, 1000, 300000,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true, true,
   true, true, false, true,
   5, 0.70,
   24, 0.40, 0.60, 2,
   15, 20, 10, 8, 5,
   900000, 1800000, 900000, 1800000,
   500, 2000, 0.30, 3,
   'standard', NULL, false,
   ARRAY['web', 'whatsapp', 'messenger', 'instagram', 'telegram']::text[], 5),

  -- ENTERPRISE TIER: Unlimited/maximum
  ('enterprise',
   NULL, NULL, NULL,
   20, 300, 10, 100,
   'gemini', true, 0.70, 4096, 10000,
   'gemini-2.0-flash', 'llama-3.3-70b-versatile', 'gpt-4o', 'claude-3-5-sonnet-20241022',
   'text-embedding-004', 'gemini', ARRAY['gemini', 'groq']::text[],
   50, 64000, 500,
   2000, 8, 4,
   6, 0.25,
   0.10, 0.30, 0.20,
   100, 300, 2000,
   5, 1000, 120000,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true, true,
   true, true, true, true,
   10, 0.60,
   48, 0.40, 0.60, 4,
   30, 40, 20, 15, 10,
   900000, 1800000, 900000, 1800000,
   1000, 4000, 0.30, 3,
   'off', NULL, false,
   ARRAY['web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']::text[], 6)

ON CONFLICT (subscription_tier) DO UPDATE SET
  messages_per_day = EXCLUDED.messages_per_day,
  messages_per_month = EXCLUDED.messages_per_month,
  ai_tokens_per_month = EXCLUDED.ai_tokens_per_month,
  messages_per_minute = EXCLUDED.messages_per_minute,
  messages_per_hour = EXCLUDED.messages_per_hour,
  cooldown_after_limit_seconds = EXCLUDED.cooldown_after_limit_seconds,
  contact_messages_per_day = EXCLUDED.contact_messages_per_day,
  primary_ai_provider = EXCLUDED.primary_ai_provider,
  fallback_enabled = EXCLUDED.fallback_enabled,
  model_temperature = EXCLUDED.model_temperature,
  max_response_tokens = EXCLUDED.max_response_tokens,
  max_input_message_length = EXCLUDED.max_input_message_length,
  gemini_model = EXCLUDED.gemini_model,
  groq_model = EXCLUDED.groq_model,
  openai_model = EXCLUDED.openai_model,
  anthropic_model = EXCLUDED.anthropic_model,
  embedding_model = EXCLUDED.embedding_model,
  embedding_provider = EXCLUDED.embedding_provider,
  fallback_provider_order = EXCLUDED.fallback_provider_order,
  max_history_messages = EXCLUDED.max_history_messages,
  max_context_chars = EXCLUDED.max_context_chars,
  max_messages_per_session = EXCLUDED.max_messages_per_session,
  max_history_chars_per_message = EXCLUDED.max_history_chars_per_message,
  recent_messages_to_keep = EXCLUDED.recent_messages_to_keep,
  chars_per_token = EXCLUDED.chars_per_token,
  max_relevant_older_messages = EXCLUDED.max_relevant_older_messages,
  relevance_threshold = EXCLUDED.relevance_threshold,
  classification_temperature = EXCLUDED.classification_temperature,
  summarization_temperature = EXCLUDED.summarization_temperature,
  analysis_temperature = EXCLUDED.analysis_temperature,
  classification_max_tokens = EXCLUDED.classification_max_tokens,
  summarization_max_tokens = EXCLUDED.summarization_max_tokens,
  analysis_max_tokens = EXCLUDED.analysis_max_tokens,
  max_retries = EXCLUDED.max_retries,
  initial_retry_delay_ms = EXCLUDED.initial_retry_delay_ms,
  key_cooldown_ms = EXCLUDED.key_cooldown_ms,
  enable_conversation_state = EXCLUDED.enable_conversation_state,
  enable_multi_problem_detection = EXCLUDED.enable_multi_problem_detection,
  enable_problem_refinement = EXCLUDED.enable_problem_refinement,
  enable_entity_extraction = EXCLUDED.enable_entity_extraction,
  enable_intent_classification = EXCLUDED.enable_intent_classification,
  enable_few_shot_learning = EXCLUDED.enable_few_shot_learning,
  enable_smart_context = EXCLUDED.enable_smart_context,
  enable_duplicate_detection = EXCLUDED.enable_duplicate_detection,
  enable_structured_output = EXCLUDED.enable_structured_output,
  enable_services = EXCLUDED.enable_services,
  enable_conversation_summary = EXCLUDED.enable_conversation_summary,
  enable_customer_profile = EXCLUDED.enable_customer_profile,
  enable_business_hours_context = EXCLUDED.enable_business_hours_context,
  enable_knowledge_base = EXCLUDED.enable_knowledge_base,
  enable_ticket_creation = EXCLUDED.enable_ticket_creation,
  enable_human_handoff = EXCLUDED.enable_human_handoff,
  enable_category_context = EXCLUDED.enable_category_context,
  enable_service_context = EXCLUDED.enable_service_context,
  enable_district_context = EXCLUDED.enable_district_context,
  enable_product_context = EXCLUDED.enable_product_context,
  kb_match_count = EXCLUDED.kb_match_count,
  kb_match_threshold = EXCLUDED.kb_match_threshold,
  duplicate_check_hours_back = EXCLUDED.duplicate_check_hours_back,
  duplicate_similarity_threshold = EXCLUDED.duplicate_similarity_threshold,
  duplicate_block_threshold = EXCLUDED.duplicate_block_threshold,
  duplicate_block_hours = EXCLUDED.duplicate_block_hours,
  max_services_in_context = EXCLUDED.max_services_in_context,
  max_districts_in_context = EXCLUDED.max_districts_in_context,
  max_product_categories_in_context = EXCLUDED.max_product_categories_in_context,
  max_products_per_category_in_context = EXCLUDED.max_products_per_category_in_context,
  customer_profile_ticket_limit = EXCLUDED.customer_profile_ticket_limit,
  services_cache_ttl_ms = EXCLUDED.services_cache_ttl_ms,
  districts_cache_ttl_ms = EXCLUDED.districts_cache_ttl_ms,
  products_cache_ttl_ms = EXCLUDED.products_cache_ttl_ms,
  multi_problem_cache_ttl_ms = EXCLUDED.multi_problem_cache_ttl_ms,
  summary_max_chars = EXCLUDED.summary_max_chars,
  embedding_max_input_chars = EXCLUDED.embedding_max_input_chars,
  multi_problem_confidence_threshold = EXCLUDED.multi_problem_confidence_threshold,
  min_messages_for_ticket_analysis = EXCLUDED.min_messages_for_ticket_analysis,
  allowed_channels = EXCLUDED.allowed_channels,
  max_channels = EXCLUDED.max_channels,
  content_filter_level = EXCLUDED.content_filter_level,
  auto_escalate_after_turns = EXCLUDED.auto_escalate_after_turns,
  escalate_on_negative_sentiment = EXCLUDED.escalate_on_negative_sentiment,
  updated_at = now();

-- ============================================================
-- STEP 2: Create Tenant AI Limits Table (Per-Tenant Overrides)
-- ============================================================
-- Per-tenant overrides for AI limits. Inherits from subscription tier.
-- Also tracks usage counters.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tenant_ai_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  
  -- ========== Usage Quota Overrides (NULL = use tier default) ==========
  messages_per_day_override integer CHECK (messages_per_day_override IS NULL OR messages_per_day_override >= 0),
  messages_per_month_override integer CHECK (messages_per_month_override IS NULL OR messages_per_month_override >= 0),
  ai_tokens_per_month_override integer CHECK (ai_tokens_per_month_override IS NULL OR ai_tokens_per_month_override >= 0),
  
  -- ========== Rate Limit Overrides ==========
  messages_per_minute_override integer CHECK (messages_per_minute_override IS NULL OR messages_per_minute_override > 0),
  messages_per_hour_override integer CHECK (messages_per_hour_override IS NULL OR messages_per_hour_override > 0),
  cooldown_after_limit_seconds_override integer CHECK (cooldown_after_limit_seconds_override IS NULL OR cooldown_after_limit_seconds_override >= 0),
  contact_messages_per_day_override integer CHECK (contact_messages_per_day_override IS NULL OR contact_messages_per_day_override > 0),
  
  -- ========== AI Model Overrides ==========
  primary_ai_provider_override text CHECK (primary_ai_provider_override IS NULL OR primary_ai_provider_override IN ('gemini', 'groq', 'openai', 'anthropic')),
  fallback_enabled_override boolean,
  model_temperature_override numeric(3,2) CHECK (model_temperature_override IS NULL OR model_temperature_override BETWEEN 0 AND 2),
  max_response_tokens_override integer CHECK (max_response_tokens_override IS NULL OR max_response_tokens_override > 0),
  max_input_message_length_override integer CHECK (max_input_message_length_override IS NULL OR max_input_message_length_override > 0),
  
  -- Model name overrides
  gemini_model_override text,
  groq_model_override text,
  openai_model_override text,
  anthropic_model_override text,
  embedding_model_override text,
  embedding_provider_override text CHECK (embedding_provider_override IS NULL OR embedding_provider_override IN ('gemini', 'openai')),
  fallback_provider_order_override text[],
  
  -- System prompt overrides
  base_system_prompt_override text,
  system_prompt_language_override text CHECK (system_prompt_language_override IS NULL OR system_prompt_language_override IN ('auto', 'en', 'ar', 'bilingual')),
  
  -- Temperature overrides for different tasks
  classification_temperature_override numeric(3,2) CHECK (classification_temperature_override IS NULL OR classification_temperature_override BETWEEN 0 AND 2),
  summarization_temperature_override numeric(3,2) CHECK (summarization_temperature_override IS NULL OR summarization_temperature_override BETWEEN 0 AND 2),
  analysis_temperature_override numeric(3,2) CHECK (analysis_temperature_override IS NULL OR analysis_temperature_override BETWEEN 0 AND 2),
  
  -- Max tokens overrides for different tasks
  classification_max_tokens_override integer CHECK (classification_max_tokens_override IS NULL OR classification_max_tokens_override > 0),
  summarization_max_tokens_override integer CHECK (summarization_max_tokens_override IS NULL OR summarization_max_tokens_override > 0),
  analysis_max_tokens_override integer CHECK (analysis_max_tokens_override IS NULL OR analysis_max_tokens_override > 0),
  
  -- ========== Retry & Failover Overrides ==========
  max_retries_override integer CHECK (max_retries_override IS NULL OR max_retries_override >= 0),
  initial_retry_delay_ms_override integer CHECK (initial_retry_delay_ms_override IS NULL OR initial_retry_delay_ms_override > 0),
  key_cooldown_ms_override integer CHECK (key_cooldown_ms_override IS NULL OR key_cooldown_ms_override > 0),
  
  -- ========== Context & History Overrides ==========
  max_history_messages_override integer CHECK (max_history_messages_override IS NULL OR max_history_messages_override > 0),
  max_context_chars_override integer CHECK (max_context_chars_override IS NULL OR max_context_chars_override > 0),
  max_messages_per_session_override integer CHECK (max_messages_per_session_override IS NULL OR max_messages_per_session_override > 0),
  max_history_chars_per_message_override integer CHECK (max_history_chars_per_message_override IS NULL OR max_history_chars_per_message_override > 0),
  recent_messages_to_keep_override integer CHECK (recent_messages_to_keep_override IS NULL OR recent_messages_to_keep_override > 0),
  chars_per_token_override integer CHECK (chars_per_token_override IS NULL OR chars_per_token_override > 0),
  
  -- ========== Smart Context Overrides ==========
  max_relevant_older_messages_override integer CHECK (max_relevant_older_messages_override IS NULL OR max_relevant_older_messages_override >= 0),
  relevance_threshold_override numeric(3,2) CHECK (relevance_threshold_override IS NULL OR relevance_threshold_override BETWEEN 0 AND 1),
  
  -- ========== Cache TTL Overrides (milliseconds) ==========
  summary_cache_ttl_ms_override integer CHECK (summary_cache_ttl_ms_override IS NULL OR summary_cache_ttl_ms_override > 0),
  category_cache_ttl_ms_override integer CHECK (category_cache_ttl_ms_override IS NULL OR category_cache_ttl_ms_override > 0),
  entity_cache_ttl_ms_override integer CHECK (entity_cache_ttl_ms_override IS NULL OR entity_cache_ttl_ms_override > 0),
  state_cache_ttl_ms_override integer CHECK (state_cache_ttl_ms_override IS NULL OR state_cache_ttl_ms_override > 0),
  profile_cache_ttl_ms_override integer CHECK (profile_cache_ttl_ms_override IS NULL OR profile_cache_ttl_ms_override > 0),
  problem_cache_ttl_ms_override integer CHECK (problem_cache_ttl_ms_override IS NULL OR problem_cache_ttl_ms_override > 0),
  intent_cache_ttl_ms_override integer CHECK (intent_cache_ttl_ms_override IS NULL OR intent_cache_ttl_ms_override > 0),
  examples_cache_ttl_ms_override integer CHECK (examples_cache_ttl_ms_override IS NULL OR examples_cache_ttl_ms_override > 0),
  business_hours_cache_ttl_ms_override integer CHECK (business_hours_cache_ttl_ms_override IS NULL OR business_hours_cache_ttl_ms_override > 0),
  
  -- ========== Credential Settings ==========
  use_own_api_keys boolean NOT NULL DEFAULT false, -- If true, use tenant's own API keys from tenant_ai_credentials
  
  -- ========== ALL Feature Overrides (NULL = use tier default, explicit true/false = override) ==========
  enable_conversation_state_override boolean,
  enable_multi_problem_detection_override boolean,
  enable_problem_refinement_override boolean,
  enable_entity_extraction_override boolean,
  enable_intent_classification_override boolean,
  enable_few_shot_learning_override boolean,
  enable_smart_context_override boolean,
  enable_duplicate_detection_override boolean,
  enable_structured_output_override boolean,
  enable_services_override boolean,
  enable_conversation_summary_override boolean,
  enable_customer_profile_override boolean,
  enable_business_hours_context_override boolean,
  enable_knowledge_base_override boolean,
  enable_ticket_creation_override boolean,
  enable_human_handoff_override boolean,
  -- Context feature toggle overrides (Phase 1)
  enable_category_context_override boolean,
  enable_service_context_override boolean,
  enable_district_context_override boolean,
  enable_product_context_override boolean,
  
  -- ========== Knowledge Base Search Overrides ==========
  kb_match_count_override integer CHECK (kb_match_count_override IS NULL OR kb_match_count_override > 0),
  kb_match_threshold_override numeric(3,2) CHECK (kb_match_threshold_override IS NULL OR kb_match_threshold_override BETWEEN 0 AND 1),
  
  -- ========== Duplicate Detection Overrides ==========
  duplicate_check_hours_back_override integer CHECK (duplicate_check_hours_back_override IS NULL OR duplicate_check_hours_back_override > 0),
  duplicate_similarity_threshold_override numeric(3,2) CHECK (duplicate_similarity_threshold_override IS NULL OR duplicate_similarity_threshold_override BETWEEN 0 AND 1),
  duplicate_block_threshold_override numeric(3,2) CHECK (duplicate_block_threshold_override IS NULL OR duplicate_block_threshold_override BETWEEN 0 AND 1),
  duplicate_block_hours_override integer CHECK (duplicate_block_hours_override IS NULL OR duplicate_block_hours_override > 0),
  
  -- ========== Context Display Limit Overrides ==========
  max_services_in_context_override integer CHECK (max_services_in_context_override IS NULL OR max_services_in_context_override > 0),
  max_districts_in_context_override integer CHECK (max_districts_in_context_override IS NULL OR max_districts_in_context_override > 0),
  max_product_categories_in_context_override integer CHECK (max_product_categories_in_context_override IS NULL OR max_product_categories_in_context_override > 0),
  max_products_per_category_in_context_override integer CHECK (max_products_per_category_in_context_override IS NULL OR max_products_per_category_in_context_override > 0),
  customer_profile_ticket_limit_override integer CHECK (customer_profile_ticket_limit_override IS NULL OR customer_profile_ticket_limit_override > 0),
  
  -- ========== Additional Cache TTL Overrides ==========
  services_cache_ttl_ms_override integer CHECK (services_cache_ttl_ms_override IS NULL OR services_cache_ttl_ms_override > 0),
  districts_cache_ttl_ms_override integer CHECK (districts_cache_ttl_ms_override IS NULL OR districts_cache_ttl_ms_override > 0),
  products_cache_ttl_ms_override integer CHECK (products_cache_ttl_ms_override IS NULL OR products_cache_ttl_ms_override > 0),
  multi_problem_cache_ttl_ms_override integer CHECK (multi_problem_cache_ttl_ms_override IS NULL OR multi_problem_cache_ttl_ms_override > 0),
  
  -- ========== Other Config Overrides ==========
  summary_max_chars_override integer CHECK (summary_max_chars_override IS NULL OR summary_max_chars_override > 0),
  embedding_max_input_chars_override integer CHECK (embedding_max_input_chars_override IS NULL OR embedding_max_input_chars_override > 0),
  multi_problem_confidence_threshold_override numeric(3,2) CHECK (multi_problem_confidence_threshold_override IS NULL OR multi_problem_confidence_threshold_override BETWEEN 0 AND 1),
  min_messages_for_ticket_analysis_override integer CHECK (min_messages_for_ticket_analysis_override IS NULL OR min_messages_for_ticket_analysis_override > 0),
  
  -- ========== Channel Overrides ==========
  allowed_channels_override text[],
  max_channels_override integer CHECK (max_channels_override IS NULL OR max_channels_override > 0),
  
  -- ========== Safety Overrides ==========
  content_filter_level_override text CHECK (content_filter_level_override IS NULL OR content_filter_level_override IN ('off', 'standard', 'strict')),
  auto_escalate_after_turns_override integer CHECK (auto_escalate_after_turns_override IS NULL OR auto_escalate_after_turns_override > 0),
  escalate_on_negative_sentiment_override boolean,
  
  -- ========== Usage Tracking (Current Period) ==========
  messages_today integer NOT NULL DEFAULT 0,
  messages_this_month integer NOT NULL DEFAULT 0,
  tokens_this_month integer NOT NULL DEFAULT 0,
  last_daily_reset timestamptz NOT NULL DEFAULT now(),
  last_monthly_reset timestamptz NOT NULL DEFAULT now(),
  
  -- ========== Usage History (for analytics) ==========
  total_messages_all_time bigint NOT NULL DEFAULT 0,
  total_tokens_all_time bigint NOT NULL DEFAULT 0,
  total_sessions_all_time bigint NOT NULL DEFAULT 0,
  total_tickets_created bigint NOT NULL DEFAULT 0,
  total_escalations bigint NOT NULL DEFAULT 0,
  
  -- ========== Status ==========
  ai_enabled boolean NOT NULL DEFAULT true,
  suspended_until timestamptz,  -- Temporary suspension
  suspension_reason text,
  
  -- Metadata
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid
);

COMMENT ON TABLE public.tenant_ai_limits IS 'Per-tenant AI limits overrides and usage tracking';

CREATE INDEX IF NOT EXISTS idx_tenant_ai_limits_tenant ON public.tenant_ai_limits(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_ai_limits_suspended ON public.tenant_ai_limits(suspended_until) WHERE suspended_until IS NOT NULL;

-- ============================================================
-- STEP 3: Create AI Channel Defaults Table (Global)
-- ============================================================
-- These are the default AI behavior settings for each channel type.
-- They define how the AI should respond on each platform.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.ai_channel_defaults (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Channel identification (matches messaging_channels.channel_type)
  channel_type text NOT NULL UNIQUE CHECK (channel_type IN ('web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')),
  display_name text NOT NULL,
  display_name_ar text NOT NULL,
  category text NOT NULL DEFAULT 'social_media' CHECK (category IN ('internal', 'social_media')),
  
  -- Response formatting
  max_message_length integer NOT NULL DEFAULT 4096,
  preferred_response_style text NOT NULL DEFAULT 'adaptive' CHECK (preferred_response_style IN ('concise', 'detailed', 'adaptive')),
  
  -- Emoji settings
  use_emojis boolean NOT NULL DEFAULT false,
  emoji_frequency text NOT NULL DEFAULT 'none' CHECK (emoji_frequency IN ('none', 'minimal', 'moderate', 'frequent')),
  
  -- Platform capabilities (informational - affects AI prompt)
  supports_rich_text boolean NOT NULL DEFAULT false,
  supports_markdown boolean NOT NULL DEFAULT false,
  supports_media boolean NOT NULL DEFAULT true,
  supports_buttons boolean NOT NULL DEFAULT false,
  supports_quick_replies boolean NOT NULL DEFAULT false,
  
  -- Session settings
  session_timeout_minutes integer NOT NULL DEFAULT 30,
  
  -- Typing & Response timing
  typing_indicator_enabled boolean NOT NULL DEFAULT true,
  response_delay_min_ms integer NOT NULL DEFAULT 500 CHECK (response_delay_min_ms >= 0),
  response_delay_max_ms integer NOT NULL DEFAULT 2000 CHECK (response_delay_max_ms >= 0),
  
  -- Language settings
  language_detection_enabled boolean NOT NULL DEFAULT true,
  default_language text NOT NULL DEFAULT 'ar' CHECK (default_language IN ('en', 'ar')),
  
  -- Conversation flow
  welcome_flow_enabled boolean NOT NULL DEFAULT true,
  max_consecutive_ai_messages integer NOT NULL DEFAULT 3 CHECK (max_consecutive_ai_messages > 0),
  
  -- Default greetings
  default_greeting text,
  default_greeting_ar text,
  
  -- Additional platform features (JSON for extensibility)
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  
  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ai_channel_defaults IS 'Default AI behavior settings for each messaging channel type';

-- Insert default values
INSERT INTO public.ai_channel_defaults (
  channel_type, display_name, display_name_ar, category,
  max_message_length, preferred_response_style,
  use_emojis, emoji_frequency,
  supports_rich_text, supports_markdown, supports_media, supports_buttons, supports_quick_replies,
  session_timeout_minutes, default_greeting, default_greeting_ar, features
) VALUES 
  -- Web Portal - Internal, detailed responses
  ('web', 'Web Portal', 'البوابة الإلكترونية', 'internal',
   10000, 'detailed', false, 'none',
   true, true, true, true, true, 60,
   'Hello! How can I help you today?',
   'مرحباً! كيف يمكنني مساعدتك اليوم؟',
   '{"reactions": true}'::jsonb),
   
  -- WhatsApp - Concise, minimal emojis
  ('whatsapp', 'WhatsApp', 'واتساب', 'social_media',
   4096, 'concise', true, 'minimal',
   false, false, true, true, true, 30,
   'Hi! 👋 How can I help you?',
   'أهلاً! 👋 كيف أقدر أساعدك؟',
   '{"voiceMessages": true, "reactions": true}'::jsonb),
   
  -- Messenger - Concise, moderate emojis
  ('messenger', 'Messenger', 'ماسنجر', 'social_media',
   2000, 'concise', true, 'moderate',
   false, false, true, true, true, 30,
   'Hi there! 😊 How can I assist you?',
   'أهلاً! 😊 كيف يمكنني مساعدتك؟',
   '{"humanAgentTag": true, "postbackButtons": true, "privateReplies": true}'::jsonb),
   
  -- Instagram - Very concise, frequent emojis
  ('instagram', 'Instagram', 'انستقرام', 'social_media',
   1000, 'concise', true, 'frequent',
   false, false, true, false, true, 30,
   'Hey! ✨ How can I help?',
   'هلا! ✨ كيف أقدر أساعدك؟',
   '{"humanAgentTag": true, "storyMentions": true}'::jsonb),
   
  -- Telegram - Adaptive, supports markdown
  ('telegram', 'Telegram', 'تيليجرام', 'social_media',
   4096, 'adaptive', true, 'minimal',
   true, true, true, true, false, 30,
   'Hello! How can I help you?',
   'مرحباً! كيف يمكنني مساعدتك؟',
   '{"inlineKeyboards": true, "commands": true}'::jsonb),
   
  -- TikTok - Very short, trendy emojis
  ('tiktok', 'TikTok', 'تيك توك', 'social_media',
   500, 'concise', true, 'frequent',
   false, false, false, false, false, 30,
   'Hey! 🔥 How can I help?',
   'هلا! 🔥 كيف أقدر أساعدك؟',
   '{"commentReplies": true}'::jsonb)
   
ON CONFLICT (channel_type) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  display_name_ar = EXCLUDED.display_name_ar,
  max_message_length = EXCLUDED.max_message_length,
  preferred_response_style = EXCLUDED.preferred_response_style,
  use_emojis = EXCLUDED.use_emojis,
  emoji_frequency = EXCLUDED.emoji_frequency,
  supports_rich_text = EXCLUDED.supports_rich_text,
  supports_markdown = EXCLUDED.supports_markdown,
  supports_media = EXCLUDED.supports_media,
  supports_buttons = EXCLUDED.supports_buttons,
  supports_quick_replies = EXCLUDED.supports_quick_replies,
  session_timeout_minutes = EXCLUDED.session_timeout_minutes,
  default_greeting = EXCLUDED.default_greeting,
  default_greeting_ar = EXCLUDED.default_greeting_ar,
  features = EXCLUDED.features,
  updated_at = now();

-- ============================================================
-- STEP 2: Create Tenant AI Channel Settings Table
-- ============================================================
-- Per-tenant overrides for AI behavior on each channel.
-- These override the defaults in ai_channel_defaults.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tenant_ai_channel_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  channel_type text NOT NULL CHECK (channel_type IN ('web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')),
  
  -- ========== AI Behavior Overrides ==========
  
  -- Response style override (null = use default)
  preferred_response_style_override text CHECK (preferred_response_style_override IS NULL OR preferred_response_style_override IN ('concise', 'detailed', 'adaptive')),
  
  -- Emoji overrides (null = use default)
  use_emojis_override boolean,
  emoji_frequency_override text CHECK (emoji_frequency_override IS NULL OR emoji_frequency_override IN ('none', 'minimal', 'moderate', 'frequent')),
  
  -- Max message length override (null = use default)
  max_message_length_override integer CHECK (max_message_length_override IS NULL OR max_message_length_override > 0),
  
  -- Typing & Response timing overrides
  typing_indicator_override boolean,
  response_delay_min_ms_override integer CHECK (response_delay_min_ms_override IS NULL OR response_delay_min_ms_override >= 0),
  response_delay_max_ms_override integer CHECK (response_delay_max_ms_override IS NULL OR response_delay_max_ms_override >= 0),
  
  -- Language overrides
  language_detection_override boolean,
  language_override text CHECK (language_override IS NULL OR language_override IN ('en', 'ar')),
  
  -- Conversation flow overrides
  welcome_flow_override boolean,
  max_consecutive_ai_messages_override integer CHECK (max_consecutive_ai_messages_override IS NULL OR max_consecutive_ai_messages_override > 0),
  
  -- ========== Custom Greetings ==========
  custom_greeting text,
  custom_greeting_ar text,
  
  -- ========== AI Prompt Customization ==========
  
  -- Additional instructions appended to system prompt
  custom_prompt_addition text,
  
  -- Topics the AI should not discuss
  forbidden_topics text[] DEFAULT ARRAY[]::text[],
  
  -- Keywords that trigger escalation to human
  escalation_keywords text[] DEFAULT ARRAY[]::text[],
  
  -- Personality adjustments
  personality_traits jsonb DEFAULT '{}'::jsonb,
  -- Example: {"formality": "casual", "humor": true, "empathy": "high"}
  
  -- ========== Automation Settings ==========
  
  -- Auto-create tickets when issue detected
  auto_ticket_creation boolean DEFAULT true,
  
  -- Require customer name before creating ticket
  require_name_before_ticket boolean DEFAULT false,
  
  -- Send satisfaction survey after resolution
  send_satisfaction_survey boolean DEFAULT false,
  
  -- Auto-close sessions after inactivity (minutes, null = use default)
  session_timeout_override integer CHECK (session_timeout_override IS NULL OR session_timeout_override > 0),
  
  -- ========== Rate Limiting ==========
  
  -- Override rate limits for this channel
  rate_limit_override jsonb,
  -- Example: {"messages_per_minute": 10, "messages_per_hour": 100}
  
  -- ========== Feature Toggles ==========
  
  -- Enable/disable AI on this channel (separate from messaging_channels.is_enabled)
  ai_enabled boolean DEFAULT true,
  
  -- Enable knowledge base search for this channel
  kb_search_enabled boolean DEFAULT true,
  
  -- Enable ticket creation flow
  ticket_flow_enabled boolean DEFAULT true,
  
  -- Enable human handoff
  human_handoff_enabled boolean DEFAULT true,
  
  -- ========== Metadata ==========
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_by uuid,
  
  CONSTRAINT tenant_ai_channel_settings_unique UNIQUE(tenant_id, channel_type)
);

COMMENT ON TABLE public.tenant_ai_channel_settings IS 'Per-tenant AI behavior customization for each messaging channel';

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tenant_ai_channel_settings_tenant 
  ON public.tenant_ai_channel_settings(tenant_id);

CREATE INDEX IF NOT EXISTS idx_tenant_ai_channel_settings_channel 
  ON public.tenant_ai_channel_settings(channel_type);

CREATE INDEX IF NOT EXISTS idx_tenant_ai_channel_settings_ai_enabled 
  ON public.tenant_ai_channel_settings(tenant_id, channel_type) WHERE ai_enabled = true;

-- ============================================================
-- STEP 3: Create RPC Functions
-- ============================================================

-- Get effective AI settings for a tenant+channel (merges defaults with overrides)
CREATE OR REPLACE FUNCTION public.get_ai_channel_settings(
  p_tenant_id uuid,
  p_channel_type text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_defaults jsonb;
  v_overrides jsonb;
  v_result jsonb;
BEGIN
  -- Get defaults
  SELECT jsonb_build_object(
    'channelType', acd.channel_type,
    'displayName', acd.display_name,
    'displayNameAr', acd.display_name_ar,
    'category', acd.category,
    'maxMessageLength', acd.max_message_length,
    'preferredResponseStyle', acd.preferred_response_style,
    'useEmojis', acd.use_emojis,
    'emojiFrequency', acd.emoji_frequency,
    'supportsRichText', acd.supports_rich_text,
    'supportsMarkdown', acd.supports_markdown,
    'supportsMedia', acd.supports_media,
    'supportsButtons', acd.supports_buttons,
    'supportsQuickReplies', acd.supports_quick_replies,
    'sessionTimeoutMinutes', acd.session_timeout_minutes,
    'typingIndicatorEnabled', acd.typing_indicator_enabled,
    'responseDelayMinMs', acd.response_delay_min_ms,
    'responseDelayMaxMs', acd.response_delay_max_ms,
    'languageDetectionEnabled', acd.language_detection_enabled,
    'defaultLanguage', acd.default_language,
    'welcomeFlowEnabled', acd.welcome_flow_enabled,
    'maxConsecutiveAiMessages', acd.max_consecutive_ai_messages,
    'defaultGreeting', acd.default_greeting,
    'defaultGreetingAr', acd.default_greeting_ar,
    'features', acd.features
  )
  INTO v_defaults
  FROM public.ai_channel_defaults acd
  WHERE acd.channel_type = p_channel_type;
  
  -- Return early if no defaults found
  IF v_defaults IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- Get tenant overrides
  SELECT jsonb_build_object(
    'responseStyle', COALESCE(tacs.preferred_response_style_override, v_defaults->>'preferredResponseStyle'),
    'useEmojis', COALESCE(tacs.use_emojis_override, (v_defaults->>'useEmojis')::boolean),
    'emojiFrequency', COALESCE(tacs.emoji_frequency_override, v_defaults->>'emojiFrequency'),
    'maxMessageLength', COALESCE(tacs.max_message_length_override, (v_defaults->>'maxMessageLength')::integer),
    'typingIndicatorEnabled', COALESCE(tacs.typing_indicator_override, (v_defaults->>'typingIndicatorEnabled')::boolean),
    'languageDetectionEnabled', COALESCE(tacs.language_detection_override, (v_defaults->>'languageDetectionEnabled')::boolean),
    'language', COALESCE(tacs.language_override, v_defaults->>'defaultLanguage'),
    'welcomeFlowEnabled', COALESCE(tacs.welcome_flow_override, (v_defaults->>'welcomeFlowEnabled')::boolean),
    'maxConsecutiveAiMessages', COALESCE(tacs.max_consecutive_ai_messages_override, (v_defaults->>'maxConsecutiveAiMessages')::integer),
    'customGreeting', tacs.custom_greeting,
    'customGreetingAr', tacs.custom_greeting_ar,
    'customPromptAddition', tacs.custom_prompt_addition,
    'forbiddenTopics', tacs.forbidden_topics,
    'escalationKeywords', tacs.escalation_keywords,
    'personalityTraits', tacs.personality_traits,
    'autoTicketCreation', tacs.auto_ticket_creation,
    'requireNameBeforeTicket', tacs.require_name_before_ticket,
    'sendSatisfactionSurvey', tacs.send_satisfaction_survey,
    'sessionTimeoutMinutes', COALESCE(tacs.session_timeout_override, (v_defaults->>'sessionTimeoutMinutes')::integer),
    'responseDelayMinMs', COALESCE(tacs.response_delay_min_ms_override, (v_defaults->>'responseDelayMinMs')::integer),
    'responseDelayMaxMs', COALESCE(tacs.response_delay_max_ms_override, (v_defaults->>'responseDelayMaxMs')::integer),
    'rateLimitOverride', tacs.rate_limit_override,
    'aiEnabled', tacs.ai_enabled,
    'kbSearchEnabled', tacs.kb_search_enabled,
    'ticketFlowEnabled', tacs.ticket_flow_enabled,
    'humanHandoffEnabled', tacs.human_handoff_enabled
  )
  INTO v_overrides
  FROM public.tenant_ai_channel_settings tacs
  WHERE tacs.tenant_id = p_tenant_id AND tacs.channel_type = p_channel_type;
  
  -- Merge defaults with overrides
  IF v_overrides IS NOT NULL THEN
    v_result := v_defaults || v_overrides;
  ELSE
    -- No overrides - use defaults with sensible fallbacks
    v_result := v_defaults || jsonb_build_object(
      'responseStyle', v_defaults->>'preferredResponseStyle',
      'customGreeting', NULL,
      'customGreetingAr', NULL,
      'customPromptAddition', NULL,
      'forbiddenTopics', ARRAY[]::text[],
      'escalationKeywords', ARRAY[]::text[],
      'personalityTraits', '{}'::jsonb,
      'autoTicketCreation', true,
      'requireNameBeforeTicket', false,
      'sendSatisfactionSurvey', false,
      'responseDelayMinMs', (v_defaults->>'responseDelayMinMs')::integer,
      'responseDelayMaxMs', (v_defaults->>'responseDelayMaxMs')::integer,
      'rateLimitOverride', NULL,
      'aiEnabled', true,
      'kbSearchEnabled', true,
      'ticketFlowEnabled', true,
      'humanHandoffEnabled', true
    );
  END IF;
  
  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_ai_channel_settings IS 'Get merged AI settings for a tenant and channel (defaults + overrides)';

-- Get all AI settings for a tenant (all channels)
CREATE OR REPLACE FUNCTION public.get_tenant_ai_settings(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb := '[]'::jsonb;
  v_channel text;
  v_settings jsonb;
BEGIN
  FOR v_channel IN SELECT channel_type FROM public.ai_channel_defaults ORDER BY 
    CASE channel_type 
      WHEN 'web' THEN 1 
      WHEN 'whatsapp' THEN 2 
      WHEN 'messenger' THEN 3 
      WHEN 'instagram' THEN 4 
      WHEN 'telegram' THEN 5 
      WHEN 'tiktok' THEN 6 
    END
  LOOP
    v_settings := public.get_ai_channel_settings(p_tenant_id, v_channel);
    IF v_settings IS NOT NULL THEN
      v_result := v_result || jsonb_build_array(v_settings);
    END IF;
  END LOOP;
  
  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_tenant_ai_settings IS 'Get all AI channel settings for a tenant';

-- Upsert tenant AI channel settings
CREATE OR REPLACE FUNCTION public.upsert_tenant_ai_channel_settings(
  p_tenant_id uuid,
  p_channel_type text,
  p_settings jsonb,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result_id uuid;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  INSERT INTO public.tenant_ai_channel_settings (
    tenant_id,
    channel_type,
    preferred_response_style_override,
    use_emojis_override,
    emoji_frequency_override,
    max_message_length_override,
    typing_indicator_override,
    language_detection_override,
    language_override,
    welcome_flow_override,
    max_consecutive_ai_messages_override,
    custom_greeting,
    custom_greeting_ar,
    custom_prompt_addition,
    forbidden_topics,
    escalation_keywords,
    personality_traits,
    auto_ticket_creation,
    require_name_before_ticket,
    send_satisfaction_survey,
    session_timeout_override,
    response_delay_min_ms_override,
    response_delay_max_ms_override,
    rate_limit_override,
    ai_enabled,
    kb_search_enabled,
    ticket_flow_enabled,
    human_handoff_enabled,
    created_by,
    updated_by
  ) VALUES (
    p_tenant_id,
    p_channel_type,
    p_settings->>'responseStyle',
    (p_settings->>'useEmojis')::boolean,
    p_settings->>'emojiFrequency',
    (p_settings->>'maxMessageLength')::integer,
    (p_settings->>'typingIndicatorEnabled')::boolean,
    (p_settings->>'languageDetectionEnabled')::boolean,
    p_settings->>'language',
    (p_settings->>'welcomeFlowEnabled')::boolean,
    (p_settings->>'maxConsecutiveAiMessages')::integer,
    p_settings->>'customGreeting',
    p_settings->>'customGreetingAr',
    p_settings->>'customPromptAddition',
    COALESCE((SELECT array_agg(x) FROM jsonb_array_elements_text(p_settings->'forbiddenTopics') x), ARRAY[]::text[]),
    COALESCE((SELECT array_agg(x) FROM jsonb_array_elements_text(p_settings->'escalationKeywords') x), ARRAY[]::text[]),
    COALESCE(p_settings->'personalityTraits', '{}'::jsonb),
    COALESCE((p_settings->>'autoTicketCreation')::boolean, true),
    COALESCE((p_settings->>'requireNameBeforeTicket')::boolean, false),
    COALESCE((p_settings->>'sendSatisfactionSurvey')::boolean, false),
    (p_settings->>'sessionTimeoutMinutes')::integer,
    (p_settings->>'responseDelayMinMs')::integer,
    (p_settings->>'responseDelayMaxMs')::integer,
    p_settings->'rateLimitOverride',
    COALESCE((p_settings->>'aiEnabled')::boolean, true),
    COALESCE((p_settings->>'kbSearchEnabled')::boolean, true),
    COALESCE((p_settings->>'ticketFlowEnabled')::boolean, true),
    COALESCE((p_settings->>'humanHandoffEnabled')::boolean, true),
    p_user_id,
    p_user_id
  )
  ON CONFLICT (tenant_id, channel_type) DO UPDATE SET
    preferred_response_style_override = EXCLUDED.preferred_response_style_override,
    use_emojis_override = EXCLUDED.use_emojis_override,
    emoji_frequency_override = EXCLUDED.emoji_frequency_override,
    max_message_length_override = EXCLUDED.max_message_length_override,
    typing_indicator_override = EXCLUDED.typing_indicator_override,
    language_detection_override = EXCLUDED.language_detection_override,
    language_override = EXCLUDED.language_override,
    welcome_flow_override = EXCLUDED.welcome_flow_override,
    max_consecutive_ai_messages_override = EXCLUDED.max_consecutive_ai_messages_override,
    custom_greeting = EXCLUDED.custom_greeting,
    custom_greeting_ar = EXCLUDED.custom_greeting_ar,
    custom_prompt_addition = EXCLUDED.custom_prompt_addition,
    forbidden_topics = EXCLUDED.forbidden_topics,
    escalation_keywords = EXCLUDED.escalation_keywords,
    personality_traits = EXCLUDED.personality_traits,
    auto_ticket_creation = EXCLUDED.auto_ticket_creation,
    require_name_before_ticket = EXCLUDED.require_name_before_ticket,
    send_satisfaction_survey = EXCLUDED.send_satisfaction_survey,
    session_timeout_override = EXCLUDED.session_timeout_override,
    response_delay_min_ms_override = EXCLUDED.response_delay_min_ms_override,
    response_delay_max_ms_override = EXCLUDED.response_delay_max_ms_override,
    rate_limit_override = EXCLUDED.rate_limit_override,
    ai_enabled = EXCLUDED.ai_enabled,
    kb_search_enabled = EXCLUDED.kb_search_enabled,
    ticket_flow_enabled = EXCLUDED.ticket_flow_enabled,
    human_handoff_enabled = EXCLUDED.human_handoff_enabled,
    updated_by = p_user_id,
    updated_at = now()
  RETURNING id INTO v_result_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'id', v_result_id,
    'settings', public.get_ai_channel_settings(p_tenant_id, p_channel_type)
  );
END;
$$;

COMMENT ON FUNCTION public.upsert_tenant_ai_channel_settings IS 'Create or update AI channel settings for a tenant';

-- ============================================================
-- STEP 5: Get Effective AI Limits (Merges Tier + Tenant Overrides)
-- ============================================================

-- Get effective AI limits for a tenant (merges subscription tier defaults with tenant overrides)
-- NOTE: Uses chunked jsonb_build_object calls to avoid PostgreSQL's 100 argument limit
CREATE OR REPLACE FUNCTION public.get_tenant_ai_limits(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subscription_tier text;
  v_tier_limits jsonb;
  v_tenant_overrides jsonb;
  v_tenant_usage jsonb;
  v_overrides jsonb;  -- Track which fields are overridden
  v_result jsonb;
  
  -- Temporary variables for chunked JSONB building
  v_tier_quotas jsonb;
  v_tier_models jsonb;
  v_tier_temps jsonb;
  v_tier_context jsonb;
  v_tier_cache jsonb;
  v_tier_features jsonb;
  v_tier_safety jsonb;
  v_tier_phase1 jsonb;
  
  v_override_quotas jsonb;
  v_override_models jsonb;
  v_override_temps jsonb;
  v_override_context jsonb;
  v_override_cache jsonb;
  v_override_features jsonb;
  v_override_safety jsonb;
  v_override_phase1 jsonb;
  
  -- Chunked _overrides building
  v_overrides_quotas jsonb;
  v_overrides_models jsonb;
  v_overrides_temps jsonb;
  v_overrides_context jsonb;
  v_overrides_cache jsonb;
  v_overrides_features jsonb;
  v_overrides_safety jsonb;
  v_overrides_phase1 jsonb;
BEGIN
  -- Get tenant's subscription tier
  SELECT t.subscription_tier INTO v_subscription_tier
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
  
  IF v_subscription_tier IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- Get tier defaults in chunks to avoid 100 argument limit
  SELECT 
    -- Chunk 1: Quotas and Rate limits
    jsonb_build_object(
      'subscriptionTier', sal.subscription_tier,
      'messagesPerDay', sal.messages_per_day,
      'messagesPerMonth', sal.messages_per_month,
      'aiTokensPerMonth', sal.ai_tokens_per_month,
      'messagesPerMinute', sal.messages_per_minute,
      'messagesPerHour', sal.messages_per_hour,
      'cooldownAfterLimitSeconds', sal.cooldown_after_limit_seconds,
      'contactMessagesPerDay', sal.contact_messages_per_day
    ),
    -- Chunk 2: Model settings
    jsonb_build_object(
      'primaryAiProvider', sal.primary_ai_provider,
      'fallbackEnabled', sal.fallback_enabled,
      'modelTemperature', sal.model_temperature,
      'maxResponseTokens', sal.max_response_tokens,
      'maxInputMessageLength', sal.max_input_message_length,
      'geminiModel', sal.gemini_model,
      'groqModel', sal.groq_model,
      'openaiModel', sal.openai_model,
      'anthropicModel', sal.anthropic_model,
      'embeddingModel', sal.embedding_model,
      'embeddingProvider', sal.embedding_provider,
      'fallbackProviderOrder', sal.fallback_provider_order,
      'baseSystemPrompt', sal.base_system_prompt,
      'systemPromptLanguage', sal.system_prompt_language
    ),
    -- Chunk 3: Temperature and token limits per task
    jsonb_build_object(
      'classificationTemperature', sal.classification_temperature,
      'summarizationTemperature', sal.summarization_temperature,
      'analysisTemperature', sal.analysis_temperature,
      'classificationMaxTokens', sal.classification_max_tokens,
      'summarizationMaxTokens', sal.summarization_max_tokens,
      'analysisMaxTokens', sal.analysis_max_tokens,
      'maxRetries', sal.max_retries,
      'initialRetryDelayMs', sal.initial_retry_delay_ms,
      'keyCooldownMs', sal.key_cooldown_ms
    ),
    -- Chunk 4: Context settings
    jsonb_build_object(
      'maxHistoryMessages', sal.max_history_messages,
      'maxContextChars', sal.max_context_chars,
      'maxMessagesPerSession', sal.max_messages_per_session,
      'maxHistoryCharsPerMessage', sal.max_history_chars_per_message,
      'recentMessagesToKeep', sal.recent_messages_to_keep,
      'charsPerToken', sal.chars_per_token,
      'maxRelevantOlderMessages', sal.max_relevant_older_messages,
      'relevanceThreshold', sal.relevance_threshold
    ),
    -- Chunk 5: Cache TTLs
    jsonb_build_object(
      'summaryCacheTtlMs', sal.summary_cache_ttl_ms,
      'categoryCacheTtlMs', sal.category_cache_ttl_ms,
      'entityCacheTtlMs', sal.entity_cache_ttl_ms,
      'stateCacheTtlMs', sal.state_cache_ttl_ms,
      'profileCacheTtlMs', sal.profile_cache_ttl_ms,
      'problemCacheTtlMs', sal.problem_cache_ttl_ms,
      'intentCacheTtlMs', sal.intent_cache_ttl_ms,
      'examplesCacheTtlMs', sal.examples_cache_ttl_ms,
      'businessHoursCacheTtlMs', sal.business_hours_cache_ttl_ms
    ),
    -- Chunk 6: Features
    jsonb_build_object(
      'enableConversationState', sal.enable_conversation_state,
      'enableMultiProblemDetection', sal.enable_multi_problem_detection,
      'enableProblemRefinement', sal.enable_problem_refinement,
      'enableEntityExtraction', sal.enable_entity_extraction,
      'enableIntentClassification', sal.enable_intent_classification,
      'enableFewShotLearning', sal.enable_few_shot_learning,
      'enableSmartContext', sal.enable_smart_context,
      'enableDuplicateDetection', sal.enable_duplicate_detection,
      'enableStructuredOutput', sal.enable_structured_output,
      'enableServices', sal.enable_services,
      'enableConversationSummary', sal.enable_conversation_summary,
      'enableCustomerProfile', sal.enable_customer_profile,
      'enableBusinessHoursContext', sal.enable_business_hours_context,
      'enableKnowledgeBase', sal.enable_knowledge_base,
      'enableTicketCreation', sal.enable_ticket_creation,
      'enableHumanHandoff', sal.enable_human_handoff
    ),
    -- Chunk 7: Safety and channels
    jsonb_build_object(
      'contentFilterLevel', sal.content_filter_level,
      'autoEscalateAfterTurns', sal.auto_escalate_after_turns,
      'escalateOnNegativeSentiment', sal.escalate_on_negative_sentiment,
      'allowedChannels', sal.allowed_channels,
      'maxChannels', sal.max_channels
    ),
    -- Chunk 8: Phase 1 new columns
    jsonb_build_object(
      'enableCategoryContext', sal.enable_category_context,
      'enableServiceContext', sal.enable_service_context,
      'enableDistrictContext', sal.enable_district_context,
      'enableProductContext', sal.enable_product_context,
      'kbMatchCount', sal.kb_match_count,
      'kbMatchThreshold', sal.kb_match_threshold,
      'duplicateCheckHoursBack', sal.duplicate_check_hours_back,
      'duplicateSimilarityThreshold', sal.duplicate_similarity_threshold,
      'duplicateBlockThreshold', sal.duplicate_block_threshold,
      'duplicateBlockHours', sal.duplicate_block_hours,
      'maxServicesInContext', sal.max_services_in_context,
      'maxDistrictsInContext', sal.max_districts_in_context,
      'maxProductCategoriesInContext', sal.max_product_categories_in_context,
      'maxProductsPerCategoryInContext', sal.max_products_per_category_in_context,
      'customerProfileTicketLimit', sal.customer_profile_ticket_limit,
      'servicesCacheTtlMs', sal.services_cache_ttl_ms,
      'districtsCacheTtlMs', sal.districts_cache_ttl_ms,
      'productsCacheTtlMs', sal.products_cache_ttl_ms,
      'multiProblemCacheTtlMs', sal.multi_problem_cache_ttl_ms,
      'summaryMaxChars', sal.summary_max_chars,
      'embeddingMaxInputChars', sal.embedding_max_input_chars,
      'multiProblemConfidenceThreshold', sal.multi_problem_confidence_threshold,
      'minMessagesForTicketAnalysis', sal.min_messages_for_ticket_analysis
    )
  INTO v_tier_quotas, v_tier_models, v_tier_temps, v_tier_context, v_tier_cache, v_tier_features, v_tier_safety, v_tier_phase1
  FROM public.subscription_ai_limits sal
  WHERE sal.subscription_tier = v_subscription_tier;
  
  -- Merge tier chunks
  v_tier_limits := v_tier_quotas || v_tier_models || v_tier_temps || v_tier_context || v_tier_cache || v_tier_features || v_tier_safety || v_tier_phase1;
  
  -- Get tenant overrides in chunks
  SELECT 
    -- Chunk 1: Quota overrides
    jsonb_build_object(
      'messagesPerDay', COALESCE(tal.messages_per_day_override, (v_tier_limits->>'messagesPerDay')::integer),
      'messagesPerMonth', COALESCE(tal.messages_per_month_override, (v_tier_limits->>'messagesPerMonth')::integer),
      'aiTokensPerMonth', COALESCE(tal.ai_tokens_per_month_override, (v_tier_limits->>'aiTokensPerMonth')::integer),
      'messagesPerMinute', COALESCE(tal.messages_per_minute_override, (v_tier_limits->>'messagesPerMinute')::integer),
      'messagesPerHour', COALESCE(tal.messages_per_hour_override, (v_tier_limits->>'messagesPerHour')::integer),
      'cooldownAfterLimitSeconds', COALESCE(tal.cooldown_after_limit_seconds_override, (v_tier_limits->>'cooldownAfterLimitSeconds')::integer),
      'contactMessagesPerDay', COALESCE(tal.contact_messages_per_day_override, (v_tier_limits->>'contactMessagesPerDay')::integer)
    ),
    -- Chunk 2: Model overrides
    jsonb_build_object(
      'primaryAiProvider', COALESCE(tal.primary_ai_provider_override, v_tier_limits->>'primaryAiProvider'),
      'fallbackEnabled', COALESCE(tal.fallback_enabled_override, (v_tier_limits->>'fallbackEnabled')::boolean),
      'modelTemperature', COALESCE(tal.model_temperature_override, (v_tier_limits->>'modelTemperature')::numeric),
      'maxResponseTokens', COALESCE(tal.max_response_tokens_override, (v_tier_limits->>'maxResponseTokens')::integer),
      'maxInputMessageLength', COALESCE(tal.max_input_message_length_override, (v_tier_limits->>'maxInputMessageLength')::integer),
      'geminiModel', COALESCE(tal.gemini_model_override, v_tier_limits->>'geminiModel'),
      'groqModel', COALESCE(tal.groq_model_override, v_tier_limits->>'groqModel'),
      'openaiModel', COALESCE(tal.openai_model_override, v_tier_limits->>'openaiModel'),
      'anthropicModel', COALESCE(tal.anthropic_model_override, v_tier_limits->>'anthropicModel'),
      'embeddingModel', COALESCE(tal.embedding_model_override, v_tier_limits->>'embeddingModel'),
      'embeddingProvider', COALESCE(tal.embedding_provider_override, v_tier_limits->>'embeddingProvider'),
      'fallbackProviderOrder', COALESCE(to_jsonb(tal.fallback_provider_order_override), v_tier_limits->'fallbackProviderOrder'),
      'baseSystemPrompt', COALESCE(tal.base_system_prompt_override, v_tier_limits->>'baseSystemPrompt'),
      'systemPromptLanguage', COALESCE(tal.system_prompt_language_override, v_tier_limits->>'systemPromptLanguage')
    ),
    -- Chunk 3: Temperature and token overrides
    jsonb_build_object(
      'classificationTemperature', COALESCE(tal.classification_temperature_override, (v_tier_limits->>'classificationTemperature')::numeric),
      'summarizationTemperature', COALESCE(tal.summarization_temperature_override, (v_tier_limits->>'summarizationTemperature')::numeric),
      'analysisTemperature', COALESCE(tal.analysis_temperature_override, (v_tier_limits->>'analysisTemperature')::numeric),
      'classificationMaxTokens', COALESCE(tal.classification_max_tokens_override, (v_tier_limits->>'classificationMaxTokens')::integer),
      'summarizationMaxTokens', COALESCE(tal.summarization_max_tokens_override, (v_tier_limits->>'summarizationMaxTokens')::integer),
      'analysisMaxTokens', COALESCE(tal.analysis_max_tokens_override, (v_tier_limits->>'analysisMaxTokens')::integer),
      'maxRetries', COALESCE(tal.max_retries_override, (v_tier_limits->>'maxRetries')::integer),
      'initialRetryDelayMs', COALESCE(tal.initial_retry_delay_ms_override, (v_tier_limits->>'initialRetryDelayMs')::integer),
      'keyCooldownMs', COALESCE(tal.key_cooldown_ms_override, (v_tier_limits->>'keyCooldownMs')::integer)
    ),
    -- Chunk 4: Context overrides
    jsonb_build_object(
      'maxHistoryMessages', COALESCE(tal.max_history_messages_override, (v_tier_limits->>'maxHistoryMessages')::integer),
      'maxContextChars', COALESCE(tal.max_context_chars_override, (v_tier_limits->>'maxContextChars')::integer),
      'maxMessagesPerSession', COALESCE(tal.max_messages_per_session_override, (v_tier_limits->>'maxMessagesPerSession')::integer),
      'maxHistoryCharsPerMessage', COALESCE(tal.max_history_chars_per_message_override, (v_tier_limits->>'maxHistoryCharsPerMessage')::integer),
      'recentMessagesToKeep', COALESCE(tal.recent_messages_to_keep_override, (v_tier_limits->>'recentMessagesToKeep')::integer),
      'charsPerToken', COALESCE(tal.chars_per_token_override, (v_tier_limits->>'charsPerToken')::integer),
      'maxRelevantOlderMessages', COALESCE(tal.max_relevant_older_messages_override, (v_tier_limits->>'maxRelevantOlderMessages')::integer),
      'relevanceThreshold', COALESCE(tal.relevance_threshold_override, (v_tier_limits->>'relevanceThreshold')::numeric)
    ),
    -- Chunk 5: Cache TTL overrides
    jsonb_build_object(
      'summaryCacheTtlMs', COALESCE(tal.summary_cache_ttl_ms_override, (v_tier_limits->>'summaryCacheTtlMs')::integer),
      'categoryCacheTtlMs', COALESCE(tal.category_cache_ttl_ms_override, (v_tier_limits->>'categoryCacheTtlMs')::integer),
      'entityCacheTtlMs', COALESCE(tal.entity_cache_ttl_ms_override, (v_tier_limits->>'entityCacheTtlMs')::integer),
      'stateCacheTtlMs', COALESCE(tal.state_cache_ttl_ms_override, (v_tier_limits->>'stateCacheTtlMs')::integer),
      'profileCacheTtlMs', COALESCE(tal.profile_cache_ttl_ms_override, (v_tier_limits->>'profileCacheTtlMs')::integer),
      'problemCacheTtlMs', COALESCE(tal.problem_cache_ttl_ms_override, (v_tier_limits->>'problemCacheTtlMs')::integer),
      'intentCacheTtlMs', COALESCE(tal.intent_cache_ttl_ms_override, (v_tier_limits->>'intentCacheTtlMs')::integer),
      'examplesCacheTtlMs', COALESCE(tal.examples_cache_ttl_ms_override, (v_tier_limits->>'examplesCacheTtlMs')::integer),
      'businessHoursCacheTtlMs', COALESCE(tal.business_hours_cache_ttl_ms_override, (v_tier_limits->>'businessHoursCacheTtlMs')::integer)
    ),
    -- Chunk 6: Feature overrides
    jsonb_build_object(
      'useOwnApiKeys', tal.use_own_api_keys,
      'enableConversationState', COALESCE(tal.enable_conversation_state_override, (v_tier_limits->>'enableConversationState')::boolean),
      'enableMultiProblemDetection', COALESCE(tal.enable_multi_problem_detection_override, (v_tier_limits->>'enableMultiProblemDetection')::boolean),
      'enableProblemRefinement', COALESCE(tal.enable_problem_refinement_override, (v_tier_limits->>'enableProblemRefinement')::boolean),
      'enableEntityExtraction', COALESCE(tal.enable_entity_extraction_override, (v_tier_limits->>'enableEntityExtraction')::boolean),
      'enableIntentClassification', COALESCE(tal.enable_intent_classification_override, (v_tier_limits->>'enableIntentClassification')::boolean),
      'enableFewShotLearning', COALESCE(tal.enable_few_shot_learning_override, (v_tier_limits->>'enableFewShotLearning')::boolean),
      'enableSmartContext', COALESCE(tal.enable_smart_context_override, (v_tier_limits->>'enableSmartContext')::boolean),
      'enableDuplicateDetection', COALESCE(tal.enable_duplicate_detection_override, (v_tier_limits->>'enableDuplicateDetection')::boolean),
      'enableStructuredOutput', COALESCE(tal.enable_structured_output_override, (v_tier_limits->>'enableStructuredOutput')::boolean),
      'enableServices', COALESCE(tal.enable_services_override, (v_tier_limits->>'enableServices')::boolean),
      'enableConversationSummary', COALESCE(tal.enable_conversation_summary_override, (v_tier_limits->>'enableConversationSummary')::boolean),
      'enableCustomerProfile', COALESCE(tal.enable_customer_profile_override, (v_tier_limits->>'enableCustomerProfile')::boolean),
      'enableBusinessHoursContext', COALESCE(tal.enable_business_hours_context_override, (v_tier_limits->>'enableBusinessHoursContext')::boolean),
      'enableKnowledgeBase', COALESCE(tal.enable_knowledge_base_override, (v_tier_limits->>'enableKnowledgeBase')::boolean),
      'enableTicketCreation', COALESCE(tal.enable_ticket_creation_override, (v_tier_limits->>'enableTicketCreation')::boolean),
      'enableHumanHandoff', COALESCE(tal.enable_human_handoff_override, (v_tier_limits->>'enableHumanHandoff')::boolean)
    ),
    -- Chunk 7: Safety, channels, and status overrides
    jsonb_build_object(
      'allowedChannels', COALESCE(to_jsonb(tal.allowed_channels_override), v_tier_limits->'allowedChannels'),
      'maxChannels', COALESCE(tal.max_channels_override, (v_tier_limits->>'maxChannels')::integer),
      'contentFilterLevel', COALESCE(tal.content_filter_level_override, v_tier_limits->>'contentFilterLevel'),
      'autoEscalateAfterTurns', COALESCE(tal.auto_escalate_after_turns_override, (v_tier_limits->>'autoEscalateAfterTurns')::integer),
      'escalateOnNegativeSentiment', COALESCE(tal.escalate_on_negative_sentiment_override, (v_tier_limits->>'escalateOnNegativeSentiment')::boolean),
      'aiEnabled', tal.ai_enabled,
      'suspendedUntil', tal.suspended_until,
      'suspensionReason', tal.suspension_reason
    ),
    -- Chunk 8: Phase 1 new column overrides
    jsonb_build_object(
      'enableCategoryContext', COALESCE(tal.enable_category_context_override, (v_tier_limits->>'enableCategoryContext')::boolean),
      'enableServiceContext', COALESCE(tal.enable_service_context_override, (v_tier_limits->>'enableServiceContext')::boolean),
      'enableDistrictContext', COALESCE(tal.enable_district_context_override, (v_tier_limits->>'enableDistrictContext')::boolean),
      'enableProductContext', COALESCE(tal.enable_product_context_override, (v_tier_limits->>'enableProductContext')::boolean),
      'kbMatchCount', COALESCE(tal.kb_match_count_override, (v_tier_limits->>'kbMatchCount')::integer),
      'kbMatchThreshold', COALESCE(tal.kb_match_threshold_override, (v_tier_limits->>'kbMatchThreshold')::numeric),
      'duplicateCheckHoursBack', COALESCE(tal.duplicate_check_hours_back_override, (v_tier_limits->>'duplicateCheckHoursBack')::integer),
      'duplicateSimilarityThreshold', COALESCE(tal.duplicate_similarity_threshold_override, (v_tier_limits->>'duplicateSimilarityThreshold')::numeric),
      'duplicateBlockThreshold', COALESCE(tal.duplicate_block_threshold_override, (v_tier_limits->>'duplicateBlockThreshold')::numeric),
      'duplicateBlockHours', COALESCE(tal.duplicate_block_hours_override, (v_tier_limits->>'duplicateBlockHours')::integer),
      'maxServicesInContext', COALESCE(tal.max_services_in_context_override, (v_tier_limits->>'maxServicesInContext')::integer),
      'maxDistrictsInContext', COALESCE(tal.max_districts_in_context_override, (v_tier_limits->>'maxDistrictsInContext')::integer),
      'maxProductCategoriesInContext', COALESCE(tal.max_product_categories_in_context_override, (v_tier_limits->>'maxProductCategoriesInContext')::integer),
      'maxProductsPerCategoryInContext', COALESCE(tal.max_products_per_category_in_context_override, (v_tier_limits->>'maxProductsPerCategoryInContext')::integer),
      'customerProfileTicketLimit', COALESCE(tal.customer_profile_ticket_limit_override, (v_tier_limits->>'customerProfileTicketLimit')::integer),
      'servicesCacheTtlMs', COALESCE(tal.services_cache_ttl_ms_override, (v_tier_limits->>'servicesCacheTtlMs')::integer),
      'districtsCacheTtlMs', COALESCE(tal.districts_cache_ttl_ms_override, (v_tier_limits->>'districtsCacheTtlMs')::integer),
      'productsCacheTtlMs', COALESCE(tal.products_cache_ttl_ms_override, (v_tier_limits->>'productsCacheTtlMs')::integer),
      'multiProblemCacheTtlMs', COALESCE(tal.multi_problem_cache_ttl_ms_override, (v_tier_limits->>'multiProblemCacheTtlMs')::integer),
      'summaryMaxChars', COALESCE(tal.summary_max_chars_override, (v_tier_limits->>'summaryMaxChars')::integer),
      'embeddingMaxInputChars', COALESCE(tal.embedding_max_input_chars_override, (v_tier_limits->>'embeddingMaxInputChars')::integer),
      'multiProblemConfidenceThreshold', COALESCE(tal.multi_problem_confidence_threshold_override, (v_tier_limits->>'multiProblemConfidenceThreshold')::numeric),
      'minMessagesForTicketAnalysis', COALESCE(tal.min_messages_for_ticket_analysis_override, (v_tier_limits->>'minMessagesForTicketAnalysis')::integer)
    ),
    -- Usage stats
    jsonb_build_object(
      'messagesToday', tal.messages_today,
      'messagesThisMonth', tal.messages_this_month,
      'tokensThisMonth', tal.tokens_this_month,
      'lastDailyReset', tal.last_daily_reset,
      'lastMonthlyReset', tal.last_monthly_reset,
      'totalMessagesAllTime', tal.total_messages_all_time,
      'totalTokensAllTime', tal.total_tokens_all_time,
      'totalSessionsAllTime', tal.total_sessions_all_time,
      'totalTicketsCreated', tal.total_tickets_created,
      'totalEscalations', tal.total_escalations
    )
  INTO v_override_quotas, v_override_models, v_override_temps, v_override_context, v_override_cache, v_override_features, v_override_safety, v_override_phase1, v_tenant_usage
  FROM public.tenant_ai_limits tal
  WHERE tal.tenant_id = p_tenant_id;
  
  -- Merge override chunks
  IF v_override_quotas IS NOT NULL THEN
    v_tenant_overrides := v_override_quotas || v_override_models || v_override_temps || v_override_context || v_override_cache || v_override_features || v_override_safety || v_override_phase1;
    
    -- Build _overrides object in chunks to avoid 100 argument limit
    SELECT 
      -- Chunk 1: Quota overrides
      jsonb_build_object(
        'messagesPerDay', tal.messages_per_day_override IS NOT NULL,
        'messagesPerMonth', tal.messages_per_month_override IS NOT NULL,
        'aiTokensPerMonth', tal.ai_tokens_per_month_override IS NOT NULL,
        'messagesPerMinute', tal.messages_per_minute_override IS NOT NULL,
        'messagesPerHour', tal.messages_per_hour_override IS NOT NULL,
        'cooldownAfterLimitSeconds', tal.cooldown_after_limit_seconds_override IS NOT NULL,
        'contactMessagesPerDay', tal.contact_messages_per_day_override IS NOT NULL
      ),
      -- Chunk 2: Model overrides
      jsonb_build_object(
        'primaryAiProvider', tal.primary_ai_provider_override IS NOT NULL,
        'fallbackEnabled', tal.fallback_enabled_override IS NOT NULL,
        'modelTemperature', tal.model_temperature_override IS NOT NULL,
        'maxResponseTokens', tal.max_response_tokens_override IS NOT NULL,
        'maxInputMessageLength', tal.max_input_message_length_override IS NOT NULL,
        'geminiModel', tal.gemini_model_override IS NOT NULL,
        'groqModel', tal.groq_model_override IS NOT NULL,
        'openaiModel', tal.openai_model_override IS NOT NULL,
        'anthropicModel', tal.anthropic_model_override IS NOT NULL,
        'embeddingModel', tal.embedding_model_override IS NOT NULL,
        'embeddingProvider', tal.embedding_provider_override IS NOT NULL,
        'fallbackProviderOrder', tal.fallback_provider_order_override IS NOT NULL,
        'baseSystemPrompt', tal.base_system_prompt_override IS NOT NULL,
        'systemPromptLanguage', tal.system_prompt_language_override IS NOT NULL
      ),
      -- Chunk 3: Temperature and token overrides
      jsonb_build_object(
        'classificationTemperature', tal.classification_temperature_override IS NOT NULL,
        'summarizationTemperature', tal.summarization_temperature_override IS NOT NULL,
        'analysisTemperature', tal.analysis_temperature_override IS NOT NULL,
        'classificationMaxTokens', tal.classification_max_tokens_override IS NOT NULL,
        'summarizationMaxTokens', tal.summarization_max_tokens_override IS NOT NULL,
        'analysisMaxTokens', tal.analysis_max_tokens_override IS NOT NULL,
        'maxRetries', tal.max_retries_override IS NOT NULL,
        'initialRetryDelayMs', tal.initial_retry_delay_ms_override IS NOT NULL,
        'keyCooldownMs', tal.key_cooldown_ms_override IS NOT NULL
      ),
      -- Chunk 4: Context overrides
      jsonb_build_object(
        'maxHistoryMessages', tal.max_history_messages_override IS NOT NULL,
        'maxContextChars', tal.max_context_chars_override IS NOT NULL,
        'maxMessagesPerSession', tal.max_messages_per_session_override IS NOT NULL,
        'maxHistoryCharsPerMessage', tal.max_history_chars_per_message_override IS NOT NULL,
        'recentMessagesToKeep', tal.recent_messages_to_keep_override IS NOT NULL,
        'charsPerToken', tal.chars_per_token_override IS NOT NULL,
        'maxRelevantOlderMessages', tal.max_relevant_older_messages_override IS NOT NULL,
        'relevanceThreshold', tal.relevance_threshold_override IS NOT NULL
      ),
      -- Chunk 5: Cache TTL overrides
      jsonb_build_object(
        'summaryCacheTtlMs', tal.summary_cache_ttl_ms_override IS NOT NULL,
        'categoryCacheTtlMs', tal.category_cache_ttl_ms_override IS NOT NULL,
        'entityCacheTtlMs', tal.entity_cache_ttl_ms_override IS NOT NULL,
        'stateCacheTtlMs', tal.state_cache_ttl_ms_override IS NOT NULL,
        'profileCacheTtlMs', tal.profile_cache_ttl_ms_override IS NOT NULL,
        'problemCacheTtlMs', tal.problem_cache_ttl_ms_override IS NOT NULL,
        'intentCacheTtlMs', tal.intent_cache_ttl_ms_override IS NOT NULL,
        'examplesCacheTtlMs', tal.examples_cache_ttl_ms_override IS NOT NULL,
        'businessHoursCacheTtlMs', tal.business_hours_cache_ttl_ms_override IS NOT NULL
      ),
      -- Chunk 6: Feature toggles (16 original)
      jsonb_build_object(
        'enableConversationState', tal.enable_conversation_state_override IS NOT NULL,
        'enableMultiProblemDetection', tal.enable_multi_problem_detection_override IS NOT NULL,
        'enableProblemRefinement', tal.enable_problem_refinement_override IS NOT NULL,
        'enableEntityExtraction', tal.enable_entity_extraction_override IS NOT NULL,
        'enableIntentClassification', tal.enable_intent_classification_override IS NOT NULL,
        'enableFewShotLearning', tal.enable_few_shot_learning_override IS NOT NULL,
        'enableSmartContext', tal.enable_smart_context_override IS NOT NULL,
        'enableDuplicateDetection', tal.enable_duplicate_detection_override IS NOT NULL,
        'enableStructuredOutput', tal.enable_structured_output_override IS NOT NULL,
        'enableServices', tal.enable_services_override IS NOT NULL,
        'enableConversationSummary', tal.enable_conversation_summary_override IS NOT NULL,
        'enableCustomerProfile', tal.enable_customer_profile_override IS NOT NULL,
        'enableBusinessHoursContext', tal.enable_business_hours_context_override IS NOT NULL,
        'enableKnowledgeBase', tal.enable_knowledge_base_override IS NOT NULL,
        'enableTicketCreation', tal.enable_ticket_creation_override IS NOT NULL,
        'enableHumanHandoff', tal.enable_human_handoff_override IS NOT NULL
      ),
      -- Chunk 7: Safety + 4 context toggles
      jsonb_build_object(
        'contentFilterLevel', tal.content_filter_level_override IS NOT NULL,
        'autoEscalateAfterTurns', tal.auto_escalate_after_turns_override IS NOT NULL,
        'escalateOnNegativeSentiment', tal.escalate_on_negative_sentiment_override IS NOT NULL,
        'enableCategoryContext', tal.enable_category_context_override IS NOT NULL,
        'enableServiceContext', tal.enable_service_context_override IS NOT NULL,
        'enableDistrictContext', tal.enable_district_context_override IS NOT NULL,
        'enableProductContext', tal.enable_product_context_override IS NOT NULL
      ),
      -- Chunk 8: Phase 1 settings (KB, duplicate, context limits)
      jsonb_build_object(
        'kbMatchCount', tal.kb_match_count_override IS NOT NULL,
        'kbMatchThreshold', tal.kb_match_threshold_override IS NOT NULL,
        'duplicateCheckHoursBack', tal.duplicate_check_hours_back_override IS NOT NULL,
        'duplicateSimilarityThreshold', tal.duplicate_similarity_threshold_override IS NOT NULL,
        'duplicateBlockThreshold', tal.duplicate_block_threshold_override IS NOT NULL,
        'duplicateBlockHours', tal.duplicate_block_hours_override IS NOT NULL,
        'maxServicesInContext', tal.max_services_in_context_override IS NOT NULL,
        'maxDistrictsInContext', tal.max_districts_in_context_override IS NOT NULL,
        'maxProductCategoriesInContext', tal.max_product_categories_in_context_override IS NOT NULL,
        'maxProductsPerCategoryInContext', tal.max_products_per_category_in_context_override IS NOT NULL,
        'customerProfileTicketLimit', tal.customer_profile_ticket_limit_override IS NOT NULL,
        'servicesCacheTtlMs', tal.services_cache_ttl_ms_override IS NOT NULL,
        'districtsCacheTtlMs', tal.districts_cache_ttl_ms_override IS NOT NULL,
        'productsCacheTtlMs', tal.products_cache_ttl_ms_override IS NOT NULL,
        'multiProblemCacheTtlMs', tal.multi_problem_cache_ttl_ms_override IS NOT NULL,
        'summaryMaxChars', tal.summary_max_chars_override IS NOT NULL,
        'embeddingMaxInputChars', tal.embedding_max_input_chars_override IS NOT NULL,
        'multiProblemConfidenceThreshold', tal.multi_problem_confidence_threshold_override IS NOT NULL,
        'minMessagesForTicketAnalysis', tal.min_messages_for_ticket_analysis_override IS NOT NULL,
        'allowedChannels', tal.allowed_channels_override IS NOT NULL,
        'maxChannels', tal.max_channels_override IS NOT NULL
      )
    INTO v_overrides_quotas, v_overrides_models, v_overrides_temps, v_overrides_context, v_overrides_cache, v_overrides_features, v_overrides_safety, v_overrides_phase1
    FROM public.tenant_ai_limits tal
    WHERE tal.tenant_id = p_tenant_id;
    
    -- Merge override chunks
    v_overrides := v_overrides_quotas || v_overrides_models || v_overrides_temps || v_overrides_context || v_overrides_cache || v_overrides_features || v_overrides_safety || v_overrides_phase1;
  END IF;
  
  -- Build result
  IF v_tenant_overrides IS NOT NULL THEN
    v_result := v_tier_limits || v_tenant_overrides || jsonb_build_object('usage', v_tenant_usage, '_overrides', COALESCE(v_overrides, '{}'::jsonb));
  ELSE
    -- No tenant-specific limits, use tier defaults
    v_result := v_tier_limits || jsonb_build_object(
      'aiEnabled', true,
      'suspendedUntil', NULL,
      'suspensionReason', NULL,
      'usage', jsonb_build_object(
        'messagesToday', 0,
        'messagesThisMonth', 0,
        'tokensThisMonth', 0,
        'totalMessagesAllTime', 0,
        'totalTokensAllTime', 0,
        'totalSessionsAllTime', 0,
        'totalTicketsCreated', 0,
        'totalEscalations', 0
      ),
      '_overrides', '{}'::jsonb
    );
  END IF;
  
  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_tenant_ai_limits IS 'Get effective AI limits for a tenant (merges tier defaults with tenant overrides). Returns _overrides object indicating which fields are tenant-specific overrides.';

-- Check if tenant can send AI message (quota and rate limit check)
CREATE OR REPLACE FUNCTION public.check_ai_quota(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limits jsonb;
  v_can_send boolean := true;
  v_reason text;
  v_messages_today integer;
  v_messages_month integer;
  v_tokens_month integer;
  v_daily_limit integer;
  v_monthly_limit integer;
  v_token_limit integer;
BEGIN
  -- Get effective limits
  v_limits := public.get_tenant_ai_limits(p_tenant_id);
  
  IF v_limits IS NULL THEN
    RETURN jsonb_build_object('canSend', false, 'reason', 'Tenant not found');
  END IF;
  
  -- Check if AI is enabled
  IF NOT (v_limits->>'aiEnabled')::boolean THEN
    RETURN jsonb_build_object('canSend', false, 'reason', 'AI is disabled for this tenant');
  END IF;
  
  -- Check suspension
  IF v_limits->>'suspendedUntil' IS NOT NULL AND (v_limits->>'suspendedUntil')::timestamptz > now() THEN
    RETURN jsonb_build_object(
      'canSend', false, 
      'reason', COALESCE(v_limits->>'suspensionReason', 'Tenant is suspended'),
      'suspendedUntil', v_limits->>'suspendedUntil'
    );
  END IF;
  
  -- Reset stale daily counters (prevents deadlock: quota rejects → increment never runs → counter never resets)
  UPDATE public.tenant_ai_limits
  SET messages_today = 0, last_daily_reset = now()
  WHERE tenant_id = p_tenant_id
    AND last_daily_reset::date < CURRENT_DATE;

  -- Reset stale monthly counters
  UPDATE public.tenant_ai_limits
  SET messages_this_month = 0, tokens_this_month = 0, last_monthly_reset = now()
  WHERE tenant_id = p_tenant_id
    AND date_trunc('month', last_monthly_reset) < date_trunc('month', now());

  -- Re-read limits after potential counter resets
  v_limits := public.get_tenant_ai_limits(p_tenant_id);

  -- Get usage
  v_messages_today := COALESCE((v_limits->'usage'->>'messagesToday')::integer, 0);
  v_messages_month := COALESCE((v_limits->'usage'->>'messagesThisMonth')::integer, 0);
  v_tokens_month := COALESCE((v_limits->'usage'->>'tokensThisMonth')::integer, 0);
  v_daily_limit := (v_limits->>'messagesPerDay')::integer;
  v_monthly_limit := (v_limits->>'messagesPerMonth')::integer;
  v_token_limit := (v_limits->>'aiTokensPerMonth')::integer;
  
  -- Check daily limit (NULL = unlimited)
  IF v_daily_limit IS NOT NULL AND v_messages_today >= v_daily_limit THEN
    RETURN jsonb_build_object(
      'canSend', false, 
      'reason', 'Daily message limit reached',
      'limit', v_daily_limit,
      'used', v_messages_today
    );
  END IF;
  
  -- Check monthly limit (NULL = unlimited)
  IF v_monthly_limit IS NOT NULL AND v_messages_month >= v_monthly_limit THEN
    RETURN jsonb_build_object(
      'canSend', false, 
      'reason', 'Monthly message limit reached',
      'limit', v_monthly_limit,
      'used', v_messages_month
    );
  END IF;
  
  -- Check monthly token limit (NULL = unlimited)
  IF v_token_limit IS NOT NULL AND v_tokens_month >= v_token_limit THEN
    RETURN jsonb_build_object(
      'canSend', false, 
      'reason', 'Monthly token limit reached',
      'limit', v_token_limit,
      'used', v_tokens_month
    );
  END IF;
  
  RETURN jsonb_build_object(
    'canSend', true,
    'dailyRemaining', CASE WHEN v_daily_limit IS NULL THEN NULL ELSE v_daily_limit - v_messages_today END,
    'monthlyRemaining', CASE WHEN v_monthly_limit IS NULL THEN NULL ELSE v_monthly_limit - v_messages_month END,
    'tokensRemaining', CASE WHEN v_token_limit IS NULL THEN NULL ELSE v_token_limit - v_tokens_month END
  );
END;
$$;

COMMENT ON FUNCTION public.check_ai_quota IS 'Check if tenant can send AI message (quota check)';

-- Increment AI usage counters
CREATE OR REPLACE FUNCTION public.increment_ai_usage(
  p_tenant_id uuid,
  p_messages integer DEFAULT 1,
  p_tokens integer DEFAULT 0,
  p_session_started boolean DEFAULT false,
  p_ticket_created boolean DEFAULT false,
  p_escalated boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limits_id uuid;
  v_last_daily_reset timestamptz;
  v_last_monthly_reset timestamptz;
BEGIN
  -- Ensure tenant_ai_limits row exists
  INSERT INTO public.tenant_ai_limits (tenant_id)
  VALUES (p_tenant_id)
  ON CONFLICT (tenant_id) DO NOTHING;
  
  -- Get current reset timestamps
  SELECT id, last_daily_reset, last_monthly_reset
  INTO v_limits_id, v_last_daily_reset, v_last_monthly_reset
  FROM public.tenant_ai_limits
  WHERE tenant_id = p_tenant_id;
  
  -- Reset daily counter if new day
  IF v_last_daily_reset::date < CURRENT_DATE THEN
    UPDATE public.tenant_ai_limits
    SET messages_today = 0, last_daily_reset = now()
    WHERE tenant_id = p_tenant_id;
  END IF;
  
  -- Reset monthly counter if new month
  IF date_trunc('month', v_last_monthly_reset) < date_trunc('month', now()) THEN
    UPDATE public.tenant_ai_limits
    SET messages_this_month = 0, tokens_this_month = 0, last_monthly_reset = now()
    WHERE tenant_id = p_tenant_id;
  END IF;
  
  -- Increment counters
  UPDATE public.tenant_ai_limits
  SET
    messages_today = messages_today + p_messages,
    messages_this_month = messages_this_month + p_messages,
    tokens_this_month = tokens_this_month + p_tokens,
    total_messages_all_time = total_messages_all_time + p_messages,
    total_tokens_all_time = total_tokens_all_time + p_tokens,
    total_sessions_all_time = total_sessions_all_time + CASE WHEN p_session_started THEN 1 ELSE 0 END,
    total_tickets_created = total_tickets_created + CASE WHEN p_ticket_created THEN 1 ELSE 0 END,
    total_escalations = total_escalations + CASE WHEN p_escalated THEN 1 ELSE 0 END,
    updated_at = now()
  WHERE tenant_id = p_tenant_id;
  
  RETURN jsonb_build_object('success', true);
END;
$$;

COMMENT ON FUNCTION public.increment_ai_usage IS 'Increment AI usage counters for a tenant';

-- ============================================================================
-- FLEXIBLE TENANT AI LIMITS MANAGEMENT
-- ============================================================================
-- Supports: Full reset, partial updates, individual field clearing, batch ops
-- Preserves: Usage tracking, historical stats, status fields
-- ============================================================================

CREATE OR REPLACE FUNCTION public.manage_tenant_ai_limits(
  p_tenant_id uuid,
  p_settings jsonb,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result_id uuid;
  v_operation text;
  v_affected_fields integer := 0;
  v_reset_usage boolean := false;
  v_reset_type text;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Unauthorized: system admin access required'
    );
  END IF;

  -- Determine operation mode
  v_operation := COALESCE(p_settings->>'_operation', 'upsert');
  v_reset_usage := COALESCE((p_settings->>'_resetUsage')::boolean, false);
  v_reset_type := COALESCE(p_settings->>'_resetType', 'overrides_only'); -- 'overrides_only', 'usage_only', 'all'

  -- ============================================================================
  -- OPERATION: Full Reset (clear all overrides to NULL, preserve or reset usage)
  -- ============================================================================
  IF v_operation = 'reset' THEN
    
    -- Reset usage tracking if requested
    IF v_reset_usage OR v_reset_type = 'usage_only' OR v_reset_type = 'all' THEN
      UPDATE public.tenant_ai_limits
      SET 
        messages_today = 0,
        messages_this_month = 0,
        tokens_this_month = 0,
        last_daily_reset = now(),
        last_monthly_reset = now(),
        updated_by = p_user_id,
        updated_at = now()
      WHERE tenant_id = p_tenant_id;
    END IF;

    -- Reset all overrides to NULL (preserve usage tracking)
    IF v_reset_type = 'overrides_only' OR v_reset_type = 'all' THEN
      UPDATE public.tenant_ai_limits
      SET 
        -- Quotas
        messages_per_day_override = NULL,
        messages_per_month_override = NULL,
        ai_tokens_per_month_override = NULL,
        -- Rate limits
        messages_per_minute_override = NULL,
        messages_per_hour_override = NULL,
        cooldown_after_limit_seconds_override = NULL,
        contact_messages_per_day_override = NULL,
        -- Model settings
        primary_ai_provider_override = NULL,
        fallback_enabled_override = NULL,
        model_temperature_override = NULL,
        max_response_tokens_override = NULL,
        max_input_message_length_override = NULL,
        -- Model names
        gemini_model_override = NULL,
        groq_model_override = NULL,
        openai_model_override = NULL,
        anthropic_model_override = NULL,
        embedding_model_override = NULL,
        embedding_provider_override = NULL,
        fallback_provider_order_override = NULL,
        -- System prompt
        base_system_prompt_override = NULL,
        system_prompt_language_override = NULL,
        -- Task temperatures
        classification_temperature_override = NULL,
        summarization_temperature_override = NULL,
        analysis_temperature_override = NULL,
        -- Task max tokens
        classification_max_tokens_override = NULL,
        summarization_max_tokens_override = NULL,
        analysis_max_tokens_override = NULL,
        -- Retry & Failover
        max_retries_override = NULL,
        initial_retry_delay_ms_override = NULL,
        key_cooldown_ms_override = NULL,
        -- Context & History
        max_history_messages_override = NULL,
        max_context_chars_override = NULL,
        max_messages_per_session_override = NULL,
        max_history_chars_per_message_override = NULL,
        recent_messages_to_keep_override = NULL,
        chars_per_token_override = NULL,
        -- Smart Context
        max_relevant_older_messages_override = NULL,
        relevance_threshold_override = NULL,
        -- Cache TTLs (original 9)
        summary_cache_ttl_ms_override = NULL,
        category_cache_ttl_ms_override = NULL,
        entity_cache_ttl_ms_override = NULL,
        state_cache_ttl_ms_override = NULL,
        profile_cache_ttl_ms_override = NULL,
        problem_cache_ttl_ms_override = NULL,
        intent_cache_ttl_ms_override = NULL,
        examples_cache_ttl_ms_override = NULL,
        business_hours_cache_ttl_ms_override = NULL,
        -- Feature toggles (16 original)
        enable_conversation_state_override = NULL,
        enable_multi_problem_detection_override = NULL,
        enable_problem_refinement_override = NULL,
        enable_entity_extraction_override = NULL,
        enable_intent_classification_override = NULL,
        enable_few_shot_learning_override = NULL,
        enable_smart_context_override = NULL,
        enable_duplicate_detection_override = NULL,
        enable_structured_output_override = NULL,
        enable_services_override = NULL,
        enable_conversation_summary_override = NULL,
        enable_customer_profile_override = NULL,
        enable_business_hours_context_override = NULL,
        enable_knowledge_base_override = NULL,
        enable_ticket_creation_override = NULL,
        enable_human_handoff_override = NULL,
        -- Feature toggles (4 new context)
        enable_category_context_override = NULL,
        enable_service_context_override = NULL,
        enable_district_context_override = NULL,
        enable_product_context_override = NULL,
        -- KB search
        kb_match_count_override = NULL,
        kb_match_threshold_override = NULL,
        -- Duplicate detection
        duplicate_check_hours_back_override = NULL,
        duplicate_similarity_threshold_override = NULL,
        duplicate_block_threshold_override = NULL,
        duplicate_block_hours_override = NULL,
        -- Context display limits
        max_services_in_context_override = NULL,
        max_districts_in_context_override = NULL,
        max_product_categories_in_context_override = NULL,
        max_products_per_category_in_context_override = NULL,
        customer_profile_ticket_limit_override = NULL,
        -- Additional cache TTLs
        services_cache_ttl_ms_override = NULL,
        districts_cache_ttl_ms_override = NULL,
        products_cache_ttl_ms_override = NULL,
        multi_problem_cache_ttl_ms_override = NULL,
        -- Other config
        summary_max_chars_override = NULL,
        embedding_max_input_chars_override = NULL,
        multi_problem_confidence_threshold_override = NULL,
        min_messages_for_ticket_analysis_override = NULL,
        -- Channels
        allowed_channels_override = NULL,
        max_channels_override = NULL,
        -- Safety
        content_filter_level_override = NULL,
        auto_escalate_after_turns_override = NULL,
        escalate_on_negative_sentiment_override = NULL,
        -- Status (preserve unless explicitly cleared)
        ai_enabled = COALESCE((p_settings->>'aiEnabled')::boolean, ai_enabled),
        suspended_until = CASE WHEN p_settings ? 'suspendedUntil' THEN (p_settings->>'suspendedUntil')::timestamptz ELSE suspended_until END,
        suspension_reason = CASE WHEN p_settings ? 'suspensionReason' THEN p_settings->>'suspensionReason' ELSE suspension_reason END,
        updated_by = p_user_id,
        updated_at = now()
      WHERE tenant_id = p_tenant_id
      RETURNING id INTO v_result_id;
    END IF;

    RETURN jsonb_build_object(
      'success', true,
      'operation', 'reset',
      'resetType', v_reset_type,
      'usageReset', v_reset_usage,
      'id', v_result_id,
      'limits', public.get_tenant_ai_limits(p_tenant_id)
    );
  END IF;

  -- ============================================================================
  -- OPERATION: Clear Specific Fields (set individual overrides to NULL)
  -- ============================================================================
  IF v_operation = 'clear_fields' THEN
    IF NOT p_settings ? '_fields' THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'clear_fields operation requires _fields array'
      );
    END IF;

    -- Build and execute dynamic SQL for clearing specific fields
    UPDATE public.tenant_ai_limits
    SET 
      -- Build dynamic case statements for each field to clear
      messages_per_day_override = CASE WHEN 'messagesPerDay' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE messages_per_day_override END,
      messages_per_month_override = CASE WHEN 'messagesPerMonth' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE messages_per_month_override END,
      ai_tokens_per_month_override = CASE WHEN 'aiTokensPerMonth' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE ai_tokens_per_month_override END,
      messages_per_minute_override = CASE WHEN 'messagesPerMinute' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE messages_per_minute_override END,
      messages_per_hour_override = CASE WHEN 'messagesPerHour' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE messages_per_hour_override END,
      cooldown_after_limit_seconds_override = CASE WHEN 'cooldownAfterLimitSeconds' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE cooldown_after_limit_seconds_override END,
      contact_messages_per_day_override = CASE WHEN 'contactMessagesPerDay' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE contact_messages_per_day_override END,
      primary_ai_provider_override = CASE WHEN 'primaryAiProvider' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE primary_ai_provider_override END,
      fallback_enabled_override = CASE WHEN 'fallbackEnabled' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE fallback_enabled_override END,
      model_temperature_override = CASE WHEN 'modelTemperature' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE model_temperature_override END,
      max_response_tokens_override = CASE WHEN 'maxResponseTokens' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_response_tokens_override END,
      max_input_message_length_override = CASE WHEN 'maxInputMessageLength' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_input_message_length_override END,
      gemini_model_override = CASE WHEN 'geminiModel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE gemini_model_override END,
      groq_model_override = CASE WHEN 'groqModel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE groq_model_override END,
      openai_model_override = CASE WHEN 'openaiModel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE openai_model_override END,
      anthropic_model_override = CASE WHEN 'anthropicModel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE anthropic_model_override END,
      embedding_model_override = CASE WHEN 'embeddingModel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE embedding_model_override END,
      embedding_provider_override = CASE WHEN 'embeddingProvider' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE embedding_provider_override END,
      fallback_provider_order_override = CASE WHEN 'fallbackProviderOrder' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE fallback_provider_order_override END,
      base_system_prompt_override = CASE WHEN 'baseSystemPrompt' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE base_system_prompt_override END,
      system_prompt_language_override = CASE WHEN 'systemPromptLanguage' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE system_prompt_language_override END,
      classification_temperature_override = CASE WHEN 'classificationTemperature' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE classification_temperature_override END,
      summarization_temperature_override = CASE WHEN 'summarizationTemperature' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE summarization_temperature_override END,
      analysis_temperature_override = CASE WHEN 'analysisTemperature' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE analysis_temperature_override END,
      classification_max_tokens_override = CASE WHEN 'classificationMaxTokens' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE classification_max_tokens_override END,
      summarization_max_tokens_override = CASE WHEN 'summarizationMaxTokens' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE summarization_max_tokens_override END,
      analysis_max_tokens_override = CASE WHEN 'analysisMaxTokens' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE analysis_max_tokens_override END,
      max_retries_override = CASE WHEN 'maxRetries' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_retries_override END,
      initial_retry_delay_ms_override = CASE WHEN 'initialRetryDelayMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE initial_retry_delay_ms_override END,
      key_cooldown_ms_override = CASE WHEN 'keyCooldownMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE key_cooldown_ms_override END,
      max_history_messages_override = CASE WHEN 'maxHistoryMessages' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_history_messages_override END,
      max_context_chars_override = CASE WHEN 'maxContextChars' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_context_chars_override END,
      max_messages_per_session_override = CASE WHEN 'maxMessagesPerSession' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_messages_per_session_override END,
      max_history_chars_per_message_override = CASE WHEN 'maxHistoryCharsPerMessage' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_history_chars_per_message_override END,
      recent_messages_to_keep_override = CASE WHEN 'recentMessagesToKeep' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE recent_messages_to_keep_override END,
      chars_per_token_override = CASE WHEN 'charsPerToken' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE chars_per_token_override END,
      max_relevant_older_messages_override = CASE WHEN 'maxRelevantOlderMessages' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_relevant_older_messages_override END,
      relevance_threshold_override = CASE WHEN 'relevanceThreshold' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE relevance_threshold_override END,
      summary_cache_ttl_ms_override = CASE WHEN 'summaryCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE summary_cache_ttl_ms_override END,
      category_cache_ttl_ms_override = CASE WHEN 'categoryCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE category_cache_ttl_ms_override END,
      entity_cache_ttl_ms_override = CASE WHEN 'entityCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE entity_cache_ttl_ms_override END,
      state_cache_ttl_ms_override = CASE WHEN 'stateCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE state_cache_ttl_ms_override END,
      profile_cache_ttl_ms_override = CASE WHEN 'profileCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE profile_cache_ttl_ms_override END,
      problem_cache_ttl_ms_override = CASE WHEN 'problemCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE problem_cache_ttl_ms_override END,
      intent_cache_ttl_ms_override = CASE WHEN 'intentCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE intent_cache_ttl_ms_override END,
      examples_cache_ttl_ms_override = CASE WHEN 'examplesCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE examples_cache_ttl_ms_override END,
      business_hours_cache_ttl_ms_override = CASE WHEN 'businessHoursCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE business_hours_cache_ttl_ms_override END,
      enable_conversation_state_override = CASE WHEN 'enableConversationState' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_conversation_state_override END,
      enable_multi_problem_detection_override = CASE WHEN 'enableMultiProblemDetection' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_multi_problem_detection_override END,
      enable_problem_refinement_override = CASE WHEN 'enableProblemRefinement' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_problem_refinement_override END,
      enable_entity_extraction_override = CASE WHEN 'enableEntityExtraction' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_entity_extraction_override END,
      enable_intent_classification_override = CASE WHEN 'enableIntentClassification' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_intent_classification_override END,
      enable_few_shot_learning_override = CASE WHEN 'enableFewShotLearning' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_few_shot_learning_override END,
      enable_smart_context_override = CASE WHEN 'enableSmartContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_smart_context_override END,
      enable_duplicate_detection_override = CASE WHEN 'enableDuplicateDetection' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_duplicate_detection_override END,
      enable_structured_output_override = CASE WHEN 'enableStructuredOutput' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_structured_output_override END,
      enable_services_override = CASE WHEN 'enableServices' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_services_override END,
      enable_conversation_summary_override = CASE WHEN 'enableConversationSummary' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_conversation_summary_override END,
      enable_customer_profile_override = CASE WHEN 'enableCustomerProfile' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_customer_profile_override END,
      enable_business_hours_context_override = CASE WHEN 'enableBusinessHoursContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_business_hours_context_override END,
      enable_knowledge_base_override = CASE WHEN 'enableKnowledgeBase' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_knowledge_base_override END,
      enable_ticket_creation_override = CASE WHEN 'enableTicketCreation' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_ticket_creation_override END,
      enable_human_handoff_override = CASE WHEN 'enableHumanHandoff' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_human_handoff_override END,
      enable_category_context_override = CASE WHEN 'enableCategoryContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_category_context_override END,
      enable_service_context_override = CASE WHEN 'enableServiceContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_service_context_override END,
      enable_district_context_override = CASE WHEN 'enableDistrictContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_district_context_override END,
      enable_product_context_override = CASE WHEN 'enableProductContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE enable_product_context_override END,
      kb_match_count_override = CASE WHEN 'kbMatchCount' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE kb_match_count_override END,
      kb_match_threshold_override = CASE WHEN 'kbMatchThreshold' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE kb_match_threshold_override END,
      duplicate_check_hours_back_override = CASE WHEN 'duplicateCheckHoursBack' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE duplicate_check_hours_back_override END,
      duplicate_similarity_threshold_override = CASE WHEN 'duplicateSimilarityThreshold' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE duplicate_similarity_threshold_override END,
      duplicate_block_threshold_override = CASE WHEN 'duplicateBlockThreshold' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE duplicate_block_threshold_override END,
      duplicate_block_hours_override = CASE WHEN 'duplicateBlockHours' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE duplicate_block_hours_override END,
      max_services_in_context_override = CASE WHEN 'maxServicesInContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_services_in_context_override END,
      max_districts_in_context_override = CASE WHEN 'maxDistrictsInContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_districts_in_context_override END,
      max_product_categories_in_context_override = CASE WHEN 'maxProductCategoriesInContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_product_categories_in_context_override END,
      max_products_per_category_in_context_override = CASE WHEN 'maxProductsPerCategoryInContext' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_products_per_category_in_context_override END,
      customer_profile_ticket_limit_override = CASE WHEN 'customerProfileTicketLimit' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE customer_profile_ticket_limit_override END,
      services_cache_ttl_ms_override = CASE WHEN 'servicesCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE services_cache_ttl_ms_override END,
      districts_cache_ttl_ms_override = CASE WHEN 'districtsCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE districts_cache_ttl_ms_override END,
      products_cache_ttl_ms_override = CASE WHEN 'productsCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE products_cache_ttl_ms_override END,
      multi_problem_cache_ttl_ms_override = CASE WHEN 'multiProblemCacheTtlMs' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE multi_problem_cache_ttl_ms_override END,
      summary_max_chars_override = CASE WHEN 'summaryMaxChars' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE summary_max_chars_override END,
      embedding_max_input_chars_override = CASE WHEN 'embeddingMaxInputChars' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE embedding_max_input_chars_override END,
      multi_problem_confidence_threshold_override = CASE WHEN 'multiProblemConfidenceThreshold' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE multi_problem_confidence_threshold_override END,
      min_messages_for_ticket_analysis_override = CASE WHEN 'minMessagesForTicketAnalysis' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE min_messages_for_ticket_analysis_override END,
      allowed_channels_override = CASE WHEN 'allowedChannels' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE allowed_channels_override END,
      max_channels_override = CASE WHEN 'maxChannels' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE max_channels_override END,
      content_filter_level_override = CASE WHEN 'contentFilterLevel' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE content_filter_level_override END,
      auto_escalate_after_turns_override = CASE WHEN 'autoEscalateAfterTurns' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE auto_escalate_after_turns_override END,
      escalate_on_negative_sentiment_override = CASE WHEN 'escalateOnNegativeSentiment' = ANY(ARRAY(SELECT jsonb_array_elements_text(p_settings->'_fields'))) THEN NULL ELSE escalate_on_negative_sentiment_override END,
      updated_by = p_user_id,
      updated_at = now()
    WHERE tenant_id = p_tenant_id
    RETURNING id INTO v_result_id;

    v_affected_fields := jsonb_array_length(p_settings->'_fields');

    RETURN jsonb_build_object(
      'success', true,
      'operation', 'clear_fields',
      'clearedFields', p_settings->'_fields',
      'clearedCount', v_affected_fields,
      'id', v_result_id,
      'limits', public.get_tenant_ai_limits(p_tenant_id)
    );
  END IF;

  -- ============================================================================
  -- OPERATION: Batch Update (update multiple fields at once)
  -- ============================================================================
  IF v_operation = 'batch_update' THEN
    -- Same as upsert but with explicit batch behavior
    -- This uses the same INSERT...ON CONFLICT pattern as the original
    INSERT INTO public.tenant_ai_limits (
      tenant_id,
      messages_per_day_override, messages_per_month_override, ai_tokens_per_month_override,
      messages_per_minute_override, messages_per_hour_override, cooldown_after_limit_seconds_override, contact_messages_per_day_override,
      primary_ai_provider_override, fallback_enabled_override, model_temperature_override, max_response_tokens_override, max_input_message_length_override,
      gemini_model_override, groq_model_override, openai_model_override, anthropic_model_override,
      embedding_model_override, embedding_provider_override, fallback_provider_order_override,
      base_system_prompt_override, system_prompt_language_override,
      classification_temperature_override, summarization_temperature_override, analysis_temperature_override,
      classification_max_tokens_override, summarization_max_tokens_override, analysis_max_tokens_override,
      max_retries_override, initial_retry_delay_ms_override, key_cooldown_ms_override,
      max_history_messages_override, max_context_chars_override, max_messages_per_session_override,
      max_history_chars_per_message_override, recent_messages_to_keep_override, chars_per_token_override,
      max_relevant_older_messages_override, relevance_threshold_override,
      summary_cache_ttl_ms_override, category_cache_ttl_ms_override, entity_cache_ttl_ms_override,
      state_cache_ttl_ms_override, profile_cache_ttl_ms_override, problem_cache_ttl_ms_override,
      intent_cache_ttl_ms_override, examples_cache_ttl_ms_override, business_hours_cache_ttl_ms_override,
      enable_conversation_state_override, enable_multi_problem_detection_override, enable_problem_refinement_override,
      enable_entity_extraction_override, enable_intent_classification_override, enable_few_shot_learning_override,
      enable_smart_context_override, enable_duplicate_detection_override, enable_structured_output_override,
      enable_services_override, enable_conversation_summary_override, enable_customer_profile_override,
      enable_business_hours_context_override, enable_knowledge_base_override, enable_ticket_creation_override, enable_human_handoff_override,
      enable_category_context_override, enable_service_context_override, enable_district_context_override, enable_product_context_override,
      kb_match_count_override, kb_match_threshold_override,
      duplicate_check_hours_back_override, duplicate_similarity_threshold_override, duplicate_block_threshold_override, duplicate_block_hours_override,
      max_services_in_context_override, max_districts_in_context_override, max_product_categories_in_context_override, max_products_per_category_in_context_override, customer_profile_ticket_limit_override,
      services_cache_ttl_ms_override, districts_cache_ttl_ms_override, products_cache_ttl_ms_override, multi_problem_cache_ttl_ms_override,
      summary_max_chars_override, embedding_max_input_chars_override, multi_problem_confidence_threshold_override, min_messages_for_ticket_analysis_override,
      allowed_channels_override, max_channels_override,
      content_filter_level_override, auto_escalate_after_turns_override, escalate_on_negative_sentiment_override,
      ai_enabled, suspended_until, suspension_reason,
      created_by, updated_by
    ) VALUES (
      p_tenant_id,
      (p_settings->>'messagesPerDay')::integer, (p_settings->>'messagesPerMonth')::integer, (p_settings->>'aiTokensPerMonth')::integer,
      (p_settings->>'messagesPerMinute')::integer, (p_settings->>'messagesPerHour')::integer, (p_settings->>'cooldownAfterLimitSeconds')::integer, (p_settings->>'contactMessagesPerDay')::integer,
      p_settings->>'primaryAiProvider', (p_settings->>'fallbackEnabled')::boolean, (p_settings->>'modelTemperature')::numeric, (p_settings->>'maxResponseTokens')::integer, (p_settings->>'maxInputMessageLength')::integer,
      p_settings->>'geminiModel', p_settings->>'groqModel', p_settings->>'openaiModel', p_settings->>'anthropicModel',
      p_settings->>'embeddingModel', p_settings->>'embeddingProvider',
      CASE WHEN p_settings->'fallbackProviderOrder' IS NOT NULL THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'fallbackProviderOrder')) ELSE NULL END,
      p_settings->>'baseSystemPrompt', p_settings->>'systemPromptLanguage',
      (p_settings->>'classificationTemperature')::numeric, (p_settings->>'summarizationTemperature')::numeric, (p_settings->>'analysisTemperature')::numeric,
      (p_settings->>'classificationMaxTokens')::integer, (p_settings->>'summarizationMaxTokens')::integer, (p_settings->>'analysisMaxTokens')::integer,
      (p_settings->>'maxRetries')::integer, (p_settings->>'initialRetryDelayMs')::integer, (p_settings->>'keyCooldownMs')::integer,
      (p_settings->>'maxHistoryMessages')::integer, (p_settings->>'maxContextChars')::integer, (p_settings->>'maxMessagesPerSession')::integer,
      (p_settings->>'maxHistoryCharsPerMessage')::integer, (p_settings->>'recentMessagesToKeep')::integer, (p_settings->>'charsPerToken')::integer,
      (p_settings->>'maxRelevantOlderMessages')::integer, (p_settings->>'relevanceThreshold')::numeric,
      (p_settings->>'summaryCacheTtlMs')::integer, (p_settings->>'categoryCacheTtlMs')::integer, (p_settings->>'entityCacheTtlMs')::integer,
      (p_settings->>'stateCacheTtlMs')::integer, (p_settings->>'profileCacheTtlMs')::integer, (p_settings->>'problemCacheTtlMs')::integer,
      (p_settings->>'intentCacheTtlMs')::integer, (p_settings->>'examplesCacheTtlMs')::integer, (p_settings->>'businessHoursCacheTtlMs')::integer,
      (p_settings->>'enableConversationState')::boolean, (p_settings->>'enableMultiProblemDetection')::boolean, (p_settings->>'enableProblemRefinement')::boolean,
      (p_settings->>'enableEntityExtraction')::boolean, (p_settings->>'enableIntentClassification')::boolean, (p_settings->>'enableFewShotLearning')::boolean,
      (p_settings->>'enableSmartContext')::boolean, (p_settings->>'enableDuplicateDetection')::boolean, (p_settings->>'enableStructuredOutput')::boolean,
      (p_settings->>'enableServices')::boolean, (p_settings->>'enableConversationSummary')::boolean, (p_settings->>'enableCustomerProfile')::boolean,
      (p_settings->>'enableBusinessHoursContext')::boolean, (p_settings->>'enableKnowledgeBase')::boolean, (p_settings->>'enableTicketCreation')::boolean, (p_settings->>'enableHumanHandoff')::boolean,
      (p_settings->>'enableCategoryContext')::boolean, (p_settings->>'enableServiceContext')::boolean, (p_settings->>'enableDistrictContext')::boolean, (p_settings->>'enableProductContext')::boolean,
      (p_settings->>'kbMatchCount')::integer, (p_settings->>'kbMatchThreshold')::numeric,
      (p_settings->>'duplicateCheckHoursBack')::integer, (p_settings->>'duplicateSimilarityThreshold')::numeric, (p_settings->>'duplicateBlockThreshold')::numeric, (p_settings->>'duplicateBlockHours')::integer,
      (p_settings->>'maxServicesInContext')::integer, (p_settings->>'maxDistrictsInContext')::integer, (p_settings->>'maxProductCategoriesInContext')::integer, (p_settings->>'maxProductsPerCategoryInContext')::integer, (p_settings->>'customerProfileTicketLimit')::integer,
      (p_settings->>'servicesCacheTtlMs')::integer, (p_settings->>'districtsCacheTtlMs')::integer, (p_settings->>'productsCacheTtlMs')::integer, (p_settings->>'multiProblemCacheTtlMs')::integer,
      (p_settings->>'summaryMaxChars')::integer, (p_settings->>'embeddingMaxInputChars')::integer, (p_settings->>'multiProblemConfidenceThreshold')::numeric, (p_settings->>'minMessagesForTicketAnalysis')::integer,
      CASE WHEN p_settings->'allowedChannels' IS NOT NULL THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'allowedChannels')) ELSE NULL END,
      (p_settings->>'maxChannels')::integer,
      p_settings->>'contentFilterLevel', (p_settings->>'autoEscalateAfterTurns')::integer, (p_settings->>'escalateOnNegativeSentiment')::boolean,
      COALESCE((p_settings->>'aiEnabled')::boolean, true), (p_settings->>'suspendedUntil')::timestamptz, p_settings->>'suspensionReason',
      p_user_id, p_user_id
    )
    ON CONFLICT (tenant_id) DO UPDATE SET
      messages_per_day_override = CASE WHEN p_settings ? 'messagesPerDay' THEN EXCLUDED.messages_per_day_override ELSE tenant_ai_limits.messages_per_day_override END,
      messages_per_month_override = CASE WHEN p_settings ? 'messagesPerMonth' THEN EXCLUDED.messages_per_month_override ELSE tenant_ai_limits.messages_per_month_override END,
      ai_tokens_per_month_override = CASE WHEN p_settings ? 'aiTokensPerMonth' THEN EXCLUDED.ai_tokens_per_month_override ELSE tenant_ai_limits.ai_tokens_per_month_override END,
      messages_per_minute_override = CASE WHEN p_settings ? 'messagesPerMinute' THEN EXCLUDED.messages_per_minute_override ELSE tenant_ai_limits.messages_per_minute_override END,
      messages_per_hour_override = CASE WHEN p_settings ? 'messagesPerHour' THEN EXCLUDED.messages_per_hour_override ELSE tenant_ai_limits.messages_per_hour_override END,
      cooldown_after_limit_seconds_override = CASE WHEN p_settings ? 'cooldownAfterLimitSeconds' THEN EXCLUDED.cooldown_after_limit_seconds_override ELSE tenant_ai_limits.cooldown_after_limit_seconds_override END,
      contact_messages_per_day_override = CASE WHEN p_settings ? 'contactMessagesPerDay' THEN EXCLUDED.contact_messages_per_day_override ELSE tenant_ai_limits.contact_messages_per_day_override END,
      primary_ai_provider_override = CASE WHEN p_settings ? 'primaryAiProvider' THEN EXCLUDED.primary_ai_provider_override ELSE tenant_ai_limits.primary_ai_provider_override END,
      fallback_enabled_override = CASE WHEN p_settings ? 'fallbackEnabled' THEN EXCLUDED.fallback_enabled_override ELSE tenant_ai_limits.fallback_enabled_override END,
      model_temperature_override = CASE WHEN p_settings ? 'modelTemperature' THEN EXCLUDED.model_temperature_override ELSE tenant_ai_limits.model_temperature_override END,
      max_response_tokens_override = CASE WHEN p_settings ? 'maxResponseTokens' THEN EXCLUDED.max_response_tokens_override ELSE tenant_ai_limits.max_response_tokens_override END,
      max_input_message_length_override = CASE WHEN p_settings ? 'maxInputMessageLength' THEN EXCLUDED.max_input_message_length_override ELSE tenant_ai_limits.max_input_message_length_override END,
      gemini_model_override = CASE WHEN p_settings ? 'geminiModel' THEN EXCLUDED.gemini_model_override ELSE tenant_ai_limits.gemini_model_override END,
      groq_model_override = CASE WHEN p_settings ? 'groqModel' THEN EXCLUDED.groq_model_override ELSE tenant_ai_limits.groq_model_override END,
      openai_model_override = CASE WHEN p_settings ? 'openaiModel' THEN EXCLUDED.openai_model_override ELSE tenant_ai_limits.openai_model_override END,
      anthropic_model_override = CASE WHEN p_settings ? 'anthropicModel' THEN EXCLUDED.anthropic_model_override ELSE tenant_ai_limits.anthropic_model_override END,
      embedding_model_override = CASE WHEN p_settings ? 'embeddingModel' THEN EXCLUDED.embedding_model_override ELSE tenant_ai_limits.embedding_model_override END,
      embedding_provider_override = CASE WHEN p_settings ? 'embeddingProvider' THEN EXCLUDED.embedding_provider_override ELSE tenant_ai_limits.embedding_provider_override END,
      fallback_provider_order_override = CASE WHEN p_settings ? 'fallbackProviderOrder' THEN EXCLUDED.fallback_provider_order_override ELSE tenant_ai_limits.fallback_provider_order_override END,
      base_system_prompt_override = CASE WHEN p_settings ? 'baseSystemPrompt' THEN EXCLUDED.base_system_prompt_override ELSE tenant_ai_limits.base_system_prompt_override END,
      system_prompt_language_override = CASE WHEN p_settings ? 'systemPromptLanguage' THEN EXCLUDED.system_prompt_language_override ELSE tenant_ai_limits.system_prompt_language_override END,
      classification_temperature_override = CASE WHEN p_settings ? 'classificationTemperature' THEN EXCLUDED.classification_temperature_override ELSE tenant_ai_limits.classification_temperature_override END,
      summarization_temperature_override = CASE WHEN p_settings ? 'summarizationTemperature' THEN EXCLUDED.summarization_temperature_override ELSE tenant_ai_limits.summarization_temperature_override END,
      analysis_temperature_override = CASE WHEN p_settings ? 'analysisTemperature' THEN EXCLUDED.analysis_temperature_override ELSE tenant_ai_limits.analysis_temperature_override END,
      classification_max_tokens_override = CASE WHEN p_settings ? 'classificationMaxTokens' THEN EXCLUDED.classification_max_tokens_override ELSE tenant_ai_limits.classification_max_tokens_override END,
      summarization_max_tokens_override = CASE WHEN p_settings ? 'summarizationMaxTokens' THEN EXCLUDED.summarization_max_tokens_override ELSE tenant_ai_limits.summarization_max_tokens_override END,
      analysis_max_tokens_override = CASE WHEN p_settings ? 'analysisMaxTokens' THEN EXCLUDED.analysis_max_tokens_override ELSE tenant_ai_limits.analysis_max_tokens_override END,
      max_retries_override = CASE WHEN p_settings ? 'maxRetries' THEN EXCLUDED.max_retries_override ELSE tenant_ai_limits.max_retries_override END,
      initial_retry_delay_ms_override = CASE WHEN p_settings ? 'initialRetryDelayMs' THEN EXCLUDED.initial_retry_delay_ms_override ELSE tenant_ai_limits.initial_retry_delay_ms_override END,
      key_cooldown_ms_override = CASE WHEN p_settings ? 'keyCooldownMs' THEN EXCLUDED.key_cooldown_ms_override ELSE tenant_ai_limits.key_cooldown_ms_override END,
      max_history_messages_override = CASE WHEN p_settings ? 'maxHistoryMessages' THEN EXCLUDED.max_history_messages_override ELSE tenant_ai_limits.max_history_messages_override END,
      max_context_chars_override = CASE WHEN p_settings ? 'maxContextChars' THEN EXCLUDED.max_context_chars_override ELSE tenant_ai_limits.max_context_chars_override END,
      max_messages_per_session_override = CASE WHEN p_settings ? 'maxMessagesPerSession' THEN EXCLUDED.max_messages_per_session_override ELSE tenant_ai_limits.max_messages_per_session_override END,
      max_history_chars_per_message_override = CASE WHEN p_settings ? 'maxHistoryCharsPerMessage' THEN EXCLUDED.max_history_chars_per_message_override ELSE tenant_ai_limits.max_history_chars_per_message_override END,
      recent_messages_to_keep_override = CASE WHEN p_settings ? 'recentMessagesToKeep' THEN EXCLUDED.recent_messages_to_keep_override ELSE tenant_ai_limits.recent_messages_to_keep_override END,
      chars_per_token_override = CASE WHEN p_settings ? 'charsPerToken' THEN EXCLUDED.chars_per_token_override ELSE tenant_ai_limits.chars_per_token_override END,
      max_relevant_older_messages_override = CASE WHEN p_settings ? 'maxRelevantOlderMessages' THEN EXCLUDED.max_relevant_older_messages_override ELSE tenant_ai_limits.max_relevant_older_messages_override END,
      relevance_threshold_override = CASE WHEN p_settings ? 'relevanceThreshold' THEN EXCLUDED.relevance_threshold_override ELSE tenant_ai_limits.relevance_threshold_override END,
      summary_cache_ttl_ms_override = CASE WHEN p_settings ? 'summaryCacheTtlMs' THEN EXCLUDED.summary_cache_ttl_ms_override ELSE tenant_ai_limits.summary_cache_ttl_ms_override END,
      category_cache_ttl_ms_override = CASE WHEN p_settings ? 'categoryCacheTtlMs' THEN EXCLUDED.category_cache_ttl_ms_override ELSE tenant_ai_limits.category_cache_ttl_ms_override END,
      entity_cache_ttl_ms_override = CASE WHEN p_settings ? 'entityCacheTtlMs' THEN EXCLUDED.entity_cache_ttl_ms_override ELSE tenant_ai_limits.entity_cache_ttl_ms_override END,
      state_cache_ttl_ms_override = CASE WHEN p_settings ? 'stateCacheTtlMs' THEN EXCLUDED.state_cache_ttl_ms_override ELSE tenant_ai_limits.state_cache_ttl_ms_override END,
      profile_cache_ttl_ms_override = CASE WHEN p_settings ? 'profileCacheTtlMs' THEN EXCLUDED.profile_cache_ttl_ms_override ELSE tenant_ai_limits.profile_cache_ttl_ms_override END,
      problem_cache_ttl_ms_override = CASE WHEN p_settings ? 'problemCacheTtlMs' THEN EXCLUDED.problem_cache_ttl_ms_override ELSE tenant_ai_limits.problem_cache_ttl_ms_override END,
      intent_cache_ttl_ms_override = CASE WHEN p_settings ? 'intentCacheTtlMs' THEN EXCLUDED.intent_cache_ttl_ms_override ELSE tenant_ai_limits.intent_cache_ttl_ms_override END,
      examples_cache_ttl_ms_override = CASE WHEN p_settings ? 'examplesCacheTtlMs' THEN EXCLUDED.examples_cache_ttl_ms_override ELSE tenant_ai_limits.examples_cache_ttl_ms_override END,
      business_hours_cache_ttl_ms_override = CASE WHEN p_settings ? 'businessHoursCacheTtlMs' THEN EXCLUDED.business_hours_cache_ttl_ms_override ELSE tenant_ai_limits.business_hours_cache_ttl_ms_override END,
      enable_conversation_state_override = CASE WHEN p_settings ? 'enableConversationState' THEN EXCLUDED.enable_conversation_state_override ELSE tenant_ai_limits.enable_conversation_state_override END,
      enable_multi_problem_detection_override = CASE WHEN p_settings ? 'enableMultiProblemDetection' THEN EXCLUDED.enable_multi_problem_detection_override ELSE tenant_ai_limits.enable_multi_problem_detection_override END,
      enable_problem_refinement_override = CASE WHEN p_settings ? 'enableProblemRefinement' THEN EXCLUDED.enable_problem_refinement_override ELSE tenant_ai_limits.enable_problem_refinement_override END,
      enable_entity_extraction_override = CASE WHEN p_settings ? 'enableEntityExtraction' THEN EXCLUDED.enable_entity_extraction_override ELSE tenant_ai_limits.enable_entity_extraction_override END,
      enable_intent_classification_override = CASE WHEN p_settings ? 'enableIntentClassification' THEN EXCLUDED.enable_intent_classification_override ELSE tenant_ai_limits.enable_intent_classification_override END,
      enable_few_shot_learning_override = CASE WHEN p_settings ? 'enableFewShotLearning' THEN EXCLUDED.enable_few_shot_learning_override ELSE tenant_ai_limits.enable_few_shot_learning_override END,
      enable_smart_context_override = CASE WHEN p_settings ? 'enableSmartContext' THEN EXCLUDED.enable_smart_context_override ELSE tenant_ai_limits.enable_smart_context_override END,
      enable_duplicate_detection_override = CASE WHEN p_settings ? 'enableDuplicateDetection' THEN EXCLUDED.enable_duplicate_detection_override ELSE tenant_ai_limits.enable_duplicate_detection_override END,
      enable_structured_output_override = CASE WHEN p_settings ? 'enableStructuredOutput' THEN EXCLUDED.enable_structured_output_override ELSE tenant_ai_limits.enable_structured_output_override END,
      enable_services_override = CASE WHEN p_settings ? 'enableServices' THEN EXCLUDED.enable_services_override ELSE tenant_ai_limits.enable_services_override END,
      enable_conversation_summary_override = CASE WHEN p_settings ? 'enableConversationSummary' THEN EXCLUDED.enable_conversation_summary_override ELSE tenant_ai_limits.enable_conversation_summary_override END,
      enable_customer_profile_override = CASE WHEN p_settings ? 'enableCustomerProfile' THEN EXCLUDED.enable_customer_profile_override ELSE tenant_ai_limits.enable_customer_profile_override END,
      enable_business_hours_context_override = CASE WHEN p_settings ? 'enableBusinessHoursContext' THEN EXCLUDED.enable_business_hours_context_override ELSE tenant_ai_limits.enable_business_hours_context_override END,
      enable_knowledge_base_override = CASE WHEN p_settings ? 'enableKnowledgeBase' THEN EXCLUDED.enable_knowledge_base_override ELSE tenant_ai_limits.enable_knowledge_base_override END,
      enable_ticket_creation_override = CASE WHEN p_settings ? 'enableTicketCreation' THEN EXCLUDED.enable_ticket_creation_override ELSE tenant_ai_limits.enable_ticket_creation_override END,
      enable_human_handoff_override = CASE WHEN p_settings ? 'enableHumanHandoff' THEN EXCLUDED.enable_human_handoff_override ELSE tenant_ai_limits.enable_human_handoff_override END,
      enable_category_context_override = CASE WHEN p_settings ? 'enableCategoryContext' THEN EXCLUDED.enable_category_context_override ELSE tenant_ai_limits.enable_category_context_override END,
      enable_service_context_override = CASE WHEN p_settings ? 'enableServiceContext' THEN EXCLUDED.enable_service_context_override ELSE tenant_ai_limits.enable_service_context_override END,
      enable_district_context_override = CASE WHEN p_settings ? 'enableDistrictContext' THEN EXCLUDED.enable_district_context_override ELSE tenant_ai_limits.enable_district_context_override END,
      enable_product_context_override = CASE WHEN p_settings ? 'enableProductContext' THEN EXCLUDED.enable_product_context_override ELSE tenant_ai_limits.enable_product_context_override END,
      kb_match_count_override = CASE WHEN p_settings ? 'kbMatchCount' THEN EXCLUDED.kb_match_count_override ELSE tenant_ai_limits.kb_match_count_override END,
      kb_match_threshold_override = CASE WHEN p_settings ? 'kbMatchThreshold' THEN EXCLUDED.kb_match_threshold_override ELSE tenant_ai_limits.kb_match_threshold_override END,
      duplicate_check_hours_back_override = CASE WHEN p_settings ? 'duplicateCheckHoursBack' THEN EXCLUDED.duplicate_check_hours_back_override ELSE tenant_ai_limits.duplicate_check_hours_back_override END,
      duplicate_similarity_threshold_override = CASE WHEN p_settings ? 'duplicateSimilarityThreshold' THEN EXCLUDED.duplicate_similarity_threshold_override ELSE tenant_ai_limits.duplicate_similarity_threshold_override END,
      duplicate_block_threshold_override = CASE WHEN p_settings ? 'duplicateBlockThreshold' THEN EXCLUDED.duplicate_block_threshold_override ELSE tenant_ai_limits.duplicate_block_threshold_override END,
      duplicate_block_hours_override = CASE WHEN p_settings ? 'duplicateBlockHours' THEN EXCLUDED.duplicate_block_hours_override ELSE tenant_ai_limits.duplicate_block_hours_override END,
      max_services_in_context_override = CASE WHEN p_settings ? 'maxServicesInContext' THEN EXCLUDED.max_services_in_context_override ELSE tenant_ai_limits.max_services_in_context_override END,
      max_districts_in_context_override = CASE WHEN p_settings ? 'maxDistrictsInContext' THEN EXCLUDED.max_districts_in_context_override ELSE tenant_ai_limits.max_districts_in_context_override END,
      max_product_categories_in_context_override = CASE WHEN p_settings ? 'maxProductCategoriesInContext' THEN EXCLUDED.max_product_categories_in_context_override ELSE tenant_ai_limits.max_product_categories_in_context_override END,
      max_products_per_category_in_context_override = CASE WHEN p_settings ? 'maxProductsPerCategoryInContext' THEN EXCLUDED.max_products_per_category_in_context_override ELSE tenant_ai_limits.max_products_per_category_in_context_override END,
      customer_profile_ticket_limit_override = CASE WHEN p_settings ? 'customerProfileTicketLimit' THEN EXCLUDED.customer_profile_ticket_limit_override ELSE tenant_ai_limits.customer_profile_ticket_limit_override END,
      services_cache_ttl_ms_override = CASE WHEN p_settings ? 'servicesCacheTtlMs' THEN EXCLUDED.services_cache_ttl_ms_override ELSE tenant_ai_limits.services_cache_ttl_ms_override END,
      districts_cache_ttl_ms_override = CASE WHEN p_settings ? 'districtsCacheTtlMs' THEN EXCLUDED.districts_cache_ttl_ms_override ELSE tenant_ai_limits.districts_cache_ttl_ms_override END,
      products_cache_ttl_ms_override = CASE WHEN p_settings ? 'productsCacheTtlMs' THEN EXCLUDED.products_cache_ttl_ms_override ELSE tenant_ai_limits.products_cache_ttl_ms_override END,
      multi_problem_cache_ttl_ms_override = CASE WHEN p_settings ? 'multiProblemCacheTtlMs' THEN EXCLUDED.multi_problem_cache_ttl_ms_override ELSE tenant_ai_limits.multi_problem_cache_ttl_ms_override END,
      summary_max_chars_override = CASE WHEN p_settings ? 'summaryMaxChars' THEN EXCLUDED.summary_max_chars_override ELSE tenant_ai_limits.summary_max_chars_override END,
      embedding_max_input_chars_override = CASE WHEN p_settings ? 'embeddingMaxInputChars' THEN EXCLUDED.embedding_max_input_chars_override ELSE tenant_ai_limits.embedding_max_input_chars_override END,
      multi_problem_confidence_threshold_override = CASE WHEN p_settings ? 'multiProblemConfidenceThreshold' THEN EXCLUDED.multi_problem_confidence_threshold_override ELSE tenant_ai_limits.multi_problem_confidence_threshold_override END,
      min_messages_for_ticket_analysis_override = CASE WHEN p_settings ? 'minMessagesForTicketAnalysis' THEN EXCLUDED.min_messages_for_ticket_analysis_override ELSE tenant_ai_limits.min_messages_for_ticket_analysis_override END,
      allowed_channels_override = CASE WHEN p_settings ? 'allowedChannels' THEN EXCLUDED.allowed_channels_override ELSE tenant_ai_limits.allowed_channels_override END,
      max_channels_override = CASE WHEN p_settings ? 'maxChannels' THEN EXCLUDED.max_channels_override ELSE tenant_ai_limits.max_channels_override END,
      content_filter_level_override = CASE WHEN p_settings ? 'contentFilterLevel' THEN EXCLUDED.content_filter_level_override ELSE tenant_ai_limits.content_filter_level_override END,
      auto_escalate_after_turns_override = CASE WHEN p_settings ? 'autoEscalateAfterTurns' THEN EXCLUDED.auto_escalate_after_turns_override ELSE tenant_ai_limits.auto_escalate_after_turns_override END,
      escalate_on_negative_sentiment_override = CASE WHEN p_settings ? 'escalateOnNegativeSentiment' THEN EXCLUDED.escalate_on_negative_sentiment_override ELSE tenant_ai_limits.escalate_on_negative_sentiment_override END,
      ai_enabled = CASE WHEN p_settings ? 'aiEnabled' THEN EXCLUDED.ai_enabled ELSE tenant_ai_limits.ai_enabled END,
      suspended_until = CASE WHEN p_settings ? 'suspendedUntil' THEN EXCLUDED.suspended_until ELSE tenant_ai_limits.suspended_until END,
      suspension_reason = CASE WHEN p_settings ? 'suspensionReason' THEN EXCLUDED.suspension_reason ELSE tenant_ai_limits.suspension_reason END,
      updated_by = p_user_id,
      updated_at = now()
    RETURNING id INTO v_result_id;

    -- Count affected fields
    v_affected_fields := (
      SELECT count(*)
      FROM jsonb_object_keys(p_settings)
      WHERE key NOT LIKE '\_%'
    );

    RETURN jsonb_build_object(
      'success', true,
      'operation', 'batch_update',
      'updatedFields', v_affected_fields,
      'id', v_result_id,
      'limits', public.get_tenant_ai_limits(p_tenant_id)
    );
  END IF;

  -- ============================================================================
  -- DEFAULT OPERATION: Standard Upsert (backward compatible)
  -- ============================================================================
  INSERT INTO public.tenant_ai_limits (
    tenant_id,
    messages_per_day_override, messages_per_month_override, ai_tokens_per_month_override,
    messages_per_minute_override, messages_per_hour_override, cooldown_after_limit_seconds_override, contact_messages_per_day_override,
    primary_ai_provider_override, fallback_enabled_override, model_temperature_override, max_response_tokens_override, max_input_message_length_override,
    gemini_model_override, groq_model_override, openai_model_override, anthropic_model_override,
    embedding_model_override, embedding_provider_override, fallback_provider_order_override,
    base_system_prompt_override, system_prompt_language_override,
    classification_temperature_override, summarization_temperature_override, analysis_temperature_override,
    classification_max_tokens_override, summarization_max_tokens_override, analysis_max_tokens_override,
    max_retries_override, initial_retry_delay_ms_override, key_cooldown_ms_override,
    max_history_messages_override, max_context_chars_override, max_messages_per_session_override,
    max_history_chars_per_message_override, recent_messages_to_keep_override, chars_per_token_override,
    max_relevant_older_messages_override, relevance_threshold_override,
    summary_cache_ttl_ms_override, category_cache_ttl_ms_override, entity_cache_ttl_ms_override,
    state_cache_ttl_ms_override, profile_cache_ttl_ms_override, problem_cache_ttl_ms_override,
    intent_cache_ttl_ms_override, examples_cache_ttl_ms_override, business_hours_cache_ttl_ms_override,
    enable_conversation_state_override, enable_multi_problem_detection_override, enable_problem_refinement_override,
    enable_entity_extraction_override, enable_intent_classification_override, enable_few_shot_learning_override,
    enable_smart_context_override, enable_duplicate_detection_override, enable_structured_output_override,
    enable_services_override, enable_conversation_summary_override, enable_customer_profile_override,
    enable_business_hours_context_override, enable_knowledge_base_override, enable_ticket_creation_override, enable_human_handoff_override,
    enable_category_context_override, enable_service_context_override, enable_district_context_override, enable_product_context_override,
    kb_match_count_override, kb_match_threshold_override,
    duplicate_check_hours_back_override, duplicate_similarity_threshold_override, duplicate_block_threshold_override, duplicate_block_hours_override,
    max_services_in_context_override, max_districts_in_context_override, max_product_categories_in_context_override, max_products_per_category_in_context_override, customer_profile_ticket_limit_override,
    services_cache_ttl_ms_override, districts_cache_ttl_ms_override, products_cache_ttl_ms_override, multi_problem_cache_ttl_ms_override,
    summary_max_chars_override, embedding_max_input_chars_override, multi_problem_confidence_threshold_override, min_messages_for_ticket_analysis_override,
    allowed_channels_override, max_channels_override,
    content_filter_level_override, auto_escalate_after_turns_override, escalate_on_negative_sentiment_override,
    ai_enabled, suspended_until, suspension_reason,
    created_by, updated_by
  ) VALUES (
    p_tenant_id,
    (p_settings->>'messagesPerDay')::integer, (p_settings->>'messagesPerMonth')::integer, (p_settings->>'aiTokensPerMonth')::integer,
    (p_settings->>'messagesPerMinute')::integer, (p_settings->>'messagesPerHour')::integer, (p_settings->>'cooldownAfterLimitSeconds')::integer, (p_settings->>'contactMessagesPerDay')::integer,
    p_settings->>'primaryAiProvider', (p_settings->>'fallbackEnabled')::boolean, (p_settings->>'modelTemperature')::numeric, (p_settings->>'maxResponseTokens')::integer, (p_settings->>'maxInputMessageLength')::integer,
    p_settings->>'geminiModel', p_settings->>'groqModel', p_settings->>'openaiModel', p_settings->>'anthropicModel',
    p_settings->>'embeddingModel', p_settings->>'embeddingProvider',
    CASE WHEN p_settings->'fallbackProviderOrder' IS NOT NULL THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'fallbackProviderOrder')) ELSE NULL END,
    p_settings->>'baseSystemPrompt', p_settings->>'systemPromptLanguage',
    (p_settings->>'classificationTemperature')::numeric, (p_settings->>'summarizationTemperature')::numeric, (p_settings->>'analysisTemperature')::numeric,
    (p_settings->>'classificationMaxTokens')::integer, (p_settings->>'summarizationMaxTokens')::integer, (p_settings->>'analysisMaxTokens')::integer,
    (p_settings->>'maxRetries')::integer, (p_settings->>'initialRetryDelayMs')::integer, (p_settings->>'keyCooldownMs')::integer,
    (p_settings->>'maxHistoryMessages')::integer, (p_settings->>'maxContextChars')::integer, (p_settings->>'maxMessagesPerSession')::integer,
    (p_settings->>'maxHistoryCharsPerMessage')::integer, (p_settings->>'recentMessagesToKeep')::integer, (p_settings->>'charsPerToken')::integer,
    (p_settings->>'maxRelevantOlderMessages')::integer, (p_settings->>'relevanceThreshold')::numeric,
    (p_settings->>'summaryCacheTtlMs')::integer, (p_settings->>'categoryCacheTtlMs')::integer, (p_settings->>'entityCacheTtlMs')::integer,
    (p_settings->>'stateCacheTtlMs')::integer, (p_settings->>'profileCacheTtlMs')::integer, (p_settings->>'problemCacheTtlMs')::integer,
    (p_settings->>'intentCacheTtlMs')::integer, (p_settings->>'examplesCacheTtlMs')::integer, (p_settings->>'businessHoursCacheTtlMs')::integer,
    (p_settings->>'enableConversationState')::boolean, (p_settings->>'enableMultiProblemDetection')::boolean, (p_settings->>'enableProblemRefinement')::boolean,
    (p_settings->>'enableEntityExtraction')::boolean, (p_settings->>'enableIntentClassification')::boolean, (p_settings->>'enableFewShotLearning')::boolean,
    (p_settings->>'enableSmartContext')::boolean, (p_settings->>'enableDuplicateDetection')::boolean, (p_settings->>'enableStructuredOutput')::boolean,
    (p_settings->>'enableServices')::boolean, (p_settings->>'enableConversationSummary')::boolean, (p_settings->>'enableCustomerProfile')::boolean,
    (p_settings->>'enableBusinessHoursContext')::boolean, (p_settings->>'enableKnowledgeBase')::boolean, (p_settings->>'enableTicketCreation')::boolean, (p_settings->>'enableHumanHandoff')::boolean,
    (p_settings->>'enableCategoryContext')::boolean, (p_settings->>'enableServiceContext')::boolean, (p_settings->>'enableDistrictContext')::boolean, (p_settings->>'enableProductContext')::boolean,
    (p_settings->>'kbMatchCount')::integer, (p_settings->>'kbMatchThreshold')::numeric,
    (p_settings->>'duplicateCheckHoursBack')::integer, (p_settings->>'duplicateSimilarityThreshold')::numeric, (p_settings->>'duplicateBlockThreshold')::numeric, (p_settings->>'duplicateBlockHours')::integer,
    (p_settings->>'maxServicesInContext')::integer, (p_settings->>'maxDistrictsInContext')::integer, (p_settings->>'maxProductCategoriesInContext')::integer, (p_settings->>'maxProductsPerCategoryInContext')::integer, (p_settings->>'customerProfileTicketLimit')::integer,
    (p_settings->>'servicesCacheTtlMs')::integer, (p_settings->>'districtsCacheTtlMs')::integer, (p_settings->>'productsCacheTtlMs')::integer, (p_settings->>'multiProblemCacheTtlMs')::integer,
    (p_settings->>'summaryMaxChars')::integer, (p_settings->>'embeddingMaxInputChars')::integer, (p_settings->>'multiProblemConfidenceThreshold')::numeric, (p_settings->>'minMessagesForTicketAnalysis')::integer,
    CASE WHEN p_settings->'allowedChannels' IS NOT NULL THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'allowedChannels')) ELSE NULL END,
    (p_settings->>'maxChannels')::integer,
    p_settings->>'contentFilterLevel', (p_settings->>'autoEscalateAfterTurns')::integer, (p_settings->>'escalateOnNegativeSentiment')::boolean,
    COALESCE((p_settings->>'aiEnabled')::boolean, true), (p_settings->>'suspendedUntil')::timestamptz, p_settings->>'suspensionReason',
    p_user_id, p_user_id
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    messages_per_day_override = CASE WHEN p_settings ? 'messagesPerDay' THEN EXCLUDED.messages_per_day_override ELSE tenant_ai_limits.messages_per_day_override END,
    messages_per_month_override = CASE WHEN p_settings ? 'messagesPerMonth' THEN EXCLUDED.messages_per_month_override ELSE tenant_ai_limits.messages_per_month_override END,
    ai_tokens_per_month_override = CASE WHEN p_settings ? 'aiTokensPerMonth' THEN EXCLUDED.ai_tokens_per_month_override ELSE tenant_ai_limits.ai_tokens_per_month_override END,
    messages_per_minute_override = CASE WHEN p_settings ? 'messagesPerMinute' THEN EXCLUDED.messages_per_minute_override ELSE tenant_ai_limits.messages_per_minute_override END,
    messages_per_hour_override = CASE WHEN p_settings ? 'messagesPerHour' THEN EXCLUDED.messages_per_hour_override ELSE tenant_ai_limits.messages_per_hour_override END,
    cooldown_after_limit_seconds_override = CASE WHEN p_settings ? 'cooldownAfterLimitSeconds' THEN EXCLUDED.cooldown_after_limit_seconds_override ELSE tenant_ai_limits.cooldown_after_limit_seconds_override END,
    contact_messages_per_day_override = CASE WHEN p_settings ? 'contactMessagesPerDay' THEN EXCLUDED.contact_messages_per_day_override ELSE tenant_ai_limits.contact_messages_per_day_override END,
    primary_ai_provider_override = CASE WHEN p_settings ? 'primaryAiProvider' THEN EXCLUDED.primary_ai_provider_override ELSE tenant_ai_limits.primary_ai_provider_override END,
    fallback_enabled_override = CASE WHEN p_settings ? 'fallbackEnabled' THEN EXCLUDED.fallback_enabled_override ELSE tenant_ai_limits.fallback_enabled_override END,
    model_temperature_override = CASE WHEN p_settings ? 'modelTemperature' THEN EXCLUDED.model_temperature_override ELSE tenant_ai_limits.model_temperature_override END,
    max_response_tokens_override = CASE WHEN p_settings ? 'maxResponseTokens' THEN EXCLUDED.max_response_tokens_override ELSE tenant_ai_limits.max_response_tokens_override END,
    max_input_message_length_override = CASE WHEN p_settings ? 'maxInputMessageLength' THEN EXCLUDED.max_input_message_length_override ELSE tenant_ai_limits.max_input_message_length_override END,
    gemini_model_override = CASE WHEN p_settings ? 'geminiModel' THEN EXCLUDED.gemini_model_override ELSE tenant_ai_limits.gemini_model_override END,
    groq_model_override = CASE WHEN p_settings ? 'groqModel' THEN EXCLUDED.groq_model_override ELSE tenant_ai_limits.groq_model_override END,
    openai_model_override = CASE WHEN p_settings ? 'openaiModel' THEN EXCLUDED.openai_model_override ELSE tenant_ai_limits.openai_model_override END,
    anthropic_model_override = CASE WHEN p_settings ? 'anthropicModel' THEN EXCLUDED.anthropic_model_override ELSE tenant_ai_limits.anthropic_model_override END,
    embedding_model_override = CASE WHEN p_settings ? 'embeddingModel' THEN EXCLUDED.embedding_model_override ELSE tenant_ai_limits.embedding_model_override END,
    embedding_provider_override = CASE WHEN p_settings ? 'embeddingProvider' THEN EXCLUDED.embedding_provider_override ELSE tenant_ai_limits.embedding_provider_override END,
    fallback_provider_order_override = CASE WHEN p_settings ? 'fallbackProviderOrder' THEN EXCLUDED.fallback_provider_order_override ELSE tenant_ai_limits.fallback_provider_order_override END,
    base_system_prompt_override = CASE WHEN p_settings ? 'baseSystemPrompt' THEN EXCLUDED.base_system_prompt_override ELSE tenant_ai_limits.base_system_prompt_override END,
    system_prompt_language_override = CASE WHEN p_settings ? 'systemPromptLanguage' THEN EXCLUDED.system_prompt_language_override ELSE tenant_ai_limits.system_prompt_language_override END,
    classification_temperature_override = CASE WHEN p_settings ? 'classificationTemperature' THEN EXCLUDED.classification_temperature_override ELSE tenant_ai_limits.classification_temperature_override END,
    summarization_temperature_override = CASE WHEN p_settings ? 'summarizationTemperature' THEN EXCLUDED.summarization_temperature_override ELSE tenant_ai_limits.summarization_temperature_override END,
    analysis_temperature_override = CASE WHEN p_settings ? 'analysisTemperature' THEN EXCLUDED.analysis_temperature_override ELSE tenant_ai_limits.analysis_temperature_override END,
    classification_max_tokens_override = CASE WHEN p_settings ? 'classificationMaxTokens' THEN EXCLUDED.classification_max_tokens_override ELSE tenant_ai_limits.classification_max_tokens_override END,
    summarization_max_tokens_override = CASE WHEN p_settings ? 'summarizationMaxTokens' THEN EXCLUDED.summarization_max_tokens_override ELSE tenant_ai_limits.summarization_max_tokens_override END,
    analysis_max_tokens_override = CASE WHEN p_settings ? 'analysisMaxTokens' THEN EXCLUDED.analysis_max_tokens_override ELSE tenant_ai_limits.analysis_max_tokens_override END,
    max_retries_override = CASE WHEN p_settings ? 'maxRetries' THEN EXCLUDED.max_retries_override ELSE tenant_ai_limits.max_retries_override END,
    initial_retry_delay_ms_override = CASE WHEN p_settings ? 'initialRetryDelayMs' THEN EXCLUDED.initial_retry_delay_ms_override ELSE tenant_ai_limits.initial_retry_delay_ms_override END,
    key_cooldown_ms_override = CASE WHEN p_settings ? 'keyCooldownMs' THEN EXCLUDED.key_cooldown_ms_override ELSE tenant_ai_limits.key_cooldown_ms_override END,
    max_history_messages_override = CASE WHEN p_settings ? 'maxHistoryMessages' THEN EXCLUDED.max_history_messages_override ELSE tenant_ai_limits.max_history_messages_override END,
    max_context_chars_override = CASE WHEN p_settings ? 'maxContextChars' THEN EXCLUDED.max_context_chars_override ELSE tenant_ai_limits.max_context_chars_override END,
    max_messages_per_session_override = CASE WHEN p_settings ? 'maxMessagesPerSession' THEN EXCLUDED.max_messages_per_session_override ELSE tenant_ai_limits.max_messages_per_session_override END,
    max_history_chars_per_message_override = CASE WHEN p_settings ? 'maxHistoryCharsPerMessage' THEN EXCLUDED.max_history_chars_per_message_override ELSE tenant_ai_limits.max_history_chars_per_message_override END,
    recent_messages_to_keep_override = CASE WHEN p_settings ? 'recentMessagesToKeep' THEN EXCLUDED.recent_messages_to_keep_override ELSE tenant_ai_limits.recent_messages_to_keep_override END,
    chars_per_token_override = CASE WHEN p_settings ? 'charsPerToken' THEN EXCLUDED.chars_per_token_override ELSE tenant_ai_limits.chars_per_token_override END,
    max_relevant_older_messages_override = CASE WHEN p_settings ? 'maxRelevantOlderMessages' THEN EXCLUDED.max_relevant_older_messages_override ELSE tenant_ai_limits.max_relevant_older_messages_override END,
    relevance_threshold_override = CASE WHEN p_settings ? 'relevanceThreshold' THEN EXCLUDED.relevance_threshold_override ELSE tenant_ai_limits.relevance_threshold_override END,
    summary_cache_ttl_ms_override = CASE WHEN p_settings ? 'summaryCacheTtlMs' THEN EXCLUDED.summary_cache_ttl_ms_override ELSE tenant_ai_limits.summary_cache_ttl_ms_override END,
    category_cache_ttl_ms_override = CASE WHEN p_settings ? 'categoryCacheTtlMs' THEN EXCLUDED.category_cache_ttl_ms_override ELSE tenant_ai_limits.category_cache_ttl_ms_override END,
    entity_cache_ttl_ms_override = CASE WHEN p_settings ? 'entityCacheTtlMs' THEN EXCLUDED.entity_cache_ttl_ms_override ELSE tenant_ai_limits.entity_cache_ttl_ms_override END,
    state_cache_ttl_ms_override = CASE WHEN p_settings ? 'stateCacheTtlMs' THEN EXCLUDED.state_cache_ttl_ms_override ELSE tenant_ai_limits.state_cache_ttl_ms_override END,
    profile_cache_ttl_ms_override = CASE WHEN p_settings ? 'profileCacheTtlMs' THEN EXCLUDED.profile_cache_ttl_ms_override ELSE tenant_ai_limits.profile_cache_ttl_ms_override END,
    problem_cache_ttl_ms_override = CASE WHEN p_settings ? 'problemCacheTtlMs' THEN EXCLUDED.problem_cache_ttl_ms_override ELSE tenant_ai_limits.problem_cache_ttl_ms_override END,
    intent_cache_ttl_ms_override = CASE WHEN p_settings ? 'intentCacheTtlMs' THEN EXCLUDED.intent_cache_ttl_ms_override ELSE tenant_ai_limits.intent_cache_ttl_ms_override END,
    examples_cache_ttl_ms_override = CASE WHEN p_settings ? 'examplesCacheTtlMs' THEN EXCLUDED.examples_cache_ttl_ms_override ELSE tenant_ai_limits.examples_cache_ttl_ms_override END,
    business_hours_cache_ttl_ms_override = CASE WHEN p_settings ? 'businessHoursCacheTtlMs' THEN EXCLUDED.business_hours_cache_ttl_ms_override ELSE tenant_ai_limits.business_hours_cache_ttl_ms_override END,
    enable_conversation_state_override = CASE WHEN p_settings ? 'enableConversationState' THEN EXCLUDED.enable_conversation_state_override ELSE tenant_ai_limits.enable_conversation_state_override END,
    enable_multi_problem_detection_override = CASE WHEN p_settings ? 'enableMultiProblemDetection' THEN EXCLUDED.enable_multi_problem_detection_override ELSE tenant_ai_limits.enable_multi_problem_detection_override END,
    enable_problem_refinement_override = CASE WHEN p_settings ? 'enableProblemRefinement' THEN EXCLUDED.enable_problem_refinement_override ELSE tenant_ai_limits.enable_problem_refinement_override END,
    enable_entity_extraction_override = CASE WHEN p_settings ? 'enableEntityExtraction' THEN EXCLUDED.enable_entity_extraction_override ELSE tenant_ai_limits.enable_entity_extraction_override END,
    enable_intent_classification_override = CASE WHEN p_settings ? 'enableIntentClassification' THEN EXCLUDED.enable_intent_classification_override ELSE tenant_ai_limits.enable_intent_classification_override END,
    enable_few_shot_learning_override = CASE WHEN p_settings ? 'enableFewShotLearning' THEN EXCLUDED.enable_few_shot_learning_override ELSE tenant_ai_limits.enable_few_shot_learning_override END,
    enable_smart_context_override = CASE WHEN p_settings ? 'enableSmartContext' THEN EXCLUDED.enable_smart_context_override ELSE tenant_ai_limits.enable_smart_context_override END,
    enable_duplicate_detection_override = CASE WHEN p_settings ? 'enableDuplicateDetection' THEN EXCLUDED.enable_duplicate_detection_override ELSE tenant_ai_limits.enable_duplicate_detection_override END,
    enable_structured_output_override = CASE WHEN p_settings ? 'enableStructuredOutput' THEN EXCLUDED.enable_structured_output_override ELSE tenant_ai_limits.enable_structured_output_override END,
    enable_services_override = CASE WHEN p_settings ? 'enableServices' THEN EXCLUDED.enable_services_override ELSE tenant_ai_limits.enable_services_override END,
    enable_conversation_summary_override = CASE WHEN p_settings ? 'enableConversationSummary' THEN EXCLUDED.enable_conversation_summary_override ELSE tenant_ai_limits.enable_conversation_summary_override END,
    enable_customer_profile_override = CASE WHEN p_settings ? 'enableCustomerProfile' THEN EXCLUDED.enable_customer_profile_override ELSE tenant_ai_limits.enable_customer_profile_override END,
    enable_business_hours_context_override = CASE WHEN p_settings ? 'enableBusinessHoursContext' THEN EXCLUDED.enable_business_hours_context_override ELSE tenant_ai_limits.enable_business_hours_context_override END,
    enable_knowledge_base_override = CASE WHEN p_settings ? 'enableKnowledgeBase' THEN EXCLUDED.enable_knowledge_base_override ELSE tenant_ai_limits.enable_knowledge_base_override END,
    enable_ticket_creation_override = CASE WHEN p_settings ? 'enableTicketCreation' THEN EXCLUDED.enable_ticket_creation_override ELSE tenant_ai_limits.enable_ticket_creation_override END,
    enable_human_handoff_override = CASE WHEN p_settings ? 'enableHumanHandoff' THEN EXCLUDED.enable_human_handoff_override ELSE tenant_ai_limits.enable_human_handoff_override END,
    enable_category_context_override = CASE WHEN p_settings ? 'enableCategoryContext' THEN EXCLUDED.enable_category_context_override ELSE tenant_ai_limits.enable_category_context_override END,
    enable_service_context_override = CASE WHEN p_settings ? 'enableServiceContext' THEN EXCLUDED.enable_service_context_override ELSE tenant_ai_limits.enable_service_context_override END,
    enable_district_context_override = CASE WHEN p_settings ? 'enableDistrictContext' THEN EXCLUDED.enable_district_context_override ELSE tenant_ai_limits.enable_district_context_override END,
    enable_product_context_override = CASE WHEN p_settings ? 'enableProductContext' THEN EXCLUDED.enable_product_context_override ELSE tenant_ai_limits.enable_product_context_override END,
    kb_match_count_override = CASE WHEN p_settings ? 'kbMatchCount' THEN EXCLUDED.kb_match_count_override ELSE tenant_ai_limits.kb_match_count_override END,
    kb_match_threshold_override = CASE WHEN p_settings ? 'kbMatchThreshold' THEN EXCLUDED.kb_match_threshold_override ELSE tenant_ai_limits.kb_match_threshold_override END,
    duplicate_check_hours_back_override = CASE WHEN p_settings ? 'duplicateCheckHoursBack' THEN EXCLUDED.duplicate_check_hours_back_override ELSE tenant_ai_limits.duplicate_check_hours_back_override END,
    duplicate_similarity_threshold_override = CASE WHEN p_settings ? 'duplicateSimilarityThreshold' THEN EXCLUDED.duplicate_similarity_threshold_override ELSE tenant_ai_limits.duplicate_similarity_threshold_override END,
    duplicate_block_threshold_override = CASE WHEN p_settings ? 'duplicateBlockThreshold' THEN EXCLUDED.duplicate_block_threshold_override ELSE tenant_ai_limits.duplicate_block_threshold_override END,
    duplicate_block_hours_override = CASE WHEN p_settings ? 'duplicateBlockHours' THEN EXCLUDED.duplicate_block_hours_override ELSE tenant_ai_limits.duplicate_block_hours_override END,
    max_services_in_context_override = CASE WHEN p_settings ? 'maxServicesInContext' THEN EXCLUDED.max_services_in_context_override ELSE tenant_ai_limits.max_services_in_context_override END,
    max_districts_in_context_override = CASE WHEN p_settings ? 'maxDistrictsInContext' THEN EXCLUDED.max_districts_in_context_override ELSE tenant_ai_limits.max_districts_in_context_override END,
    max_product_categories_in_context_override = CASE WHEN p_settings ? 'maxProductCategoriesInContext' THEN EXCLUDED.max_product_categories_in_context_override ELSE tenant_ai_limits.max_product_categories_in_context_override END,
    max_products_per_category_in_context_override = CASE WHEN p_settings ? 'maxProductsPerCategoryInContext' THEN EXCLUDED.max_products_per_category_in_context_override ELSE tenant_ai_limits.max_products_per_category_in_context_override END,
    customer_profile_ticket_limit_override = CASE WHEN p_settings ? 'customerProfileTicketLimit' THEN EXCLUDED.customer_profile_ticket_limit_override ELSE tenant_ai_limits.customer_profile_ticket_limit_override END,
    services_cache_ttl_ms_override = CASE WHEN p_settings ? 'servicesCacheTtlMs' THEN EXCLUDED.services_cache_ttl_ms_override ELSE tenant_ai_limits.services_cache_ttl_ms_override END,
    districts_cache_ttl_ms_override = CASE WHEN p_settings ? 'districtsCacheTtlMs' THEN EXCLUDED.districts_cache_ttl_ms_override ELSE tenant_ai_limits.districts_cache_ttl_ms_override END,
    products_cache_ttl_ms_override = CASE WHEN p_settings ? 'productsCacheTtlMs' THEN EXCLUDED.products_cache_ttl_ms_override ELSE tenant_ai_limits.products_cache_ttl_ms_override END,
    multi_problem_cache_ttl_ms_override = CASE WHEN p_settings ? 'multiProblemCacheTtlMs' THEN EXCLUDED.multi_problem_cache_ttl_ms_override ELSE tenant_ai_limits.multi_problem_cache_ttl_ms_override END,
    summary_max_chars_override = CASE WHEN p_settings ? 'summaryMaxChars' THEN EXCLUDED.summary_max_chars_override ELSE tenant_ai_limits.summary_max_chars_override END,
    embedding_max_input_chars_override = CASE WHEN p_settings ? 'embeddingMaxInputChars' THEN EXCLUDED.embedding_max_input_chars_override ELSE tenant_ai_limits.embedding_max_input_chars_override END,
    multi_problem_confidence_threshold_override = CASE WHEN p_settings ? 'multiProblemConfidenceThreshold' THEN EXCLUDED.multi_problem_confidence_threshold_override ELSE tenant_ai_limits.multi_problem_confidence_threshold_override END,
    min_messages_for_ticket_analysis_override = CASE WHEN p_settings ? 'minMessagesForTicketAnalysis' THEN EXCLUDED.min_messages_for_ticket_analysis_override ELSE tenant_ai_limits.min_messages_for_ticket_analysis_override END,
    allowed_channels_override = CASE WHEN p_settings ? 'allowedChannels' THEN EXCLUDED.allowed_channels_override ELSE tenant_ai_limits.allowed_channels_override END,
    max_channels_override = CASE WHEN p_settings ? 'maxChannels' THEN EXCLUDED.max_channels_override ELSE tenant_ai_limits.max_channels_override END,
    content_filter_level_override = CASE WHEN p_settings ? 'contentFilterLevel' THEN EXCLUDED.content_filter_level_override ELSE tenant_ai_limits.content_filter_level_override END,
    auto_escalate_after_turns_override = CASE WHEN p_settings ? 'autoEscalateAfterTurns' THEN EXCLUDED.auto_escalate_after_turns_override ELSE tenant_ai_limits.auto_escalate_after_turns_override END,
    escalate_on_negative_sentiment_override = CASE WHEN p_settings ? 'escalateOnNegativeSentiment' THEN EXCLUDED.escalate_on_negative_sentiment_override ELSE tenant_ai_limits.escalate_on_negative_sentiment_override END,
    ai_enabled = CASE WHEN p_settings ? 'aiEnabled' THEN EXCLUDED.ai_enabled ELSE tenant_ai_limits.ai_enabled END,
    suspended_until = CASE WHEN p_settings ? 'suspendedUntil' THEN EXCLUDED.suspended_until ELSE tenant_ai_limits.suspended_until END,
    suspension_reason = CASE WHEN p_settings ? 'suspensionReason' THEN EXCLUDED.suspension_reason ELSE tenant_ai_limits.suspension_reason END,
    updated_by = p_user_id,
    updated_at = now()
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object(
    'success', true,
    'operation', 'upsert',
    'id', v_result_id,
    'limits', public.get_tenant_ai_limits(p_tenant_id)
  );
END;
$$;

COMMENT ON FUNCTION public.manage_tenant_ai_limits IS '
Flexible tenant AI limits management supporting multiple operations:

Operations (set via "_operation" field):
- "upsert" (default): Partial update - only updates fields present in request, preserves others
- "reset": Clear all overrides to NULL (use tier defaults). Options:
  - "_resetType": "overrides_only" (default), "usage_only", "all"
  - "_resetUsage": true/false - also reset usage counters
- "clear_fields": Clear specific fields to NULL (use tier defaults for those only)
  - Requires "_fields": ["fieldName1", "fieldName2", ...]
- "batch_update": Explicit batch update mode

Usage Examples:

1. Simple partial update (default):
SELECT manage_tenant_ai_limits(
  ''tenant-uuid'',
  ''{"messagesPerDay": 100, "aiEnabled": true}''::jsonb,
  ''admin-uuid''
);

2. Full reset (clear all overrides, preserve usage):
SELECT manage_tenant_ai_limits(
  ''tenant-uuid'',
  ''{"_operation": "reset", "_resetType": "overrides_only"}''::jsonb,
  ''admin-uuid''
);

3. Reset with usage tracking:
SELECT manage_tenant_ai_limits(
  ''tenant-uuid'',
  ''{"_operation": "reset", "_resetType": "all", "_resetUsage": true}''::jsonb,
  ''admin-uuid''
);

4. Clear specific fields only:
SELECT manage_tenant_ai_limits(
  ''tenant-uuid'',
  ''{"_operation": "clear_fields", "_fields": ["messagesPerDay", "messagesPerMonth"]}''::jsonb,
  ''admin-uuid''
);

Note: All operations preserve usage tracking and historical stats unless explicitly requested otherwise.
';

-- ============================================================
-- STEP 5c: Global Admin RPC Functions
-- ============================================================

-- Get all subscription tiers (dynamic — JOINs subscription_tiers for metadata + sort_order)
-- NOTE: subscription_tiers table is created in STEP 8a. PL/pgSQL doesn't validate table refs at CREATE time.
CREATE OR REPLACE FUNCTION public.get_subscription_tiers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      -- Chunk 1: Core tier info from subscription_tiers metadata
      jsonb_build_object(
        'tier', sal.subscription_tier,
        'displayName', st.display_name,
        'displayNameAr', st.display_name_ar,
        'description', st.description,
        'descriptionAr', st.description_ar,
        'icon', st.icon,
        'color', st.color
      )
      -- Chunk 2: Tier metadata + first quota field
      || jsonb_build_object(
        'sortOrder', st.sort_order,
        'isActive', st.is_active,
        'isDefault', st.is_default,
        'messages_per_day', sal.messages_per_day
      )
      -- Chunk 3: Quotas and rate limits
      || jsonb_build_object(
        'messages_per_month', sal.messages_per_month,
        'ai_tokens_per_month', sal.ai_tokens_per_month,
        'messages_per_minute', sal.messages_per_minute,
        'messages_per_hour', sal.messages_per_hour,
        'cooldown_after_limit_seconds', sal.cooldown_after_limit_seconds,
        'contact_messages_per_day', sal.contact_messages_per_day,
        'primary_ai_provider', sal.primary_ai_provider
      )
      -- Chunk 4: Model settings
      || jsonb_build_object(
        'fallback_enabled', sal.fallback_enabled,
        'model_temperature', sal.model_temperature,
        'max_response_tokens', sal.max_response_tokens,
        'max_input_message_length', sal.max_input_message_length,
        'gemini_model', sal.gemini_model,
        'groq_model', sal.groq_model,
        'openai_model', sal.openai_model
      )
      -- Chunk 5: More models + context
      || jsonb_build_object(
        'anthropic_model', sal.anthropic_model,
        'embedding_model', sal.embedding_model,
        'embedding_provider', sal.embedding_provider,
        'fallback_provider_order', sal.fallback_provider_order,
        'base_system_prompt', sal.base_system_prompt,
        'system_prompt_language', sal.system_prompt_language,
        'max_history_messages', sal.max_history_messages
      )
      -- Chunk 6: Context settings
      || jsonb_build_object(
        'max_context_chars', sal.max_context_chars,
        'max_messages_per_session', sal.max_messages_per_session,
        'max_history_chars_per_message', sal.max_history_chars_per_message,
        'recent_messages_to_keep', sal.recent_messages_to_keep,
        'chars_per_token', sal.chars_per_token,
        'max_relevant_older_messages', sal.max_relevant_older_messages,
        'relevance_threshold', sal.relevance_threshold
      )
      -- Chunk 7: Temperatures, tokens, retry
      || jsonb_build_object(
        'classification_temperature', sal.classification_temperature,
        'summarization_temperature', sal.summarization_temperature,
        'analysis_temperature', sal.analysis_temperature,
        'classification_max_tokens', sal.classification_max_tokens,
        'summarization_max_tokens', sal.summarization_max_tokens,
        'analysis_max_tokens', sal.analysis_max_tokens,
        'max_retries', sal.max_retries
      )
      -- Chunk 8: Retry + Features
      || jsonb_build_object(
        'initial_retry_delay_ms', sal.initial_retry_delay_ms,
        'key_cooldown_ms', sal.key_cooldown_ms,
        'enable_conversation_state', sal.enable_conversation_state,
        'enable_multi_problem_detection', sal.enable_multi_problem_detection,
        'enable_problem_refinement', sal.enable_problem_refinement,
        'enable_entity_extraction', sal.enable_entity_extraction,
        'enable_intent_classification', sal.enable_intent_classification
      )
      -- Chunk 9: More features
      || jsonb_build_object(
        'enable_few_shot_learning', sal.enable_few_shot_learning,
        'enable_smart_context', sal.enable_smart_context,
        'enable_duplicate_detection', sal.enable_duplicate_detection,
        'enable_structured_output', sal.enable_structured_output,
        'enable_services', sal.enable_services,
        'enable_conversation_summary', sal.enable_conversation_summary,
        'enable_customer_profile', sal.enable_customer_profile
      )
      -- Chunk 10: More features
      || jsonb_build_object(
        'enable_business_hours_context', sal.enable_business_hours_context,
        'enable_knowledge_base', sal.enable_knowledge_base,
        'enable_ticket_creation', sal.enable_ticket_creation,
        'enable_human_handoff', sal.enable_human_handoff,
        'enable_category_context', sal.enable_category_context,
        'enable_service_context', sal.enable_service_context,
        'enable_district_context', sal.enable_district_context
      )
      -- Chunk 11: KB, duplicate detection
      || jsonb_build_object(
        'enable_product_context', sal.enable_product_context,
        'kb_match_count', sal.kb_match_count,
        'kb_match_threshold', sal.kb_match_threshold,
        'duplicate_check_hours_back', sal.duplicate_check_hours_back,
        'duplicate_similarity_threshold', sal.duplicate_similarity_threshold,
        'duplicate_block_threshold', sal.duplicate_block_threshold,
        'duplicate_block_hours', sal.duplicate_block_hours
      )
      -- Chunk 12: Context limits
      || jsonb_build_object(
        'max_services_in_context', sal.max_services_in_context,
        'max_districts_in_context', sal.max_districts_in_context,
        'max_product_categories_in_context', sal.max_product_categories_in_context,
        'max_products_per_category_in_context', sal.max_products_per_category_in_context,
        'customer_profile_ticket_limit', sal.customer_profile_ticket_limit,
        'summary_max_chars', sal.summary_max_chars,
        'embedding_max_input_chars', sal.embedding_max_input_chars
      )
      -- Chunk 13: Other config + safety
      || jsonb_build_object(
        'multi_problem_confidence_threshold', sal.multi_problem_confidence_threshold,
        'min_messages_for_ticket_analysis', sal.min_messages_for_ticket_analysis,
        'allowed_channels', sal.allowed_channels,
        'max_channels', sal.max_channels,
        'content_filter_level', sal.content_filter_level,
        'auto_escalate_after_turns', sal.auto_escalate_after_turns,
        'escalate_on_negative_sentiment', sal.escalate_on_negative_sentiment
      )
      -- Chunk 14: Cache TTLs
      || jsonb_build_object(
        'services_cache_ttl_ms', sal.services_cache_ttl_ms,
        'districts_cache_ttl_ms', sal.districts_cache_ttl_ms,
        'products_cache_ttl_ms', sal.products_cache_ttl_ms,
        'multi_problem_cache_ttl_ms', sal.multi_problem_cache_ttl_ms,
        'summary_cache_ttl_ms', sal.summary_cache_ttl_ms,
        'category_cache_ttl_ms', sal.category_cache_ttl_ms,
        'entity_cache_ttl_ms', sal.entity_cache_ttl_ms
      )
      -- Chunk 15: More cache TTLs + metadata
      || jsonb_build_object(
        'state_cache_ttl_ms', sal.state_cache_ttl_ms,
        'profile_cache_ttl_ms', sal.profile_cache_ttl_ms,
        'problem_cache_ttl_ms', sal.problem_cache_ttl_ms,
        'intent_cache_ttl_ms', sal.intent_cache_ttl_ms,
        'examples_cache_ttl_ms', sal.examples_cache_ttl_ms,
        'business_hours_cache_ttl_ms', sal.business_hours_cache_ttl_ms,
        'created_at', sal.created_at
      )
      -- Chunk 16: Final metadata
      || jsonb_build_object(
        'updated_at', sal.updated_at
      )
      ORDER BY st.sort_order ASC
    ), '[]'::jsonb)
    FROM public.subscription_ai_limits sal
    JOIN public.subscription_tiers st ON st.tier = sal.subscription_tier
    WHERE st.is_active = true
  );
END;
$$;

COMMENT ON FUNCTION public.get_subscription_tiers IS 'Get all subscription tier defaults (dynamic — joins subscription_tiers for metadata)';

-- Update subscription tier
CREATE OR REPLACE FUNCTION public.update_subscription_tier(
  p_tier TEXT,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier public.subscription_ai_limits%ROWTYPE;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Validate tier exists in subscription_tiers table (dynamic)
  IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = p_tier) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found: ' || p_tier);
  END IF;
  
  -- Update tier with provided settings
  UPDATE public.subscription_ai_limits
  SET
    messages_per_day = COALESCE((p_settings->>'messages_per_day')::INTEGER, messages_per_day),
    messages_per_month = COALESCE((p_settings->>'messages_per_month')::INTEGER, messages_per_month),
    ai_tokens_per_month = COALESCE((p_settings->>'ai_tokens_per_month')::INTEGER, ai_tokens_per_month),
    messages_per_minute = COALESCE((p_settings->>'messages_per_minute')::INTEGER, messages_per_minute),
    messages_per_hour = COALESCE((p_settings->>'messages_per_hour')::INTEGER, messages_per_hour),
    cooldown_after_limit_seconds = COALESCE((p_settings->>'cooldown_after_limit_seconds')::INTEGER, cooldown_after_limit_seconds),
    contact_messages_per_day = COALESCE((p_settings->>'contact_messages_per_day')::INTEGER, contact_messages_per_day),
    primary_ai_provider = COALESCE(p_settings->>'primary_ai_provider', primary_ai_provider),
    fallback_enabled = COALESCE((p_settings->>'fallback_enabled')::BOOLEAN, fallback_enabled),
    model_temperature = COALESCE((p_settings->>'model_temperature')::NUMERIC, model_temperature),
    max_response_tokens = COALESCE((p_settings->>'max_response_tokens')::INTEGER, max_response_tokens),
    max_input_message_length = COALESCE((p_settings->>'max_input_message_length')::INTEGER, max_input_message_length),
    max_history_messages = COALESCE((p_settings->>'max_history_messages')::INTEGER, max_history_messages),
    max_context_chars = COALESCE((p_settings->>'max_context_chars')::INTEGER, max_context_chars),
    max_messages_per_session = COALESCE((p_settings->>'max_messages_per_session')::INTEGER, max_messages_per_session),
    enable_conversation_state = COALESCE((p_settings->>'enable_conversation_state')::BOOLEAN, enable_conversation_state),
    enable_multi_problem_detection = COALESCE((p_settings->>'enable_multi_problem_detection')::BOOLEAN, enable_multi_problem_detection),
    enable_problem_refinement = COALESCE((p_settings->>'enable_problem_refinement')::BOOLEAN, enable_problem_refinement),
    enable_entity_extraction = COALESCE((p_settings->>'enable_entity_extraction')::BOOLEAN, enable_entity_extraction),
    enable_intent_classification = COALESCE((p_settings->>'enable_intent_classification')::BOOLEAN, enable_intent_classification),
    enable_few_shot_learning = COALESCE((p_settings->>'enable_few_shot_learning')::BOOLEAN, enable_few_shot_learning),
    enable_smart_context = COALESCE((p_settings->>'enable_smart_context')::BOOLEAN, enable_smart_context),
    enable_duplicate_detection = COALESCE((p_settings->>'enable_duplicate_detection')::BOOLEAN, enable_duplicate_detection),
    enable_structured_output = COALESCE((p_settings->>'enable_structured_output')::BOOLEAN, enable_structured_output),
    enable_services = COALESCE((p_settings->>'enable_services')::BOOLEAN, enable_services),
    enable_conversation_summary = COALESCE((p_settings->>'enable_conversation_summary')::BOOLEAN, enable_conversation_summary),
    enable_customer_profile = COALESCE((p_settings->>'enable_customer_profile')::BOOLEAN, enable_customer_profile),
    enable_business_hours_context = COALESCE((p_settings->>'enable_business_hours_context')::BOOLEAN, enable_business_hours_context),
    enable_knowledge_base = COALESCE((p_settings->>'enable_knowledge_base')::BOOLEAN, enable_knowledge_base),
    enable_ticket_creation = COALESCE((p_settings->>'enable_ticket_creation')::BOOLEAN, enable_ticket_creation),
    enable_human_handoff = COALESCE((p_settings->>'enable_human_handoff')::BOOLEAN, enable_human_handoff),
    -- Model names (previously missing from RPC)
    gemini_model = COALESCE(p_settings->>'gemini_model', gemini_model),
    groq_model = COALESCE(p_settings->>'groq_model', groq_model),
    openai_model = COALESCE(p_settings->>'openai_model', openai_model),
    anthropic_model = COALESCE(p_settings->>'anthropic_model', anthropic_model),
    embedding_model = COALESCE(p_settings->>'embedding_model', embedding_model),
    embedding_provider = COALESCE(p_settings->>'embedding_provider', embedding_provider),
    fallback_provider_order = CASE WHEN p_settings->'fallback_provider_order' IS NOT NULL THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'fallback_provider_order')) ELSE fallback_provider_order END,
    -- System prompt
    base_system_prompt = COALESCE(p_settings->>'base_system_prompt', base_system_prompt),
    system_prompt_language = COALESCE(p_settings->>'system_prompt_language', system_prompt_language),
    -- Task temperatures
    classification_temperature = COALESCE((p_settings->>'classification_temperature')::NUMERIC, classification_temperature),
    summarization_temperature = COALESCE((p_settings->>'summarization_temperature')::NUMERIC, summarization_temperature),
    analysis_temperature = COALESCE((p_settings->>'analysis_temperature')::NUMERIC, analysis_temperature),
    -- Task max tokens
    classification_max_tokens = COALESCE((p_settings->>'classification_max_tokens')::INTEGER, classification_max_tokens),
    summarization_max_tokens = COALESCE((p_settings->>'summarization_max_tokens')::INTEGER, summarization_max_tokens),
    analysis_max_tokens = COALESCE((p_settings->>'analysis_max_tokens')::INTEGER, analysis_max_tokens),
    -- Retry & Failover
    max_retries = COALESCE((p_settings->>'max_retries')::INTEGER, max_retries),
    initial_retry_delay_ms = COALESCE((p_settings->>'initial_retry_delay_ms')::INTEGER, initial_retry_delay_ms),
    key_cooldown_ms = COALESCE((p_settings->>'key_cooldown_ms')::INTEGER, key_cooldown_ms),
    -- Context details
    max_history_chars_per_message = COALESCE((p_settings->>'max_history_chars_per_message')::INTEGER, max_history_chars_per_message),
    recent_messages_to_keep = COALESCE((p_settings->>'recent_messages_to_keep')::INTEGER, recent_messages_to_keep),
    chars_per_token = COALESCE((p_settings->>'chars_per_token')::INTEGER, chars_per_token),
    -- Smart Context
    max_relevant_older_messages = COALESCE((p_settings->>'max_relevant_older_messages')::INTEGER, max_relevant_older_messages),
    relevance_threshold = COALESCE((p_settings->>'relevance_threshold')::NUMERIC, relevance_threshold),
    -- Cache TTLs (original 9)
    summary_cache_ttl_ms = COALESCE((p_settings->>'summary_cache_ttl_ms')::INTEGER, summary_cache_ttl_ms),
    category_cache_ttl_ms = COALESCE((p_settings->>'category_cache_ttl_ms')::INTEGER, category_cache_ttl_ms),
    entity_cache_ttl_ms = COALESCE((p_settings->>'entity_cache_ttl_ms')::INTEGER, entity_cache_ttl_ms),
    state_cache_ttl_ms = COALESCE((p_settings->>'state_cache_ttl_ms')::INTEGER, state_cache_ttl_ms),
    profile_cache_ttl_ms = COALESCE((p_settings->>'profile_cache_ttl_ms')::INTEGER, profile_cache_ttl_ms),
    problem_cache_ttl_ms = COALESCE((p_settings->>'problem_cache_ttl_ms')::INTEGER, problem_cache_ttl_ms),
    intent_cache_ttl_ms = COALESCE((p_settings->>'intent_cache_ttl_ms')::INTEGER, intent_cache_ttl_ms),
    examples_cache_ttl_ms = COALESCE((p_settings->>'examples_cache_ttl_ms')::INTEGER, examples_cache_ttl_ms),
    business_hours_cache_ttl_ms = COALESCE((p_settings->>'business_hours_cache_ttl_ms')::INTEGER, business_hours_cache_ttl_ms),
    -- Phase 1: Context feature toggles
    enable_category_context = COALESCE((p_settings->>'enable_category_context')::BOOLEAN, enable_category_context),
    enable_service_context = COALESCE((p_settings->>'enable_service_context')::BOOLEAN, enable_service_context),
    enable_district_context = COALESCE((p_settings->>'enable_district_context')::BOOLEAN, enable_district_context),
    enable_product_context = COALESCE((p_settings->>'enable_product_context')::BOOLEAN, enable_product_context),
    -- Phase 1: KB search
    kb_match_count = COALESCE((p_settings->>'kb_match_count')::INTEGER, kb_match_count),
    kb_match_threshold = COALESCE((p_settings->>'kb_match_threshold')::NUMERIC, kb_match_threshold),
    -- Phase 1: Duplicate detection
    duplicate_check_hours_back = COALESCE((p_settings->>'duplicate_check_hours_back')::INTEGER, duplicate_check_hours_back),
    duplicate_similarity_threshold = COALESCE((p_settings->>'duplicate_similarity_threshold')::NUMERIC, duplicate_similarity_threshold),
    duplicate_block_threshold = COALESCE((p_settings->>'duplicate_block_threshold')::NUMERIC, duplicate_block_threshold),
    duplicate_block_hours = COALESCE((p_settings->>'duplicate_block_hours')::INTEGER, duplicate_block_hours),
    -- Phase 1: Context display limits
    max_services_in_context = COALESCE((p_settings->>'max_services_in_context')::INTEGER, max_services_in_context),
    max_districts_in_context = COALESCE((p_settings->>'max_districts_in_context')::INTEGER, max_districts_in_context),
    max_product_categories_in_context = COALESCE((p_settings->>'max_product_categories_in_context')::INTEGER, max_product_categories_in_context),
    max_products_per_category_in_context = COALESCE((p_settings->>'max_products_per_category_in_context')::INTEGER, max_products_per_category_in_context),
    customer_profile_ticket_limit = COALESCE((p_settings->>'customer_profile_ticket_limit')::INTEGER, customer_profile_ticket_limit),
    -- Phase 1: Additional cache TTLs
    services_cache_ttl_ms = COALESCE((p_settings->>'services_cache_ttl_ms')::INTEGER, services_cache_ttl_ms),
    districts_cache_ttl_ms = COALESCE((p_settings->>'districts_cache_ttl_ms')::INTEGER, districts_cache_ttl_ms),
    products_cache_ttl_ms = COALESCE((p_settings->>'products_cache_ttl_ms')::INTEGER, products_cache_ttl_ms),
    multi_problem_cache_ttl_ms = COALESCE((p_settings->>'multi_problem_cache_ttl_ms')::INTEGER, multi_problem_cache_ttl_ms),
    -- Phase 1: Other config
    summary_max_chars = COALESCE((p_settings->>'summary_max_chars')::INTEGER, summary_max_chars),
    embedding_max_input_chars = COALESCE((p_settings->>'embedding_max_input_chars')::INTEGER, embedding_max_input_chars),
    multi_problem_confidence_threshold = COALESCE((p_settings->>'multi_problem_confidence_threshold')::NUMERIC, multi_problem_confidence_threshold),
    min_messages_for_ticket_analysis = COALESCE((p_settings->>'min_messages_for_ticket_analysis')::INTEGER, min_messages_for_ticket_analysis),
    -- Channels, Safety
    allowed_channels = CASE 
      WHEN p_settings->'allowed_channels' IS NOT NULL 
      THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'allowed_channels'))
      ELSE allowed_channels 
    END,
    max_channels = COALESCE((p_settings->>'max_channels')::INTEGER, max_channels),
    content_filter_level = COALESCE(p_settings->>'content_filter_level', content_filter_level),
    auto_escalate_after_turns = COALESCE((p_settings->>'auto_escalate_after_turns')::INTEGER, auto_escalate_after_turns),
    escalate_on_negative_sentiment = COALESCE((p_settings->>'escalate_on_negative_sentiment')::BOOLEAN, escalate_on_negative_sentiment),
    updated_at = now()
  WHERE subscription_tier = p_tier
  RETURNING * INTO v_tier;
  
  IF v_tier IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found');
  END IF;
  
  RETURN jsonb_build_object('success', true, 'tier', row_to_json(v_tier)::jsonb);
END;
$$;

COMMENT ON FUNCTION public.update_subscription_tier IS 'Update a subscription tier defaults';

-- Get all channel defaults
CREATE OR REPLACE FUNCTION public.get_channel_defaults()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT jsonb_agg(
      jsonb_build_object(
        'channel_type', channel_type,
        'display_name', display_name,
        'display_name_ar', display_name_ar,
        'category', category,
        'max_message_length', max_message_length,
        'preferred_response_style', preferred_response_style,
        'use_emojis', use_emojis,
        'emoji_frequency', emoji_frequency,
        'supports_rich_text', supports_rich_text,
        'supports_markdown', supports_markdown,
        'supports_media', supports_media,
        'supports_buttons', supports_buttons,
        'supports_quick_replies', supports_quick_replies,
        'session_timeout_minutes', session_timeout_minutes,
        'typing_indicator_enabled', typing_indicator_enabled,
        'response_delay_min_ms', response_delay_min_ms,
        'response_delay_max_ms', response_delay_max_ms,
        'language_detection_enabled', language_detection_enabled,
        'default_language', default_language,
        'welcome_flow_enabled', welcome_flow_enabled,
        'max_consecutive_ai_messages', max_consecutive_ai_messages,
        'default_greeting', default_greeting,
        'default_greeting_ar', default_greeting_ar,
        'features', features,
        'created_at', created_at,
        'updated_at', updated_at
      )
      ORDER BY 
        CASE channel_type 
          WHEN 'web' THEN 1 
          WHEN 'whatsapp' THEN 2 
          WHEN 'messenger' THEN 3 
          WHEN 'instagram' THEN 4 
          WHEN 'telegram' THEN 5 
          WHEN 'tiktok' THEN 6 
        END
    )
    FROM public.ai_channel_defaults
  );
END;
$$;

COMMENT ON FUNCTION public.get_channel_defaults IS 'Get all channel defaults';

-- Update channel default
CREATE OR REPLACE FUNCTION public.update_channel_default(
  p_channel_type TEXT,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_channel public.ai_channel_defaults%ROWTYPE;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Validate channel type
  IF p_channel_type NOT IN ('web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid channel type');
  END IF;
  
  -- Update channel with provided settings
  UPDATE public.ai_channel_defaults
  SET
    display_name = COALESCE(p_settings->>'display_name', display_name),
    display_name_ar = COALESCE(p_settings->>'display_name_ar', display_name_ar),
    max_message_length = COALESCE((p_settings->>'max_message_length')::INTEGER, max_message_length),
    preferred_response_style = COALESCE(p_settings->>'preferred_response_style', preferred_response_style),
    use_emojis = COALESCE((p_settings->>'use_emojis')::BOOLEAN, use_emojis),
    emoji_frequency = COALESCE(p_settings->>'emoji_frequency', emoji_frequency),
    supports_rich_text = COALESCE((p_settings->>'supports_rich_text')::BOOLEAN, supports_rich_text),
    supports_markdown = COALESCE((p_settings->>'supports_markdown')::BOOLEAN, supports_markdown),
    supports_media = COALESCE((p_settings->>'supports_media')::BOOLEAN, supports_media),
    supports_buttons = COALESCE((p_settings->>'supports_buttons')::BOOLEAN, supports_buttons),
    supports_quick_replies = COALESCE((p_settings->>'supports_quick_replies')::BOOLEAN, supports_quick_replies),
    session_timeout_minutes = COALESCE((p_settings->>'session_timeout_minutes')::INTEGER, session_timeout_minutes),
    -- Previously missing fields
    typing_indicator_enabled = COALESCE((p_settings->>'typing_indicator_enabled')::BOOLEAN, typing_indicator_enabled),
    response_delay_min_ms = COALESCE((p_settings->>'response_delay_min_ms')::INTEGER, response_delay_min_ms),
    response_delay_max_ms = COALESCE((p_settings->>'response_delay_max_ms')::INTEGER, response_delay_max_ms),
    language_detection_enabled = COALESCE((p_settings->>'language_detection_enabled')::BOOLEAN, language_detection_enabled),
    default_language = COALESCE(p_settings->>'default_language', default_language),
    welcome_flow_enabled = COALESCE((p_settings->>'welcome_flow_enabled')::BOOLEAN, welcome_flow_enabled),
    max_consecutive_ai_messages = COALESCE((p_settings->>'max_consecutive_ai_messages')::INTEGER, max_consecutive_ai_messages),
    --
    default_greeting = COALESCE(p_settings->>'default_greeting', default_greeting),
    default_greeting_ar = COALESCE(p_settings->>'default_greeting_ar', default_greeting_ar),
    features = COALESCE(p_settings->'features', features),
    updated_at = now()
  WHERE channel_type = p_channel_type
  RETURNING * INTO v_channel;
  
  IF v_channel IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Channel not found');
  END IF;
  
  RETURN jsonb_build_object('success', true, 'channel', row_to_json(v_channel)::jsonb);
END;
$$;

COMMENT ON FUNCTION public.update_channel_default IS 'Update a channel default settings';

-- ============================================================
-- STEP 5e: Tenant AI Credentials Management RPC Functions
-- ============================================================

-- Get tenant's API credentials (without revealing full keys)
CREATE OR REPLACE FUNCTION public.get_tenant_ai_credentials(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', id,
        'provider', provider,
        'keyHint', api_key_hint,
        'keyName', key_name,
        'priority', priority,
        'isActive', is_active,
        'requestsToday', requests_today,
        'requestsThisHour', requests_this_hour,
        'lastUsedAt', last_used_at,
        'lastFailedAt', last_failed_at,
        'failureCount', failure_count,
        'cooldownUntil', cooldown_until,
        'dailyRequestLimit', daily_request_limit,
        'hourlyRequestLimit', hourly_request_limit,
        'monthlyTokenLimit', monthly_token_limit,
        'tokensUsedThisMonth', tokens_used_this_month,
        'allowedModels', allowed_models,
        'createdAt', created_at
      )
      ORDER BY provider, priority
    ), '[]'::jsonb)
    FROM public.tenant_ai_credentials
    WHERE tenant_id = p_tenant_id
  );
END;
$$;

COMMENT ON FUNCTION public.get_tenant_ai_credentials IS 'Get tenant API credentials (keys masked)';

-- Add or update tenant API credential
CREATE OR REPLACE FUNCTION public.upsert_tenant_ai_credential(
  p_tenant_id uuid,
  p_provider text,
  p_api_key text,
  p_key_name text DEFAULT NULL,
  p_priority integer DEFAULT 1,
  p_allowed_models text[] DEFAULT NULL,
  p_daily_limit integer DEFAULT NULL,
  p_hourly_limit integer DEFAULT NULL,
  p_monthly_token_limit integer DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_hint text;
  v_result_id uuid;
  v_vault_id uuid;
  v_existing_vault_id uuid;
  v_secret_name text;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Validate provider
  IF p_provider NOT IN ('gemini', 'groq', 'openai', 'anthropic') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid provider. Embedding keys should be stored under the actual provider (gemini or openai).');
  END IF;
  
  -- Create key hint (last 4 chars)
  v_key_hint := '...' || RIGHT(p_api_key, 4);
  
  -- Generate a unique secret name for vault
  v_secret_name := 'tenant_ai_key_' || p_tenant_id || '_' || p_provider || '_' || p_priority;
  
  -- Check if credential already exists (for update case)
  SELECT vault_secret_id INTO v_existing_vault_id
  FROM public.tenant_ai_credentials
  WHERE tenant_id = p_tenant_id AND provider = p_provider AND priority = p_priority;
  
  -- Store or update API key in Supabase Vault
  IF v_existing_vault_id IS NOT NULL THEN
    -- Update existing vault secret
    PERFORM vault.update_secret(v_existing_vault_id, p_api_key, v_secret_name, 'AI API key for ' || p_provider);
    v_vault_id := v_existing_vault_id;
  ELSE
    -- Create new vault secret
    v_vault_id := vault.create_secret(p_api_key, v_secret_name, 'AI API key for ' || p_provider);
  END IF;
  
  -- Insert or update credential (vault_secret_id instead of plaintext key)
  INSERT INTO public.tenant_ai_credentials (
    tenant_id, provider, vault_secret_id, api_key_hint, key_name,
    priority, allowed_models, daily_request_limit, hourly_request_limit,
    monthly_token_limit, created_by
  ) VALUES (
    p_tenant_id, p_provider, v_vault_id, v_key_hint, p_key_name,
    p_priority, p_allowed_models, p_daily_limit, p_hourly_limit,
    p_monthly_token_limit, p_user_id
  )
  ON CONFLICT (tenant_id, provider, priority) DO UPDATE SET
    vault_secret_id = EXCLUDED.vault_secret_id,
    api_key_hint = EXCLUDED.api_key_hint,
    key_name = COALESCE(EXCLUDED.key_name, tenant_ai_credentials.key_name),
    allowed_models = COALESCE(EXCLUDED.allowed_models, tenant_ai_credentials.allowed_models),
    daily_request_limit = COALESCE(EXCLUDED.daily_request_limit, tenant_ai_credentials.daily_request_limit),
    hourly_request_limit = COALESCE(EXCLUDED.hourly_request_limit, tenant_ai_credentials.hourly_request_limit),
    monthly_token_limit = COALESCE(EXCLUDED.monthly_token_limit, tenant_ai_credentials.monthly_token_limit),
    updated_at = now()
  RETURNING id INTO v_result_id;
  
  -- Enable use_own_api_keys for tenant
  UPDATE public.tenant_ai_limits
  SET use_own_api_keys = true, updated_at = now()
  WHERE tenant_id = p_tenant_id;
  
  -- Create tenant_ai_limits row if doesn't exist
  INSERT INTO public.tenant_ai_limits (tenant_id, use_own_api_keys)
  VALUES (p_tenant_id, true)
  ON CONFLICT (tenant_id) DO NOTHING;
  
  RETURN jsonb_build_object('success', true, 'id', v_result_id);
END;
$$;

COMMENT ON FUNCTION public.upsert_tenant_ai_credential IS 'Add or update tenant API credential';

-- Delete tenant API credential
CREATE OR REPLACE FUNCTION public.delete_tenant_ai_credential(
  p_tenant_id uuid,
  p_credential_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining integer;
  v_vault_id uuid;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Get vault_secret_id before deleting
  SELECT vault_secret_id INTO v_vault_id
  FROM public.tenant_ai_credentials
  WHERE id = p_credential_id AND tenant_id = p_tenant_id;

  DELETE FROM public.tenant_ai_credentials
  WHERE id = p_credential_id AND tenant_id = p_tenant_id;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Credential not found');
  END IF;
  
  -- Clean up vault secret
  IF v_vault_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = v_vault_id;
  END IF;
  
  -- Check if any credentials remain
  SELECT COUNT(*) INTO v_remaining
  FROM public.tenant_ai_credentials
  WHERE tenant_id = p_tenant_id;
  
  -- Disable use_own_api_keys if no credentials remain
  IF v_remaining = 0 THEN
    UPDATE public.tenant_ai_limits
    SET use_own_api_keys = false, updated_at = now()
    WHERE tenant_id = p_tenant_id;
  END IF;
  
  RETURN jsonb_build_object('success', true, 'remainingCredentials', v_remaining);
END;
$$;

COMMENT ON FUNCTION public.delete_tenant_ai_credential IS 'Delete tenant API credential';

-- Toggle credential active status
CREATE OR REPLACE FUNCTION public.toggle_tenant_ai_credential(
  p_tenant_id uuid,
  p_credential_id uuid,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  UPDATE public.tenant_ai_credentials
  SET is_active = p_is_active, updated_at = now()
  WHERE id = p_credential_id AND tenant_id = p_tenant_id;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Credential not found');
  END IF;
  
  RETURN jsonb_build_object('success', true);
END;
$$;

COMMENT ON FUNCTION public.toggle_tenant_ai_credential IS 'Toggle tenant API credential active status';

-- Get available API key for tenant (for Edge Functions)
-- Enforces: daily/hourly request limits, monthly token limit, allowed_models, cooldown
CREATE OR REPLACE FUNCTION public.get_tenant_api_key(
  p_tenant_id uuid,
  p_provider text,
  p_model text DEFAULT NULL  -- Optional: model name to validate against allowed_models
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_use_own_keys boolean;
  v_credential RECORD;
BEGIN
  -- Check if tenant uses own keys
  SELECT use_own_api_keys INTO v_use_own_keys
  FROM public.tenant_ai_limits
  WHERE tenant_id = p_tenant_id;
  
  IF NOT COALESCE(v_use_own_keys, false) THEN
    RETURN jsonb_build_object('useGlobalKeys', true);
  END IF;
  
  -- Reset stale credential counters before selecting
  UPDATE public.tenant_ai_credentials
  SET requests_this_hour = 0
  WHERE tenant_id = p_tenant_id
    AND provider = p_provider
    AND last_used_at < now() - interval '1 hour'
    AND requests_this_hour > 0;

  UPDATE public.tenant_ai_credentials
  SET requests_today = 0, last_reset_at = now()
  WHERE tenant_id = p_tenant_id
    AND provider = p_provider
    AND last_reset_at::date < CURRENT_DATE
    AND requests_today > 0;

  -- Reset monthly token counters on new month
  UPDATE public.tenant_ai_credentials
  SET tokens_used_this_month = 0, last_reset_at = now()
  WHERE tenant_id = p_tenant_id
    AND provider = p_provider
    AND date_trunc('month', last_reset_at) < date_trunc('month', now())
    AND tokens_used_this_month > 0;
  
  -- Get next available key (round-robin by priority, skip cooled down)
  -- Enforces: daily/hourly limits, monthly token limit, allowed_models
  SELECT c.id, c.vault_secret_id, c.priority
  INTO v_credential
  FROM public.tenant_ai_credentials c
  WHERE c.tenant_id = p_tenant_id
    AND c.provider = p_provider
    AND c.is_active = true
    AND c.vault_secret_id IS NOT NULL
    AND (c.cooldown_until IS NULL OR c.cooldown_until < now())
    AND (c.daily_request_limit IS NULL OR c.requests_today < c.daily_request_limit)
    AND (c.hourly_request_limit IS NULL OR c.requests_this_hour < c.hourly_request_limit)
    AND (c.monthly_token_limit IS NULL OR c.tokens_used_this_month < c.monthly_token_limit)
    AND (c.allowed_models IS NULL OR p_model IS NULL OR p_model = ANY(c.allowed_models))
  ORDER BY c.priority, c.last_used_at NULLS FIRST
  LIMIT 1;
  
  IF v_credential IS NULL THEN
    RETURN jsonb_build_object('useGlobalKeys', true, 'reason', 'No available tenant keys');
  END IF;
  
  -- Update last used
  UPDATE public.tenant_ai_credentials
  SET last_used_at = now(), requests_today = requests_today + 1, requests_this_hour = requests_this_hour + 1
  WHERE id = v_credential.id;
  
  -- Decrypt API key from vault
  RETURN jsonb_build_object(
    'useGlobalKeys', false,
    'apiKey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = v_credential.vault_secret_id),
    'credentialId', v_credential.id
  );
END;
$$;

COMMENT ON FUNCTION public.get_tenant_api_key IS 'Get available API key for tenant (for Edge Functions). Enforces daily/hourly/monthly limits and allowed_models.';

-- Mark credential as failed (for Edge Functions)
CREATE OR REPLACE FUNCTION public.mark_credential_failed(
  p_credential_id uuid,
  p_cooldown_ms integer DEFAULT 300000
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.tenant_ai_credentials
  SET 
    last_failed_at = now(),
    failure_count = failure_count + 1,
    cooldown_until = now() + (p_cooldown_ms || ' milliseconds')::interval
  WHERE id = p_credential_id;
END;
$$;

COMMENT ON FUNCTION public.mark_credential_failed IS 'Mark credential as failed with cooldown';

-- Get global (platform-wide) API key for a provider
-- Cascades within global_ai_credentials: round-robin by priority, skip cooled-down keys
CREATE OR REPLACE FUNCTION public.get_global_api_key(
  p_provider text,
  p_model text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_credential RECORD;
BEGIN
  -- Reset stale hourly counters
  UPDATE public.global_ai_credentials
  SET requests_this_hour = 0
  WHERE provider = p_provider
    AND last_used_at < now() - interval '1 hour'
    AND requests_this_hour > 0;

  -- Reset stale daily counters
  UPDATE public.global_ai_credentials
  SET requests_today = 0, last_reset_at = now()
  WHERE provider = p_provider
    AND last_reset_at::date < CURRENT_DATE
    AND requests_today > 0;

  -- Reset monthly token counters on new month
  UPDATE public.global_ai_credentials
  SET tokens_used_this_month = 0, last_reset_at = now()
  WHERE provider = p_provider
    AND date_trunc('month', last_reset_at) < date_trunc('month', now())
    AND tokens_used_this_month > 0;

  -- Get next available key (round-robin by priority, skip cooled down)
  SELECT c.id, c.vault_secret_id, c.priority
  INTO v_credential
  FROM public.global_ai_credentials c
  WHERE c.provider = p_provider
    AND c.is_active = true
    AND c.vault_secret_id IS NOT NULL
    AND (c.cooldown_until IS NULL OR c.cooldown_until < now())
    AND (c.daily_request_limit IS NULL OR c.requests_today < c.daily_request_limit)
    AND (c.hourly_request_limit IS NULL OR c.requests_this_hour < c.hourly_request_limit)
    AND (c.monthly_token_limit IS NULL OR c.tokens_used_this_month < c.monthly_token_limit)
    AND (c.allowed_models IS NULL OR p_model IS NULL OR p_model = ANY(c.allowed_models))
  ORDER BY c.priority, c.last_used_at NULLS FIRST
  LIMIT 1;

  IF v_credential IS NULL THEN
    RETURN jsonb_build_object('apiKey', null, 'reason', 'No available global keys for ' || p_provider);
  END IF;

  -- Update last used
  UPDATE public.global_ai_credentials
  SET last_used_at = now(), requests_today = requests_today + 1, requests_this_hour = requests_this_hour + 1
  WHERE id = v_credential.id;

  -- Decrypt API key from vault
  RETURN jsonb_build_object(
    'apiKey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE id = v_credential.vault_secret_id),
    'credentialId', v_credential.id
  );
END;
$$;

COMMENT ON FUNCTION public.get_global_api_key IS 'Get next available global API key for a provider (round-robin with rate limits). For Edge Functions.';

-- Mark global credential as failed (for Edge Functions)
CREATE OR REPLACE FUNCTION public.mark_global_credential_failed(
  p_credential_id uuid,
  p_cooldown_ms integer DEFAULT 300000
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.global_ai_credentials
  SET 
    last_failed_at = now(),
    failure_count = failure_count + 1,
    cooldown_until = now() + (p_cooldown_ms || ' milliseconds')::interval
  WHERE id = p_credential_id;
END;
$$;

COMMENT ON FUNCTION public.mark_global_credential_failed IS 'Mark global credential as failed with cooldown';

-- Increment per-credential token usage (for monthly_token_limit enforcement)
CREATE OR REPLACE FUNCTION public.increment_credential_token_usage(
  p_credential_id uuid,
  p_tokens integer,
  p_is_global boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_tokens <= 0 THEN RETURN; END IF;

  IF p_is_global THEN
    UPDATE public.global_ai_credentials
    SET tokens_used_this_month = tokens_used_this_month + p_tokens
    WHERE id = p_credential_id;
  ELSE
    UPDATE public.tenant_ai_credentials
    SET tokens_used_this_month = tokens_used_this_month + p_tokens
    WHERE id = p_credential_id;
  END IF;
END;
$$;

COMMENT ON FUNCTION public.increment_credential_token_usage IS 'Increment per-credential token usage counter for monthly_token_limit enforcement';

-- ============================================================
-- Global AI Credentials Management (CRUD for admin UI)
-- ============================================================

-- Get all global API credentials (without revealing full keys)
CREATE OR REPLACE FUNCTION public.get_global_ai_credentials()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', id,
        'provider', provider,
        'keyHint', api_key_hint,
        'keyName', key_name,
        'priority', priority,
        'isActive', is_active,
        'requestsToday', requests_today,
        'requestsThisHour', requests_this_hour,
        'lastUsedAt', last_used_at,
        'lastFailedAt', last_failed_at,
        'failureCount', failure_count,
        'cooldownUntil', cooldown_until,
        'dailyRequestLimit', daily_request_limit,
        'hourlyRequestLimit', hourly_request_limit,
        'monthlyTokenLimit', monthly_token_limit,
        'tokensUsedThisMonth', tokens_used_this_month,
        'allowedModels', allowed_models,
        'createdAt', created_at
      )
      ORDER BY provider, priority
    ), '[]'::jsonb)
    FROM public.global_ai_credentials
  );
END;
$$;

COMMENT ON FUNCTION public.get_global_ai_credentials IS 'Get global API credentials (keys masked)';

-- Add or update global API credential
CREATE OR REPLACE FUNCTION public.upsert_global_ai_credential(
  p_provider text,
  p_api_key text,
  p_key_name text DEFAULT NULL,
  p_priority integer DEFAULT 1,
  p_allowed_models text[] DEFAULT NULL,
  p_daily_limit integer DEFAULT NULL,
  p_hourly_limit integer DEFAULT NULL,
  p_monthly_token_limit integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key_hint text;
  v_result_id uuid;
  v_vault_id uuid;
  v_existing_vault_id uuid;
  v_secret_name text;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Validate provider
  IF p_provider NOT IN ('gemini', 'groq', 'openai', 'anthropic') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid provider. Embedding keys should be stored under the actual provider (gemini or openai).');
  END IF;

  -- Create key hint (last 4 chars)
  v_key_hint := '...' || RIGHT(p_api_key, 4);

  -- Generate a unique secret name for vault
  v_secret_name := 'global_ai_key_' || p_provider || '_' || p_priority;

  -- Check if credential already exists (for update case)
  SELECT vault_secret_id INTO v_existing_vault_id
  FROM public.global_ai_credentials
  WHERE provider = p_provider AND priority = p_priority;

  -- Store or update API key in Supabase Vault
  IF v_existing_vault_id IS NOT NULL THEN
    -- Update existing vault secret
    PERFORM vault.update_secret(v_existing_vault_id, p_api_key, v_secret_name, 'Global AI API key for ' || p_provider);
    v_vault_id := v_existing_vault_id;
  ELSE
    -- Create new vault secret
    v_vault_id := vault.create_secret(p_api_key, v_secret_name, 'Global AI API key for ' || p_provider);
  END IF;

  -- Insert or update credential (vault_secret_id instead of plaintext key)
  INSERT INTO public.global_ai_credentials (
    provider, vault_secret_id, api_key_hint, key_name,
    priority, allowed_models, daily_request_limit, hourly_request_limit,
    monthly_token_limit
  ) VALUES (
    p_provider, v_vault_id, v_key_hint, p_key_name,
    p_priority, p_allowed_models, p_daily_limit, p_hourly_limit,
    p_monthly_token_limit
  )
  ON CONFLICT (provider, priority) DO UPDATE SET
    vault_secret_id = EXCLUDED.vault_secret_id,
    api_key_hint = EXCLUDED.api_key_hint,
    key_name = COALESCE(EXCLUDED.key_name, global_ai_credentials.key_name),
    allowed_models = COALESCE(EXCLUDED.allowed_models, global_ai_credentials.allowed_models),
    daily_request_limit = COALESCE(EXCLUDED.daily_request_limit, global_ai_credentials.daily_request_limit),
    hourly_request_limit = COALESCE(EXCLUDED.hourly_request_limit, global_ai_credentials.hourly_request_limit),
    monthly_token_limit = COALESCE(EXCLUDED.monthly_token_limit, global_ai_credentials.monthly_token_limit),
    updated_at = now()
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object('success', true, 'id', v_result_id);
END;
$$;

COMMENT ON FUNCTION public.upsert_global_ai_credential IS 'Add or update global API credential';

-- Delete global API credential
CREATE OR REPLACE FUNCTION public.delete_global_ai_credential(
  p_credential_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining integer;
  v_vault_id uuid;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  -- Get vault_secret_id before deleting
  SELECT vault_secret_id INTO v_vault_id
  FROM public.global_ai_credentials
  WHERE id = p_credential_id;

  DELETE FROM public.global_ai_credentials
  WHERE id = p_credential_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Credential not found');
  END IF;

  -- Clean up vault secret
  IF v_vault_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = v_vault_id;
  END IF;

  -- Return remaining count
  SELECT COUNT(*) INTO v_remaining
  FROM public.global_ai_credentials;

  RETURN jsonb_build_object('success', true, 'remainingCredentials', v_remaining);
END;
$$;

COMMENT ON FUNCTION public.delete_global_ai_credential IS 'Delete global API credential';

-- Toggle global credential active status
CREATE OR REPLACE FUNCTION public.toggle_global_ai_credential(
  p_credential_id uuid,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  UPDATE public.global_ai_credentials
  SET is_active = p_is_active, updated_at = now()
  WHERE id = p_credential_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Credential not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

COMMENT ON FUNCTION public.toggle_global_ai_credential IS 'Toggle global API credential active status';

-- Get global AI provider settings
CREATE OR REPLACE FUNCTION public.get_global_ai_providers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'provider', provider,
        'isEnabled', is_enabled,
        'isDefaultFallback', is_default_fallback,
        'apiBaseUrl', api_base_url,
        'apiVersion', api_version,
        'defaultChatModel', default_chat_model,
        'defaultEmbeddingModel', default_embedding_model,
        'availableModels', available_models,
        'requestsPerMinuteLimit', requests_per_minute_limit,
        'requestsPerDayLimit', requests_per_day_limit,
        'tokensPerMinuteLimit', tokens_per_minute_limit,
        'costPer1kInputTokens', cost_per_1k_input_tokens,
        'costPer1kOutputTokens', cost_per_1k_output_tokens
      )
      ORDER BY 
        CASE provider 
          WHEN 'groq' THEN 1
          WHEN 'gemini' THEN 2
          WHEN 'openai' THEN 3
          WHEN 'anthropic' THEN 4
          WHEN 'embedding' THEN 5
        END
    ), '[]'::jsonb)
    FROM public.global_ai_provider_settings
  );
END;
$$;

COMMENT ON FUNCTION public.get_global_ai_providers IS 'Get all global AI provider settings';

-- Update global AI provider settings
CREATE OR REPLACE FUNCTION public.update_global_ai_provider(
  p_provider TEXT,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: system admin access required');
  END IF;

  UPDATE public.global_ai_provider_settings SET
    is_enabled = COALESCE((p_settings->>'is_enabled')::BOOLEAN, is_enabled),
    is_default_fallback = COALESCE((p_settings->>'is_default_fallback')::BOOLEAN, is_default_fallback),
    api_base_url = COALESCE(p_settings->>'api_base_url', api_base_url),
    api_version = COALESCE(p_settings->>'api_version', api_version),
    default_chat_model = COALESCE(p_settings->>'default_chat_model', default_chat_model),
    default_embedding_model = COALESCE(p_settings->>'default_embedding_model', default_embedding_model),
    available_models = CASE
      WHEN p_settings->'available_models' IS NOT NULL
      THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'available_models'))
      ELSE available_models END,
    requests_per_minute_limit = COALESCE((p_settings->>'requests_per_minute_limit')::INTEGER, requests_per_minute_limit),
    requests_per_day_limit = COALESCE((p_settings->>'requests_per_day_limit')::INTEGER, requests_per_day_limit),
    tokens_per_minute_limit = COALESCE((p_settings->>'tokens_per_minute_limit')::INTEGER, tokens_per_minute_limit),
    cost_per_1k_input_tokens = COALESCE((p_settings->>'cost_per_1k_input_tokens')::NUMERIC, cost_per_1k_input_tokens),
    cost_per_1k_output_tokens = COALESCE((p_settings->>'cost_per_1k_output_tokens')::NUMERIC, cost_per_1k_output_tokens),
    updated_at = now()
  WHERE provider = p_provider;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Provider not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

COMMENT ON FUNCTION public.update_global_ai_provider IS 'Update global AI provider settings';

-- ============================================================
-- STEP 5f: Auto-create tenant_ai_limits on tenant creation
-- ============================================================

CREATE OR REPLACE FUNCTION public.auto_create_tenant_ai_limits()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.tenant_ai_limits (tenant_id)
  VALUES (NEW.id)
  ON CONFLICT (tenant_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auto_create_tenant_ai_limits ON public.tenants;
CREATE TRIGGER trg_auto_create_tenant_ai_limits
  AFTER INSERT ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_tenant_ai_limits();

COMMENT ON FUNCTION public.auto_create_tenant_ai_limits IS 'Auto-create tenant_ai_limits row when a new tenant is created';

-- Backfill: create tenant_ai_limits rows for existing tenants that don't have one
INSERT INTO public.tenant_ai_limits (tenant_id)
SELECT t.id FROM public.tenants t
WHERE NOT EXISTS (
  SELECT 1 FROM public.tenant_ai_limits tal WHERE tal.tenant_id = t.id
)
ON CONFLICT (tenant_id) DO NOTHING;

-- ============================================================
-- STEP 6: Add updated_at triggers
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Subscription AI Limits trigger
DROP TRIGGER IF EXISTS update_subscription_ai_limits_updated_at ON public.subscription_ai_limits;
CREATE TRIGGER update_subscription_ai_limits_updated_at
  BEFORE UPDATE ON public.subscription_ai_limits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Tenant AI Limits trigger
DROP TRIGGER IF EXISTS update_tenant_ai_limits_updated_at ON public.tenant_ai_limits;
CREATE TRIGGER update_tenant_ai_limits_updated_at
  BEFORE UPDATE ON public.tenant_ai_limits
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- AI Channel Defaults trigger
DROP TRIGGER IF EXISTS update_ai_channel_defaults_updated_at ON public.ai_channel_defaults;
CREATE TRIGGER update_ai_channel_defaults_updated_at
  BEFORE UPDATE ON public.ai_channel_defaults
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Tenant AI Channel Settings trigger
DROP TRIGGER IF EXISTS update_tenant_ai_channel_settings_updated_at ON public.tenant_ai_channel_settings;
CREATE TRIGGER update_tenant_ai_channel_settings_updated_at
  BEFORE UPDATE ON public.tenant_ai_channel_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Tenant AI Credentials trigger
DROP TRIGGER IF EXISTS update_tenant_ai_credentials_updated_at ON public.tenant_ai_credentials;
CREATE TRIGGER update_tenant_ai_credentials_updated_at
  BEFORE UPDATE ON public.tenant_ai_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Global AI Provider Settings trigger
DROP TRIGGER IF EXISTS update_global_ai_provider_settings_updated_at ON public.global_ai_provider_settings;
CREATE TRIGGER update_global_ai_provider_settings_updated_at
  BEFORE UPDATE ON public.global_ai_provider_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Global AI Credentials trigger
DROP TRIGGER IF EXISTS update_global_ai_credentials_updated_at ON public.global_ai_credentials;
CREATE TRIGGER update_global_ai_credentials_updated_at
  BEFORE UPDATE ON public.global_ai_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- AI Usage Dashboard RPCs (System Admin Monitoring)
-- ============================================================

-- 1. Platform-wide aggregated stats
CREATE OR REPLACE FUNCTION public.get_ai_usage_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  SELECT jsonb_build_object(
    -- Tenant counts
    'totalTenants', (SELECT COUNT(*) FROM public.tenants WHERE status = 'active' AND deleted_at IS NULL),
    'tenantsWithAI', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE ai_enabled = true),
    'tenantsWithOwnKeys', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE use_own_api_keys = true),
    'tenantsSuspended', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE suspended_until IS NOT NULL AND suspended_until > now()),
    'tenantsAIDisabled', (SELECT COUNT(*) FROM public.tenant_ai_limits WHERE ai_enabled = false),
    -- Current period usage (all tenants combined)
    'totalMessagesToday', (SELECT COALESCE(SUM(messages_today), 0) FROM public.tenant_ai_limits),
    'totalMessagesThisMonth', (SELECT COALESCE(SUM(messages_this_month), 0) FROM public.tenant_ai_limits),
    'totalTokensThisMonth', (SELECT COALESCE(SUM(tokens_this_month), 0) FROM public.tenant_ai_limits),
    -- All-time stats
    'totalMessagesAllTime', (SELECT COALESCE(SUM(total_messages_all_time), 0) FROM public.tenant_ai_limits),
    'totalTokensAllTime', (SELECT COALESCE(SUM(total_tokens_all_time), 0) FROM public.tenant_ai_limits),
    'totalSessionsAllTime', (SELECT COALESCE(SUM(total_sessions_all_time), 0) FROM public.tenant_ai_limits),
    'totalTicketsCreated', (SELECT COALESCE(SUM(total_tickets_created), 0) FROM public.tenant_ai_limits),
    'totalEscalations', (SELECT COALESCE(SUM(total_escalations), 0) FROM public.tenant_ai_limits),
    -- Global API key stats
    'globalKeysTotal', (SELECT COUNT(*) FROM public.global_ai_credentials),
    'globalKeysActive', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE is_active = true AND (cooldown_until IS NULL OR cooldown_until < now())),
    'globalKeysInCooldown', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE cooldown_until IS NOT NULL AND cooldown_until > now()),
    'globalKeyRequestsToday', (SELECT COALESCE(SUM(requests_today), 0) FROM public.global_ai_credentials),
    -- Usage by tier (joined with subscription_tiers for metadata and sort_order)
    'usageByTier', (
      SELECT COALESCE(jsonb_agg(tier_stats), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object(
          'tier', st.tier,
          'displayName', st.display_name,
          'displayNameAr', st.display_name_ar,
          'color', st.color,
          'tenantCount', COUNT(t.id),
          'messagesToday', COALESCE(SUM(l.messages_today), 0),
          'messagesThisMonth', COALESCE(SUM(l.messages_this_month), 0),
          'tokensThisMonth', COALESCE(SUM(l.tokens_this_month), 0)
        ) AS tier_stats
        FROM public.subscription_tiers st
        LEFT JOIN public.tenants t ON t.subscription_tier = st.tier AND t.status = 'active' AND t.deleted_at IS NULL
        LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
        WHERE st.is_active = true
        GROUP BY st.tier, st.display_name, st.display_name_ar, st.color, st.sort_order
        ORDER BY st.sort_order ASC
      ) sub
    ),
    -- Usage by provider (from global keys)
    'usageByProvider', (
      SELECT COALESCE(jsonb_agg(provider_stats), '[]'::jsonb)
      FROM (
        SELECT jsonb_build_object(
          'provider', provider,
          'keysTotal', COUNT(*),
          'keysActive', COUNT(*) FILTER (WHERE is_active = true),
          'requestsToday', COALESCE(SUM(requests_today), 0),
          'requestsThisHour', COALESCE(SUM(requests_this_hour), 0),
          'tokensThisMonth', COALESCE(SUM(tokens_used_this_month), 0),
          'failureCount', COALESCE(SUM(failure_count), 0)
        ) AS provider_stats
        FROM public.global_ai_credentials
        GROUP BY provider
        ORDER BY provider
      ) sub
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_ai_usage_dashboard_stats IS 'Get platform-wide AI usage dashboard statistics';

-- 2. Tenants approaching or exceeding limits (warnings)
CREATE OR REPLACE FUNCTION public.get_ai_usage_warnings(
  p_threshold_pct integer DEFAULT 80
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(warning ORDER BY severity DESC, usage_pct DESC), '[]'::jsonb)
    FROM (
      -- Daily message limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'daily_messages',
        'current', l.messages_today,
        'limit', COALESCE(l.messages_per_day_override, s.messages_per_day),
        'usagePct', CASE
          WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
          WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
          ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
        END,
        'severity', CASE
          WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 'critical'
          ELSE 'warning'
        END
      ) AS warning,
      CASE WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 2 ELSE 1 END AS severity,
      CASE
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
        ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
      END AS usage_pct
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.messages_per_day_override, s.messages_per_day) IS NOT NULL
        AND l.messages_today >= (COALESCE(l.messages_per_day_override, s.messages_per_day) * p_threshold_pct / 100)

      UNION ALL

      -- Monthly message limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'monthly_messages',
        'current', l.messages_this_month,
        'limit', COALESCE(l.messages_per_month_override, s.messages_per_month),
        'usagePct', CASE
          WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
          WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
          ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
        END,
        'severity', CASE
          WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 'critical'
          ELSE 'warning'
        END
      ),
      CASE WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 2 ELSE 1 END,
      CASE
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
        ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
      END
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.messages_per_month_override, s.messages_per_month) IS NOT NULL
        AND l.messages_this_month >= (COALESCE(l.messages_per_month_override, s.messages_per_month) * p_threshold_pct / 100)

      UNION ALL

      -- Monthly token limit warnings
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'monthly_tokens',
        'current', l.tokens_this_month,
        'limit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
        'usagePct', CASE
          WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
          WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
          ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
        END,
        'severity', CASE
          WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 'critical'
          ELSE 'warning'
        END
      ),
      CASE WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 2 ELSE 1 END,
      CASE
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
        ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
      END
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NOT NULL
        AND l.tokens_this_month >= (COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) * p_threshold_pct / 100)

      UNION ALL

      -- Suspended tenants
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'suspended',
        'current', 0,
        'limit', 0,
        'usagePct', 100,
        'severity', 'critical',
        'suspendedUntil', l.suspended_until,
        'suspensionReason', l.suspension_reason
      ),
      3, -- highest severity
      100
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND l.suspended_until IS NOT NULL AND l.suspended_until > now()

      UNION ALL

      -- AI disabled tenants
      SELECT jsonb_build_object(
        'tenantId', t.id,
        'tenantName', t.name,
        'subdomain', t.subdomain,
        'tier', t.subscription_tier,
        'warningType', 'ai_disabled',
        'current', 0,
        'limit', 0,
        'usagePct', 0,
        'severity', 'info'
      ),
      0,
      0
      FROM public.tenants t
      JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
      WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND l.ai_enabled = false
    ) warnings
  );
END;
$$;

COMMENT ON FUNCTION public.get_ai_usage_warnings IS 'Get tenants approaching or exceeding AI usage limits';

-- 3. Paginated tenant AI usage list with sorting/filtering
CREATE OR REPLACE FUNCTION public.get_ai_tenant_usage_list(
  p_sort_by text DEFAULT 'messages_today',
  p_sort_dir text DEFAULT 'desc',
  p_filter_tier text DEFAULT NULL,
  p_filter_status text DEFAULT NULL, -- 'active', 'suspended', 'ai_disabled', 'own_keys'
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_rows jsonb;
BEGIN
  -- Authorization: require system admin
  IF NOT public.is_system_admin() THEN
    RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
  END IF;

  -- Count total matching rows
  SELECT COUNT(*) INTO v_total
  FROM public.tenants t
  LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
  WHERE t.status = 'active' AND t.deleted_at IS NULL
    AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
    AND (p_filter_status IS NULL
      OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
      OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
      OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
      OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
    )
    AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%');

  -- Get paginated rows with dynamic sorting
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'tenantId', t.id,
      'tenantName', t.name,
      'subdomain', t.subdomain,
      'tier', t.subscription_tier,
      'aiEnabled', COALESCE(l.ai_enabled, true),
      'useOwnKeys', COALESCE(l.use_own_api_keys, false),
      'suspendedUntil', l.suspended_until,
      'suspensionReason', l.suspension_reason,
      -- Current period
      'messagesToday', COALESCE(l.messages_today, 0),
      'messagesThisMonth', COALESCE(l.messages_this_month, 0),
      'tokensThisMonth', COALESCE(l.tokens_this_month, 0),
      -- Effective limits (override > tier default)
      'dailyMessageLimit', COALESCE(l.messages_per_day_override, s.messages_per_day),
      'monthlyMessageLimit', COALESCE(l.messages_per_month_override, s.messages_per_month),
      'monthlyTokenLimit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
      -- Usage percentages
      'dailyUsagePct', CASE
        WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL OR COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.messages_today, 0) * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day)), 999)
      END,
      'monthlyUsagePct', CASE
        WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL OR COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.messages_this_month, 0) * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month)), 999)
      END,
      'tokenUsagePct', CASE
        WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL OR COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 0
        ELSE LEAST(ROUND(COALESCE(l.tokens_this_month, 0) * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month)), 999)
      END,
      -- All-time
      'totalMessagesAllTime', COALESCE(l.total_messages_all_time, 0),
      'totalTokensAllTime', COALESCE(l.total_tokens_all_time, 0),
      'totalSessionsAllTime', COALESCE(l.total_sessions_all_time, 0),
      'totalTicketsCreated', COALESCE(l.total_tickets_created, 0),
      'totalEscalations', COALESCE(l.total_escalations, 0),
      -- Own key count
      'ownKeyCount', (SELECT COUNT(*) FROM public.tenant_ai_credentials c WHERE c.tenant_id = t.id),
      -- Timestamps
      'lastDailyReset', l.last_daily_reset,
      'lastMonthlyReset', l.last_monthly_reset
    ) AS row_data
    FROM public.tenants t
    LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
    LEFT JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
    LEFT JOIN public.subscription_tiers st ON st.tier = t.subscription_tier
    WHERE t.status = 'active' AND t.deleted_at IS NULL
      AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
      AND (p_filter_status IS NULL
        OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
        OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
        OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
        OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
      )
      AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%')
    ORDER BY
      CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_today, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_today, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_this_month, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_this_month, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'desc' THEN COALESCE(l.tokens_this_month, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'asc' THEN COALESCE(l.tokens_this_month, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'desc' THEN COALESCE(l.total_messages_all_time, 0) END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'asc' THEN COALESCE(l.total_messages_all_time, 0) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN t.name END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'desc' THEN t.name END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'asc' THEN COALESCE(st.sort_order, 999) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'desc' THEN COALESCE(st.sort_order, 999) END DESC NULLS LAST,
      t.name ASC -- secondary sort
    LIMIT p_limit OFFSET p_offset
  ) sub;

  RETURN jsonb_build_object(
    'total', v_total,
    'tenants', v_rows,
    'limit', p_limit,
    'offset', p_offset
  );
END;
$$;

COMMENT ON FUNCTION public.get_ai_tenant_usage_list IS 'Get paginated tenant AI usage list with sorting and filtering';

-- ============================================================
-- STEP 7: Grant permissions
-- ============================================================

-- Tables
GRANT SELECT ON public.subscription_ai_limits TO authenticated;
GRANT SELECT ON public.tenant_ai_limits TO authenticated;
GRANT SELECT ON public.ai_channel_defaults TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_ai_channel_settings TO authenticated;

-- ============================================================
-- STEP 7a: Authorization Helper Function
-- ============================================================
-- Used by admin RPCs to verify the caller is a system admin.
-- Returns false when called via service_role (auth.uid() is NULL),
-- so Edge Function RPCs must NOT use this check — they are
-- restricted to service_role via GRANT instead.
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_system_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
      AND is_active = true
  );
END;
$$;

COMMENT ON FUNCTION public.is_system_admin IS 'Check if the current authenticated user is an active system admin (auth_user_id = auth.uid())';

-- ============================================================
-- STEP 7b: Enable Row Level Security (Defense in Depth)
-- ============================================================
-- All access goes through SECURITY DEFINER RPCs (bypass RLS) or service_role key.
-- Enabling RLS with no permissive policies blocks direct Supabase client access.
-- This prevents any authenticated user from directly querying/modifying tables.

ALTER TABLE public.subscription_ai_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_ai_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_ai_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_ai_provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_channel_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_ai_channel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_ai_credentials ENABLE ROW LEVEL SECURITY;

-- System admins can manage tenant limits
GRANT SELECT, INSERT, UPDATE ON public.tenant_ai_limits TO authenticated;

-- Functions
GRANT EXECUTE ON FUNCTION public.get_ai_channel_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_settings TO authenticated;

GRANT EXECUTE ON FUNCTION public.upsert_tenant_ai_channel_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_limits TO authenticated;
GRANT EXECUTE ON FUNCTION public.manage_tenant_ai_limits TO authenticated;
-- Edge Function-only RPCs: restrict to service_role (Edge Function uses SUPABASE_SERVICE_ROLE_KEY)
-- These are NOT callable by authenticated browser clients — only by the ai-chat-rag Edge Function.
GRANT EXECUTE ON FUNCTION public.check_ai_quota TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_ai_usage TO service_role;
GRANT EXECUTE ON FUNCTION public.get_tenant_api_key TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_credential_failed TO service_role;
GRANT EXECUTE ON FUNCTION public.get_global_api_key TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_global_credential_failed TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_credential_token_usage TO service_role;

-- Admin RPCs: granted to authenticated, but each function body checks is_system_admin()
GRANT EXECUTE ON FUNCTION public.get_subscription_tiers TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_subscription_tier TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_channel_defaults TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_channel_default TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_credentials TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_ai_providers TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_global_ai_provider TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_ai_credentials TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_global_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_global_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_global_ai_credential TO authenticated;

-- Usage dashboard functions (admin-only, checked via is_system_admin() in function body)
GRANT EXECUTE ON FUNCTION public.get_ai_usage_dashboard_stats TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_usage_warnings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_tenant_usage_list TO authenticated;

-- Tenant credentials table permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_ai_credentials TO authenticated;
GRANT SELECT ON public.global_ai_provider_settings TO authenticated;

-- Allow admins to update global defaults
GRANT UPDATE ON public.subscription_ai_limits TO authenticated;
GRANT UPDATE ON public.ai_channel_defaults TO authenticated;
GRANT UPDATE ON public.global_ai_provider_settings TO authenticated;

-- ============================================================
-- MIGRATION COMPLETE - Summary
-- ============================================================
-- 
-- Tables Created (7):
--   1. subscription_ai_limits - Tier-based AI limits (92 columns incl. 23 Phase 1)
--   2. tenant_ai_limits - Per-tenant overrides and usage tracking (~103 columns incl. 23 Phase 1)
--   3. tenant_ai_credentials - Per-tenant API key management
--   4. global_ai_provider_settings - Platform-wide provider config
--   5. global_ai_credentials - Platform-wide API key management (vault-encrypted)
--   6. ai_channel_defaults - Default AI behavior per channel type
--   7. tenant_ai_channel_settings - Per-tenant, per-channel customization
--
-- Functions Created (28):
--   - get_tenant_ai_limits(tenant_id) - Get merged limits (tier + tenant)
--   - check_ai_quota(tenant_id) - Check quotas (daily/monthly/tokens)
--   - increment_ai_usage(...) - Track message/token usage
--   - get_ai_channel_settings(tenant_id, channel) - Get channel settings
--   - get_tenant_ai_settings(tenant_id) - Get all channel settings
--   - upsert_tenant_ai_channel_settings(...) - Update channel settings
--   - get_subscription_tiers() - List all tier configurations
--   - update_subscription_tier(tier, settings) - Update tier defaults
--   - get_channel_defaults() - List all channel defaults
--   - update_channel_default(channel, settings) - Update channel defaults
--   - get_global_ai_providers() - List provider settings
--   - update_global_ai_provider(provider, settings) - Update provider settings
--   - get_tenant_ai_credentials(tenant_id) - List tenant API keys
--   - upsert_tenant_ai_credential(...) - Add/update API key
--   - delete_tenant_ai_credential(...) - Remove API key
--   - toggle_tenant_ai_credential(...) - Enable/disable API key
--   - get_tenant_api_key(tenant_id, provider) - Get key for edge function (with counter reset)
--   - mark_credential_failed(...) - Mark tenant key as failed with cooldown
--   - get_global_api_key(provider, model) - Get global key for edge function (round-robin with rate limits)
--   - mark_global_credential_failed(...) - Mark global key as failed with cooldown
--   - get_global_ai_credentials() - List global API credentials (keys masked)
--   - upsert_global_ai_credential(...) - Add/update global API credential (vault-encrypted)
--   - delete_global_ai_credential(...) - Delete global API credential
--   - toggle_global_ai_credential(...) - Toggle global API credential active status
--   - get_ai_usage_dashboard_stats() - Platform-wide AI usage statistics
--   - get_ai_usage_warnings(threshold_pct) - Tenants approaching/exceeding limits
--   - get_ai_tenant_usage_list(...) - Paginated tenant usage with sorting/filtering
--
-- Triggers:
--   - auto_create_tenant_ai_limits - Creates tenant_ai_limits on tenant insert
--   - updated_at triggers on all 7 tables
--
-- Hierarchy:
--   subscription_ai_limits (tier defaults)
--     └── tenant_ai_limits (tenant overrides + usage tracking)
--           └── ai_channel_defaults (channel defaults)
--                 └── tenant_ai_channel_settings (channel overrides)
-- ============================================================

-- ============================================================
-- STEP 8: Dynamic Subscription Tiers
-- ============================================================
-- Makes subscription tiers fully dynamic instead of hardcoded.
-- Adds a subscription_tiers master table for metadata (display names,
-- icons, colors, sort order). Replaces CHECK constraints with FK
-- references. Adds CRUD RPCs for tier management.
-- ============================================================

-- 8a: Create the subscription_tiers master table
CREATE TABLE IF NOT EXISTS public.subscription_tiers (
  tier text PRIMARY KEY,
  display_name text NOT NULL,
  display_name_ar text NOT NULL,
  description text,
  description_ar text,
  icon text NOT NULL DEFAULT 'star',
  color text NOT NULL DEFAULT 'blue',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.subscription_tiers IS 'Master table for subscription tier metadata — dynamic tier definitions';

CREATE INDEX IF NOT EXISTS idx_subscription_tiers_sort ON public.subscription_tiers(sort_order);
CREATE INDEX IF NOT EXISTS idx_subscription_tiers_active ON public.subscription_tiers(is_active) WHERE is_active = true;

-- updated_at trigger
DROP TRIGGER IF EXISTS update_subscription_tiers_updated_at ON public.subscription_tiers;
CREATE TRIGGER update_subscription_tiers_updated_at
  BEFORE UPDATE ON public.subscription_tiers
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- RLS (defense in depth — access via SECURITY DEFINER RPCs)
ALTER TABLE public.subscription_tiers ENABLE ROW LEVEL SECURITY;

-- 8b: Seed the 4 default tiers
INSERT INTO public.subscription_tiers (tier, display_name, display_name_ar, description, description_ar, icon, color, sort_order, is_default)
VALUES
  ('free',       'Free',       'مجاني',   'Limited features, basic AI',              'ميزات محدودة، ذكاء اصطناعي أساسي',      'gift',     'gray',   1, false),
  ('basic',      'Basic',      'أساسي',   'Standard features for small businesses',   'ميزات قياسية للأعمال الصغيرة',           'star',     'blue',   2, true),
  ('pro',        'Pro',        'إحترافي', 'Advanced features and higher limits',      'ميزات متقدمة وحدود أعلى',               'sparkles', 'purple', 3, false),
  ('enterprise', 'Enterprise', 'مؤسسي',   'Unlimited features for large organizations','ميزات غير محدودة للمؤسسات الكبيرة',    'crown',    'amber',  4, false)
ON CONFLICT (tier) DO NOTHING;

-- 8c: Add FK references from subscription_ai_limits and tenants to subscription_tiers
-- (The old hardcoded CHECK constraint on subscription_ai_limits was already removed in STEP 1.
--  The tenants.subscription_tier_check constraint is on the existing tenants table — drop it here.)
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  -- Drop CHECK constraint on tenants.subscription_tier if it exists
  SELECT constraint_name INTO v_constraint_name
  FROM information_schema.table_constraints tc
  WHERE tc.table_name = 'tenants'
    AND tc.constraint_type = 'CHECK'
    AND tc.constraint_name = 'tenants_subscription_tier_check';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.tenants DROP CONSTRAINT tenants_subscription_tier_check';
  END IF;
END $$;

-- Add FK references
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'subscription_ai_limits_tier_fk'
  ) THEN
    ALTER TABLE public.subscription_ai_limits
      ADD CONSTRAINT subscription_ai_limits_tier_fk
      FOREIGN KEY (subscription_tier) REFERENCES public.subscription_tiers(tier)
      ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'tenants_subscription_tier_fk'
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_subscription_tier_fk
      FOREIGN KEY (subscription_tier) REFERENCES public.subscription_tiers(tier)
      ON UPDATE CASCADE;
  END IF;
END $$;

-- (8d and 8e were removed — get_subscription_tiers and update_subscription_tier
--  are now fixed in-place at their original STEP 5c definitions above.
--  No duplicate CREATE OR REPLACE needed.)

-- 8d: New CRUD RPCs for subscription tier management

-- Get tier list (metadata only — for dropdowns/selectors)
CREATE OR REPLACE FUNCTION public.get_subscription_tier_list()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'tier', tier,
        'displayName', display_name,
        'displayNameAr', display_name_ar,
        'description', description,
        'descriptionAr', description_ar,
        'icon', icon,
        'color', color,
        'sortOrder', sort_order,
        'isActive', is_active,
        'isDefault', is_default,
        'tenantCount', (SELECT COUNT(*) FROM public.tenants t WHERE t.subscription_tier = subscription_tiers.tier AND t.status = 'active' AND t.deleted_at IS NULL),
        'createdAt', created_at,
        'updatedAt', updated_at
      )
      ORDER BY sort_order ASC
    ), '[]'::jsonb)
    FROM public.subscription_tiers
  );
END;
$$;

COMMENT ON FUNCTION public.get_subscription_tier_list IS 'Get subscription tier metadata list (for dropdowns, management UI)';

-- Create a new tier (clones AI limits from an existing tier)
CREATE OR REPLACE FUNCTION public.create_subscription_tier(
  p_tier text,
  p_display_name text,
  p_display_name_ar text,
  p_clone_from text DEFAULT 'basic',
  p_description text DEFAULT NULL,
  p_description_ar text DEFAULT NULL,
  p_icon text DEFAULT 'star',
  p_color text DEFAULT 'blue',
  p_sort_order integer DEFAULT NULL,
  p_is_default boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sort_order integer;
BEGIN
  -- Validate tier key format (lowercase, alphanumeric + underscore)
  IF p_tier !~ '^[a-z][a-z0-9_]*$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier key must be lowercase alphanumeric with underscores, starting with a letter');
  END IF;

  -- Check if tier already exists
  IF EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = p_tier) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier already exists: ' || p_tier);
  END IF;

  -- Validate clone source exists
  IF NOT EXISTS (SELECT 1 FROM public.subscription_ai_limits WHERE subscription_tier = p_clone_from) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Clone source tier not found: ' || p_clone_from);
  END IF;

  -- Auto-calculate sort_order if not provided
  IF p_sort_order IS NULL THEN
    SELECT COALESCE(MAX(sort_order), 0) + 1 INTO v_sort_order FROM public.subscription_tiers;
  ELSE
    v_sort_order := p_sort_order;
  END IF;

  -- If setting as default, unset previous default
  IF p_is_default THEN
    UPDATE public.subscription_tiers SET is_default = false WHERE is_default = true;
  END IF;

  -- Create tier metadata
  INSERT INTO public.subscription_tiers (tier, display_name, display_name_ar, description, description_ar, icon, color, sort_order, is_default)
  VALUES (p_tier, p_display_name, p_display_name_ar, p_description, p_description_ar, p_icon, p_color, v_sort_order, p_is_default);

  -- Clone AI limits from source tier
  INSERT INTO public.subscription_ai_limits (
    subscription_tier,
    messages_per_day, messages_per_month, ai_tokens_per_month,
    messages_per_minute, messages_per_hour, cooldown_after_limit_seconds, contact_messages_per_day,
    primary_ai_provider, fallback_enabled, model_temperature, max_response_tokens, max_input_message_length,
    gemini_model, groq_model, openai_model, anthropic_model,
    embedding_model, embedding_provider, fallback_provider_order,
    base_system_prompt, system_prompt_language,
    max_history_messages, max_context_chars, max_messages_per_session,
    max_history_chars_per_message, recent_messages_to_keep, chars_per_token,
    max_relevant_older_messages, relevance_threshold,
    classification_temperature, summarization_temperature, analysis_temperature,
    classification_max_tokens, summarization_max_tokens, analysis_max_tokens,
    max_retries, initial_retry_delay_ms, key_cooldown_ms,
    enable_conversation_state, enable_multi_problem_detection, enable_problem_refinement,
    enable_entity_extraction, enable_intent_classification, enable_few_shot_learning,
    enable_smart_context, enable_duplicate_detection, enable_structured_output,
    enable_services, enable_conversation_summary, enable_customer_profile,
    enable_business_hours_context, enable_knowledge_base, enable_ticket_creation, enable_human_handoff,
    enable_category_context, enable_service_context, enable_district_context, enable_product_context,
    kb_match_count, kb_match_threshold,
    duplicate_check_hours_back, duplicate_similarity_threshold, duplicate_block_threshold, duplicate_block_hours,
    max_services_in_context, max_districts_in_context, max_product_categories_in_context,
    max_products_per_category_in_context, customer_profile_ticket_limit,
    services_cache_ttl_ms, districts_cache_ttl_ms, products_cache_ttl_ms, multi_problem_cache_ttl_ms,
    summary_max_chars, embedding_max_input_chars, multi_problem_confidence_threshold, min_messages_for_ticket_analysis,
    content_filter_level, auto_escalate_after_turns, escalate_on_negative_sentiment,
    allowed_channels, max_channels,
    summary_cache_ttl_ms, category_cache_ttl_ms, entity_cache_ttl_ms,
    state_cache_ttl_ms, profile_cache_ttl_ms, problem_cache_ttl_ms,
    intent_cache_ttl_ms, examples_cache_ttl_ms, business_hours_cache_ttl_ms
  )
  SELECT
    p_tier,
    messages_per_day, messages_per_month, ai_tokens_per_month,
    messages_per_minute, messages_per_hour, cooldown_after_limit_seconds, contact_messages_per_day,
    primary_ai_provider, fallback_enabled, model_temperature, max_response_tokens, max_input_message_length,
    gemini_model, groq_model, openai_model, anthropic_model,
    embedding_model, embedding_provider, fallback_provider_order,
    base_system_prompt, system_prompt_language,
    max_history_messages, max_context_chars, max_messages_per_session,
    max_history_chars_per_message, recent_messages_to_keep, chars_per_token,
    max_relevant_older_messages, relevance_threshold,
    classification_temperature, summarization_temperature, analysis_temperature,
    classification_max_tokens, summarization_max_tokens, analysis_max_tokens,
    max_retries, initial_retry_delay_ms, key_cooldown_ms,
    enable_conversation_state, enable_multi_problem_detection, enable_problem_refinement,
    enable_entity_extraction, enable_intent_classification, enable_few_shot_learning,
    enable_smart_context, enable_duplicate_detection, enable_structured_output,
    enable_services, enable_conversation_summary, enable_customer_profile,
    enable_business_hours_context, enable_knowledge_base, enable_ticket_creation, enable_human_handoff,
    enable_category_context, enable_service_context, enable_district_context, enable_product_context,
    kb_match_count, kb_match_threshold,
    duplicate_check_hours_back, duplicate_similarity_threshold, duplicate_block_threshold, duplicate_block_hours,
    max_services_in_context, max_districts_in_context, max_product_categories_in_context,
    max_products_per_category_in_context, customer_profile_ticket_limit,
    services_cache_ttl_ms, districts_cache_ttl_ms, products_cache_ttl_ms, multi_problem_cache_ttl_ms,
    summary_max_chars, embedding_max_input_chars, multi_problem_confidence_threshold, min_messages_for_ticket_analysis,
    content_filter_level, auto_escalate_after_turns, escalate_on_negative_sentiment,
    allowed_channels, max_channels,
    summary_cache_ttl_ms, category_cache_ttl_ms, entity_cache_ttl_ms,
    state_cache_ttl_ms, profile_cache_ttl_ms, problem_cache_ttl_ms,
    intent_cache_ttl_ms, examples_cache_ttl_ms, business_hours_cache_ttl_ms
  FROM public.subscription_ai_limits
  WHERE subscription_tier = p_clone_from;

  RETURN jsonb_build_object('success', true, 'tier', p_tier, 'clonedFrom', p_clone_from);
END;
$$;

COMMENT ON FUNCTION public.create_subscription_tier IS 'Create a new subscription tier by cloning AI limits from an existing tier';

-- Delete a subscription tier (block by default, allow with p_migrate_to)
CREATE OR REPLACE FUNCTION public.delete_subscription_tier(
  p_tier text,
  p_migrate_to text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_count integer;
  v_is_default boolean;
BEGIN
  -- Validate tier exists
  IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = p_tier) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found: ' || p_tier);
  END IF;

  -- Check if it's the default tier
  SELECT is_default INTO v_is_default FROM public.subscription_tiers WHERE tier = p_tier;
  IF v_is_default THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot delete the default tier. Set another tier as default first.');
  END IF;

  -- Count tenants on this tier
  SELECT COUNT(*) INTO v_tenant_count
  FROM public.tenants
  WHERE subscription_tier = p_tier AND status = 'active' AND deleted_at IS NULL;

  -- Block if tenants exist and no migration target
  IF v_tenant_count > 0 AND p_migrate_to IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Cannot delete tier with ' || v_tenant_count || ' active tenants. Specify p_migrate_to to migrate them.',
      'tenantCount', v_tenant_count
    );
  END IF;

  -- Validate migration target if specified
  IF p_migrate_to IS NOT NULL THEN
    IF p_migrate_to = p_tier THEN
      RETURN jsonb_build_object('success', false, 'error', 'Cannot migrate to the same tier');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = p_migrate_to) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Migration target tier not found: ' || p_migrate_to);
    END IF;

    -- Migrate tenants
    UPDATE public.tenants
    SET subscription_tier = p_migrate_to, updated_at = now()
    WHERE subscription_tier = p_tier;
  END IF;

  -- Delete AI limits row
  DELETE FROM public.subscription_ai_limits WHERE subscription_tier = p_tier;

  -- Delete tier metadata
  DELETE FROM public.subscription_tiers WHERE tier = p_tier;

  RETURN jsonb_build_object('success', true, 'deletedTier', p_tier, 'migratedTenants', v_tenant_count, 'migratedTo', p_migrate_to);
END;
$$;

COMMENT ON FUNCTION public.delete_subscription_tier IS 'Delete subscription tier — blocks if tenants exist unless p_migrate_to is specified';

-- Update tier metadata (display name, icon, color, sort_order — NOT AI limits)
CREATE OR REPLACE FUNCTION public.update_subscription_tier_metadata(
  p_tier text,
  p_settings jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = p_tier) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found: ' || p_tier);
  END IF;

  -- If setting as default, unset previous default
  IF (p_settings->>'isDefault')::boolean = true THEN
    UPDATE public.subscription_tiers SET is_default = false WHERE is_default = true AND tier != p_tier;
  END IF;

  UPDATE public.subscription_tiers
  SET
    display_name = COALESCE(p_settings->>'displayName', display_name),
    display_name_ar = COALESCE(p_settings->>'displayNameAr', display_name_ar),
    description = CASE WHEN p_settings ? 'description' THEN p_settings->>'description' ELSE description END,
    description_ar = CASE WHEN p_settings ? 'descriptionAr' THEN p_settings->>'descriptionAr' ELSE description_ar END,
    icon = COALESCE(p_settings->>'icon', icon),
    color = COALESCE(p_settings->>'color', color),
    sort_order = COALESCE((p_settings->>'sortOrder')::integer, sort_order),
    is_active = COALESCE((p_settings->>'isActive')::boolean, is_active),
    is_default = COALESCE((p_settings->>'isDefault')::boolean, is_default),
    updated_at = now()
  WHERE tier = p_tier;

  RETURN jsonb_build_object('success', true);
END;
$$;

COMMENT ON FUNCTION public.update_subscription_tier_metadata IS 'Update subscription tier display metadata (name, icon, color, sort order)';

-- 8e: Fix create_tenant — validate tier exists in subscription_tiers instead of hardcoded list
CREATE OR REPLACE FUNCTION public.create_tenant(
  tenant_name text,
  subdomain_input text,
  tenant_mode text DEFAULT 'single',
  subscription_tier_input text DEFAULT NULL
)
RETURNS TABLE(tenant_id uuid, schema_name text, success boolean, message text)
LANGUAGE plpgsql
AS $$
DECLARE
    new_tenant_id UUID;
    schema_name_generated TEXT;
    v_default_tier text;
    v_actual_tier text;
BEGIN
    -- Validate inputs
    IF tenant_name IS NULL OR LENGTH(tenant_name) < 2 THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Tenant name must be at least 2 characters'::TEXT;
        RETURN;
    END IF;
    
    IF subdomain_input IS NULL OR subdomain_input !~ '^[a-z0-9]+([a-z0-9\-]*[a-z0-9])?$' THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Invalid subdomain format'::TEXT;
        RETURN;
    END IF;

    -- Resolve tier: use provided tier, or fall back to the default tier
    IF subscription_tier_input IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.subscription_tiers WHERE tier = subscription_tier_input AND is_active = true) THEN
            RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, ('Invalid or inactive subscription tier: ' || subscription_tier_input)::TEXT;
            RETURN;
        END IF;
        v_actual_tier := subscription_tier_input;
    ELSE
        SELECT tier INTO v_default_tier FROM public.subscription_tiers WHERE is_default = true LIMIT 1;
        IF v_default_tier IS NULL THEN
            SELECT tier INTO v_default_tier FROM public.subscription_tiers WHERE is_active = true ORDER BY sort_order ASC LIMIT 1;
        END IF;
        IF v_default_tier IS NULL THEN
            RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'No active subscription tiers available'::TEXT;
            RETURN;
        END IF;
        v_actual_tier := v_default_tier;
    END IF;
    
    -- Check if subdomain already exists
    IF EXISTS (SELECT 1 FROM public.tenants WHERE subdomain = subdomain_input) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Subdomain already exists'::TEXT;
        RETURN;
    END IF;
    
    -- Generate schema name
    schema_name_generated := 'tenant_' || replace(subdomain_input, '-', '_');
    
    -- Check if schema already exists
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schemata.schema_name = schema_name_generated) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, 'Schema already exists'::TEXT;
        RETURN;
    END IF;
    
    BEGIN
        -- Create tenant record
        INSERT INTO public.tenants (name, subdomain, schema_name, mode, subscription_tier)
        VALUES (tenant_name, subdomain_input, schema_name_generated, tenant_mode, v_actual_tier)
        RETURNING id INTO new_tenant_id;
        
        -- Clone template schema
        PERFORM clone_schema('template', schema_name_generated);
        
        -- Add multi-tenant support if needed
        IF tenant_mode = 'multi' THEN
            PERFORM add_multi_tenant_support(schema_name_generated);
        END IF;
        
        -- Return success
        RETURN QUERY SELECT new_tenant_id, schema_name_generated, true, 'Tenant created successfully'::TEXT;
        
    EXCEPTION WHEN OTHERS THEN
        -- Rollback on error
        DELETE FROM public.tenants WHERE id = new_tenant_id;
        PERFORM drop_schema_cascade(schema_name_generated);
        
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, false, SQLERRM;
    END;
END;
$$;

COMMENT ON FUNCTION public.create_tenant IS 'Create a new tenant with dynamic tier validation from subscription_tiers table';

-- 8f: GRANTs for new functions and table
GRANT SELECT ON public.subscription_tiers TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_subscription_tier_list TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_subscription_tier TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_subscription_tier TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_subscription_tier_metadata TO authenticated;

-- ============================================================
-- ROLLBACK SCRIPT (keep commented for reference)
-- ============================================================
/*
-- Functions
DROP FUNCTION IF EXISTS public.increment_ai_usage;
DROP FUNCTION IF EXISTS public.upsert_tenant_ai_limits;
DROP FUNCTION IF EXISTS public.check_ai_quota;
DROP FUNCTION IF EXISTS public.get_tenant_ai_limits;
DROP FUNCTION IF EXISTS public.upsert_tenant_ai_channel_settings;
DROP FUNCTION IF EXISTS public.get_tenant_ai_settings;
DROP FUNCTION IF EXISTS public.get_ai_channel_settings;

-- Tables (in reverse order of dependencies)
DROP TABLE IF EXISTS public.tenant_ai_channel_settings;
DROP TABLE IF EXISTS public.ai_channel_defaults;
DROP TABLE IF EXISTS public.tenant_ai_limits;
DROP TABLE IF EXISTS public.subscription_ai_limits;
*/
