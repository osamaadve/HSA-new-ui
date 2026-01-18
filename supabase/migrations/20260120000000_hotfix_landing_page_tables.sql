-- Hotfix: Remove foreign key dependency on public.tenants
-- Issue: The public.tenants table doesn't exist as a migration
-- Solution: Remove FK constraints, make tenant_id a plain UUID column

-- Drop the incorrectly created objects if they exist
DROP TABLE IF EXISTS public.landing_page_assets CASCADE;
DROP TABLE IF EXISTS public.landing_page_sections CASCADE;
DROP TABLE IF EXISTS public.landing_page_configs CASCADE;

-- Recreate landing_page_configs without FK to tenants
CREATE TABLE public.landing_page_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL, -- No FK constraint
  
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

-- Recreate landing_page_sections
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

-- Recreate landing_page_assets without FK to tenants  
CREATE TABLE public.landing_page_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL, -- No FK constraint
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

-- Note: If public.tenants table is added in future, FK constraints can be added with:
-- ALTER TABLE public.landing_page_configs 
--   ADD CONSTRAINT landing_page_configs_tenant_fkey 
--   FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
-- ALTER TABLE public.landing_page_assets 
--   ADD CONSTRAINT landing_page_assets_tenant_fkey 
--   FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
