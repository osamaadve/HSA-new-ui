"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { StatusHistoryTimeline } from "@/components/tickets/status-history-timeline"
import { TransferHistory } from "@/components/manager/transfer-history"
import { MotionDiv, AnimatePresence } from "@/components/lazy"
import {
    X, Users, User, Tag, Calendar, MessageSquare, Bot,
    AlertTriangle, CheckCircle2, Loader2, ChevronLeft, ExternalLink,
    Lock, Send, ArrowUpRight, Timer, History
} from "lucide-react"
import { format, formatDistanceToNow, isPast, differenceInHours } from "date-fns"
import { ar } from "date-fns/locale"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { useBusinessHours } from "@/hooks/use-business-hours"
import { calculateBusinessHoursSLA, BusinessHoursConfig } from "@/lib/utils/business-hours-sla"

// =====================================================
// Types
// =====================================================
interface Message {
    id: string
    content: string
    is_internal: boolean
    sender: {
        id: string
        name: string
        role: 'customer' | 'agent' | 'manager'
        avatar_url?: string
    }
    created_at: string
}

interface EscalationHistory {
    id: string
    from_team_name: string
    to_team_name: string
    reason: string
    escalated_by_name: string
    created_at: string
}

interface TicketDetail {
    id: string
    ticket_id?: string
    ticket_number: number | string
    subject: string
    description: string
    status: string
    ticket_status?: string
    source: string
    tags?: string[]

    // Priority
    priority_id?: string
    priority_name?: string
    priority_level?: number
    priority_color?: string
    priority?: {
        id: string
        name: string
        level: number
        color: string
    }

    // Requester
    requester_id?: string
    requester_name?: string
    requester_email?: string
    requester?: {
        id: string
        name: string
        email: string
    }

    // Assignee
    assignee_id?: string | null
    assignee_name?: string | null
    assignee_email?: string | null
    assignee?: {
        id: string
        name: string
        email?: string
    } | null

    // Team
    team_id?: string | null
    team_name?: string | null
    team?: {
        id: string
        name: string
    } | null

    // Category
    category_id?: string | null
    category_name?: string | null
    category?: {
        id: string
        name: string
    } | null

    // SLA
    sla_deadline?: string | null
    response_due_at?: string | null
    resolution_due_at?: string | null
    first_response_at?: string | null

    // Escalation
    is_escalated?: boolean
    escalation_reason?: string | null
    escalation_count?: number

    // Manager Review
    needs_manager_review?: boolean
    manager_review_reason?: string | null

    // NEW: Civil Services fields
    district_id?: string | null
    district_name?: string | null
    district?: {
        id: string
        code: string
        name_ar: string
        name_en?: string
    } | null
    service_catalog_id?: string | null
    service_name?: string | null
    service?: {
        id: string
        service_name_ar: string
        service_name_en?: string
    } | null

    // AI/Social platform linkage
    chat_session_id?: string | null
    metadata?: Record<string, unknown> | null

    // Lifecycle
    created_at: string
    updated_at: string
    resolved_at?: string | null
    closed_at?: string | null
}

interface TicketDetailModalProps {
    ticketId: string | null
    open: boolean
    onClose: () => void
    onUpdate?: () => void
}

// =====================================================
// Status Config
// =====================================================
const statusConfig: Record<string, { label: string; color: string }> = {
    open: { label: 'مفتوحة', color: 'bg-blue-500' },
    in_progress: { label: 'قيد المعالجة', color: 'bg-amber-500' },
    pending: { label: 'معلقة', color: 'bg-orange-500' },
    resolved: { label: 'محلولة', color: 'bg-emerald-500' },
    closed: { label: 'مغلقة', color: 'bg-slate-500' },
}

