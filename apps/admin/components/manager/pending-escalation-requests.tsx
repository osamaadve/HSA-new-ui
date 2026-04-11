"use client"

import { useState, useEffect } from "react"
import { Loader2, Check, X, Clock, ArrowUpRight, AlertTriangle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface PendingRequest {
    id: string
    ticket_id: string
    ticket_number: string
    ticket_subject: string
    from_team_id: string
    from_team_name: string
    to_team_id: string
    to_team_name: string
    requested_by: string
    requester_name: string
    reason: string
    requested_at: string
}

interface PendingEscalationRequestsProps {
    className?: string
}

export function PendingEscalationRequests({ className }: PendingEscalationRequestsProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [processing, setProcessing] = useState<string | null>(null)
    const [requests, setRequests] = useState<PendingRequest[]>([])
    const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
    const [selectedRequest, setSelectedRequest] = useState<PendingRequest | null>(null)
    const [rejectReason, setRejectReason] = useState("")

    useEffect(() => {
        fetchRequests()
    }, [])

    const fetchRequests = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/manager/pending-escalations')
            
            if (!response.ok) {
                throw new Error('Failed to fetch pending requests')
            }

            const data = await response.json()
            setRequests(data.requests || [])
        } catch (error) {
            console.error('Error fetching pending requests:', error)
            toast({
                title: "خطأ",
                description: "فشل في جلب طلبات التصعيد المعلقة",
                variant: "destructive"
            })
        } finally {
            setLoading(false)
        }
    }

    const handleApprove = async (requestId: string) => {
        try {
            setProcessing(requestId)
            const response = await fetch(`/api/manager/pending-escalations/${requestId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'approve' })
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || 'فشل في الموافقة على التصعيد')
            }

            toast({
                title: "تمت الموافقة",
                description: "تم تصعيد التذكرة بنجاح"
            })
            
            // Remove from list
            setRequests(prev => prev.filter(r => r.id !== requestId))
        } catch (error) {
            console.error('Error approving request:', error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في الموافقة على التصعيد",
                variant: "destructive"
            })
        } finally {
            setProcessing(null)
        }
    }

    const handleRejectClick = (request: PendingRequest) => {
        setSelectedRequest(request)
        setRejectReason("")
        setRejectDialogOpen(true)
    }

    const handleReject = async () => {
        if (!selectedRequest) return

        try {
            setProcessing(selectedRequest.id)
            const response = await fetch(`/api/manager/pending-escalations/${selectedRequest.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    action: 'reject',
                    notes: rejectReason || undefined
                })
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || 'فشل في رفض التصعيد')
            }

            toast({
                title: "تم الرفض",
                description: "تم رفض طلب التصعيد"
            })
            
            // Remove from list and close dialog
            setRequests(prev => prev.filter(r => r.id !== selectedRequest.id))
            setRejectDialogOpen(false)
            setSelectedRequest(null)
        } catch (error) {
            console.error('Error rejecting request:', error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في رفض التصعيد",
                variant: "destructive"
            })
        } finally {
            setProcessing(null)
        }
    }

    const formatDate = (dateString: string) => {
        const date = new Date(dateString)
        return date.toLocaleDateString('ar-SA', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    if (loading) {
        return (
            <Card className={className}>
                <CardHeader>
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-64" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-24 w-full" />
                </CardContent>
            </Card>
        )
    }

    if (requests.length === 0) {
        return (
            <Card className={className}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5" />
                        طلبات التصعيد المعلقة
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <div className="rounded-full bg-muted p-3 mb-3">
                            <Check className="h-5 w-5 text-success" />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            لا توجد طلبات تصعيد معلقة
                        </p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <>
            <Card className={className}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5 text-warning" />
                        طلبات التصعيد المعلقة
                        <Badge variant="destructive" className="me-2">
                            {requests.length}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        طلبات تصعيد تحتاج موافقتك
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {requests.map((request) => (
                            <div
                                key={request.id}
                                className="rounded-lg border p-4 space-y-3"
                            >
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <ArrowUpRight className="h-4 w-4 text-warning" />
                                            <span className="font-medium">
                                                تذكرة #{request.ticket_number}
                                            </span>
                                        </div>
                                        <p className="text-sm text-muted-foreground line-clamp-1">
                                            {request.ticket_subject}
                                        </p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-success hover:text-success hover:bg-success/10"
                                            onClick={() => handleApprove(request.id)}
                                            disabled={processing === request.id}
                                        >
                                            {processing === request.id ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Check className="h-4 w-4" />
                                            )}
                                            <span className="me-1">موافقة</span>
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                            onClick={() => handleRejectClick(request)}
                                            disabled={processing === request.id}
                                        >
                                            <X className="h-4 w-4" />
                                            <span className="me-1">رفض</span>
                                        </Button>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                    <span>
                                        من: <strong className="text-foreground">{request.from_team_name}</strong>
                                    </span>
                                    <span>→</span>
                                    <span>
                                        إلى: <strong className="text-foreground">{request.to_team_name}</strong>
                                    </span>
                                </div>

                                <div className="rounded bg-muted/50 p-2 text-sm">
                                    <span className="text-muted-foreground">السبب: </span>
                                    {request.reason}
                                </div>

                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    <span>طلب بواسطة {request.requester_name}</span>
                                    <span>•</span>
                                    <span>{formatDate(request.requested_at)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Reject Dialog */}
            <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>رفض طلب التصعيد</DialogTitle>
                        <DialogDescription>
                            هل أنت متأكد من رفض طلب تصعيد التذكرة #{selectedRequest?.ticket_number}؟
                        </DialogDescription>
                    </DialogHeader>

                    <Alert className="border-warning/30 bg-warning/10">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        <AlertDescription className="text-warning">
                            سيتم إشعار الموظف الذي طلب التصعيد بالرفض
                        </AlertDescription>
                    </Alert>

                    <div className="space-y-2">
                        <Label htmlFor="reject-reason">سبب الرفض (اختياري)</Label>
                        <Textarea
                            id="reject-reason"
                            placeholder="اكتب سبب الرفض..."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                        />
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setRejectDialogOpen(false)}
                            disabled={processing !== null}
                        >
                            إلغاء
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleReject}
                            disabled={processing !== null}
                        >
                            {processing && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                            تأكيد الرفض
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
