-- =====================================================
-- SYSTEM ADMIN PERMISSIONS & ACTIVITY RPC FUNCTIONS
-- Migration: 20260226_system_admin_permissions.sql
-- =====================================================

-- 1. Update Admin Permissions Function
CREATE OR REPLACE FUNCTION public.update_admin_permissions(
  admin_id_param UUID,
  permissions_param JSONB,
  updated_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if admin exists
  IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = admin_id_param AND deleted_at IS NULL) THEN
    RETURN QUERY SELECT false, 'System admin not found'::TEXT;
    RETURN;
  END IF;

  -- Update permissions
  UPDATE public.system_admins
  SET 
    permissions = permissions_param,
    can_create_tenants = COALESCE((permissions_param->>'create_tenants')::boolean, can_create_tenants),
    can_delete_tenants = COALESCE((permissions_param->>'delete_tenants')::boolean, can_delete_tenants),
    can_manage_billing = COALESCE((permissions_param->>'manage_billing')::boolean, can_manage_billing),
    can_access_all_data = COALESCE((permissions_param->>'access_all_data')::boolean, can_access_all_data),
    updated_by = updated_by_param,
    updated_at = NOW()
  WHERE id = admin_id_param AND deleted_at IS NULL;
  
  -- Log the permission change
  INSERT INTO public.system_admin_activity (
    admin_id, action, resource_type, resource_id, details, success
  ) VALUES (
    admin_id_param,
    'PERMISSIONS_UPDATED',
    'system_admins',
    admin_id_param,
    jsonb_build_object('permissions', permissions_param, 'updated_by', updated_by_param),
    true
  );
  
  RETURN QUERY SELECT true, 'Permissions updated successfully'::TEXT;
END;
$$;

