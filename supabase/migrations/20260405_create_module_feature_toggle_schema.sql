-- =====================================================
-- MODULE & FEATURE TOGGLE SYSTEM — Schema Migration
-- =====================================================
-- Version: 2.0.0
-- Date: 2026-04-05
-- Design Doc: Doc/Feature_Integration_Guides/11_MODULE_FEATURE_TOGGLE_DESIGN_v2.md
--
-- Creates 6 tables in public schema:
--   1. public.modules                    — Module registry
--   2. public.tenant_modules             — Per-tenant module activation
--   3. public.platform_features          — Cross-module feature registry
--   4. public.tenant_platform_features   — Per-tenant platform feature overrides
--   5. public.module_audit_log           — Change history
--   6. public.module_usage_stats         — Module usage analytics
--
-- Also creates:
--   - Triggers: updated_at, code immutability, circular dep detection,
--               feature key validation, intra-module dep validation,
--               audit logging (modules + platform features)
--   - Check functions: is_module_active, is_feature_enabled, is_platform_feature_enabled
--   - Helper: normalize_default_features (converts rich defaults to simple booleans)
--   - RPCs: activate_module, deactivate_module, activate_modules_batch,
--           update_module_features, update_module_settings,
--           get_tenant_modules, set_platform_feature, get_tenant_platform_features,
--           reset_module_features, upgrade_module_data, track_module_usage
--   - Note: seed_module_data is defined in 20260406_seed_module_feature_toggle_data.sql
--
-- IMPORTANT: Run BEFORE 20260406_seed_module_feature_toggle_data.sql
-- =====================================================

-- =====================================================
-- 1. TABLES
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 1.1 public.modules — Module Registry
-- ─────────────────────────────────────────────────────
-- Defines all available modules in the platform.
-- System-managed, not tenant-editable.

CREATE TABLE IF NOT EXISTS public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,                -- 'ticketing', 'landing_pages', 'ai_chat', etc.
  name_ar text NOT NULL,
  name_en text NOT NULL,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  icon text DEFAULT 'package',              -- Lucide icon name for admin UI
  version text DEFAULT '1.0.0',

  -- Module metadata
  category text DEFAULT 'addon'
    CHECK (category IN ('foundation', 'core', 'addon')),
    -- foundation: identity/org layer (contacts) — cannot be deactivated
    -- core: essential capabilities (ticketing, notifications, business_settings) — active by default, CAN be deactivated
    -- addon: optional modules (landing_pages, ai_chat, media, integrations, ecommerce, broadcasts)

  -- Dependencies (other module codes this module requires)
  depends_on text[] DEFAULT '{}',           -- e.g., POS depends_on ['inventory']

  -- Schema tables this module owns (for documentation/admin UI)
  owned_tables text[] DEFAULT '{}',         -- e.g., ['landing_page_sections', 'media_files', ...]

  -- Default features (feature flags with defaults, supports dot-notation for nesting)
  -- Simple format: { "publishing": true, "custom_domain": false }
  -- Rich format with intra-module dependencies:
  --   { "conversations": { "default": true },
  --     "rag": { "default": true, "requires": ["conversations"] } }
  -- Both formats are supported; simple booleans are normalized to { "default": <bool> } at read time
  default_features jsonb DEFAULT '{}',

  -- Current seed data version (for upgrade_module_data path)
  data_version text DEFAULT '1.0.0',

  -- Module-specific settings schema (defines what settings the module needs)
  -- JSON Schema (draft-07) defining the shape of tenant_modules.settings
  -- Validated in the API layer via ajv before writing to tenant_modules.settings
  settings_schema jsonb DEFAULT '{}',

  -- Display
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,           -- globally available or deprecated
  is_beta boolean DEFAULT false,

  -- Expiry grace period (hours after expires_at before truly blocking access)
  grace_period_hours integer DEFAULT 24,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Note: modules.code UNIQUE constraint already creates an implicit B-tree index; no separate idx needed.
CREATE INDEX IF NOT EXISTS idx_modules_active ON public.modules(is_active) WHERE is_active = true;


-- ─────────────────────────────────────────────────────
-- 1.2 public.tenant_modules — Per-Tenant Module Activation
-- ─────────────────────────────────────────────────────
-- Controls which modules are active for each tenant. This is the core toggle.

CREATE TABLE IF NOT EXISTS public.tenant_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE RESTRICT,
  module_code text NOT NULL,                -- denormalized for fast lookups

  -- Activation
  is_active boolean DEFAULT false,
  activated_at timestamptz,
  deactivated_at timestamptz,
  activated_by uuid,                        -- system_admin who enabled it

  -- Feature flags (overrides module.default_features per tenant)
  features jsonb DEFAULT '{}',
    -- e.g., { "publishing": true, "custom_domain": false, "versioning": true }
    -- NULL/missing key = use module default
    -- Supports dot-notation: { "channels_config.whatsapp": false }

  -- Module-specific settings (per-tenant config)
  -- Validated against modules.settings_schema via ajv in the API layer
  -- Reserved key: "_data_version" tracks seed data version for upgrade path
  settings jsonb DEFAULT '{}',
    -- e.g., for landing_pages: { "_data_version": "1.0.0", "default_theme": "modern", "max_sections": 20, ... }

  -- Expiry (time-based access control)
  expires_at timestamptz,

  -- Metadata
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),

  UNIQUE (tenant_id, module_code)
);

CREATE INDEX IF NOT EXISTS idx_tm_tenant ON public.tenant_modules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tm_module ON public.tenant_modules(module_code);
CREATE INDEX IF NOT EXISTS idx_tm_active ON public.tenant_modules(tenant_id, module_code) WHERE is_active = true;


-- ─────────────────────────────────────────────────────
-- 1.3 public.platform_features — Cross-Module Feature Registry
-- ─────────────────────────────────────────────────────
-- Features that span multiple modules (e.g., sms_notifications applies to both ticketing and contacts).

