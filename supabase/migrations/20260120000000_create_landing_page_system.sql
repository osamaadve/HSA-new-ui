-- Migration: Create Landing Page System
-- Created: 2026-01-18
-- Description: Creates tables, RLS policies, and RPC functions for tenant landing page customization

-- ============================================================================
-- TABLES
-- ============================================================================

-- Table: landing_page_configs
-- Main configuration table for tenant landing pages (1 config per tenant)
CREATE TABLE public.landing_page_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  
  -- Branding
  logo_url TEXT,
  logo_position VARCHAR(20) DEFAULT 'header' 
    CHECK (logo_position IN ('header', 'hero', 'footer', 'none')),
  
  -- Color System (hex codes)
  color_primary VARCHAR(7) DEFAULT '#3B82F6' 
    CHECK (color_primary ~ '^#[0-9A-Fa-f]{6}$'),
  color_secondary VARCHAR(7) DEFAULT '#1E40AF'
    CHECK (color_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  color_accent VARCHAR(7) DEFAULT '#F59E0B'
    CHECK (color_accent ~ '^#[0-9A-Fa-f]{6}$'),
  color_background VARCHAR(7) DEFAULT '#FFFFFF'
    CHECK (color_background ~ '^#[0-9A-Fa-f]{6}$'),
  
  -- Typography
  font_family VARCHAR(100) DEFAULT 'Inter',
  
  -- SEO
  page_title VARCHAR(200),
  meta_description TEXT,
  meta_keywords TEXT[],
  
  -- CTA Configuration
  cta_enabled BOOLEAN DEFAULT TRUE,
  cta_text VARCHAR(100) DEFAULT 'ابدأ الآن',
  cta_url TEXT,
  cta_style VARCHAR(20) DEFAULT 'primary' 
    CHECK (cta_style IN ('primary', 'secondary', 'outline', 'ghost')),
  cta_size VARCHAR(20) DEFAULT 'default' 
    CHECK (cta_size IN ('sm', 'default', 'lg')),
  
  -- Status
  status VARCHAR(20) DEFAULT 'draft' 
    CHECK (status IN ('draft', 'published')),
  published_at TIMESTAMPTZ,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT unique_tenant_landing_page UNIQUE (tenant_id)
);

-- Table: landing_page_sections
-- Section-based content structure for landing pages
CREATE TABLE public.landing_page_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID NOT NULL REFERENCES public.landing_page_configs(id) ON DELETE CASCADE,
  
  -- Section Identity
  section_type VARCHAR(50) NOT NULL CHECK (section_type IN (
    'hero', 'features', 'services', 'about', 'statistics', 
    'testimonials', 'faq', 'contact', 'custom'
  )),
  section_key VARCHAR(100) NOT NULL,
  
  -- Display Control
  is_visible BOOLEAN DEFAULT TRUE,
  display_order INTEGER NOT NULL,
  
  -- Content (flexible JSONB)
  content JSONB NOT NULL DEFAULT '{}',
  
  -- Styling (optional overrides)
  style_overrides JSONB DEFAULT '{}',
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT unique_section_key_per_config UNIQUE (config_id, section_key),
  CONSTRAINT positive_display_order CHECK (display_order > 0)
);

-- Table: landing_page_assets
-- Asset tracking and metadata for uploaded media
CREATE TABLE public.landing_page_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  config_id UUID REFERENCES public.landing_page_configs(id) ON DELETE SET NULL,
  
  -- Asset Details
  asset_type VARCHAR(50) NOT NULL CHECK (asset_type IN (
    'logo', 'hero_image', 'section_image', 'icon', 'background'
  )),
  file_name VARCHAR(255) NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 5242880), -- 5MB max
  mime_type VARCHAR(100) NOT NULL CHECK (mime_type IN (
    'image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'
  )),
  
  -- Usage Tracking
  usage_context VARCHAR(100),
  
  -- Timestamps
  uploaded_at TIMESTAMPTZ DEFAULT NOW(),
  uploaded_by UUID,
  
  -- Constraints
  CONSTRAINT unique_file_path UNIQUE (file_path)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- landing_page_configs indexes
CREATE INDEX idx_landing_page_configs_tenant ON public.landing_page_configs(tenant_id);
CREATE INDEX idx_landing_page_configs_status ON public.landing_page_configs(status) 
  WHERE status = 'published';

-- landing_page_sections indexes
CREATE INDEX idx_sections_config_order ON public.landing_page_sections(config_id, display_order);
CREATE INDEX idx_sections_visible ON public.landing_page_sections(config_id, is_visible) 
  WHERE is_visible = TRUE;

-- landing_page_assets indexes
CREATE INDEX idx_assets_tenant ON public.landing_page_assets(tenant_id);
CREATE INDEX idx_assets_config ON public.landing_page_assets(config_id);
CREATE INDEX idx_assets_type ON public.landing_page_assets(asset_type);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.landing_page_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_page_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_page_assets ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES: landing_page_configs
-- ============================================================================

