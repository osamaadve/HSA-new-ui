"use client"

import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import {
    TrendingUp,
    TrendingDown,
    Minus,
    Ticket,
    Clock,
    CheckCircle2,
    AlertTriangle,
    Users,
    UserX
} from "lucide-react"

interface QuickStatsGridProps {
    summary: {
        open_tickets?: number
        unassigned_tickets?: number
        resolved_today?: number
        resolved_this_week?: number
        sla_breached?: number
        sla_at_risk?: number
        escalated_tickets?: number
        avg_response_time_hours?: number
        total_agents?: number
        total_customers?: number
    }
    comparison?: {
        created_change_pct?: number
        resolved_change_pct?: number
        response_time_change_pct?: number
    }
    className?: string
}

interface StatCardProps {
    title: string
    value: number | string
    change?: number
    icon: React.ReactNode
    variant?: 'default' | 'warning' | 'danger' | 'success'
    suffix?: string
}

function StatCard({ title, value, change, icon, variant = 'default', suffix }: StatCardProps) {
    const variants = {
        default: 'from-blue-500/10 to-transparent border-blue-200/50 dark:border-blue-800/50',
        warning: 'from-amber-500/10 to-transparent border-amber-200/50 dark:border-amber-800/50',
        danger: 'from-red-500/10 to-transparent border-red-200/50 dark:border-red-800/50',
        success: 'from-emerald-500/10 to-transparent border-emerald-200/50 dark:border-emerald-800/50'
    }

    const iconColors = {
        default: 'text-blue-500/70',
        warning: 'text-amber-500/70',
        danger: 'text-red-500/70',
        success: 'text-emerald-500/70'
    }

    const valueColors = {
        default: 'text-blue-600 dark:text-blue-400',
        warning: 'text-amber-600 dark:text-amber-400',
        danger: 'text-red-600 dark:text-red-400',
        success: 'text-emerald-600 dark:text-emerald-400'
    }

    return (
        <Card className={cn("bg-gradient-to-br border", variants[variant])}>
            <CardContent className="p-4">
                <div className="flex items-start justify-between">
                    <div className="space-y-1">
                        <p className="text-xs text-muted-foreground font-medium">{title}</p>
                        <div className="flex items-baseline gap-1">
                            <p className={cn("text-2xl font-bold", valueColors[variant])}>
                                {value}
                            </p>
                            {suffix && (
                                <span className="text-xs text-muted-foreground">{suffix}</span>
                            )}
                        </div>
                        {change !== undefined && change !== null && (
                            <div className={cn(
                                "flex items-center gap-1 text-xs font-medium",
                                change > 0 ? "text-emerald-600" : change < 0 ? "text-red-600" : "text-muted-foreground"
                            )}>
                                {change > 0 ? (
                                    <TrendingUp className="h-3 w-3" />
                                ) : change < 0 ? (
                                    <TrendingDown className="h-3 w-3" />
                                ) : (
                                    <Minus className="h-3 w-3" />
                                )}
                                <span>{change > 0 ? '+' : ''}{change}%</span>
                                <span className="text-muted-foreground">مقارنة بالفترة السابقة</span>
                            </div>
                        )}
                    </div>
                    <div className={cn("p-2 rounded-lg bg-background/50", iconColors[variant])}>
                        {icon}
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}

export function QuickStatsGrid({ summary, comparison, className }: QuickStatsGridProps) {
    const stats = [
        {
            title: "تذاكر مفتوحة",
            value: summary.open_tickets || 0,
            change: comparison?.created_change_pct,
            icon: <Ticket className="h-5 w-5" />,
            variant: 'default' as const
        },
        {
            title: "غير مُسندة",
            value: summary.unassigned_tickets || 0,
            icon: <UserX className="h-5 w-5" />,
            variant: (summary.unassigned_tickets || 0) > 10 ? 'warning' as const : 'default' as const
        },
        {
            title: "محلولة هذا الأسبوع",
            value: summary.resolved_this_week || 0,
            change: comparison?.resolved_change_pct,
            icon: <CheckCircle2 className="h-5 w-5" />,
            variant: 'success' as const
        },
        {
            title: "تجاوزت SLA",
            value: summary.sla_breached || 0,
            icon: <AlertTriangle className="h-5 w-5" />,
            variant: (summary.sla_breached || 0) > 0 ? 'danger' as const : 'success' as const
        },
        {
            title: "متوسط وقت الاستجابة",
            value: summary.avg_response_time_hours?.toFixed(1) || '0',
            suffix: "ساعة",
            change: comparison?.response_time_change_pct ? -comparison.response_time_change_pct : undefined, // Negative is better
            icon: <Clock className="h-5 w-5" />,
            variant: 'default' as const
        },
        {
            title: "إجمالي الموظفين",
            value: summary.total_agents || 0,
            icon: <Users className="h-5 w-5" />,
            variant: 'default' as const
        }
    ]

    return (
        <div className={cn("grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4", className)}>
            {stats.map((stat, index) => (
                <StatCard key={index} {...stat} />
            ))}
        </div>
    )
}
