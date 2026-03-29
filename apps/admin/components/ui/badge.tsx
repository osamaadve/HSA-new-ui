import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground hover:bg-primary/80',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80',
        destructive:
          'border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80',
        outline: 'text-foreground',
        success:
          'border-transparent bg-success text-success-foreground hover:bg-success/80',
        warning:
          'border-transparent bg-warning text-warning-foreground hover:bg-warning/80',
        info:
          'border-transparent bg-info text-info-foreground hover:bg-info/80',
      },
      size: {
        default: 'px-2.5 py-0.5 text-xs',
        sm: 'px-2 py-0.25 text-xs',
        lg: 'px-3 py-1 text-sm',
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode
  removable?: boolean
  onRemove?: () => void
}

function Badge({ 
  className, 
  variant, 
  size,
  icon,
  removable,
  onRemove,
  children,
  ...props 
}: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {icon && <span className="mr-1">{icon}</span>}
      {children}
      {removable && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-1 hover:bg-foreground/20 rounded-full p-0.5 transition-colors"
        >
          <svg
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      )}
    </div>
  )
}

// Specialized badge components for ES system
interface StatusBadgeProps extends Omit<BadgeProps, 'variant'> {
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed' | 'active' | 'inactive' | 'suspended'
}

function StatusBadge({ status, className, ...props }: StatusBadgeProps) {
  const statusConfig = {
    open: { variant: 'info' as const, label: 'Open' },
    in_progress: { variant: 'warning' as const, label: 'In Progress' },
    pending: { variant: 'warning' as const, label: 'Pending' },
    resolved: { variant: 'success' as const, label: 'Resolved' },
    closed: { variant: 'secondary' as const, label: 'Closed' },
    active: { variant: 'success' as const, label: 'Active' },
    inactive: { variant: 'secondary' as const, label: 'Inactive' },
    suspended: { variant: 'destructive' as const, label: 'Suspended' },
  }

  const config = statusConfig[status] || statusConfig.open

  return (
    <Badge
      variant={config.variant}
      className={className}
      {...props}
    >
      {config.label}
    </Badge>
  )
}

interface PriorityBadgeProps extends Omit<BadgeProps, 'variant'> {
  priority: 'critical' | 'high' | 'medium' | 'low'
}

function PriorityBadge({ priority, className, ...props }: PriorityBadgeProps) {
  const priorityConfig = {
    critical: { variant: 'destructive' as const, label: 'Critical' },
    high: { variant: 'warning' as const, label: 'High' },
    medium: { variant: 'info' as const, label: 'Medium' },
    low: { variant: 'success' as const, label: 'Low' },
  }

  const config = priorityConfig[priority] || priorityConfig.medium

  return (
    <Badge
      variant={config.variant}
      className={className}
      {...props}
    >
      {config.label}
    </Badge>
  )
}

interface RoleBadgeProps extends Omit<BadgeProps, 'variant'> {
  role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
}

function RoleBadge({ role, className, ...props }: RoleBadgeProps) {
  const roleConfig = {
    system_admin: { variant: 'destructive' as const, label: 'System Admin' },
    support_manager: { variant: 'warning' as const, label: 'Manager' },
    support_agent: { variant: 'info' as const, label: 'Agent' },
    customer: { variant: 'secondary' as const, label: 'Customer' },
  }

  const config = roleConfig[role] || roleConfig.customer

  return (
    <Badge
      variant={config.variant}
      className={className}
      {...props}
    >
      {config.label}
    </Badge>
  )
}

export { Badge, badgeVariants, StatusBadge, PriorityBadge, RoleBadge }
