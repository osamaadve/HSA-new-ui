-- =====================================================
-- DATA MIGRATION: Convert Old Permission Structure to New
-- =====================================================
-- This migration converts existing system_admins from the old flat
-- permission structure to the new categorized granular permissions.
--
-- Old structure: {"manage_users": true, "create_tenants": true, ...}
-- New structure: {"tenants.view": true, "tenants.create": true, ...}
-- =====================================================

-- Function to migrate a single admin's permissions
CREATE OR REPLACE FUNCTION migrate_admin_permissions(old_perms jsonb, admin_lvl text)
RETURNS jsonb AS $$
DECLARE
  new_perms jsonb;
  is_super boolean;
  can_create boolean;
  can_delete boolean;
  can_billing boolean;
  can_all_data boolean;
  manage_users boolean;
  manage_settings boolean;
BEGIN
  -- Extract old permission flags
  is_super := (admin_lvl = 'super_admin');
  can_create := COALESCE((old_perms->>'create_tenants')::boolean, false);
  can_delete := COALESCE((old_perms->>'delete_tenants')::boolean, false);
  can_billing := COALESCE((old_perms->>'manage_billing')::boolean, false);
  can_all_data := COALESCE((old_perms->>'access_all_data')::boolean, false);
  manage_users := COALESCE((old_perms->>'manage_users')::boolean, false);
  manage_settings := COALESCE((old_perms->>'manage_system_settings')::boolean, false);

  -- Build new permission structure based on admin level and old permissions
  IF is_super AND can_delete AND can_billing AND can_all_data THEN
    -- Full super admin - give all permissions
    new_perms := '{
      "tenants.view": true, "tenants.create": true, "tenants.edit": true, "tenants.delete": true, "tenants.manage_settings": true,
      "templates.view": true, "templates.create": true, "templates.edit": true, "templates.delete": true, "templates.set_default": true,
      "system_admins.view": true, "system_admins.create": true, "system_admins.edit": true, "system_admins.delete": true, "system_admins.manage_permissions": true,
      "users.view": true, "users.create": true, "users.edit": true, "users.delete": true,
      "teams.view": true, "teams.create": true, "teams.edit": true, "teams.delete": true,
      "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": true,
      "analytics.view": true, "analytics.export": true,
      "dashboard.view": true,
      "billing.view": true, "billing.manage": true,
      "settings.view": true, "settings.edit": true,
      "activity_logs.view": true, "activity_logs.export": true,
      "tenant_settings.users": true, "tenant_settings.users_delete": true,
      "tenant_settings.teams": true, "tenant_settings.teams_delete": true,
      "tenant_settings.tickets": true,
      "tenant_settings.knowledge_base": true, "tenant_settings.knowledge_base_delete": true,
      "tenant_settings.integrations": true,
      "tenant_settings.notifications": true,
      "tenant_settings.landing_pages": true, "tenant_settings.landing_pages_publish": true,
      "tenant_settings.products": true, "tenant_settings.products_delete": true,
      "tenant_settings.categories": true, "tenant_settings.categories_delete": true,
      "tenant_settings.districts": true, "tenant_settings.districts_delete": true,
      "tenant_settings.priorities": true, "tenant_settings.priorities_delete": true,
      "tenant_settings.business_settings": true,
      "tenant_settings.escalations": true,
      "global_users.view": true, "global_users.manage": true
    }'::jsonb;
  ELSIF is_super THEN
    -- Super admin but with some restrictions - standard super admin
    new_perms := '{
      "tenants.view": true, "tenants.create": true, "tenants.edit": true, "tenants.delete": false, "tenants.manage_settings": true,
      "templates.view": true, "templates.create": true, "templates.edit": true, "templates.delete": false, "templates.set_default": true,
      "system_admins.view": true, "system_admins.create": true, "system_admins.edit": true, "system_admins.delete": false, "system_admins.manage_permissions": true,
      "users.view": true, "users.create": true, "users.edit": true, "users.delete": false,
      "teams.view": true, "teams.create": true, "teams.edit": true, "teams.delete": false,
      "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": false,
      "analytics.view": true, "analytics.export": true,
      "dashboard.view": true,
      "billing.view": false, "billing.manage": false,
      "settings.view": true, "settings.edit": true,
      "activity_logs.view": true, "activity_logs.export": true,
      "tenant_settings.users": true, "tenant_settings.users_delete": false,
      "tenant_settings.teams": true, "tenant_settings.teams_delete": false,
      "tenant_settings.tickets": true,
      "tenant_settings.knowledge_base": true, "tenant_settings.knowledge_base_delete": false,
      "tenant_settings.integrations": true,
      "tenant_settings.notifications": true,
      "tenant_settings.landing_pages": true, "tenant_settings.landing_pages_publish": true,
      "tenant_settings.products": true, "tenant_settings.products_delete": false,
      "tenant_settings.categories": true, "tenant_settings.categories_delete": false,
      "tenant_settings.districts": true, "tenant_settings.districts_delete": false,
      "tenant_settings.priorities": true, "tenant_settings.priorities_delete": false,
      "tenant_settings.business_settings": true,
      "tenant_settings.escalations": true,
      "global_users.view": true, "global_users.manage": false
    }'::jsonb;
  ELSIF admin_lvl = 'admin' THEN
    -- Standard admin
    new_perms := '{
      "tenants.view": true, "tenants.create": true, "tenants.edit": true, "tenants.delete": false, "tenants.manage_settings": true,
      "templates.view": true, "templates.create": true, "templates.edit": true, "templates.delete": false, "templates.set_default": false,
      "system_admins.view": true, "system_admins.create": false, "system_admins.edit": false, "system_admins.delete": false, "system_admins.manage_permissions": false,
      "users.view": true, "users.create": true, "users.edit": true, "users.delete": false,
      "teams.view": true, "teams.create": true, "teams.edit": true, "teams.delete": false,
      "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": false,
      "analytics.view": true, "analytics.export": false,
      "dashboard.view": true,
      "billing.view": false, "billing.manage": false,
      "settings.view": true, "settings.edit": false,
      "activity_logs.view": true, "activity_logs.export": false,
      "tenant_settings.users": true, "tenant_settings.users_delete": false,
      "tenant_settings.teams": true, "tenant_settings.teams_delete": false,
      "tenant_settings.tickets": true,
      "tenant_settings.knowledge_base": true, "tenant_settings.knowledge_base_delete": false,
      "tenant_settings.integrations": true,
      "tenant_settings.notifications": true,
      "tenant_settings.landing_pages": true, "tenant_settings.landing_pages_publish": false,
      "tenant_settings.products": true, "tenant_settings.products_delete": false,
      "tenant_settings.categories": true, "tenant_settings.categories_delete": false,
      "tenant_settings.districts": true, "tenant_settings.districts_delete": false,
      "tenant_settings.priorities": true, "tenant_settings.priorities_delete": false,
      "tenant_settings.business_settings": true,
      "tenant_settings.escalations": true,
      "global_users.view": true, "global_users.manage": false
    }'::jsonb;
  ELSE
    -- Support staff
    new_perms := '{
      "tenants.view": true, "tenants.create": false, "tenants.edit": false, "tenants.delete": false, "tenants.manage_settings": false,
      "templates.view": true, "templates.create": false, "templates.edit": false, "templates.delete": false, "templates.set_default": false,
      "system_admins.view": false, "system_admins.create": false, "system_admins.edit": false, "system_admins.delete": false, "system_admins.manage_permissions": false,
      "users.view": true, "users.create": false, "users.edit": false, "users.delete": false,
      "teams.view": true, "teams.create": false, "teams.edit": false, "teams.delete": false,
      "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": false,
      "analytics.view": false, "analytics.export": false,
      "dashboard.view": true,
      "billing.view": false, "billing.manage": false,
      "settings.view": false, "settings.edit": false,
      "activity_logs.view": false, "activity_logs.export": false,
      "tenant_settings.users": false, "tenant_settings.users_delete": false,
      "tenant_settings.teams": false, "tenant_settings.teams_delete": false,
      "tenant_settings.tickets": true,
      "tenant_settings.knowledge_base": true, "tenant_settings.knowledge_base_delete": false,
      "tenant_settings.integrations": false,
      "tenant_settings.notifications": false,
      "tenant_settings.landing_pages": false, "tenant_settings.landing_pages_publish": false,
      "tenant_settings.products": false, "tenant_settings.products_delete": false,
      "tenant_settings.categories": false, "tenant_settings.categories_delete": false,
      "tenant_settings.districts": false, "tenant_settings.districts_delete": false,
      "tenant_settings.priorities": false, "tenant_settings.priorities_delete": false,
      "tenant_settings.business_settings": false,
      "tenant_settings.escalations": false,
      "global_users.view": false, "global_users.manage": false
    }'::jsonb;
  END IF;

  RETURN new_perms;
