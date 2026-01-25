/**
 * Agent Dashboard Page
 * 
 * Overview dashboard for support agents showing:
 * - KPI cards (assigned tickets, in progress, resolved today, SLA at risk)
 * - SLA compliance widget
 * - Urgent tickets list
 * - Ticket distribution chart
 */

'use client'

import { useRouter } from 'next/navigation'
import { Ticket, Clock, CheckCircle, AlertTriangle, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { SLAComplianceCard } from '@/components/dashboard/sla-compliance-card'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useBusinessHours } from '@/hooks/use-business-hours'
import { useAgentDashboard } from '@/lib/hooks/use-dashboard-data'

interface DashboardStats {
    assigned_tickets: number
    in_progress: number
    resolved_today: number
    sla_at_risk: number
    urgent_tickets: Array<{
        id: string
        ticket_number: string
        subject: string
        priority: { name: string; level: number; color: string } | null
        sla_deadline: string | null
        is_breached: boolean
        // NEW: District info
        district?: { id: string; name_ar: string } | null
    }>
    distribution: {
        open: number
        in_progress: number
        pending: number
        resolved: number
    }
    sla_stats?: {
        response_met: number
        response_breached: number
        response_compliance: number
        resolution_met: number
        resolution_breached: number
        resolution_compliance: number
    }
    // Agent info
    agent_name?: string
    team_name?: string | null
    team_id?: string | null
    // NEW: District info
    district_id?: string | null
    district_name?: string | null
}

const defaultStats: DashboardStats = {
    assigned_tickets: 0,
    in_progress: 0,
    resolved_today: 0,
    sla_at_risk: 0,
    urgent_tickets: [],
    distribution: { open: 0, in_progress: 0, pending: 0, resolved: 0 },
    agent_name: '',
    team_name: null,
    team_id: null,
    sla_stats: undefined,
    // NEW: District defaults
    district_id: null,
    district_name: null
}

export default function AgentDashboardPage() {
    const router = useRouter()
    const { businessHours } = useBusinessHours()
    
    // Use SWR hook for dashboard data with cache-first loading
    const { dashboard, isLoading, mutate } = useAgentDashboard()
    
    // Merge with defaults to ensure all properties exist
    const stats = dashboard ? { ...defaultStats, ...dashboard } : defaultStats

    // Realtime updates for ticket changes - trigger revalidation
    useTicketListRealtime(() => mutate())

    if (isLoading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold">لوحة التحكم</h1>
                    <p className="text-muted-foreground">نظرة عامة على أداءك وتذاكرك</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {stats.team_name && (
                        <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-2 text-primary">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                                <circle cx="9" cy="7" r="4"/>
                                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                            </svg>
                            <span className="text-sm font-medium">{stats.team_name}</span>
                        </div>
                    )}
                    {/* NEW: District badge */}
                    {stats.district_name && (
                        <div className="flex items-center gap-2 rounded-lg bg-blue-100 dark:bg-blue-900/20 px-4 py-2 text-blue-700 dark:text-blue-300">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                                <circle cx="12" cy="10" r="3"/>
                            </svg>
                            <span className="text-sm font-medium">{stats.district_name}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">التذاكر المعينة</CardTitle>
                        <Ticket className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.assigned_tickets}</div>
                        <p className="text-xs text-muted-foreground">التذاكر المعينة لك</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">قيد المعالجة</CardTitle>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats.in_progress}</div>
                        <p className="text-xs text-muted-foreground">تذاكر قيد العمل</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">تم حلها اليوم</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-green-600">{stats.resolved_today}</div>
                        <p className="text-xs text-muted-foreground">تذاكر محلولة اليوم</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">خطر SLA</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">{stats.sla_at_risk}</div>
                        <p className="text-xs text-muted-foreground">تذاكر معرضة لخرق SLA</p>
                    </CardContent>
                </Card>
            </div>

            {/* Urgent Tickets */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>التذاكر العاجلة</CardTitle>
                        <Button variant="outline" size="sm" onClick={() => router.push('/agent-queue')}>
                            عرض الطابور
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {!stats.urgent_tickets || stats.urgent_tickets.length === 0 ? (
                        <p className="text-center text-muted-foreground">لا توجد تذاكر عاجلة</p>
                    ) : (
                        <div className="space-y-3">
                            {stats.urgent_tickets.map((ticket) => (
                                <div
                                    key={ticket.id}
                                    className="flex cursor-pointer items-center justify-between rounded-lg border p-3 transition hover:bg-muted/50"
                                    onClick={() => router.push(`/agent-tickets/${ticket.id}`)}
                                >
                                    <div className="flex-1">
                                        <div className="mb-1 flex items-center gap-2">
                                            <span className="text-sm text-muted-foreground">
                                                #{ticket.ticket_number}
                                            </span>
                                            <PriorityBadge priority={ticket.priority} />
                                        </div>
                                        <p className="font-medium">{ticket.subject}</p>
                                    </div>
                                    {ticket.sla_deadline && (
                                        <SLACountdown
                                            deadline={ticket.sla_deadline}
                                            isBreached={ticket.is_breached}
                                            businessHours={businessHours}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Bottom Grid: SLA Compliance + Ticket Distribution */}
            <div className="grid gap-4 md:grid-cols-2">
                {/* SLA Compliance Widget */}
                {stats.sla_stats && (
                    <SLAComplianceCard
                        responseCompliance={stats.sla_stats.response_compliance}
                        resolutionCompliance={stats.sla_stats.resolution_compliance}
                        responseMet={stats.sla_stats.response_met}
                        responseBreached={stats.sla_stats.response_breached}
                        resolutionMet={stats.sla_stats.resolution_met}
                        resolutionBreached={stats.sla_stats.resolution_breached}
                    />
                )}

                {/* Ticket Distribution */}
                <Card>
                    <CardHeader>
                        <CardTitle>توزيع التذاكر</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="h-3 w-3 rounded-full bg-blue-500" />
                                    <span>مفتوحة</span>
                                </div>
                                <span className="font-bold">{stats.distribution.open}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="h-3 w-3 rounded-full bg-yellow-500" />
                                    <span>قيد المعالجة</span>
                                </div>
                                <span className="font-bold">{stats.distribution.in_progress}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="h-3 w-3 rounded-full bg-orange-500" />
                                    <span>معلقة</span>
                                </div>
                                <span className="font-bold">{stats.distribution.pending}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="h-3 w-3 rounded-full bg-green-500" />
                                    <span>محلولة</span>
                                </div>
                                <span className="font-bold">{stats.distribution.resolved}</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
