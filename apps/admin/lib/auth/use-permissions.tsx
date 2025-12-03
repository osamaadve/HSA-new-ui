'use client'

// =====================================================
// HSA USE PERMISSIONS HOOK
// =====================================================
// React hook for checking permissions in components
// =====================================================

import { useMemo } from 'react'
import { useAuth } from '@/app/providers'
import { 
  hasPermission, 
  hasAllPermissions, 
  hasAnyPermission, 
  getPermissionsForRole,
  type Permission 
} from './permissions'
import { 
  canManageRole, 
  isAtLeastRole, 
  isStaffRole,
  isManagerRole,
  isSystemAdmin,
  ROLE_HIERARCHY,
  getManageableRoles,
  getAssignableRoles,
  formatRoleLabel,
} from './role-guards'
import type { UserRole } from './route-config'

export interface UsePermissionsReturn {
  // Current role info
  role: UserRole
  roleLevel: number
  roleLabel: string
  
  // Permission checks
  can: (permission: Permission) => boolean
  canAll: (permissions: Permission[]) => boolean
  canAny: (permissions: Permission[]) => boolean
  
  // Role checks
  isAtLeast: (minimumRole: UserRole) => boolean
  canManage: (targetRole: UserRole) => boolean
  
  // All permissions for current role
  permissions: Permission[]
  
  // Role management
  manageableRoles: UserRole[]
  assignableRoles: UserRole[]
  
  // Convenience booleans
  isSystemAdmin: boolean
  isManager: boolean
  isAgent: boolean
  isCustomer: boolean
  isStaff: boolean
}

export function usePermissions(): UsePermissionsReturn {
  const { user } = useAuth()
  const role = (user?.role || 'customer') as UserRole

  return useMemo(() => ({
    // Current role info
    role,
    roleLevel: ROLE_HIERARCHY[role] || 0,
    roleLabel: formatRoleLabel(role),
    
    // Permission checks
    can: (permission: Permission) => hasPermission(role, permission),
    canAll: (permissions: Permission[]) => hasAllPermissions(role, permissions),
    canAny: (permissions: Permission[]) => hasAnyPermission(role, permissions),
    
    // Role checks
    isAtLeast: (minimumRole: UserRole) => isAtLeastRole(role, minimumRole),
    canManage: (targetRole: UserRole) => canManageRole(role, targetRole),
    
    // All permissions for current role
    permissions: getPermissionsForRole(role),
    
    // Role management
    manageableRoles: getManageableRoles(role),
    assignableRoles: getAssignableRoles(role),
    
    // Convenience booleans
    isSystemAdmin: isSystemAdmin(role),
    isManager: isManagerRole(role),
    isAgent: role === 'support_agent',
    isCustomer: role === 'customer',
    isStaff: isStaffRole(role),
  }), [role])
}

// Re-export types for convenience
export type { Permission } from './permissions'
export type { UserRole } from './route-config'