-- System admins: full access to all configs
CREATE POLICY "system_admins_full_access_configs"
ON public.landing_page_configs FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
    AND status = 'active'
  )
);

-- Tenant users: read access to their tenant's config
CREATE POLICY "tenant_users_read_configs"
ON public.landing_page_configs FOR SELECT
TO authenticated
USING (
  tenant_id IN (
    SELECT tenant_id FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND is_active = true
  )
);

-- ============================================================================
-- RLS POLICIES: landing_page_sections
-- ============================================================================

-- System admins: full access to sections
CREATE POLICY "system_admins_full_access_sections"
ON public.landing_page_sections FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  )
);

-- Tenant users: read sections for their configs
CREATE POLICY "tenant_users_read_sections"
ON public.landing_page_sections FOR SELECT
TO authenticated
USING (
  config_id IN (
    SELECT id FROM public.landing_page_configs
    WHERE tenant_id IN (
      SELECT tenant_id FROM public.user_tenant_mapping
      WHERE user_id = auth.uid()
      AND is_active = true
    )
  )
);

-- ============================================================================
-- RLS POLICIES: landing_page_assets
-- ============================================================================

-- System admins: full access to assets
CREATE POLICY "system_admins_full_access_assets"
ON public.landing_page_assets FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  )
);

-- Tenant users: manage their tenant's assets
CREATE POLICY "tenant_users_manage_assets"
ON public.landing_page_assets FOR ALL
TO authenticated
USING (
  tenant_id IN (
    SELECT tenant_id FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND is_active = true
  )
);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger function: Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_landing_page_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to landing_page_configs
CREATE TRIGGER landing_page_configs_updated_at
BEFORE UPDATE ON public.landing_page_configs
FOR EACH ROW
EXECUTE FUNCTION public.update_landing_page_updated_at();

-- Apply trigger to landing_page_sections
CREATE TRIGGER landing_page_sections_updated_at
BEFORE UPDATE ON public.landing_page_sections
FOR EACH ROW
EXECUTE FUNCTION public.update_landing_page_updated_at();

-- ============================================================================
-- RPC FUNCTIONS
-- ============================================================================

