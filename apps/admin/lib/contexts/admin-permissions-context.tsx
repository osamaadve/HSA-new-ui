'use client'

// =====================================================
// ADMIN PERMISSIONS CONTEXT
// =====================================================
// Global context for caching and sharing admin permissions
// Fetches once after auth, provides to all components
// =====================================================

import { createContext, useContext, useCallback, useMemo, useState, useEffect, ReactNode } from 'react'
import { useAuth, useSupabase } from '@/app/providers'
import type { AdminPermissions, SystemAdmin } from '@/lib/types/system-admin'

export type PermissionKey = keyof AdminPermissions

interface AdminPermissionsContextValue {
  /** Current admin data (cached) */
  currentAdmin: SystemAdmin | null
  /** Whether permissions are still loading */
  isLoading: boolean
  /** Error if fetch failed */
  error: Error | null
  /** Refresh permissions from database */
  refreshPermissions: () => Promise<void>
  /** Last fetch timestamp */
  lastFetched: number | null
}

const AdminPermissionsContext = createContext<AdminPermissionsContextValue | null>(null)

// Cache duration in milliseconds (5 minutes)
const CACHE_DURATION = 5 * 60 * 1000

interface AdminPermissionsProviderProps {
  children: ReactNode
}

export function AdminPermissionsProvider({ children }: AdminPermissionsProviderProps) {
  const { user, loading: authLoading } = useAuth()
  const supabase = useSupabase()
  
  const [currentAdmin, setCurrentAdmin] = useState<SystemAdmin | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [lastFetched, setLastFetched] = useState<number | null>(null)

  // Fetch admin data with permissions
  const fetchAdminPermissions = useCallback(async (force = false) => {
    // Skip if no user
    if (!user?.id) {
      setCurrentAdmin(null)
      setIsLoading(false)
      setLastFetched(null)
      return
    }

    // Skip if cache is still valid (unless forced)
    if (!force && lastFetched && Date.now() - lastFetched < CACHE_DURATION) {
      return
    }

    try {
      setIsLoading(true)
      setError(null)
      
      const { data, error: fetchError } = await supabase
        .from('system_admins')
        .select('*')
        .eq('auth_user_id', user.id)
        .eq('is_active', true)
        .is('deleted_at', null)
        .single()

      if (fetchError) {
        console.error('Failed to fetch admin permissions:', fetchError)
        setCurrentAdmin(null)
        setError(new Error(fetchError.message))
      } else {
        const adminData = data as SystemAdmin

        // Fetch assigned tenant IDs for tenant scoping
        try {
          const { data: tenantIds } = await supabase.rpc('get_admin_assigned_tenant_ids', {
            admin_id_param: adminData.id
          })
          adminData.assigned_tenant_ids = tenantIds ?? []
        } catch {
          // If RPC doesn't exist yet (migration not applied), default to undefined
        }

        setCurrentAdmin(adminData)
        setLastFetched(Date.now())
        setError(null)
      }
    } catch (err) {
      console.error('Error fetching admin permissions:', err)
      setCurrentAdmin(null)
      setError(err instanceof Error ? err : new Error('Unknown error'))
    } finally {
      setIsLoading(false)
    }
  }, [user?.id, supabase, lastFetched])

  // Fetch permissions once when auth is ready
  useEffect(() => {
    if (!authLoading) {
      fetchAdminPermissions()
    }
  }, [authLoading, user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clear cache on logout
  useEffect(() => {
    if (!user) {
      setCurrentAdmin(null)
      setLastFetched(null)
      setError(null)
    }
  }, [user])

  // Force refresh function (bypasses cache)
  const refreshPermissions = useCallback(async () => {
    await fetchAdminPermissions(true)
  }, [fetchAdminPermissions])

  const value = useMemo((): AdminPermissionsContextValue => ({
    currentAdmin,
    isLoading: authLoading || isLoading,
    error,
    refreshPermissions,
    lastFetched,
  }), [currentAdmin, authLoading, isLoading, error, refreshPermissions, lastFetched])

  return (
    <AdminPermissionsContext.Provider value={value}>
      {children}
    </AdminPermissionsContext.Provider>
  )
}

// Hook to access the raw context (for internal use)
export function useAdminPermissionsContext(): AdminPermissionsContextValue {
  const context = useContext(AdminPermissionsContext)
  if (!context) {
    throw new Error('useAdminPermissionsContext must be used within AdminPermissionsProvider')
  }
  return context
}
