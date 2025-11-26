'use client'

import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { 
  getJWTRefreshManager, 
  refreshJWTToken, 
  getJWTRefreshStatus,
  onJWTRefresh,
  type TenantClaims 
} from './jwt-refresh'

interface UseJWTRefreshOptions {
  enableAutoRefresh?: boolean
  onRefreshSuccess?: (claims: TenantClaims | null) => void
  onRefreshError?: (error: any) => void
  redirectOnFailure?: boolean
}

interface JWTRefreshState {
  isRefreshing: boolean
  lastRefresh: number | null
  retryCount: number
  error: string | null
  claims: TenantClaims | null
}

/**
 * React hook for JWT refresh management
 */
export function useJWTRefresh(options: UseJWTRefreshOptions = {}) {
  const {
    enableAutoRefresh = true,
    onRefreshSuccess,
    onRefreshError,
    redirectOnFailure = true
  } = options

  const [state, setState] = useState<JWTRefreshState>({
    isRefreshing: false,
    lastRefresh: null,
    retryCount: 0,
    error: null,
    claims: null
  })

  const router = useRouter()
  const unsubscribeRef = useRef<(() => void) | null>(null)

  // Initialize and setup listeners
  useEffect(() => {
    if (!enableAutoRefresh) return

    const manager = getJWTRefreshManager()
    
    // Subscribe to refresh events
    const unsubscribe = onJWTRefresh((claims) => {
      setState(prev => ({
        ...prev,
        claims,
        error: null
      }))
      
      onRefreshSuccess?.(claims)
    })

    unsubscribeRef.current = unsubscribe

    // Initial status check
    const status = getJWTRefreshStatus()
    setState(prev => ({
      ...prev,
      isRefreshing: status.isRefreshing,
      lastRefresh: status.lastRefresh || null,
      retryCount: status.retryCount
    }))

    return () => {
      unsubscribe()
    }
  }, [enableAutoRefresh, onRefreshSuccess])

  // Manual refresh function
  const refresh = useCallback(async (force = false) => {
    setState(prev => ({ ...prev, isRefreshing: true, error: null }))

    try {
      const success = await refreshJWTToken(force)
      
      if (!success) {
        const errorMessage = 'Failed to refresh JWT token'
        setState(prev => ({ 
          ...prev, 
          isRefreshing: false, 
          error: errorMessage 
        }))
        
        onRefreshError?.(new Error(errorMessage))
        
        if (redirectOnFailure) {
          const currentUrl = window.location.pathname + window.location.search
          router.push(`/login?returnUrl=${encodeURIComponent(currentUrl)}&error=session_expired`)
        }
        
        return false
      }

      setState(prev => ({ 
        ...prev, 
        isRefreshing: false, 
        lastRefresh: Date.now(),
        error: null 
      }))
      
      return true
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown refresh error'
      setState(prev => ({ 
        ...prev, 
        isRefreshing: false, 
        error: errorMessage 
      }))
      
      onRefreshError?.(error)
      return false
    }
  }, [router, onRefreshError, redirectOnFailure])

  // Check if refresh is needed
  const checkRefresh = useCallback(async () => {
    const manager = getJWTRefreshManager()
    return await manager.checkAndRefreshIfNeeded()
  }, [])

  return {
    ...state,
    refresh,
    checkRefresh,
    isEnabled: enableAutoRefresh
  }
}

/**
 * Hook for monitoring JWT expiry and showing warnings
 */
export function useJWTExpiryWarning(warningThreshold = 2) {
  const [timeToExpiry, setTimeToExpiry] = useState<number | null>(null)
  const [showWarning, setShowWarning] = useState(false)

  useEffect(() => {
    const checkExpiry = () => {
      try {
        // Get current session and check expiry
        const token = localStorage.getItem('supabase.auth.token')
        if (!token) return

        const sessionData = JSON.parse(token)
        const accessToken = sessionData.access_token
        if (!accessToken) return

        // Parse JWT
        const payload = JSON.parse(atob(accessToken.split('.')[1]))
        const now = Math.floor(Date.now() / 1000)
        const expiry = payload.exp
        const minutesToExpiry = Math.floor((expiry - now) / 60)

        setTimeToExpiry(minutesToExpiry)
        setShowWarning(minutesToExpiry > 0 && minutesToExpiry <= warningThreshold)
      } catch (error) {
        console.error('Error checking JWT expiry:', error)
      }
    }

    // Check immediately
    checkExpiry()

    // Check every 30 seconds
    const interval = setInterval(checkExpiry, 30 * 1000)

    return () => clearInterval(interval)
  }, [warningThreshold])

  return {
    timeToExpiry,
    showWarning,
    warningThreshold
  }
}

/**
 * Hook for handling tenant context changes with JWT refresh
 */
export function useTenantContextRefresh() {
  const [isChangingContext, setIsChangingContext] = useState(false)
  const { refresh } = useJWTRefresh()

  const switchTenantContext = useCallback(async (tenantId: string) => {
    setIsChangingContext(true)
    
    try {
      // Switch tenant context (this would be implemented based on your tenant switching logic)
      const response = await fetch('/api/auth/switch-tenant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ tenantId })
      })

      if (!response.ok) {
        throw new Error('Failed to switch tenant context')
      }

      // Force refresh JWT to get new tenant claims
      await refresh(true)
      
      return true
    } catch (error) {
      console.error('Error switching tenant context:', error)
      throw error
    } finally {
      setIsChangingContext(false)
    }
  }, [refresh])

  return {
    switchTenantContext,
    isChangingContext
  }
}

/**
 * Component for JWT expiry warning
 */
export function JWTExpiryWarning({ 
  onRefresh, 
  onSignOut 
}: { 
  onRefresh?: () => void
  onSignOut?: () => void 
}) {
  const { showWarning, timeToExpiry } = useJWTExpiryWarning()
  const { refresh, isRefreshing } = useJWTRefresh()

  const handleRefresh = async () => {
    await refresh(true)
    onRefresh?.()
  }

  const handleSignOut = () => {
    onSignOut?.()
  }

  if (!showWarning || timeToExpiry === null) {
    return null
  }

  return (
    <div className="fixed top-4 right-4 z-50 max-w-sm bg-amber-50 border border-amber-200 rounded-lg shadow-lg p-4">
      <div className="flex items-start">
        <div className="flex-shrink-0">
          <svg className="h-5 w-5 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        </div>
        <div className="ml-3 flex-1">
          <h3 className="text-sm font-medium text-amber-800">
            Session Expiring Soon
          </h3>
          <p className="mt-1 text-sm text-amber-700">
            Your session will expire in {timeToExpiry} minute{timeToExpiry !== 1 ? 's' : ''}. 
            Refresh to continue working.
          </p>
          <div className="mt-3 flex space-x-2">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs px-3 py-1 rounded disabled:opacity-50"
            >
              {isRefreshing ? 'Refreshing...' : 'Refresh Session'}
            </button>
            <button
              onClick={handleSignOut}
              className="bg-gray-600 hover:bg-gray-700 text-white text-xs px-3 py-1 rounded"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
