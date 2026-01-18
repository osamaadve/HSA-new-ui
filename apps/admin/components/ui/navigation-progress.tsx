/**
 * Navigation Progress Component
 * 
 * A top-loading progress bar that appears during page navigation.
 * Shows within 100ms of navigation start and removes on completion.
 */

'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

interface NavigationProgressProps {
  isNavigating: boolean
  className?: string
}

export function NavigationProgress({ isNavigating, className }: NavigationProgressProps) {
  const [progress, setProgress] = React.useState(0)
  const [isVisible, setIsVisible] = React.useState(false)

  React.useEffect(() => {
    if (isNavigating) {
      // Show immediately (within 100ms requirement)
      setIsVisible(true)
      setProgress(0)

      // Simulate progress
      const interval = setInterval(() => {
        setProgress((prev) => {
          // Slow down as we approach 90%
          if (prev >= 90) return prev + 0.5
          if (prev >= 70) return prev + 2
          return prev + 10
        })
      }, 200)

      return () => clearInterval(interval)
    } else {
      // Complete the progress bar
      setProgress(100)
      
      // Hide after animation completes
      const timeout = setTimeout(() => {
        setIsVisible(false)
        setProgress(0)
      }, 300)

      return () => clearTimeout(timeout)
    }
  }, [isNavigating])

  if (!isVisible) return null

  return (
    <div
      className={cn(
        'fixed top-0 left-0 right-0 z-50 h-1',
        className
      )}
      role="progressbar"
      aria-label="Navigation progress"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full bg-primary transition-all duration-200 ease-out"
        style={{ 
          width: `${progress}%`,
          boxShadow: progress < 100 ? '0 0 10px rgba(59, 130, 246, 0.5)' : 'none'
        }}
      />
    </div>
  )
}
