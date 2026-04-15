'use client'

/**
 * TicketHeader — Task 2.1, 2.3, 7.1, 8.1
 *
 * Consolidated ticket header: back button, ticket identity, SLA countdown,
 * integrated status manager, and primary action buttons.
 * Follows HSA Layer 1 (Canvas) — bg-background, no shadow.
 * Full RTL/LTR support with logical CSS properties.
 */

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
    ArrowRight,
    RefreshCw,
    Loader2,
    Clock,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Zap,
    Bot,
    TrendingUp,
    Eye,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
    DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
    TicketDetail,
    TicketStatus,
    UrgencyLevel,
    StatusOption,
    TeamPermissions,
    getStatusLabel,
    computeUrgencyLevel,
    urgencyToColor,
    urgencyToBg,
    STATUS_TRANSITIONS,
} from './ticket-types'

// ──────────────────────────────────────────────────────────
// SLA Countdown display (compact, in-header)
// ──────────────────────────────────────────────────────────

interface SLACountdownInlineProps {
    deadline: string | null | undefined
    createdAt: string
    className?: string
}

export function SLACountdownInline({ deadline, createdAt, className }: SLACountdownInlineProps) {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(id)
    }, [])

    if (!deadline) return null

    const end = new Date(deadline).getTime()
    const remaining = end - now
    const urgency = computeUrgencyLevel(deadline, createdAt)
    const isBreached = remaining <= 0

    const format = (ms: number) => {
        const abs = Math.abs(ms)
        const h = Math.floor(abs / 3_600_000)
        const m = Math.floor((abs % 3_600_000) / 60_000)
        const s = Math.floor((abs % 60_000) / 1_000)
        if (h > 48) return `${Math.floor(h / 24)} يوم`
        if (h > 0) return `${h}س ${m}د`
        return `${m}:${String(s).padStart(2, '0')}`
    }

    return (
        <div
            data-testid="sla-countdown"
            className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors-smooth',
                urgencyToBg(urgency),
                urgencyToColor(urgency),
                className
            )}
            title={`موعد SLA: ${new Date(deadline).toLocaleString('ar-SA')}`}
        >
            {isBreached ? (
                <AlertTriangle className="h-3.5 w-3.5 animate-wiggle" />
            ) : urgency === 'critical' || urgency === 'high' ? (
                <Zap className="h-3.5 w-3.5" />
            ) : (
                <Clock className="h-3.5 w-3.5" />
            )}
            <span dir="ltr">
                {isBreached ? `+${format(remaining)}` : format(remaining)}
            </span>
            {isBreached && <span className="hidden sm:inline">متأخر</span>}
        </div>
    )
}

// ──────────────────────────────────────────────────────────
// Integrated Status Manager Dropdown
// ──────────────────────────────────────────────────────────

interface StatusManagerProps {
    ticket: TicketDetail
    teamPermissions: TeamPermissions
    isAssignedToMe: boolean
    onStatusSelect: (status: TicketStatus) => void
    isUpdating: boolean
    className?: string
}

