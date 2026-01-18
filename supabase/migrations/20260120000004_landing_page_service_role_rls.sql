-- ============================================================================
-- Migration: Add Service Role RLS Bypass for Landing Page Tables
-- Created: 2026-01-19
-- Issue: Admin client uses service_role which bypasses auth.uid() checks,
--        but RLS policies only target 'authenticated' role
-- Solution: Add explicit policies for service_role to allow admin operations
-- ============================================================================

-- Drop existing policies if they exist (for idempotency)
DROP POLICY IF EXISTS "service_role_full_access_configs" ON public.landing_page_configs;
DROP POLICY IF EXISTS "service_role_full_access_sections" ON public.landing_page_sections;
DROP POLICY IF EXISTS "service_role_full_access_assets" ON public.landing_page_assets;

-- ============================================================================
-- Service Role Policies for landing_page_configs
-- ============================================================================
CREATE POLICY "service_role_full_access_configs"
ON public.landing_page_configs FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- ============================================================================
-- Service Role Policies for landing_page_sections
-- ============================================================================
CREATE POLICY "service_role_full_access_sections"
ON public.landing_page_sections FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- ============================================================================
-- Service Role Policies for landing_page_assets
-- ============================================================================
CREATE POLICY "service_role_full_access_assets"
ON public.landing_page_assets FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- ============================================================================
-- Comments
-- ============================================================================
COMMENT ON POLICY "service_role_full_access_configs" ON public.landing_page_configs IS 
  'Allows admin client (service_role) full access to landing page configs';
COMMENT ON POLICY "service_role_full_access_sections" ON public.landing_page_sections IS 
  'Allows admin client (service_role) full access to landing page sections';
COMMENT ON POLICY "service_role_full_access_assets" ON public.landing_page_assets IS 
  'Allows admin client (service_role) full access to landing page assets';
