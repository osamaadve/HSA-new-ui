/**
 * Customer Tickets List Page - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware classes for proper dark mode support
 */

'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Search, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useAuth } from '@/app/providers'
import { getStatusColor } from '@/lib/design-tokens/customer'

interface Ticket {
    id: string
    ticket_number: string
    subject: string
    status: 'open' | 'in_progress' | 'pending' | 'solved' | 'resolved' | 'closed'
    priority?: {
        name: string
        level: number
    }
    category?: {
        name: string
    }
    created_at: string
    updated_at: string
    unread_count?: number
    last_activity_at?: string
    // NEW: Civil Services fields
    district?: {
        id: string
        name_ar: string
    } | null
    service?: {
        id: string
        service_name_ar: string
    } | null
}

const statusLabels: Record<string, string> = {
    open: 'مفتوحة',
    in_progress: 'قيد المعالجة',
    pending: 'معلقة',
    solved: 'محلولة',
    resolved: 'تم الحل',
    closed: 'مغلقة',
}

const ITEMS_PER_PAGE = 10

export default function CustomerTicketsListPage() {
    const router = useRouter()
    const { toast } = useToast()
    const { user } = useAuth()

    const [tickets, setTickets] = useState<Ticket[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState<string>('all')
    const [currentPage, setCurrentPage] = useState(1)

    const loadTickets = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/customer/tickets')
            if (!response.ok) throw new Error('Failed to load tickets')
            const data = await response.json()
            setTickets(data.data || [])
        } catch (error) {
            console.error('Error loading tickets:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تحميل التذاكر',
                variant: 'destructive',
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadTickets()
    }, [])

    useTicketListRealtime(loadTickets)

    const sortedTickets = useMemo(() => {
        return [...tickets].sort((a, b) => {
            const dateA = new Date(a.last_activity_at || a.updated_at || a.created_at)
            const dateB = new Date(b.last_activity_at || b.updated_at || b.created_at)
            return dateB.getTime() - dateA.getTime()
        })
    }, [tickets])

    const filteredTickets = useMemo(() => {
        return sortedTickets.filter(ticket => {
            const matchesSearch = !searchQuery ||
                ticket.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
                ticket.ticket_number.includes(searchQuery)
            const matchesStatus = statusFilter === 'all' ||
                ticket.status === statusFilter ||
                (statusFilter === 'solved' && (ticket.status === 'solved' || ticket.status === 'resolved'))
            return matchesSearch && matchesStatus
        })
    }, [sortedTickets, searchQuery, statusFilter])

    const totalPages = Math.ceil(filteredTickets.length / ITEMS_PER_PAGE)
    const paginatedTickets = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE
        return filteredTickets.slice(start, start + ITEMS_PER_PAGE)
    }, [filteredTickets, currentPage])

    useEffect(() => {
        setCurrentPage(1)
    }, [searchQuery, statusFilter])

    const formatRelativeTime = (date: string) => {
        const now = new Date()
        const past = new Date(date)
        const diffInMinutes = Math.floor((now.getTime() - past.getTime()) / (1000 * 60))

        if (diffInMinutes < 1) return 'الآن'
        if (diffInMinutes < 60) return `${diffInMinutes} د`
        if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} س`
        if (diffInMinutes < 10080) return `${Math.floor(diffInMinutes / 1440)} ي`
        return new Date(date).toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' })
    }

    const handleTicketClick = (id: string) => {
        router.push(`/my-tickets/${id}`)
    }

    const statusCounts = {
        all: tickets.length,
        open: tickets.filter(t => t.status === 'open').length,
        in_progress: tickets.filter(t => t.status === 'in_progress').length,
        pending: tickets.filter(t => t.status === 'pending').length,
        solved: tickets.filter(t => t.status === 'solved' || t.status === 'resolved').length,
        closed: tickets.filter(t => t.status === 'closed').length,
    }

    const totalUnread = tickets.reduce((sum, t) => sum + (t.unread_count || 0), 0)

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-4">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <h1 className="text-xl font-bold text-foreground">تذاكري</h1>
                    {totalUnread > 0 && (
                        <Badge variant="destructive" className="h-5 px-1.5 text-xs">
                            {totalUnread} جديد
                        </Badge>
                    )}
                </div>
                <Button size="sm" onClick={() => router.push('/my-tickets/new')}>
                    <Plus className="ml-1 h-4 w-4" />
                    تذكرة جديدة
                </Button>
            </div>

            {/* Search & Filter */}
            <div className="space-y-3 mb-4">
                <div className="relative">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="البحث بالموضوع أو رقم التذكرة..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pr-10 h-9 text-sm"
                    />
                </div>

                {/* Status Tabs */}
                <div className="flex gap-1 overflow-x-auto pb-1">
                    {[
                        { key: 'all', label: 'الكل' },
                        { key: 'open', label: 'مفتوحة' },
                        { key: 'in_progress', label: 'قيد المعالجة' },
                        { key: 'pending', label: 'معلقة' },
                        { key: 'solved', label: 'محلولة' },
                        { key: 'closed', label: 'مغلقة' },
                    ].map((tab) => (
                        <button
                            key={tab.key}
                            onClick={() => setStatusFilter(tab.key)}
                            className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-colors ${statusFilter === tab.key
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                                }`}
                        >
                            {tab.label}
                            <span className="mr-1 opacity-70">({statusCounts[tab.key as keyof typeof statusCounts] || 0})</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Tickets List */}
            {filteredTickets.length === 0 ? (
                <div className="text-center py-12 bg-muted/50 rounded-lg">
                    <p className="text-muted-foreground mb-3">لا توجد تذاكر</p>
                    <Button size="sm" variant="outline" onClick={() => router.push('/my-tickets/new')}>
                        <Plus className="ml-1 h-4 w-4" />
                        إنشاء تذكرة جديدة
                    </Button>
                </div>
            ) : (
                <div className="border border-border rounded-lg divide-y divide-border bg-card">
                    {paginatedTickets.map((ticket) => {
                        const statusColor = getStatusColor(ticket.status)
                        const hasUnread = ticket.unread_count && ticket.unread_count > 0
                        const lastActivity = ticket.last_activity_at || ticket.updated_at || ticket.created_at

                        return (
                            <div
                                key={ticket.id}
                                onClick={() => handleTicketClick(ticket.id)}
                                className={`flex items-center gap-3 px-4 py-3 hover:bg-muted/50 cursor-pointer transition-colors ${hasUnread ? 'bg-primary/5' : ''
                                    }`}
                            >
                                {/* Status Dot */}
                                <div
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: statusColor }}
                                />

                                {/* Content */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-mono text-muted-foreground">
                                            #{ticket.ticket_number}
                                        </span>
                                        <Badge
                                            variant="secondary"
                                            className="text-[10px] h-4 px-1.5"
                                            style={{
                                                backgroundColor: `${statusColor}20`,
                                                color: statusColor,
                                            }}
                                        >
                                            {statusLabels[ticket.status]}
                                        </Badge>
                                    </div>
                                    <p className={`text-sm truncate mt-0.5 text-foreground ${hasUnread ? 'font-semibold' : 'font-medium'}`}>
                                        {ticket.subject}
                                    </p>
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                        {ticket.category && (
                                            <>
                                                <span>{ticket.category.name}</span>
                                                <span>•</span>
                                            </>
                                        )}
                                        <span className="flex items-center gap-0.5">
                                            <Clock className="h-3 w-3" />
                                            {formatRelativeTime(lastActivity)}
                                        </span>
                                    </div>
                                </div>

                                {/* Unread Badge */}
                                {hasUnread ? (
                                    <Badge variant="default" className="h-5 min-w-5 px-1.5 text-xs">
                                        {ticket.unread_count}
                                    </Badge>
                                ) : (
                                    <ChevronLeft className="h-4 w-4 text-muted-foreground shrink-0" />
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-4">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="h-8"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>

                    <div className="flex items-center gap-1">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                            if (
                                page === 1 ||
                                page === totalPages ||
                                (page >= currentPage - 1 && page <= currentPage + 1)
                            ) {
                                return (
                                    <button
                                        key={page}
                                        onClick={() => setCurrentPage(page)}
                                        className={`w-8 h-8 text-sm rounded ${currentPage === page
                                                ? 'bg-primary text-primary-foreground'
                                                : 'hover:bg-muted text-foreground'
                                            }`}
                                    >
                                        {page}
                                    </button>
                                )
                            } else if (
                                page === currentPage - 2 ||
                                page === currentPage + 2
                            ) {
                                return <span key={page} className="text-muted-foreground">...</span>
                            }
                            return null
                        })}
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="h-8"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                </div>
            )}

            {/* Count */}
            <p className="text-xs text-muted-foreground text-center mt-3">
                عرض {paginatedTickets.length} من {filteredTickets.length} تذكرة
                {totalPages > 1 && ` • صفحة ${currentPage} من ${totalPages}`}
            </p>
        </div>
    )
}
