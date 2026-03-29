'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'

interface ProtectedRouteProps {
  children: React.ReactNode
  requiredRoles?: string[]
  requiredFeatures?: string[]
  fallback?: React.ReactNode
}

export function ProtectedRoute({ 
  children, 
  requiredRoles = [], 
  requiredFeatures = [],
  fallback = null 
}: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const { canAccess } = useTenantFeatures()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !user) {
      // Redirect to landing page (has login form) if not authenticated
      router.push('/')
      return
    }

    if (user) {
      // System admins bypass all checks
      const isSystemAdmin = user.is_system_admin || user.role === 'system_admin'
      
      if (isSystemAdmin) {
        return // System admins have full access
      }

      // Check role requirements
      if (requiredRoles.length > 0 && !requiredRoles.includes(user.role)) {
        router.push('/unauthorized')
        return
      }

      // Check feature requirements
      if (requiredFeatures.length > 0) {
        const hasFeatureAccess = requiredFeatures.every(feature => 
          canAccess(feature, user.role)
        )
        if (!hasFeatureAccess) {
          router.push('/feature-unavailable')
          return
        }
      }
    }
  }, [user, loading, requiredRoles, requiredFeatures, canAccess, router])

  // Show loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  // Show fallback if user is not authenticated
  if (!user) {
    return fallback || (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">Authentication Required</h2>
          <p className="text-muted-foreground mb-4">Please log in to access this page.</p>
          <button
            onClick={() => router.push('/')}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  // System admins bypass all checks
  const isSystemAdmin = user.is_system_admin || user.role === 'system_admin'
  if (isSystemAdmin) {
    return <>{children}</>
  }

  // Check role access
  if (requiredRoles.length > 0 && !requiredRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="h-16 w-16 mx-auto mb-4 flex items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
          <p className="text-muted-foreground mb-2">
            You don&apos;t have permission to access this page.
          </p>
          <p className="text-sm text-muted-foreground mb-4">
            Required role: {requiredRoles.join(' or ')} | Your role: {user.role}
          </p>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  // Check feature access
  if (requiredFeatures.length > 0) {
    const hasFeatureAccess = requiredFeatures.every(feature => 
      canAccess(feature, user.role)
    )
    
    if (!hasFeatureAccess) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="h-16 w-16 mx-auto mb-4 flex items-center justify-center rounded-full bg-warning/10 text-warning">
              <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold mb-2">Feature Unavailable</h2>
            <p className="text-muted-foreground mb-2">
              This feature is not available in your current plan.
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              Required features: {requiredFeatures.join(', ')}
            </p>
            <div className="space-x-2">
              <button
                onClick={() => router.push('/dashboard')}
                className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md hover:bg-secondary/80"
              >
                Go to Dashboard
              </button>
              <button
                onClick={() => router.push('/settings/billing')}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
              >
                Upgrade Plan
              </button>
            </div>
          </div>
        </div>
      )
    }
  }

  // Render children if all checks pass
  return <>{children}</>
}

// Higher-order component for easy use with pages
export function withAuth<P extends object>(
  Component: React.ComponentType<P>,
  options: Omit<ProtectedRouteProps, 'children'> = {}
) {
  const WrappedComponent = (props: P) => {
    return (
      <ProtectedRoute {...options}>
        <Component {...props} />
      </ProtectedRoute>
    )
  }

  WrappedComponent.displayName = `withAuth(${Component.displayName || Component.name})`
  return WrappedComponent
}
