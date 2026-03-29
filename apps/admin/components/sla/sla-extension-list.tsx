'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { 
    Clock, 
    CheckCircle2, 
    XCircle, 
    AlertCircle, 
    ChevronLeft,
    User,
    Calendar,
    RefreshCw
} from 'lucide-react'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionRequest } from '@/lib/types/ticket'
import { SLAExtensionReviewDialog } from './sla-extension-review-dialog'
import { cn } from '@/lib/utils'

interface SLAExtensionListProps {
    ticketId?: string
    showPendingOnly?: boolean
    className?: string
    onRequestClick?: (request: SLAExtensionRequest) => void
}

export function SLAExtensionList({
    ticketId,
    showPendingOnly = false,
    className,
    onRequestClick
}: SLAExtensionListProps) {
    const [requests, setRequests] = useState<SLAExtensionRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [totalCount, setTotalCount] = useState(0)
    const [selectedRequest, setSelectedRequest] = useState<SLAExtensionRequest | null>(null)
    const [reviewDialogOpen, setReviewDialogOpen] = useState(false)
    const supabase = createSupabaseClient()

    const loadRequests = async () => {
        try {
            setLoading(true)
            
            const { data, error } = await supabase.rpc('get_extension_requests', {
                p_ticket_id: ticketId || null,
                p_status: showPendingOnly ? 'pending' : null,
                p_limit: 50,
                p_offset: 0
            })

            if (error) throw error

            if (data?.success) {
                setRequests(data.requests || [])
                setTotalCount(data.total_count || 0)
            }
        } catch (error) {
            console.error('Failed to load extension requests:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadRequests()
    }, [ticketId, showPendingOnly])

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            dateStyle: 'short',
            timeStyle: 'short'
        })
    }

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'pending':
                return <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">قيد الانتظار</Badge>
            case 'approved':
                return <Badge variant="outline" className="bg-success/10 text-success border-success/20">موافق عليه</Badge>
            case 'rejected':
                return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">مرفوض</Badge>
            case 'cancelled':
                return <Badge variant="outline" className="bg-muted text-muted-foreground border-border">ملغي</Badge>
            default:
                return <Badge variant="outline">{status}</Badge>
        }
    }

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'pending':
                return <AlertCircle className="h-4 w-4 text-warning" />
            case 'approved':
                return <CheckCircle2 className="h-4 w-4 text-success" />
            case 'rejected':
                return <XCircle className="h-4 w-4 text-destructive" />
            case 'cancelled':
                return <XCircle className="h-4 w-4 text-muted-foreground" />
            default:
                return <Clock className="h-4 w-4" />
        }
    }

    const handleRequestClick = (request: SLAExtensionRequest) => {
        if (onRequestClick) {
            onRequestClick(request)
        } else if (request.status === 'pending') {
            setSelectedRequest(request)
            setReviewDialogOpen(true)
        }
    }

    if (loading) {
        return (
            <div className={cn("space-y-3", className)}>
                {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 p-3 border rounded-lg">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-1/3" />
                            <Skeleton className="h-3 w-1/2" />
                        </div>
                        <Skeleton className="h-6 w-20" />
                    </div>
                ))}
            </div>
        )
    }

    if (requests.length === 0) {
        return (
            <div className={cn("text-center py-8 text-muted-foreground", className)}>
                <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>لا توجد طلبات تمديد</p>
            </div>
        )
    }

    return (
        <>
            <div className={cn("space-y-2", className)}>
                <div className="flex items-center justify-between mb-3">
                    <span className="text-sm text-muted-foreground">
                        {totalCount} طلب{totalCount > 1 ? 'ات' : ''}
                    </span>
                    <Button variant="ghost" size="sm" onClick={loadRequests}>
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </div>

                <ScrollArea className="h-[400px]">
                    <div className="space-y-2 ps-1">
                        {requests.map((request) => (
                            <div
                                key={request.id}
                                className={cn(
                                    "flex items-start gap-3 p-3 border rounded-lg transition-colors",
                                    request.status === 'pending' 
                                        ? "cursor-pointer hover:bg-muted/50 border-warning/30 bg-warning/10" 
                                        : "bg-muted/20"
                                )}
                                onClick={() => handleRequestClick(request)}
                            >
                                <div className="mt-0.5">
                                    {getStatusIcon(request.status)}
                                </div>
                                
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Badge variant="secondary" className="text-xs">
                                            {request.extension_type === 'response' ? 'الرد' : 'الحل'}
                                        </Badge>
                                        <span className="text-sm font-medium">
                                            +{request.extension_hours} ساعة
                                        </span>
                                        {getStatusBadge(request.status)}
                                    </div>
                                    
                                    <p className="text-sm text-muted-foreground line-clamp-1 mb-1">
                                        {request.reason}
                                    </p>
                                    
                                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <User className="h-3 w-3" />
                                            {request.requester?.full_name}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Calendar className="h-3 w-3" />
                                            {formatDate(request.created_at)}
                                        </span>
                                    </div>

                                    {request.status !== 'pending' && request.reviewer && (
                                        <div className="mt-2 pt-2 border-t text-xs">
                                            <span className="text-muted-foreground">
                                                {request.status === 'approved' ? 'وافق عليه' : 'رفضه'}:{' '}
                                            </span>
                                            <span>{request.reviewer.full_name}</span>
                                            {request.review_notes && (
                                                <p className="text-muted-foreground mt-1 italic">
                                                    "{request.review_notes}"
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {request.status === 'pending' && (
                                    <ChevronLeft className="h-4 w-4 text-muted-foreground mt-1" />
                                )}
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </div>

            <SLAExtensionReviewDialog
                open={reviewDialogOpen}
                onOpenChange={setReviewDialogOpen}
                request={selectedRequest}
                onSuccess={loadRequests}
            />
        </>
    )
}

// Compact version for ticket detail sidebar
export function SLAExtensionHistory({ ticketId }: { ticketId: string }) {
    return (
        <Card>
            <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    طلبات التمديد
                </CardTitle>
                <CardDescription>سجل طلبات تمديد SLA لهذه التذكرة</CardDescription>
            </CardHeader>
            <CardContent>
                <SLAExtensionList ticketId={ticketId} />
            </CardContent>
        </Card>
    )
}
