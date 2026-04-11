// =====================================================
// SYSTEM ADMIN TYPES
// =====================================================

export type AdminLevel = 'super_admin' | 'admin' | 'support'

export type AdminStatus = 'active' | 'suspended' | 'inactive' | 'pending'

export interface SystemAdmin {
  id: string
  auth_user_id: string
  full_name: string
  email: string
  phone?: string
  avatar_url?: string
  admin_level: AdminLevel
  permissions: AdminPermissions
  can_create_tenants: boolean
  can_delete_tenants: boolean
  can_manage_billing: boolean
  can_access_all_data: boolean
  mfa_enabled: boolean
  mfa_method?: string
  is_active: boolean
  status: AdminStatus
  last_login?: string
  last_active?: string
  login_count: number
  preferences: AdminPreferences
  notification_settings: NotificationSettings
  timezone: string
  notes?: string
  created_at: string
  updated_at: string
  deleted_at?: string
  assigned_tenant_ids?: string[]
  assigned_tenant_count?: number
}

export interface AdminPermissions {
  // Tenant Permissions
  'tenants.view': boolean
  'tenants.create': boolean
  'tenants.edit': boolean
  'tenants.delete': boolean
  'tenants.manage_settings': boolean
  // Template Permissions
  'templates.view': boolean
  'templates.create': boolean
  'templates.edit': boolean
  'templates.delete': boolean
  'templates.set_default': boolean
  // System Admin Permissions
  'system_admins.view': boolean
  'system_admins.create': boolean
  'system_admins.edit': boolean
  'system_admins.delete': boolean
  'system_admins.manage_permissions': boolean
  'system_admins.manage_security': boolean  // MFA and password management
  'system_admins.bulk_actions': boolean     // Bulk operations on admins
  'system_admins.manage_tenant_assignments': boolean  // Assign/unassign tenants to admins
  // User Permissions
  'users.view': boolean
  'users.create': boolean
  'users.edit': boolean
  'users.delete': boolean
  // Team Permissions
  'teams.view': boolean
  'teams.create': boolean
  'teams.edit': boolean
  'teams.delete': boolean
  // Ticket Permissions
  'tickets.view': boolean
  'tickets.manage': boolean
  'tickets.assign': boolean
  'tickets.delete': boolean
  // Analytics Permissions
  'analytics.view': boolean
  'analytics.export': boolean
  // Dashboard Permissions
  'dashboard.view': boolean
  // Billing Permissions
  'billing.view': boolean
  'billing.manage': boolean
  // Settings Permissions
  'settings.view': boolean
  'settings.edit': boolean
  // AI Settings Permissions (Global Admin)
  'ai_settings.view': boolean
  'ai_settings.edit_tiers': boolean
  'ai_settings.edit_channels': boolean
  'ai_settings.edit_providers': boolean
  // Activity Log Permissions
  'activity_logs.view': boolean
  'activity_logs.export': boolean
  // Audit Log Permissions
  'audit_logs.view': boolean
  'audit_logs.export': boolean
  // =====================================================
  // TENANT SETTINGS TAB PERMISSIONS (Requires tenants.edit)
  // These control access to specific tabs in tenant detail page
  // =====================================================
  'tenant_settings.users': boolean
  'tenant_settings.users_delete': boolean
  'tenant_settings.teams': boolean
  'tenant_settings.teams_delete': boolean
  'tenant_settings.tickets': boolean
  'tenant_settings.knowledge_base': boolean
  'tenant_settings.knowledge_base_delete': boolean
  'tenant_settings.integrations': boolean
  'tenant_settings.notifications': boolean
  'tenant_settings.landing_pages': boolean
  'tenant_settings.landing_pages_publish': boolean
  'tenant_settings.products': boolean
  'tenant_settings.products_delete': boolean
  'tenant_settings.categories': boolean
  'tenant_settings.categories_delete': boolean
  'tenant_settings.districts': boolean
  'tenant_settings.districts_delete': boolean
  'tenant_settings.priorities': boolean
  'tenant_settings.priorities_delete': boolean
  'tenant_settings.business_settings': boolean
  'tenant_settings.media': boolean
  'tenant_settings.media_delete': boolean
  'tenant_settings.escalations': boolean
  // AI Settings (Per-Tenant)
  'tenant_settings.ai_limits': boolean
  'tenant_settings.ai_limits_edit': boolean
  'tenant_settings.ai_channels': boolean
  'tenant_settings.ai_channels_edit': boolean
  'tenant_settings.ai_credentials': boolean
  'tenant_settings.ai_credentials_edit': boolean
  // Global Users (Cross-Tenant - NOT tenant-specific)
  'global_users.view': boolean
  'global_users.manage': boolean
  // Legacy permissions for backwards compatibility
  create_tenants?: boolean
  delete_tenants?: boolean
  manage_users?: boolean
  manage_billing?: boolean
  access_all_data?: boolean
  manage_system_settings?: boolean
  // Allow additional dynamic permissions
  [key: string]: boolean | undefined
}

