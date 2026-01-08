import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const statusConfig = {
  open: {
    label: 'مفتوحة',
    className: 'bg-blue-100 text-blue-700 hover:bg-blue-100',
  },
  in_progress: {
    label: 'قيد المعالجة',
    className: 'bg-yellow-100 text-yellow-700 hover:bg-yellow-100',
  },
  pending: {
    label: 'معلقة',
    className: 'bg-orange-100 text-orange-700 hover:bg-orange-100',
  },
  solved: {
    label: 'محلولة',
    className: 'bg-purple-100 text-purple-700 hover:bg-purple-100',
  },
  resolved: {  // Backward compatibility - same as solved
    label: 'محلولة',
    className: 'bg-purple-100 text-purple-700 hover:bg-purple-100',
  },
  closed: {
    label: 'مغلقة',
    className: 'bg-gray-100 text-gray-600 hover:bg-gray-100',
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
