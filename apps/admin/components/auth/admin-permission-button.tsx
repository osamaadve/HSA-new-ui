'use client'

// =====================================================
// ADMIN PERMISSION BUTTON COMPONENT
// =====================================================
// Button with built-in permission checking
// =====================================================

import { forwardRef } from 'react'
import { Button, ButtonProps } from '@/components/ui/button'
import { useAdminPermissions, PermissionKey } from '@/lib/hooks/use-admin-permissions'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Lock } from 'lucide-react'

interface AdminPermissionButtonProps extends ButtonProps {
  /** Required permission to enable the button */
  permission: PermissionKey
  /** Hide button completely when permission denied (default: show disabled) */
  hideWhenDenied?: boolean
  /** Custom tooltip message when disabled */
  tooltipMessage?: string
}

/**
 * AdminPermissionButton - Button with built-in permission checking
 * 
 * @example
 * // Show disabled with tooltip when no permission
 * <AdminPermissionButton 
 *   permission="tenants.create"
 *   onClick={handleCreate}
 * >
 *   إنشاء مستأجر
 * </AdminPermissionButton>
 * 
 * @example
 * // Hide completely when no permission
 * <AdminPermissionButton 
 *   permission="tenants.delete"
 *   hideWhenDenied
 *   variant="destructive"
 * >
 *   حذف
 * </AdminPermissionButton>
 */
export const AdminPermissionButton = forwardRef<HTMLButtonElement, AdminPermissionButtonProps>(
  ({ 
    permission, 
    hideWhenDenied = false, 
    tooltipMessage = 'لا تملك صلاحية لهذا الإجراء',
    children, 
    disabled,
    ...props 
  }, ref) => {
    const { hasPermission, isLoading } = useAdminPermissions()
    const allowed = hasPermission(permission)

    // Loading state
    if (isLoading) {
      return (
        <Button ref={ref} {...props} disabled>
          <span className="animate-pulse">{children}</span>
        </Button>
      )
    }

    // Hide if no permission and hideWhenDenied is true
    if (!allowed && hideWhenDenied) {
      return null
    }

    // Show disabled with tooltip if no permission
    if (!allowed) {
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-block">
                <Button 
                  ref={ref} 
                  {...props} 
                  disabled 
                  className={`gap-2 ${props.className || ''}`}
                >
                  <Lock className="h-3 w-3" />
                  {children}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <span>{tooltipMessage}</span>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
    }

    // Render normal button when permission granted
    return (
      <Button ref={ref} {...props} disabled={disabled}>
        {children}
      </Button>
    )
  }
)

AdminPermissionButton.displayName = 'AdminPermissionButton'

/**
 * AdminActionButton - Button for specific resource actions
 * Automatically builds permission key from resource and action
 * 
 * @example
 * <AdminActionButton resource="tenants" action="delete" variant="destructive">
 *   حذف
 * </AdminActionButton>
 */
interface AdminActionButtonProps extends Omit<ButtonProps, 'onClick'> {
  resource: string
  action: 'view' | 'create' | 'edit' | 'delete' | 'manage' | string
  hideWhenDenied?: boolean
  tooltipMessage?: string
  onClick?: () => void
}

export const AdminActionButton = forwardRef<HTMLButtonElement, AdminActionButtonProps>(
  ({ 
    resource, 
    action, 
    hideWhenDenied = false,
    tooltipMessage,
    children,
    ...props 
  }, ref) => {
    const permission = `${resource}.${action}` as PermissionKey
    
    return (
      <AdminPermissionButton
        ref={ref}
        permission={permission}
        hideWhenDenied={hideWhenDenied}
        tooltipMessage={tooltipMessage || `لا تملك صلاحية ${action === 'delete' ? 'الحذف' : action === 'create' ? 'الإنشاء' : action === 'edit' ? 'التعديل' : 'هذا الإجراء'}`}
        {...props}
      >
        {children}
      </AdminPermissionButton>
    )
  }
)

AdminActionButton.displayName = 'AdminActionButton'