// =====================================================
// Helper Functions
// =====================================================
function getSlaStatus(
    deadline: string | null, 
    isCompleted: boolean = false,
    businessHours?: BusinessHoursConfig | null
): {
    status: string
    label: string
    color: string
    isOutsideHours?: boolean
} {
    if (!deadline) return { status: 'none', label: 'غير محدد', color: 'text-muted-foreground' }
    if (isCompleted) return { status: 'completed', label: 'مكتمل', color: 'text-emerald-500' }

    // Use business hours calculation if available
    if (businessHours) {
        const result = calculateBusinessHoursSLA(deadline, businessHours)
        const hoursRemaining = result.remainingBusinessMinutes / 60
        
        // If outside hours and time remaining, show paused
        if (result.isOutsideHours && hoursRemaining > 0) {
            return { status: 'paused', label: 'متوقف (خارج ساعات العمل)', color: 'text-blue-500', isOutsideHours: true }
        }
        
        if (hoursRemaining < 0) {
            return { status: 'breached', label: 'تجاوز', color: 'text-red-500' }
        }
        if (hoursRemaining <= 2) {
            return { status: 'critical', label: `${hoursRemaining.toFixed(0)}س عمل متبقية`, color: 'text-red-500' }
        }
        if (hoursRemaining <= 8) {
            return { status: 'warning', label: `${hoursRemaining.toFixed(0)}س عمل متبقية`, color: 'text-amber-500' }
        }
        return { status: 'ok', label: `${hoursRemaining.toFixed(0)}س عمل متبقية`, color: 'text-emerald-500' }
    }

    // Fallback to simple calculation
    const now = new Date()
    const deadlineDate = new Date(deadline)
    const hoursRemaining = differenceInHours(deadlineDate, now)

    if (isPast(deadlineDate)) {
        return { status: 'breached', label: 'تجاوز', color: 'text-red-500' }
    }
    if (hoursRemaining <= 2) {
        return { status: 'critical', label: `${hoursRemaining}س متبقية`, color: 'text-red-500' }
    }
    if (hoursRemaining <= 8) {
        return { status: 'warning', label: `${hoursRemaining}س متبقية`, color: 'text-amber-500' }
    }
    return { status: 'ok', label: `${hoursRemaining}س متبقية`, color: 'text-emerald-500' }
}

function getInitials(name: string): string {
    if (!name) return '?'
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
}

function formatDateTime(date: string | null | undefined): string {
    if (!date) return '-'
    return format(new Date(date), "yyyy/MM/dd HH:mm", { locale: ar })
}

// Calculate SLA usage percentage
// If task completed in 1 hour and deadline was 2 hours = 50% used
function getSlaPercentage(
    createdAt: string,
    deadline: string | null | undefined,
    completedAt: string | null | undefined
): { percentage: number; color: string; label: string } | null {
    if (!deadline) return null

    const created = new Date(createdAt)
    const due = new Date(deadline)
    const totalTime = due.getTime() - created.getTime() // Total allocated time in ms

    if (totalTime <= 0) return null

    // If completed, calculate actual time used
    if (completedAt) {
        const completed = new Date(completedAt)
        const usedTime = completed.getTime() - created.getTime()
        const percentage = Math.round((usedTime / totalTime) * 100)

        // Color based on percentage used
        let color = 'text-emerald-500 bg-emerald-500'
        if (percentage > 100) color = 'text-red-500 bg-red-500'
        else if (percentage > 80) color = 'text-amber-500 bg-amber-500'
        else if (percentage > 60) color = 'text-yellow-500 bg-yellow-500'

        return { percentage, color, label: `${percentage}% من الوقت المخصص` }
    }

    // If not completed, show time remaining as percentage
    const now = new Date()
    const usedTime = now.getTime() - created.getTime()
    const percentage = Math.round((usedTime / totalTime) * 100)

    let color = 'text-emerald-500 bg-emerald-500'
    if (percentage > 100) color = 'text-red-500 bg-red-500'
    else if (percentage > 80) color = 'text-amber-500 bg-amber-500'
    else if (percentage > 60) color = 'text-yellow-500 bg-yellow-500'

    return { percentage: Math.min(percentage, 100), color, label: `${percentage}% مستخدم` }
}

