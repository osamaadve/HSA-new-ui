'use client'

// =====================================================
// ADMIN PERMISSION GATE COMPONENT
// =====================================================
// Conditionally render content based on system admin permissions
// Uses granular AdminPermissions from system_admins table
// =====================================================

import { ReactNode } from 'react'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import { Shield, Lock } from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

type FallbackMode = 'hide' | 'disable' | 'message' | 'blur'

interface AdminPermissionGateProps {
  /** Required permission(s) - can be single or array */
  permission: PermissionKey | PermissionKey[]
  /** How to handle missing permission */
  fallback?: FallbackMode
  /** Custom message for 'message' fallback (English) */
  message?: string
  /** Arabic message for 'message' fallback */
  messageAr?: string
  /** Require ALL permissions (default: ANY) */
  requireAll?: boolean
  /** Children to render when permission is granted */
  children: ReactNode
  /** Custom fallback content */
  fallbackContent?: ReactNode
}

/**
 * AdminPermissionGate - Conditionally render children based on admin permissions
 * 
 * @example
 * // Hide if no permission (default)
 * <AdminPermissionGate permission="tenants.create">
 *   <Button>إنشاء مستأجر</Button>
 * </AdminPermissionGate>
 * 
 * @example
 * // Disable with tooltip
 * <AdminPermissionGate permission="tenants.delete" fallback="disable">
 *   <Button variant="destructive">حذف</Button>
 * </AdminPermissionGate>
 * 
 * @example
 * // Show message
 * <AdminPermissionGate permission="billing.manage" fallback="message">
 *   <BillingSettings />
 * </AdminPermissionGate>
 * 
 * @example
 * // Multiple permissions (require all)
 * <AdminPermissionGate 
 *   permission={['tenants.edit', 'tenants.manage_settings']} 
 *   requireAll={true}
 * >
 *   <TenantSettingsForm />
 * </AdminPermissionGate>
 */
export function AdminPermissionGate({
  permission,
  fallback = 'hide',
  // message is available for English UI if needed in future
  messageAr = 'لا تملك صلاحية الوصول لهذه الميزة',
  requireAll = false,
  children,
  fallbackContent,
}: AdminPermissionGateProps) {
  const { hasAnyPermission, hasAllPermissions, isLoading } = useAdminPermissions()

  // Loading state
  if (isLoading) {
    if (fallback === 'hide') return null
    return <div className="animate-pulse h-8 w-24 bg-muted rounded" />
  }

  // Check permission(s)
  const permissions = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll 
    ? hasAllPermissions(permissions)
    : hasAnyPermission(permissions)

  if (hasAccess) {
    return <>{children}</>
  }

  // Custom fallback content takes precedence
  if (fallbackContent) {
    return <>{fallbackContent}</>
  }

  // Handle fallback modes
  switch (fallback) {
    case 'hide':
      return null

    case 'disable':
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="opacity-50 cursor-not-allowed pointer-events-none select-none">
                {children}
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <div className="flex items-center gap-2">
                <Lock className="h-3 w-3" />
                <span>{messageAr}</span>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )

    case 'message':
      return (
        <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border border-dashed">
          <Shield className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <p className="text-sm text-muted-foreground">{messageAr}</p>
        </div>
      )

    case 'blur':
      return (
        <div className="relative">
          <div className="blur-sm pointer-events-none select-none" aria-hidden="true">
            {children}
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 px-4 py-2 bg-background rounded-lg shadow-card-soft border">
              <Lock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{messageAr}</span>
            </div>
          </div>
        </div>
      )

    default:
      return null
  }
}

/**
 * Inverse gate - show content only when user DOESN'T have permission
 */
export function AdminPermissionDeny({
  permission,
  requireAll = false,
  children,
}: Omit<AdminPermissionGateProps, 'fallback' | 'message' | 'messageAr' | 'fallbackContent'>) {
  const { hasAnyPermission, hasAllPermissions, isLoading } = useAdminPermissions()

  if (isLoading) return null

  const permissions = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll 
    ? hasAllPermissions(permissions)
    : hasAnyPermission(permissions)

  // Inverse logic - show when user doesn't have access
  if (hasAccess) {
    return null
  }

  return <>{children}</>
}

/**
 * HOC version for wrapping entire components
 */
export function withAdminPermission<P extends object>(
  Component: React.ComponentType<P>,
  permission: PermissionKey | PermissionKey[],
  options?: {
    fallback?: FallbackMode
    requireAll?: boolean
    messageAr?: string
  }
) {
  const WrappedComponent = (props: P) => {
    return (
      <AdminPermissionGate 
        permission={permission} 
        fallback={options?.fallback}
        requireAll={options?.requireAll}
        messageAr={options?.messageAr}
      >
        <Component {...props} />
      </AdminPermissionGate>
    )
  }

  WrappedComponent.displayName = `withAdminPermission(${Component.displayName || Component.name || 'Component'})`
  return WrappedComponent
}
