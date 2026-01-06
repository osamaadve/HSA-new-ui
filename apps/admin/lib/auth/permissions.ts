// =====================================================
// HSA PERMISSION DEFINITIONS
// =====================================================
// Granular permissions for feature-level access control
// =====================================================

import type { UserRole } from './route-config'

/**
 * Permission keys for fine-grained access control
 */
export const PERMISSIONS: Record<string, readonly UserRole[]> = {
  // Ticket permissions
  'tickets.create': ['system_admin', 'support_manager', 'support_agent', 'customer'],
  'tickets.read': ['system_admin', 'support_manager', 'support_agent', 'customer'],
  'tickets.read_all': ['system_admin', 'support_manager', 'support_agent'],
  'tickets.read_own': ['customer'],
  'tickets.update': ['system_admin', 'support_manager', 'support_agent'],
  'tickets.delete': ['system_admin', 'support_manager'],
  'tickets.assign': ['system_admin', 'support_manager'],
  'tickets.claim': ['system_admin', 'support_manager', 'support_agent'],
  'tickets.escalate': ['system_admin', 'support_manager', 'support_agent'],
  'tickets.transfer': ['system_admin', 'support_manager'],
  'tickets.close': ['system_admin', 'support_manager', 'support_agent'],

  // User management permissions
  'users.create': ['system_admin', 'support_manager'],
  'users.read': ['system_admin', 'support_manager'],
  'users.update': ['system_admin', 'support_manager'],
  'users.delete': ['system_admin'],
  'users.invite': ['system_admin', 'support_manager'],
  'users.change_role': ['system_admin', 'support_manager'],
  'users.deactivate': ['system_admin', 'support_manager'],

  // Team permissions
  'teams.create': ['system_admin', 'support_manager'],
  'teams.read': ['system_admin', 'support_manager', 'support_agent'],
  'teams.update': ['system_admin', 'support_manager'],
  'teams.delete': ['system_admin', 'support_manager'],
  'teams.manage_members': ['system_admin', 'support_manager'],

  // Analytics permissions
  'analytics.read': ['system_admin', 'support_manager'],
  'analytics.read_own': ['support_agent'],
  'analytics.export': ['system_admin', 'support_manager'],

  // Settings permissions
  'settings.read': ['system_admin', 'support_manager'],
  'settings.update': ['system_admin', 'support_manager'],
  'settings.update_critical': ['system_admin'],

  // Tenant permissions (system admin only)
  'tenants.create': ['system_admin'],
  'tenants.read': ['system_admin'],
  'tenants.update': ['system_admin'],
  'tenants.delete': ['system_admin'],
  'tenants.manage_users': ['system_admin'],

  // Template permissions (system admin only)
  'templates.create': ['system_admin'],
  'templates.read': ['system_admin'],
  'templates.update': ['system_admin'],
  'templates.delete': ['system_admin'],

  // Knowledge base permissions
  'knowledge.read': ['system_admin', 'support_manager', 'support_agent'],
  'knowledge.create': ['system_admin', 'support_manager'],
  'knowledge.update': ['system_admin', 'support_manager'],
  'knowledge.delete': ['system_admin', 'support_manager'],

  // Queue permissions
  'queue.read': ['system_admin', 'support_manager', 'support_agent'],
  'queue.claim': ['system_admin', 'support_manager', 'support_agent'],

  // System admin permissions
  'system.access': ['system_admin'],
  'system.users': ['system_admin'],
  'system.settings': ['system_admin'],
  'system.audit_logs': ['system_admin'],
}

export type Permission = string

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: UserRole | string, permission: Permission): boolean {
  const allowedRoles = PERMISSIONS[permission]
  return allowedRoles?.includes(role as UserRole) ?? false
}

/**
 * Check if a role has all specified permissions
 */
export function hasAllPermissions(role: UserRole | string, permissions: Permission[]): boolean {
  return permissions.every(p => hasPermission(role, p))
}

/**
 * Check if a role has any of the specified permissions
 */
export function hasAnyPermission(role: UserRole | string, permissions: Permission[]): boolean {
  return permissions.some(p => hasPermission(role, p))
}

/**
 * Get all permissions for a role
 */
export function getPermissionsForRole(role: UserRole | string): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[])
    .filter(permission => PERMISSIONS[permission].includes(role as UserRole))
}

/**
 * Get all roles that have a specific permission
 */
export function getRolesWithPermission(permission: Permission): readonly UserRole[] {
  return PERMISSIONS[permission] || []
}
