"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AlertTriangle, Clock, AlertCircle, ChevronRight, ShieldAlert } from "lucide-react"

interface SlaAlertsWidgetProps {
    breached: number
    atRisk: number
    pendingExtensions?: number
    className?: string
    onViewBreached?: () => void
}

export function SlaAlertsWidget({
    breached,
    atRisk,
    pendingExtensions = 0,
    className,
    onViewBreached
}: SlaAlertsWidgetProps) {
    const hasIssues = breached > 0 || atRisk > 0 || pendingExtensions > 0

    return (
        <Card className={cn(
            "border",
            breached > 0 ? "border-red-200/50 dark:border-red-900/50 bg-gradient-to-br from-red-500/5 to-transparent" :
                atRisk > 0 ? "border-amber-200/50 dark:border-amber-900/50 bg-gradient-to-br from-amber-500/5 to-transparent" :
                    "border-emerald-200/50 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-500/5 to-transparent",
            className
        )}>
            <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                    <ShieldAlert className={cn(
                        "h-4 w-4",
                        breached > 0 ? "text-red-500" :
                            atRisk > 0 ? "text-amber-500" :
                                "text-emerald-500"
                    )} />
                    حالة SLA
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {!hasIssues ? (
                    <div className="text-center py-4">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/30 mb-2">
                            <ShieldAlert className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                            جميع التذاكر ضمن الوقت المحدد
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Breached */}
                        <div className={cn(
                            "flex items-center justify-between p-3 rounded-lg",
                            breached > 0 ? "bg-red-100/50 dark:bg-red-900/20" : "bg-muted/30"
                        )}>
                            <div className="flex items-center gap-3">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    breached > 0 ? "bg-red-200/50 dark:bg-red-800/30" : "bg-muted"
                                )}>
                                    <AlertTriangle className={cn(
                                        "h-4 w-4",
                                        breached > 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"
                                    )} />
                                </div>
                                <div>
                                    <p className="text-sm font-medium">تجاوزت الموعد</p>
                                    <p className="text-xs text-muted-foreground">تتطلب تدخل فوري</p>
                                </div>
                            </div>
                            <Badge
                                variant={breached > 0 ? "destructive" : "secondary"}
                                className="text-lg px-3 py-1"
                            >
                                {breached}
                            </Badge>
                        </div>

                        {/* At Risk */}
                        <div className={cn(
                            "flex items-center justify-between p-3 rounded-lg",
                            atRisk > 0 ? "bg-amber-100/50 dark:bg-amber-900/20" : "bg-muted/30"
                        )}>
                            <div className="flex items-center gap-3">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    atRisk > 0 ? "bg-amber-200/50 dark:bg-amber-800/30" : "bg-muted"
                                )}>
                                    <Clock className={cn(
                                        "h-4 w-4",
                                        atRisk > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"
                                    )} />
                                </div>
                                <div>
                                    <p className="text-sm font-medium">معرضة للخطر</p>
                                    <p className="text-xs text-muted-foreground">قريبة من الموعد النهائي</p>
                                </div>
                            </div>
                            <Badge
                                variant={atRisk > 0 ? "outline" : "secondary"}
                                className={cn(
                                    "text-lg px-3 py-1",
                                    atRisk > 0 ? "border-amber-500 text-amber-600 dark:text-amber-400" : ""
                                )}
                            >
                                {atRisk}
                            </Badge>
                        </div>

                        {/* Pending Extensions */}
                        {pendingExtensions > 0 && (
                            <div className="flex items-center justify-between p-3 rounded-lg bg-blue-100/50 dark:bg-blue-900/20">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-blue-200/50 dark:bg-blue-800/30">
                                        <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">طلبات تمديد</p>
                                        <p className="text-xs text-muted-foreground">بانتظار الموافقة</p>
                                    </div>
                                </div>
                                <Badge
                                    variant="outline"
                                    className="text-lg px-3 py-1 border-blue-500 text-blue-600 dark:text-blue-400"
                                >
                                    {pendingExtensions}
                                </Badge>
                            </div>
                        )}

                        {breached > 0 && onViewBreached && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="w-full mt-2 text-red-600 border-red-200 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
                                onClick={onViewBreached}
                            >
                                عرض التذاكر المتأخرة
                                <ChevronRight className="h-4 w-4 mr-2" />
                            </Button>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    )
}
