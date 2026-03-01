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
DROP TABLE IF EXISTS public.tenant_ai_channel_settings CASCADE;
DROP TABLE IF EXISTS public.ai_channel_defaults CASCADE;
DROP TABLE IF EXISTS public.tenant_ai_limits CASCADE;
DROP TABLE IF EXISTS public.tenant_ai_credentials CASCADE;
DROP TABLE IF EXISTS public.global_ai_provider_settings CASCADE;
DROP TABLE IF EXISTS public.subscription_ai_limits CASCADE;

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
  EXECUTE 'DROP FUNCTION IF EXISTS public.upsert_tenant_ai_limits(UUID, JSONB, UUID)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.increment_ai_usage(UUID, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN)';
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
  EXECUTE 'DROP FUNCTION IF EXISTS public.mark_credential_failed(UUID, INTEGER)';
  EXECUTE 'DROP FUNCTION IF EXISTS public.get_global_ai_providers()';
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Drop trigger function
DROP FUNCTION IF EXISTS public.update_updated_at_column() CASCADE;

-- ============================================================
-- STEP 1: Create Subscription AI Limits Table (Tier-Based Defaults)
-- ============================================================
-- These define AI limits based on subscription tier.
-- Each tier has different quotas, rate limits, and feature access.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.subscription_ai_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_tier text NOT NULL UNIQUE CHECK (subscription_tier IN ('free', 'basic', 'pro', 'enterprise')),
  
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
  enable_civil_services boolean NOT NULL DEFAULT false,
  enable_conversation_summary boolean NOT NULL DEFAULT true,
  enable_customer_profile boolean NOT NULL DEFAULT true,
  enable_business_hours_context boolean NOT NULL DEFAULT true,
  enable_knowledge_base boolean NOT NULL DEFAULT true,
  enable_ticket_creation boolean NOT NULL DEFAULT true,
  enable_human_handoff boolean NOT NULL DEFAULT true,
  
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
  provider text NOT NULL CHECK (provider IN ('gemini', 'groq', 'openai', 'anthropic', 'embedding')),
  
  -- Credential details (encrypted)
  api_key_encrypted text NOT NULL,  -- Encrypted with pgcrypto or vault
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

-- Insert default provider settings
INSERT INTO public.global_ai_provider_settings (
  provider, is_enabled, is_default_fallback, default_chat_model, default_embedding_model, available_models
) VALUES
  ('groq', true, true, 'llama-3.3-70b-versatile', NULL, 
   ARRAY['llama-3.3-70b-versatile', 'llama-3.1-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768']::text[]),
  ('gemini', true, false, 'gemini-2.0-flash', 'text-embedding-004',
   ARRAY['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro']::text[]),
  ('openai', true, false, 'gpt-4o-mini', 'text-embedding-3-small',
   ARRAY['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo']::text[]),
  ('anthropic', true, false, 'claude-3-haiku-20240307', NULL,
   ARRAY['claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307', 'claude-3-opus-20240229']::text[]),
  ('embedding', true, false, 'text-embedding-004', 'text-embedding-004',
   ARRAY['text-embedding-004', 'text-embedding-3-small', 'text-embedding-3-large']::text[])
ON CONFLICT (provider) DO UPDATE SET
  available_models = EXCLUDED.available_models,
  updated_at = now();

