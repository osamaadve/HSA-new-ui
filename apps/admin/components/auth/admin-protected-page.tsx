'use client'

// =====================================================
// ADMIN PROTECTED PAGE COMPONENT
// =====================================================
// Page-level protection based on system admin permissions
// =====================================================

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { Shield, ArrowRight, Home } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AdminProtectedPageProps {
  /** Required permission(s) to access the page */
  permission: PermissionKey | PermissionKey[]
  /** Require ALL permissions (default: ANY) */
  requireAll?: boolean
  /** Page content */
  children: React.ReactNode
  /** Redirect path when access denied (default: /dashboard) */
  redirectTo?: string
  /** Auto-redirect after delay (in ms, 0 = no redirect) */
  autoRedirectDelay?: number
  /** Custom loading component */
  loadingComponent?: React.ReactNode
  /** Custom access denied component */
  accessDeniedComponent?: React.ReactNode
}

/**
 * AdminProtectedPage - Protect entire pages based on admin permissions
 * 
 * @example
 * // Basic usage
 * <AdminProtectedPage permission="billing.view">
 *   <BillingDashboard />
 * </AdminProtectedPage>
 * 
 * @example
 * // Multiple permissions required
 * <AdminProtectedPage 
 *   permission={['tenants.edit', 'tenants.manage_settings']}
 *   requireAll={true}
 * >
 *   <TenantAdvancedSettings />
 * </AdminProtectedPage>
 */
export function AdminProtectedPage({
  permission,
  requireAll = false,
  children,
  redirectTo = '/dashboard',
  autoRedirectDelay = 0,
  loadingComponent,
  accessDeniedComponent,
}: AdminProtectedPageProps) {
  const router = useRouter()
  const { hasAnyPermission, hasAllPermissions, isLoading, isSystemAdmin } = useAdminPermissions()

  const permissions = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll
    ? hasAllPermissions(permissions)
    : hasAnyPermission(permissions)

  // Auto-redirect when access denied
  useEffect(() => {
    if (!isLoading && !hasAccess && autoRedirectDelay > 0) {
      const timer = setTimeout(() => {
        router.push(redirectTo)
      }, autoRedirectDelay)
      return () => clearTimeout(timer)
    }
  }, [isLoading, hasAccess, autoRedirectDelay, router, redirectTo])

  // Loading state
  if (isLoading) {
    if (loadingComponent) {
      return <>{loadingComponent}</>
    }

    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
          <p className="text-muted-foreground">جاري التحقق من الصلاحيات...</p>
        </div>
      </div>
    )
  }

  // Not a system admin at all
  if (!isSystemAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-6 max-w-md text-center">
          <div className="p-4 bg-destructive/10 rounded-full">
            <Shield className="h-12 w-12 text-destructive" />
          </div>
          <div>
            <h2 className="text-xl font-semibold mb-2">غير مصرح</h2>
            <p className="text-muted-foreground">
              هذه الصفحة متاحة فقط لمسؤولي النظام.
            </p>
          </div>
          <Button onClick={() => router.push('/login')} className="gap-2">
            <Home className="h-4 w-4" />
            تسجيل الدخول
          </Button>
        </div>
      </div>
    )
  }

  // Access denied
  if (!hasAccess) {
    if (accessDeniedComponent) {
      return <>{accessDeniedComponent}</>
    }

    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-6 max-w-md text-center">
          <div className="p-4 bg-amber-100 dark:bg-amber-900/30 rounded-full">
            <Shield className="h-12 w-12 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h2 className="text-xl font-semibold mb-2">صلاحية غير متوفرة</h2>
            <p className="text-muted-foreground">
              لا تملك الصلاحيات اللازمة للوصول إلى هذه الصفحة.
              يرجى التواصل مع مسؤول النظام إذا كنت تعتقد أن هذا خطأ.
            </p>
            {autoRedirectDelay > 0 && (
              <p className="text-sm text-muted-foreground mt-2">
                سيتم إعادة توجيهك تلقائياً...
              </p>
            )}
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => router.back()}>
              العودة
            </Button>
            <Button onClick={() => router.push(redirectTo)} className="gap-2">
              <ArrowRight className="h-4 w-4" />
              الصفحة الرئيسية
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Access granted
  return <>{children}</>
}

/**
 * HOC version for wrapping page components
 */
export function withAdminPageProtection<P extends object>(
  Component: React.ComponentType<P>,
  permission: PermissionKey | PermissionKey[],
  options?: {
    requireAll?: boolean
    redirectTo?: string
  }
) {
  const WrappedComponent = (props: P) => {
    return (
      <AdminProtectedPage
        permission={permission}
        requireAll={options?.requireAll}
        redirectTo={options?.redirectTo}
      >
        <Component {...props} />
      </AdminProtectedPage>
    )
  }

  WrappedComponent.displayName = `withAdminPageProtection(${Component.displayName || Component.name || 'Component'})`
  return WrappedComponent
}