export interface AdminPreferences {
  theme: 'light' | 'dark' | 'system'
  language: string
  dashboard_layout: string
  [key: string]: unknown
}

export interface NotificationSettings {
  email_notifications: boolean
  system_alerts: boolean
  tenant_activity: boolean
  [key: string]: boolean
}

export interface AdminActivity {
  id: string
  admin_id: string
  action: string
  resource_type?: string
  resource_id?: string
  details: Record<string, unknown>
  ip_address?: string
  user_agent?: string
  success: boolean
  error_message?: string
  created_at: string
}

export interface CreateSystemAdminRequest {
  auth_user_id?: string
  full_name: string
  email: string
  password?: string
  admin_level?: AdminLevel
  created_by?: string
}

export interface UpdateSystemAdminRequest {
  full_name?: string
  admin_level?: AdminLevel
  permissions?: Partial<AdminPermissions>
  is_active?: boolean
  status?: AdminStatus
}

export interface SystemAdminResponse {
  success: boolean
  admin_id?: string
  message: string
  data?: SystemAdmin
}

export interface ListSystemAdminsParams {
  include_inactive?: boolean
  admin_level_filter?: AdminLevel
}

export interface AdminActivityLogEntry {
  id: string
  admin_id: string
  admin_name: string
  admin_email: string
  action: string
  resource_type?: string
  resource_id?: string
  details: Record<string, unknown>
  ip_address?: string
  success: boolean
  error_message?: string
  created_at: string
}

export interface ActivityLogParams {
  admin_id?: string
  action?: string
  from_date?: string
  to_date?: string
  limit?: number
  offset?: number
}

export interface ActivityLogResponse {
  success: boolean
  data: AdminActivityLogEntry[]
  pagination: {
    total: number
    limit: number
    offset: number
    hasMore: boolean
  }
}

export interface AdminPermissionsResponse {
  success: boolean
  data: {
    admin_id: string
    admin_level: string
    permissions: AdminPermissions
    can_create_tenants: boolean
    can_delete_tenants: boolean
    can_manage_billing: boolean
    can_access_all_data: boolean
  }
}

export interface PermissionPreset {
  id: string
  name: string
  name_ar: string
  permissions: AdminPermissions
}

