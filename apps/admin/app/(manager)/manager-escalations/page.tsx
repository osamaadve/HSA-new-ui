/**
 * Escalations Management Page
 * 
 * Handle escalated tickets that require manager attention:
 * - Critical/urgent escalations
 * - Filter by reason
 * - Reassign or take ownership
 * - Add manager notes
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Clock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TicketStatusBadge, PriorityBadge } from '@/components/shared/ticket-badges'

interface Escalation {
    id: string
    ticket_id: string
    ticket_number: string
    subject: string
    reason: string
    escalated_at: string
    escalated_by: {
        name: string
    }
    priority: { name: string; color: string; level: number }
    status: string
}

export default function EscalationsPage() {
    const router = useRouter()
    const [escalations, setEscalations] = useState<Escalation[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        loadEscalations()
    }, [])

    const loadEscalations = async () => {
        try {
            const response = await fetch('/api/manager/escalations')
            if (!response.ok) throw new Error('Failed to load escalations')

            const data = await response.json()
            setEscalations(data.data || [])
        } catch (error) {
            console.error('Error loading escalations:', error)
        } finally {
            setLoading(false)
        }
    }

    const formatRelativeTime = (date: string) => {
        const now = new Date()
        const then = new Date(date)
        const diff = now.getTime() - then.getTime()
        const hours = Math.floor(diff / (1000 * 60 * 60))
        const days = Math.floor(hours / 24)

        if (days > 0) return `منذ ${days} ${days === 1 ? 'يوم' : 'أيام'}`
        if (hours > 0) return `منذ ${hours} ${hours === 1 ? 'ساعة' : 'ساعات'}`
        return 'منذ لحظات'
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
            <div>
                <h1 className="text-3xl font-bold">التصعيدات</h1>
                <p className="text-muted-foreground">
                    التذاكر المصعدة التي تحتاج انتباه المدير
                </p>
            </div>

            {/* Escalations List */}
            {escalations.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center">
                        <p className="text-muted-foreground">لا توجد تصعيدات حالياً</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    {escalations.map((esc) => (
                        <Card
                            key={esc.id}
                            className="cursor-pointer transition hover:shadow-md"
                            onClick={() => router.push(`/tickets/${esc.ticket_id}`)}
                        >
                            <CardContent className="p-4">
                                <div className="flex gap-4">
                                    {/* Alert Icon */}
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100">
                                        <AlertTriangle className="h-5 w-5 text-red-600" />
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 space-y-2">
                                        {/* Header */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm text-muted-foreground">
                                                #{esc.ticket_number}
                                            </span>
                                            <PriorityBadge priority={esc.priority} />
                                            <TicketStatusBadge status={esc.status as any} />
                                        </div>

                                        {/* Subject */}
                                        <h3 className="font-semibold">{esc.subject}</h3>

                                        {/* Escalation Info */}
                                        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                                            <div className="flex items-center gap-1">
                                                <span>السبب:</span>
                                                <span className="font-medium text-red-600">{esc.reason}</span>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <span>بواسطة:</span>
                                                <span className="font-medium">{esc.escalated_by.name}</span>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Clock className="h-3 w-3" />
                                                <span>{formatRelativeTime(esc.escalated_at)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex flex-col gap-2">
                                        <Button size="sm">معالجة</Button>
                                        <Button variant="outline" size="sm">
                                            إعادة تعيين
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
