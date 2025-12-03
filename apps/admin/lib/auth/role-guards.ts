// =====================================================
// HSA ROLE GUARDS
// =====================================================
// Role validation and guard functions for RBAC
// =====================================================

import type { UserRole } from './route-config'
import { hasPermission, type Permission } from './permissions'

/**
 * Role hierarchy for comparison
 * Higher number = more privileges
 */
export const ROLE_HIERARCHY: Record<UserRole, number> = {
  system_admin: 4,
  support_manager: 3,
  support_agent: 2,
  customer: 1,
}

/**
 * Check if role A can manage role B
 * (can only manage roles with lower hierarchy)
 */
export function canManageRole(managerRole: UserRole | string, targetRole: UserRole | string): boolean {
  const managerWeight = ROLE_HIERARCHY[managerRole as UserRole] || 0
  const targetWeight = ROLE_HIERARCHY[targetRole as UserRole] || 0
  return managerWeight > targetWeight
}

/**
 * Check if user is at least a certain role level
 */
export function isAtLeastRole(userRole: UserRole | string, minimumRole: UserRole): boolean {
  const userWeight = ROLE_HIERARCHY[userRole as UserRole] || 0
  const minimumWeight = ROLE_HIERARCHY[minimumRole] || 0
  return userWeight >= minimumWeight
}

/**
 * Get role weight/level
 */
export function getRoleWeight(role: UserRole | string): number {
  return ROLE_HIERARCHY[role as UserRole] || 0
}

/**
 * Check if role is staff (not a customer)
 */
export function isStaffRole(role: UserRole | string): boolean {
  return ['system_admin', 'support_manager', 'support_agent'].includes(role)
}

/**
 * Check if role has management capabilities
 */
export function isManagerRole(role: UserRole | string): boolean {
  return ['system_admin', 'support_manager'].includes(role)
}

/**
 * Check if role is system admin
 */
export function isSystemAdmin(role: UserRole | string): boolean {
  return role === 'system_admin'
}

/**
 * Guard options for permission checking
 */
export interface GuardOptions {
  roles?: UserRole[]
  permissions?: Permission[]
  requireAll?: boolean
  minimumRole?: UserRole
}

/**
 * Check if user passes guard conditions
 */
export function checkGuard(userRole: UserRole | string | undefined, options: GuardOptions): boolean {
  if (!userRole) return false

  const { roles, permissions, requireAll = false, minimumRole } = options

  // Check minimum role requirement
  if (minimumRole && !isAtLeastRole(userRole, minimumRole)) {
    return false
  }

  // Check roles
  if (roles && roles.length > 0) {
    if (!roles.includes(userRole as UserRole)) {
      return false
    }
  }

  // Check permissions
  if (permissions && permissions.length > 0) {
    if (requireAll) {
      return permissions.every(p => hasPermission(userRole, p))
    } else {
      return permissions.some(p => hasPermission(userRole, p))
    }
  }

  return true
}

/**
 * Get roles that a given role can manage (create, edit, delete)
 */
export function getManageableRoles(managerRole: UserRole | string): UserRole[] {
  const roles: UserRole[] = ['customer', 'support_agent', 'support_manager', 'system_admin']
  return roles.filter(role => canManageRole(managerRole, role))
}

/**
 * Get assignable roles for user creation/editing
 * Managers can only assign roles below their level
 */
export function getAssignableRoles(assignerRole: UserRole | string): UserRole[] {
  switch (assignerRole) {
    case 'system_admin':
      return ['customer', 'support_agent', 'support_manager'] // Can't create other system admins via normal flow
    case 'support_manager':
      return ['customer', 'support_agent']
    default:
      return []
  }
}

/**
 * Format role for display (Arabic)
 */
export function formatRoleLabel(role: UserRole | string): string {
  const labels: Record<string, string> = {
    system_admin: 'مسؤول النظام',
    support_manager: 'مدير الدعم',
    support_agent: 'وكيل الدعم',
    customer: 'عميل',
  }
  return labels[role] || role
}

/**
 * Get role badge variant for UI
 */
export function getRoleBadgeVariant(role: UserRole | string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (role) {
    case 'system_admin':
      return 'destructive'
    case 'support_manager':
      return 'default'
    case 'support_agent':
      return 'secondary'
    case 'customer':
      return 'outline'
    default:
      return 'outline'
  }
}
