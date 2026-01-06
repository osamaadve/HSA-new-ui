/**
 * Enhanced Manager Tickets Page
 * 
 * Advanced ticket management for support managers:
 * - Server-side filtering and pagination
 * - Table view with sortable columns
 * - Bulk actions (assign, change priority, escalate)
 * - Visual priority/status indicators
 * - SLA status highlighting
 * - Real-time updates
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
    RefreshCw, Search, Filter,
    UserPlus, AlertTriangle, Clock,
    CheckCircle2, XCircle, Loader2, ChevronDown,
    Tag
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'
import { TicketsTable } from '@/components/shared/tickets-table'
import { AdvancedFilters } from '@/components/shared/advanced-filters'
import { TicketDetailModal } from '@/components/manager/ticket-detail-modal'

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
}

// Status configuration
const statusConfig = {
    open: { label: 'مفتوحة', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300', icon: Clock },
    in_progress: { label: 'قيد المعالجة', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', icon: Loader2 },
    pending: { label: 'معلقة', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300', icon: Clock },
    resolved: { label: 'محلولة', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300', icon: CheckCircle2 },
    closed: { label: 'مغلقة', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', icon: XCircle },
}

// Priority configuration
const priorityConfig = {
    critical: { label: 'حرج', color: 'bg-rose-500 text-white', ring: 'ring-rose-500' },
    high: { label: 'عالي', color: 'bg-orange-500 text-white', ring: 'ring-orange-500' },
    medium: { label: 'متوسط', color: 'bg-amber-500 text-white', ring: 'ring-amber-500' },
    low: { label: 'منخفض', color: 'bg-slate-400 text-white', ring: 'ring-slate-400' },
}

export default function ManagerTicketsPage() {
    const router = useRouter()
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
    const [loadingPriorities, setLoadingPriorities] = useState(true)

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
    }, [currentPage, pageSize, searchQuery, selectedStatuses, selectedPriorities, selectedAgent])

    // Load priorities from database
    useEffect(() => {
        const loadPriorities = async () => {
            try {
                setLoadingPriorities(true)
                const response = await fetch('/api/manager/priorities')
                if (response.ok) {
                    const result = await response.json()
                    setPriorities((result.data || []).map((p: any) => ({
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
    }, [])

    // Load agents list
    useEffect(() => {
        const loadAgents = async () => {
            try {
                const response = await fetch('/api/manager/team')
                if (response.ok) {
                    const result = await response.json()
                    setAgents((result.data || []).map((agent: any) => ({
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

    // Realtime updates for ticket changes
    useTicketListRealtime(() => loadTickets())

    useEffect(() => {
        loadTickets()
    }, [loadTickets])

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

    const hasActiveFilters = searchQuery || selectedStatuses.length > 0 || selectedPriorities.length > 0 || selectedAgent !== ''

    // Stats summary
    const stats = useMemo(() => {
        const open = tickets.filter(t => t.status === 'open').length
        const inProgress = tickets.filter(t => t.status === 'in_progress').length
        const escalated = tickets.filter(t => t.is_escalated).length
        const unassigned = tickets.filter(t => !t.assignee_id).length
        return { open, inProgress, escalated, unassigned }
    }, [tickets])

    return (
        <motion.div
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">إدارة التذاكر</h1>
                    <p className="text-muted-foreground">
                        {totalCount} تذكرة • {stats.unassigned} غير مسندة
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadTickets(true)}
                        disabled={refreshing}
                        className="gap-2"
                    >
                        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                        تحديث
                    </Button>
                </div>
            </div>

            {/* Quick Stats */}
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
                        {/* Search - Takes more space */}
                        <div className="relative flex-1">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في التذاكر..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        {/* Advanced Filters - Auto width */}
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
                                        // Map priority names to Arabic labels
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
                    />
                </CardContent>
            </Card>

            {/* Ticket Detail Modal */}
            <TicketDetailModal
                ticketId={selectedTicketId}
                open={detailModalOpen}
                onClose={() => {
                    setDetailModalOpen(false)
                    setSelectedTicketId(null)
                }}
                onUpdate={() => loadTickets()}
            />
        </motion.div>
    )
}