export const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: 'full_access',
    name: 'Full Access',
    name_ar: 'وصول كامل',
    permissions: {
      'tenants.view': true, 'tenants.create': true, 'tenants.edit': true, 'tenants.delete': true, 'tenants.manage_settings': true,
      'templates.view': true, 'templates.create': true, 'templates.edit': true, 'templates.delete': true, 'templates.set_default': true,
      'system_admins.view': true, 'system_admins.create': true, 'system_admins.edit': true, 'system_admins.delete': true, 'system_admins.manage_permissions': true, 'system_admins.manage_security': true, 'system_admins.bulk_actions': true, 'system_admins.manage_tenant_assignments': true,
      'users.view': true, 'users.create': true, 'users.edit': true, 'users.delete': true,
      'teams.view': true, 'teams.create': true, 'teams.edit': true, 'teams.delete': true,
      'tickets.view': true, 'tickets.manage': true, 'tickets.assign': true, 'tickets.delete': true,
      'analytics.view': true, 'analytics.export': true,
      'dashboard.view': true,
      'billing.view': true, 'billing.manage': true,
      'settings.view': true, 'settings.edit': true,
      'ai_settings.view': true, 'ai_settings.edit_tiers': true, 'ai_settings.edit_channels': true, 'ai_settings.edit_providers': true,
      'activity_logs.view': true, 'activity_logs.export': true,
      'audit_logs.view': true, 'audit_logs.export': true,
      'tenant_settings.users': true, 'tenant_settings.users_delete': true,
      'tenant_settings.teams': true, 'tenant_settings.teams_delete': true,
      'tenant_settings.tickets': true,
      'tenant_settings.knowledge_base': true, 'tenant_settings.knowledge_base_delete': true,
      'tenant_settings.integrations': true,
      'tenant_settings.notifications': true,
      'tenant_settings.landing_pages': true, 'tenant_settings.landing_pages_publish': true,
      'tenant_settings.products': true, 'tenant_settings.products_delete': true,
      'tenant_settings.categories': true, 'tenant_settings.categories_delete': true,
      'tenant_settings.districts': true, 'tenant_settings.districts_delete': true,
      'tenant_settings.priorities': true, 'tenant_settings.priorities_delete': true,
      'tenant_settings.business_settings': true,
      'tenant_settings.media': true, 'tenant_settings.media_delete': true,
      'tenant_settings.escalations': true,
      'tenant_settings.ai_limits': true, 'tenant_settings.ai_limits_edit': true,
      'tenant_settings.ai_channels': true, 'tenant_settings.ai_channels_edit': true,
      'tenant_settings.ai_credentials': true, 'tenant_settings.ai_credentials_edit': true,
      'global_users.view': true, 'global_users.manage': true,
    }
  },
  {
    id: 'standard',
    name: 'Standard Admin',
    name_ar: 'مسؤول قياسي',
    permissions: {
      'tenants.view': true, 'tenants.create': true, 'tenants.edit': true, 'tenants.delete': false, 'tenants.manage_settings': true,
      'templates.view': true, 'templates.create': true, 'templates.edit': true, 'templates.delete': false, 'templates.set_default': false,
      'system_admins.view': true, 'system_admins.create': false, 'system_admins.edit': false, 'system_admins.delete': false, 'system_admins.manage_permissions': false, 'system_admins.manage_security': false, 'system_admins.bulk_actions': false, 'system_admins.manage_tenant_assignments': false,
      'users.view': true, 'users.create': true, 'users.edit': true, 'users.delete': false,
      'teams.view': true, 'teams.create': true, 'teams.edit': true, 'teams.delete': false,
      'tickets.view': true, 'tickets.manage': true, 'tickets.assign': true, 'tickets.delete': false,
      'analytics.view': true, 'analytics.export': true,
      'dashboard.view': true,
      'billing.view': true, 'billing.manage': false,
      'settings.view': true, 'settings.edit': false,
      'ai_settings.view': true, 'ai_settings.edit_tiers': false, 'ai_settings.edit_channels': false, 'ai_settings.edit_providers': false,
      'activity_logs.view': true, 'activity_logs.export': false,
      'audit_logs.view': true, 'audit_logs.export': false,
      'tenant_settings.users': true, 'tenant_settings.users_delete': false,
      'tenant_settings.teams': true, 'tenant_settings.teams_delete': false,
      'tenant_settings.tickets': true,
      'tenant_settings.knowledge_base': true, 'tenant_settings.knowledge_base_delete': false,
      'tenant_settings.integrations': true,
      'tenant_settings.notifications': true,
      'tenant_settings.landing_pages': true, 'tenant_settings.landing_pages_publish': false,
      'tenant_settings.products': true, 'tenant_settings.products_delete': false,
      'tenant_settings.categories': true, 'tenant_settings.categories_delete': false,
      'tenant_settings.districts': true, 'tenant_settings.districts_delete': false,
      'tenant_settings.priorities': true, 'tenant_settings.priorities_delete': false,
      'tenant_settings.business_settings': true,
      'tenant_settings.media': true, 'tenant_settings.media_delete': false,
      'tenant_settings.escalations': false,
      'tenant_settings.ai_limits': true, 'tenant_settings.ai_limits_edit': false,
      'tenant_settings.ai_channels': true, 'tenant_settings.ai_channels_edit': false,
      'tenant_settings.ai_credentials': true, 'tenant_settings.ai_credentials_edit': false,
      'global_users.view': true, 'global_users.manage': false,
    }
  },
  {
    id: 'support',
    name: 'Support Staff',
    name_ar: 'دعم فني',
    permissions: {
      'tenants.view': true, 'tenants.create': false, 'tenants.edit': false, 'tenants.delete': false, 'tenants.manage_settings': false,
      'templates.view': true, 'templates.create': false, 'templates.edit': false, 'templates.delete': false, 'templates.set_default': false,
      'system_admins.view': false, 'system_admins.create': false, 'system_admins.edit': false, 'system_admins.delete': false, 'system_admins.manage_permissions': false, 'system_admins.manage_security': false, 'system_admins.bulk_actions': false, 'system_admins.manage_tenant_assignments': false,
      'users.view': true, 'users.create': false, 'users.edit': false, 'users.delete': false,
      'teams.view': true, 'teams.create': false, 'teams.edit': false, 'teams.delete': false,
      'tickets.view': true, 'tickets.manage': true, 'tickets.assign': true, 'tickets.delete': false,
      'analytics.view': true, 'analytics.export': false,
      'dashboard.view': true,
      'billing.view': false, 'billing.manage': false,
      'settings.view': false, 'settings.edit': false,
      'ai_settings.view': false, 'ai_settings.edit_tiers': false, 'ai_settings.edit_channels': false, 'ai_settings.edit_providers': false,
      'activity_logs.view': false, 'activity_logs.export': false,
      'audit_logs.view': false, 'audit_logs.export': false,
      'tenant_settings.users': false, 'tenant_settings.users_delete': false,
      'tenant_settings.teams': false, 'tenant_settings.teams_delete': false,
      'tenant_settings.tickets': false,
      'tenant_settings.knowledge_base': false, 'tenant_settings.knowledge_base_delete': false,
      'tenant_settings.integrations': false,
      'tenant_settings.notifications': false,
      'tenant_settings.landing_pages': false, 'tenant_settings.landing_pages_publish': false,
      'tenant_settings.products': false, 'tenant_settings.products_delete': false,
      'tenant_settings.categories': false, 'tenant_settings.categories_delete': false,
      'tenant_settings.districts': false, 'tenant_settings.districts_delete': false,
      'tenant_settings.priorities': false, 'tenant_settings.priorities_delete': false,
      'tenant_settings.business_settings': false,
      'tenant_settings.media': false, 'tenant_settings.media_delete': false,
      'tenant_settings.escalations': false,
      'tenant_settings.ai_limits': false, 'tenant_settings.ai_limits_edit': false,
      'tenant_settings.ai_channels': false, 'tenant_settings.ai_channels_edit': false,
      'tenant_settings.ai_credentials': false, 'tenant_settings.ai_credentials_edit': false,
      'global_users.view': true, 'global_users.manage': false,
    }
  },
  {
    id: 'read_only',
    name: 'Read Only',
    name_ar: 'قراءة فقط',
    permissions: {
      'tenants.view': true, 'tenants.create': false, 'tenants.edit': false, 'tenants.delete': false, 'tenants.manage_settings': false,
      'templates.view': true, 'templates.create': false, 'templates.edit': false, 'templates.delete': false, 'templates.set_default': false,
      'system_admins.view': false, 'system_admins.create': false, 'system_admins.edit': false, 'system_admins.delete': false, 'system_admins.manage_permissions': false, 'system_admins.manage_security': false, 'system_admins.bulk_actions': false, 'system_admins.manage_tenant_assignments': false,
      'users.view': true, 'users.create': false, 'users.edit': false, 'users.delete': false,
      'teams.view': true, 'teams.create': false, 'teams.edit': false, 'teams.delete': false,
      'tickets.view': true, 'tickets.manage': false, 'tickets.assign': false, 'tickets.delete': false,
      'analytics.view': true, 'analytics.export': false,
      'dashboard.view': true,
      'billing.view': false, 'billing.manage': false,
      'settings.view': false, 'settings.edit': false,
      'ai_settings.view': false, 'ai_settings.edit_tiers': false, 'ai_settings.edit_channels': false, 'ai_settings.edit_providers': false,
      'activity_logs.view': false, 'activity_logs.export': false,
      'audit_logs.view': false, 'audit_logs.export': false,
      'tenant_settings.users': false, 'tenant_settings.users_delete': false,
      'tenant_settings.teams': false, 'tenant_settings.teams_delete': false,
      'tenant_settings.tickets': false,
      'tenant_settings.knowledge_base': false, 'tenant_settings.knowledge_base_delete': false,
      'tenant_settings.integrations': false,
      'tenant_settings.notifications': false,
      'tenant_settings.landing_pages': false, 'tenant_settings.landing_pages_publish': false,
      'tenant_settings.products': false, 'tenant_settings.products_delete': false,
      'tenant_settings.categories': false, 'tenant_settings.categories_delete': false,
      'tenant_settings.districts': false, 'tenant_settings.districts_delete': false,
      'tenant_settings.priorities': false, 'tenant_settings.priorities_delete': false,
      'tenant_settings.business_settings': false,
      'tenant_settings.media': false, 'tenant_settings.media_delete': false,
      'tenant_settings.escalations': false,
      'tenant_settings.ai_limits': false, 'tenant_settings.ai_limits_edit': false,
      'tenant_settings.ai_channels': false, 'tenant_settings.ai_channels_edit': false,
      'tenant_settings.ai_credentials': false, 'tenant_settings.ai_credentials_edit': false,
      'global_users.view': false, 'global_users.manage': false,
    }
  }
]

