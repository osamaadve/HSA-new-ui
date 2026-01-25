/**
 * Agent My Tickets Page
 * 
 * List of tickets assigned to the current agent.
 * - Filterable by status
 * - Sortable by priority, date
 * - Quick status updates
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Ticket, RefreshCw, Search } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { AdvancedFilters } from '@/components/shared/advanced-filters'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useBusinessHours } from '@/hooks/use-business-hours'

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
    // NEW: Civil Services fields
    district?: {
        id: string
        name_ar: string
        code: string
    } | null
    service?: {
        id: string
        service_name_ar: string
    } | null
}

export default function AgentTicketsPage() {
    const router = useRouter()
    const { businessHours } = useBusinessHours()
    const [tickets, setTickets] = useState<AgentTicket[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([])
    const [selectedPriorities, setSelectedPriorities] = useState<string[]>([])
    const [priorityOptions, setPriorityOptions] = useState<{ value: string; label: string; color: string }[]>([])

    // Real-time subscription for ticket updates
    useTicketListRealtime(() => loadTickets())

    const loadTickets = useCallback(async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams()
            if (searchQuery) params.set('search', searchQuery)
            if (selectedStatuses.length > 0) params.set('status', selectedStatuses.join(','))
            if (selectedPriorities.length > 0) params.set('priority', selectedPriorities.join(','))

            const response = await fetch(`/api/agent/tickets?${params.toString()}`)
            if (!response.ok) throw new Error('Failed to load tickets')

            const data = await response.json()
            const list: AgentTicket[] = data.data?.tickets || data.data || []
            setTickets(list)

            // Build priority options from returned list (unique by name)
            const uniquePriorities = Array.from(
                new Map(
                    list
                        .filter(t => t.priority)
                        .map((t) => [t.priority?.name.toLowerCase(), {
                            value: t.priority?.name.toLowerCase() || '',
                            label: t.priority?.name || '',
                            color: t.priority?.color || 'bg-slate-500'
                        }])
                ).values()
            )
            setPriorityOptions(uniquePriorities)
        } catch (error) {
            console.error('Error loading tickets:', error)
        } finally {
            setLoading(false)
        }
    }, [searchQuery, selectedStatuses, selectedPriorities])

    useEffect(() => {
        loadTickets()
    }, [loadTickets])

    // Debounced search
    useEffect(() => {
        const timer = setTimeout(() => {
            loadTickets()
        }, 300)
        return () => clearTimeout(timer)
    }, [searchQuery, loadTickets])

    const getStatusCounts = () => {
        const counts = {
            open: 0,
            in_progress: 0,
            pending: 0,
            resolved: 0,
        }
        
        tickets.forEach(t => {
            if (t.status in counts) counts[t.status as keyof typeof counts]++
        })
        
        return counts
    }

    const filteredTickets = useMemo(() => {
        return tickets.filter((t) => {
            const matchesStatus =
                selectedStatuses.length === 0 || selectedStatuses.includes(t.status)
            const matchesPriority =
                selectedPriorities.length === 0 ||
                (t.priority && selectedPriorities.includes(t.priority.name.toLowerCase()))
            const matchesSearch =
                !searchQuery ||
                t.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
                t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                String(t.ticket_number).includes(searchQuery)
            return matchesStatus && matchesPriority && matchesSearch
        })
    }, [tickets, selectedStatuses, selectedPriorities, searchQuery])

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

                        {/* Advanced Filters (statuses + priorities only) */}
                        <div className="lg:flex-none">
                            <AdvancedFilters
                                selectedStatuses={selectedStatuses}
                                onStatusChange={setSelectedStatuses}
                                statusOptions={[
                                    { value: 'open', label: 'مفتوحة', color: 'bg-blue-500' },
                                    { value: 'in_progress', label: 'قيد المعالجة', color: 'bg-amber-500' },
                                    { value: 'pending', label: 'معلقة', color: 'bg-orange-500' },
                                    { value: 'resolved', label: 'محلولة', color: 'bg-emerald-500' },
                                    { value: 'closed', label: 'مغلقة', color: 'bg-slate-500' },
                                ]}
                                selectedPriorities={selectedPriorities}
                                onPriorityChange={setSelectedPriorities}
                                priorityOptions={priorityOptions}
                                selectedAgent=""
                                onAgentChange={() => {}}
                                agents={[]}
                                onClearAll={() => {
                                    setSearchQuery('')
                                    setSelectedStatuses([])
                                    setSelectedPriorities([])
                                }}
                                enableAssigneeFilter={false}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Tickets List */}
            {filteredTickets.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <Ticket className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
                        <p className="text-muted-foreground">
                            لا توجد تذاكر مطابقة للمعايير الحالية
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
                                            businessHours={businessHours}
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
