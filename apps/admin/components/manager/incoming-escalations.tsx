"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Loader2, ArrowUpRight, Clock, User, RefreshCw, AlertTriangle } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

interface EscalatedTicket {
    id: string
    ticket_id: string
    ticket_number: string
    subject: string
    from_team_name: string
    escalated_by_name?: string
    escalated_at: string
    reason?: string
    sla_status?: 'ok' | 'warning' | 'breached'
    sla_hours_remaining?: number
    assignee_id?: string
    assignee_name?: string
}

interface IncomingEscalationsProps {
    teamId?: string
    limit?: number
    className?: string
}

const slaStatusConfig = {
    ok: { color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300', label: 'ضمن SLA' },
    warning: { color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', label: 'تحذير' },
    breached: { color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300', label: 'خرق SLA' },
}

export function IncomingEscalations({
    teamId,
    limit = 10,
    className,
}: IncomingEscalationsProps) {
    const router = useRouter()
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [escalations, setEscalations] = useState<EscalatedTicket[]>([])

    const fetchEscalations = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            // Fetch escalated tickets for manager's teams in last 7 days
            const params = new URLSearchParams({ limit: limit.toString() })
            if (teamId) params.set('team_id', teamId)

            const response = await fetch(`/api/manager/escalations/incoming?${params}`)
            
            if (!response.ok) {
                throw new Error('Failed to fetch escalations')
            }

            const data = await response.json()
            setEscalations(data.data || [])
        } catch (error) {
            console.error('Error fetching incoming escalations:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [teamId, limit])

    useEffect(() => {
        fetchEscalations()
    }, [fetchEscalations])

    const formatTimeAgo = (dateString: string) => {
        const date = new Date(dateString)
        const now = new Date()
        const diffMs = now.getTime() - date.getTime()
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
        const diffDays = Math.floor(diffHours / 24)

        if (diffDays > 0) return `منذ ${diffDays} يوم`
        if (diffHours > 0) return `منذ ${diffHours} ساعة`
        return 'الآن'
    }

    return (
        <Card className={className}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <ArrowUpRight className="h-5 w-5 text-orange-500" />
                        التذاكر المصعدة الواردة
                    </CardTitle>
                    <CardDescription>
                        التذاكر التي تم تصعيدها إلى فريقك
                    </CardDescription>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => fetchEscalations(true)}
                    disabled={refreshing}
                >
                    <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
                </Button>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : escalations.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <div className="rounded-full bg-emerald-100 p-3 mb-3 dark:bg-emerald-900/30">
                            <ArrowUpRight className="h-6 w-6 text-emerald-600" />
                        </div>
                        <p className="font-medium text-emerald-600">لا توجد تذاكر مصعدة</p>
                        <p className="text-sm text-muted-foreground">
                            لم يتم تصعيد أي تذاكر إلى فريقك مؤخراً
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {escalations.map((escalation) => {
                            const slaConfig = slaStatusConfig[escalation.sla_status || 'ok']
                            
                            return (
                                <div
                                    key={escalation.id}
                                    className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors cursor-pointer"
                                    onClick={() => router.push(`/tickets/${escalation.ticket_id}`)}
                                >
                                    {/* Status Indicator */}
                                    <div className={cn(
                                        "w-1 h-full min-h-[60px] rounded-full",
                                        escalation.sla_status === 'breached' ? 'bg-rose-500' :
                                        escalation.sla_status === 'warning' ? 'bg-amber-500' : 'bg-emerald-500'
                                    )} />

                                    {/* Content */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Badge variant="outline" className="text-xs font-mono">
                                                #{escalation.ticket_number}
                                            </Badge>
                                            <Badge className={cn("text-xs", slaConfig.color)}>
                                                {slaConfig.label}
                                            </Badge>
                                        </div>

                                        <h4 className="font-medium text-sm line-clamp-1">
                                            {escalation.subject}
                                        </h4>

                                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1">
                                                <ArrowUpRight className="h-3 w-3" />
                                                من: {escalation.from_team_name}
                                            </span>
                                            <span>•</span>
                                            <span className="flex items-center gap-1">
                                                <Clock className="h-3 w-3" />
                                                {formatTimeAgo(escalation.escalated_at)}
                                            </span>
                                        </div>

                                        {escalation.reason && (
                                            <p className="mt-1 text-xs text-muted-foreground line-clamp-1">
                                                السبب: {escalation.reason}
                                            </p>
                                        )}
                                    </div>

                                    {/* Assignee */}
                                    <div className="flex items-center">
                                        {escalation.assignee_id ? (
                                            <Avatar className="h-8 w-8">
                                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                                    {escalation.assignee_name?.charAt(0) || '?'}
                                                </AvatarFallback>
                                            </Avatar>
                                        ) : (
                                            <Badge variant="outline" className="border-orange-300 text-orange-600 text-xs">
                                                غير مسند
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            )
                        })}

                        {escalations.length >= limit && (
                            <Button
                                variant="ghost"
                                className="w-full"
                                onClick={() => router.push('/manager-escalations')}
                            >
                                عرض الكل
                            </Button>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
