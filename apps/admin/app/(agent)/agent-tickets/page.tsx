/**
 * Agent My Tickets Page
 * 
 * List of tickets assigned to the current agent.
 * - Filterable by status
 * - Sortable by priority, date
 * - Quick status updates
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Ticket, Filter, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'

interface AgentTicket {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    priority: {
        id: string
        name: string
        level: number
        color: string
    } | null
    category: {
        id: string
        name: string
    } | null
    requester: {
        id: string
        full_name: string
        email: string
    } | null
    sla_deadline: string | null
    created_at: string
    updated_at: string
}

const STATUS_FILTERS = [
    { value: 'all', label: 'الكل' },
    { value: 'open', label: 'مفتوحة' },
    { value: 'in_progress', label: 'قيد المعالجة' },
    { value: 'pending', label: 'معلقة' },
    { value: 'resolved', label: 'محلولة' },
]

export default function AgentTicketsPage() {
    const router = useRouter()
    const [tickets, setTickets] = useState<AgentTicket[]>([])
    const [loading, setLoading] = useState(true)
    const [statusFilter, setStatusFilter] = useState('all')

    // Real-time subscription for ticket updates
    useTicketListRealtime(() => loadTickets())

    useEffect(() => {
        loadTickets()
    }, [statusFilter])

    const loadTickets = async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams()
            if (statusFilter !== 'all') {
                params.set('status', statusFilter)
            }
            
            const response = await fetch(`/api/agent/tickets?${params}`)
            if (!response.ok) throw new Error('Failed to load tickets')

            const data = await response.json()
            setTickets(data.data?.tickets || data.data || [])
        } catch (error) {
            console.error('Error loading tickets:', error)
        } finally {
            setLoading(false)
        }
    }

    const getStatusCounts = () => {
        const counts = {
            all: tickets.length,
            open: 0,
            in_progress: 0,
            pending: 0,
            resolved: 0,
        }
        
        tickets.forEach(t => {
            if (t.status in counts) {
                counts[t.status as keyof typeof counts]++
            }
        })
        
        return counts
    }

    const filteredTickets = statusFilter === 'all' 
        ? tickets 
        : tickets.filter(t => t.status === statusFilter)

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">تذاكري</h1>
                    <p className="text-muted-foreground">التذاكر المعينة لك</p>
                </div>
                <Button variant="outline" onClick={loadTickets}>
                    <RefreshCw className="ml-2 h-4 w-4" />
                    تحديث
                </Button>
            </div>

            {/* Status Filter */}
            <div className="flex flex-wrap gap-2">
                {STATUS_FILTERS.map((filter) => (
                    <Button
                        key={filter.value}
                        variant={statusFilter === filter.value ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setStatusFilter(filter.value)}
                    >
                        {filter.label}
                        {filter.value !== 'all' && (
                            <span className="mr-1 rounded-full bg-muted px-2 py-0.5 text-xs">
                                {getStatusCounts()[filter.value as keyof ReturnType<typeof getStatusCounts>]}
                            </span>
                        )}
                    </Button>
                ))}
            </div>

            {/* Tickets List */}
            {filteredTickets.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <Ticket className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
                        <p className="text-muted-foreground">
                            {statusFilter === 'all' 
                                ? 'لا توجد تذاكر معينة لك حالياً'
                                : `لا توجد تذاكر بحالة "${STATUS_FILTERS.find(f => f.value === statusFilter)?.label}"`
                            }
                        </p>
                        <Button 
                            variant="outline" 
                            className="mt-4"
                            onClick={() => router.push('/agent-queue')}
                        >
                            تصفح طابور التذاكر
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    {filteredTickets.map((ticket) => (
                        <Card
                            key={ticket.id}
                            className="cursor-pointer transition-shadow hover:shadow-md"
                            onClick={() => router.push(`/agent-tickets/${ticket.id}`)}
                        >
                            <CardContent className="p-4">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex-1 space-y-2">
                                        {/* Header Row */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm text-muted-foreground">
                                                #{ticket.ticket_number}
                                            </span>
                                            {ticket.priority && (
                                                <PriorityBadge priority={ticket.priority} />
                                            )}
                                            <TicketStatusBadge status={ticket.status} />
                                        </div>

                                        {/* Subject */}
                                        <h3 className="font-semibold">{ticket.subject}</h3>

                                        {/* Description Preview */}
                                        <p className="line-clamp-1 text-sm text-muted-foreground">
                                            {ticket.description}
                                        </p>

                                        {/* Metadata */}
                                        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                                            <span>
                                                العميل: {ticket.requester?.full_name || 'غير معروف'}
                                            </span>
                                            {ticket.category && (
                                                <span>التصنيف: {ticket.category.name}</span>
                                            )}
                                            <span>
                                                {new Date(ticket.created_at).toLocaleDateString('ar-SA')}
                                            </span>
                                        </div>
                                    </div>

                                    {/* SLA */}
                                    {ticket.sla_deadline && (
                                        <SLACountdown
                                            deadline={ticket.sla_deadline}
                                            isBreached={new Date(ticket.sla_deadline) < new Date()}
                                        />
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    )
}