CREATE TABLE IF NOT EXISTS public.platform_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,              -- 'multi_currency', 'barcode_scanning'
  name_ar text NOT NULL,
  name_en text NOT NULL,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  icon text DEFAULT 'toggle-right',       -- Lucide icon

  -- Which modules this feature affects
  applies_to text[] DEFAULT '{}',         -- ['ticketing', 'contacts']
  -- Empty array = applies globally to all modules

  default_value boolean DEFAULT false,

  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);


-- ─────────────────────────────────────────────────────
-- 1.4 public.tenant_platform_features — Per-Tenant Platform Feature Overrides
-- ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.tenant_platform_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  feature_code text NOT NULL REFERENCES public.platform_features(code) ON DELETE RESTRICT,
  is_enabled boolean DEFAULT false,
  enabled_at timestamptz,
  enabled_by uuid,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),

  UNIQUE (tenant_id, feature_code)
);

CREATE INDEX IF NOT EXISTS idx_tpf_tenant ON public.tenant_platform_features(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tpf_active ON public.tenant_platform_features(tenant_id, feature_code)
  WHERE is_enabled = true;


-- ─────────────────────────────────────────────────────
-- 1.5 public.module_audit_log — Change History
-- ─────────────────────────────────────────────────────
-- Tracks all module activation, deactivation, feature changes, settings changes,
-- and platform feature changes for compliance and debugging.

CREATE TABLE IF NOT EXISTS public.module_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  module_code text NOT NULL,                -- module code or '__platform__' for platform feature changes
  action text NOT NULL CHECK (action IN (
    'activate', 'deactivate', 'feature_change', 'settings_change',
    'platform_feature_change'
  )),
  performed_by uuid,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mal_tenant ON public.module_audit_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_mal_created ON public.module_audit_log(created_at);


-- ─────────────────────────────────────────────────────
-- 1.6 public.module_usage_stats — Module Usage Analytics
-- ─────────────────────────────────────────────────────
-- Tracks daily aggregated usage of modules and features per tenant.
-- Populated by the API layer via track_module_usage() RPC.

CREATE TABLE IF NOT EXISTS public.module_usage_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  module_code text NOT NULL,
  feature_key text,                          -- NULL = module-level hit, non-NULL = specific feature
  stat_date date NOT NULL DEFAULT CURRENT_DATE,

  -- Counters (aggregated daily)
  api_hits integer DEFAULT 0,                -- number of API requests
  unique_users integer DEFAULT 0,            -- distinct users who accessed
  error_count integer DEFAULT 0,             -- 4xx/5xx responses

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),

  -- NULLS NOT DISTINCT ensures ON CONFLICT works when feature_key IS NULL (module-level hits)
  UNIQUE NULLS NOT DISTINCT (tenant_id, module_code, feature_key, stat_date)
);

CREATE INDEX IF NOT EXISTS idx_mus_tenant_date ON public.module_usage_stats(tenant_id, stat_date);
CREATE INDEX IF NOT EXISTS idx_mus_module ON public.module_usage_stats(module_code, stat_date);


-- =====================================================
-- 2. TRIGGERS & CONSTRAINTS
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 2.1 updated_at Auto-Update
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_modules_updated_at ON public.modules;
CREATE TRIGGER trg_modules_updated_at
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_modules_updated_at ON public.tenant_modules;
CREATE TRIGGER trg_tenant_modules_updated_at
  BEFORE UPDATE ON public.tenant_modules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_platform_features_updated_at ON public.platform_features;
CREATE TRIGGER trg_platform_features_updated_at
  BEFORE UPDATE ON public.platform_features
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_platform_features_updated_at ON public.tenant_platform_features;
CREATE TRIGGER trg_tenant_platform_features_updated_at
  BEFORE UPDATE ON public.tenant_platform_features
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_module_usage_stats_updated_at ON public.module_usage_stats;
CREATE TRIGGER trg_module_usage_stats_updated_at
  BEFORE UPDATE ON public.module_usage_stats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ─────────────────────────────────────────────────────
-- 2.2 modules.code Immutability
-- ─────────────────────────────────────────────────────
-- tenant_modules.module_code is denormalized from modules.code.
-- Prevent code changes to avoid orphaning rows.

CREATE OR REPLACE FUNCTION public.prevent_module_code_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.code IS DISTINCT FROM NEW.code THEN
    RAISE EXCEPTION 'modules.code is immutable. Create a new module instead.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_modules_immutable_code ON public.modules;
CREATE TRIGGER trg_modules_immutable_code
  BEFORE UPDATE ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.prevent_module_code_change();


-- ─────────────────────────────────────────────────────
-- 2.3 Circular Dependency Detection
-- ─────────────────────────────────────────────────────
-- Validates the dependency graph is a DAG on every insert/update of depends_on.

CREATE OR REPLACE FUNCTION public.validate_module_dependencies()
RETURNS TRIGGER AS $$
DECLARE
  v_cycle text[];
BEGIN
  WITH RECURSIVE dep_chain AS (
    SELECT NEW.code AS root, unnest(NEW.depends_on) AS dep, ARRAY[NEW.code] AS path
    UNION ALL
    SELECT dc.root, unnest(m.depends_on), dc.path || m.code
    FROM dep_chain dc
    JOIN public.modules m ON m.code = dc.dep
    WHERE NOT m.code = ANY(dc.path)
  )
  SELECT path INTO v_cycle FROM dep_chain WHERE dep = root LIMIT 1;

  IF v_cycle IS NOT NULL THEN
    RAISE EXCEPTION 'Circular module dependency detected: %', array_to_string(v_cycle, ' → ') || ' → ' || NEW.code;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_modules_no_circular_deps ON public.modules;
