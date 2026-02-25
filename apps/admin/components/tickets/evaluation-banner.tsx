"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { CheckCircle, XCircle, Star } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"

interface EvaluationBannerProps {
    ticketId: string
    ticketNumber: number
    solutionSummary?: string
    isRequester: boolean
    onEvaluate: (evaluation: 'accepted' | 'rejected', data: EvaluationData) => Promise<void>
}

export interface EvaluationData {
    evaluation: 'accepted' | 'rejected'
    rating?: number
    comments?: string
    rejectionReason?: string
}

export function EvaluationBanner({
    ticketId,
    ticketNumber,
    solutionSummary,
    isRequester,
    onEvaluate
}: EvaluationBannerProps) {
    const [showAcceptModal, setShowAcceptModal] = useState(false)
    const [showRejectModal, setShowRejectModal] = useState(false)
    const [rating, setRating] = useState(0)
    const [comments, setComments] = useState("")
    const [rejectionReason, setRejectionReason] = useState("")
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    // Only show to ticket requester
    if (!isRequester) {
        return null
    }

    const handleAccept = async () => {
        try {
            setLoading(true)
            await onEvaluate('accepted', {
                evaluation: 'accepted',
                rating: rating || undefined,
                comments: comments || undefined
            })

            toast({
                title: "شكراً لتقييمك!",
                description: "تم إغلاق التذكرة بنجاح",
                variant: "success",
            })
            setShowAcceptModal(false)
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل إرسال التقييم",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleReject = async () => {
        if (!rejectionReason || rejectionReason.trim().length < 20) {
            toast({
                title: "خطأ",
                description: "يرجى كتابة سبب الرفض (20 حرف على الأقل)",
                variant: "destructive",
            })
            return
        }

        try {
            setLoading(true)
            await onEvaluate('rejected', {
                evaluation: 'rejected',
                rejectionReason: rejectionReason
            })

            toast({
                title: "تم إرسال ملاحظاتك",
                description: "سيتواصل معك فريق الدعم قريباً",
                variant: "success",
            })
            setShowRejectModal(false)
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل إرسال الملاحظات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            {/* Main Evaluation Banner */}
            {!showAcceptModal && !showRejectModal && (
                <Card className="border-2 border-purple-200 dark:border-purple-900 bg-gradient-to-r from-purple-50 to-blue-50 dark:from-purple-950/20 dark:to-blue-950/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-purple-700 dark:text-purple-300">
                            ✨ تم حل التذكرة - يرجى التقييم
                        </CardTitle>
                        <CardDescription className="text-base text-muted-foreground">
                            {solutionSummary && (
                                <div className="mt-2 p-3 bg-white dark:bg-background rounded-md border border-purple-100 dark:border-purple-900">
                                    <p className="font-semibold mb-1 text-foreground">الحل المقدم:</p>
                                    <p className="text-gray-700 dark:text-gray-300">{solutionSummary}</p>
                                </div>
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <p className="text-lg font-bold mb-4 text-foreground">هل تم حل مشكلتك بشكل كامل؟</p>
                        <div className="flex gap-4 flex-col sm:flex-row">
                            <Button
                                onClick={() => setShowAcceptModal(true)}
                                className="flex-1 h-12 bg-green-600 hover:bg-green-700 text-white dark:bg-green-700 dark:hover:bg-green-600"
                                size="lg"
                            >
                                <CheckCircle className="mr-2 h-5 w-5" />
                                نعم، تم الحل
                            </Button>
                            <Button
                                onClick={() => setShowRejectModal(true)}
                                variant="destructive"
                                className="flex-1 h-12"
                                size="lg"
                            >
                                <XCircle className="mr-2 h-5 w-5" />
                                لا، المشكلة مازالت قائمة
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Accept Modal */}
            {showAcceptModal && (
                <Card className="border-2 border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/20">
                    <CardHeader>
                        <CardTitle className="text-green-700 dark:text-green-300">
                            ✅ شكراً لتقييمك!
                        </CardTitle>
                        <CardDescription className="text-muted-foreground">
                            نسعد بأننا استطعنا حل مشكلتك
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Star Rating */}
                        <div>
                            <label className="block text-sm font-medium mb-2 text-foreground">
                                تقييمك (اختياري):
                            </label>
                            <div className="flex gap-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                        key={star}
                                        type="button"
                                        onClick={() => setRating(star)}
                                        className="hover:scale-110 transition-transform"
                                    >
                                        <Star
                                            className={`h-8 w-8 ${star <= rating
                                                ? 'fill-yellow-400 text-yellow-400'
                                                : 'text-gray-300 dark:text-gray-600'
                                                }`}
                                        />
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Optional Comments */}
                        <div>
                            <label className="block text-sm font-medium mb-2 text-foreground">
                                ملاحظات إضافية (اختياري):
                            </label>
                            <Textarea
                                value={comments}
                                onChange={(e) => setComments(e.target.value)}
                                placeholder="شاركنا تجربتك..."
                                rows={3}
                                className="resize-none"
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="flex gap-2">
                        <Button
                            onClick={handleAccept}
                            disabled={loading}
                            className="bg-green-600 hover:bg-green-700 text-white dark:bg-green-700 dark:hover:bg-green-600"
                        >
                            {loading ? "جارٍ الإرسال..." : "إرسال التقييم"}
                        </Button>
                        <Button
                            onClick={() => setShowAcceptModal(false)}
                            variant="outline"
                            disabled={loading}
                        >
                            إلغاء
                        </Button>
                    </CardFooter>
                </Card>
            )}

            {/* Reject Modal */}
            {showRejectModal && (
                <Card className="border-2 border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/20">
                    <CardHeader>
                        <CardTitle className="text-red-700 dark:text-red-300">
                            ❌ نعتذر - سنعمل على حل المشكلة
                        </CardTitle>
                        <CardDescription className="text-muted-foreground">
                            يرجى توضيح سبب عدم نجاح الحل
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Textarea
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="مثال:&#10;- الحل لم يعمل معي&#10;- مازلت أواجه نفس المشكلة&#10;- ظهرت مشكلة جديدة بعد تطبيق الحل"
                            rows={5}
                            className="resize-none"
                            required
                        />
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                            * حقل مطلوب - يجب كتابة 20 حرف على الأقل ({rejectionReason.length}/20)
                        </p>
                    </CardContent>
                    <CardFooter className="flex gap-2">
                        <Button
                            onClick={handleReject}
                            disabled={loading || rejectionReason.trim().length < 20}
                            variant="destructive"
                        >
                            {loading ? "جارٍ الإرسال..." : "إرسال"}
                        </Button>
                        <Button
                            onClick={() => setShowRejectModal(false)}
                            variant="outline"
                            disabled={loading}
                        >
                            إلغاء
                        </Button>
                    </CardFooter>
                </Card>
            )}
        </>
    )
}
