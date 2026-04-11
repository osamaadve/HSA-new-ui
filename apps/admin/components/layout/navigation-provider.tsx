/**
 * Navigation Provider
 * 
 * Provides navigation loading indicators and state management.
 * Integrates with Next.js App Router to show progress during navigation.
 * 
 * Features:
 * - Shows loading indicator within 100ms of navigation start
 * - Removes indicator on navigation complete
 * - Deduplicates navigation requests
 * - Tracks navigation performance
 */

'use client'

import React, { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { NavigationProgress } from '@/components/ui/navigation-progress'
import { useNavigationState } from '@/lib/hooks/use-navigation-state'

interface NavigationProviderProps {
  children: React.ReactNode
}

export function NavigationProvider({ children }: NavigationProviderProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { isNavigating, getNavigationDuration } = useNavigationState()

  // Log navigation completion with duration
  useEffect(() => {
    if (!isNavigating) {
      const duration = getNavigationDuration()
      if (duration !== null) {
        console.log(`[Navigation] Completed in ${duration}ms`)
        
        // Log warning if navigation took longer than target
        if (duration > 500) {
          console.warn(`[Navigation] Slow navigation detected: ${duration}ms (target: <500ms)`)
        }
      }
    }
  }, [isNavigating, getNavigationDuration])

  return (
    <>
      <NavigationProgress isNavigating={isNavigating} />
      {children}
    </>
  )
}
