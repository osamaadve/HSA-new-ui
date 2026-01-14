'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Progress } from '@/components/ui/progress'
import { 
    Clock, 
    MessageCircle, 
    CheckCircle2, 
    AlertTriangle, 
    XCircle,
    Timer,
    Plus,
    Pause
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { SLAExtensionRequestDialog } from './sla-extension-request-dialog'
import { calculateBusinessHoursSLA, BusinessHoursConfig } from '@/lib/utils/business-hours-sla'

interface DualSLATimerProps {
    ticketId: string
    ticketSubject: string
    ticketStatus: string
    responseDueAt?: string | null
    resolutionDueAt?: string | null
    firstResponseAt?: string | null
    resolvedAt?: string | null
    createdAt: string
    className?: string
    compact?: boolean
    showExtensionButton?: boolean
    /** Business hours config - when provided, calculates SLA based on working hours only */
    businessHours?: BusinessHoursConfig | null
}

type SLAStatus = 'met' | 'on_track' | 'warning' | 'critical' | 'breached' | 'pending' | 'paused'

interface SLAInfo {
    status: SLAStatus
    timeRemaining: number | null // in business minutes (if businessHours provided)
    percentUsed: number
    deadline: Date | null
    isOutsideHours?: boolean
}

export function DualSLATimer({
    ticketId,
    ticketSubject,
    ticketStatus,
    responseDueAt,
    resolutionDueAt,
    firstResponseAt,
    resolvedAt,
    createdAt,
    className,
    compact = false,
    showExtensionButton = false,
    businessHours
}: DualSLATimerProps) {
    const [now, setNow] = useState(new Date())
    const [extensionDialogOpen, setExtensionDialogOpen] = useState(false)

    // Update time every minute
    useEffect(() => {
        const interval = setInterval(() => setNow(new Date()), 60000)
        return () => clearInterval(interval)
    }, [])

    const responseSLA = useMemo((): SLAInfo => {
        // Already responded
        if (firstResponseAt) {
            if (!responseDueAt) {
                return { status: 'met', timeRemaining: null, percentUsed: 0, deadline: null }
            }
            const responded = new Date(firstResponseAt)
            const deadline = new Date(responseDueAt)
            return {
                status: responded <= deadline ? 'met' : 'breached',
                timeRemaining: null,
                percentUsed: 100,
                deadline
            }
        }

        // No response deadline set
        if (!responseDueAt) {
            return { status: 'pending', timeRemaining: null, percentUsed: 0, deadline: null }
        }

        const deadline = new Date(responseDueAt)
        const created = new Date(createdAt)
        const totalTime = deadline.getTime() - created.getTime()
        const elapsed = now.getTime() - created.getTime()
        const percentUsed = Math.min(100, Math.max(0, (elapsed / totalTime) * 100))
        
        // Calculate remaining time using business hours if available
        let timeRemaining: number
        let isOutsideHours = false
        
        if (businessHours) {
            const result = calculateBusinessHoursSLA(responseDueAt, businessHours)
            timeRemaining = result.remainingBusinessMinutes
            isOutsideHours = result.isOutsideHours
        } else {
            const remaining = deadline.getTime() - now.getTime()
            timeRemaining = Math.floor(remaining / 60000)
        }

        let status: SLAStatus = 'on_track'
        if (timeRemaining < 0) {
            status = 'breached'
        } else if (isOutsideHours && businessHours) {
            status = 'paused'
        } else if (percentUsed >= 80) {
            status = 'critical'
        } else if (percentUsed >= 50) {
            status = 'warning'
        }

        return { status, timeRemaining, percentUsed, deadline, isOutsideHours }
    }, [responseDueAt, firstResponseAt, createdAt, now, businessHours])

    const resolutionSLA = useMemo((): SLAInfo => {
        // Already resolved
        if (resolvedAt) {
            if (!resolutionDueAt) {
                return { status: 'met', timeRemaining: null, percentUsed: 0, deadline: null }
            }
            const resolved = new Date(resolvedAt)
            const deadline = new Date(resolutionDueAt)
            return {
                status: resolved <= deadline ? 'met' : 'breached',
                timeRemaining: null,
                percentUsed: 100,
                deadline
            }
        }

        // Ticket closed without resolution tracking
        if (ticketStatus === 'closed') {
            return { status: 'met', timeRemaining: null, percentUsed: 100, deadline: null }
        }

        // No resolution deadline set
        if (!resolutionDueAt) {
            return { status: 'pending', timeRemaining: null, percentUsed: 0, deadline: null }
        }

        const deadline = new Date(resolutionDueAt)
        const created = new Date(createdAt)
        const totalTime = deadline.getTime() - created.getTime()
        const elapsed = now.getTime() - created.getTime()
        const percentUsed = Math.min(100, Math.max(0, (elapsed / totalTime) * 100))
        
        // Calculate remaining time using business hours if available
        let timeRemaining: number
        let isOutsideHours = false
        
        if (businessHours) {
            const result = calculateBusinessHoursSLA(resolutionDueAt, businessHours)
            timeRemaining = result.remainingBusinessMinutes
            isOutsideHours = result.isOutsideHours
        } else {
            const remaining = deadline.getTime() - now.getTime()
            timeRemaining = Math.floor(remaining / 60000)
        }

        let status: SLAStatus = 'on_track'
        if (timeRemaining < 0) {
            status = 'breached'
        } else if (isOutsideHours && businessHours) {
            status = 'paused'
        } else if (percentUsed >= 80) {
            status = 'critical'
        } else if (percentUsed >= 50) {
            status = 'warning'
        }

        return { status, timeRemaining, percentUsed, deadline, isOutsideHours }
    }, [resolutionDueAt, resolvedAt, ticketStatus, createdAt, now, businessHours])

    const formatTimeRemaining = (minutes: number | null) => {
        if (minutes === null) return '-'
        
        const absMinutes = Math.abs(minutes)
        const isOverdue = minutes < 0

        if (absMinutes < 60) {
            return `${isOverdue ? '-' : ''}${absMinutes} دقيقة`
        }
        
        const hours = Math.floor(absMinutes / 60)
        const mins = absMinutes % 60
        
        if (hours < 24) {
            return `${isOverdue ? '-' : ''}${hours}س ${mins}د`
        }
        
        const days = Math.floor(hours / 24)
        const remainingHours = hours % 24
        return `${isOverdue ? '-' : ''}${days}ي ${remainingHours}س`
    }

    const getStatusConfig = (status: SLAStatus) => {
        switch (status) {
            case 'met':
                return { 
                    icon: CheckCircle2, 
                    color: 'text-emerald-600', 
                    bgColor: 'bg-emerald-50 dark:bg-emerald-950/20',
                    borderColor: 'border-emerald-200',
                    progressColor: 'bg-emerald-500',
                    label: 'تم' 
                }
            case 'on_track':
                return { 
                    icon: Clock, 
                    color: 'text-blue-600', 
                    bgColor: 'bg-blue-50 dark:bg-blue-950/20',
                    borderColor: 'border-blue-200',
                    progressColor: 'bg-blue-500',
                    label: 'على المسار' 
                }
            case 'warning':
                return { 
                    icon: AlertTriangle, 
                    color: 'text-amber-600', 
                    bgColor: 'bg-amber-50 dark:bg-amber-950/20',
                    borderColor: 'border-amber-200',
                    progressColor: 'bg-amber-500',
                    label: 'تحذير' 
                }
            case 'critical':
                return { 
                    icon: AlertTriangle, 
                    color: 'text-orange-600', 
                    bgColor: 'bg-orange-50 dark:bg-orange-950/20',
                    borderColor: 'border-orange-200',
                    progressColor: 'bg-orange-500',
                    label: 'حرج' 
                }
            case 'breached':
                return { 
                    icon: XCircle, 
                    color: 'text-red-600', 
                    bgColor: 'bg-red-50 dark:bg-red-950/20',
                    borderColor: 'border-red-200',
                    progressColor: 'bg-red-500',
                    label: 'متجاوز' 
                }
            case 'paused':
                return { 
                    icon: Pause, 
                    color: 'text-blue-600', 
                    bgColor: 'bg-blue-50 dark:bg-blue-950/20',
                    borderColor: 'border-blue-200',
                    progressColor: 'bg-blue-400',
                    label: 'متوقف' 
                }
            case 'pending':
            default:
                return { 
                    icon: Clock, 
                    color: 'text-gray-500', 
                    bgColor: 'bg-gray-50 dark:bg-gray-950/20',
                    borderColor: 'border-gray-200',
                    progressColor: 'bg-gray-400',
                    label: 'غير محدد' 
                }
        }
    }

    const responseConfig = getStatusConfig(responseSLA.status)
    const resolutionConfig = getStatusConfig(resolutionSLA.status)

    if (compact) {
        return (
            <TooltipProvider>
                <div className={cn("flex items-center gap-2", className)}>
                    {/* Response SLA Compact */}
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn(
                                "flex items-center gap-1 px-2 py-1 rounded-md border",
                                responseConfig.bgColor,
                                responseConfig.borderColor
                            )}>
                                <MessageCircle className={cn("h-3 w-3", responseConfig.color)} />
                                <span className={cn("text-xs font-medium", responseConfig.color)}>
                                    {responseSLA.status === 'met' || responseSLA.status === 'pending'
                                        ? responseConfig.label
                                        : formatTimeRemaining(responseSLA.timeRemaining)}
                                </span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>SLA الاستجابة: {responseConfig.label}</p>
                            {responseSLA.deadline && (
                                <p className="text-xs text-muted-foreground">
                                    {responseSLA.deadline.toLocaleString('ar-SA')}
                                </p>
                            )}
                        </TooltipContent>
                    </Tooltip>

                    {/* Resolution SLA Compact */}
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className={cn(
                                "flex items-center gap-1 px-2 py-1 rounded-md border",
                                resolutionConfig.bgColor,
                                resolutionConfig.borderColor
                            )}>
                                <Timer className={cn("h-3 w-3", resolutionConfig.color)} />
                                <span className={cn("text-xs font-medium", resolutionConfig.color)}>
                                    {resolutionSLA.status === 'met' || resolutionSLA.status === 'pending'
                                        ? resolutionConfig.label
                                        : formatTimeRemaining(resolutionSLA.timeRemaining)}
                                </span>
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>SLA الحل: {resolutionConfig.label}</p>
                            {resolutionSLA.deadline && (
                                <p className="text-xs text-muted-foreground">
                                    {resolutionSLA.deadline.toLocaleString('ar-SA')}
                                </p>
                            )}
                        </TooltipContent>
                    </Tooltip>
                </div>
            </TooltipProvider>
        )
    }

    return (
        <>
            <Card className={cn("overflow-hidden", className)}>
                <CardContent className="p-4 space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-medium flex items-center gap-2">
                            <Clock className="h-4 w-4" />
                            حالة SLA
                        </h3>
                        {showExtensionButton && ticketStatus !== 'resolved' && ticketStatus !== 'closed' && (
                            <Button 
                                variant="ghost" 
                                size="sm"
                                onClick={() => setExtensionDialogOpen(true)}
                            >
                                <Plus className="h-4 w-4 ml-1" />
                                طلب تمديد
                            </Button>
                        )}
                    </div>

                    {/* Response SLA */}
                    <div className={cn(
                        "p-3 rounded-lg border",
                        responseConfig.bgColor,
                        responseConfig.borderColor
                    )}>
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <MessageCircle className={cn("h-4 w-4", responseConfig.color)} />
                                <span className="text-sm font-medium">الاستجابة الأولى</span>
                            </div>
                            <Badge variant="outline" className={cn(responseConfig.color, "border-current")}>
                                {responseConfig.label}
                            </Badge>
                        </div>
                        
                        {responseSLA.status !== 'pending' && responseSLA.status !== 'met' && (
                            <>
                                <Progress 
                                    value={responseSLA.percentUsed} 
                                    className="h-2 mb-2"
                                />
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    <span>المتبقي: {formatTimeRemaining(responseSLA.timeRemaining)}</span>
                                    {responseSLA.deadline && (
                                        <span>{responseSLA.deadline.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}</span>
                                    )}
                                </div>
                            </>
                        )}
                        
                        {responseSLA.status === 'met' && firstResponseAt && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                تم الرد في {new Date(firstResponseAt).toLocaleString('ar-SA')}
                            </div>
                        )}
                    </div>

                    {/* Resolution SLA */}
                    <div className={cn(
                        "p-3 rounded-lg border",
                        resolutionConfig.bgColor,
                        resolutionConfig.borderColor
                    )}>
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <Timer className={cn("h-4 w-4", resolutionConfig.color)} />
                                <span className="text-sm font-medium">الحل</span>
                            </div>
                            <Badge variant="outline" className={cn(resolutionConfig.color, "border-current")}>
                                {resolutionConfig.label}
                            </Badge>
                        </div>
                        
                        {resolutionSLA.status !== 'pending' && resolutionSLA.status !== 'met' && (
                            <>
                                <Progress 
                                    value={resolutionSLA.percentUsed} 
                                    className="h-2 mb-2"
                                />
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    <span>المتبقي: {formatTimeRemaining(resolutionSLA.timeRemaining)}</span>
                                    {resolutionSLA.deadline && (
                                        <span>{resolutionSLA.deadline.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}</span>
                                    )}
                                </div>
                            </>
                        )}
                        
                        {resolutionSLA.status === 'met' && resolvedAt && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                تم الحل في {new Date(resolvedAt).toLocaleString('ar-SA')}
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            <SLAExtensionRequestDialog
                open={extensionDialogOpen}
                onOpenChange={setExtensionDialogOpen}
                ticketId={ticketId}
                ticketSubject={ticketSubject}
                responseDueAt={responseDueAt}
                resolutionDueAt={resolutionDueAt}
            />
        </>
    )
}
