"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"

interface MarkSolvedModalProps {
    ticketId: string
    ticketNumber: string | number
    open: boolean
    onOpenChange: (open: boolean) => void
    onSubmit: (solutionSummary: string) => Promise<void>
}

export function MarkSolvedModal({
    ticketId,
    ticketNumber,
    open,
    onOpenChange,
    onSubmit
}: MarkSolvedModalProps) {
    const [solutionSummary, setSolutionSummary] = useState("")
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    const handleSubmit = async () => {
        if (!solutionSummary || solutionSummary.trim().length < 30) {
            toast({
                title: "خطأ",
                description: "يجب كتابة ملخص الحل (30 حرف على الأقل)",
                variant: "destructive",
            })
            return
        }

        try {
            setLoading(true)
            await onSubmit(solutionSummary)

            toast({
                title: "تم بنجاح",
                description: `تم تحديث حالة التذكرة #${ticketNumber} إلى "محلولة"`,
                variant: "success",
            })

            // Reset form
            setSolutionSummary("")
            onOpenChange(false)
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تحديث حالة التذكرة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[600px]">
                <DialogHeader>
                    <DialogTitle>تم حل التذكرة #{ticketNumber}</DialogTitle>
                    <DialogDescription>
                        يرجى كتابة ملخص الحل الذي قمت بتطبيقه. سيتم إرسال هذا الملخص للعميل لتقييم الحل.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div>
                        <label className="block text-sm font-medium mb-2">
                            ملخص الحل <span className="text-destructive">*</span>
                        </label>
                        <Textarea
                            value={solutionSummary}
                            onChange={(e) => setSolutionSummary(e.target.value)}
                            placeholder="مثال:&#10;تم حل المشكلة عن طريق إعادة تعيين كلمة المرور وإرسال رابط التفعيل إلى بريدك الإلكتروني. يمكنك الآن تسجيل الدخول باستخدام كلمة المرور الجديدة."
                            rows={6}
                            className="resize-none"
                            required
                        />
                        <p className="text-xs text-muted-foreground mt-2">
                            يجب كتابة 30 حرف على الأقل ({solutionSummary.length}/30)
                        </p>
                    </div>

                    <div className="bg-primary/5 border border-primary/20 rounded-md p-3 text-sm">
                        <p className="font-semibold text-primary mb-1">💡 نصيحة:</p>
                        <p className="text-primary/80">
                            اكتب الحل بطريقة واضحة ومفصلة حتى يتمكن العميل من فهم ما تم عمله.
                            تذكر أن العميل سيقيم هذا الحل ويمكنه رفضه إذا لم تحل المشكلة.
                        </p>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={loading}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={loading || solutionSummary.trim().length < 30}
                    >
                        {loading ? "جارٍ الحفظ..." : "تحديد كمحلولة"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