CREATE TRIGGER trg_modules_no_circular_deps
  BEFORE INSERT OR UPDATE OF depends_on ON public.modules
  FOR EACH ROW EXECUTE FUNCTION public.validate_module_dependencies();


-- ─────────────────────────────────────────────────────
-- 2.4 Feature Key Validation (Typo Protection)
-- ─────────────────────────────────────────────────────
-- Rejects unknown feature keys and orphan child keys when writing to tenant_modules.features.

CREATE OR REPLACE FUNCTION public.validate_feature_keys()
RETURNS TRIGGER AS $$
DECLARE
  v_valid_keys text[];
  v_invalid_keys text[];
BEGIN
  SELECT array_agg(k) INTO v_valid_keys
  FROM jsonb_object_keys(
    (SELECT default_features FROM public.modules WHERE id = NEW.module_id)
  ) AS k;

  SELECT array_agg(k) INTO v_invalid_keys
  FROM jsonb_object_keys(NEW.features) AS k
  WHERE k != ALL(COALESCE(v_valid_keys, '{}'));

  IF array_length(v_invalid_keys, 1) > 0 THEN
    RAISE EXCEPTION 'Invalid feature keys for module %: %. Valid keys: %',
      NEW.module_code, array_to_string(v_invalid_keys, ', '), array_to_string(v_valid_keys, ', ');
  END IF;

  -- Validate no orphan children (child key without a parent key in default_features)
  PERFORM 1
  FROM jsonb_object_keys(NEW.features) AS k
  WHERE k LIKE '%.%'
    AND split_part(k, '.', 1) != ALL(COALESCE(v_valid_keys, '{}'));

  IF FOUND THEN
    RAISE EXCEPTION 'Feature key has no parent defined in module defaults: check dot-notation keys';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_feature_keys ON public.tenant_modules;
CREATE TRIGGER trg_validate_feature_keys
  BEFORE INSERT OR UPDATE OF features ON public.tenant_modules
  FOR EACH ROW EXECUTE FUNCTION public.validate_feature_keys();


-- ─────────────────────────────────────────────────────
-- 2.5 Intra-Module Feature Dependency Validation
-- ─────────────────────────────────────────────────────
-- Enforces `requires` declarations in default_features.
-- When a feature is enabled, all its required features must also be enabled.

CREATE OR REPLACE FUNCTION public.validate_feature_dependencies()
RETURNS TRIGGER AS $$
DECLARE
  v_defaults jsonb;
  v_key text;
  v_req text;
  v_reqs text[];
  v_missing text[];
BEGIN
  SELECT default_features INTO v_defaults
  FROM public.modules WHERE id = NEW.module_id;

  IF v_defaults IS NULL THEN RETURN NEW; END IF;

  -- For each enabled feature, check its requires list
  FOR v_key IN SELECT jsonb_object_keys(NEW.features) LOOP
    -- Guard: feature values must be boolean
    IF jsonb_typeof(NEW.features->v_key) != 'boolean' THEN
      RAISE EXCEPTION 'Feature "%" must be a boolean, got: %', v_key, jsonb_typeof(NEW.features->v_key);
    END IF;
    IF (NEW.features->>v_key)::boolean THEN
      -- Extract requires array from rich format: { "rag": { "default": true, "requires": ["conversations"] } }
      IF jsonb_typeof(v_defaults->v_key) = 'object' AND v_defaults->v_key ? 'requires' THEN
        SELECT array_agg(r::text) INTO v_reqs
        FROM jsonb_array_elements_text(v_defaults->v_key->'requires') AS r;

        v_missing := '{}';
        IF v_reqs IS NOT NULL THEN
          FOREACH v_req IN ARRAY v_reqs LOOP
            -- Check if required feature is enabled (tenant override → module default → false)
            IF NOT COALESCE(
              (NEW.features->>v_req)::boolean,
              CASE
                WHEN jsonb_typeof(v_defaults->v_req) = 'object' THEN (v_defaults->v_req->>'default')::boolean
                ELSE (v_defaults->>v_req)::boolean
              END,
              false
            ) THEN
              v_missing := array_append(v_missing, v_req);
            END IF;
          END LOOP;
        END IF;

        IF array_length(v_missing, 1) > 0 THEN
          RAISE EXCEPTION 'Feature "%" requires features: %. Enable them first.',
            v_key, array_to_string(v_missing, ', ');
        END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_feature_deps ON public.tenant_modules;
CREATE TRIGGER trg_validate_feature_deps
  BEFORE INSERT OR UPDATE OF features ON public.tenant_modules
  FOR EACH ROW EXECUTE FUNCTION public.validate_feature_dependencies();


-- ─────────────────────────────────────────────────────
-- 2.6 Audit Log Trigger — tenant_modules
-- ─────────────────────────────────────────────────────
-- Automatically logs all changes to tenant_modules.

CREATE OR REPLACE FUNCTION public.log_module_change()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, new_value)
    VALUES (NEW.tenant_id, NEW.module_code, 'activate', NEW.activated_by,
            jsonb_build_object('is_active', NEW.is_active, 'features', NEW.features));
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
      INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, old_value, new_value)
      VALUES (NEW.tenant_id, NEW.module_code,
              CASE WHEN NEW.is_active THEN 'activate' ELSE 'deactivate' END,
              NEW.activated_by,
              jsonb_build_object('is_active', OLD.is_active),
              jsonb_build_object('is_active', NEW.is_active));
    END IF;
    IF OLD.features IS DISTINCT FROM NEW.features THEN
      INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, old_value, new_value)
      VALUES (NEW.tenant_id, NEW.module_code, 'feature_change', NEW.activated_by, OLD.features, NEW.features);
    END IF;
    IF OLD.settings IS DISTINCT FROM NEW.settings THEN
      INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, old_value, new_value)
      VALUES (NEW.tenant_id, NEW.module_code, 'settings_change', NEW.activated_by, OLD.settings, NEW.settings);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tenant_modules_audit ON public.tenant_modules;
