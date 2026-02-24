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
}

export interface AdminPermissions {
  create_tenants: boolean
  delete_tenants: boolean
  manage_users: boolean
  manage_billing: boolean
  access_all_data: boolean
  manage_system_settings: boolean
  [key: string]: boolean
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