export const PERMISSION_LABELS: Record<string, { en: string; ar: string; description: string; category: string }> = {
  // Tenant Permissions
  'tenants.view': { en: 'View Tenants', ar: 'عرض المستأجرين', description: 'View tenant list and details', category: 'tenants' },
  'tenants.create': { en: 'Create Tenants', ar: 'إنشاء مستأجرين', description: 'Create new tenant organizations', category: 'tenants' },
  'tenants.edit': { en: 'Edit Tenants', ar: 'تعديل المستأجرين', description: 'Edit tenant information', category: 'tenants' },
  'tenants.delete': { en: 'Delete Tenants', ar: 'حذف المستأجرين', description: 'Delete tenant organizations', category: 'tenants' },
  'tenants.manage_settings': { en: 'Manage Tenant Settings', ar: 'إدارة إعدادات المستأجرين', description: 'Manage tenant business settings', category: 'tenants' },
  // Template Permissions
  'templates.view': { en: 'View Templates', ar: 'عرض القوالب', description: 'View template list', category: 'templates' },
  'templates.create': { en: 'Create Templates', ar: 'إنشاء قوالب', description: 'Create new templates', category: 'templates' },
  'templates.edit': { en: 'Edit Templates', ar: 'تعديل القوالب', description: 'Edit existing templates', category: 'templates' },
  'templates.delete': { en: 'Delete Templates', ar: 'حذف القوالب', description: 'Delete templates', category: 'templates' },
  'templates.set_default': { en: 'Set Default Template', ar: 'تعيين القالب الافتراضي', description: 'Set a template as default', category: 'templates' },
  // System Admin Permissions
  'system_admins.view': { en: 'View System Admins', ar: 'عرض مسؤولي النظام', description: 'View system administrators', category: 'system_admins' },
  'system_admins.create': { en: 'Create System Admins', ar: 'إنشاء مسؤولي نظام', description: 'Create new system administrators', category: 'system_admins' },
  'system_admins.edit': { en: 'Edit System Admins', ar: 'تعديل مسؤولي النظام', description: 'Edit system administrator details', category: 'system_admins' },
  'system_admins.delete': { en: 'Delete System Admins', ar: 'حذف مسؤولي النظام', description: 'Revoke system administrator access', category: 'system_admins' },
  'system_admins.manage_permissions': { en: 'Manage Admin Permissions', ar: 'إدارة صلاحيات المسؤولين', description: 'Modify system administrator permissions', category: 'system_admins' },
  'system_admins.manage_security': { en: 'Manage Admin Security', ar: 'إدارة أمان المسؤولين', description: 'Manage MFA and password resets', category: 'system_admins' },
  'system_admins.bulk_actions': { en: 'Bulk Admin Actions', ar: 'إجراءات جماعية', description: 'Perform bulk operations on admins', category: 'system_admins' },
  'system_admins.manage_tenant_assignments': { en: 'Manage Tenant Assignments', ar: 'إدارة تعيين المستأجرين', description: 'Assign and unassign tenants to/from system admins', category: 'system_admins' },
  // User Permissions
  'users.view': { en: 'View Users', ar: 'عرض المستخدمين', description: 'View global users list', category: 'users' },
  'users.create': { en: 'Create Users', ar: 'إنشاء مستخدمين', description: 'Create new users', category: 'users' },
  'users.edit': { en: 'Edit Users', ar: 'تعديل المستخدمين', description: 'Edit user information', category: 'users' },
  'users.delete': { en: 'Delete Users', ar: 'حذف المستخدمين', description: 'Delete users', category: 'users' },
  // Team Permissions
  'teams.view': { en: 'View Teams', ar: 'عرض الفرق', description: 'View teams list', category: 'teams' },
  'teams.create': { en: 'Create Teams', ar: 'إنشاء فرق', description: 'Create new teams', category: 'teams' },
  'teams.edit': { en: 'Edit Teams', ar: 'تعديل الفرق', description: 'Edit team information', category: 'teams' },
  'teams.delete': { en: 'Delete Teams', ar: 'حذف الفرق', description: 'Delete teams', category: 'teams' },
  // Ticket Permissions
  'tickets.view': { en: 'View Tickets', ar: 'عرض التذاكر', description: 'View tickets across tenants', category: 'tickets' },
  'tickets.manage': { en: 'Manage Tickets', ar: 'إدارة التذاكر', description: 'Update and manage tickets', category: 'tickets' },
  'tickets.assign': { en: 'Assign Tickets', ar: 'تعيين التذاكر', description: 'Assign tickets to agents', category: 'tickets' },
  'tickets.delete': { en: 'Delete Tickets', ar: 'حذف التذاكر', description: 'Delete tickets', category: 'tickets' },
  // Analytics Permissions
  'analytics.view': { en: 'View Analytics', ar: 'عرض التحليلات', description: 'View analytics dashboards', category: 'analytics' },
  'analytics.export': { en: 'Export Analytics', ar: 'تصدير التحليلات', description: 'Export analytics data', category: 'analytics' },
  // Dashboard Permissions
  'dashboard.view': { en: 'View Dashboard', ar: 'عرض لوحة التحكم', description: 'View the main dashboard', category: 'dashboard' },
  // Billing Permissions
  'billing.view': { en: 'View Billing', ar: 'عرض الفواتير', description: 'View billing information', category: 'billing' },
  'billing.manage': { en: 'Manage Billing', ar: 'إدارة الفواتير', description: 'Manage billing and subscriptions', category: 'billing' },
  // Settings Permissions
  'settings.view': { en: 'View Settings', ar: 'عرض الإعدادات', description: 'View system settings', category: 'settings' },
  'settings.edit': { en: 'Edit Settings', ar: 'تعديل الإعدادات', description: 'Edit system settings', category: 'settings' },
  // AI Settings Permissions (Global Admin)
  'ai_settings.view': { en: 'View AI Settings', ar: 'عرض إعدادات الذكاء الاصطناعي', description: 'View global AI settings (tiers, channels)', category: 'ai_settings' },
  'ai_settings.edit_tiers': { en: 'Edit Subscription Tiers', ar: 'تعديل باقات الاشتراك', description: 'Edit AI limits for subscription tiers', category: 'ai_settings' },
  'ai_settings.edit_channels': { en: 'Edit Channel Defaults', ar: 'تعديل إعدادات القنوات', description: 'Edit default AI behavior per channel', category: 'ai_settings' },
  'ai_settings.edit_providers': { en: 'Edit AI Providers', ar: 'تعديل مزودي الذكاء الاصطناعي', description: 'Manage global AI provider configurations', category: 'ai_settings' },
  // Activity Log Permissions
  'activity_logs.view': { en: 'View Activity Logs', ar: 'عرض سجل النشاط', description: 'View system activity logs', category: 'activity_logs' },
  'activity_logs.export': { en: 'Export Activity Logs', ar: 'تصدير سجل النشاط', description: 'Export activity logs', category: 'activity_logs' },
  // =====================================================
  // TENANT SETTINGS TAB PERMISSIONS (Requires tenants.edit)
  // =====================================================
  'tenant_settings.users': { en: 'Users Tab', ar: 'تبويب المستخدمين', description: 'Access user management in tenant settings', category: 'tenant_settings' },
  'tenant_settings.users_delete': { en: 'Delete Tenant Users', ar: 'حذف مستخدمي المستأجر', description: 'Delete users from tenant', category: 'tenant_settings' },
  'tenant_settings.teams': { en: 'Teams Tab', ar: 'تبويب الفرق', description: 'Access team management in tenant settings', category: 'tenant_settings' },
  'tenant_settings.teams_delete': { en: 'Delete Tenant Teams', ar: 'حذف فرق المستأجر', description: 'Delete teams from tenant', category: 'tenant_settings' },
  'tenant_settings.tickets': { en: 'Tickets Tab', ar: 'تبويب التذاكر', description: 'Access ticket settings in tenant', category: 'tenant_settings' },
  'tenant_settings.knowledge_base': { en: 'Knowledge Base Tab', ar: 'تبويب قاعدة المعرفة', description: 'Access knowledge base in tenant settings', category: 'tenant_settings' },
  'tenant_settings.knowledge_base_delete': { en: 'Delete KB Articles', ar: 'حذف مقالات قاعدة المعرفة', description: 'Delete knowledge base articles', category: 'tenant_settings' },
  'tenant_settings.integrations': { en: 'Integrations Tab', ar: 'تبويب التكاملات', description: 'Access integrations in tenant settings', category: 'tenant_settings' },
  'tenant_settings.notifications': { en: 'Notifications Tab', ar: 'تبويب الإشعارات', description: 'Access notification settings in tenant', category: 'tenant_settings' },
  'tenant_settings.landing_pages': { en: 'Landing Pages Tab', ar: 'تبويب صفحات الهبوط', description: 'Access landing page editor in tenant settings', category: 'tenant_settings' },
  'tenant_settings.landing_pages_publish': { en: 'Publish Landing Pages', ar: 'نشر صفحات الهبوط', description: 'Publish/unpublish tenant landing pages', category: 'tenant_settings' },
  'tenant_settings.products': { en: 'Products Tab', ar: 'تبويب المنتجات', description: 'Access product catalog in tenant settings', category: 'tenant_settings' },
  'tenant_settings.products_delete': { en: 'Delete Products', ar: 'حذف المنتجات', description: 'Delete products from tenant catalog', category: 'tenant_settings' },
  'tenant_settings.categories': { en: 'Service Catalog Tab', ar: 'تبويب كتالوج الخدمات', description: 'Access service categories in tenant settings', category: 'tenant_settings' },
  'tenant_settings.categories_delete': { en: 'Delete Categories', ar: 'حذف الفئات', description: 'Delete service categories', category: 'tenant_settings' },
  'tenant_settings.districts': { en: 'Districts Tab', ar: 'تبويب المناطق', description: 'Access geographic districts in tenant settings', category: 'tenant_settings' },
  'tenant_settings.districts_delete': { en: 'Delete Districts', ar: 'حذف المناطق', description: 'Delete geographic districts', category: 'tenant_settings' },
  'tenant_settings.priorities': { en: 'Priorities Settings', ar: 'إعدادات الأولويات', description: 'Manage ticket priorities in tenant', category: 'tenant_settings' },
  'tenant_settings.priorities_delete': { en: 'Delete Priorities', ar: 'حذف الأولويات', description: 'Delete ticket priorities', category: 'tenant_settings' },
  'tenant_settings.business_settings': { en: 'Business Settings Tab', ar: 'تبويب إعدادات العمل', description: 'Access business settings (holidays, working hours)', category: 'tenant_settings' },
  'tenant_settings.media': { en: 'Media Tab', ar: 'تبويب الوسائط', description: 'Access media library in tenant settings', category: 'tenant_settings' },
  'tenant_settings.media_delete': { en: 'Delete Media', ar: 'حذف الوسائط', description: 'Delete media files from tenant library', category: 'tenant_settings' },
  'tenant_settings.escalations': { en: 'Escalation Rules Tab', ar: 'تبويب قواعد التصعيد', description: 'Access escalation rules in tenant settings', category: 'tenant_settings' },
  // AI Settings (Per-Tenant)
  'tenant_settings.ai_limits': { en: 'AI Limits Tab', ar: 'تبويب حدود الذكاء الاصطناعي', description: 'View AI limits for tenant', category: 'tenant_settings' },
  'tenant_settings.ai_limits_edit': { en: 'Edit AI Limits', ar: 'تعديل حدود الذكاء الاصطناعي', description: 'Edit AI quota and feature overrides', category: 'tenant_settings' },
  'tenant_settings.ai_channels': { en: 'AI Channels Tab', ar: 'تبويب قنوات الذكاء الاصطناعي', description: 'View AI channel settings for tenant', category: 'tenant_settings' },
  'tenant_settings.ai_channels_edit': { en: 'Edit AI Channels', ar: 'تعديل قنوات الذكاء الاصطناعي', description: 'Edit AI behavior per channel for tenant', category: 'tenant_settings' },
  'tenant_settings.ai_credentials': { en: 'AI Credentials Tab', ar: 'تبويب مفاتيح API', description: 'View tenant AI API keys', category: 'tenant_settings' },
  'tenant_settings.ai_credentials_edit': { en: 'Edit AI Credentials', ar: 'تعديل مفاتيح API', description: 'Add/delete tenant AI API keys', category: 'tenant_settings' },
  // Global Users Permissions (NOT tenant-specific)
  'global_users.view': { en: 'View Global Users', ar: 'عرض المستخدمين العامين', description: 'View users across all tenants', category: 'global_users' },
  'global_users.manage': { en: 'Manage Global Users', ar: 'إدارة المستخدمين العامين', description: 'Manage users across all tenants', category: 'global_users' },
}

