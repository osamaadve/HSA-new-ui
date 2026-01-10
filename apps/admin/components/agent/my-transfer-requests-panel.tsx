'use client'

import { useState, useEffect } from 'react'
import { ArrowLeftRight, Clock, Check, X, XCircle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'

interface TransferRequest {
    id: string
    ticket_id: string
    ticket_number: string
    ticket_subject: string
    to_agent_id: string
    to_agent_name: string
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'
    reason: string
    review_notes?: string
    requested_at: string
    reviewed_at?: string
}

interface MyTransferRequestsPanelProps {
    ticketId?: string // If provided, show only for this ticket
    onRequestCancelled?: () => void
}

const statusConfig = {
    pending: { label: 'قيد الانتظار', color: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300', icon: Clock },
    approved: { label: 'مقبول', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300', icon: Check },
    rejected: { label: 'مرفوض', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300', icon: X },
    cancelled: { label: 'ملغي', color: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300', icon: XCircle },
}

export function MyTransferRequestsPanel({ ticketId, onRequestCancelled }: MyTransferRequestsPanelProps) {
    const [requests, setRequests] = useState<TransferRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [cancellingId, setCancellingId] = useState<string | null>(null)
    const { toast } = useToast()

    const fetchRequests = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/agent/transfer/my-requests')
            const data = await response.json()

            if (data.success) {
                let filteredRequests = data.requests || []
                // Filter by ticketId if provided
                if (ticketId) {
                    filteredRequests = filteredRequests.filter((r: TransferRequest) => r.ticket_id === ticketId)
                }
                setRequests(filteredRequests)
            }
        } catch (error) {
            console.error('Error fetching my transfers:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }

    useEffect(() => {
        fetchRequests()
    }, [ticketId])

    const handleCancel = async (requestId: string) => {
        setCancellingId(requestId)
        try {
            const response = await fetch(`/api/agent/transfer/${requestId}/cancel`, {
                method: 'POST'
            })

            const data = await response.json()

            if (data.success) {
                toast({ title: 'نجاح', description: 'تم إلغاء طلب التحويل' })
                fetchRequests(true)
                onRequestCancelled?.()
            } else {
                toast({ title: 'خطأ', description: data.error, variant: 'destructive' })
            }
        } catch (error) {
            toast({ title: 'خطأ', description: 'حدث خطأ في إلغاء الطلب', variant: 'destructive' })
        } finally {
            setCancellingId(null)
        }
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-6">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    if (requests.length === 0) {
        return null // Don't show if no requests
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <ArrowLeftRight className="h-5 w-5" />
                        طلبات تحويل صادرة
                    </CardTitle>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => fetchRequests(true)}
                        disabled={refreshing}
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                    </Button>
                </div>
                {!ticketId && (
                    <CardDescription>
                        طلبات تحويل أنشأتها وتنتظر موافقة الموظف المستهدف
                    </CardDescription>
                )}
            </CardHeader>
            <CardContent className="space-y-3">
                {requests.map((request) => {
                    const config = statusConfig[request.status]
                    const StatusIcon = config.icon

                    return (
                        <div
                            key={request.id}
                            className="flex items-start justify-between gap-4 rounded-lg border p-3"
                        >
                            <div className="flex-1 space-y-1">
                                {!ticketId && (
                                    <div className="font-medium">{request.ticket_number}</div>
                                )}
                                <div className="flex items-center gap-2">
                                    <span className="text-sm text-muted-foreground">إلى:</span>
                                    <span className="text-sm">{request.to_agent_name}</span>
                                    <Badge className={config.color}>
                                        <StatusIcon className="ml-1 h-3 w-3" />
                                        {config.label}
                                    </Badge>
                                </div>
                                {request.status === 'rejected' && request.review_notes && (
                                    <div className="text-xs text-destructive">
                                        سبب الرفض: {request.review_notes}
                                    </div>
                                )}
                                <div className="text-xs text-muted-foreground">
                                    {new Date(request.requested_at).toLocaleDateString('ar-SA', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })}
                                </div>
                            </div>
                            {request.status === 'pending' && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleCancel(request.id)}
                                    disabled={cancellingId === request.id}
                                >
                                    {cancellingId === request.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <>
                                            <XCircle className="ml-1 h-4 w-4" />
                                            إلغاء
                                        </>
                                    )}
                                </Button>
                            )}
                        </div>
                    )
                })}
            </CardContent>
        </Card>
    )
}
