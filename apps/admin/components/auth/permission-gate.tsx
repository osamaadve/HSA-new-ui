'use client'

// =====================================================
// HSA PERMISSION GATE COMPONENT
// =====================================================
// Declarative component for conditional rendering based on permissions
// =====================================================

import { type ReactNode } from 'react'
import { usePermissions } from '@/lib/auth/use-permissions'
import type { Permission } from '@/lib/auth/permissions'
import type { UserRole } from '@/lib/auth/route-config'

interface PermissionGateProps {
  children: ReactNode
  fallback?: ReactNode
  
  // Permission-based
  permission?: Permission
  permissions?: Permission[]
  requireAll?: boolean
  
  // Role-based
  roles?: UserRole[]
  minimumRole?: UserRole
}

/**
 * PermissionGate - Conditionally render children based on permissions/roles
 * 
 * @example
 * // Single permission
 * <PermissionGate permission="users.create">
 *   <Button>Create User</Button>
 * </PermissionGate>
 * 
 * @example
 * // Multiple permissions (any)
 * <PermissionGate permissions={['users.create', 'users.update']} requireAll={false}>
 *   <UserForm />
 * </PermissionGate>
 * 
 * @example
 * // Role-based
 * <PermissionGate roles={['system_admin', 'support_manager']}>
 *   <AdminPanel />
 * </PermissionGate>
 * 
 * @example
 * // Minimum role level
 * <PermissionGate minimumRole="support_agent" fallback={<UpgradePrompt />}>
 *   <AgentDashboard />
 * </PermissionGate>
 */
export function PermissionGate({
  children,
  fallback = null,
  permission,
  permissions,
  requireAll = true,
  roles,
  minimumRole,
}: PermissionGateProps) {
  const { can, canAll, canAny, isAtLeast, role } = usePermissions()

  let hasAccess = true

  // Check single permission
  if (permission) {
    hasAccess = hasAccess && can(permission)
  }

  // Check multiple permissions
  if (permissions && permissions.length > 0) {
    hasAccess = hasAccess && (requireAll ? canAll(permissions) : canAny(permissions))
  }

  // Check roles
  if (roles && roles.length > 0) {
    hasAccess = hasAccess && roles.includes(role)
  }

  // Check minimum role
  if (minimumRole) {
    hasAccess = hasAccess && isAtLeast(minimumRole)
  }

  if (!hasAccess) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

/**
 * Inverse gate - show content only when user DOESN'T have permission
 */
export function PermissionDeny({
  children,
  fallback = null,
  permission,
  permissions,
  requireAll = true,
  roles,
  minimumRole,
}: PermissionGateProps) {
  const { can, canAll, canAny, isAtLeast, role } = usePermissions()

  let hasAccess = true

  if (permission) {
    hasAccess = hasAccess && can(permission)
  }

  if (permissions && permissions.length > 0) {
    hasAccess = hasAccess && (requireAll ? canAll(permissions) : canAny(permissions))
  }

  if (roles && roles.length > 0) {
    hasAccess = hasAccess && roles.includes(role)
  }

  if (minimumRole) {
    hasAccess = hasAccess && isAtLeast(minimumRole)
  }

  // Inverse logic - show when user doesn't have access
  if (hasAccess) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

/**
 * HOC version for wrapping entire components
 */
export function withPermission<P extends object>(
  Component: React.ComponentType<P>,
  options: Omit<PermissionGateProps, 'children'>
) {
  return function WrappedComponent(props: P) {
    return (
      <PermissionGate {...options}>
        <Component {...props} />
      </PermissionGate>
    )
  }
}