// Normalize ticket data from different API shapes
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeTicket(data: Record<string, any>): TicketDetail {
    return {
        id: data.id || data.ticket_id,
        ticket_number: data.ticket_number,
        subject: data.subject || data.title,
        description: data.description || '',
        status: data.status || data.ticket_status,
        source: data.source || 'web',
        tags: data.tags || [],
        chat_session_id: data.chat_session_id || null,
        metadata: data.metadata || null,

        // Priority
        priority_id: data.priority?.id || data.priority_id,
        priority_name: data.priority?.name || data.priority_name,
        priority_level: data.priority?.level || data.priority_level,
        priority_color: data.priority?.color || data.priority_color,

        // Requester
        requester_id: data.requester?.id || data.requester_id,
        requester_name: data.requester?.name || data.requester_name || 'عميل',
        requester_email: data.requester?.email || data.requester_email,

        // Assignee
        assignee_id: data.assignee?.id || data.assignee_id,
        assignee_name: data.assignee?.name || data.assignee_name,
        assignee_email: data.assignee?.email || data.assignee_email,

        // Team
        team_id: data.team?.id || data.team_id,
        team_name: data.team?.name || data.team_name,

        // Category
        category_id: data.category?.id || data.category_id,
        category_name: data.category?.name || data.category_name,

        // SLA
        sla_deadline: data.sla_deadline,
        response_due_at: data.response_due_at,
        resolution_due_at: data.resolution_due_at,
        first_response_at: data.first_response_at,

        // Escalation
        is_escalated: data.is_escalated || false,
        escalation_reason: data.escalation_reason,
        escalation_count: data.escalation_count || 0,

        // Manager Review
        needs_manager_review: data.needs_manager_review || false,
        manager_review_reason: data.manager_review_reason,

        // NEW: Civil Services fields
        district_id: data.district?.id || data.district_id,
        district_name: data.district?.name_ar || data.district_name,
        district: data.district,
        service_catalog_id: data.service?.id || data.service_catalog_id,
        service_name: data.service?.service_name_ar || data.service_name,
        service: data.service,

        // Dates
        created_at: data.created_at,
        updated_at: data.updated_at,
        resolved_at: data.resolved_at,
        closed_at: data.closed_at,
    }
}

