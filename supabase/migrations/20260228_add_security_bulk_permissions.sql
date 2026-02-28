-- =====================================================
-- ADD NEW SYSTEM ADMIN PERMISSIONS
-- Migration: 20260228_add_security_bulk_permissions.sql
-- Adds: system_admins.manage_security, system_admins.bulk_actions
-- =====================================================

-- 1. Add new permission definitions
INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES 
  ('system_admins.manage_security', 'Manage Admin Security', 'إدارة أمان المسؤولين', 'Ability to manage MFA and reset passwords for system admins', 'القدرة على إدارة المصادقة الثنائية وإعادة تعيين كلمات المرور لمسؤولي النظام', 'system_admins', 'مسؤولو النظام', 306),
  ('system_admins.bulk_actions', 'Bulk Admin Actions', 'إجراءات جماعية للمسؤولين', 'Ability to perform bulk activate/suspend/delete on system admins', 'القدرة على تنفيذ التنشيط/التعليق/الحذف الجماعي لمسؤولي النظام', 'system_admins', 'مسؤولو النظام', 307)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  name_ar = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  description_ar = EXCLUDED.description_ar,
  sort_order = EXCLUDED.sort_order;

-- 2. Update system_roles to include new permissions
-- Super Admin - full access
UPDATE public.system_roles 
SET permissions = permissions || '{"system_admins.manage_security": true, "system_admins.bulk_actions": true}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

-- Admin - no access to these sensitive operations
UPDATE public.system_roles 
SET permissions = permissions || '{"system_admins.manage_security": false, "system_admins.bulk_actions": false}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

-- Support - no access
UPDATE public.system_roles 
SET permissions = permissions || '{"system_admins.manage_security": false, "system_admins.bulk_actions": false}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- 3. Update existing super_admin users to have new permissions
-- This ensures existing super_admins can manage these new features
UPDATE public.system_admins
SET permissions = permissions || '{"system_admins.manage_security": true, "system_admins.bulk_actions": true}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- 4. Update existing admin users to NOT have these permissions by default
UPDATE public.system_admins
SET permissions = permissions || '{"system_admins.manage_security": false, "system_admins.bulk_actions": false}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- 5. Update existing support users to NOT have these permissions
UPDATE public.system_admins
SET permissions = permissions || '{"system_admins.manage_security": false, "system_admins.bulk_actions": false}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;

-- Log this migration
DO $$
BEGIN
  RAISE NOTICE 'Migration 20260228_add_security_bulk_permissions completed successfully';
END $$;
