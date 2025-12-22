/**
 * SLA Compliance Card Component
 * 
 * Displays SLA compliance metrics with dual progress rings
 * for Response and Resolution SLA tracking.
 */

'use client'

import { motion } from 'framer-motion'
import { Clock, CheckCircle2, AlertTriangle, Target } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface SLAComplianceCardProps {
    responseCompliance: number
    resolutionCompliance: number
    responseMet: number
    responseBreached: number
    resolutionMet: number
    resolutionBreached: number
    loading?: boolean
    delay?: number
}

// Animated progress ring component
function ProgressRing({ 
    value, 
    label, 
    color, 
    size = 80,
    delay = 0 
}: { 
    value: number
    label: string
    color: 'blue' | 'emerald' | 'amber' | 'rose'
    size?: number
    delay?: number
}) {
    const strokeWidth = 8
    const radius = (size - strokeWidth) / 2
    const circumference = radius * 2 * Math.PI
    const offset = circumference - (value / 100) * circumference

    const colorClasses = {
        blue: 'stroke-blue-500',
        emerald: 'stroke-emerald-500',
        amber: 'stroke-amber-500',
        rose: 'stroke-rose-500'
    }

    return (
        <div className="flex flex-col items-center gap-2">
            <div className="relative" style={{ width: size, height: size }}>
                {/* Background ring */}
                <svg className="absolute" width={size} height={size}>
                    <circle
                        className="stroke-muted"
                        fill="none"
                        strokeWidth={strokeWidth}
                        r={radius}
                        cx={size / 2}
                        cy={size / 2}
                    />
                </svg>
                {/* Progress ring */}
                <motion.svg 
                    className="absolute -rotate-90"
                    width={size} 
                    height={size}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: delay / 1000 }}
                >
                    <motion.circle
                        className={cn('fill-none', colorClasses[color])}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        r={radius}
                        cx={size / 2}
                        cy={size / 2}
                        initial={{ strokeDasharray: circumference, strokeDashoffset: circumference }}
                        animate={{ strokeDashoffset: offset }}
                        transition={{ duration: 1, delay: delay / 1000, ease: 'easeOut' }}
                    />
                </motion.svg>
                {/* Center text */}
                <div className="absolute inset-0 flex items-center justify-center">
                    <motion.span 
                        className="text-lg font-bold"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: (delay + 500) / 1000 }}
                    >
                        {Math.round(value)}%
                    </motion.span>
                </div>
            </div>
            <span className="text-xs text-muted-foreground font-medium">{label}</span>
        </div>
    )
}

// Stats item component
function StatItem({ 
    icon, 
    label, 
    value, 
    variant 
}: { 
    icon: React.ReactNode
    label: string
    value: number
    variant: 'success' | 'danger'
}) {
    return (
        <div className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-2',
            variant === 'success' ? 'bg-emerald-50 dark:bg-emerald-900/20' : 'bg-rose-50 dark:bg-rose-900/20'
        )}>
            <div className={cn(
                variant === 'success' ? 'text-emerald-600' : 'text-rose-600'
            )}>
                {icon}
            </div>
            <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className={cn(
                    'text-sm font-semibold',
                    variant === 'success' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                )}>{value}</p>
            </div>
        </div>
    )
}

export function SLAComplianceCard({
    responseCompliance,
    resolutionCompliance,
    responseMet,
    responseBreached,
    resolutionMet,
    resolutionBreached,
    loading = false,
    delay = 0
}: SLAComplianceCardProps) {
    if (loading) {
        return (
            <Card className="animate-pulse">
                <CardHeader>
                    <div className="h-6 w-40 rounded bg-muted" />
                </CardHeader>
                <CardContent>
                    <div className="flex justify-around">
                        <div className="h-20 w-20 rounded-full bg-muted" />
                        <div className="h-20 w-20 rounded-full bg-muted" />
                    </div>
                </CardContent>
            </Card>
        )
    }

    const overallCompliance = (responseCompliance + resolutionCompliance) / 2

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: delay / 1000 }}
        >
            <Card className={cn(
                'overflow-hidden',
                overallCompliance >= 90 
                    ? 'border-emerald-200/50 bg-gradient-to-br from-emerald-500/5 to-transparent'
                    : overallCompliance >= 70
                    ? 'border-amber-200/50 bg-gradient-to-br from-amber-500/5 to-transparent'
                    : 'border-rose-200/50 bg-gradient-to-br from-rose-500/5 to-transparent'
            )}>
                <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            'rounded-lg p-2',
                            overallCompliance >= 90 
                                ? 'bg-emerald-100 dark:bg-emerald-900/30'
                                : overallCompliance >= 70
                                ? 'bg-amber-100 dark:bg-amber-900/30'
                                : 'bg-rose-100 dark:bg-rose-900/30'
                        )}>
                            <Target className={cn(
                                'h-4 w-4',
                                overallCompliance >= 90 
                                    ? 'text-emerald-600'
                                    : overallCompliance >= 70
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                            )} />
                        </div>
                        <CardTitle className="text-base">التزام SLA</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Progress Rings */}
                    <div className="flex justify-around py-2">
                        <ProgressRing
                            value={responseCompliance}
                            label="وقت الاستجابة"
                            color={responseCompliance >= 90 ? 'emerald' : responseCompliance >= 70 ? 'amber' : 'rose'}
                            delay={delay}
                        />
                        <ProgressRing
                            value={resolutionCompliance}
                            label="وقت الحل"
                            color={resolutionCompliance >= 90 ? 'emerald' : resolutionCompliance >= 70 ? 'amber' : 'rose'}
                            delay={delay + 200}
                        />
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 gap-2">
                        <StatItem
                            icon={<CheckCircle2 className="h-4 w-4" />}
                            label="استجابة ناجحة"
                            value={responseMet}
                            variant="success"
                        />
                        <StatItem
                            icon={<AlertTriangle className="h-4 w-4" />}
                            label="استجابة متأخرة"
                            value={responseBreached}
                            variant="danger"
                        />
                        <StatItem
                            icon={<CheckCircle2 className="h-4 w-4" />}
                            label="حل ناجح"
                            value={resolutionMet}
                            variant="success"
                        />
                        <StatItem
                            icon={<AlertTriangle className="h-4 w-4" />}
                            label="حل متأخر"
                            value={resolutionBreached}
                            variant="danger"
                        />
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    )
}

export default SLAComplianceCard
