'use client'

import { useState } from 'react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Loader2, Clock, CheckCircle2, XCircle, User, Calendar, MessageSquare } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionRequest } from '@/lib/types/ticket'

interface SLAExtensionReviewDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    request: SLAExtensionRequest | null
    onSuccess?: () => void
}

export function SLAExtensionReviewDialog({
    open,
    onOpenChange,
    request,
    onSuccess
}: SLAExtensionReviewDialogProps) {
    const [reviewNotes, setReviewNotes] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [action, setAction] = useState<'approve' | 'reject' | null>(null)
    const { toast } = useToast()
    const supabase = createSupabaseClient()

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            dateStyle: 'medium',
            timeStyle: 'short'
        })
    }

    const handleApprove = async () => {
        if (!request) return
        
        try {
            setSubmitting(true)
            setAction('approve')
            
            const { data, error } = await supabase.rpc('manager_approve_extension', {
                p_extension_id: request.id,
                p_review_notes: reviewNotes.trim() || null
            })

            if (error) throw error

            if (data?.success) {
                toast({
                    title: 'تمت الموافقة',
                    description: 'تم تمديد الموعد النهائي بنجاح'
                })
                onOpenChange(false)
                setReviewNotes('')
                onSuccess?.()
            } else {
                throw new Error(data?.error || 'فشل في الموافقة على الطلب')
            }
        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء الموافقة',
                variant: 'destructive'
            })
        } finally {
            setSubmitting(false)
            setAction(null)
        }
    }

    const handleReject = async () => {
        if (!request) return
        
        if (!reviewNotes.trim()) {
            toast({
                title: 'خطأ',
                description: 'يجب إدخال سبب الرفض',
                variant: 'destructive'
            })
            return
        }

        try {
            setSubmitting(true)
            setAction('reject')
            
            const { data, error } = await supabase.rpc('manager_reject_extension', {
                p_extension_id: request.id,
                p_review_notes: reviewNotes.trim()
            })

            if (error) throw error

            if (data?.success) {
                toast({
                    title: 'تم الرفض',
                    description: 'تم رفض طلب التمديد'
                })
                onOpenChange(false)
                setReviewNotes('')
                onSuccess?.()
            } else {
                throw new Error(data?.error || 'فشل في رفض الطلب')
            }
        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء الرفض',
                variant: 'destructive'
            })
        } finally {
            setSubmitting(false)
            setAction(null)
        }
    }

    if (!request) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[550px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5" />
                        مراجعة طلب تمديد SLA
                    </DialogTitle>
                    <DialogDescription>
                        طلب تمديد #{request.request_number} للتذكرة
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {/* Request Details */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <Label className="text-muted-foreground text-xs">نوع التمديد</Label>
                            <Badge variant={request.extension_type === 'response' ? 'default' : 'secondary'}>
                                {request.extension_type === 'response' ? 'الرد الأول' : 'الحل'}
                            </Badge>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-muted-foreground text-xs">مدة التمديد</Label>
                            <div className="font-medium">{request.extension_hours} ساعة</div>
                        </div>
                    </div>

                    <Separator />

                    {/* Deadlines */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <Label className="text-muted-foreground text-xs flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                الموعد الحالي
                            </Label>
                            <div className="text-sm">{formatDate(request.original_deadline)}</div>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-muted-foreground text-xs flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                الموعد المطلوب
                            </Label>
                            <div className="text-sm font-medium text-primary">{formatDate(request.requested_deadline)}</div>
                        </div>
                    </div>

                    <Separator />

                    {/* Requester */}
                    <div className="space-y-1">
                        <Label className="text-muted-foreground text-xs flex items-center gap-1">
                            <User className="h-3 w-3" />
                            مقدم الطلب
                        </Label>
                        <div className="flex items-center gap-2">
                            <div className="font-medium">{request.requester?.full_name}</div>
                            <span className="text-sm text-muted-foreground">({request.requester?.email})</span>
                        </div>
                    </div>

                    {/* Reason */}
                    <div className="space-y-2">
                        <Label className="text-muted-foreground text-xs flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" />
                            سبب الطلب
                        </Label>
                        <div className="p-3 bg-muted/50 rounded-lg text-sm">
                            {request.reason}
                        </div>
                    </div>

                    <Separator />

                    {/* Review Notes */}
                    <div className="space-y-2">
                        <Label htmlFor="review-notes">
                            ملاحظات المراجعة {action === 'reject' && <span className="text-destructive">*</span>}
                        </Label>
                        <Textarea
                            id="review-notes"
                            placeholder="أضف ملاحظات (مطلوب في حالة الرفض)..."
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            rows={2}
                        />
                    </div>
                </div>

                <DialogFooter className="flex gap-2 sm:gap-0">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={submitting}
                    >
                        إلغاء
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={handleReject}
                        disabled={submitting}
                    >
                        {submitting && action === 'reject' && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        <XCircle className="ms-2 h-4 w-4" />
                        رفض
                    </Button>
                    <Button
                        onClick={handleApprove}
                        disabled={submitting}
                    >
                        {submitting && action === 'approve' && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        <CheckCircle2 className="ms-2 h-4 w-4" />
                        موافقة
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
