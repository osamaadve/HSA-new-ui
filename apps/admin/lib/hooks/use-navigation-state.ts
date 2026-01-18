/**
 * Navigation State Hook
 * 
 * Tracks navigation state with deduplication to prevent multiple
 * simultaneous navigations to the same route.
 * 
 * Features:
 * - Navigation state tracking
 * - Deduplication of navigation requests
 * - Automatic cleanup on navigation complete
 */

'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

interface NavigationState {
  isNavigating: boolean
  from: string | null
  to: string | null
  startTime: number | null
}

// Global navigation state to prevent duplicate navigations across components
let globalNavigationState: NavigationState = {
  isNavigating: false,
  from: null,
  to: null,
  startTime: null,
}

// Listeners for navigation state changes
const listeners = new Set<(state: NavigationState) => void>()

function notifyListeners() {
  listeners.forEach(listener => listener(globalNavigationState))
}

export function useNavigationState() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [state, setState] = useState<NavigationState>(globalNavigationState)
  const previousPathRef = useRef<string>(pathname)
  const navigationTimeoutRef = useRef<NodeJS.Timeout>()

  // Subscribe to global navigation state changes
  useEffect(() => {
    const listener = (newState: NavigationState) => {
      setState(newState)
    }
    
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  // Track pathname changes to detect navigation completion
  useEffect(() => {
    const currentPath = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : '')
    const previousPath = previousPathRef.current

    // If path changed and we were navigating, navigation is complete
    if (currentPath !== previousPath && globalNavigationState.isNavigating) {
      // Clear any pending timeout
      if (navigationTimeoutRef.current) {
        clearTimeout(navigationTimeoutRef.current)
      }

      // Mark navigation as complete
      globalNavigationState = {
        isNavigating: false,
        from: previousPath,
        to: currentPath,
        startTime: null,
      }
      notifyListeners()
    }

    previousPathRef.current = currentPath
  }, [pathname, searchParams])

  // Start navigation with deduplication
  const startNavigation = useCallback((to: string) => {
    const currentPath = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : '')

    // Deduplication: Prevent navigation to the same route
    if (to === currentPath) {
      console.log('[Navigation] Prevented duplicate navigation to:', to)
      return false
    }

    // Deduplication: Prevent multiple simultaneous navigations
    if (globalNavigationState.isNavigating) {
      console.log('[Navigation] Navigation already in progress, ignoring:', to)
      return false
    }

    // Start navigation
    globalNavigationState = {
      isNavigating: true,
      from: currentPath,
      to,
      startTime: Date.now(),
    }
    notifyListeners()

    // Safety timeout: Force complete after 5 seconds
    navigationTimeoutRef.current = setTimeout(() => {
      if (globalNavigationState.isNavigating) {
        console.warn('[Navigation] Timeout reached, forcing completion')
        globalNavigationState = {
          isNavigating: false,
          from: globalNavigationState.from,
          to: globalNavigationState.to,
          startTime: null,
        }
        notifyListeners()
      }
    }, 5000)

    return true
  }, [pathname, searchParams])

  // End navigation manually (if needed)
  const endNavigation = useCallback(() => {
    if (navigationTimeoutRef.current) {
      clearTimeout(navigationTimeoutRef.current)
    }

    globalNavigationState = {
      isNavigating: false,
      from: globalNavigationState.from,
      to: globalNavigationState.to,
      startTime: null,
    }
    notifyListeners()
  }, [])

  // Get navigation duration
  const getNavigationDuration = useCallback(() => {
    if (globalNavigationState.startTime) {
      return Date.now() - globalNavigationState.startTime
    }
    return null
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (navigationTimeoutRef.current) {
        clearTimeout(navigationTimeoutRef.current)
      }
    }
  }, [])

  return {
    isNavigating: state.isNavigating,
    from: state.from,
    to: state.to,
    startNavigation,
    endNavigation,
    getNavigationDuration,
  }
}
