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
        bg: 'bg-gradient-to-r from-rose-50 to-rose-100/50 dark:from-rose-900/20 dark:to-rose-900/10',
        border: 'border-rose-200 dark:border-rose-800',
        iconBg: 'bg-rose-100 dark:bg-rose-900/50',
        icon: AlertTriangle,
        iconColor: 'text-rose-600',
        countColor: 'text-rose-600'
    },
    escalation: {
        bg: 'bg-gradient-to-r from-orange-50 to-orange-100/50 dark:from-orange-900/20 dark:to-orange-900/10',
        border: 'border-orange-200 dark:border-orange-800',
        iconBg: 'bg-orange-100 dark:bg-orange-900/50',
        icon: TrendingUp,
        iconColor: 'text-orange-600',
        countColor: 'text-orange-600'
    },
    warning: {
        bg: 'bg-gradient-to-r from-amber-50 to-amber-100/50 dark:from-amber-900/20 dark:to-amber-900/10',
        border: 'border-amber-200 dark:border-amber-800',
        iconBg: 'bg-amber-100 dark:bg-amber-900/50',
        icon: Clock,
        iconColor: 'text-amber-600',
        countColor: 'text-amber-600'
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
                'flex cursor-pointer items-center justify-between rounded-xl border p-4 transition-all hover:shadow-md',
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
