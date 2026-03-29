'use client'

import { useState, useEffect } from 'react'
import { Clock, AlertTriangle, CheckCircle, Pause } from 'lucide-react'
import { cn } from '@/lib/utils'
import { 
  calculateBusinessHoursSLA, 
  BusinessHoursConfig 
} from '@/lib/utils/business-hours-sla'

interface SLATimerProps {
  deadline: string
  isBreached?: boolean
  variant?: 'default' | 'compact' | 'large'
  showIcon?: boolean
  onBreach?: () => void
  /** Business hours config - when provided, shows business-hours-aware SLA */
  businessHours?: BusinessHoursConfig | null
}

type SLAStatus = 'ok' | 'warning' | 'critical' | 'breached' | 'paused'

export function SLATimer({ 
  deadline, 
  isBreached = false,
  variant = 'default',
  showIcon = true,
  onBreach,
  businessHours
}: SLATimerProps) {
  const [timeRemaining, setTimeRemaining] = useState<number>(0)
  const [businessTimeRemaining, setBusinessTimeRemaining] = useState<number>(0)
  const [isOutsideHours, setIsOutsideHours] = useState(false)
  const [delayReason, setDelayReason] = useState<string | undefined>()
  const [breached, setBreached] = useState(isBreached)

  useEffect(() => {
    const updateTimer = () => {
      if (businessHours) {
        // Business hours aware calculation
        const result = calculateBusinessHoursSLA(deadline, businessHours)
        setTimeRemaining(result.remainingMinutes)
        setBusinessTimeRemaining(result.remainingBusinessMinutes)
        setIsOutsideHours(result.isOutsideHours)
        setDelayReason(result.delayReason)
        
        if (result.remainingBusinessMinutes <= 0 && !breached) {
          setBreached(true)
          onBreach?.()
        }
      } else {
        // Simple calculation
        const remaining = new Date(deadline).getTime() - Date.now()
        const minutes = Math.floor(remaining / 1000 / 60)
        
        setTimeRemaining(minutes)
        setBusinessTimeRemaining(minutes)
        
        if (remaining <= 0 && !breached) {
          setBreached(true)
          onBreach?.()
        }
      }
    }
    
    updateTimer()
    const interval = setInterval(updateTimer, 60000) // Update every minute
    return () => clearInterval(interval)
  }, [deadline, breached, onBreach, businessHours])

  const formatTime = (minutes: number, showBusinessLabel = false): string => {
    if (minutes < 0) {
      const absMinutes = Math.abs(minutes)
      if (absMinutes < 60) return `متأخر ${absMinutes}د`
      const hours = Math.floor(absMinutes / 60)
      const mins = absMinutes % 60
      return mins > 0 ? `متأخر ${hours}س ${mins}د` : `متأخر ${hours}س`
    }
    
    const suffix = showBusinessLabel && businessHours ? ' عمل' : ''
    
    if (minutes < 60) return `${minutes} دقيقة${suffix}`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return mins > 0 ? `${hours}:${mins.toString().padStart(2, '0')}${suffix}` : `${hours} ساعة${suffix}`
  }

  const getStatus = (): SLAStatus => {
    if (breached || businessTimeRemaining < 0) return 'breached'
    if (isOutsideHours && businessHours) return 'paused'
    if (businessTimeRemaining < 30) return 'critical'
    if (businessTimeRemaining < 60) return 'warning'
    return 'ok'
  }

  const status = getStatus()

  const statusStyles: Record<SLAStatus, string> = {
    breached: 'bg-destructive/10 text-destructive border-destructive/20',
    critical: 'bg-destructive/5 text-destructive/80 border-destructive/20',
    warning: 'bg-warning/10 text-warning border-warning/20 dark:text-warning',
    ok: 'bg-success/10 text-success border-success/20',
    paused: 'bg-primary/5 text-primary border-primary/20',
  }

  const StatusIcon = () => {
    if (status === 'breached') return <AlertTriangle className="h-4 w-4" />
    if (status === 'paused') return <Pause className="h-4 w-4" />
    if (status === 'critical' || status === 'warning') return <Clock className="h-4 w-4" />
    return <CheckCircle className="h-4 w-4" />
  }

  const displayTime = businessHours ? businessTimeRemaining : timeRemaining

  if (variant === 'compact') {
    return (
      <span className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        status === 'breached' && "text-destructive",
        status === 'critical' && "text-destructive/80",
        status === 'warning' && "text-warning dark:text-warning",
        status === 'ok' && "text-success",
        status === 'paused' && "text-primary"
      )}>
        {status === 'paused' ? <Pause className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
        <span>
          {formatTime(displayTime, !!businessHours)}
          {status === 'paused' && delayReason && (
            <span className="text-[10px] opacity-75 mr-1">({delayReason})</span>
          )}
        </span>
      </span>
    )
  }

  return (
    <div className={cn(
      "inline-flex items-center gap-2 px-3 py-1.5 rounded-full border",
      statusStyles[status],
      variant === 'large' && "px-4 py-2 text-base"
    )}>
      {showIcon && <StatusIcon />}
      <span className={cn(
        "font-medium",
        variant === 'large' ? "text-base" : "text-sm"
      )}>
        {breached ? 'تجاوز SLA' : (
          <span>
            متبقي: {formatTime(displayTime, !!businessHours)}
            {status === 'paused' && delayReason && (
              <span className="text-xs opacity-75 mr-1"> ({delayReason})</span>
            )}
          </span>
        )}
      </span>
    </div>
  )
}
