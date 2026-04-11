import { Badge } from '@/components/ui/badge'
import { AlertCircle, AlertTriangle, Minus, ArrowDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Priority {
  name: string
  level: number
  color: string
}

const levelConfig: Record<number, {
  icon: React.ReactNode
  defaultClass: string
}> = {
  4: { // Urgent
    icon: <AlertCircle className="h-3 w-3" />,
    defaultClass: 'bg-destructive/10 text-destructive border-destructive/20',
  },
  3: { // High
    icon: <AlertTriangle className="h-3 w-3" />,
    defaultClass: 'bg-warning/10 text-warning border-warning/20 dark:text-warning',
  },
  2: { // Medium
    icon: <Minus className="h-3 w-3" />,
    defaultClass: 'bg-warning/10 text-warning border-warning/20 dark:text-warning',
  },
  1: { // Low
    icon: <ArrowDown className="h-3 w-3" />,
    defaultClass: 'bg-muted text-muted-foreground border-border',
  },
}

interface TicketPriorityBadgeProps {
  priority?: Priority | null
  showLabel?: boolean
  showIcon?: boolean
  size?: 'sm' | 'default'
}

export function TicketPriorityBadge({ 
  priority, 
  showLabel = true,
  showIcon = true,
  size = 'default'
}: TicketPriorityBadgeProps) {
  // Handle missing priority
  if (!priority) {
    return (
      <Badge 
        variant="outline"
        className={cn(
          'gap-1',
          levelConfig[2].defaultClass,
          size === 'sm' && 'text-xs px-1.5 py-0'
        )}
      >
        {showIcon && levelConfig[2].icon}
        {showLabel && <span>N/A</span>}
      </Badge>
    )
  }

  const config = levelConfig[priority.level] || levelConfig[2]

  // Use priority color if available, otherwise use default
  const style = priority.color ? {
    backgroundColor: priority.color + '15',
    borderColor: priority.color,
    color: priority.color,
  } : undefined

  return (
    <Badge 
      variant="outline"
      className={cn(
        'gap-1',
        !priority.color && config.defaultClass,
        size === 'sm' && 'text-xs px-1.5 py-0'
      )}
      style={style}
    >
      {showIcon && config.icon}
      {showLabel && <span>{priority.name}</span>}
    </Badge>
  )
}
