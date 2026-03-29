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
        bg: 'bg-gradient-to-br from-primary/10 to-transparent',
        border: 'border-primary/20',
        text: 'text-primary',
        iconBg: 'bg-primary/10'
    },
    success: {
        bg: 'bg-gradient-to-br from-success/10 to-transparent',
        border: 'border-success/20',
        text: 'text-success',
        iconBg: 'bg-success/10'
    },
    warning: {
        bg: 'bg-gradient-to-br from-warning/10 to-transparent',
        border: 'border-warning/20',
        text: 'text-warning',
        iconBg: 'bg-warning/10'
    },
    danger: {
        bg: 'bg-gradient-to-br from-destructive/10 to-transparent',
        border: 'border-destructive/20',
        text: 'text-destructive',
        iconBg: 'bg-destructive/10'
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
                                        isPositiveTrend ? 'text-success' : 'text-destructive'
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