END;
$$ LANGUAGE plpgsql;

-- Migrate all existing system admins
DO $$
DECLARE
  admin_record RECORD;
  new_permissions jsonb;
  updated_count integer := 0;
BEGIN
  RAISE NOTICE 'Starting migration of system admin permissions...';
  
  FOR admin_record IN 
    SELECT id, admin_level, permissions, full_name, email
    FROM public.system_admins
    WHERE deleted_at IS NULL
  LOOP
    -- Convert permissions
    new_permissions := migrate_admin_permissions(admin_record.permissions, admin_record.admin_level);
    
    -- Update the admin record
    UPDATE public.system_admins
    SET 
      permissions = new_permissions,
      updated_at = NOW()
    WHERE id = admin_record.id;
    
    updated_count := updated_count + 1;
    RAISE NOTICE 'Migrated: % (%) - Level: %', admin_record.full_name, admin_record.email, admin_record.admin_level;
  END LOOP;
  
  RAISE NOTICE 'Migration complete. Updated % admin(s).', updated_count;
END $$;

-- Drop the migration function (no longer needed)
DROP FUNCTION IF EXISTS migrate_admin_permissions(jsonb, text);

-- Log the migration
INSERT INTO public.system_admin_activity (
  admin_id,
  action,
  details,
  ip_address,
  user_agent
)
SELECT 
  id,
  'permissions_migrated',
  jsonb_build_object(
    'migration', 'old_to_new_permission_structure',
    'timestamp', NOW(),
    'admin_level', admin_level
  ),
  '127.0.0.1',
  'System Migration Script'
FROM public.system_admins
WHERE deleted_at IS NULL;

-- Verify migration results
DO $$
DECLARE
  verification_count integer;
BEGIN
  SELECT COUNT(*) INTO verification_count
  FROM public.system_admins
  WHERE deleted_at IS NULL
    AND permissions ? 'tenants.view'; -- Check if new permission structure exists
  
  RAISE NOTICE 'Verification: % admin(s) have new permission structure', verification_count;
END $$;
