'use client'

// =====================================================
// SYSTEM ADMIN PERMISSIONS HOOK
// =====================================================
// Hook for checking granular system admin permissions
// Uses the AdminPermissions from system_admins table
// =====================================================

import { useCallback, useMemo, useState, useEffect } from 'react'
import { useAuth, useSupabase } from '@/app/providers'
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
  // Ticket routes
  '/tickets': 'tickets.view',
  // Team routes
  '/teams': 'teams.view',
}

export function useAdminPermissions(): UseAdminPermissionsReturn {
  const { user, loading: authLoading } = useAuth()
  const supabase = useSupabase()
  const [currentAdmin, setCurrentAdmin] = useState<SystemAdmin | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Fetch admin data with permissions
  const fetchAdminPermissions = useCallback(async () => {
    if (!user?.id) {
      setCurrentAdmin(null)
      setIsLoading(false)
      return
    }

    try {
      const { data, error } = await supabase
        .from('system_admins')
        .select('*')
        .eq('auth_user_id', user.id)
        .eq('is_active', true)
        .is('deleted_at', null)
        .single()

      if (error) {
        console.error('Failed to fetch admin permissions:', error)
        setCurrentAdmin(null)
      } else {
        setCurrentAdmin(data as SystemAdmin)
      }
    } catch (err) {
      console.error('Error fetching admin permissions:', err)
      setCurrentAdmin(null)
    } finally {
      setIsLoading(false)
    }
  }, [user?.id, supabase])

  // Fetch permissions on mount and when user changes
  useEffect(() => {
    if (!authLoading) {
      fetchAdminPermissions()
    }
  }, [authLoading, fetchAdminPermissions])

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

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canPerformAction,
    canAccessRoute,
    permissions,
    adminLevel,
    currentAdmin,
    isLoading: authLoading || isLoading,
    isSystemAdmin,
    refreshPermissions: fetchAdminPermissions,
  }
}

// Re-export the permission key type for convenience
export type { AdminPermissions } from '@/lib/types/system-admin'
