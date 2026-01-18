-- Migration: Configure Supabase Storage for Landing Page Assets
-- Created: 2026-01-18
-- Description: Creates storage bucket and policies for landing page asset uploads

-- ============================================================================
-- STORAGE BUCKET
-- ============================================================================

-- Create bucket for landing page assets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'landing-page-assets',
  'landing-page-assets',
  true, -- Public read access
  5242880, -- 5MB file size limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- STORAGE POLICIES
-- ============================================================================

-- Drop existing policies if they exist (for migration reruns)
DROP POLICY IF EXISTS "tenant_users_upload_assets" ON storage.objects;
DROP POLICY IF EXISTS "public_read_landing_assets" ON storage.objects;
DROP POLICY IF EXISTS "tenant_users_delete_assets" ON storage.objects;
DROP POLICY IF EXISTS "system_admins_manage_all_assets" ON storage.objects;

-- Policy: Authenticated users can upload to their tenant folder
CREATE POLICY "tenant_users_upload_assets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'landing-page-assets' AND
  (storage.foldername(name))[1] IN (
    SELECT tenant_id::text
    FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND is_active = true
  )
);

-- Policy: Public can read all landing page assets
CREATE POLICY "public_read_landing_assets"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'landing-page-assets');

-- Policy: Users can delete their tenant's assets
CREATE POLICY "tenant_users_delete_assets"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'landing-page-assets' AND
  (storage.foldername(name))[1] IN (
    SELECT tenant_id::text
    FROM public.user_tenant_mapping
    WHERE user_id = auth.uid()
    AND is_active = true
  )
);

-- Policy: System admins have full access to all assets
CREATE POLICY "system_admins_manage_all_assets"
ON storage.objects FOR ALL
TO authenticated
USING (
  bucket_id = 'landing-page-assets' AND
  EXISTS (
    SELECT 1 FROM public.system_admins
    WHERE auth_user_id = auth.uid()
    AND is_active = true
  )
);

-- ============================================================================
-- NOTES
-- ============================================================================
-- Policy Comments (cannot be added via migration due to permissions):
-- - tenant_users_upload_assets: Allows authenticated users to upload assets to their tenant folder
-- - public_read_landing_assets: Allows public read access to all landing page assets
-- - tenant_users_delete_assets: Allows users to delete assets from their tenant folder
-- - system_admins_manage_all_assets: Allows system admins full access to all landing page assets
