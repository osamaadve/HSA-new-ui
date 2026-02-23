/**
 * KPI Card Component
 * 
 * Animated KPI card with sparkline support for dashboard metrics.
 * Features trend indicators and colored variants.
 */

'use client'

import { ReactNode, memo } from 'react'
import { MotionDiv } from '@/components/lazy'
import { TrendingUp, TrendingDown } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface KPICardProps {
    title: string
    value: number | string
    trend?: number
    icon?: ReactNode
    variant?: 'info' | 'success' | 'warning' | 'danger'
    delay?: number
    sparklineData?: number[]
    suffix?: string
}

const variantColors = {
    info: {
        bg: 'bg-gradient-to-br from-blue-500/10 to-transparent',
        border: 'border-blue-200/50',
        text: 'text-blue-600',
        iconBg: 'bg-blue-100 dark:bg-blue-900/30'
    },
    success: {
        bg: 'bg-gradient-to-br from-emerald-500/10 to-transparent',
        border: 'border-emerald-200/50',
        text: 'text-emerald-600',
        iconBg: 'bg-emerald-100 dark:bg-emerald-900/30'
    },
    warning: {
        bg: 'bg-gradient-to-br from-amber-500/10 to-transparent',
        border: 'border-amber-200/50',
        text: 'text-amber-600',
        iconBg: 'bg-amber-100 dark:bg-amber-900/30'
    },
    danger: {
        bg: 'bg-gradient-to-br from-rose-500/10 to-transparent',
        border: 'border-rose-200/50',
        text: 'text-rose-600',
        iconBg: 'bg-rose-100 dark:bg-rose-900/30'
    }
}

// PERFORMANCE: Memoized to prevent re-renders when parent updates
export const KPICard = memo(function KPICard({
    title,
    value,
    trend,
    icon,
    variant = 'info',
    delay = 0,
    sparklineData,
    suffix
}: KPICardProps) {
    const colors = variantColors[variant]
    const isPositiveTrend = trend !== undefined && trend >= 0

    return (
        <MotionDiv
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: delay / 1000 }}
        >
            <Card className={cn(colors.bg, colors.border)}>
                <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                        <div className="flex-1">
                            <p className="text-xs text-muted-foreground">{title}</p>
                            <p className={cn('mt-1 text-2xl font-bold', colors.text)}>
                                {value}{suffix}
                            </p>
                            
                            {trend !== undefined && (
                                <div className="mt-2 flex items-center gap-2">
                                    <span className={cn(
                                        'inline-flex items-center text-xs font-medium',
                                        isPositiveTrend ? 'text-emerald-600' : 'text-rose-600'
                                    )}>
                                        {isPositiveTrend ? (
                                            <TrendingUp className="ml-1 h-3 w-3" />
                                        ) : (
                                            <TrendingDown className="ml-1 h-3 w-3" />
                                        )}
                                        {Math.abs(trend)}%
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        من الفترة السابقة
                                    </span>
                                </div>
                            )}
                        </div>
                        
                        {icon && (
                            <div className={cn('rounded-xl p-3', colors.iconBg)}>
                                <div className={colors.text}>{icon}</div>
                            </div>
                        )}
                    </div>

                    {/* Sparkline */}
                    {sparklineData && sparklineData.length > 0 && (
                        <div className="mt-3 flex items-end gap-0.5 h-8">
                            {sparklineData.map((value, i) => {
                                const max = Math.max(...sparklineData)
                                const height = max > 0 ? (value / max) * 100 : 0
                                return (
                                    <MotionDiv
                                        key={i}
                                        className={cn('flex-1 rounded-sm', colors.text, 'opacity-60')}
                                        style={{ backgroundColor: 'currentColor' }}
                                        initial={{ height: 0 }}
                                        animate={{ height: `${Math.max(height, 10)}%` }}
                                        transition={{ duration: 0.4, delay: (delay + i * 50) / 1000 }}
                                    />
                                )
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>
        </MotionDiv>
    )
})

// Display name for debugging
KPICard.displayName = 'KPICard'

export default KPICard
