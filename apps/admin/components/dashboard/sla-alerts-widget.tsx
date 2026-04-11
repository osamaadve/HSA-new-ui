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
            breached > 0 ? "border-destructive/30 dark:border-destructive/50 bg-gradient-to-br from-destructive/5 to-transparent" :
                atRisk > 0 ? "border-warning/30 dark:border-warning/50 bg-gradient-to-br from-warning/5 to-transparent" :
                    "border-success/30 dark:border-success/50 bg-gradient-to-br from-success/5 to-transparent",
            className
        )}>
            <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                    <ShieldAlert className={cn(
                        "h-4 w-4",
                        breached > 0 ? "text-destructive" :
                            atRisk > 0 ? "text-warning" :
                                "text-success"
                    )} />
                    حالة SLA
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {!hasIssues ? (
                    <div className="text-center py-4">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-success/10 dark:bg-success/30 mb-2">
                            <ShieldAlert className="h-6 w-6 text-success dark:text-success" />
                        </div>
                        <p className="text-sm font-medium text-success dark:text-success">
                            جميع التذاكر ضمن الوقت المحدد
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Breached */}
                        <div className={cn(
                            "flex items-center justify-between p-3 rounded-lg",
                            breached > 0 ? "bg-destructive/10 dark:bg-destructive/30" : "bg-muted/30"
                        )}>
                            <div className="flex items-center gap-3">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    breached > 0 ? "bg-destructive/10 dark:bg-destructive/30" : "bg-muted"
                                )}>
                                    <AlertTriangle className={cn(
                                        "h-4 w-4",
                                        breached > 0 ? "text-destructive dark:text-destructive" : "text-muted-foreground"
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
                            atRisk > 0 ? "bg-warning/10 dark:bg-warning/30" : "bg-muted/30"
                        )}>
                            <div className="flex items-center gap-3">
                                <div className={cn(
                                    "p-2 rounded-lg",
                                    atRisk > 0 ? "bg-warning/10 dark:bg-warning/30" : "bg-muted"
                                )}>
                                    <Clock className={cn(
                                        "h-4 w-4",
                                        atRisk > 0 ? "text-warning dark:text-warning" : "text-muted-foreground"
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
                                    atRisk > 0 ? "border-warning text-warning dark:text-warning" : ""
                                )}
                            >
                                {atRisk}
                            </Badge>
                        </div>

                        {/* Pending Extensions */}
                        {pendingExtensions > 0 && (
                            <div className="flex items-center justify-between p-3 rounded-lg bg-primary/10">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-primary/20">
                                        <AlertCircle className="h-4 w-4 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium">طلبات تمديد</p>
                                        <p className="text-xs text-muted-foreground">بانتظار الموافقة</p>
                                    </div>
                                </div>
                                <Badge
                                    variant="outline"
                                    className="text-lg px-3 py-1 border-primary text-primary"
                                >
                                    {pendingExtensions}
                                </Badge>
                            </div>
                        )}

                        {breached > 0 && onViewBreached && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="w-full mt-2 text-destructive border-destructive/20 hover:bg-destructive/5"
                                onClick={onViewBreached}
                            >
                                عرض التذاكر المتأخرة
                                <ChevronRight className="h-4 w-4 me-2" />
                            </Button>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    )
}