CREATE TRIGGER trg_tenant_modules_audit
  AFTER INSERT OR UPDATE ON public.tenant_modules
  FOR EACH ROW EXECUTE FUNCTION public.log_module_change();


-- ─────────────────────────────────────────────────────
-- 2.7 Audit Log Trigger — tenant_platform_features
-- ─────────────────────────────────────────────────────
-- Logs platform feature changes using module_code = '__platform__'.

CREATE OR REPLACE FUNCTION public.log_platform_feature_change()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, new_value)
    VALUES (NEW.tenant_id, '__platform__', 'platform_feature_change', NEW.enabled_by,
            jsonb_build_object('feature_code', NEW.feature_code, 'is_enabled', NEW.is_enabled));
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_enabled IS DISTINCT FROM NEW.is_enabled THEN
      INSERT INTO public.module_audit_log (tenant_id, module_code, action, performed_by, old_value, new_value)
      VALUES (NEW.tenant_id, '__platform__', 'platform_feature_change', NEW.enabled_by,
              jsonb_build_object('feature_code', NEW.feature_code, 'is_enabled', OLD.is_enabled),
              jsonb_build_object('feature_code', NEW.feature_code, 'is_enabled', NEW.is_enabled));
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tenant_platform_features_audit ON public.tenant_platform_features;
CREATE TRIGGER trg_tenant_platform_features_audit
  AFTER INSERT OR UPDATE ON public.tenant_platform_features
  FOR EACH ROW EXECUTE FUNCTION public.log_platform_feature_change();


-- =====================================================
-- 3. CHECK FUNCTIONS
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 3.1 Module Active Check
-- ─────────────────────────────────────────────────────
-- Used in provisioning scripts, admin panel queries, and database-level RPCs.
-- NOT for RLS policies (see §11.1).

CREATE OR REPLACE FUNCTION public.is_module_active(
  p_tenant_id uuid, p_module_code text
) RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_modules tm
    JOIN public.modules m ON m.code = tm.module_code
    WHERE tm.tenant_id = p_tenant_id
      AND tm.module_code = p_module_code
      AND tm.is_active = true
      AND m.is_active = true              -- globally deprecated modules are inactive for all tenants
      AND (tm.expires_at IS NULL
           OR tm.expires_at + (COALESCE(m.grace_period_hours, 24) * interval '1 hour') > now())
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 3.2 Module Feature Check (with dot-notation parent gating + intra-module deps)
-- ─────────────────────────────────────────────────────
-- Resolves feature value: tenant override → module default → false.
-- For nested features (channels_config.whatsapp), the parent must also be enabled.
-- For features with `requires` declarations, all required features must also be enabled.

CREATE OR REPLACE FUNCTION public.is_feature_enabled(
  p_tenant_id uuid, p_module_code text, p_feature_key text
) RETURNS boolean AS $$
DECLARE
  v_tenant_features jsonb;
  v_module_defaults jsonb;
  v_value boolean;
  v_parent_key text;
  v_parent_enabled boolean;
  v_feature_def jsonb;
  v_req text;
  v_req_enabled boolean;
BEGIN
  -- Load tenant features + module defaults in a single query
  SELECT tm.features, m.default_features
  INTO v_tenant_features, v_module_defaults
  FROM public.tenant_modules tm
  JOIN public.modules m ON m.code = tm.module_code
  WHERE tm.tenant_id = p_tenant_id
    AND tm.module_code = p_module_code
    AND tm.is_active = true
    AND m.is_active = true              -- globally deprecated modules are inactive for all tenants
    AND (tm.expires_at IS NULL
         OR tm.expires_at + (COALESCE(m.grace_period_hours, 24) * interval '1 hour') > now());

  IF NOT FOUND THEN RETURN false; END IF;

  -- Resolve feature value: tenant override → module default → false
  -- Supports both simple format ("key": true) and rich format ("key": { "default": true, ... })
  v_value := COALESCE(
    (v_tenant_features->>p_feature_key)::boolean,
    CASE
      WHEN jsonb_typeof(v_module_defaults->p_feature_key) = 'object'
        THEN (v_module_defaults->p_feature_key->>'default')::boolean
      ELSE (v_module_defaults->>p_feature_key)::boolean
    END,
    false
  );

  IF NOT v_value THEN RETURN false; END IF;

  -- If this is a child feature (contains '.'), check that parent is also enabled
  IF p_feature_key LIKE '%.%' THEN
    v_parent_key := split_part(p_feature_key, '.', 1);
    v_parent_enabled := COALESCE(
      (v_tenant_features->>v_parent_key)::boolean,
      CASE
        WHEN jsonb_typeof(v_module_defaults->v_parent_key) = 'object'
          THEN (v_module_defaults->v_parent_key->>'default')::boolean
        ELSE (v_module_defaults->>v_parent_key)::boolean
      END,
      false
    );
    IF NOT v_parent_enabled THEN RETURN false; END IF;
  END IF;

  -- Check intra-module feature dependencies (rich format with "requires")
  v_feature_def := v_module_defaults->p_feature_key;
  IF jsonb_typeof(v_feature_def) = 'object' AND v_feature_def ? 'requires' THEN
    FOR v_req IN SELECT jsonb_array_elements_text(v_feature_def->'requires') LOOP
      v_req_enabled := COALESCE(
        (v_tenant_features->>v_req)::boolean,
        CASE
          WHEN jsonb_typeof(v_module_defaults->v_req) = 'object'
            THEN (v_module_defaults->v_req->>'default')::boolean
          ELSE (v_module_defaults->>v_req)::boolean
        END,
        false
      );
      IF NOT v_req_enabled THEN RETURN false; END IF;
    END LOOP;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 3.3 Platform Feature Check