-- Insert tier defaults
INSERT INTO public.subscription_ai_limits (
  subscription_tier,
  -- Quotas
  messages_per_day, messages_per_month, ai_tokens_per_month,
  -- Rate limits
  messages_per_minute, messages_per_hour, cooldown_after_limit_seconds, contact_messages_per_day,
  -- Model settings
  primary_ai_provider, fallback_enabled, model_temperature, max_response_tokens, max_input_message_length,
  -- Context
  max_history_messages, max_context_chars, max_messages_per_session,
  -- Features
  enable_conversation_state, enable_multi_problem_detection, enable_problem_refinement,
  enable_entity_extraction, enable_intent_classification, enable_few_shot_learning,
  enable_smart_context, enable_duplicate_detection, enable_structured_output,
  enable_civil_services, enable_conversation_summary, enable_customer_profile,
  enable_business_hours_context, enable_knowledge_base, enable_ticket_creation, enable_human_handoff,
  -- Safety
  content_filter_level, auto_escalate_after_turns, escalate_on_negative_sentiment,
  -- Channels
  allowed_channels, max_channels
) VALUES
  -- FREE TIER: Limited, basic features only
  ('free',
   50, 1000, 100000,
   3, 30, 120, 20,
   'groq', false, 0.70, 512, 2000,
   10, 16000, 50,
   true, false, false,
   false, false, false,
   false, false, false,
   false, false, false,
   false, true, true, false,
   'strict', 5, true,
   ARRAY['web']::text[], 1),
   
  -- BASIC TIER: Standard features
  ('basic',
   200, 5000, 500000,
   5, 60, 60, 30,
   'groq', true, 0.70, 1024, 5000,
   20, 32000, 100,
   true, false, true,
   true, true, false,
   false, true, true,
   false, true, true,
   true, true, true, true,
   'standard', 10, false,
   ARRAY['web', 'whatsapp']::text[], 2),
   
  -- PRO TIER: Advanced features
  ('pro',
   500, 15000, 1500000,
   10, 120, 30, 50,
   'groq', true, 0.70, 2048, 5000,
   30, 48000, 200,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true, true,
   'standard', NULL, false,
   ARRAY['web', 'whatsapp', 'messenger', 'instagram', 'telegram']::text[], 5),
   
  -- ENTERPRISE TIER: Unlimited/maximum
  ('enterprise',
   NULL, NULL, NULL,  -- NULL = unlimited
   20, 300, 10, 100,
   'gemini', true, 0.70, 4096, 10000,
   50, 64000, 500,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true,
   true, true, true, true,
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
  allowed_channels = EXCLUDED.allowed_channels,
  max_channels = EXCLUDED.max_channels,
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
  enable_civil_services_override boolean,
  enable_conversation_summary_override boolean,
  enable_customer_profile_override boolean,
  enable_business_hours_context_override boolean,
  enable_knowledge_base_override boolean,
  enable_ticket_creation_override boolean,
  enable_human_handoff_override boolean,
  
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
AS $$
DECLARE
  v_result_id uuid;
BEGIN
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
AS $$
DECLARE
  v_subscription_tier text;
  v_tier_limits jsonb;
  v_tenant_overrides jsonb;
  v_tenant_usage jsonb;
  v_result jsonb;
  
  -- Temporary variables for chunked JSONB building
  v_tier_quotas jsonb;
  v_tier_models jsonb;
  v_tier_temps jsonb;
  v_tier_context jsonb;
  v_tier_cache jsonb;
  v_tier_features jsonb;
  v_tier_safety jsonb;
  
  v_override_quotas jsonb;
  v_override_models jsonb;
  v_override_temps jsonb;
  v_override_context jsonb;
  v_override_cache jsonb;
  v_override_features jsonb;
  v_override_safety jsonb;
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
      'enableCivilServices', sal.enable_civil_services,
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
    )
  INTO v_tier_quotas, v_tier_models, v_tier_temps, v_tier_context, v_tier_cache, v_tier_features, v_tier_safety
  FROM public.subscription_ai_limits sal
  WHERE sal.subscription_tier = v_subscription_tier;
  
  -- Merge tier chunks
  v_tier_limits := v_tier_quotas || v_tier_models || v_tier_temps || v_tier_context || v_tier_cache || v_tier_features || v_tier_safety;
  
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
      'enableCivilServices', COALESCE(tal.enable_civil_services_override, (v_tier_limits->>'enableCivilServices')::boolean),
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
  INTO v_override_quotas, v_override_models, v_override_temps, v_override_context, v_override_cache, v_override_features, v_override_safety, v_tenant_usage
  FROM public.tenant_ai_limits tal
  WHERE tal.tenant_id = p_tenant_id;
  
  -- Merge override chunks
  IF v_override_quotas IS NOT NULL THEN
    v_tenant_overrides := v_override_quotas || v_override_models || v_override_temps || v_override_context || v_override_cache || v_override_features || v_override_safety;
  END IF;
  
  -- Build result
  IF v_tenant_overrides IS NOT NULL THEN
    v_result := v_tier_limits || v_tenant_overrides || jsonb_build_object('usage', v_tenant_usage);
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
      )
    );
  END IF;
  
  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_tenant_ai_limits IS 'Get effective AI limits for a tenant (merges tier defaults with tenant overrides)';

