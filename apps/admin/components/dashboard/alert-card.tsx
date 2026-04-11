/**
 * Alert Card Component
 * 
 * Animated alert card for escalations, SLA breaches, and warnings.
 */

'use client'

import { memo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { MotionDiv } from '@/components/lazy'
import { AlertTriangle, TrendingUp, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AlertCardProps {
    type: 'sla' | 'escalation' | 'warning'
    count: number
    title: string
    description: string
    href?: string
    delay?: number
}

const typeConfig = {
    sla: {
        bg: 'bg-gradient-to-r from-destructive/10 to-destructive/5',
        border: 'border-destructive/20',
        iconBg: 'bg-destructive/10',
        icon: AlertTriangle,
        iconColor: 'text-destructive',
        countColor: 'text-destructive'
    },
    escalation: {
        bg: 'bg-gradient-to-r from-warning/10 to-warning/5',
        border: 'border-warning/20',
        iconBg: 'bg-warning/10',
        icon: TrendingUp,
        iconColor: 'text-warning',
        countColor: 'text-warning'
    },
    warning: {
        bg: 'bg-gradient-to-r from-warning/10 to-warning/5',
        border: 'border-warning/20',
        iconBg: 'bg-warning/10',
        icon: Clock,
        iconColor: 'text-warning',
        countColor: 'text-warning'
    }
}

// PERFORMANCE: Memoized to prevent re-renders when parent updates
export const AlertCard = memo(function AlertCard({
    type,
    count,
    title,
    description,
    href,
    delay = 0
}: AlertCardProps) {
    const router = useRouter()
    const config = typeConfig[type]
    const Icon = config.icon

    // PERFORMANCE: Memoize click handler to maintain stable reference
    const handleClick = useCallback(() => {
        if (href) router.push(href)
    }, [href, router])

    return (
        <MotionDiv
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: delay / 1000 }}
            className={cn(
                'flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:shadow-card-soft',
                config.bg,
                config.border
            )}
            onClick={handleClick}
        >
            <div className="flex items-center gap-3">
                <div className={cn('rounded-lg p-2', config.iconBg)}>
                    <Icon className={cn('h-5 w-5', config.iconColor)} />
                </div>
                <div>
                    <p className="font-medium">{title}</p>
                    <p className="text-sm text-muted-foreground">{description}</p>
                </div>
            </div>
            <MotionDiv
                className={cn('text-2xl font-bold', config.countColor)}
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ 
                    duration: 0.3, 
                    delay: (delay + 200) / 1000,
                    type: 'spring',
                    stiffness: 200
                }}
            >
                {count}
            </MotionDiv>
        </MotionDiv>
    )
})

// Display name for debugging
AlertCard.displayName = 'AlertCard'

export default AlertCard
