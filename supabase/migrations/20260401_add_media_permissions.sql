-- Migration: Add Media Management Permissions
-- Date: 2026-04-01
-- Description: Adds new permissions for media management in tenant settings
--   Per-Tenant: tenant_settings.media, tenant_settings.media_delete

-- =====================================================
-- STEP 1: Update system_roles with new media permissions
-- =====================================================

-- Super Admin - full access to media management
UPDATE public.system_roles 
SET permissions = permissions || '{
    "tenant_settings.media": true,
    "tenant_settings.media_delete": true
}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

-- Admin - view media, no delete
UPDATE public.system_roles 
SET permissions = permissions || '{
    "tenant_settings.media": true,
    "tenant_settings.media_delete": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

-- Support - no access to media
UPDATE public.system_roles 
SET permissions = permissions || '{
    "tenant_settings.media": false,
    "tenant_settings.media_delete": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- =====================================================
-- STEP 2: Update existing super_admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "tenant_settings.media": true,
    "tenant_settings.media_delete": true
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 3: Update existing admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "tenant_settings.media": true,
    "tenant_settings.media_delete": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 4: Update existing support users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "tenant_settings.media": false,
    "tenant_settings.media_delete": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;

-- =====================================================
-- STEP 5: Add permission_definitions rows for UI
-- =====================================================

INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES
  ('tenant_settings.media', 'Media Tab', 'تبويب الوسائط', 'Access media library in tenant settings', 'الوصول إلى مكتبة الوسائط في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1270),
  ('tenant_settings.media_delete', 'Delete Media', 'حذف الوسائط', 'Delete media files from tenant library', 'حذف ملفات الوسائط من مكتبة المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1271)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  name_ar = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  description_ar = EXCLUDED.description_ar,
  category = EXCLUDED.category,
  category_ar = EXCLUDED.category_ar,
  sort_order = EXCLUDED.sort_order;

-- =====================================================
-- SUMMARY
-- =====================================================
-- New Permissions Added:
--
-- Per-Tenant Media Management:
--   - tenant_settings.media: Access media library tab in tenant settings
--   - tenant_settings.media_delete: Delete media files from tenant library
--
-- Permission Matrix:
-- +-------------------------------+-------------+-------+---------+
-- | Permission                    | Super Admin | Admin | Support |
-- +-------------------------------+-------------+-------+---------+
-- | tenant_settings.media         |     true    | true  |  false  |
-- | tenant_settings.media_delete  |     true    | false |  false  |
-- +-------------------------------+-------------+-------+---------+