-- Check if tenant can send AI message (quota and rate limit check)
CREATE OR REPLACE FUNCTION public.check_ai_quota(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_limits jsonb;
  v_can_send boolean := true;
  v_reason text;
  v_messages_today integer;
  v_messages_month integer;
  v_daily_limit integer;
  v_monthly_limit integer;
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
  
  -- Get usage
  v_messages_today := COALESCE((v_limits->'usage'->>'messagesToday')::integer, 0);
  v_messages_month := COALESCE((v_limits->'usage'->>'messagesThisMonth')::integer, 0);
  v_daily_limit := (v_limits->>'messagesPerDay')::integer;
  v_monthly_limit := (v_limits->>'messagesPerMonth')::integer;
  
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
  
  RETURN jsonb_build_object(
    'canSend', true,
    'dailyRemaining', CASE WHEN v_daily_limit IS NULL THEN NULL ELSE v_daily_limit - v_messages_today END,
    'monthlyRemaining', CASE WHEN v_monthly_limit IS NULL THEN NULL ELSE v_monthly_limit - v_messages_month END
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

-- Upsert tenant AI limits (for admin override)
CREATE OR REPLACE FUNCTION public.upsert_tenant_ai_limits(
  p_tenant_id uuid,
  p_settings jsonb,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_result_id uuid;
BEGIN
  INSERT INTO public.tenant_ai_limits (
    tenant_id,
    -- Quotas
    messages_per_day_override,
    messages_per_month_override,
    ai_tokens_per_month_override,
    -- Rate limits
    messages_per_minute_override,
    messages_per_hour_override,
    cooldown_after_limit_seconds_override,
    contact_messages_per_day_override,
    -- Model settings
    primary_ai_provider_override,
    fallback_enabled_override,
    model_temperature_override,
    max_response_tokens_override,
    max_input_message_length_override,
    -- Context & History
    max_history_messages_override,
    max_context_chars_override,
    max_messages_per_session_override,
    -- ALL Feature toggles
    enable_conversation_state_override,
    enable_multi_problem_detection_override,
    enable_problem_refinement_override,
    enable_entity_extraction_override,
    enable_intent_classification_override,
    enable_few_shot_learning_override,
    enable_smart_context_override,
    enable_duplicate_detection_override,
    enable_structured_output_override,
    enable_civil_services_override,
    enable_conversation_summary_override,
    enable_customer_profile_override,
    enable_business_hours_context_override,
    enable_knowledge_base_override,
    enable_ticket_creation_override,
    enable_human_handoff_override,
    -- Channels
    allowed_channels_override,
    max_channels_override,
    -- Safety
    content_filter_level_override,
    auto_escalate_after_turns_override,
    escalate_on_negative_sentiment_override,
    -- Status
    ai_enabled,
    suspended_until,
    suspension_reason,
    created_by,
    updated_by
  ) VALUES (
    p_tenant_id,
    -- Quotas
    (p_settings->>'messagesPerDay')::integer,
    (p_settings->>'messagesPerMonth')::integer,
    (p_settings->>'aiTokensPerMonth')::integer,
    -- Rate limits
    (p_settings->>'messagesPerMinute')::integer,
    (p_settings->>'messagesPerHour')::integer,
    (p_settings->>'cooldownAfterLimitSeconds')::integer,
    (p_settings->>'contactMessagesPerDay')::integer,
    -- Model settings
    p_settings->>'primaryAiProvider',
    (p_settings->>'fallbackEnabled')::boolean,
    (p_settings->>'modelTemperature')::numeric,
    (p_settings->>'maxResponseTokens')::integer,
    (p_settings->>'maxInputMessageLength')::integer,
    -- Context & History
    (p_settings->>'maxHistoryMessages')::integer,
    (p_settings->>'maxContextChars')::integer,
    (p_settings->>'maxMessagesPerSession')::integer,
    -- ALL Feature toggles
    (p_settings->>'enableConversationState')::boolean,
    (p_settings->>'enableMultiProblemDetection')::boolean,
    (p_settings->>'enableProblemRefinement')::boolean,
    (p_settings->>'enableEntityExtraction')::boolean,
    (p_settings->>'enableIntentClassification')::boolean,
    (p_settings->>'enableFewShotLearning')::boolean,
    (p_settings->>'enableSmartContext')::boolean,
    (p_settings->>'enableDuplicateDetection')::boolean,
    (p_settings->>'enableStructuredOutput')::boolean,
    (p_settings->>'enableCivilServices')::boolean,
    (p_settings->>'enableConversationSummary')::boolean,
    (p_settings->>'enableCustomerProfile')::boolean,
    (p_settings->>'enableBusinessHoursContext')::boolean,
    (p_settings->>'enableKnowledgeBase')::boolean,
    (p_settings->>'enableTicketCreation')::boolean,
    (p_settings->>'enableHumanHandoff')::boolean,
    -- Channels
    CASE WHEN p_settings->'allowedChannels' IS NOT NULL 
      THEN (SELECT array_agg(x) FROM jsonb_array_elements_text(p_settings->'allowedChannels') x)
      ELSE NULL END,
    (p_settings->>'maxChannels')::integer,
    -- Safety
    p_settings->>'contentFilterLevel',
    (p_settings->>'autoEscalateAfterTurns')::integer,
    (p_settings->>'escalateOnNegativeSentiment')::boolean,
    -- Status
    COALESCE((p_settings->>'aiEnabled')::boolean, true),
    (p_settings->>'suspendedUntil')::timestamptz,
    p_settings->>'suspensionReason',
    p_user_id,
    p_user_id
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    -- Quotas
    messages_per_day_override = EXCLUDED.messages_per_day_override,
    messages_per_month_override = EXCLUDED.messages_per_month_override,
    ai_tokens_per_month_override = EXCLUDED.ai_tokens_per_month_override,
    -- Rate limits
    messages_per_minute_override = EXCLUDED.messages_per_minute_override,
    messages_per_hour_override = EXCLUDED.messages_per_hour_override,
    cooldown_after_limit_seconds_override = EXCLUDED.cooldown_after_limit_seconds_override,
    contact_messages_per_day_override = EXCLUDED.contact_messages_per_day_override,
    -- Model settings
    primary_ai_provider_override = EXCLUDED.primary_ai_provider_override,
    fallback_enabled_override = EXCLUDED.fallback_enabled_override,
    model_temperature_override = EXCLUDED.model_temperature_override,
    max_response_tokens_override = EXCLUDED.max_response_tokens_override,
    max_input_message_length_override = EXCLUDED.max_input_message_length_override,
    -- Context & History
    max_history_messages_override = EXCLUDED.max_history_messages_override,
    max_context_chars_override = EXCLUDED.max_context_chars_override,
    max_messages_per_session_override = EXCLUDED.max_messages_per_session_override,
    -- ALL Feature toggles
    enable_conversation_state_override = EXCLUDED.enable_conversation_state_override,
    enable_multi_problem_detection_override = EXCLUDED.enable_multi_problem_detection_override,
    enable_problem_refinement_override = EXCLUDED.enable_problem_refinement_override,
    enable_entity_extraction_override = EXCLUDED.enable_entity_extraction_override,
    enable_intent_classification_override = EXCLUDED.enable_intent_classification_override,
    enable_few_shot_learning_override = EXCLUDED.enable_few_shot_learning_override,
    enable_smart_context_override = EXCLUDED.enable_smart_context_override,
    enable_duplicate_detection_override = EXCLUDED.enable_duplicate_detection_override,
    enable_structured_output_override = EXCLUDED.enable_structured_output_override,
    enable_civil_services_override = EXCLUDED.enable_civil_services_override,
    enable_conversation_summary_override = EXCLUDED.enable_conversation_summary_override,
    enable_customer_profile_override = EXCLUDED.enable_customer_profile_override,
    enable_business_hours_context_override = EXCLUDED.enable_business_hours_context_override,
    enable_knowledge_base_override = EXCLUDED.enable_knowledge_base_override,
    enable_ticket_creation_override = EXCLUDED.enable_ticket_creation_override,
    enable_human_handoff_override = EXCLUDED.enable_human_handoff_override,
    -- Channels
    allowed_channels_override = EXCLUDED.allowed_channels_override,
    max_channels_override = EXCLUDED.max_channels_override,
    -- Safety
    content_filter_level_override = EXCLUDED.content_filter_level_override,
    auto_escalate_after_turns_override = EXCLUDED.auto_escalate_after_turns_override,
    escalate_on_negative_sentiment_override = EXCLUDED.escalate_on_negative_sentiment_override,
    -- Status
    ai_enabled = EXCLUDED.ai_enabled,
    suspended_until = EXCLUDED.suspended_until,
    suspension_reason = EXCLUDED.suspension_reason,
    updated_by = p_user_id,
    updated_at = now()
  RETURNING id INTO v_result_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'id', v_result_id,
    'limits', public.get_tenant_ai_limits(p_tenant_id)
  );
END;
$$;

COMMENT ON FUNCTION public.upsert_tenant_ai_limits IS 'Create or update AI limits for a tenant';

-- ============================================================
-- STEP 5c: Global Admin RPC Functions
-- ============================================================

-- Get all subscription tiers
CREATE OR REPLACE FUNCTION public.get_subscription_tiers()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT jsonb_agg(
      jsonb_build_object(
        'tier', subscription_tier,
        'messages_per_day', messages_per_day,
        'messages_per_month', messages_per_month,
        'ai_tokens_per_month', ai_tokens_per_month,
        'messages_per_minute', messages_per_minute,
        'messages_per_hour', messages_per_hour,
        'cooldown_after_limit_seconds', cooldown_after_limit_seconds,
        'contact_messages_per_day', contact_messages_per_day,
        'primary_ai_provider', primary_ai_provider,
        'fallback_enabled', fallback_enabled,
        'model_temperature', model_temperature,
        'max_response_tokens', max_response_tokens,
        'max_input_message_length', max_input_message_length,
        'max_history_messages', max_history_messages,
        'max_context_chars', max_context_chars,
        'max_messages_per_session', max_messages_per_session,
        'max_history_chars_per_message', max_history_chars_per_message,
        'recent_messages_to_keep', recent_messages_to_keep,
        'chars_per_token', chars_per_token,
        -- Model names
        'gemini_model', gemini_model,
        'groq_model', groq_model,
        'openai_model', openai_model,
        'anthropic_model', anthropic_model,
        'embedding_model', embedding_model,
        'embedding_provider', embedding_provider,
        'fallback_provider_order', fallback_provider_order,
        -- System prompt
        'base_system_prompt', base_system_prompt,
        'system_prompt_language', system_prompt_language,
        -- Temperature settings
        'classification_temperature', classification_temperature,
        'summarization_temperature', summarization_temperature,
        'analysis_temperature', analysis_temperature,
        -- Token limits
        'classification_max_tokens', classification_max_tokens,
        'summarization_max_tokens', summarization_max_tokens,
        'analysis_max_tokens', analysis_max_tokens,
        -- Retry & Failover
        'max_retries', max_retries,
        'initial_retry_delay_ms', initial_retry_delay_ms,
        'key_cooldown_ms', key_cooldown_ms,
        -- Smart Context
        'max_relevant_older_messages', max_relevant_older_messages,
        'relevance_threshold', relevance_threshold,
        -- Cache TTLs
        'summary_cache_ttl_ms', summary_cache_ttl_ms,
        'category_cache_ttl_ms', category_cache_ttl_ms,
        'entity_cache_ttl_ms', entity_cache_ttl_ms,
        'state_cache_ttl_ms', state_cache_ttl_ms,
        'profile_cache_ttl_ms', profile_cache_ttl_ms,
        'problem_cache_ttl_ms', problem_cache_ttl_ms,
        'intent_cache_ttl_ms', intent_cache_ttl_ms,
        'examples_cache_ttl_ms', examples_cache_ttl_ms,
        'business_hours_cache_ttl_ms', business_hours_cache_ttl_ms,
        -- Features
        'enable_conversation_state', enable_conversation_state,
        'enable_multi_problem_detection', enable_multi_problem_detection,
        'enable_problem_refinement', enable_problem_refinement,
        'enable_entity_extraction', enable_entity_extraction,
        'enable_intent_classification', enable_intent_classification,
        'enable_few_shot_learning', enable_few_shot_learning,
        'enable_smart_context', enable_smart_context,
        'enable_duplicate_detection', enable_duplicate_detection,
        'enable_structured_output', enable_structured_output,
        'enable_civil_services', enable_civil_services,
        'enable_conversation_summary', enable_conversation_summary,
        'enable_customer_profile', enable_customer_profile,
        'enable_business_hours_context', enable_business_hours_context,
        'enable_knowledge_base', enable_knowledge_base,
        'enable_ticket_creation', enable_ticket_creation,
        'enable_human_handoff', enable_human_handoff,
        'allowed_channels', allowed_channels,
        'max_channels', max_channels,
        'content_filter_level', content_filter_level,
        'auto_escalate_after_turns', auto_escalate_after_turns,
        'escalate_on_negative_sentiment', escalate_on_negative_sentiment,
        'created_at', created_at,
        'updated_at', updated_at
      )
      ORDER BY 
        CASE subscription_tier 
          WHEN 'free' THEN 1 
          WHEN 'basic' THEN 2 
          WHEN 'pro' THEN 3 
          WHEN 'enterprise' THEN 4 
        END
    )
    FROM public.subscription_ai_limits
  );
END;
$$;

COMMENT ON FUNCTION public.get_subscription_tiers IS 'Get all subscription tier defaults';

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
  -- Validate tier
  IF p_tier NOT IN ('free', 'basic', 'pro', 'enterprise') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid tier');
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
    enable_civil_services = COALESCE((p_settings->>'enable_civil_services')::BOOLEAN, enable_civil_services),
    enable_conversation_summary = COALESCE((p_settings->>'enable_conversation_summary')::BOOLEAN, enable_conversation_summary),
    enable_customer_profile = COALESCE((p_settings->>'enable_customer_profile')::BOOLEAN, enable_customer_profile),
    enable_business_hours_context = COALESCE((p_settings->>'enable_business_hours_context')::BOOLEAN, enable_business_hours_context),
    enable_knowledge_base = COALESCE((p_settings->>'enable_knowledge_base')::BOOLEAN, enable_knowledge_base),
    enable_ticket_creation = COALESCE((p_settings->>'enable_ticket_creation')::BOOLEAN, enable_ticket_creation),
    enable_human_handoff = COALESCE((p_settings->>'enable_human_handoff')::BOOLEAN, enable_human_handoff),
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
AS $$
BEGIN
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
AS $$
DECLARE
  v_key_hint text;
  v_result_id uuid;
BEGIN
  -- Validate provider
  IF p_provider NOT IN ('gemini', 'groq', 'openai', 'anthropic', 'embedding') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid provider');
  END IF;
  
  -- Create key hint (last 4 chars)
  v_key_hint := '...' || RIGHT(p_api_key, 4);
  
  -- Insert or update credential
  -- Note: In production, encrypt p_api_key with pgcrypto or Vault
  INSERT INTO public.tenant_ai_credentials (
    tenant_id, provider, api_key_encrypted, api_key_hint, key_name,
    priority, allowed_models, daily_request_limit, hourly_request_limit,
    monthly_token_limit, created_by
  ) VALUES (
    p_tenant_id, p_provider, p_api_key, v_key_hint, p_key_name,
    p_priority, p_allowed_models, p_daily_limit, p_hourly_limit,
    p_monthly_token_limit, p_user_id
  )
  ON CONFLICT (tenant_id, provider, priority) DO UPDATE SET
    api_key_encrypted = EXCLUDED.api_key_encrypted,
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
AS $$
DECLARE
  v_remaining integer;
BEGIN
  DELETE FROM public.tenant_ai_credentials
  WHERE id = p_credential_id AND tenant_id = p_tenant_id;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Credential not found');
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
AS $$
BEGIN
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
CREATE OR REPLACE FUNCTION public.get_tenant_api_key(
  p_tenant_id uuid,
  p_provider text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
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
  
  -- Get next available key (round-robin by priority, skip cooled down)
  SELECT id, api_key_encrypted, priority
  INTO v_credential
  FROM public.tenant_ai_credentials
  WHERE tenant_id = p_tenant_id
    AND provider = p_provider
    AND is_active = true
    AND (cooldown_until IS NULL OR cooldown_until < now())
    AND (daily_request_limit IS NULL OR requests_today < daily_request_limit)
    AND (hourly_request_limit IS NULL OR requests_this_hour < hourly_request_limit)
  ORDER BY priority, last_used_at NULLS FIRST
  LIMIT 1;
  
  IF v_credential IS NULL THEN
    RETURN jsonb_build_object('useGlobalKeys', true, 'reason', 'No available tenant keys');
  END IF;
  
  -- Update last used
  UPDATE public.tenant_ai_credentials
  SET last_used_at = now(), requests_today = requests_today + 1, requests_this_hour = requests_this_hour + 1
  WHERE id = v_credential.id;
  
  RETURN jsonb_build_object(
    'useGlobalKeys', false,
    'apiKey', v_credential.api_key_encrypted,
    'credentialId', v_credential.id
  );
END;
$$;

COMMENT ON FUNCTION public.get_tenant_api_key IS 'Get available API key for tenant (for Edge Functions)';

-- Mark credential as failed (for Edge Functions)
CREATE OR REPLACE FUNCTION public.mark_credential_failed(
  p_credential_id uuid,
  p_cooldown_ms integer DEFAULT 300000
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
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

-- Get global AI provider settings
CREATE OR REPLACE FUNCTION public.get_global_ai_providers()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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

-- ============================================================
-- STEP 7: Grant permissions
-- ============================================================

-- Tables
GRANT SELECT ON public.subscription_ai_limits TO authenticated;
GRANT SELECT ON public.tenant_ai_limits TO authenticated;
GRANT SELECT ON public.ai_channel_defaults TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_ai_channel_settings TO authenticated;

-- System admins can manage tenant limits
GRANT SELECT, INSERT, UPDATE ON public.tenant_ai_limits TO authenticated;

-- Functions
GRANT EXECUTE ON FUNCTION public.get_ai_channel_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_tenant_ai_channel_settings TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_limits TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_ai_quota TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_usage TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_tenant_ai_limits TO authenticated;

-- Global admin functions (subscription tiers and channel defaults)
GRANT EXECUTE ON FUNCTION public.get_subscription_tiers TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_subscription_tier TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_channel_defaults TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_channel_default TO authenticated;

-- Credential management functions
GRANT EXECUTE ON FUNCTION public.get_tenant_ai_credentials TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_tenant_ai_credential TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_api_key TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_credential_failed TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_ai_providers TO authenticated;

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
-- Tables Created:
--   1. subscription_ai_limits - Tier-based AI limits (free, basic, pro, enterprise)
--   2. tenant_ai_limits - Per-tenant overrides and usage tracking
--   3. ai_channel_defaults - Default AI behavior per channel type
--   4. tenant_ai_channel_settings - Per-tenant, per-channel customization
--
-- Functions Created:
--   - get_tenant_ai_limits(tenant_id) - Get merged limits (tier + tenant)
--   - check_ai_quota(tenant_id) - Check if tenant can send messages
--   - increment_ai_usage(...) - Track message/token usage
--   - upsert_tenant_ai_limits(...) - Update tenant limits
--   - get_ai_channel_settings(tenant_id, channel) - Get channel settings
--   - get_tenant_ai_settings(tenant_id) - Get all channel settings
--   - upsert_tenant_ai_channel_settings(...) - Update channel settings
--
-- Hierarchy:
--   subscription_ai_limits (tier defaults)
--     └── tenant_ai_limits (tenant overrides)
--           └── ai_channel_defaults (channel defaults)
--                 └── tenant_ai_channel_settings (channel overrides)
-- ============================================================

-- ============================================================
-- ROLLBACK SCRIPT (keep commented for reference)
-- ============================================================
/*
-- Functions
DROP FUNCTION IF EXISTS public.upsert_tenant_ai_limits;
DROP FUNCTION IF EXISTS public.increment_ai_usage;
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