-- ─────────────────────────────────────────────────────
-- For cross-module features that span multiple modules.

CREATE OR REPLACE FUNCTION public.is_platform_feature_enabled(
  p_tenant_id uuid, p_feature_code text
) RETURNS boolean AS $$
DECLARE
  v_tenant_value boolean;
  v_default_value boolean;
BEGIN
  -- Check tenant override first
  SELECT is_enabled INTO v_tenant_value
  FROM public.tenant_platform_features
  WHERE tenant_id = p_tenant_id AND feature_code = p_feature_code;

  IF FOUND THEN RETURN v_tenant_value; END IF;

  -- Fall back to platform default
  SELECT default_value INTO v_default_value
  FROM public.platform_features
  WHERE code = p_feature_code AND is_active = true;

  RETURN COALESCE(v_default_value, false);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;


-- =====================================================
-- 3.5 Helper: Normalize Rich Default Features to Simple Booleans
-- =====================================================
-- modules.default_features can contain both simple format ("key": true)
-- and rich format ("key": { "default": true, "requires": ["other"] }).
-- tenant_modules.features must only contain simple booleans.
-- This function extracts the boolean value from both formats.

CREATE OR REPLACE FUNCTION public.normalize_default_features(p_defaults jsonb)
RETURNS jsonb AS $$
  SELECT COALESCE(
    jsonb_object_agg(
      k,
      CASE
        WHEN jsonb_typeof(p_defaults->k) = 'object'
          THEN to_jsonb(COALESCE((p_defaults->k->>'default')::boolean, false))
        ELSE p_defaults->k
      END
    ),
    '{}'::jsonb
  )
  FROM jsonb_object_keys(p_defaults) AS k;
$$ LANGUAGE sql IMMUTABLE;