export const PERMISSION_CATEGORIES: Record<string, { en: string; ar: string }> = {
  tenants: { en: 'Tenants', ar: 'المستأجرين' },
  templates: { en: 'Templates', ar: 'القوالب' },
  system_admins: { en: 'System Admins', ar: 'مسؤولو النظام' },
  users: { en: 'Users', ar: 'المستخدمين' },
  teams: { en: 'Teams', ar: 'الفرق' },
  tickets: { en: 'Tickets', ar: 'التذاكر' },
  analytics: { en: 'Analytics', ar: 'التحليلات' },
  dashboard: { en: 'Dashboard', ar: 'لوحة التحكم' },
  billing: { en: 'Billing', ar: 'الفواتير' },
  settings: { en: 'Settings', ar: 'الإعدادات' },
  ai_settings: { en: 'AI Settings', ar: 'إعدادات الذكاء الاصطناعي' },
  activity_logs: { en: 'Activity Logs', ar: 'سجل النشاط' },
  tenant_settings: { en: 'Tenant Settings Tabs', ar: 'تبويبات إعدادات المستأجر' },
  global_users: { en: 'Global Users', ar: 'المستخدمين العامين' },
}

export interface TenantAssignment {
  id: string
  tenant_id: string
  tenant_name: string
  tenant_subdomain: string
  tenant_plan: string
  tenant_status: string
  assigned_by: string
  assigned_by_name?: string
  assigned_at: string
  notes?: string
}

