/**
 * Customer Tickets List Page
 * 
 * Displays customer's own tickets with search, filtering, and pagination.
 * Only shows tickets where requester_id matches the current user.
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { TicketStatusBadge, PriorityBadge } from '@/components/shared/ticket-badges'
import { useAuth } from '@/app/providers'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'

interface CustomerTicket {
    id: string
    ticket_number: string
    subject: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    priority: {
        name: string
        color: string
        level: number
    }
    category: {
        name: string
    }
    created_at: string
    updated_at: string
    last_message?: {
        content: string
        sender_name: string
        is_from_customer: boolean
        created_at: string
    }
    unread_count: number
}

export default function CustomerTicketsPage() {
    const router = useRouter()
    const { user } = useAuth()
    const [tickets, setTickets] = useState<CustomerTicket[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState<string>('all')

    // Real-time updates - silent refresh (no loading spinner)
    useTicketListRealtime(() => loadTickets(true))

    useEffect(() => {
        loadTickets()
    }, [statusFilter])

    const loadTickets = async (silentRefresh = false) => {
        try {
            // Only show loading spinner on initial load, not on background refreshes
            if (!silentRefresh) {
                setLoading(true)
            }
            const params = new URLSearchParams()
            if (statusFilter !== 'all') params.append('status', statusFilter)
            if (searchQuery) params.append('search', searchQuery)

            const response = await fetch(`/api/customer/tickets?${params}`)
            if (!response.ok) throw new Error('Failed to load tickets')

            const data = await response.json()
            setTickets(data.data || [])
        } catch (error) {
            console.error('Error loading tickets:', error)
        } finally {
            if (!silentRefresh) {
                setLoading(false)
            }
        }
    }

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        loadTickets()
    }

    const formatRelativeTime = (date: string) => {
        const now = new Date()
        const then = new Date(date)
        const diff = now.getTime() - then.getTime()
        const minutes = Math.floor(diff / 60000)
        const hours = Math.floor(minutes / 60)
        const days = Math.floor(hours / 24)

        if (days > 0) return `منذ ${days} ${days === 1 ? 'يوم' : 'أيام'}`
        if (hours > 0) return `منذ ${hours} ${hours === 1 ? 'ساعة' : 'ساعات'}`
        if (minutes > 0) return `منذ ${minutes} ${minutes === 1 ? 'دقيقة' : 'دقائق'}`
        return 'منذ لحظات'
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">تذاكري</h1>
                    <p className="text-muted-foreground">إدارة ومتابعة طلبات الدعم</p>
                </div>
                <Button onClick={() => router.push('/my-tickets/new')}>
                    <Plus className="ml-2 h-4 w-4" />
                    طلب جديد
                </Button>
            </div>

            {/* Search and Filters */}
            <div className="flex gap-4">
                <form onSubmit={handleSearch} className="flex-1">
                    <div className="relative">
                        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            placeholder="ابحث في التذاكر..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pr-10"
                        />
                    </div>
                </form>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-md border border-input bg-background px-3 py-2"
                >
                    <option value="all">كل الحالات</option>
                    <option value="open">مفتوحة</option>
                    <option value="in_progress">قيد المعالجة</option>
                    <option value="pending">معلقة</option>
                    <option value="resolved">تم الحل</option>
                    <option value="closed">مغلقة</option>
                </select>
            </div>

            {/* Tickets List */}
            {loading ? (
                <div className="flex justify-center py-12">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
            ) : tickets.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <p className="text-muted-foreground">لا توجد تذاكر</p>
                        <Button
                            variant="link"
                            onClick={() => router.push('/my-tickets/new')}
                            className="mt-2"
                        >
                            إنشاء تذكرة جديدة
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    {tickets.map((ticket) => (
                        <Card
                            key={ticket.id}
                            className="cursor-pointer transition-colors hover:bg-muted/50"
                            onClick={() => router.push(`/my-tickets/${ticket.id}`)}
                        >
                            <CardContent className="p-4">
                                <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                        <div className="mb-2 flex items-center gap-2">
                                            <span className="text-sm text-muted-foreground">
                                                #{ticket.ticket_number}
                                            </span>
                                            <TicketStatusBadge status={ticket.status} />
                                            <PriorityBadge priority={ticket.priority} />
                                        </div>
                                        <h3 className="mb-2 font-medium">{ticket.subject}</h3>
                                        {ticket.last_message && (
                                            <p className="line-clamp-1 text-sm text-muted-foreground">
                                                {ticket.last_message.sender_name}:{' '}
                                                {ticket.last_message.content}
                                            </p>
                                        )}
                                    </div>
                                    {ticket.unread_count > 0 && (
                                        <div className="mr-2 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-xs font-medium text-destructive-foreground">
                                            {ticket.unread_count}
                                        </div>
                                    )}
                                </div>
                                <div className="mt-2 flex justify-end text-xs text-muted-foreground">
                                    {formatRelativeTime(ticket.updated_at)}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    )
}