-- =====================================================
-- 4. MODULE ACTIVATION / DEACTIVATION RPCs
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 4.1 activate_module (with advisory lock + dependency validation)
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.activate_module(
  p_tenant_id uuid, p_module_code text, p_activated_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_module RECORD;
  v_dep text;
  v_missing_deps text[] := '{}';
  v_lock_key bigint;
BEGIN
  -- Advisory lock on tenant_id to serialize module operations per tenant
  v_lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(64)::bigint;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Get module definition
  SELECT * INTO v_module FROM public.modules WHERE code = p_module_code AND is_active = true;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Module not found: ' || p_module_code);
  END IF;

  -- Check dependencies
  IF array_length(v_module.depends_on, 1) > 0 THEN
    FOREACH v_dep IN ARRAY v_module.depends_on LOOP
      IF NOT public.is_module_active(p_tenant_id, v_dep) THEN
        v_missing_deps := array_append(v_missing_deps, v_dep);
      END IF;
    END LOOP;

    IF array_length(v_missing_deps, 1) > 0 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Missing dependencies',
        'missing_modules', to_jsonb(v_missing_deps));
    END IF;
  END IF;

  -- Activate (upsert)
  -- Normalize rich defaults to simple booleans for tenant_modules.features
  -- (rich format objects like {"default":true,"requires":[...]} → simple true/false)
  INSERT INTO public.tenant_modules (tenant_id, module_id, module_code, is_active, activated_at, activated_by, features)
  VALUES (p_tenant_id, v_module.id, p_module_code, true, now(), p_activated_by,
          public.normalize_default_features(v_module.default_features))
  ON CONFLICT (tenant_id, module_code) DO UPDATE SET
    is_active = true,
    activated_at = now(),
    activated_by = p_activated_by,
    deactivated_at = NULL,
    -- Merge: new module defaults (base) + existing tenant overrides (win)
    -- This ensures new features added since last activation get their defaults
    features = public.normalize_default_features(v_module.default_features)
               || COALESCE(tenant_modules.features, '{}'::jsonb);

  -- Seed module-specific default data for this tenant
  -- (seed_module_data is defined in 20260406_seed_module_feature_toggle_data.sql)
  BEGIN
    PERFORM public.seed_module_data(p_tenant_id, p_module_code);
  EXCEPTION WHEN undefined_function THEN
    -- seed_module_data not yet deployed — skip silently
    NULL;
  END;

  RETURN jsonb_build_object('success', true, 'module', p_module_code, 'tenant', p_tenant_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.2 deactivate_module (with core protection + cascade option)
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.deactivate_module(
  p_tenant_id uuid, p_module_code text, p_cascade boolean DEFAULT false
) RETURNS jsonb AS $$
DECLARE
  v_dependents text[];
  v_dep text;
  v_result jsonb;
  v_lock_key bigint;
BEGIN
  -- Advisory lock
  v_lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(64)::bigint;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Foundation module guard: foundation modules cannot be deactivated
  IF EXISTS (SELECT 1 FROM public.modules WHERE code = p_module_code AND category = 'foundation') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot deactivate foundation module: ' || p_module_code);
  END IF;

  -- Check if other active modules depend on this one
  SELECT array_agg(tm.module_code) INTO v_dependents
  FROM public.tenant_modules tm
  JOIN public.modules m ON m.code = tm.module_code
  WHERE tm.tenant_id = p_tenant_id AND tm.is_active = true
    AND p_module_code = ANY(m.depends_on);

  IF array_length(v_dependents, 1) > 0 THEN
    IF NOT p_cascade THEN
      RETURN jsonb_build_object('success', false, 'error', 'Cannot deactivate: other modules depend on it',
        'dependent_modules', to_jsonb(v_dependents),
        'hint', 'Pass cascade=true to deactivate dependents as well');
    END IF;

    -- Cascade: deactivate dependents first (recursive)
    FOREACH v_dep IN ARRAY v_dependents LOOP
      v_result := public.deactivate_module(p_tenant_id, v_dep, true);
      IF NOT (v_result->>'success')::boolean THEN
        RETURN v_result;
      END IF;
    END LOOP;
  END IF;

  UPDATE public.tenant_modules SET
    is_active = false,
    deactivated_at = now()
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  RETURN jsonb_build_object('success', true, 'module', p_module_code,
    'cascaded', COALESCE(to_jsonb(v_dependents), '[]'::jsonb));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.3 activate_modules_batch (for tenant provisioning)
-- ─────────────────────────────────────────────────────
-- Activates multiple modules in a single transaction with one advisory lock,
-- sorted by dependency order.

CREATE OR REPLACE FUNCTION public.activate_modules_batch(
  p_tenant_id uuid, p_module_codes text[], p_activated_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_code text;
  v_result jsonb;
  v_results jsonb := '[]'::jsonb;
  v_lock_key bigint;
BEGIN
  -- Single advisory lock for the whole batch
  v_lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(64)::bigint;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Sort by dependency order (modules with no deps first)
  FOR v_code IN
    SELECT m.code FROM public.modules m
    WHERE m.code = ANY(p_module_codes) AND m.is_active = true
    ORDER BY array_length(m.depends_on, 1) NULLS FIRST, m.sort_order
  LOOP
    v_result := public.activate_module(p_tenant_id, v_code, p_activated_by);
    v_results := v_results || jsonb_build_array(v_result);

    IF NOT (v_result->>'success')::boolean THEN
      RETURN jsonb_build_object('success', false, 'error', 'Batch activation failed at: ' || v_code,
        'results', v_results);
    END IF;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'activated', v_results);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.4 update_module_features (toggle feature flags for a tenant)
-- ─────────────────────────────────────────────────────
-- Updates individual feature flags. Validates keys against module defaults,
-- respects dot-notation parent rules, and enforces intra-module feature dependencies.

CREATE OR REPLACE FUNCTION public.update_module_features(
  p_tenant_id uuid, p_module_code text, p_features jsonb, p_updated_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_current_features jsonb;
  v_merged_features jsonb;
  v_module_defaults jsonb;
  v_key text;
  v_parent_key text;
  v_dep_key text;
  v_dep_def jsonb;
  v_auto_disabled text[] := '{}';
  v_lock_key bigint;
BEGIN
  -- Advisory lock to prevent concurrent feature updates for the same tenant
  v_lock_key := ('x' || left(replace(p_tenant_id::text, '-', ''), 15))::bit(64)::bigint;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Verify module is active for this tenant
  IF NOT public.is_module_active(p_tenant_id, p_module_code) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Module not active: ' || p_module_code);
  END IF;

  -- Get current tenant features + module defaults
  SELECT tm.features, m.default_features
  INTO v_current_features, v_module_defaults
  FROM public.tenant_modules tm
  JOIN public.modules m ON m.code = tm.module_code
  WHERE tm.tenant_id = p_tenant_id AND tm.module_code = p_module_code;

  -- Merge: existing features + incoming changes (incoming wins)
  v_merged_features := COALESCE(v_current_features, '{}'::jsonb) || p_features;

  -- Validate all incoming feature values are booleans
  FOR v_key IN SELECT jsonb_object_keys(p_features) LOOP
    IF jsonb_typeof(p_features->v_key) != 'boolean' THEN
      RETURN jsonb_build_object('success', false, 'error',
        format('Feature "%s" must be a boolean, got: %s', v_key, jsonb_typeof(p_features->v_key)));
    END IF;
  END LOOP;

  -- Auto-disable children when a parent is being set to false (dot-notation)
  FOR v_key IN SELECT jsonb_object_keys(p_features) LOOP
    IF NOT (p_features->>v_key)::boolean THEN
      -- If this key is a parent, set all children to false too
      FOR v_parent_key IN SELECT k FROM jsonb_object_keys(v_merged_features) AS k WHERE k LIKE v_key || '.%' LOOP
        v_merged_features := v_merged_features || jsonb_build_object(v_parent_key, false);
      END LOOP;

      -- Auto-disable features that require this feature (intra-module deps)
      IF v_module_defaults IS NOT NULL THEN
        FOR v_dep_key IN SELECT jsonb_object_keys(v_module_defaults) LOOP
          v_dep_def := v_module_defaults->v_dep_key;
          IF jsonb_typeof(v_dep_def) = 'object'
             AND v_dep_def ? 'requires'
             AND v_key IN (SELECT jsonb_array_elements_text(v_dep_def->'requires'))
          THEN
            v_merged_features := v_merged_features || jsonb_build_object(v_dep_key, false);
            v_auto_disabled := array_append(v_auto_disabled, v_dep_key);
          END IF;
        END LOOP;
      END IF;
    END IF;
  END LOOP;

  -- Update (trigger validates keys + feature deps)
  UPDATE public.tenant_modules SET
    features = v_merged_features,
    activated_by = COALESCE(p_updated_by, activated_by)
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  RETURN jsonb_build_object(
    'success', true, 'module', p_module_code,
    'features', v_merged_features,
    'auto_disabled', to_jsonb(v_auto_disabled)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.5 update_module_settings (update per-tenant module config)
-- ─────────────────────────────────────────────────────
-- Settings schema validation is performed in the API layer (ajv) before calling this RPC.

CREATE OR REPLACE FUNCTION public.update_module_settings(
  p_tenant_id uuid, p_module_code text, p_settings jsonb, p_updated_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_current_settings jsonb;
  v_merged_settings jsonb;
BEGIN
  -- Verify module is active
  IF NOT public.is_module_active(p_tenant_id, p_module_code) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Module not active: ' || p_module_code);
  END IF;

  -- Reject writes to reserved keys
  IF p_settings ? '_data_version' THEN
    RETURN jsonb_build_object('success', false, 'error', '_data_version is a reserved key managed by seed_module_data/upgrade_module_data');
  END IF;

  -- Get current settings
  SELECT settings INTO v_current_settings
  FROM public.tenant_modules
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  -- Merge: existing + incoming (incoming wins, supports partial updates)
  v_merged_settings := COALESCE(v_current_settings, '{}'::jsonb) || p_settings;

  UPDATE public.tenant_modules SET
    settings = v_merged_settings,
    activated_by = COALESCE(p_updated_by, activated_by)
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  RETURN jsonb_build_object('success', true, 'module', p_module_code, 'settings', v_merged_settings);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.6 get_tenant_modules (list modules with merged features)
-- ─────────────────────────────────────────────────────
-- Returns all modules for a tenant with resolved features.

CREATE OR REPLACE FUNCTION public.get_tenant_modules(
  p_tenant_id uuid, p_active_only boolean DEFAULT true
) RETURNS jsonb AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_agg(
    jsonb_build_object(
      'code', m.code,
      'name_ar', m.name_ar,
      'name_en', m.name_en,
      'icon', m.icon,
      'category', m.category,
      'is_active', COALESCE(tm.is_active, false),
      'activated_at', tm.activated_at,
      'deactivated_at', tm.deactivated_at,
      'expires_at', tm.expires_at,
      'depends_on', m.depends_on,
      -- Merged features: normalized module defaults + tenant overrides (tenant wins)
      'features', public.normalize_default_features(COALESCE(m.default_features, '{}'::jsonb)) || COALESCE(tm.features, '{}'::jsonb),
      'settings', COALESCE(tm.settings, '{}'::jsonb),
      'default_features', m.default_features
    ) ORDER BY m.sort_order
  ) INTO v_result
  FROM public.modules m
  LEFT JOIN public.tenant_modules tm
    ON tm.module_code = m.code AND tm.tenant_id = p_tenant_id
  WHERE m.is_active = true
    AND (NOT p_active_only OR COALESCE(tm.is_active, false) = true);

  RETURN jsonb_build_object('success', true, 'data', COALESCE(v_result, '[]'::jsonb));
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.7 set_platform_feature (enable/disable platform feature for tenant)
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_platform_feature(
  p_tenant_id uuid, p_feature_code text, p_enabled boolean, p_enabled_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_feature RECORD;
BEGIN
  -- Verify feature exists and is active
  SELECT * INTO v_feature FROM public.platform_features
  WHERE code = p_feature_code AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Platform feature not found: ' || p_feature_code);
  END IF;

  INSERT INTO public.tenant_platform_features (tenant_id, feature_code, is_enabled, enabled_at, enabled_by)
  VALUES (
    p_tenant_id, p_feature_code, p_enabled,
    CASE WHEN p_enabled THEN now() ELSE NULL END,
    p_enabled_by
  )
  ON CONFLICT (tenant_id, feature_code) DO UPDATE SET
    is_enabled = p_enabled,
    enabled_at = CASE WHEN p_enabled THEN now() ELSE tenant_platform_features.enabled_at END,
    enabled_by = COALESCE(p_enabled_by, tenant_platform_features.enabled_by);

  RETURN jsonb_build_object('success', true, 'feature', p_feature_code, 'enabled', p_enabled);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.8 get_tenant_platform_features (list resolved platform features)
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_tenant_platform_features(
  p_tenant_id uuid
) RETURNS jsonb AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_agg(
    jsonb_build_object(
      'code', pf.code,
      'name_ar', pf.name_ar,
      'name_en', pf.name_en,
      'icon', pf.icon,
      'applies_to', pf.applies_to,
      'default_value', pf.default_value,
      -- Resolved value: tenant override → platform default
      'is_enabled', COALESCE(tpf.is_enabled, pf.default_value),
      'has_override', tpf.id IS NOT NULL,
      'enabled_at', tpf.enabled_at,
      'enabled_by', tpf.enabled_by
    ) ORDER BY pf.sort_order
  ) INTO v_result
  FROM public.platform_features pf
  LEFT JOIN public.tenant_platform_features tpf
    ON tpf.feature_code = pf.code AND tpf.tenant_id = p_tenant_id
  WHERE pf.is_active = true;

  RETURN jsonb_build_object('success', true, 'data', COALESCE(v_result, '[]'::jsonb));
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.9 reset_module_features (reset tenant overrides to module defaults)
-- ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.reset_module_features(
  p_tenant_id uuid, p_module_code text, p_reset_by uuid DEFAULT NULL
) RETURNS jsonb AS $$
DECLARE
  v_old_features jsonb;
  v_default_features jsonb;
BEGIN
  -- Verify module is active
  IF NOT public.is_module_active(p_tenant_id, p_module_code) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Module not active: ' || p_module_code);
  END IF;

  -- Get current overrides (for audit log) and module defaults
  SELECT tm.features, m.default_features
  INTO v_old_features, v_default_features
  FROM public.tenant_modules tm
  JOIN public.modules m ON m.code = tm.module_code
  WHERE tm.tenant_id = p_tenant_id AND tm.module_code = p_module_code;

  -- Reset to module defaults (normalized to simple booleans)
  UPDATE public.tenant_modules SET
    features = public.normalize_default_features(v_default_features),
    activated_by = COALESCE(p_reset_by, activated_by)
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  RETURN jsonb_build_object(
    'success', true, 'module', p_module_code,
    'previous_features', v_old_features,
    'reset_to', public.normalize_default_features(v_default_features)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.10 upgrade_module_data (seed data upgrade path)
-- ─────────────────────────────────────────────────────
-- Upgrades module-specific seed data for existing tenants when data_version evolves.

CREATE OR REPLACE FUNCTION public.upgrade_module_data(
  p_tenant_id uuid, p_module_code text
) RETURNS jsonb AS $$
DECLARE
  v_schema text;
  v_current_version text;
  v_module_version text;
BEGIN
  -- Get tenant schema and current data version
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  SELECT COALESCE(tm.settings->>'_data_version', '0.0.0'), m.data_version
  INTO v_current_version, v_module_version
  FROM public.tenant_modules tm
  JOIN public.modules m ON m.code = tm.module_code
  WHERE tm.tenant_id = p_tenant_id AND tm.module_code = p_module_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Module not found for tenant');
  END IF;

  -- Already up to date
  IF v_current_version >= v_module_version THEN
    RETURN jsonb_build_object('success', true, 'status', 'already_current',
      'version', v_current_version);
  END IF;

  -- Apply version-specific upgrades (add WHEN blocks as modules evolve)
  CASE p_module_code
    WHEN 'landing_pages' THEN
      -- Example: v1.0.0 → v1.1.0: add default 'about' section
      IF v_current_version < '1.1.0' THEN
        EXECUTE format('INSERT INTO %I.landing_page_sections (section_type, sort_order, is_active)
          VALUES (''about'', 2, true)
          ON CONFLICT DO NOTHING', v_schema);
      END IF;

    WHEN 'media' THEN
      -- Example: v1.0.0 → v1.1.0: add 'Uploads' default folder
      IF v_current_version < '1.1.0' THEN
        EXECUTE format('INSERT INTO %I.media_folders (name_ar, name_en, is_default)
          VALUES (''التحميلات'', ''Uploads'', false)
          ON CONFLICT DO NOTHING', v_schema);
      END IF;

    ELSE NULL;
  END CASE;

  -- Stamp new version
  UPDATE public.tenant_modules
  SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('_data_version', v_module_version)
  WHERE tenant_id = p_tenant_id AND module_code = p_module_code;

  RETURN jsonb_build_object('success', true, 'status', 'upgraded',
    'from_version', v_current_version, 'to_version', v_module_version);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ─────────────────────────────────────────────────────
-- 4.11 track_module_usage (usage analytics upsert)
-- ─────────────────────────────────────────────────────
-- Upserts a usage stat row for the current day.
-- Called from API middleware after successful module-gated requests.

CREATE OR REPLACE FUNCTION public.track_module_usage(
  p_tenant_id uuid, p_module_code text, p_feature_key text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL, p_is_error boolean DEFAULT false
) RETURNS void AS $$
BEGIN
  INSERT INTO public.module_usage_stats (tenant_id, module_code, feature_key, stat_date, api_hits, unique_users, error_count)
  VALUES (
    p_tenant_id, p_module_code, p_feature_key, CURRENT_DATE,
    1,
    CASE WHEN p_user_id IS NOT NULL THEN 1 ELSE 0 END,
    CASE WHEN p_is_error THEN 1 ELSE 0 END
  )
  ON CONFLICT (tenant_id, module_code, feature_key, stat_date) DO UPDATE SET
    api_hits = module_usage_stats.api_hits + 1,
    error_count = module_usage_stats.error_count + CASE WHEN p_is_error THEN 1 ELSE 0 END,
    updated_at = now();

  -- unique_users is approximate — exact counting would require a separate user set
  -- For precise unique user counts, use a scheduled job that queries audit logs
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- =====================================================
-- 5. ROW LEVEL SECURITY (Defense in Depth)
-- =====================================================
-- All access goes through SECURITY DEFINER RPCs (bypass RLS) or service_role key.
-- Enabling RLS with no permissive policies blocks direct Supabase client access.
-- This prevents any authenticated user from directly querying/modifying tables.

ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_platform_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_usage_stats ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 6. GRANT PERMISSIONS
-- =====================================================
-- service_role bypasses RLS and has full access by default.
-- authenticated role gets SELECT on registry tables + EXECUTE on read RPCs.
-- All write operations go through SECURITY DEFINER RPCs (called via service_role admin client).

-- Tables: authenticated gets read access (used by SECURITY DEFINER RPCs)
GRANT SELECT ON public.modules TO authenticated, service_role;
GRANT SELECT ON public.platform_features TO authenticated, service_role;
GRANT SELECT ON public.tenant_modules TO authenticated, service_role;
GRANT SELECT ON public.tenant_platform_features TO authenticated, service_role;
GRANT SELECT ON public.module_audit_log TO service_role;
GRANT SELECT ON public.module_usage_stats TO service_role;

-- Write access: service_role only (RPCs use SECURITY DEFINER which runs as owner)
GRANT INSERT, UPDATE, DELETE ON public.tenant_modules TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.tenant_platform_features TO service_role;
GRANT INSERT ON public.module_audit_log TO service_role;
GRANT INSERT, UPDATE ON public.module_usage_stats TO service_role;
GRANT INSERT, UPDATE ON public.modules TO service_role;
GRANT INSERT, UPDATE ON public.platform_features TO service_role;

-- RPCs: grant execute to authenticated (read-only checks + usage tracking)
GRANT EXECUTE ON FUNCTION public.is_module_active(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_feature_enabled(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_platform_feature_enabled(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tenant_modules(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tenant_platform_features(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_module_usage(uuid, text, text, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.normalize_default_features(jsonb) TO authenticated, service_role;

-- Admin-only RPCs: service_role only (called via createSupabaseAdminClient)
GRANT EXECUTE ON FUNCTION public.activate_module(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.deactivate_module(uuid, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_modules_batch(uuid, text[], uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_module_features(uuid, text, jsonb, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_module_settings(uuid, text, jsonb, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_platform_feature(uuid, text, boolean, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_module_features(uuid, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.upgrade_module_data(uuid, text) TO service_role;


-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Next steps:
--   1. Run 20260406_seed_module_feature_toggle_data.sql to populate module registry + seed function
--   2. Run the permissions migration (§5.9.8) for modules.* permission keys
--   3. Activate modules for existing tenants via activate_modules_batch()
-- =====================================================
