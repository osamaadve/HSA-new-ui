'use client'

/**
 * TicketContextBar — Task 3.1
 *
 * Horizontal information bar showing key ticket metadata: status badge,
 * priority badge, category, SLA resolution time. Uses HSA Layer 2 Surface.
 * Wraps gracefully on smaller screens.
 */

import { cn } from '@/lib/utils'
import { Clock, Tag, Users, AlertTriangle } from 'lucide-react'
import { TicketDetail, getStatusLabel } from './ticket-types'

interface TicketContextBarProps {
    ticket: TicketDetail
    useTeamSLA?: boolean
    className?: string
}

export function TicketContextBar({ ticket, useTeamSLA = false, className }: TicketContextBarProps) {
    // Status class mapping via design system
    const statusClasses: Record<string, string> = {
        open: 'status-badge open',
        in_progress: 'status-badge in-progress',
        pending: 'status-badge pending',
        resolved: 'status-badge resolved',
        solved: 'status-badge resolved',
        closed: 'status-badge closed',
    }

    return (
        <div
            // Layer 2 Surface — bg-card + shadow-card-soft
            className={cn(
                'bg-card shadow-card-soft rounded-xl px-4 py-2.5 shrink-0',
                'flex flex-wrap items-center gap-x-4 gap-y-2 text-sm',
                'animate-slide-down',
                className
            )}
            role="region"
            aria-label="بيانات التذكرة"
        >
            {/* Status */}
            <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground text-xs">الحالة</span>
                <span
                    className={statusClasses[ticket.status] ?? 'status-badge open'}
                    data-testid="ticket-status-bar"
                >
                    {getStatusLabel(ticket.status)}
                </span>
            </div>

            <Separator />

            {/* Priority */}
            {ticket.priority && (
                <>
                    <div className="flex items-center gap-1.5" data-testid="ticket-priority">
                        <span className="text-muted-foreground text-xs">الأولوية</span>
                        <PriorityIndicator priority={ticket.priority} />
                    </div>
                    <Separator />
                </>
            )}

            {/* Category */}
            {ticket.category && (
                <>
                    <div className="flex items-center gap-1.5">
                        <Tag className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="tag-pill">{ticket.category.name}</span>
                    </div>
                    <Separator />
                </>
            )}

            {/* SLA Resolution Time */}
            {ticket.priority?.resolution_time_hours && (
                <>
                    <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-muted-foreground text-xs">وقت الحل SLA</span>
                        <span className="font-medium text-xs">
                            {ticket.priority.resolution_time_hours} ساعة
                        </span>
                        {useTeamSLA && (
                            <span className="text-xs text-primary">(فريق)</span>
                        )}
                    </div>
                    <Separator />
                </>
            )}

            {/* Assignee */}
            {ticket.assignee ? (
                <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    <span className="text-muted-foreground text-xs">مُسند إلى</span>
                    <span className="font-medium text-xs text-foreground">
                        {ticket.assignee.full_name}
                    </span>
                </div>
            ) : (
                <div className="flex items-center gap-1.5 text-warning text-xs font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                    غير مُسند
                </div>
            )}

            {/* SLA breach indicator */}
            {ticket.is_breached && (
                <>
                    <Separator />
                    <div className="flex items-center gap-1 text-xs text-destructive font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        تجاوز SLA
                    </div>
                </>
            )}
        </div>
    )
}

// ──────────────────────────────────────────────────────────
// Priority indicator using design system colors
// ──────────────────────────────────────────────────────────

interface PriorityProps {
    priority: NonNullable<TicketDetail['priority']>
}

function PriorityIndicator({ priority }: PriorityProps) {
    // Map priority level to design system badge class
    const levelClass =
        priority.level >= 4
            ? 'priority-badge critical'
            : priority.level === 3
            ? 'priority-badge high'
            : priority.level === 2
            ? 'priority-badge medium'
            : 'priority-badge low'

    return (
        <span className={levelClass} data-testid="ticket-priority-badge">
            {priority.name}
        </span>
    )
}

// ──────────────────────────────────────────────────────────
// Visual separator
// ──────────────────────────────────────────────────────────
function Separator() {
    return (
        <span
            className="h-4 w-px bg-border/60 shrink-0"
            role="separator"
            aria-hidden
        />
    )
}
