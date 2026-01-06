/**
 * Agent Ticket Queue Page
 * 
 * Real-time view of unassigned tickets that agents can claim.
 * - Priority-sorted list
 * - One-click claim functionality
 * - Quick preview modal
 * - Queue statistics
 */

'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, User2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { useToast } from '@/components/ui/use-toast'
import { useQueueRealtime } from '@/lib/hooks/use-ticket-realtime'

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
}

export default function AgentQueuePage() {
    const router = useRouter()
    const { toast } = useToast()

    const [tickets, setTickets] = useState<QueueTicket[]>([])
    const [loading, setLoading] = useState(true)
    const [claiming, setClaiming] = useState<string | null>(null)

    // Define loadQueue first with useCallback
    const loadQueue = useCallback(async () => {
        try {
            const response = await fetch('/api/agent/queue')
            if (!response.ok) throw new Error('Failed to load queue')

            const data = await response.json()
            // API returns { data: { tickets: [...], stats: {...} } }
            setTickets(data.data?.tickets || [])
        } catch (error) {
            console.error('Error loading queue:', error)
        } finally {
            setLoading(false)
        }
    }, [])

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
                throw new Error(error.message || 'Failed to claim ticket')
            }

            toast({
                title: 'تم المطالبة بالتذكرة',
                description: 'تمت إضافة التذكرة إلى قائمة مهامك',
            })

            // Redirect to ticket detail
            router.push(`/agent-tickets/${ticketId}`)
        } catch (error: any) {
            toast({
                title: 'فشل في المطالبة بالتذكرة',
                description: error.message || 'حدث خطأ غير متوقع',
                variant: 'destructive',
            })
            setClaiming(null)
        }
    }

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

            {/* Queue List */}
            {tickets.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <p className="text-muted-foreground">لا توجد تذاكر في الطابور حالياً</p>
                        <p className="mt-2 text-sm text-muted-foreground">
                            جميع التذاكر معينة حالياً
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    {tickets.map((ticket) => (
                        <Card
                            key={ticket.id}
                            className="transition-shadow hover:shadow-md"
                        >
                            <CardContent className="p-4">
                                <div className="flex gap-4">
                                    {/* Main Content */}
                                    <div className="flex-1 space-y-3">
                                        {/* Header */}
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm text-muted-foreground">
                                                    #{ticket.ticket_number}
                                                </span>
                                                <PriorityBadge priority={ticket.priority} />
                                                <TicketStatusBadge status={ticket.status as any} />
                                            </div>
                                            {ticket.sla_deadline && (
                                                <SLACountdown
                                                    deadline={ticket.sla_deadline}
                                                    isBreached={new Date(ticket.sla_deadline) < new Date()}
                                                />
                                            )}
                                        </div>

                                        {/* Subject */}
                                        <h3 className="text-lg font-semibold">{ticket.subject}</h3>

                                        {/* Description Preview */}
                                        <p className="line-clamp-2 text-sm text-muted-foreground">
                                            {ticket.description}
                                        </p>

                                        {/* Metadata */}
                                        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                                            <div className="flex items-center gap-1">
                                                <User2 className="h-3 w-3" />
                                                <span>{ticket.customer?.name || 'غير معروف'}</span>
                                            </div>
                                            {ticket.category && (
                                                <div className="flex items-center gap-1">
                                                    <span>التصنيف:</span>
                                                    <span className="font-medium">{ticket.category.name}</span>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-1">
                                                <Clock className="h-3 w-3" />
                                                <span>في الانتظار: {Math.round(ticket.wait_time_minutes || 0)} دقيقة</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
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
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    )
}
