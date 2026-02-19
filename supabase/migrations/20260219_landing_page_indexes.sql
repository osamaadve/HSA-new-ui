-- ═══════════════════════════════════════════════════════════════════════════
-- Landing Page Performance Indexes
-- Date: 2026-02-19
-- Description: Add recommended indexes for landing page tables performance
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Section Indexes
-- ─────────────────────────────────────────────────────

-- Index for fetching sections by config in display order
CREATE INDEX IF NOT EXISTS idx_landing_page_sections_config_order 
    ON public.landing_page_sections(config_id, display_order);

-- ─────────────────────────────────────────────────────
-- 2. Config Indexes
-- ─────────────────────────────────────────────────────

-- Index for fetching configs by tenant and status
CREATE INDEX IF NOT EXISTS idx_landing_page_configs_tenant_status 
    ON public.landing_page_configs(tenant_id, status);

-- Index for fetching published configs quickly
CREATE INDEX IF NOT EXISTS idx_landing_page_configs_status 
    ON public.landing_page_configs(status) 
    WHERE status = 'published';

-- Index for section visibility filtering
CREATE INDEX IF NOT EXISTS idx_landing_page_sections_visible 
    ON public.landing_page_sections(config_id, is_visible) 
    WHERE is_visible = true;

-- Index for section type filtering
CREATE INDEX IF NOT EXISTS idx_landing_page_sections_type 
    ON public.landing_page_sections(config_id, section_type);

-- ─────────────────────────────────────────────────────
-- 3. Version Indexes (conditional)
-- ─────────────────────────────────────────────────────

-- Index for landing page versions (if table exists)
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'landing_page_versions') THEN
        CREATE INDEX IF NOT EXISTS idx_landing_page_versions_config 
            ON public.landing_page_versions(config_id, version_number DESC);
    END IF;
END $$;

-- ─────────────────────────────────────────────────────
-- 4. Index Documentation
-- ─────────────────────────────────────────────────────

-- Comment on indexes for documentation
COMMENT ON INDEX idx_landing_page_sections_config_order IS 
    'Optimizes fetching sections for a landing page in display order';

COMMENT ON INDEX idx_landing_page_configs_tenant_status IS 
    'Optimizes fetching landing page configs by tenant with status filter';

COMMENT ON INDEX idx_landing_page_configs_status IS 
    'Partial index for quickly finding published landing pages';

COMMENT ON INDEX idx_landing_page_sections_visible IS 
    'Partial index for fetching only visible sections';

COMMENT ON INDEX idx_landing_page_sections_type IS 
    'Optimizes filtering sections by type within a config';
