'use client'

import { useState, useEffect } from 'react'
import { ArrowLeftRight, Check, X, Loader2, RefreshCw, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/use-toast'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'

interface TransferRequest {
    id: string
    ticket_id: string
    ticket_number: string
    ticket_subject: string
    from_agent_id: string
    from_agent_name: string
    reason: string
    requested_at: string
}

interface PendingTransfersPanelProps {
    onTransferProcessed?: () => void
}

export function PendingTransfersPanel({ onTransferProcessed }: PendingTransfersPanelProps) {
    const [requests, setRequests] = useState<TransferRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [processingId, setProcessingId] = useState<string | null>(null)
    const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
    const [selectedRequest, setSelectedRequest] = useState<TransferRequest | null>(null)
    const [rejectReason, setRejectReason] = useState('')
    const { toast } = useToast()

    const fetchRequests = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/agent/transfer/pending')
            const data = await response.json()

            if (data.success) {
                setRequests(data.requests || [])
            }
        } catch (error) {
            console.error('Error fetching pending transfers:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }

    useEffect(() => {
        fetchRequests()
    }, [])

    const handleApprove = async (requestId: string) => {
        setProcessingId(requestId)
        try {
            const response = await fetch(`/api/agent/transfer/${requestId}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'approve' })
            })

            const data = await response.json()

            if (data.success) {
                toast({ title: 'نجاح', description: 'تم قبول طلب التحويل' })
                fetchRequests(true)
                onTransferProcessed?.()
            } else {
                toast({ title: 'خطأ', description: data.error, variant: 'destructive' })
            }
        } catch (error) {
            toast({ title: 'خطأ', description: 'حدث خطأ في معالجة الطلب', variant: 'destructive' })
        } finally {
            setProcessingId(null)
        }
    }

    const handleRejectClick = (request: TransferRequest) => {
        setSelectedRequest(request)
        setRejectReason('')
        setRejectDialogOpen(true)
    }

    const handleRejectConfirm = async () => {
        if (!selectedRequest || !rejectReason.trim()) {
            toast({ title: 'تنبيه', description: 'يجب إدخال سبب الرفض', variant: 'destructive' })
            return
        }

        setProcessingId(selectedRequest.id)
        try {
            const response = await fetch(`/api/agent/transfer/${selectedRequest.id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'reject', notes: rejectReason.trim() })
            })

            const data = await response.json()

            if (data.success) {
                toast({ title: 'نجاح', description: 'تم رفض طلب التحويل' })
                setRejectDialogOpen(false)
                fetchRequests(true)
                onTransferProcessed?.()
            } else {
                toast({ title: 'خطأ', description: data.error, variant: 'destructive' })
            }
        } catch (error) {
            toast({ title: 'خطأ', description: 'حدث خطأ في معالجة الطلب', variant: 'destructive' })
        } finally {
            setProcessingId(null)
        }
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    if (requests.length === 0) {
        return null // Don't show panel if no pending requests
    }

    return (
        <>
            <Card className="border-orange-200 bg-orange-50 dark:border-orange-800 dark:bg-orange-950/30">
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <ArrowLeftRight className="h-5 w-5 text-orange-600" />
                            طلبات تحويل واردة
                            <Badge variant="secondary" className="bg-orange-200 text-orange-700">
                                {requests.length}
                            </Badge>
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
                    <CardDescription>
                        طلبات تحويل تذاكر تحتاج موافقتك
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    {requests.map((request) => (
                        <div
                            key={request.id}
                            className="flex items-start justify-between gap-4 rounded-lg border bg-background p-3"
                        >
                            <div className="flex-1 space-y-1">
                                <div className="font-medium">{request.ticket_number}</div>
                                <div className="text-sm text-muted-foreground line-clamp-1">
                                    {request.ticket_subject}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    من: {request.from_agent_name}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    السبب: {request.reason}
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    size="sm"
                                    variant="default"
                                    onClick={() => handleApprove(request.id)}
                                    disabled={processingId === request.id}
                                    className="bg-green-600 hover:bg-green-700"
                                >
                                    {processingId === request.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Check className="h-4 w-4" />
                                    )}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => handleRejectClick(request)}
                                    disabled={processingId === request.id}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* Reject Dialog */}
            <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
                <DialogContent dir="rtl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <AlertCircle className="h-5 w-5 text-destructive" />
                            رفض طلب التحويل
                        </DialogTitle>
                        <DialogDescription>
                            يجب إدخال سبب الرفض - سيتم تسجيله كملاحظة داخلية
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Textarea
                            placeholder="سبب الرفض..."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            rows={3}
                        />
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setRejectDialogOpen(false)}
                            disabled={!!processingId}
                        >
                            إلغاء
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleRejectConfirm}
                            disabled={!!processingId || !rejectReason.trim()}
                        >
                            {processingId && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                            تأكيد الرفض
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
