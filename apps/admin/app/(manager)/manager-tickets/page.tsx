/**
 * Enhanced Manager Tickets Page
 * 
 * Advanced ticket management and dashboard for support managers:
 * - Professional analytics dashboard with time filters
 * - Quick stats grid with trend comparisons
 * - Agent performance leaderboard
 * - SLA alerts widget
 * - Server-side filtering and pagination
 * - Bulk actions (assign, change priority, escalate)
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { MotionDiv } from '@/components/lazy'
import { useRouter } from 'next/navigation'
import {
    RefreshCw, Search,
    UserPlus, AlertTriangle, Clock,
    CheckCircle2, XCircle, Loader2,
    BarChart3, List
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from '@/lib/utils'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'
import { TicketsTable } from '@/components/shared/tickets-table'
import { AdvancedFilters } from '@/components/shared/advanced-filters'
import { TicketDetailModal } from '@/components/manager/ticket-detail-modal'
import { EvaluationMetrics } from '@/components/dashboard/evaluation-metrics'
import { TicketTrendsChart } from '@/components/dashboard/ticket-trends-chart'
import { QuickStatsGrid } from '@/components/dashboard/quick-stats-grid'
import { AgentLeaderboard } from '@/components/dashboard/agent-leaderboard'
import { TimeRangeFilter } from '@/components/dashboard/time-range-filter'
import { SlaAlertsWidget } from '@/components/dashboard/sla-alerts-widget'
import { ManagedTeamsCard } from '@/components/dashboard/managed-teams-card'
import { PendingStatusReviewPanel } from '@/components/manager/pending-status-review-panel'
import { useBusinessHours } from '@/hooks/use-business-hours'

interface Ticket {
    id: string
    ticket_number: string
    subject: string
    description?: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    source: string
    created_at: string
    updated_at: string
    sla_deadline?: string
    is_escalated?: boolean
    priority_name?: string
    priority_level?: number
    priority_color?: string
    category_name?: string
    assignee_id?: string
    assignee_name?: string
    requester_name?: string
    team_name?: string
    // NEW: Civil Services fields
    district_id?: string
    district_name?: string
    service_catalog_id?: string
    service_name?: string
}

interface DashboardData {
    summary: Record<string, number | undefined>
    comparison: Record<string, number | undefined>
    evaluations: Record<string, number | undefined>
    agents: Array<{ agent_id: string; agent_name: string; team_id?: string; team_name?: string; current_workload: number; max_capacity: number; tickets_handled: number; tickets_resolved: number; resolved_today: number; resolved_this_week: number; avg_response_minutes: number; avg_resolution_hours: number; role: string; avatar_url?: string | null; email?: string }>
    topPerformers: Array<{ agent_id: string; agent_name: string; team_id?: string; team_name?: string; current_workload: number; max_capacity: number; tickets_handled: number; tickets_resolved: number; resolved_today: number; resolved_this_week: number; avg_response_minutes: number; avg_resolution_hours: number; role: string; avatar_url?: string | null; email?: string }>
    trends: Array<{ date: string; created: number; resolved: number; open: number }>
    period: { days: number; label: string }
    managedTeams?: { id: string; name: string; agent_count?: number }[]
}

// Status configuration
const statusConfig = {
    open: { label: 'مفتوحة', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300', icon: Clock },
    in_progress: { label: 'قيد المعالجة', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', icon: Loader2 },
    pending: { label: 'معلقة', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300', icon: Clock },
    resolved: { label: 'محلولة', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300', icon: CheckCircle2 },
    closed: { label: 'مغلقة', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', icon: XCircle },
}

export default function ManagerTicketsPage() {
    const { businessHours } = useBusinessHours()
    const [tickets, setTickets] = useState<Ticket[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
    const [selectedPriorities, setSelectedPriorities] = useState<string[]>([])
    const [selectedAgent, setSelectedAgent] = useState<string>('')
    const [agents, setAgents] = useState<{ id: string; name: string; email?: string }[]>([])
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(20)
    const [totalPages, setTotalPages] = useState(0)
    const [totalCount, setTotalCount] = useState(0)
    const [priorities, setPriorities] = useState<{ id: string; name: string; level: number; color: string }[]>([])
    const [, setLoadingPriorities] = useState(true)
    // NEW: District filter
    const [, setDistricts] = useState<{ id: string; name: string }[]>([])
    const [selectedDistrict] = useState<string>('')

    // Enhanced Dashboard State
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
    const [loadingDashboard, setLoadingDashboard] = useState(false)
    const [daysFilter, setDaysFilter] = useState(7)

    // Ticket detail modal state
    const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
    const [detailModalOpen, setDetailModalOpen] = useState(false)

    const loadTickets = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            // Build query params
            const params = new URLSearchParams()
            params.set('page', currentPage.toString())
            params.set('limit', pageSize.toString())
            if (searchQuery) params.set('search', searchQuery)
            // Handle multi-select filters
            if (selectedStatuses.length > 0) params.set('status', selectedStatuses.join(','))
            if (selectedPriorities.length > 0) params.set('priority', selectedPriorities.join(','))
            if (selectedAgent) params.set('assignee', selectedAgent)
            if (selectedDistrict) params.set('district', selectedDistrict)  // NEW: district filter

            const response = await fetch(`/api/manager/tickets?${params.toString()}`)

            if (!response.ok) {
                throw new Error('Failed to load tickets')
            }

            const result = await response.json()
            setTickets(result.data || [])
            setTotalPages(result.meta?.totalPages || 1)
            setTotalCount(result.meta?.total || result.data?.length || 0)
        } catch (error) {
            console.error('Error loading tickets:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [currentPage, pageSize, searchQuery, selectedStatuses, selectedPriorities, selectedAgent, selectedDistrict])

    const loadDashboard = useCallback(async () => {
        try {
            setLoadingDashboard(true)
            const response = await fetch(`/api/manager/metrics/dashboard?days=${daysFilter}`)
            if (response.ok) {
                const result = await response.json()
                setDashboardData(result.data)
            }
        } catch (error) {
            console.error('Error loading dashboard:', error)
        } finally {
            setLoadingDashboard(false)
        }
    }, [daysFilter])

    // Load priorities from database
    useEffect(() => {
        const loadPriorities = async () => {
            try {
                setLoadingPriorities(true)
                const response = await fetch('/api/manager/priorities')
                if (response.ok) {
                    const result = await response.json()
                    setPriorities((result.data || []).map((p: { id: string; name: string; level: number; color: string }) => ({
                        id: p.id,
                        name: p.name,
                        level: p.level,
                        color: p.color
                    })))
                }
            } catch (error) {
                console.error('Error loading priorities:', error)
            } finally {
                setLoadingPriorities(false)
            }
        }
        loadPriorities()
        loadDashboard()
    }, [loadDashboard])

    // Load agents list
    useEffect(() => {
        const loadAgents = async () => {
            try {
                const response = await fetch('/api/manager/team')
                if (response.ok) {
                    const result = await response.json()
                    setAgents((result.data || []).map((agent: { id: string; full_name?: string; email: string }) => ({
                        id: agent.id,
                        name: agent.full_name || agent.email,
                        email: agent.email
                    })))
                }
            } catch (error) {
                console.error('Error loading agents:', error)
            }
        }
        loadAgents()
    }, [])

    // NEW: Load districts for filter
    useEffect(() => {
        const loadDistricts = async () => {
            try {
                const response = await fetch('/api/support/districts')
                if (response.ok) {
                    const result = await response.json()
                    setDistricts((result.data || []).map((d: { id: string; name_ar?: string; name?: string }) => ({
                        id: d.id,
                        name: d.name_ar || d.name
                    })))
                }
            } catch (error) {
                console.error('Error loading districts:', error)
            }
        }
        loadDistricts()
    }, [])

    // Realtime updates for ticket changes
    useTicketListRealtime(() => {
        loadTickets()
        loadDashboard()
    })

    useEffect(() => {
        loadTickets()
    }, [loadTickets])

    // Reload dashboard when time filter changes
    useEffect(() => {
        loadDashboard()
    }, [daysFilter, loadDashboard])

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (currentPage === 1) loadTickets()
            else setCurrentPage(1)
        }, 300)
        return () => clearTimeout(timer)
    }, [searchQuery])

    const handlePageSizeChange = (newSize: number) => {
        setPageSize(newSize)
        setCurrentPage(1) // Reset to first page when changing page size
    }

    const clearFilters = () => {
        setSearchQuery('')
        setSelectedStatuses([])
        setSelectedPriorities([])
        setSelectedAgent('')
        setCurrentPage(1)
    }

    // Stats summary for the Tickets Tab
    const stats = useMemo(() => {
        const open = tickets.filter(t => t.status === 'open').length
        const inProgress = tickets.filter(t => t.status === 'in_progress').length
        const escalated = tickets.filter(t => t.is_escalated).length
        const unassigned = tickets.filter(t => !t.assignee_id).length
        return { open, inProgress, escalated, unassigned }
    }, [tickets])

    const handleRefreshAll = () => {
        loadTickets(true)
        loadDashboard()
    }

    return (
        <MotionDiv
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">إدارة التذاكر</h1>
                    <p className="text-muted-foreground">
                        لوحة التحكم وإدارة تذاكر الدعم الفني
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRefreshAll}
                        disabled={refreshing || loadingDashboard}
                        className="gap-2"
                    >
                        <RefreshCw className={cn('h-4 w-4', (refreshing || loadingDashboard) && 'animate-spin')} />
                        تحديث البيانات
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="dashboard" className="space-y-6">
                <TabsList className="grid w-full max-w-[400px] grid-cols-2">
                    <TabsTrigger value="dashboard" className="gap-2">
                        <BarChart3 className="h-4 w-4" />
                        التحليلات والمؤشرات
                    </TabsTrigger>
                    <TabsTrigger value="tickets" className="gap-2">
                        <List className="h-4 w-4" />
                        قائمة التذاكر
                    </TabsTrigger>
                </TabsList>

                {/* ============ ENHANCED DASHBOARD TAB ============ */}
                <TabsContent value="dashboard" className="space-y-6">
                    {/* Time Range Filter */}
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold">نظرة عامة على الأداء</h2>
                        <TimeRangeFilter
                            value={daysFilter}
                            onChange={setDaysFilter}
                        />
                    </div>

                    {/* Quick Stats Grid */}
                    {dashboardData && (
                        <QuickStatsGrid
                            summary={dashboardData.summary}
                            comparison={dashboardData.comparison}
                        />
                    )}

                    {/* Main Dashboard Grid */}
                    <div className="grid gap-6 lg:grid-cols-3">
                        {/* Left Column - Charts */}
                        <div className="lg:col-span-2 space-y-6">
                            {/* Ticket Trends Chart */}
                            <TicketTrendsChart
                                data={dashboardData?.trends || []}
                                loading={loadingDashboard}
                            />

                            {/* Evaluation Metrics */}
                            <EvaluationMetrics />
                        </div>

                        {/* Right Column - Widgets */}
                        <div className="space-y-6">
                            {/* SLA Alerts */}
                            <SlaAlertsWidget
                                breached={dashboardData?.summary?.sla_breached || 0}
                                atRisk={dashboardData?.summary?.sla_at_risk || 0}
                                pendingExtensions={dashboardData?.evaluations?.pending_evaluations || 0}
                                onViewBreached={() => {
                                    // Navigate to tickets tab with SLA filter
                                    setSelectedStatuses(['open', 'in_progress'])
                                }}
                            />

                            {/* Agent Leaderboard */}
                            <AgentLeaderboard
                                agents={dashboardData?.agents || []}
                                topPerformers={dashboardData?.topPerformers}
                            />

                            {/* Pending Status Requests */}
                            <PendingStatusReviewPanel
                                teamAgents={dashboardData?.agents?.map((a) => ({
                                    id: a.agent_id,
                                    full_name: a.agent_name,
                                    team_id: a.team_id || ''
                                })) || []}
                                onActionComplete={() => loadDashboard()}
                            />

                            {/* Managed Teams */}
                            {dashboardData?.managedTeams && dashboardData.managedTeams.length > 0 && (
                                <ManagedTeamsCard
                                    teams={dashboardData.managedTeams}
                                />
                            )}
                        </div>
                    </div>
                </TabsContent>

                {/* ============ TICKETS LIST TAB ============ */}
                <TabsContent value="tickets" className="space-y-6">
                    {/* Quick Stats - Only for List View */}
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <Card className="bg-gradient-to-br from-blue-500/10 to-transparent border-blue-200/50">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs text-muted-foreground">مفتوحة</p>
                                        <p className="text-2xl font-bold text-blue-600">{stats.open}</p>
                                    </div>
                                    <Clock className="h-8 w-8 text-blue-500/50" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="bg-gradient-to-br from-amber-500/10 to-transparent border-amber-200/50">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs text-muted-foreground">قيد المعالجة</p>
                                        <p className="text-2xl font-bold text-amber-600">{stats.inProgress}</p>
                                    </div>
                                    <Loader2 className="h-8 w-8 text-amber-500/50" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="bg-gradient-to-br from-rose-500/10 to-transparent border-rose-200/50">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs text-muted-foreground">تصعيدات</p>
                                        <p className="text-2xl font-bold text-rose-600">{stats.escalated}</p>
                                    </div>
                                    <AlertTriangle className="h-8 w-8 text-rose-500/50" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className="bg-gradient-to-br from-orange-500/10 to-transparent border-orange-200/50">
                            <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-xs text-muted-foreground">غير مسندة</p>
                                        <p className="text-2xl font-bold text-orange-600">{stats.unassigned}</p>
                                    </div>
                                    <UserPlus className="h-8 w-8 text-orange-500/50" />
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Search & Advanced Filters */}
                    <Card>
                        <CardContent className="p-4">
                            <div className="flex flex-col lg:flex-row items-stretch lg:items-start gap-4">
                                {/* Search */}
                                <div className="relative flex-1">
                                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="بحث في التذاكر..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="pr-10"
                                    />
                                </div>

                                {/* Advanced Filters */}
                                <div className="lg:flex-none">
                                    <AdvancedFilters
                                        selectedStatuses={selectedStatuses}
                                        onStatusChange={setSelectedStatuses}
                                        statusOptions={Object.entries(statusConfig).map(([value, config]) => ({
                                            value,
                                            label: config.label,
                                            color: config.color.split(' ')[0]
                                        }))}
                                        selectedPriorities={selectedPriorities}
                                        onPriorityChange={setSelectedPriorities}
                                        priorityOptions={priorities.map(p => ({
                                            value: p.name.toLowerCase(),
                                            label: (() => {
                                                const labels: Record<string, string> = {
                                                    'critical': 'حرج',
                                                    'high': 'عالي',
                                                    'medium': 'متوسط',
                                                    'low': 'منخفض'
                                                }
                                                return labels[p.name.toLowerCase()] || p.name
                                            })(),
                                            color: p.color || 'bg-slate-500'
                                        }))}
                                        selectedAgent={selectedAgent}
                                        onAgentChange={setSelectedAgent}
                                        agents={agents}
                                        onClearAll={clearFilters}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Tickets Table */}
                    <Card>
                        <CardContent className="p-6">
                            <TicketsTable
                                tickets={tickets}
                                loading={loading}
                                currentPage={currentPage}
                                totalPages={totalPages}
                                pageSize={pageSize}
                                totalCount={totalCount}
                                onPageChange={setCurrentPage}
                                onPageSizeChange={handlePageSizeChange}
                                onTicketClick={(id) => {
                                    setSelectedTicketId(id)
                                    setDetailModalOpen(true)
                                }}
                                businessHours={businessHours}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Ticket Detail Modal - Accessible from anywhere */}
            <TicketDetailModal
                ticketId={selectedTicketId}
                open={detailModalOpen}
                onClose={() => {
                    setDetailModalOpen(false)
                    setSelectedTicketId(null)
                }}
                onUpdate={() => loadTickets()}
            />
        </MotionDiv>
    )
}
