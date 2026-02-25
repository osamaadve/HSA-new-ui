/**
 * Agent Ticket Queue Page
 * 
 * Real-time view of unassigned tickets that agents can claim.
 * - Priority-sorted list
 * - One-click claim functionality
 * - Quick preview modal
 * - Queue statistics
 * - Business hours aware SLA countdown
 */

'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, User2, Search } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { useToast } from '@/components/ui/use-toast'
import { useQueueRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useBusinessHours } from '@/hooks/use-business-hours'

interface QueueTicket {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: string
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
    customer: {
        id: string
        name: string
        email: string
    } | null
    sla_deadline: string | null
    created_at: string
    wait_time_minutes: number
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

export default function AgentQueuePage() {
    const router = useRouter()
    const { toast } = useToast()
    const { businessHours } = useBusinessHours()

    const [tickets, setTickets] = useState<QueueTicket[]>([])
    const [loading, setLoading] = useState(true)
    const [claiming, setClaiming] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState('')
    // NEW: District filter
    const [selectedDistrict, setSelectedDistrict] = useState<string>('')
    const [districts, setDistricts] = useState<{ id: string; name: string }[]>([])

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

    // Define loadQueue first with useCallback
    const loadQueue = useCallback(async () => {
        try {
            const params = new URLSearchParams()
            if (selectedDistrict) params.set('district_id', selectedDistrict)
            const response = await fetch(`/api/agent/queue?${params.toString()}`)
            if (!response.ok) throw new Error('Failed to load queue')

            const data = await response.json()
            // API returns { data: { tickets: [...], stats: {...} } }
            setTickets(data.data?.tickets || [])
        } catch (error) {
            console.error('Error loading queue:', error)
        } finally {
            setLoading(false)
        }
    }, [selectedDistrict])

    // Real-time subscription for queue updates
    useQueueRealtime(loadQueue)

    useEffect(() => {
        loadQueue()
    }, [loadQueue])

    const handleClaim = async (ticketId: string) => {
        try {
            setClaiming(ticketId)

            const response = await fetch('/api/agent/tickets/claim', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ticket_id: ticketId }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error instanceof Error ? error.message : 'Failed to claim ticket')
            }

            toast({
                title: 'تم المطالبة بالتذكرة',
                description: 'تمت إضافة التذكرة إلى قائمة مهامك',
            })

            // Redirect to ticket detail
            router.push(`/agent-tickets/${ticketId}`)
        } catch (error: unknown) {
            toast({
                title: 'فشل في المطالبة بالتذكرة',
                description: error instanceof Error ? error.message : 'حدث خطأ غير متوقع',
                variant: 'destructive',
            })
            setClaiming(null)
        }
    }

    const filteredTickets = useMemo(() => {
        return tickets.filter(ticket =>
            !searchQuery ||
            ticket.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
            String(ticket.ticket_number).includes(searchQuery)
        )
    }, [tickets, searchQuery])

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
                    <h1 className="text-3xl font-bold">طابور التذاكر</h1>
                    <p className="text-muted-foreground">
                        التذاكر غير المعينة في انتظار المطالبة
                    </p>
                </div>
                <Card>
                    <CardContent className="p-4">
                        <div className="text-center">
                            <div className="text-2xl font-bold">{tickets.length}</div>
                            <p className="text-sm text-muted-foreground">تذاكر في الطابور</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    placeholder="البحث بالموضوع أو رقم التذكرة..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pr-10 h-9 text-sm"
                />
            </div>

            {/* Queue List */}
            {filteredTickets.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <p className="text-muted-foreground">لا توجد تذاكر في الطابور حالياً</p>
                        <p className="mt-2 text-sm text-muted-foreground">
                            جميع التذاكر معينة حالياً
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="border border-border rounded-lg divide-y divide-border bg-card">
                    {filteredTickets.map((ticket) => (
                        <div
                            key={ticket.id}
                            className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors"
                        >
                            <div className="flex-1 min-w-0 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-mono text-muted-foreground">
                                            #{ticket.ticket_number}
                                        </span>
                                        <PriorityBadge priority={ticket.priority} />
                                        <TicketStatusBadge status={ticket.status} />
                                    </div>
                                    {ticket.sla_deadline && (
                                        <SLACountdown
                                            deadline={ticket.sla_deadline}
                                            isBreached={new Date(ticket.sla_deadline) < new Date()}
                                            businessHours={businessHours}
                                        />
                                    )}
                                </div>

                                <p className="text-sm font-medium text-foreground line-clamp-2">
                                    {ticket.subject}
                                </p>

                                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <div className="flex items-center gap-1">
                                        <User2 className="h-3 w-3" />
                                        <span>{ticket.customer?.name || 'غير معروف'}</span>
                                    </div>
                                    {ticket.category && (
                                        <>
                                            <span>•</span>
                                            <span className="font-medium">{ticket.category.name}</span>
                                        </>
                                    )}
                                    <span className="flex items-center gap-1">
                                        <Clock className="h-3 w-3" />
                                        {Math.round(ticket.wait_time_minutes || 0)} دقيقة
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                <Button
                                    onClick={() => handleClaim(ticket.id)}
                                    disabled={claiming === ticket.id}
                                >
                                    {claiming === ticket.id ? 'جارٍ المطالبة...' : 'المطالبة'}
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => router.push(`/agent-tickets/${ticket.id}`)}
                                >
                                    معاينة
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