-- 2. Log Admin Activity Function
CREATE OR REPLACE FUNCTION public.log_admin_activity(
  admin_id_param UUID,
  action_param VARCHAR(100),
  resource_type_param VARCHAR(100) DEFAULT NULL,
  resource_id_param UUID DEFAULT NULL,
  details_param JSONB DEFAULT '{}'::JSONB,
  ip_address_param INET DEFAULT NULL,
  user_agent_param TEXT DEFAULT NULL,
  success_param BOOLEAN DEFAULT true,
  error_message_param TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_activity_id UUID;
BEGIN
  INSERT INTO public.system_admin_activity (
    admin_id,
    action,
    resource_type,
    resource_id,
    details,
    ip_address,
    user_agent,
    success,
    error_message
  ) VALUES (
    admin_id_param,
    action_param,
    resource_type_param,
    resource_id_param,
    details_param,
    ip_address_param,
    user_agent_param,
    success_param,
    error_message_param
  )
  RETURNING id INTO v_activity_id;
  
  RETURN v_activity_id;
END;
$$;

-- 3. Get Admin Activity Log Function
CREATE OR REPLACE FUNCTION public.get_admin_activity_log(
  admin_id_param UUID DEFAULT NULL,
  action_filter VARCHAR(100) DEFAULT NULL,
  from_date_param TIMESTAMPTZ DEFAULT NULL,
  to_date_param TIMESTAMPTZ DEFAULT NULL,
  limit_param INTEGER DEFAULT 50,
  offset_param INTEGER DEFAULT 0
) RETURNS TABLE (
  id UUID,
  admin_id UUID,
  admin_name VARCHAR,
  admin_email VARCHAR,
  action VARCHAR,
  resource_type VARCHAR,
  resource_id UUID,
  details JSONB,
  ip_address INET,
  success BOOLEAN,
  error_message TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.admin_id,
    sa.full_name::VARCHAR,
    sa.email::VARCHAR,
    a.action::VARCHAR,
    a.resource_type::VARCHAR,
    a.resource_id,
    a.details,
    a.ip_address,
    a.success,
    a.error_message,
    a.created_at
  FROM public.system_admin_activity a
  LEFT JOIN public.system_admins sa ON sa.id = a.admin_id
  WHERE 
    (admin_id_param IS NULL OR a.admin_id = admin_id_param)
    AND (action_filter IS NULL OR a.action = action_filter)
    AND (from_date_param IS NULL OR a.created_at >= from_date_param)
    AND (to_date_param IS NULL OR a.created_at <= to_date_param)
  ORDER BY a.created_at DESC
  LIMIT limit_param
  OFFSET offset_param;
END;
$$;

-- 4. Get Admin Activity Count Function (for pagination)
CREATE OR REPLACE FUNCTION public.get_admin_activity_count(
  admin_id_param UUID DEFAULT NULL,
  action_filter VARCHAR(100) DEFAULT NULL,
  from_date_param TIMESTAMPTZ DEFAULT NULL,
  to_date_param TIMESTAMPTZ DEFAULT NULL
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER INTO v_count
  FROM public.system_admin_activity a
  WHERE 
    (admin_id_param IS NULL OR a.admin_id = admin_id_param)
    AND (action_filter IS NULL OR a.action = action_filter)
    AND (from_date_param IS NULL OR a.created_at >= from_date_param)
    AND (to_date_param IS NULL OR a.created_at <= to_date_param);
  
  RETURN v_count;
END;
$$;

-- 5. Get Admin Permissions Function
CREATE OR REPLACE FUNCTION public.get_admin_permissions(
  admin_id_param UUID
) RETURNS TABLE (
  admin_id UUID,
  admin_level VARCHAR,
  permissions JSONB,
  can_create_tenants BOOLEAN,
  can_delete_tenants BOOLEAN,
  can_manage_billing BOOLEAN,
  can_access_all_data BOOLEAN
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    sa.id,
    sa.admin_level::VARCHAR,
    sa.permissions,
    sa.can_create_tenants,
    sa.can_delete_tenants,
    sa.can_manage_billing,
    sa.can_access_all_data
  FROM public.system_admins sa
  WHERE sa.id = admin_id_param AND sa.deleted_at IS NULL;
END;
$$;

-- =====================================================
-- RECOMMENDED TABLES
-- =====================================================

-- 6. System Roles Table (for dynamic role management)
CREATE TABLE IF NOT EXISTS public.system_roles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  display_name_ar VARCHAR(100),
  description TEXT,
  level INTEGER NOT NULL DEFAULT 0,
  is_system_role BOOLEAN DEFAULT false,
  permissions JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default system roles with comprehensive permissions
INSERT INTO public.system_roles (name, display_name, display_name_ar, description, level, is_system_role, permissions)
VALUES 
  ('super_admin', 'Super Administrator', 'مسؤول أعلى', 'Full system access with all permissions', 100, true, 
   '{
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
   }'::jsonb),
  ('admin', 'Administrator', 'مسؤول', 'System administrator with standard permissions', 50, true,
   '{
     "tenants.view": true, "tenants.create": true, "tenants.edit": true, "tenants.delete": false, "tenants.manage_settings": true,
     "templates.view": true, "templates.create": true, "templates.edit": true, "templates.delete": false, "templates.set_default": false,
     "system_admins.view": true, "system_admins.create": false, "system_admins.edit": false, "system_admins.delete": false, "system_admins.manage_permissions": false,
     "users.view": true, "users.create": true, "users.edit": true, "users.delete": false,
     "teams.view": true, "teams.create": true, "teams.edit": true, "teams.delete": false,
     "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": false,
     "analytics.view": true, "analytics.export": true,
     "dashboard.view": true,
     "billing.view": true, "billing.manage": false,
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
     "tenant_settings.escalations": false,
     "global_users.view": true, "global_users.manage": false
   }'::jsonb),
  ('support', 'Support Staff', 'دعم فني', 'Support staff with limited permissions for ticket handling', 25, true,
   '{
     "tenants.view": true, "tenants.create": false, "tenants.edit": false, "tenants.delete": false, "tenants.manage_settings": false,
     "templates.view": true, "templates.create": false, "templates.edit": false, "templates.delete": false, "templates.set_default": false,
     "system_admins.view": false, "system_admins.create": false, "system_admins.edit": false, "system_admins.delete": false, "system_admins.manage_permissions": false,
     "users.view": true, "users.create": false, "users.edit": false, "users.delete": false,
     "teams.view": true, "teams.create": false, "teams.edit": false, "teams.delete": false,
     "tickets.view": true, "tickets.manage": true, "tickets.assign": true, "tickets.delete": false,
     "analytics.view": true, "analytics.export": false,
     "dashboard.view": true,
     "billing.view": false, "billing.manage": false,
     "settings.view": false, "settings.edit": false,
     "activity_logs.view": false, "activity_logs.export": false,
     "tenant_settings.users": false, "tenant_settings.users_delete": false,
     "tenant_settings.teams": false, "tenant_settings.teams_delete": false,
     "tenant_settings.tickets": false,
     "tenant_settings.knowledge_base": false, "tenant_settings.knowledge_base_delete": false,
     "tenant_settings.integrations": false,
     "tenant_settings.notifications": false,
     "tenant_settings.landing_pages": false, "tenant_settings.landing_pages_publish": false,
     "tenant_settings.products": false, "tenant_settings.products_delete": false,
     "tenant_settings.categories": false, "tenant_settings.categories_delete": false,
     "tenant_settings.districts": false, "tenant_settings.districts_delete": false,
     "tenant_settings.priorities": false, "tenant_settings.priorities_delete": false,
     "tenant_settings.business_settings": false,
     "tenant_settings.escalations": false,
     "global_users.view": true, "global_users.manage": false
   }'::jsonb)
ON CONFLICT (name) DO UPDATE SET
  permissions = EXCLUDED.permissions,
  updated_at = NOW();

-- 7. Permission Definitions Table (for dynamic permission UI)
CREATE TABLE IF NOT EXISTS public.permission_definitions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100),
  description TEXT,
  description_ar TEXT,
  category VARCHAR(50) NOT NULL,
  category_ar VARCHAR(50),
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert comprehensive permission definitions matching actual system functionalities
INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES 
  -- Tenant Management Permissions
  ('tenants.view', 'View Tenants', 'عرض المستأجرين', 'Ability to view tenant list and details', 'القدرة على عرض قائمة وتفاصيل المستأجرين', 'tenants', 'المستأجرين', 101),
  ('tenants.create', 'Create Tenants', 'إنشاء مستأجرين', 'Ability to create new tenant organizations', 'القدرة على إنشاء مؤسسات مستأجرة جديدة', 'tenants', 'المستأجرين', 102),
  ('tenants.edit', 'Edit Tenants', 'تعديل المستأجرين', 'Ability to edit tenant information', 'القدرة على تعديل معلومات المستأجرين', 'tenants', 'المستأجرين', 103),
  ('tenants.delete', 'Delete Tenants', 'حذف المستأجرين', 'Ability to delete tenant organizations', 'القدرة على حذف مؤسسات المستأجرين', 'tenants', 'المستأجرين', 104),
  ('tenants.manage_settings', 'Manage Tenant Settings', 'إدارة إعدادات المستأجرين', 'Ability to manage tenant business settings, categories, districts, etc.', 'القدرة على إدارة إعدادات أعمال المستأجرين والفئات والأحياء', 'tenants', 'المستأجرين', 105),
  
  -- Template Management Permissions
  ('templates.view', 'View Templates', 'عرض القوالب', 'Ability to view template list', 'القدرة على عرض قائمة القوالب', 'templates', 'القوالب', 201),
  ('templates.create', 'Create Templates', 'إنشاء قوالب', 'Ability to create new templates', 'القدرة على إنشاء قوالب جديدة', 'templates', 'القوالب', 202),
  ('templates.edit', 'Edit Templates', 'تعديل القوالب', 'Ability to edit existing templates', 'القدرة على تعديل القوالب الموجودة', 'templates', 'القوالب', 203),
  ('templates.delete', 'Delete Templates', 'حذف القوالب', 'Ability to delete templates', 'القدرة على حذف القوالب', 'templates', 'القوالب', 204),
  ('templates.set_default', 'Set Default Template', 'تعيين القالب الافتراضي', 'Ability to set a template as default', 'القدرة على تعيين قالب كافتراضي', 'templates', 'القوالب', 205),
  
  -- System Admin Management Permissions
  ('system_admins.view', 'View System Admins', 'عرض مسؤولي النظام', 'Ability to view system administrators', 'القدرة على عرض مسؤولي النظام', 'system_admins', 'مسؤولو النظام', 301),
  ('system_admins.create', 'Create System Admins', 'إنشاء مسؤولي نظام', 'Ability to create new system administrators', 'القدرة على إنشاء مسؤولي نظام جدد', 'system_admins', 'مسؤولو النظام', 302),
  ('system_admins.edit', 'Edit System Admins', 'تعديل مسؤولي النظام', 'Ability to edit system administrator details', 'القدرة على تعديل تفاصيل مسؤولي النظام', 'system_admins', 'مسؤولو النظام', 303),
  ('system_admins.delete', 'Delete System Admins', 'حذف مسؤولي النظام', 'Ability to revoke system administrator access', 'القدرة على إلغاء وصول مسؤولي النظام', 'system_admins', 'مسؤولو النظام', 304),
  ('system_admins.manage_permissions', 'Manage Admin Permissions', 'إدارة صلاحيات المسؤولين', 'Ability to modify system administrator permissions', 'القدرة على تعديل صلاحيات مسؤولي النظام', 'system_admins', 'مسؤولو النظام', 305),
  
  -- User Management Permissions
  ('users.view', 'View Users', 'عرض المستخدمين', 'Ability to view global users list', 'القدرة على عرض قائمة المستخدمين', 'users', 'المستخدمين', 401),
  ('users.create', 'Create Users', 'إنشاء مستخدمين', 'Ability to create new users', 'القدرة على إنشاء مستخدمين جدد', 'users', 'المستخدمين', 402),
  ('users.edit', 'Edit Users', 'تعديل المستخدمين', 'Ability to edit user information', 'القدرة على تعديل معلومات المستخدمين', 'users', 'المستخدمين', 403),
  ('users.delete', 'Delete Users', 'حذف المستخدمين', 'Ability to delete users', 'القدرة على حذف المستخدمين', 'users', 'المستخدمين', 404),
  
  -- Team Management Permissions
  ('teams.view', 'View Teams', 'عرض الفرق', 'Ability to view teams list', 'القدرة على عرض قائمة الفرق', 'teams', 'الفرق', 501),
  ('teams.create', 'Create Teams', 'إنشاء فرق', 'Ability to create new teams', 'القدرة على إنشاء فرق جديدة', 'teams', 'الفرق', 502),
  ('teams.edit', 'Edit Teams', 'تعديل الفرق', 'Ability to edit team information', 'القدرة على تعديل معلومات الفرق', 'teams', 'الفرق', 503),
  ('teams.delete', 'Delete Teams', 'حذف الفرق', 'Ability to delete teams', 'القدرة على حذف الفرق', 'teams', 'الفرق', 504),
  
  -- Ticket Management Permissions
  ('tickets.view', 'View Tickets', 'عرض التذاكر', 'Ability to view tickets across tenants', 'القدرة على عرض التذاكر عبر المستأجرين', 'tickets', 'التذاكر', 601),
  ('tickets.manage', 'Manage Tickets', 'إدارة التذاكر', 'Ability to update and manage tickets', 'القدرة على تحديث وإدارة التذاكر', 'tickets', 'التذاكر', 602),
  ('tickets.assign', 'Assign Tickets', 'تعيين التذاكر', 'Ability to assign tickets to agents', 'القدرة على تعيين التذاكر للوكلاء', 'tickets', 'التذاكر', 603),
  ('tickets.delete', 'Delete Tickets', 'حذف التذاكر', 'Ability to delete tickets', 'القدرة على حذف التذاكر', 'tickets', 'التذاكر', 604),
  
  -- Analytics Permissions
  ('analytics.view', 'View Analytics', 'عرض التحليلات', 'Ability to view analytics dashboards', 'القدرة على عرض لوحات التحليلات', 'analytics', 'التحليلات', 701),
  ('analytics.export', 'Export Analytics', 'تصدير التحليلات', 'Ability to export analytics data', 'القدرة على تصدير بيانات التحليلات', 'analytics', 'التحليلات', 702),
  
  -- Dashboard Permissions
  ('dashboard.view', 'View Dashboard', 'عرض لوحة التحكم', 'Ability to view the main dashboard', 'القدرة على عرض لوحة التحكم الرئيسية', 'dashboard', 'لوحة التحكم', 801),
  
  -- Billing Permissions
  ('billing.view', 'View Billing', 'عرض الفواتير', 'Ability to view billing information', 'القدرة على عرض معلومات الفواتير', 'billing', 'الفواتير', 901),
  ('billing.manage', 'Manage Billing', 'إدارة الفواتير', 'Ability to manage billing and subscriptions', 'القدرة على إدارة الفواتير والاشتراكات', 'billing', 'الفواتير', 902),
  
  -- System Settings Permissions
  ('settings.view', 'View Settings', 'عرض الإعدادات', 'Ability to view system settings', 'القدرة على عرض إعدادات النظام', 'settings', 'الإعدادات', 1001),
  ('settings.edit', 'Edit Settings', 'تعديل الإعدادات', 'Ability to edit system settings', 'القدرة على تعديل إعدادات النظام', 'settings', 'الإعدادات', 1002),
  
  -- Activity Log Permissions
  ('activity_logs.view', 'View Activity Logs', 'عرض سجل النشاط', 'Ability to view system activity logs', 'القدرة على عرض سجل نشاط النظام', 'activity_logs', 'سجل النشاط', 1101),
  ('activity_logs.export', 'Export Activity Logs', 'تصدير سجل النشاط', 'Ability to export activity logs', 'القدرة على تصدير سجل النشاط', 'activity_logs', 'سجل النشاط', 1102),
  
  -- =====================================================
  -- TENANT SETTINGS TAB PERMISSIONS (Requires tenants.edit)
  -- These are sub-permissions for tenant detail page tabs
  -- =====================================================
  
  -- Users Tab (Tenant Settings)
  ('tenant_settings.users', 'Users Tab', 'تبويب المستخدمين', 'Access user management in tenant settings', 'الوصول إلى إدارة المستخدمين في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1101),
  ('tenant_settings.users_delete', 'Delete Tenant Users', 'حذف مستخدمي المستأجر', 'Delete users from tenant', 'حذف المستخدمين من المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1102),
  
  -- Teams Tab (Tenant Settings)
  ('tenant_settings.teams', 'Teams Tab', 'تبويب الفرق', 'Access team management in tenant settings', 'الوصول إلى إدارة الفرق في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1110),
  ('tenant_settings.teams_delete', 'Delete Tenant Teams', 'حذف فرق المستأجر', 'Delete teams from tenant', 'حذف الفرق من المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1111),
  
  -- Tickets Tab (Tenant Settings)
  ('tenant_settings.tickets', 'Tickets Tab', 'تبويب التذاكر', 'Access ticket settings in tenant', 'الوصول إلى إعدادات التذاكر في المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1120),
  
  -- Knowledge Base Tab (Tenant Settings)
  ('tenant_settings.knowledge_base', 'Knowledge Base Tab', 'تبويب قاعدة المعرفة', 'Access knowledge base in tenant settings', 'الوصول إلى قاعدة المعرفة في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1130),
  ('tenant_settings.knowledge_base_delete', 'Delete Knowledge Base Articles', 'حذف مقالات قاعدة المعرفة', 'Delete knowledge base articles', 'حذف مقالات قاعدة المعرفة', 'tenant_settings', 'إعدادات المستأجر', 1131),
  
  -- Integrations Tab (Tenant Settings)
  ('tenant_settings.integrations', 'Integrations Tab', 'تبويب التكاملات', 'Access integrations in tenant settings', 'الوصول إلى التكاملات في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1140),
  
  -- Notifications Tab (Tenant Settings)
  ('tenant_settings.notifications', 'Notifications Tab', 'تبويب الإشعارات', 'Access notification settings in tenant', 'الوصول إلى إعدادات الإشعارات في المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1150),
  
  -- Landing Page Tab (Tenant Settings)
  ('tenant_settings.landing_pages', 'Landing Pages Tab', 'تبويب صفحات الهبوط', 'Access landing page editor in tenant settings', 'الوصول إلى محرر صفحات الهبوط في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1201),
  ('tenant_settings.landing_pages_publish', 'Publish Landing Pages', 'نشر صفحات الهبوط', 'Publish/unpublish tenant landing pages', 'نشر/إلغاء نشر صفحات الهبوط', 'tenant_settings', 'إعدادات المستأجر', 1202),
  
  -- Products Tab (Tenant Settings)
  ('tenant_settings.products', 'Products Tab', 'تبويب المنتجات', 'Access product catalog in tenant settings', 'الوصول إلى كتالوج المنتجات في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1210),
  ('tenant_settings.products_delete', 'Delete Products', 'حذف المنتجات', 'Delete products from tenant catalog', 'حذف المنتجات من كتالوج المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1211),
  
  -- Categories Tab (Tenant Settings)
  ('tenant_settings.categories', 'Categories Tab', 'تبويب الفئات', 'Access service categories in tenant settings', 'الوصول إلى فئات الخدمات في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1220),
  ('tenant_settings.categories_delete', 'Delete Categories', 'حذف الفئات', 'Delete service categories', 'حذف فئات الخدمات', 'tenant_settings', 'إعدادات المستأجر', 1221),
  
  -- Districts Tab (Tenant Settings)
  ('tenant_settings.districts', 'Districts Tab', 'تبويب الأحياء', 'Access geographic districts in tenant settings', 'الوصول إلى الأحياء في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1230),
  ('tenant_settings.districts_delete', 'Delete Districts', 'حذف الأحياء', 'Delete geographic districts', 'حذف الأحياء', 'tenant_settings', 'إعدادات المستأجر', 1231),
  
  -- Priorities Tab (Tenant Settings)
  ('tenant_settings.priorities', 'Priorities Tab', 'تبويب الأولويات', 'Access ticket priorities in tenant settings', 'الوصول إلى أولويات التذاكر في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1240),
  ('tenant_settings.priorities_delete', 'Delete Priorities', 'حذف الأولويات', 'Delete ticket priorities', 'حذف أولويات التذاكر', 'tenant_settings', 'إعدادات المستأجر', 1241),
  
  -- Business Settings Tab (Tenant Settings)
  ('tenant_settings.business_settings', 'Business Settings Tab', 'تبويب إعدادات العمل', 'Access business settings (holidays, working hours)', 'الوصول إلى إعدادات العمل (الإجازات، ساعات العمل)', 'tenant_settings', 'إعدادات المستأجر', 1250),
  
  -- Escalation Settings Tab (Tenant Settings)
  ('tenant_settings.escalations', 'Escalation Rules Tab', 'تبويب قواعد التصعيد', 'Access escalation rules in tenant settings', 'الوصول إلى قواعد التصعيد في إعدادات المستأجر', 'tenant_settings', 'إعدادات المستأجر', 1260),
  
  -- Global Users (Cross-Tenant User Management - NOT tenant-specific)
  ('global_users.view', 'View Global Users', 'عرض المستخدمين العامين', 'Ability to view users across all tenants', 'القدرة على عرض المستخدمين عبر جميع المستأجرين', 'global_users', 'المستخدمين العامين', 1901),
  ('global_users.manage', 'Manage Global Users', 'إدارة المستخدمين العامين', 'Ability to manage users across all tenants', 'القدرة على إدارة المستخدمين عبر جميع المستأجرين', 'global_users', 'المستخدمين العامين', 1902),
  
  -- Legacy permission keys for backwards compatibility
  ('create_tenants', 'Create Tenants (Legacy)', 'إنشاء مستأجرين', 'Legacy: Ability to create new tenant organizations', 'القدرة على إنشاء مؤسسات مستأجرة جديدة', 'legacy', 'قديم', 9001),
  ('delete_tenants', 'Delete Tenants (Legacy)', 'حذف مستأجرين', 'Legacy: Ability to delete tenant organizations', 'القدرة على حذف مؤسسات مستأجرة', 'legacy', 'قديم', 9002),
  ('manage_users', 'Manage Users (Legacy)', 'إدارة المستخدمين', 'Legacy: Ability to manage system users', 'القدرة على إدارة مستخدمي النظام', 'legacy', 'قديم', 9003),
  ('manage_billing', 'Manage Billing (Legacy)', 'إدارة الفواتير', 'Legacy: Ability to manage billing and subscriptions', 'القدرة على إدارة الفواتير والاشتراكات', 'legacy', 'قديم', 9004),
  ('access_all_data', 'Access All Data (Legacy)', 'الوصول لجميع البيانات', 'Legacy: Ability to access all system data', 'القدرة على الوصول لجميع بيانات النظام', 'legacy', 'قديم', 9005),
  ('manage_system_settings', 'Manage System Settings (Legacy)', 'إدارة إعدادات النظام', 'Legacy: Ability to manage system-wide settings', 'القدرة على إدارة إعدادات النظام', 'legacy', 'قديم', 9006)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  name_ar = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  description_ar = EXCLUDED.description_ar,
  category = EXCLUDED.category,
  category_ar = EXCLUDED.category_ar,
  sort_order = EXCLUDED.sort_order;

-- Create indexes for the new tables
CREATE INDEX IF NOT EXISTS idx_system_roles_name ON public.system_roles(name);
CREATE INDEX IF NOT EXISTS idx_system_roles_is_active ON public.system_roles(is_active);
CREATE INDEX IF NOT EXISTS idx_permission_definitions_category ON public.permission_definitions(category);
CREATE INDEX IF NOT EXISTS idx_permission_definitions_is_active ON public.permission_definitions(is_active);

-- =====================================================
-- ADDITIONAL RPC FUNCTIONS
-- =====================================================

-- 8. Bulk Update Admin Status Function
CREATE OR REPLACE FUNCTION public.bulk_update_admin_status(
  admin_ids_param UUID[],
  is_active_param BOOLEAN,
  status_param VARCHAR(50),
  updated_by_param UUID
) RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  updated_count INTEGER,
  failed_count INTEGER,
  results JSONB
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_count INTEGER := 0;
  v_failed_count INTEGER := 0;
  v_results JSONB := '[]'::jsonb;
  v_admin_id UUID;
  v_admin_exists BOOLEAN;
BEGIN
  -- Validate status
  IF status_param NOT IN ('active', 'suspended', 'inactive', 'pending') THEN
    RETURN QUERY SELECT false, 'Invalid status value'::TEXT, 0, 0, '[]'::JSONB;
    RETURN;
  END IF;

  -- Process each admin
  FOREACH v_admin_id IN ARRAY admin_ids_param
  LOOP
    -- Check if admin exists
    SELECT EXISTS(SELECT 1 FROM public.system_admins WHERE id = v_admin_id AND deleted_at IS NULL) INTO v_admin_exists;
    
    IF v_admin_exists THEN
      -- Update the admin
      UPDATE public.system_admins
      SET 
        is_active = is_active_param,
        status = status_param,
        updated_by = updated_by_param,
        updated_at = NOW()
      WHERE id = v_admin_id AND deleted_at IS NULL;
      
      v_updated_count := v_updated_count + 1;
      v_results := v_results || jsonb_build_object('id', v_admin_id, 'success', true, 'message', 'Updated');
      
      -- Log the activity
      INSERT INTO public.system_admin_activity (admin_id, action, resource_type, resource_id, details, success)
      VALUES (updated_by_param, 'BULK_STATUS_UPDATE', 'system_admins', v_admin_id, 
              jsonb_build_object('new_status', status_param, 'is_active', is_active_param), true);
    ELSE
      v_failed_count := v_failed_count + 1;
      v_results := v_results || jsonb_build_object('id', v_admin_id, 'success', false, 'message', 'Admin not found');
    END IF;
  END LOOP;

  RETURN QUERY SELECT 
    v_failed_count = 0,
    format('Updated %s admins, %s failed', v_updated_count, v_failed_count)::TEXT,
    v_updated_count,
    v_failed_count,
    v_results;
END;
$$;

-- 9. Get Permission Summary Function
CREATE OR REPLACE FUNCTION public.get_permission_summary(
  admin_id_param UUID
) RETURNS TABLE (
  admin_id UUID,
  admin_level VARCHAR,
  role_permissions JSONB,
  custom_permissions JSONB,
  effective_permissions JSONB,
  permission_count INTEGER,
  granted_count INTEGER,
  denied_count INTEGER
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_level VARCHAR;
  v_custom_permissions JSONB;
  v_role_permissions JSONB;
  v_effective_permissions JSONB;
  v_permission_count INTEGER;
  v_granted_count INTEGER;
  v_denied_count INTEGER;
BEGIN
  -- Get admin details
  SELECT sa.admin_level, sa.permissions
  INTO v_admin_level, v_custom_permissions
  FROM public.system_admins sa
  WHERE sa.id = admin_id_param AND sa.deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Get role-based permissions
  SELECT sr.permissions
  INTO v_role_permissions
  FROM public.system_roles sr
  WHERE sr.name = v_admin_level AND sr.is_active = true;

  -- If no role found, use empty object
  IF v_role_permissions IS NULL THEN
    v_role_permissions := '{}'::jsonb;
  END IF;

  -- Calculate effective permissions (custom overrides role)
  v_effective_permissions := v_role_permissions || v_custom_permissions;

  -- Count permissions
  SELECT COUNT(*) INTO v_permission_count FROM jsonb_object_keys(v_effective_permissions);
  
  SELECT COUNT(*) INTO v_granted_count 
  FROM jsonb_each(v_effective_permissions) 
  WHERE value::text = 'true';
  
  v_denied_count := v_permission_count - v_granted_count;

  RETURN QUERY SELECT 
    admin_id_param,
    v_admin_level,
    v_role_permissions,
    v_custom_permissions,
    v_effective_permissions,
    v_permission_count,
    v_granted_count,
    v_denied_count;
END;
$$;

-- 10. Clone Admin Permissions Function
CREATE OR REPLACE FUNCTION public.clone_admin_permissions(
  source_admin_id_param UUID,
  target_admin_id_param UUID,
  cloned_by_param UUID
) RETURNS TABLE (success BOOLEAN, message TEXT)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source_permissions JSONB;
  v_source_admin_level VARCHAR;
BEGIN
  -- Check if source admin exists
  SELECT permissions, admin_level
  INTO v_source_permissions, v_source_admin_level
  FROM public.system_admins
  WHERE id = source_admin_id_param AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Source admin not found'::TEXT;
    RETURN;
  END IF;

  -- Check if target admin exists
  IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = target_admin_id_param AND deleted_at IS NULL) THEN
    RETURN QUERY SELECT false, 'Target admin not found'::TEXT;
    RETURN;
  END IF;

  -- Prevent cloning to same admin
  IF source_admin_id_param = target_admin_id_param THEN
    RETURN QUERY SELECT false, 'Cannot clone permissions to the same admin'::TEXT;
    RETURN;
  END IF;

  -- Clone permissions
  UPDATE public.system_admins
  SET 
    permissions = v_source_permissions,
    can_create_tenants = COALESCE((v_source_permissions->>'create_tenants')::boolean, can_create_tenants),
    can_delete_tenants = COALESCE((v_source_permissions->>'delete_tenants')::boolean, can_delete_tenants),
    can_manage_billing = COALESCE((v_source_permissions->>'manage_billing')::boolean, can_manage_billing),
    can_access_all_data = COALESCE((v_source_permissions->>'access_all_data')::boolean, can_access_all_data),
    updated_by = cloned_by_param,
    updated_at = NOW()
  WHERE id = target_admin_id_param;

  -- Log the activity
  INSERT INTO public.system_admin_activity (admin_id, action, resource_type, resource_id, details, success)
  VALUES (
    cloned_by_param,
    'PERMISSIONS_CLONED',
    'system_admins',
    target_admin_id_param,
    jsonb_build_object(
      'source_admin_id', source_admin_id_param,
      'target_admin_id', target_admin_id_param,
      'cloned_permissions', v_source_permissions
    ),
    true
  );

  RETURN QUERY SELECT true, 'Permissions cloned successfully'::TEXT;
END;
$$;

-- 11. Get System Roles Function
CREATE OR REPLACE FUNCTION public.get_system_roles(
  include_inactive BOOLEAN DEFAULT false
) RETURNS TABLE (
  id UUID,
  name VARCHAR,
  display_name VARCHAR,
  display_name_ar VARCHAR,
  description TEXT,
  level INTEGER,
  is_system_role BOOLEAN,
  permissions JSONB,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    sr.id,
    sr.name::VARCHAR,
    sr.display_name::VARCHAR,
    sr.display_name_ar::VARCHAR,
    sr.description,
    sr.level,
    sr.is_system_role,
    sr.permissions,
    sr.is_active,
    sr.created_at
  FROM public.system_roles sr
  WHERE include_inactive OR sr.is_active = true
  ORDER BY sr.level DESC;
END;
$$;

-- 12. Get Permission Definitions Function
CREATE OR REPLACE FUNCTION public.get_permission_definitions(
  category_filter VARCHAR(50) DEFAULT NULL,
  include_inactive BOOLEAN DEFAULT false
) RETURNS TABLE (
  id UUID,
  key VARCHAR,
  name VARCHAR,
  name_ar VARCHAR,
  description TEXT,
  description_ar TEXT,
  category VARCHAR,
  category_ar VARCHAR,
  sort_order INTEGER,
  is_active BOOLEAN
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pd.id,
    pd.key::VARCHAR,
    pd.name::VARCHAR,
    pd.name_ar::VARCHAR,
    pd.description,
    pd.description_ar,
    pd.category::VARCHAR,
    pd.category_ar::VARCHAR,
    pd.sort_order,
    pd.is_active
  FROM public.permission_definitions pd
  WHERE 
    (category_filter IS NULL OR pd.category = category_filter)
    AND (include_inactive OR pd.is_active = true)
  ORDER BY pd.sort_order, pd.category, pd.name;
END;
$$;

-- =====================================================
-- GRANT EXECUTE PERMISSIONS
-- =====================================================

-- Original functions
GRANT EXECUTE ON FUNCTION public.update_admin_permissions(UUID, JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_admin_activity(UUID, VARCHAR, VARCHAR, UUID, JSONB, INET, TEXT, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_activity_log(UUID, VARCHAR, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_activity_count(UUID, VARCHAR, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_permissions(UUID) TO authenticated;

-- New functions
GRANT EXECUTE ON FUNCTION public.bulk_update_admin_status(UUID[], BOOLEAN, VARCHAR, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_permission_summary(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clone_admin_permissions(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_system_roles(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_permission_definitions(VARCHAR, BOOLEAN) TO authenticated;

-- Table permissions
GRANT SELECT ON public.system_roles TO authenticated;
GRANT SELECT ON public.permission_definitions TO authenticated;
