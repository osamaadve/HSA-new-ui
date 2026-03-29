'use client'

import { useState, useEffect } from 'react'
import { ArrowLeftRight, Clock, Check, X, XCircle, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

interface TransferRequest {
    id: string
    ticket_id: string
    from_agent_name: string
    to_agent_name: string
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'
    reason: string
    review_notes?: string
    requested_at: string
    reviewed_at?: string
}

interface TransferHistoryProps {
    ticketId: string
}

const statusConfig = {
    pending: { label: 'قيد الانتظار', color: 'bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning', icon: Clock },
    approved: { label: 'مقبول', color: 'bg-success/10 text-success dark:bg-success/30 dark:text-success', icon: Check },
    rejected: { label: 'مرفوض', color: 'bg-destructive/10 text-destructive dark:bg-destructive/30 dark:text-destructive', icon: X },
    cancelled: { label: 'ملغي', color: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300', icon: XCircle },
}

export function TransferHistory({ ticketId }: TransferHistoryProps) {
    const [transfers, setTransfers] = useState<TransferRequest[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchTransfers = async () => {
            try {
                setLoading(true)
                const response = await fetch(`/api/manager/ticket/${ticketId}/transfers`)
                const data = await response.json()
                if (data.success) {
                    setTransfers(data.transfers || [])
                }
            } catch (error) {
                console.error('Error fetching transfer history:', error)
            } finally {
                setLoading(false)
            }
        }
        fetchTransfers()
    }, [ticketId])

    if (loading) {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    if (transfers.length === 0) {
        return null
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                    <ArrowLeftRight className="h-5 w-5" />
                    سجل التحويلات
                    <Badge variant="secondary">{transfers.length}</Badge>
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {transfers.map((transfer) => {
                    const config = statusConfig[transfer.status]
                    const StatusIcon = config.icon

                    return (
                        <div
                            key={transfer.id}
                            className="flex flex-col gap-2 rounded-lg border p-3"
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-sm">
                                    <span className="text-muted-foreground">من:</span>
                                    <span className="font-medium">{transfer.from_agent_name}</span>
                                    <span className="text-muted-foreground">→</span>
                                    <span className="font-medium">{transfer.to_agent_name}</span>
                                </div>
                                <Badge className={config.color}>
                                    <StatusIcon className="ml-1 h-3 w-3" />
                                    {config.label}
                                </Badge>
                            </div>
                            <div className="text-xs text-muted-foreground">
                                السبب: {transfer.reason}
                            </div>
                            {transfer.status === 'rejected' && transfer.review_notes && (
                                <div className="text-xs text-destructive">
                                    سبب الرفض: {transfer.review_notes}
                                </div>
                            )}
                            <div className="text-xs text-muted-foreground">
                                {new Date(transfer.requested_at).toLocaleDateString('ar-SA', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })}
                                {transfer.reviewed_at && (
                                    <span className="mr-2">
                                        • تمت المعالجة: {new Date(transfer.reviewed_at).toLocaleDateString('ar-SA', {
                                            month: 'short',
                                            day: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </span>
                                )}
                            </div>
                        </div>
                    )
                })}
            </CardContent>
        </Card>
    )
}