export const ACTION_LABELS: Record<string, { en: string; ar: string }> = {
  SYSTEM_ADMIN_CREATED: { en: 'Admin Created', ar: 'تم إنشاء مسؤول' },
  SYSTEM_ADMIN_UPDATED: { en: 'Admin Updated', ar: 'تم تحديث مسؤول' },
  SYSTEM_ADMIN_REVOKED: { en: 'Admin Revoked', ar: 'تم إلغاء صلاحيات مسؤول' },
  PERMISSIONS_UPDATED: { en: 'Permissions Updated', ar: 'تم تحديث الصلاحيات' },
  PERMISSIONS_CLONED: { en: 'Permissions Cloned', ar: 'تم نسخ الصلاحيات' },
  PASSWORD_RESET: { en: 'Password Reset', ar: 'إعادة تعيين كلمة المرور' },
  MFA_UPDATED: { en: 'MFA Updated', ar: 'تحديث المصادقة الثنائية' },
  BULK_ACTIVATE: { en: 'Bulk Activate', ar: 'تفعيل جماعي' },
  BULK_SUSPEND: { en: 'Bulk Suspend', ar: 'تعليق جماعي' },
  BULK_DELETE: { en: 'Bulk Delete', ar: 'حذف جماعي' },
  BULK_STATUS_UPDATE: { en: 'Bulk Status Update', ar: 'تحديث حالة جماعي' },
  TENANTS_ASSIGNED: { en: 'Tenants Assigned', ar: 'تم تعيين مستأجرين' },
  TENANTS_UNASSIGNED: { en: 'Tenants Unassigned', ar: 'تم إلغاء تعيين مستأجرين' },
  LOGIN: { en: 'Login', ar: 'تسجيل دخول' },
  LOGOUT: { en: 'Logout', ar: 'تسجيل خروج' },
}
