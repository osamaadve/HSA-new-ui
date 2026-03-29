import { Clock, AlertTriangle, CheckCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface SLABadgeProps {
  deadline: string
  isBreached?: boolean
  size?: 'sm' | 'default'
}

export function SLABadge({ deadline, isBreached = false, size = 'default' }: SLABadgeProps) {
  const timeRemaining = Math.floor(
    (new Date(deadline).getTime() - Date.now()) / 1000 / 60
  )

  const formatTime = (minutes: number): string => {
    if (minutes < 0) return 'متأخر'
    if (minutes < 60) return `${minutes}د`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (mins > 0) return `${hours}س ${mins}د`
    return `${hours}س`
  }

  const isCritical = timeRemaining < 30 && timeRemaining >= 0
  const isWarning = timeRemaining >= 30 && timeRemaining < 60
  const isOk = timeRemaining >= 60

  const getIcon = () => {
    if (isBreached || timeRemaining < 0) return <AlertTriangle className="h-3 w-3" />
    if (isCritical) return <Clock className="h-3 w-3" />
    return <CheckCircle className="h-3 w-3" />
  }

  return (
    <Badge 
      variant="outline"
      className={cn(
        "gap-1",
        (isBreached || timeRemaining < 0) && "bg-destructive/10 text-destructive border-destructive/20",
        isCritical && "bg-warning/10 text-warning border-warning/20 dark:text-warning",
        isWarning && "bg-warning/5 text-warning border-warning/10 dark:text-warning",
        isOk && "bg-success/10 text-success border-success/20",
        size === 'sm' && "text-xs px-1.5 py-0"
      )}
    >
      {getIcon()}
      {formatTime(timeRemaining)}
    </Badge>
  )
}
