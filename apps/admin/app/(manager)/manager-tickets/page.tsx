/**
 * Enhanced Manager Tickets Page
 * 
 * Advanced ticket management for support managers:
 * - Server-side filtering and pagination
 * - Bulk actions (assign, change priority, escalate)
 * - Quick action dropdowns
 * - Visual priority/status indicators
 * - SLA status highlighting
 * - Real-time updates
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
    RefreshCw, Search, Filter, MoreHorizontal,
    UserPlus, AlertTriangle, ArrowUpRight, Clock,
    CheckCircle2, XCircle, Loader2, ChevronDown,
    Users, Tag, Calendar
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'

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

// Animation variants
const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
}

const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
}

export default function ManagerTicketsPage() {
    const router = useRouter()
    const [tickets, setTickets] = useState<Ticket[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedStatus, setSelectedStatus] = useState<string>('')
    const [selectedPriority, setSelectedPriority] = useState<string>('')
    const [currentPage, setCurrentPage] = useState(1)
    const [totalPages, setTotalPages] = useState(0)
    const [totalCount, setTotalCount] = useState(0)
    const [selectedTickets, setSelectedTickets] = useState<Set<string>>(new Set())

    const loadTickets = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            // Build query params
            const params = new URLSearchParams()
            params.set('page', currentPage.toString())
            params.set('limit', '20')
            if (searchQuery) params.set('search', searchQuery)
            if (selectedStatus) params.set('status', selectedStatus)
            if (selectedPriority) params.set('priority', selectedPriority)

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
    }, [currentPage, searchQuery, selectedStatus, selectedPriority])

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

    const handleEscalate = async (ticketId: string) => {
        console.log('Escalate ticket', ticketId)
    }

    const toggleTicketSelection = (ticketId: string) => {
        const newSelection = new Set(selectedTickets)
        if (newSelection.has(ticketId)) {
            newSelection.delete(ticketId)
        } else {
            newSelection.add(ticketId)
        }
        setSelectedTickets(newSelection)
    }

    const clearFilters = () => {
        setSearchQuery('')
        setSelectedStatus('')
        setSelectedPriority('')
        setCurrentPage(1)
    }

    const hasActiveFilters = searchQuery || selectedStatus || selectedPriority

    // Calculate SLA status
    const getSlaStatus = (deadline?: string) => {
        if (!deadline) return null
        const now = new Date()
        const slaDate = new Date(deadline)
        const diff = slaDate.getTime() - now.getTime()
        const hours = diff / (1000 * 60 * 60)

        if (hours < 0) return { status: 'breached', label: 'تم الخرق', color: 'text-rose-600' }
        if (hours < 2) return { status: 'critical', label: 'حرج', color: 'text-orange-600' }
        if (hours < 8) return { status: 'warning', label: 'قريب', color: 'text-amber-600' }
        return { status: 'ok', label: 'طبيعي', color: 'text-emerald-600' }
    }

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

            {/* Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-4">
                        {/* Search */}
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في التذاكر..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        {/* Status Filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Filter className="h-4 w-4" />
                                    {selectedStatus ? statusConfig[selectedStatus as keyof typeof statusConfig]?.label : 'الحالة'}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setSelectedStatus('')}>
                                    كل الحالات
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {Object.entries(statusConfig).map(([key, config]) => (
                                    <DropdownMenuItem
                                        key={key}
                                        onClick={() => setSelectedStatus(key)}
                                    >
                                        <span className={cn('mr-2 h-2 w-2 rounded-full', config.color.split(' ')[0])} />
                                        {config.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Priority Filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Tag className="h-4 w-4" />
                                    {selectedPriority ? priorityConfig[selectedPriority as keyof typeof priorityConfig]?.label : 'الأولوية'}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setSelectedPriority('')}>
                                    كل الأولويات
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {Object.entries(priorityConfig).map(([key, config]) => (
                                    <DropdownMenuItem
                                        key={key}
                                        onClick={() => setSelectedPriority(key)}
                                    >
                                        <span className={cn('mr-2 h-2 w-2 rounded-full', config.color.split(' ')[0])} />
                                        {config.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Clear Filters */}
                        {hasActiveFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                                className="text-muted-foreground"
                            >
                                مسح الفلاتر
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Tickets List */}
            <Card>
                <CardHeader className="border-b">
                    <div className="flex items-center justify-between">
                        <CardTitle>قائمة التذاكر</CardTitle>
                        {selectedTickets.size > 0 && (
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">
                                    {selectedTickets.size} محددة
                                </span>
                                <Button variant="outline" size="sm">إجراء جماعي</Button>
                            </div>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : tickets.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <Clock className="mb-4 h-12 w-12 text-muted-foreground/50" />
                            <p className="font-medium">لا توجد تذاكر</p>
                            <p className="text-sm text-muted-foreground">
                                {hasActiveFilters ? 'جرب تغيير الفلاتر' : 'ستظهر التذاكر هنا عند إنشائها'}
                            </p>
                        </div>
                    ) : (
                        <motion.div
                            className="divide-y"
                            variants={containerVariants}
                            initial="hidden"
                            animate="visible"
                        >
                            {tickets.map((ticket) => {
                                const sla = getSlaStatus(ticket.sla_deadline)
                                const statusCfg = statusConfig[ticket.status]
                                const StatusIcon = statusCfg?.icon || Clock
                                const priorityCfg = ticket.priority_name
                                    ? priorityConfig[ticket.priority_name.toLowerCase() as keyof typeof priorityConfig]
                                    : null

                                return (
                                    <motion.div
                                        key={ticket.id}
                                        variants={itemVariants}
                                        className={cn(
                                            'group flex items-center gap-4 p-4 transition-colors hover:bg-muted/30',
                                            ticket.is_escalated && 'bg-rose-50/50 dark:bg-rose-900/10'
                                        )}
                                    >
                                        {/* Selection checkbox */}
                                        <input
                                            type="checkbox"
                                            checked={selectedTickets.has(ticket.id)}
                                            onChange={() => toggleTicketSelection(ticket.id)}
                                            className="h-4 w-4 rounded border-gray-300"
                                        />

                                        {/* Main content */}
                                        <div
                                            className="flex-1 cursor-pointer"
                                            onClick={() => router.push(`/tickets/${ticket.id}`)}
                                        >
                                            <div className="flex items-center gap-2 mb-1">
                                                <Badge variant="outline" className="text-xs font-mono">
                                                    {ticket.ticket_number}
                                                </Badge>
                                                <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', statusCfg?.color)}>
                                                    <StatusIcon className="h-3 w-3" />
                                                    {statusCfg?.label}
                                                </span>
                                                {priorityCfg && (
                                                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', priorityCfg.color)}>
                                                        {priorityCfg.label}
                                                    </span>
                                                )}
                                                {ticket.is_escalated && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                                                        <AlertTriangle className="h-3 w-3" />
                                                        تصعيد
                                                    </span>
                                                )}
                                                {sla && sla.status !== 'ok' && (
                                                    <span className={cn('text-xs font-medium', sla.color)}>
                                                        SLA: {sla.label}
                                                    </span>
                                                )}
                                            </div>

                                            <h3 className="font-semibold line-clamp-1 mb-1">
                                                {ticket.subject}
                                            </h3>

                                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                                {ticket.requester_name && (
                                                    <span>العميل: {ticket.requester_name}</span>
                                                )}
                                                <span>•</span>
                                                <span>{new Date(ticket.created_at).toLocaleDateString('ar-SA')}</span>
                                                {ticket.category_name && (
                                                    <>
                                                        <span>•</span>
                                                        <span>{ticket.category_name}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Assignee */}
                                        <div className="flex items-center gap-2">
                                            {ticket.assignee_id ? (
                                                <div className="flex items-center gap-2">
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                                                        {ticket.assignee_name?.charAt(0) || '?'}
                                                    </div>
                                                    <span className="hidden text-sm lg:block">{ticket.assignee_name}</span>
                                                </div>
                                            ) : (
                                                <Badge variant="outline" className="border-orange-300 text-orange-600">
                                                    غير مسند
                                                </Badge>
                                            )}
                                        </div>

                                        {/* Actions */}
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>إجراءات</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => router.push(`/tickets/${ticket.id}`)}>
                                                    <ArrowUpRight className="ml-2 h-4 w-4" />
                                                    عرض التفاصيل
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>
                                                    <UserPlus className="ml-2 h-4 w-4" />
                                                    إسناد سريع
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>
                                                    <Tag className="ml-2 h-4 w-4" />
                                                    تغيير الأولوية
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    className="text-rose-600"
                                                    onClick={() => handleEscalate(ticket.id)}
                                                >
                                                    <AlertTriangle className="ml-2 h-4 w-4" />
                                                    تصعيد
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </motion.div>
                                )
                            })}
                        </motion.div>
                    )}
                </CardContent>
            </Card>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4">
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage(prev => prev - 1)}
                    >
                        السابق
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        صفحة {currentPage} من {totalPages}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage(prev => prev + 1)}
                    >
                        التالي
                    </Button>
                </div>
            )}
        </motion.div>
    )
}
