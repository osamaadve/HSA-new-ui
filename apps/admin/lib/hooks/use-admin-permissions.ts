'use client'

// =====================================================
// SYSTEM ADMIN PERMISSIONS HOOK
// =====================================================
// Hook for checking granular system admin permissions
// Uses cached permissions from AdminPermissionsContext
// Single DB fetch, shared across all components
// =====================================================

import { useCallback, useMemo } from 'react'
import { useAdminPermissionsContext } from '@/lib/contexts/admin-permissions-context'
import type { AdminPermissions, SystemAdmin } from '@/lib/types/system-admin'

export type PermissionKey = keyof AdminPermissions

export interface UseAdminPermissionsReturn {
  /** Check if user has a specific permission */
  hasPermission: (permission: PermissionKey) => boolean
  /** Check if user has ANY of the specified permissions */
  hasAnyPermission: (permissions: PermissionKey[]) => boolean
  /** Check if user has ALL of the specified permissions */
  hasAllPermissions: (permissions: PermissionKey[]) => boolean
  /** Check permission with resource.action pattern */
  canPerformAction: (action: string, resource: string) => boolean
  /** Check if user can access a specific route */
  canAccessRoute: (route: string) => boolean
  /** Current user's permissions object */
  permissions: Partial<AdminPermissions> | null
  /** Current user's admin level */
  adminLevel: string | null
  /** Current admin data */
  currentAdmin: SystemAdmin | null
  /** Whether permissions are still loading */
  isLoading: boolean
  /** Whether the current user is a system admin */
  isSystemAdmin: boolean
  /** Assigned tenant IDs (null = super admin / all access, [] = none, [...] = specific) */
  assignedTenantIds: string[] | null
  /** Check if admin has access to a specific tenant */
  hasTenantAccess: (tenantId: string) => boolean
  /** Refresh permissions from database */
  refreshPermissions: () => Promise<void>
}

// Route to permission mapping
const ROUTE_PERMISSIONS: Record<string, PermissionKey | PermissionKey[]> = {
  // Main routes
  '/dashboard': 'dashboard.view',
  '/tenants': 'tenants.view',
  '/tenants/new': 'tenants.create',
  '/templates': 'templates.view',
  '/templates/new': 'templates.create',
  '/system-admins': 'system_admins.view',
  '/users': 'global_users.view',
  '/analytics': 'analytics.view',
  '/billing': 'billing.view',
  '/settings': 'settings.view',
  '/activity-logs': 'activity_logs.view',
  '/audit-logs': 'audit_logs.view',
  // Ticket routes
  '/tickets': 'tickets.view',
  // Team routes
  '/teams': 'teams.view',
}

export function useAdminPermissions(): UseAdminPermissionsReturn {
  // Use cached permissions from context (single DB fetch, shared state)
  const { currentAdmin, isLoading, refreshPermissions } = useAdminPermissionsContext()

  // Check if user has a specific permission
  const hasPermission = useCallback((permission: PermissionKey): boolean => {
    if (!currentAdmin?.permissions) return false

    // Super admin with can_access_all_data has all permissions
    if (currentAdmin.admin_level === 'super_admin' && currentAdmin.can_access_all_data) {
      return true
    }

    return currentAdmin.permissions[permission] === true
  }, [currentAdmin])

  // Check if user has ANY of the specified permissions
  const hasAnyPermission = useCallback((permissions: PermissionKey[]): boolean => {
    return permissions.some(p => hasPermission(p))
  }, [hasPermission])

  // Check if user has ALL of the specified permissions
  const hasAllPermissions = useCallback((permissions: PermissionKey[]): boolean => {
    return permissions.every(p => hasPermission(p))
  }, [hasPermission])

  // Check permission with resource.action pattern
  const canPerformAction = useCallback((action: string, resource: string): boolean => {
    const permission = `${resource}.${action}` as PermissionKey

    // For destructive actions (delete), also require view permission
    if (action === 'delete') {
      const viewPermission = `${resource}.view` as PermissionKey
      return hasPermission(permission) && hasPermission(viewPermission)
    }

    // For edit/manage actions, require view permission
    if (action === 'edit' || action === 'manage') {
      const viewPermission = `${resource}.view` as PermissionKey
      return hasPermission(permission) && hasPermission(viewPermission)
    }

    return hasPermission(permission)
  }, [hasPermission])

  // Check if user can access a specific route
  const canAccessRoute = useCallback((route: string): boolean => {
    // Find matching route pattern
    const routeKey = Object.keys(ROUTE_PERMISSIONS).find(key => {
      if (key === route) return true
      // Handle dynamic routes (e.g., /tenants/[id])
      if (route.startsWith(key) && (route === key || route[key.length] === '/')) {
        return true
      }
      return false
    })

    if (!routeKey) return true // No restriction defined

    const requiredPermissions = ROUTE_PERMISSIONS[routeKey]

    if (Array.isArray(requiredPermissions)) {
      return hasAnyPermission(requiredPermissions)
    }

    return hasPermission(requiredPermissions)
  }, [hasPermission, hasAnyPermission])

  // Memoized values
  const permissions = useMemo(() => {
    return currentAdmin?.permissions ?? null
  }, [currentAdmin])

  const adminLevel = useMemo(() => {
    return currentAdmin?.admin_level ?? null
  }, [currentAdmin])

  const isSystemAdmin = useMemo(() => {
    return !!currentAdmin && currentAdmin.is_active
  }, [currentAdmin])

  const assignedTenantIds = useMemo(() => {
    if (!currentAdmin) return null
    // Super admins see all tenants
    if (currentAdmin.admin_level === 'super_admin') return null
    return currentAdmin.assigned_tenant_ids ?? []
  }, [currentAdmin])

  const hasTenantAccess = useCallback((tenantId: string): boolean => {
    // null means super admin — full access
    if (assignedTenantIds === null) return true
    return assignedTenantIds.includes(tenantId)
  }, [assignedTenantIds])

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canPerformAction,
    canAccessRoute,
    permissions,
    adminLevel,
    currentAdmin,
    isLoading,
    isSystemAdmin,
    assignedTenantIds,
    hasTenantAccess,
    refreshPermissions,
  }
}

// Re-export the permission key type for convenience
export type { AdminPermissions } from '@/lib/types/system-admin'
