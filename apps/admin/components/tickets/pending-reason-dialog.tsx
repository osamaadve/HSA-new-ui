"use client"

import { useState } from "react"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { AlertCircle, Clock } from "lucide-react"

interface PendingReasonDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: (reason: string) => Promise<void>
    ticketNumber?: string
}

export function PendingReasonDialog({
    open,
    onOpenChange,
    onConfirm,
    ticketNumber
}: PendingReasonDialogProps) {
    const [reason, setReason] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const handleSubmit = async () => {
        if (reason.trim().length < 10) {
            setError('يجب أن يكون السبب 10 أحرف على الأقل')
            return
        }

        setError('')
        setLoading(true)

        try {
            await onConfirm(reason.trim())
            setReason('')
            onOpenChange(false)
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'حدث خطأ')
        } finally {
            setLoading(false)
        }
    }

    const handleClose = () => {
        setReason('')
        setError('')
        onOpenChange(false)
    }

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Clock className="h-5 w-5 text-amber-500" />
                        تعليق التذكرة
                    </DialogTitle>
                    <DialogDescription>
                        {ticketNumber && (
                            <span className="font-medium">التذكرة #{ticketNumber} - </span>
                        )}
                        يُرجى تقديم سبب تعليق التذكرة. سيتم إشعار المدير بهذا الطلب.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="reason">
                            سبب التعليق <span className="text-red-500">*</span>
                        </Label>
                        <Textarea
                            id="reason"
                            placeholder="اكتب سبب تعليق التذكرة... (مثال: بانتظار رد العميل، بانتظار معلومات إضافية)"
                            value={reason}
                            onChange={(e) => {
                                setReason(e.target.value)
                                if (error) setError('')
                            }}
                            className="min-h-[100px] resize-none"
                            dir="rtl"
                        />
                        <p className="text-xs text-muted-foreground">
                            {reason.length}/10 حرف على الأقل
                        </p>
                    </div>

                    {error && (
                        <div className="flex items-center gap-2 text-sm text-red-500 bg-red-50 dark:bg-red-950/20 p-2 rounded-md">
                            <AlertCircle className="h-4 w-4" />
                            {error}
                        </div>
                    )}

                    <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-md p-3 text-sm">
                        <p className="text-amber-700 dark:text-amber-300">
                            <strong>ملاحظة:</strong> عند تعليق التذكرة، سيتم إشعار المدير الذي يمكنه:
                        </p>
                        <ul className="list-disc list-inside mt-1 text-amber-600 dark:text-amber-400 text-xs">
                            <li>رفض الطلب وإعادة التذكرة للمعالجة</li>
                            <li>إعادة إسناد التذكرة لموظف آخر</li>
                        </ul>
                    </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleClose}
                        disabled={loading}
                    >
                        إلغاء
                    </Button>
                    <Button
                        type="submit"
                        onClick={handleSubmit}
                        disabled={loading || reason.trim().length < 10}
                        className="bg-amber-500 hover:bg-amber-600"
                    >
                        {loading ? 'جاري التعليق...' : 'تأكيد التعليق'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
