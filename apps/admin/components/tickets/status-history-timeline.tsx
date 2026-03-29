
"use client"

import { useEffect, useState } from "react"
import { format } from "date-fns"
import { ar } from "date-fns/locale"
import {
    CheckCircle2,
    Circle,
    Clock,
    AlertCircle,
    ArrowDown,
    User,
    History,
    FileText,
    ThumbsUp,
    ThumbsDown,
    Shield
} from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface StatusHistoryEntry {
    id: string
    from_status: string
    to_status: string
    changed_by_name: string
    changed_by_role: string
    reason?: string
    solution_summary?: string
    client_evaluation?: string
    created_at: string
}

interface StatusHistoryTimelineProps {
    ticketId: string
    className?: string
}

const statusConfig: Record<string, { label: string, color: string, icon: React.ElementType }> = {
    open: { label: 'مفتوحة', color: 'text-primary', icon: Circle },
    in_progress: { label: 'قيد المعالجة', color: 'text-warning', icon: Clock },
    pending: { label: 'معلقة', color: 'text-warning', icon: Clock },
    solved: { label: 'محلولة', color: 'text-success', icon: CheckCircle2 },
    resolved: { label: 'محلولة', color: 'text-success', icon: CheckCircle2 },
    closed: { label: 'مغلقة', color: 'text-muted-foreground', icon: Shield },
}

export function StatusHistoryTimeline({ ticketId, className }: StatusHistoryTimelineProps) {
    const [history, setHistory] = useState<StatusHistoryEntry[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchHistory = async () => {
            if (!ticketId) return
            try {
                const res = await fetch(`/api/tickets/${ticketId}/status-history`)

                if (res && res.ok) {
                    const data = await res.json()
                    setHistory(data.data || [])
                }
            } catch (err) {
                console.error("Failed to fetch status history", err)
            } finally {
                setLoading(false)
            }
        }
        fetchHistory()
    }, [ticketId])

    if (loading) {
        return (
            <div className="flex items-center justify-center p-8 text-muted-foreground">
                <History className="h-4 w-4 animate-spin mr-2" />
                <span>جاري تحميل السجل...</span>
            </div>
        )
    }

    if (history.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center p-8 text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                <History className="h-8 w-8 mb-2 opacity-20" />
                <span>لا يوجد سجل حركات لهذه التذكرة</span>
            </div>
        )
    }

    return (
        <div className={cn("space-y-6 relative pl-4 pr-2", className)}>
            {/* Timeline Line */}
            <div className="absolute top-2 bottom-2 right-[9px] w-px bg-border" />

            {history.map((entry, index) => {
                const config = statusConfig[entry.to_status] || { label: entry.to_status, color: 'text-muted-foreground', icon: Circle }
                const Icon = config.icon
                const isLast = index === history.length - 1

                return (
                    <div key={entry.id} className="relative flex gap-4 group">
                        {/* Timeline Dot */}
                        <div className={cn(
                            "absolute right-0 w-5 h-5 rounded-full border-2 bg-background flex items-center justify-center z-10",
                            config.color.replace('text-', 'border-')
                        )}>
                            <div className={cn("w-2 h-2 rounded-full", config.color.replace('text-', 'bg-'))} />
                        </div>

                        {/* Content */}
                        <div className="flex-1 mr-8 bg-card border rounded-lg p-3 shadow-sm transition-shadow hover:shadow-card-soft">
                            <div className="flex items-start justify-between mb-1">
                                <div className="flex items-center gap-2">
                                    <span className={cn("font-semibold text-sm", config.color)}>
                                        {config.label}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        (من {statusConfig[entry.from_status]?.label || entry.from_status})
                                    </span>
                                </div>
                                <span className="text-xs text-muted-foreground font-mono">
                                    {format(new Date(entry.created_at), "yyyy/MM/dd HH:mm", { locale: ar })}
                                </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                                <User className="h-3 w-3" />
                                <span>{entry.changed_by_name}</span>
                                <Badge variant="secondary" className="text-[10px] px-1 h-4 font-normal">
                                    {entry.changed_by_role === 'customer' ? 'العميل' :
                                        entry.changed_by_role === 'support_agent' ? 'موظف دعم' :
                                            entry.changed_by_role === 'support_manager' ? 'مدير' : entry.changed_by_role}
                                </Badge>
                            </div>

                            {/* Additional Context based on transition */}
                            {entry.solution_summary && (
                                <div className="mt-2 text-sm bg-muted/30 p-2 rounded border-r-2 border-secondary">
                                    <p className="text-xs font-semibold text-secondary-foreground mb-1 flex items-center gap-1">
                                        <FileText className="h-3 w-3" /> ملخص الحل:
                                    </p>
                                    <p className="text-foreground/90">{entry.solution_summary}</p>
                                </div>
                            )}

                            {entry.reason && (
                                <div className="mt-2 text-sm bg-warning/10 dark:bg-warning/30 p-2 rounded border-r-2 border-warning">
                                    <p className="text-xs font-semibold text-warning mb-1 flex items-center gap-1">
                                        <AlertCircle className="h-3 w-3" /> ملاحظات / سبب:
                                    </p>
                                    <p className="text-foreground/90">{entry.reason}</p>
                                </div>
                            )}

                            {entry.client_evaluation === 'accepted' && (
                                <div className="mt-2 text-sm bg-success/5 dark:bg-success/10 p-2 rounded border-r-2 border-success">
                                    <p className="text-xs font-semibold text-success mb-1 flex items-center gap-1">
                                        <ThumbsUp className="h-3 w-3" /> تقييم العميل: تم القبول
                                    </p>
                                </div>
                            )}

                            {entry.client_evaluation === 'rejected' && (
                                <div className="mt-2 text-sm bg-destructive/5 dark:bg-destructive/10 p-2 rounded border-r-2 border-destructive">
                                    <p className="text-xs font-semibold text-destructive mb-1 flex items-center gap-1">
                                        <ThumbsDown className="h-3 w-3" /> تقييم العميل: تم الرفض
                                    </p>
                                    {/* Usually reason is included in reason field above, but distinct evaluation notes could go here */}
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}
