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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Loader2, Clock, AlertTriangle } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'

interface SLAExtensionRequestDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    ticketId: string
    ticketSubject: string
    responseDueAt?: string | null
    resolutionDueAt?: string | null
    onSuccess?: () => void
}

export function SLAExtensionRequestDialog({
    open,
    onOpenChange,
    ticketId,
    ticketSubject,
    responseDueAt,
    resolutionDueAt,
    onSuccess
}: SLAExtensionRequestDialogProps) {
    const [extensionType, setExtensionType] = useState<'response' | 'resolution'>('resolution')
    const [extensionHours, setExtensionHours] = useState(4)
    const [reason, setReason] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const { toast } = useToast()
    const supabase = createSupabaseClient()

    const formatDeadline = (dateStr: string | null | undefined) => {
        if (!dateStr) return 'غير محدد'
        const date = new Date(dateStr)
        return date.toLocaleString('ar-SA', {
            dateStyle: 'medium',
            timeStyle: 'short'
        })
    }

    const calculateNewDeadline = () => {
        const currentDeadline = extensionType === 'response' ? responseDueAt : resolutionDueAt
        if (!currentDeadline) return 'غير محدد'
        
        const newDate = new Date(new Date(currentDeadline).getTime() + extensionHours * 60 * 60 * 1000)
        return newDate.toLocaleString('ar-SA', {
            dateStyle: 'medium',
            timeStyle: 'short'
        })
    }

    const handleSubmit = async () => {
        if (!reason.trim()) {
            toast({
                title: 'خطأ',
                description: 'يرجى إدخال سبب طلب التمديد',
                variant: 'destructive'
            })
            return
        }

        try {
            setSubmitting(true)
            
            const { data, error } = await supabase.rpc('agent_request_sla_extension', {
                p_ticket_id: ticketId,
                p_extension_type: extensionType,
                p_extension_hours: extensionHours,
                p_reason: reason.trim()
            })

            if (error) throw error

            if (data?.success) {
                toast({
                    title: 'تم إرسال الطلب',
                    description: 'تم إرسال طلب التمديد للمدير للموافقة عليه'
                })
                onOpenChange(false)
                setReason('')
                setExtensionHours(4)
                onSuccess?.()
            } else {
                throw new Error(data?.error || 'فشل في إرسال الطلب')
            }
        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء إرسال الطلب',
                variant: 'destructive'
            })
        } finally {
            setSubmitting(false)
        }
    }

    const hasResponseDeadline = !!responseDueAt
    const hasResolutionDeadline = !!resolutionDueAt

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5" />
                        طلب تمديد SLA
                    </DialogTitle>
                    <DialogDescription>
                        طلب تمديد الموعد النهائي للتذكرة: {ticketSubject}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-6 py-4">
                    {/* Extension Type Selection */}
                    <div className="space-y-3">
                        <Label>نوع التمديد</Label>
                        <RadioGroup
                            value={extensionType}
                            onValueChange={(v) => setExtensionType(v as 'response' | 'resolution')}
                            className="grid grid-cols-2 gap-4"
                        >
                            <div className={`relative flex flex-col items-center p-4 border rounded-lg cursor-pointer transition-colors ${extensionType === 'response' ? 'border-primary bg-primary/5' : 'border-muted'} ${!hasResponseDeadline ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                <RadioGroupItem 
                                    value="response" 
                                    id="response" 
                                    className="sr-only"
                                    disabled={!hasResponseDeadline}
                                />
                                <Label 
                                    htmlFor="response" 
                                    className={`cursor-pointer text-center ${!hasResponseDeadline ? 'cursor-not-allowed' : ''}`}
                                >
                                    <div className="font-medium mb-1">الرد الأول</div>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDeadline(responseDueAt)}
                                    </div>
                                </Label>
                            </div>
                            
                            <div className={`relative flex flex-col items-center p-4 border rounded-lg cursor-pointer transition-colors ${extensionType === 'resolution' ? 'border-primary bg-primary/5' : 'border-muted'} ${!hasResolutionDeadline ? 'opacity-50 cursor-not-allowed' : ''}`}>
                                <RadioGroupItem 
                                    value="resolution" 
                                    id="resolution" 
                                    className="sr-only"
                                    disabled={!hasResolutionDeadline}
                                />
                                <Label 
                                    htmlFor="resolution" 
                                    className={`cursor-pointer text-center ${!hasResolutionDeadline ? 'cursor-not-allowed' : ''}`}
                                >
                                    <div className="font-medium mb-1">الحل</div>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDeadline(resolutionDueAt)}
                                    </div>
                                </Label>
                            </div>
                        </RadioGroup>
                    </div>

                    {/* Extension Hours */}
                    <div className="space-y-3">
                        <div className="flex justify-between">
                            <Label>مدة التمديد</Label>
                            <span className="text-sm font-medium">{extensionHours} ساعة</span>
                        </div>
                        <Slider
                            value={[extensionHours]}
                            onValueChange={(v) => setExtensionHours(v[0])}
                            min={1}
                            max={72}
                            step={1}
                            className="py-2"
                        />
                        <div className="flex justify-between text-xs text-muted-foreground">
                            <span>1 ساعة</span>
                            <span>72 ساعة (3 أيام)</span>
                        </div>
                    </div>

                    {/* New Deadline Preview */}
                    <div className="p-3 bg-muted/50 rounded-lg">
                        <div className="text-sm text-muted-foreground mb-1">الموعد النهائي الجديد:</div>
                        <div className="font-medium">{calculateNewDeadline()}</div>
                    </div>

                    {/* Reason */}
                    <div className="space-y-2">
                        <Label htmlFor="reason">سبب طلب التمديد *</Label>
                        <Textarea
                            id="reason"
                            placeholder="اشرح سبب الحاجة لتمديد الموعد النهائي..."
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            rows={3}
                        />
                    </div>

                    {/* Warning */}
                    <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg text-sm">
                        <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
                        <div className="text-amber-800 dark:text-amber-200">
                            سيتم إرسال هذا الطلب للمدير للموافقة عليه. لن يتم تمديد الموعد النهائي حتى تتم الموافقة.
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={submitting}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={submitting || !reason.trim()}
                    >
                        {submitting && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        إرسال الطلب
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