-- RPC: get_landing_page_config
-- Fetches complete landing page configuration for a tenant (admin use)
CREATE OR REPLACE FUNCTION public.get_landing_page_config(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_config JSONB;
  v_sections JSONB;
BEGIN
  -- Authorization: Check if user has access
  IF NOT EXISTS (
    SELECT 1 FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND tenant_id = p_tenant_id
    AND is_active = true
  ) AND NOT EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Unauthorized access to tenant configuration';
  END IF;

  -- Get main config
  SELECT row_to_json(lpc)::JSONB INTO v_config
  FROM public.landing_page_configs lpc
  WHERE lpc.tenant_id = p_tenant_id;

  IF v_config IS NULL THEN
    RETURN jsonb_build_object(
      'config', NULL,
      'sections', '[]'::JSONB
    );
  END IF;

  -- Get sections ordered by display_order
  SELECT COALESCE(
    jsonb_agg(row_to_json(lps)::JSONB ORDER BY lps.display_order),
    '[]'::JSONB
  ) INTO v_sections
  FROM public.landing_page_sections lps
  WHERE lps.config_id = (v_config->>'id')::UUID;

  -- Return combined result
  RETURN jsonb_build_object(
    'config', v_config,
    'sections', v_sections
  );
END;
$$;

-- RPC: get_published_landing_page
-- Fetches published landing page for public display
CREATE OR REPLACE FUNCTION public.get_published_landing_page(p_tenant_subdomain TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
DECLARE
  v_tenant_id UUID;
  v_config JSONB;
  v_sections JSONB;
BEGIN
  -- Resolve tenant from subdomain
  SELECT id INTO v_tenant_id
  FROM public.tenants
  WHERE subdomain = p_tenant_subdomain 
  AND status = 'active';

  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant not found or inactive';
  END IF;

  -- Get published config only
  SELECT row_to_json(lpc)::JSONB INTO v_config
  FROM public.landing_page_configs lpc
  WHERE lpc.tenant_id = v_tenant_id
  AND lpc.status = 'published';

  IF v_config IS NULL THEN
    RETURN NULL;
  END IF;

  -- Get visible sections only, ordered
  SELECT COALESCE(
    jsonb_agg(row_to_json(lps)::JSONB ORDER BY lps.display_order),
    '[]'::JSONB
  ) INTO v_sections
  FROM public.landing_page_sections lps
  WHERE lps.config_id = (v_config->>'id')::UUID
  AND lps.is_visible = TRUE;

  RETURN jsonb_build_object(
    'config', v_config,
    'sections', v_sections
  );
END;
$$;

-- RPC: publish_landing_page
-- Publishes a landing page (draft → published)
CREATE OR REPLACE FUNCTION public.publish_landing_page(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Authorization
  IF NOT EXISTS (
    SELECT 1 FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND tenant_id = p_tenant_id
    AND is_active = true
    AND role IN ('system_admin', 'support_manager')
  ) AND NOT EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Only admins can publish landing pages';
  END IF;

  -- Update status to published
  UPDATE public.landing_page_configs
  SET 
    status = 'published',
    published_at = NOW(),
    updated_at = NOW()
  WHERE tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No landing page configuration found for this tenant';
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Landing page published successfully',
    'published_at', NOW()
  );
END;
$$;

-- RPC: reset_landing_page_to_default
-- Resets landing page to default template
CREATE OR REPLACE FUNCTION public.reset_landing_page_to_default(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_config_id UUID;
  v_existing_config_id UUID;
BEGIN
  -- Authorization
  IF NOT EXISTS (
    SELECT 1 FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND tenant_id = p_tenant_id
    AND is_active = true
  ) AND NOT EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Check if config exists
  SELECT id INTO v_existing_config_id
  FROM public.landing_page_configs
  WHERE tenant_id = p_tenant_id;

  -- Delete existing config (CASCADE deletes sections)
  IF v_existing_config_id IS NOT NULL THEN
    DELETE FROM public.landing_page_configs
    WHERE id = v_existing_config_id;
  END IF;

  -- Create default config
  INSERT INTO public.landing_page_configs (
    tenant_id, color_primary, color_secondary, 
    color_accent, color_background, 
    cta_text, status
  ) VALUES (
    p_tenant_id, '#3B82F6', '#1E40AF', 
    '#F59E0B', '#FFFFFF',
    'ابدأ الآن', 'draft'
  ) RETURNING id INTO v_config_id;

  -- Insert default sections
  INSERT INTO public.landing_page_sections (
    config_id, section_type, section_key, 
    display_order, is_visible, content
  ) VALUES
    (v_config_id, 'hero', 'hero_main', 1, TRUE, 
     '{"heading": "مرحباً بك", "subheading": "نقدم لك أفضل الخدمات"}'::JSONB),
    (v_config_id, 'features', 'features_main', 2, TRUE,
     '{"heading": "مميزاتنا", "items": []}'::JSONB),
    (v_config_id, 'contact', 'contact_main', 3, TRUE,
     '{"heading": "تواصل معنا"}'::JSONB);

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Landing page reset to default template',
    'config_id', v_config_id
  );
END;
$$;

-- RPC: initialize_tenant_landing_page
-- Called automatically when new tenant is created
CREATE OR REPLACE FUNCTION public.initialize_tenant_landing_page(p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_config_id UUID;
BEGIN
  -- Create default landing page config
  INSERT INTO public.landing_page_configs (
    tenant_id, status
  ) VALUES (
    p_tenant_id, 'draft'
  ) RETURNING id INTO v_config_id;

  -- Create default sections
  INSERT INTO public.landing_page_sections (
    config_id, section_type, section_key, 
    display_order, is_visible, content
  ) VALUES
    (v_config_id, 'hero', 'hero_main', 1, TRUE, 
     '{"heading": "مرحباً بك", "subheading": "نقدم لك أفضل الخدمات"}'::JSONB),
    (v_config_id, 'features', 'features_main', 2, TRUE,
     '{"heading": "مميزاتنا", "items": []}'::JSONB),
    (v_config_id, 'contact', 'contact_main', 3, TRUE,
     '{"heading": "تواصل معنا"}'::JSONB);

  RETURN v_config_id;
END;
$$;

-- RPC: reorder_landing_page_sections
-- Atomically reorders sections (for drag-and-drop)
CREATE OR REPLACE FUNCTION public.reorder_landing_page_sections(
  p_sections JSONB
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_section JSONB;
BEGIN
  -- Atomic update of all sections
  FOR v_section IN SELECT * FROM jsonb_array_elements(p_sections)
  LOOP
    UPDATE public.landing_page_sections
    SET display_order = (v_section->>'display_order')::INTEGER,
        updated_at = NOW()
    WHERE id = (v_section->>'id')::UUID;
  END LOOP;
END;
$$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.landing_page_configs IS 'Main configuration for tenant landing pages (1 per tenant)';
COMMENT ON TABLE public.landing_page_sections IS 'Section-based content structure for landing pages';
COMMENT ON TABLE public.landing_page_assets IS 'Asset tracking and metadata for uploaded media';

COMMENT ON FUNCTION public.get_landing_page_config IS 'Fetches complete landing page configuration for admin use';
COMMENT ON FUNCTION public.get_published_landing_page IS 'Fetches published landing page for public display';
COMMENT ON FUNCTION public.publish_landing_page IS 'Publishes a landing page (draft → published)';
COMMENT ON FUNCTION public.reset_landing_page_to_default IS 'Resets landing page to default template';
COMMENT ON FUNCTION public.initialize_tenant_landing_page IS 'Initializes default landing page for new tenant';
COMMENT ON FUNCTION public.reorder_landing_page_sections IS 'Atomically reorders sections (for drag-and-drop)';
