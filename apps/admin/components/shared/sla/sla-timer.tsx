'use client'

import { useState, useEffect } from 'react'
import { Clock, AlertTriangle, CheckCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SLATimerProps {
  deadline: string
  isBreached?: boolean
  variant?: 'default' | 'compact' | 'large'
  showIcon?: boolean
  onBreach?: () => void
}

type SLAStatus = 'ok' | 'warning' | 'critical' | 'breached'

export function SLATimer({ 
  deadline, 
  isBreached = false,
  variant = 'default',
  showIcon = true,
  onBreach
}: SLATimerProps) {
  const [timeRemaining, setTimeRemaining] = useState<number>(0)
  const [breached, setBreached] = useState(isBreached)

  useEffect(() => {
    const updateTimer = () => {
      const remaining = new Date(deadline).getTime() - Date.now()
      const minutes = Math.floor(remaining / 1000 / 60)
      
      setTimeRemaining(minutes)
      
      if (remaining <= 0 && !breached) {
        setBreached(true)
        onBreach?.()
      }
    }
    
    updateTimer()
    const interval = setInterval(updateTimer, 60000) // Update every minute
    return () => clearInterval(interval)
  }, [deadline, breached, onBreach])

  const formatTime = (minutes: number): string => {
    if (minutes < 0) {
      const absMinutes = Math.abs(minutes)
      if (absMinutes < 60) return `متأخر ${absMinutes}د`
      const hours = Math.floor(absMinutes / 60)
      const mins = absMinutes % 60
      return `متأخر ${hours}س ${mins}د`
    }
    if (minutes < 60) return `${minutes} دقيقة`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return mins > 0 ? `${hours}:${mins.toString().padStart(2, '0')}` : `${hours} ساعة`
  }

  const getStatus = (): SLAStatus => {
    if (breached || timeRemaining < 0) return 'breached'
    if (timeRemaining < 30) return 'critical'
    if (timeRemaining < 60) return 'warning'
    return 'ok'
  }

  const status = getStatus()

  const statusStyles: Record<SLAStatus, string> = {
    breached: 'bg-red-100 text-red-700 border-red-200',
    critical: 'bg-red-50 text-red-600 border-red-200',
    warning: 'bg-orange-50 text-orange-600 border-orange-200',
    ok: 'bg-green-50 text-green-600 border-green-200',
  }

  const StatusIcon = () => {
    if (status === 'breached') return <AlertTriangle className="h-4 w-4" />
    if (status === 'critical' || status === 'warning') return <Clock className="h-4 w-4" />
    return <CheckCircle className="h-4 w-4" />
  }

  if (variant === 'compact') {
    return (
      <span className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        status === 'breached' && "text-red-600",
        status === 'critical' && "text-red-500",
        status === 'warning' && "text-orange-500",
        status === 'ok' && "text-green-600"
      )}>
        <Clock className="h-3 w-3" />
        {formatTime(timeRemaining)}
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
        {breached ? 'تجاوز SLA' : `متبقي: ${formatTime(timeRemaining)}`}
      </span>
    </div>
  )
}