// =====================================================
// Main Component
// =====================================================
export function TicketDetailModal({ ticketId, open, onClose, onUpdate }: TicketDetailModalProps) {
    const router = useRouter()
    const { toast } = useToast()
    const { businessHours } = useBusinessHours()
    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [loading, setLoading] = useState(false)
    const [messages, setMessages] = useState<Message[]>([])
    const [loadingMessages, setLoadingMessages] = useState(false)
    const [escalationHistory, setEscalationHistory] = useState<EscalationHistory[]>([])
    const [loadingEscalation, setLoadingEscalation] = useState(false)
    const [noteContent, setNoteContent] = useState('')
    const [sendingNote, setSendingNote] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)

    const fetchTicketDetail = useCallback(async () => {
        if (!ticketId) return

        try {
            setLoading(true)
            const response = await fetch(`/api/manager/tickets/${ticketId}`)

            if (!response.ok) throw new Error("فشل جلب تفاصيل التذكرة")

            const result = await response.json()

            if (result.success && result.data) {
                setTicket(normalizeTicket(result.data))
            } else if (result.data) {
                setTicket(normalizeTicket(result.data))
            } else {
                throw new Error(result.error || "فشل جلب تفاصيل التذكرة")
            }
        } catch (error) {
            console.error("Error fetching ticket:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تحميل التذكرة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [ticketId, toast])

    const fetchMessages = useCallback(async () => {
        if (!ticketId) return

        try {
            setLoadingMessages(true)
            const response = await fetch(`/api/manager/conversations/${ticketId}`)

            if (!response.ok) {
                console.log("Failed to fetch messages")
                return
            }

            const result = await response.json()
            setMessages(result.messages || [])
        } catch (error) {
            console.error("Error fetching messages:", error)
        } finally {
            setLoadingMessages(false)
        }
    }, [ticketId])

    const fetchEscalationHistory = useCallback(async () => {
        if (!ticketId) return

        try {
            setLoadingEscalation(true)
            // Use manager API for escalation history
            const response = await fetch(`/api/manager/tickets/${ticketId}/escalation-history`)

            if (!response.ok) {
                console.log("Failed to fetch escalation history")
                return
            }

            const result = await response.json()
            setEscalationHistory(result.history || [])
        } catch (error) {
            console.error("Error fetching escalation history:", error)
        } finally {
            setLoadingEscalation(false)
        }
    }, [ticketId])

    const sendInternalNote = async () => {
        if (!noteContent.trim() || !ticketId) return

        setSendingNote(true)
        try {
            const newNote: Message = {
                id: `note-${Date.now()}`,
                content: noteContent,
                is_internal: true,
                sender: {
                    id: 'manager',
                    name: 'المدير',
                    role: 'manager',
                },
                created_at: new Date().toISOString()
            }
            setMessages(prev => [...prev, newNote])
            setNoteContent('')

            try {
                await fetch(`/api/manager/conversations/${ticketId}/note`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content: noteContent })
                })
            } catch {
                // API might not be implemented
            }
        } finally {
            setSendingNote(false)
        }
    }

    useEffect(() => {
        if (open && ticketId) {
            fetchTicketDetail()
            fetchMessages()
            fetchEscalationHistory()
        }
    }, [open, ticketId, fetchTicketDetail, fetchMessages, fetchEscalationHistory])

    useEffect(() => {
        if (open && messages.length > 0) {
            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
            }, 100)
        }
    }, [messages, open])

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && open) onClose()
        }
        document.addEventListener('keydown', handleEscape)
        return () => document.removeEventListener('keydown', handleEscape)
    }, [open, onClose])

    const responseSla = getSlaStatus(ticket?.response_due_at ?? null, !!ticket?.first_response_at, businessHours)
    const resolutionSla = getSlaStatus(ticket?.resolution_due_at ?? null, !!ticket?.resolved_at, businessHours)

    const goToConversations = () => {
        if (ticketId) {
            router.push('/manager-conversations')
            onClose()
        }
    }

    return (
        <AnimatePresence>
            {open && (
                <>
                    {/* Backdrop */}
                    <MotionDiv
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/50 z-40"
                        onClick={onClose}
                    />

                    {/* Slide-over Panel */}
                    <MotionDiv
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                        className="fixed left-0 top-0 h-full w-full max-w-2xl bg-background border-r shadow-2xl z-50 flex flex-col"
                    >
                        {loading ? (
                            <TicketDetailSkeleton />
                        ) : ticket ? (
                            <>
                                {/* Header */}
                                <div className="flex items-start justify-between p-4 border-b bg-muted/30">
                                    <div className="flex items-center gap-3">
                                        <Button variant="ghost" size="icon" onClick={onClose}>
                                            <ChevronLeft className="h-5 w-5" />
                                        </Button>
                                        <div>
                                            <div className="flex items-center gap-2 mb-1">
                                                <h2 className="text-lg font-bold">
                                                    #{ticket.ticket_number}
                                                </h2>
                                                <Badge className={cn(
                                                    statusConfig[ticket.status]?.color || 'bg-gray-500',
                                                    'text-white text-xs'
                                                )}>
                                                    {statusConfig[ticket.status]?.label || ticket.status}
                                                </Badge>
                                                {ticket.source && ticket.source !== 'web' && (
                                                    <Badge variant="outline" className="text-xs capitalize">
                                                        {ticket.source}
                                                    </Badge>
                                                )}
                                                {ticket.is_escalated && (
                                                    <Badge variant="destructive" className="gap-1 text-xs">
                                                        <AlertTriangle className="h-3 w-3" />
                                                        مصعّدة
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-sm text-muted-foreground line-clamp-1">
                                                {ticket.subject}
                                            </p>
                                        </div>
                                    </div>
                                    <Button variant="ghost" size="icon" onClick={onClose}>
                                        <X className="h-5 w-5" />
                                    </Button>
                                </div>

                                {/* Content */}
                                <ScrollArea className="flex-1">
                                    <div className="p-4 space-y-5">

                                        {/* Escalation Alert */}
                                        {ticket.is_escalated && (
                                            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30">
                                                <div className="flex items-start gap-2">
                                                    <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                                                    <div>
                                                        <h4 className="font-medium text-red-600 dark:text-red-400 text-sm">
                                                            تذكرة مصعّدة ({ticket.escalation_count || 1} مرة)
                                                        </h4>
                                                        {ticket.escalation_reason && (
                                                            <p className="text-xs text-muted-foreground mt-1">
                                                                {ticket.escalation_reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Parties Section - Requester & Assignee */}
                                        <div className="grid grid-cols-2 gap-4">
                                            {/* Requester */}
                                            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <User className="h-4 w-4 text-blue-600" />
                                                    <span className="text-xs font-medium text-blue-600">مقدم الطلب</span>
                                                </div>
                                                <p className="font-semibold text-sm">
                                                    {ticket.requester_name && ticket.requester_name !== ticket.requester_email
                                                        ? ticket.requester_name
                                                        : ticket.requester_email || 'غير معروف'}
                                                </p>
                                                {ticket.requester_name && ticket.requester_email && ticket.requester_name !== ticket.requester_email && (
                                                    <p className="text-xs text-muted-foreground mt-1">{ticket.requester_email}</p>
                                                )}
                                            </div>

                                            {/* Assignee */}
                                            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Users className="h-4 w-4 text-emerald-600" />
                                                    <span className="text-xs font-medium text-emerald-600">المكلف</span>
                                                </div>
                                                {ticket.assignee_id ? (
                                                    <>
                                                        <p className="font-semibold text-sm">
                                                            {ticket.assignee_name && ticket.assignee_name !== ticket.assignee_email
                                                                ? ticket.assignee_name
                                                                : ticket.assignee_email || 'غير معروف'}
                                                        </p>
                                                        {ticket.assignee_name && ticket.assignee_email && ticket.assignee_name !== ticket.assignee_email && (
                                                            <p className="text-xs text-muted-foreground mt-1">{ticket.assignee_email}</p>
                                                        )}
                                                        {ticket.team_name && (
                                                            <p className="text-xs text-emerald-600 mt-1">فريق: {ticket.team_name}</p>
                                                        )}
                                                    </>
                                                ) : (
                                                    <p className="text-sm text-muted-foreground">غير معين</p>
                                                )}
                                            </div>
                                        </div>

                                        {/* SLA Times Section */}
                                        <div className="p-3 rounded-lg bg-muted/50 border">
                                            <div className="flex items-center gap-2 mb-3">
                                                <Timer className="h-4 w-4 text-primary" />
                                                <span className="font-semibold text-sm">أوقات SLA</span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4 text-sm">
                                                {/* Response Time */}
                                                <div>
                                                    <p className="text-xs text-muted-foreground mb-1">وقت الاستجابة</p>
                                                    <div className="flex items-center gap-2">
                                                        {ticket.first_response_at ? (
                                                            <>
                                                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                                                <span className="text-emerald-600 font-medium">تم</span>
                                                            </>
                                                        ) : (
                                                            <span className={cn("font-medium", responseSla.color)}>
                                                                {responseSla.label}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {/* Response Percentage Bar */}
                                                    {(() => {
                                                        const pct = getSlaPercentage(ticket.created_at, ticket.response_due_at, ticket.first_response_at)
                                                        if (!pct) return null
                                                        return (
                                                            <div className="mt-2">
                                                                <div className="flex items-center justify-between text-xs mb-1">
                                                                    <span className={pct.color.split(' ')[0]}>{pct.label}</span>
                                                                </div>
                                                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                                    <div
                                                                        className={cn("h-full rounded-full transition-all", pct.color.split(' ')[1])}
                                                                        style={{ width: `${Math.min(pct.percentage, 100)}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        )
                                                    })()}
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        الموعد: {formatDateTime(ticket.response_due_at)}
                                                    </p>
                                                    {ticket.first_response_at && (
                                                        <p className="text-xs text-emerald-600 mt-0.5">
                                                            تم في: {formatDateTime(ticket.first_response_at)}
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Resolution Time */}
                                                <div>
                                                    <p className="text-xs text-muted-foreground mb-1">وقت الحل</p>
                                                    <div className="flex items-center gap-2">
                                                        {ticket.resolved_at ? (
                                                            <>
                                                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                                                <span className="text-emerald-600 font-medium">تم</span>
                                                            </>
                                                        ) : (
                                                            <span className={cn("font-medium", resolutionSla.color)}>
                                                                {resolutionSla.label}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {/* Resolution Percentage Bar */}
                                                    {(() => {
                                                        const pct = getSlaPercentage(ticket.created_at, ticket.resolution_due_at, ticket.resolved_at)
                                                        if (!pct) return null
                                                        return (
                                                            <div className="mt-2">
                                                                <div className="flex items-center justify-between text-xs mb-1">
                                                                    <span className={pct.color.split(' ')[0]}>{pct.label}</span>
                                                                </div>
                                                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                                    <div
                                                                        className={cn("h-full rounded-full transition-all", pct.color.split(' ')[1])}
                                                                        style={{ width: `${Math.min(pct.percentage, 100)}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        )
                                                    })()}
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        الموعد: {formatDateTime(ticket.resolution_due_at)}
                                                    </p>
                                                    {ticket.resolved_at && (
                                                        <p className="text-xs text-emerald-600 mt-0.5">
                                                            تم في: {formatDateTime(ticket.resolved_at)}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Other Details */}
                                        <div className="grid grid-cols-2 gap-3 text-sm">
                                            <div className="flex items-center gap-2">
                                                <Tag className="h-4 w-4 text-muted-foreground" />
                                                <span className="text-muted-foreground">الأولوية:</span>
                                                <Badge
                                                    variant="outline"
                                                    className="text-xs"
                                                    style={ticket.priority_color ? {
                                                        backgroundColor: ticket.priority_color,
                                                        color: 'white',
                                                        border: 'none'
                                                    } : undefined}
                                                >
                                                    {ticket.priority_name || 'غير محدد'}
                                                </Badge>
                                            </div>
                                            {ticket.category_name && (
                                                <div className="flex items-center gap-2">
                                                    <Tag className="h-4 w-4 text-muted-foreground" />
                                                    <span className="text-muted-foreground">الفئة:</span>
                                                    <span className="font-medium">{ticket.category_name}</span>
                                                </div>
                                            )}
                                            {/* NEW: District display */}
                                            {(ticket.district_name || ticket.district?.name_ar) && (
                                                <div className="flex items-center gap-2">
                                                    <Tag className="h-4 w-4 text-blue-500" />
                                                    <span className="text-muted-foreground">المنطقة:</span>
                                                    <Badge variant="outline" className="bg-blue-50 dark:bg-blue-900/20 border-blue-300">
                                                        {ticket.district?.name_ar || ticket.district_name}
                                                    </Badge>
                                                </div>
                                            )}
                                            {/* NEW: Service display */}
                                            {(ticket.service_name || ticket.service?.service_name_ar) && (
                                                <div className="flex items-center gap-2">
                                                    <Tag className="h-4 w-4 text-emerald-500" />
                                                    <span className="text-muted-foreground">الخدمة:</span>
                                                    <Badge variant="outline" className="bg-emerald-50 dark:bg-emerald-900/20 border-emerald-300">
                                                        {ticket.service?.service_name_ar || ticket.service_name}
                                                    </Badge>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                                <span className="text-muted-foreground">الإنشاء:</span>
                                                <span className="font-medium">{formatDateTime(ticket.created_at)}</span>
                                            </div>
                                        </div>

                                        {/* Description */}
                                        {ticket.description && (
                                            <>
                                                <Separator />
                                                <div>
                                                    <h3 className="font-semibold text-sm mb-2">الوصف</h3>
                                                    <p className="text-sm text-muted-foreground whitespace-pre-wrap bg-muted/30 p-3 rounded-lg">
                                                        {ticket.description}
                                                    </p>
                                                </div>
                                            </>
                                        )}

                                        {/* Linked AI Conversation */}
                                        {ticket.chat_session_id && (
                                            <>
                                                <Separator />
                                                <div className="p-3 rounded-lg bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800">
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-2">
                                                            <Bot className="h-4 w-4 text-violet-600" />
                                                            <span className="text-sm font-medium text-violet-700 dark:text-violet-300">
                                                                محادثة مرتبطة مع المساعد الذكي
                                                            </span>
                                                        </div>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="text-xs gap-1 text-violet-600"
                                                            onClick={() => {
                                                                router.push(`/manager-ai-conversations?session=${ticket.chat_session_id}`)
                                                                onClose()
                                                            }}
                                                        >
                                                            <ExternalLink className="h-3 w-3" />
                                                            عرض المحادثة
                                                        </Button>
                                                    </div>
                                                    {ticket.source && !['web', 'chat', 'email', 'api', 'phone'].includes(ticket.source) && (
                                                        <p className="text-xs text-muted-foreground mt-1">
                                                            تم إنشاء هذه التذكرة من محادثة عبر {ticket.source === 'whatsapp' ? 'واتساب' : ticket.source === 'messenger' ? 'ماسنجر' : ticket.source === 'instagram' ? 'انستغرام' : ticket.source === 'telegram' ? 'تليجرام' : ticket.source === 'tiktok' ? 'تيك توك' : ticket.source}
                                                        </p>
                                                    )}
                                                </div>
                                            </>
                                        )}

                                        {/* Escalation History */}
                                        {(ticket.is_escalated || escalationHistory.length > 0) && (
                                            <>
                                                <Separator />
                                                <div>
                                                    <div className="flex items-center gap-2 mb-3">
                                                        <History className="h-4 w-4 text-orange-500" />
                                                        <h3 className="font-semibold text-sm">سجل التصعيدات</h3>
                                                        <Badge variant="outline" className="text-xs">
                                                            {escalationHistory.length}
                                                        </Badge>
                                                    </div>

                                                    {loadingEscalation ? (
                                                        <div className="flex items-center justify-center py-4">
                                                            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                                                        </div>
                                                    ) : escalationHistory.length === 0 ? (
                                                        <p className="text-sm text-muted-foreground text-center py-4 bg-muted/30 rounded-lg">
                                                            لا يوجد سجل تصعيد
                                                        </p>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            {escalationHistory.map((item, index) => (
                                                                <div
                                                                    key={item.id || index}
                                                                    className="p-3 rounded-lg bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800"
                                                                >
                                                                    <div className="flex items-center gap-2 text-sm">
                                                                        <ArrowUpRight className="h-4 w-4 text-orange-600" />
                                                                        <span className="text-muted-foreground">من</span>
                                                                        <span className="font-medium">{item.from_team_name}</span>
                                                                        <span className="text-muted-foreground">→</span>
                                                                        <span className="font-medium">{item.to_team_name}</span>
                                                                    </div>
                                                                    {item.reason && (
                                                                        <p className="text-xs text-muted-foreground mt-1 mr-6">
                                                                            السبب: {item.reason}
                                                                        </p>
                                                                    )}
                                                                    <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground mr-6">
                                                                        <span>بواسطة: {item.escalated_by_name}</span>
                                                                        <span>•</span>
                                                                        <span>{formatDateTime(item.created_at)}</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </>
                                        )}

                                        {/* Transfer History */}
                                        <Separator />
                                        <TransferHistory ticketId={ticket.id} />


                                        <Separator />

                                        {/* Status History Timeline */}
                                        <div>
                                            <div className="flex items-center gap-2 mb-3">
                                                <History className="h-4 w-4 text-primary" />
                                                <h3 className="font-semibold text-sm">سجل حالة التذكرة</h3>
                                            </div>
                                            <StatusHistoryTimeline ticketId={ticket.id} />
                                        </div>

                                        <Separator />

                                        {/* Messages Section */}
                                        <div>
                                            <div className="flex items-center justify-between mb-3">
                                                <h3 className="font-semibold text-sm flex items-center gap-2">
                                                    <MessageSquare className="h-4 w-4" />
                                                    المحادثة ({messages.length})
                                                </h3>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-xs gap-1"
                                                    onClick={goToConversations}
                                                >
                                                    <ExternalLink className="h-3 w-3" />
                                                    عرض الكل
                                                </Button>
                                            </div>

                                            {/* Messages List */}
                                            <div className="bg-muted/30 rounded-lg p-3 max-h-[250px] overflow-y-auto">
                                                {loadingMessages ? (
                                                    <div className="flex items-center justify-center py-6">
                                                        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                                                    </div>
                                                ) : messages.length === 0 ? (
                                                    <p className="text-sm text-muted-foreground text-center py-6">
                                                        لا توجد رسائل بعد
                                                    </p>
                                                ) : (
                                                    <div className="space-y-3">
                                                        {messages.map((message) => (
                                                            <div
                                                                key={message.id}
                                                                className={cn(
                                                                    'flex gap-2',
                                                                    message.sender.role === 'customer' ? 'flex-row' : 'flex-row-reverse'
                                                                )}
                                                            >
                                                                <Avatar className="h-7 w-7 shrink-0">
                                                                    <AvatarImage src={message.sender.avatar_url} />
                                                                    <AvatarFallback className={cn(
                                                                        'text-xs',
                                                                        message.sender.role === 'customer'
                                                                            ? 'bg-muted text-muted-foreground'
                                                                            : 'bg-primary/10 text-primary'
                                                                    )}>
                                                                        {getInitials(message.sender.name)}
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                                <div className={cn(
                                                                    'max-w-[75%]',
                                                                    message.sender.role !== 'customer' && 'text-left'
                                                                )}>
                                                                    <div className={cn(
                                                                        'rounded-xl p-2.5 text-sm',
                                                                        message.is_internal
                                                                            ? 'bg-amber-100 dark:bg-amber-900/30 border border-amber-300'
                                                                            : message.sender.role === 'customer'
                                                                                ? 'bg-white dark:bg-card shadow-sm'
                                                                                : 'bg-primary text-primary-foreground'
                                                                    )}>
                                                                        {message.is_internal && (
                                                                            <div className="flex items-center gap-1 mb-1 text-xs text-amber-700 dark:text-amber-400">
                                                                                <Lock className="h-3 w-3" />
                                                                                <span>ملاحظة داخلية</span>
                                                                            </div>
                                                                        )}
                                                                        <p className="whitespace-pre-wrap text-xs">{message.content}</p>
                                                                    </div>
                                                                    <div className="flex items-center gap-1.5 mt-1 text-[10px] text-muted-foreground px-1">
                                                                        <span>{message.sender.name}</span>
                                                                        <span>•</span>
                                                                        <span>
                                                                            {formatDistanceToNow(new Date(message.created_at), {
                                                                                addSuffix: true,
                                                                                locale: ar
                                                                            })}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                        <div ref={messagesEndRef} />
                                                    </div>
                                                )}
                                            </div>

                                            {/* Internal Note Input */}
                                            <div className="mt-3">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Lock className="h-3 w-3 text-amber-600" />
                                                    <span className="text-xs text-amber-600 font-medium">إضافة ملاحظة داخلية</span>
                                                </div>
                                                <div className="flex gap-2">
                                                    <Textarea
                                                        placeholder="اكتب ملاحظة داخلية للفريق..."
                                                        value={noteContent}
                                                        onChange={(e) => setNoteContent(e.target.value)}
                                                        className="min-h-[50px] text-sm resize-none"
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                                e.preventDefault()
                                                                sendInternalNote()
                                                            }
                                                        }}
                                                    />
                                                    <Button
                                                        size="icon"
                                                        onClick={sendInternalNote}
                                                        disabled={!noteContent.trim() || sendingNote}
                                                        className="h-[50px] w-[50px]"
                                                    >
                                                        {sendingNote ? (
                                                            <Loader2 className="h-4 w-4 animate-spin" />
                                                        ) : (
                                                            <Send className="h-4 w-4" />
                                                        )}
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </ScrollArea>

                                {/* Footer */}
                                <div className="p-3 border-t bg-muted/30">
                                    <Button
                                        className="w-full gap-2"
                                        onClick={goToConversations}
                                    >
                                        <MessageSquare className="h-4 w-4" />
                                        الانتقال للمحادثات
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="flex-1 flex items-center justify-center">
                                <p className="text-muted-foreground">التذكرة غير موجودة</p>
                            </div>
                        )}
                    </MotionDiv>
                </>
            )
            }
        </AnimatePresence >
    )
}

// =====================================================
// Skeleton
// =====================================================
function TicketDetailSkeleton() {
    return (
        <div className="flex flex-col h-full">
            <div className="p-4 border-b">
                <div className="flex items-center gap-3">
                    <Skeleton className="h-8 w-8" />
                    <div className="space-y-2 flex-1">
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-4 w-64" />
                    </div>
                </div>
            </div>
            <div className="flex-1 p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <Skeleton className="h-20" />
                    <Skeleton className="h-20" />
                </div>
                <Skeleton className="h-24" />
                <div className="grid grid-cols-2 gap-3">
                    {[...Array(4)].map((_, i) => (
                        <Skeleton key={i} className="h-6" />
                    ))}
                </div>
                <Skeleton className="h-20" />
                <Skeleton className="h-40" />
            </div>
        </div>
    )
}