function StatusManager({
    ticket,
    teamPermissions,
    isAssignedToMe,
    onStatusSelect,
    isUpdating,
    className,
}: StatusManagerProps) {
    const isReadOnly =
        ticket.status === 'closed' ||
        ticket.status === 'solved' ||
        ticket.status === 'resolved'

    const getAvailableTransitions = (status: TicketStatus): StatusOption[] => {
        const transitions = STATUS_TRANSITIONS[status] || []
        // Filter based on team permissions
        return transitions.filter((t) => {
            if (t.value === 'pending' && !teamPermissions.allow_agent_pending) return false
            if (t.value === 'closed' && !teamPermissions.allow_agent_close) return false
            return true
        })
    }

    const availableTransitions = getAvailableTransitions(ticket.status)

    const statusStyles: Record<TicketStatus, string> = {
        open: 'status-badge open',
        in_progress: 'status-badge in-progress',
        pending: 'status-badge pending',
        resolved: 'status-badge resolved',
        solved: 'status-badge resolved',
        closed: 'status-badge closed',
    }

    if (isReadOnly || !isAssignedToMe || availableTransitions.length === 0) {
        return (
            <span
                data-testid="ticket-status"
                className={cn(statusStyles[ticket.status], className)}
            >
                {getStatusLabel(ticket.status)}
                {isReadOnly && (
                    <span className="ms-1 text-xs opacity-60">(للقراءة فقط)</span>
                )}
            </span>
        )
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    data-testid="ticket-status"
                    disabled={isUpdating}
                    className={cn(
                        statusStyles[ticket.status],
                        'cursor-pointer flex items-center gap-1 transition-spring hover:opacity-80',
                        'focus-visible:outline-none focus-ring',
                        className
                    )}
                    aria-label={`تغيير حالة التذكرة، الحالية: ${getStatusLabel(ticket.status)}`}
                >
                    {isUpdating ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                        <>
                            {getStatusLabel(ticket.status)}
                            <ChevronDown className="h-3 w-3 ms-0.5" />
                        </>
                    )}
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="start"
                className="min-w-[160px] shadow-elevated animate-slide-down"
            >
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                    تغيير الحالة إلى
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {availableTransitions.map((opt) => (
                    <DropdownMenuItem
                        key={opt.value}
                        onClick={() => onStatusSelect(opt.value)}
                        className="cursor-pointer transition-colors-smooth"
                    >
                        {opt.label}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

// ──────────────────────────────────────────────────────────
// Main TicketHeader component
// ──────────────────────────────────────────────────────────

interface TicketHeaderProps {
    ticket: TicketDetail
    teamPermissions: TeamPermissions
    isAssignedToMe: boolean
    onStatusSelect: (status: TicketStatus) => void
    onRefresh: () => void
    isUpdatingStatus: boolean
    isRefreshing?: boolean
    useTeamSLA?: boolean
    className?: string
}

export function TicketHeader({
    ticket,
    teamPermissions,
    isAssignedToMe,
    onStatusSelect,
    onRefresh,
    isUpdatingStatus,
    isRefreshing = false,
    useTeamSLA = false,
    className,
}: TicketHeaderProps) {
    const router = useRouter()
    const urgency = computeUrgencyLevel(
        ticket.sla_deadline || ticket.resolution_due_at,
        ticket.created_at
    )

    return (
        <header
            className={cn(
                // Layer 1 Canvas — no shadow, no border
                'bg-background px-4 py-3 shrink-0',
                'flex flex-wrap items-center gap-3',
                'animate-slide-down',
                className
            )}
            role="banner"
            aria-label="رأس صفحة التذكرة"
        >
            {/* Back Button */}
            <Button
                variant="ghost"
                size="icon"
                onClick={() => router.back()}
                className="shrink-0 rtl:rotate-180 transition-spring"
                aria-label="رجوع"
                id="ticket-back-btn"
            >
                <ArrowRight className="h-5 w-5" />
            </Button>

            {/* Ticket Identity */}
            <div className="flex-1 min-w-0" data-testid="ticket-identity">
                <div className="flex flex-wrap items-center gap-2">
                    <h1
                        className="text-lg font-heading font-bold text-foreground truncate"
                        data-testid="ticket-subject"
                        title={ticket.subject}
                    >
                        {ticket.subject}
                    </h1>
                    <span className="text-sm text-muted-foreground font-mono shrink-0">
                        #{ticket.ticket_number}
                    </span>
                </div>

                {/* Meta row — status + SLA on mobile */}
                <div className="flex flex-wrap items-center gap-2 mt-1">
                    <StatusManager
                        ticket={ticket}
                        teamPermissions={teamPermissions}
                        isAssignedToMe={isAssignedToMe}
                        onStatusSelect={onStatusSelect}
                        isUpdating={isUpdatingStatus}
                    />

                    {/* SLA Countdown — prominent in header */}
                    {(ticket.sla_deadline || ticket.resolution_due_at) && (
                        <SLACountdownInline
                            deadline={ticket.sla_deadline || ticket.resolution_due_at}
                            createdAt={ticket.created_at}
                        />
                    )}

                    {/* Team SLA indicator */}
                    {useTeamSLA && (
                        <Badge
                            variant="outline"
                            className="text-xs bg-primary/5 border-primary/20 text-primary"
                        >
                            SLA الفريق
                        </Badge>
                    )}

                    {/* SLA breached warning */}
                    {ticket.is_breached && (
                        <span className="flex items-center gap-1 text-xs text-destructive font-medium">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            تم تجاوز SLA
                        </span>
                    )}

                    {/* Assignment info */}
                    {ticket.assignee ? (
                        <span
                            className="flex items-center gap-1 text-xs text-muted-foreground"
                            data-testid="assignment-info"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                            {ticket.assignee.full_name}
                        </span>
                    ) : null}

                    {/* Bot / anonymous requester indicator */}
                    {!ticket.requester?.full_name && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Bot className="h-3.5 w-3.5" />
                            مستخدم مجهول
                        </span>
                    )}

                    {/* Escalation badge */}
                    {ticket.is_escalated && (
                        <span
                            className="flex items-center gap-1 text-xs text-destructive font-semibold"
                            title={ticket.escalation_reason ?? 'تم التصعيد'}
                        >
                            <TrendingUp className="h-3.5 w-3.5" />
                            مُصعَّد
                        </span>
                    )}

                    {/* Manager review needed */}
                    {ticket.needs_manager_review && (
                        <span
                            className="flex items-center gap-1 text-xs text-warning font-semibold"
                            title={ticket.manager_review_reason ?? 'يحتاج مراجعة المدير'}
                        >
                            <Eye className="h-3.5 w-3.5" />
                            مراجعة مدير
                        </span>
                    )}
                </div>
            </div>

            {/* Refresh Button */}
            <Button
                variant="outline"
                size="sm"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="shrink-0 transition-spring"
                id="ticket-refresh-btn"
                aria-label="تحديث بيانات التذكرة"
            >
                <RefreshCw
                    className={cn('h-4 w-4 ms-1', isRefreshing && 'animate-spin')}
                />
                <span className="hidden sm:inline">تحديث</span>
            </Button>
        </header>
    )
}
