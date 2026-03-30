
"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { CheckCircle2, XCircle, Star, Clock, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface MetricsData {
    total_evaluations: number
    accepted_count: number
    rejected_count: number
    acceptance_rate: number
    average_rating: number
    pending_evaluations: number
}

export function EvaluationMetrics() {
    const [metrics, setMetrics] = useState<MetricsData | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchMetrics = async () => {
            try {
                const res = await fetch('/api/manager/metrics/evaluations')
                if (res.ok) {
                    const data = await res.json()
                    setMetrics(data.data)
                }
            } catch (err) {
                console.error("Failed to fetch metrics", err)
            } finally {
                setLoading(false)
            }
        }
        fetchMetrics()
    }, [])

    if (loading) {
        return (
            <Card className="h-full">
                <CardHeader>
                    <CardTitle className="text-sm font-medium">مؤشرات جودة الحلول</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-center p-6">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    if (!metrics) return null

    return (
        <Card className="h-full bg-gradient-to-br from-card to-muted/20">
            <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium flex items-center justify-between">
                    <span>مؤشرات جودة الحلول</span>
                    {metrics.pending_evaluations > 0 && (
                        <div className="flex items-center gap-1.5 bg-warning/10 text-warning dark:text-warning px-2.5 py-1 rounded-full text-xs font-normal border border-warning/20">
                            <Clock className="h-3 w-3" />
                            <span>{metrics.pending_evaluations} في الانتظار</span>
                        </div>
                    )}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-2">

                {/* Acceptance Rate / Main Stat */}
                <div className="flex items-end justify-between">
                    <div>
                        <div className="text-3xl font-heading font-bold tracking-tight">
                            {metrics.acceptance_rate}%
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">معدل قبول الحلول</p>
                    </div>

                    {/* Rating Stars - Visual representation */}
                    <div className="text-end">
                        <div className="flex items-center gap-0.5 mb-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                    key={star}
                                    className={cn(
                                        "h-4 w-4",
                                        star <= Math.round(metrics.average_rating)
                                            ? "fill-warning text-warning"
                                            : "fill-muted text-muted"
                                    )}
                                />
                            ))}
                        </div>
                        <p className="text-xs text-muted-foreground font-medium">
                            {metrics.average_rating} من 5.0
                        </p>
                    </div>
                </div>

                {/* Progress Bar Breakdown */}
                <div className="space-y-3">
                    {/* Accepted */}
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                            <span className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                                تم القبول
                            </span>
                            <span className="font-medium">{metrics.accepted_count} تذكرة</span>
                        </div>
                        <Progress value={metrics.acceptance_rate} className="h-1.5 bg-success/10 dark:bg-success/30">
                            <div
                                className="h-full bg-success transition-all"
                                style={{ width: `${metrics.acceptance_rate}%` }}
                            />
                        </Progress>
                    </div>

                    {/* Rejected */}
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                            <span className="flex items-center gap-1.5">
                                <XCircle className="h-3.5 w-3.5 text-destructive" />
                                تم الرفض
                            </span>
                            <span className="font-medium">{metrics.rejected_count} تذكرة</span>
                        </div>
                        {/* Inverse of acceptance rate effectively, roughly */}
                        <Progress value={(metrics.rejected_count / (metrics.total_evaluations || 1)) * 100} className="h-1.5 bg-destructive/10 dark:bg-destructive/30">
                            <div
                                className="h-full bg-destructive transition-all"
                                style={{ width: `${(metrics.rejected_count / (metrics.total_evaluations || 1)) * 100}%` }}
                            />
                        </Progress>
                    </div>
                </div>

                <div className="pt-2 border-t text-xs text-muted-foreground flex justify-between">
                    <span>إجمالي التقييمات: {metrics.total_evaluations}</span>
                </div>
            </CardContent>
        </Card>
    )
}
