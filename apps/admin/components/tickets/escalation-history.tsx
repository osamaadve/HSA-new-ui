"use client"

import { useState, useEffect } from "react"
import { Loader2, ArrowUpRight, Clock, User, ChevronDown, ChevronUp, History } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"

interface EscalationHistoryEntry {
    id: string
    escalation_number: number
    from_team_id: string
    from_team_name: string
    to_team_id: string
    to_team_name: string
    escalated_by_id: string
    escalated_by_name?: string
    reason: string
    created_at: string
    sla_snapshot_before?: {
        response_due_at?: string
        resolution_due_at?: string
    }
    sla_snapshot_after?: {
        response_due_at?: string
        resolution_due_at?: string
    }
}

interface EscalationHistoryProps {
    ticketId: string
    className?: string
}

export function EscalationHistory({ ticketId, className }: EscalationHistoryProps) {
    const [loading, setLoading] = useState(true)
    const [history, setHistory] = useState<EscalationHistoryEntry[]>([])
    const [totalEscalations, setTotalEscalations] = useState(0)
    const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set())

    useEffect(() => {
        fetchHistory()
    }, [ticketId])

    const fetchHistory = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/agent/tickets/${ticketId}/escalation-history`)
            
            if (!response.ok) {
                throw new Error('Failed to fetch escalation history')
            }

            const data = await response.json()
            setHistory(data.history || [])
            setTotalEscalations(data.total_escalations || 0)
        } catch (error) {
            console.error('Error fetching escalation history:', error)
        } finally {
            setLoading(false)
        }
    }

    const toggleExpanded = (id: string) => {
        setExpandedItems((prev) => {
            const newSet = new Set(prev)
            if (newSet.has(id)) {
                newSet.delete(id)
            } else {
                newSet.add(id)
            }
            return newSet
        })
    }

    const formatDate = (dateString: string) => {
        const date = new Date(dateString)
        return date.toLocaleDateString('ar-SA', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    const formatSlaDate = (dateString?: string) => {
        if (!dateString) return 'غير محدد'
        const date = new Date(dateString)
        return date.toLocaleDateString('ar-SA', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    if (loading) {
        return (
            <Card className={className}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <History className="h-5 w-5" />
                        سجل التصعيد
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                </CardContent>
            </Card>
        )
    }

    if (history.length === 0) {
        return (
            <Card className={className}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <History className="h-5 w-5" />
                        سجل التصعيد
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col items-center justify-center py-6 text-center">
                        <div className="rounded-full bg-muted p-3 mb-3">
                            <ArrowUpRight className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            لم يتم تصعيد هذه التذكرة من قبل
                        </p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className={className}>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <History className="h-5 w-5" />
                    سجل التصعيد
                    <Badge variant="secondary" className="mr-2">
                        {totalEscalations} تصعيد
                    </Badge>
                </CardTitle>
                <CardDescription>
                    سجل جميع عمليات التصعيد لهذه التذكرة
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="relative">
                    {/* Timeline line */}
                    <div className="absolute right-3 top-0 bottom-0 w-0.5 bg-border" />

                    {/* Timeline entries */}
                    <div className="space-y-4">
                        {history.map((entry, index) => (
                            <Collapsible
                                key={entry.id}
                                open={expandedItems.has(entry.id)}
                                onOpenChange={() => toggleExpanded(entry.id)}
                            >
                                <div className="relative flex gap-4 pr-6">
                                    {/* Timeline dot */}
                                    <div className={cn(
                                        "absolute right-0 w-6 h-6 rounded-full flex items-center justify-center",
                                        "bg-orange-100 text-orange-600 dark:bg-orange-900/30",
                                        "border-2 border-background"
                                    )}>
                                        <span className="text-xs font-bold">{entry.escalation_number}</span>
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 pb-4">
                                        <CollapsibleTrigger asChild>
                                            <div className="flex items-start justify-between cursor-pointer hover:bg-muted/50 p-2 rounded-lg -m-2">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <ArrowUpRight className="h-4 w-4 text-orange-500" />
                                                        <span className="font-medium">
                                                            {entry.from_team_name}
                                                        </span>
                                                        <span className="text-muted-foreground">→</span>
                                                        <span className="font-medium">
                                                            {entry.to_team_name}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                        <Clock className="h-3 w-3" />
                                                        <span>{formatDate(entry.created_at)}</span>
                                                        {entry.escalated_by_name && (
                                                            <>
                                                                <span>•</span>
                                                                <User className="h-3 w-3" />
                                                                <span>{entry.escalated_by_name}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                                    {expandedItems.has(entry.id) ? (
                                                        <ChevronUp className="h-4 w-4" />
                                                    ) : (
                                                        <ChevronDown className="h-4 w-4" />
                                                    )}
                                                </Button>
                                            </div>
                                        </CollapsibleTrigger>

                                        <CollapsibleContent className="mt-2 space-y-3">
                                            {/* Reason */}
                                            <div className="rounded-lg bg-muted/50 p-3">
                                                <p className="text-sm font-medium mb-1">سبب التصعيد:</p>
                                                <p className="text-sm text-muted-foreground">
                                                    {entry.reason || 'لم يتم تحديد سبب'}
                                                </p>
                                            </div>

                                            {/* SLA Snapshot */}
                                            {(entry.sla_snapshot_before || entry.sla_snapshot_after) && (
                                                <div className="rounded-lg border p-3">
                                                    <p className="text-sm font-medium mb-2">تغيير SLA:</p>
                                                    <div className="grid grid-cols-2 gap-4 text-xs">
                                                        <div>
                                                            <p className="text-muted-foreground mb-1">قبل التصعيد:</p>
                                                            <p>الاستجابة: {formatSlaDate(entry.sla_snapshot_before?.response_due_at)}</p>
                                                            <p>الحل: {formatSlaDate(entry.sla_snapshot_before?.resolution_due_at)}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-muted-foreground mb-1">بعد التصعيد:</p>
                                                            <p>الاستجابة: {formatSlaDate(entry.sla_snapshot_after?.response_due_at)}</p>
                                                            <p>الحل: {formatSlaDate(entry.sla_snapshot_after?.resolution_due_at)}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </CollapsibleContent>
                                    </div>
                                </div>
                            </Collapsible>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
