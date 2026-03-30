'use client'

import { useState, useEffect } from 'react'
import { 
    Clock, 
    CheckCircle2, 
    XCircle, 
    AlertCircle,
    User,
    ChevronDown,
    ChevronUp
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionRequest } from '@/lib/types/ticket'
import { cn } from '@/lib/utils'

interface SLAExtensionTimelineProps {
    ticketId: string
    className?: string
}

export function SLAExtensionTimeline({ ticketId, className }: SLAExtensionTimelineProps) {
    const [requests, setRequests] = useState<SLAExtensionRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [expanded, setExpanded] = useState(true)
    const supabase = createSupabaseClient()

    const loadRequests = async () => {
        try {
            setLoading(true)
            
            const { data, error } = await supabase.rpc('get_extension_requests', {
                p_ticket_id: ticketId,
                p_status: null,
                p_limit: 20,
                p_offset: 0
            })

            if (error) throw error

            if (data?.success) {
                setRequests(data.requests || [])
            }
        } catch (error) {
            console.error('Failed to load extension requests:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadRequests()
    }, [ticketId])

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'approved':
                return <CheckCircle2 className="h-4 w-4 text-success" />
            case 'rejected':
                return <XCircle className="h-4 w-4 text-destructive" />
            case 'pending':
                return <AlertCircle className="h-4 w-4 text-warning" />
            case 'cancelled':
                return <XCircle className="h-4 w-4 text-muted-foreground" />
            default:
                return <Clock className="h-4 w-4" />
        }
    }

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'approved': return 'موافق عليه'
            case 'rejected': return 'مرفوض'
            case 'pending': return 'قيد الانتظار'
            case 'cancelled': return 'ملغي'
            default: return status
        }
    }

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'approved': return 'bg-success/10 text-success border-success/20'
            case 'rejected': return 'bg-destructive/10 text-destructive border-destructive/20'
            case 'pending': return 'bg-warning/10 text-warning border-warning/30'
            case 'cancelled': return 'bg-muted text-muted-foreground border-border'
            default: return ''
        }
    }

    if (loading) {
        return (
            <div className={cn("space-y-3", className)}>
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-20 w-full" />
            </div>
        )
    }

    if (requests.length === 0) {
        return null // Don't show anything if no extensions
    }

    return (
        <Collapsible open={expanded} onOpenChange={setExpanded} className={className}>
            <CollapsibleTrigger asChild>
                <Button variant="ghost" className="w-full justify-between px-0 hover:bg-transparent">
                    <span className="flex items-center gap-2 text-sm font-medium">
                        <Clock className="h-4 w-4" />
                        سجل طلبات التمديد ({requests.length})
                    </span>
                    {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                    ) : (
                        <ChevronDown className="h-4 w-4" />
                    )}
                </Button>
            </CollapsibleTrigger>
            
            <CollapsibleContent className="mt-3">
                <div className="relative pe-4 border-e-2 border-muted space-y-4">
                    {requests.map((request, index) => (
                        <div 
                            key={request.id} 
                            className="relative"
                        >
                            {/* Timeline dot */}
                            <div className="absolute -right-[13px] top-1">
                                <div className={cn(
                                    "w-6 h-6 rounded-full border-2 border-background flex items-center justify-center",
                                    request.status === 'approved' && "bg-success",
                                    request.status === 'rejected' && "bg-destructive",
                                    request.status === 'pending' && "bg-warning",
                                    request.status === 'cancelled' && "bg-muted-foreground"
                                )}>
                                    {getStatusIcon(request.status)}
                                </div>
                            </div>

                            {/* Content */}
                            <div className="pe-6 pb-4">
                                <div className="flex items-start justify-between mb-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <Badge variant="outline" className={getStatusColor(request.status)}>
                                                {getStatusLabel(request.status)}
                                            </Badge>
                                            <Badge variant="secondary" className="text-xs">
                                                {request.extension_type === 'response' ? 'الاستجابة' : 'الحل'}
                                            </Badge>
                                            <span className="text-sm font-medium">+{request.extension_hours} ساعة</span>
                                        </div>
                                        <p className="text-sm text-muted-foreground mt-1">
                                            {request.reason}
                                        </p>
                                    </div>
                                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                                        {formatDate(request.created_at)}
                                    </span>
                                </div>

                                {/* Requester */}
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <User className="h-3 w-3" />
                                    <span>طلب بواسطة: {request.requester?.full_name}</span>
                                </div>

                                {/* Reviewer info */}
                                {request.reviewer && request.reviewed_at && (
                                    <div className="mt-2 p-2 bg-muted/50 rounded-md text-xs">
                                        <div className="flex items-center gap-2 text-muted-foreground">
                                            <span>
                                                {request.status === 'approved' ? 'وافق عليه' : 'رفضه'}: {request.reviewer.full_name}
                                            </span>
                                            <span>•</span>
                                            <span>{formatDate(request.reviewed_at)}</span>
                                        </div>
                                        {request.review_notes && (
                                            <p className="mt-1 italic">"{request.review_notes}"</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </CollapsibleContent>
        </Collapsible>
    )
}

// Simplified version for inline display
export function SLAExtensionBadge({ 
    ticketId, 
    className 
}: { 
    ticketId: string
    className?: string 
}) {
    const [count, setCount] = useState(0)
    const [loading, setLoading] = useState(true)
    const supabase = createSupabaseClient()

    useEffect(() => {
        const loadCount = async () => {
            try {
                const { data } = await supabase.rpc('get_extension_requests', {
                    p_ticket_id: ticketId,
                    p_status: null,
                    p_limit: 1,
                    p_offset: 0
                })
                if (data?.success) {
                    setCount(data.total_count || 0)
                }
            } catch (error) {
                console.error('Failed to load extension count:', error)
            } finally {
                setLoading(false)
            }
        }
        loadCount()
    }, [ticketId])

    if (loading || count === 0) return null

    return (
        <Badge variant="outline" className={cn("gap-1", className)}>
            <Clock className="h-3 w-3" />
            {count} تمديد
        </Badge>
    )
}
