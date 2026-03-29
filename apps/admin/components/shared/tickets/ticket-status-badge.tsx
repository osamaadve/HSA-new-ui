import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const statusConfig = {
  open: {
    label: 'مفتوحة',
    className: 'bg-primary/10 text-primary hover:bg-primary/10',
  },
  in_progress: {
    label: 'قيد المعالجة',
    className: 'bg-warning/10 text-warning hover:bg-warning/10 dark:text-warning',
  },
  pending: {
    label: 'معلقة',
    className: 'bg-warning/10 text-warning hover:bg-warning/10 dark:text-warning',
  },
  solved: {
    label: 'محلولة',
    className: 'bg-secondary/20 text-secondary-foreground hover:bg-secondary/20',
  },
  resolved: {  // Backward compatibility - same as solved
    label: 'محلولة',
    className: 'bg-secondary/20 text-secondary-foreground hover:bg-secondary/20',
  },
  closed: {
    label: 'مغلقة',
    className: 'bg-muted text-muted-foreground hover:bg-muted',
  },
}

export type TicketStatus = keyof typeof statusConfig

interface TicketStatusBadgeProps {
  status?: TicketStatus | string | null
  size?: 'sm' | 'default'
}

export function TicketStatusBadge({ status, size = 'default' }: TicketStatusBadgeProps) {
  // Handle missing status
  if (!status) {
    return (
      <Badge
        variant="secondary"
        className={cn(
          statusConfig.open.className,
          size === 'sm' && 'text-xs px-1.5 py-0'
        )}
      >
        N/A
      </Badge>
    )
  }

  const config = statusConfig[status as TicketStatus] || statusConfig.open

  return (
    <Badge
      variant="secondary"
      className={cn(
        config.className,
        size === 'sm' && 'text-xs px-1.5 py-0'
      )}
    >
      {config.label}
    </Badge>
  )
}

// Helper to get status label
export function getStatusLabel(status: TicketStatus | string): string {
  return statusConfig[status as TicketStatus]?.label || status
}
