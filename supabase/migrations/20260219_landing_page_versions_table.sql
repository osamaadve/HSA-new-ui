-- ═══════════════════════════════════════════════════════════════════════════
-- Landing Page Versions Table
-- Date: 2026-02-19
-- Description: Add version history tracking for landing pages
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Create versions table
-- ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.landing_page_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id UUID NOT NULL REFERENCES public.landing_page_configs(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    config_snapshot JSONB NOT NULL,
    sections_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    
    -- Ensure unique version numbers per config
    CONSTRAINT unique_version_per_config UNIQUE (config_id, version_number)
);

-- ─────────────────────────────────────────────────────
-- 2. Performance Index
-- ─────────────────────────────────────────────────────

-- Index for fetching versions
CREATE INDEX IF NOT EXISTS idx_landing_page_versions_config 
    ON public.landing_page_versions(config_id, version_number DESC);

-- ─────────────────────────────────────────────────────
-- 3. RLS Policies
-- ─────────────────────────────────────────────────────

-- RLS policies
ALTER TABLE public.landing_page_versions ENABLE ROW LEVEL SECURITY;

-- Allow read access to versions for config owners
CREATE POLICY "Users can view versions of their configs" ON public.landing_page_versions
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.landing_page_configs c
            JOIN public.user_tenant_mapping utm ON c.tenant_id = utm.tenant_id
            WHERE c.id = public.landing_page_versions.config_id
            AND utm.user_id = auth.uid()
            AND utm.is_active = true
        )
    );

-- Allow insert for config owners
CREATE POLICY "Users can create versions for their configs" ON public.landing_page_versions
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.landing_page_configs c
            JOIN public.user_tenant_mapping utm ON c.tenant_id = utm.tenant_id
            WHERE c.id = public.landing_page_versions.config_id
            AND utm.user_id = auth.uid()
            AND utm.is_active = true
        )
    );

-- Allow delete for config owners (cleanup old versions)
CREATE POLICY "Users can delete versions of their configs" ON public.landing_page_versions
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.landing_page_configs c
            JOIN public.user_tenant_mapping utm ON c.tenant_id = utm.tenant_id
            WHERE c.id = public.landing_page_versions.config_id
            AND utm.user_id = auth.uid()
            AND utm.is_active = true
        )
    );

-- ─────────────────────────────────────────────────────
-- 4. Documentation
-- ─────────────────────────────────────────────────────

-- Comment on table
COMMENT ON TABLE public.landing_page_versions IS 'Stores version history snapshots for landing page configurations';
COMMENT ON COLUMN public.landing_page_versions.config_snapshot IS 'JSON snapshot of landing_page_configs row at time of version';
COMMENT ON COLUMN public.landing_page_versions.sections_snapshot IS 'JSON array snapshot of landing_page_sections rows at time of version';
