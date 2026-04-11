-- Migration: Add AI Settings Permissions
-- Date: 2026-02-28
-- Description: Adds new permissions for AI settings management
--   Global Admin: ai_settings.view, ai_settings.edit_tiers, ai_settings.edit_channels
--   Per-Tenant: tenant_settings.ai_limits, tenant_settings.ai_limits_edit,
--               tenant_settings.ai_channels, tenant_settings.ai_channels_edit

-- =====================================================
-- STEP 1: Update system_roles with new AI permissions
-- =====================================================

-- Super Admin - full access to all AI settings
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.view": true,
    "ai_settings.edit_tiers": true,
    "ai_settings.edit_channels": true,
    "tenant_settings.ai_limits": true,
    "tenant_settings.ai_limits_edit": true,
    "tenant_settings.ai_channels": true,
    "tenant_settings.ai_channels_edit": true
}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

-- Admin - view AI settings, edit tenant AI settings (limited global)
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.view": true,
    "ai_settings.edit_tiers": false,
    "ai_settings.edit_channels": false,
    "tenant_settings.ai_limits": true,
    "tenant_settings.ai_limits_edit": false,
    "tenant_settings.ai_channels": true,
    "tenant_settings.ai_channels_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

-- Support - no access to AI settings
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.view": false,
    "ai_settings.edit_tiers": false,
    "ai_settings.edit_channels": false,
    "tenant_settings.ai_limits": false,
    "tenant_settings.ai_limits_edit": false,
    "tenant_settings.ai_channels": false,
    "tenant_settings.ai_channels_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- =====================================================
-- STEP 2: Update existing super_admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.view": true,
    "ai_settings.edit_tiers": true,
    "ai_settings.edit_channels": true,
    "tenant_settings.ai_limits": true,
    "tenant_settings.ai_limits_edit": true,
    "tenant_settings.ai_channels": true,
    "tenant_settings.ai_channels_edit": true
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 3: Update existing admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.view": true,
    "ai_settings.edit_tiers": false,
    "ai_settings.edit_channels": false,
    "tenant_settings.ai_limits": true,
    "tenant_settings.ai_limits_edit": false,
    "tenant_settings.ai_channels": true,
    "tenant_settings.ai_channels_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 4: Update existing support users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.view": false,
    "ai_settings.edit_tiers": false,
    "ai_settings.edit_channels": false,
    "tenant_settings.ai_limits": false,
    "tenant_settings.ai_limits_edit": false,
    "tenant_settings.ai_channels": false,
    "tenant_settings.ai_channels_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;

-- =====================================================
-- SUMMARY
-- =====================================================
-- New Permissions Added:
-- 
-- Global Admin AI Settings:
--   - ai_settings.view: View global AI settings (tiers, channels)
--   - ai_settings.edit_tiers: Edit subscription tier AI limits
--   - ai_settings.edit_channels: Edit default channel AI behavior
--
-- Per-Tenant AI Settings:
--   - tenant_settings.ai_limits: View AI limits tab for tenant
--   - tenant_settings.ai_limits_edit: Edit tenant AI quota overrides
--   - tenant_settings.ai_channels: View AI channel settings tab
--   - tenant_settings.ai_channels_edit: Edit tenant channel AI behavior
--
-- Permission Matrix:
-- +---------------------+-------------+-------+---------+
-- | Permission          | Super Admin | Admin | Support |
-- +---------------------+-------------+-------+---------+
-- | ai_settings.view    |     ✓       |   ✓   |    ✗    |
-- | ai_settings.edit_*  |     ✓       |   ✗   |    ✗    |
-- | tenant.ai_*.view    |     ✓       |   ✓   |    ✗    |
-- | tenant.ai_*.edit    |     ✓       |   ✗   |    ✗    |
-- +---------------------+-------------+-------+---------+
