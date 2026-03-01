-- Migration: Add AI Credentials Permissions
-- Date: 2026-03-01
-- Description: Adds new permissions for AI credentials management and AI providers
--   Global Admin: ai_settings.edit_providers
--   Per-Tenant: tenant_settings.ai_credentials, tenant_settings.ai_credentials_edit

-- =====================================================
-- STEP 1: Update system_roles with new AI permissions
-- =====================================================

-- Super Admin - full access to all AI credentials settings
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.edit_providers": true,
    "tenant_settings.ai_credentials": true,
    "tenant_settings.ai_credentials_edit": true
}'::jsonb,
    updated_at = NOW()
WHERE name = 'super_admin';

-- Admin - view AI credentials, no edit (limited)
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.edit_providers": false,
    "tenant_settings.ai_credentials": true,
    "tenant_settings.ai_credentials_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'admin';

-- Support - no access to AI credentials
UPDATE public.system_roles 
SET permissions = permissions || '{
    "ai_settings.edit_providers": false,
    "tenant_settings.ai_credentials": false,
    "tenant_settings.ai_credentials_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE name = 'support';

-- =====================================================
-- STEP 2: Update existing super_admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.edit_providers": true,
    "tenant_settings.ai_credentials": true,
    "tenant_settings.ai_credentials_edit": true
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 3: Update existing admin users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.edit_providers": false,
    "tenant_settings.ai_credentials": true,
    "tenant_settings.ai_credentials_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- =====================================================
-- STEP 4: Update existing support users
-- =====================================================

UPDATE public.system_admins
SET permissions = permissions || '{
    "ai_settings.edit_providers": false,
    "tenant_settings.ai_credentials": false,
    "tenant_settings.ai_credentials_edit": false
}'::jsonb,
    updated_at = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;

-- =====================================================
-- SUMMARY
-- =====================================================
-- New Permissions Added:
-- 
-- Global Admin AI Settings:
--   - ai_settings.edit_providers: Manage global AI provider configurations
--
-- Per-Tenant AI Credentials:
--   - tenant_settings.ai_credentials: View tenant API keys tab
--   - tenant_settings.ai_credentials_edit: Add/delete tenant AI API keys
--
-- Permission Matrix:
-- +----------------------------------+-------------+-------+---------+
-- | Permission                       | Super Admin | Admin | Support |
-- +----------------------------------+-------------+-------+---------+
-- | ai_settings.edit_providers       |     ✓       |   ✗   |    ✗    |
-- | tenant_settings.ai_credentials   |     ✓       |   ✓   |    ✗    |
-- | tenant_settings.ai_credentials_edit |  ✓       |   ✗   |    ✗    |
-- +----------------------------------+-------------+-------+---------+
