'use client'

/**
 * TicketContextBar — Task 3.1 (enhanced with new API fields)
 *
 * Horizontal information bar showing key ticket metadata:
 * • Source channel badge (WhatsApp, email, etc.)
 * • Status badge  •  Priority badge  •  Category  •  Team name
 * • SLA resolution time  •  Assignee  •  Tags  •  Escalation flag
 *
 * Layer 2 Surface: bg-card shadow-card-soft.
 * Wraps gracefully on smaller screens.
 */

import { cn } from '@/lib/utils'
import {
    Clock,
    Tag,
    Users,
    AlertTriangle,
    TrendingUp,
    Eye,
    MapPin,
    Briefcase,
    Hash,
} from 'lucide-react'
import {
    TicketDetail,
    getStatusLabel,
    getSourceLabel,
} from './ticket-types'

// ── Channel icons (SVG paths embedded for no extra dep) ────
const SOURCE_ICONS: Record<string, React.ReactNode> = {
    whatsapp: (
        <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden>
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
    ),
    telegram: (
        <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden>
            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
        </svg>
    ),
    instagram: (
        <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden>
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
    ),
    email: (
        <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden>
            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
        </svg>
    ),
}

function SourceBadge({ source }: { source: string | null | undefined }) {
    if (!source) return null
    const icon = SOURCE_ICONS[source]
    const label = getSourceLabel(source)

    // Color per channel
    const colors: Record<string, string> = {
        whatsapp: 'bg-[#25D366]/10 text-[#25D366] border-[#25D366]/20',
        telegram: 'bg-[#229ED9]/10 text-[#229ED9] border-[#229ED9]/20',
        instagram: 'bg-pink-500/10 text-pink-500 border-pink-500/20',
        messenger: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
        tiktok: 'bg-black/10 text-foreground border-border',
        email: 'bg-primary/10 text-primary border-primary/20',
        web: 'bg-accent/10 text-accent border-accent/20',
        chat: 'bg-secondary/10 text-secondary border-secondary/20',
    }
    const colorCls = colors[source] ?? 'bg-muted/60 text-muted-foreground border-border'

    return (
        <div
            className={cn(
                'flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border',
                colorCls
            )}
            title={`المصدر: ${label}`}
        >
            {icon}
            <span>{label}</span>
        </div>
    )
}

interface TicketContextBarProps {
    ticket: TicketDetail
    useTeamSLA?: boolean
    className?: string
}

export function TicketContextBar({ ticket, useTeamSLA = false, className }: TicketContextBarProps) {
    const statusClasses: Record<string, string> = {
        open: 'status-badge open',
        in_progress: 'status-badge in-progress',
        pending: 'status-badge pending',
        resolved: 'status-badge resolved',
        solved: 'status-badge resolved',
        closed: 'status-badge closed',
    }

    const hasTags = ticket.tags && ticket.tags.length > 0
    const teamName = ticket.team?.name

    return (
        <div
            className={cn(
                'bg-card shadow-card-soft rounded-xl px-4 py-2.5 shrink-0',
                'flex flex-wrap items-center gap-x-3 gap-y-2 text-sm',
                'animate-slide-down',
                className
            )}
            role="region"
            aria-label="بيانات التذكرة"
        >
            {/* ── Source channel badge ────────────────── */}
            {ticket.source && (
                <>
                    <SourceBadge source={ticket.source} />
                    <Separator />
                </>
            )}

            {/* ── Status ─────────────────────────────── */}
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

            {/* ── Priority ───────────────────────────── */}
            {ticket.priority && (
                <>
                    <div className="flex items-center gap-1.5" data-testid="ticket-priority">
                        <span className="text-muted-foreground text-xs">الأولوية</span>
                        <PriorityIndicator priority={ticket.priority} />
                    </div>
                    <Separator />
                </>
            )}

            {/* ── Category ───────────────────────────── */}
            {ticket.category && (
                <>
                    <div className="flex items-center gap-1.5" title={ticket.category.description}>
                        <Tag className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="tag-pill">{ticket.category.name}</span>
                    </div>
                    <Separator />
                </>
            )}

            {/* ── Team ───────────────────────────────── */}
            {teamName && (
                <>
                    <div className="flex items-center gap-1.5" title="الفريق المسؤول">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-xs text-foreground font-medium truncate max-w-[140px]">
                            {teamName}
                        </span>
                    </div>
                    <Separator />
                </>
            )}

            {/* ── SLA Resolution Time ─────────────────── */}
            {ticket.priority?.resolution_time_hours && (
                <>
                    <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-muted-foreground text-xs">وقت الحل</span>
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

            {/* ── District / Service ─────────────────── */}
            {ticket.district && (
                <>
                    <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-xs text-foreground">{ticket.district.name_ar}</span>
                    </div>
                    <Separator />
                </>
            )}
            {ticket.service && (
                <>
                    <div className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        <span className="text-xs text-foreground">{ticket.service.service_name_ar}</span>
                    </div>
                    <Separator />
                </>
            )}

            {/* ── Assignee / Unassigned ─────────────── */}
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

            {/* ── Escalation flag ───────────────────── */}
            {ticket.is_escalated && (
                <>
                    <Separator />
                    <div
                        className="flex items-center gap-1 text-xs text-destructive font-semibold"
                        title={ticket.escalation_reason ?? 'تم التصعيد'}
                    >
                        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                        مُصعَّد
                        {(ticket.escalation_count ?? 0) > 1 && (
                            <span className="text-xs opacity-80">
                                ({ticket.escalation_count}×)
                            </span>
                        )}
                    </div>
                </>
            )}

            {/* ── Manager review flag ───────────────── */}
            {ticket.needs_manager_review && (
                <>
                    <Separator />
                    <div
                        className="flex items-center gap-1 text-xs text-warning font-semibold"
                        title={ticket.manager_review_reason ?? 'يحتاج مراجعة المدير'}
                    >
                        <Eye className="h-3.5 w-3.5" aria-hidden />
                        مراجعة مدير
                    </div>
                </>
            )}

            {/* ── SLA breach indicator ──────────────── */}
            {ticket.is_breached && (
                <>
                    <Separator />
                    <div className="flex items-center gap-1 text-xs text-destructive font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                        تجاوز SLA
                    </div>
                </>
            )}

            {/* ── Tags ───────────────────────────────── */}
            {hasTags && (
                <>
                    <Separator />
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden />
                        {ticket.tags!.slice(0, 4).map((tag) => (
                            <span key={tag} className="tag-pill">
                                {tag}
                            </span>
                        ))}
                        {ticket.tags!.length > 4 && (
                            <span className="text-xs text-muted-foreground">
                                +{ticket.tags!.length - 4}
                            </span>
                        )}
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
