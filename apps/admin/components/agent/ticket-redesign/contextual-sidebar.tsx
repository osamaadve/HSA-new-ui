'use client'

/**
 * ContextualSidebar — Tasks 5.1, 5.2, 5.4, 6, 18.1, 18.2
 *
 * Smart sidebar with:
 * - Customer Summary (always visible)
 * - Contextual Actions (based on ticket state + permissions)
 * - Collapsible Ticket Details sections
 * - DualSLATimer, EscalationHistory, Transfers, Chat History
 *
 * Follows HSA Layer 2 Surface (bg-card shadow-card-soft).
 * Collapsible on mobile with overlay behavior triggered by parent.
 */

import { cn } from '@/lib/utils'
import {
    User,
    Mail,
    AlertCircle,
    Users,
    UserX,
    MessageSquare,
    CheckCircle2,
    UserPlus,
    Sparkles,
    Clock,
    X,
    Loader2,
    ChevronLeft,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DualSLATimer } from '@/components/sla'
import { CollapsibleSection } from '@/components/tickets/collapsible-section'
import { TicketDetailsSection } from '@/components/tickets/ticket-details-section'
import { EscalationHistory } from '@/components/tickets/escalation-history'
import { PendingTransfersPanel } from '@/components/agent/pending-transfers-panel'
import { MyTransferRequestsPanel } from '@/components/agent/my-transfer-requests-panel'
import { ChatHistoryTab } from '@/components/tickets/chat-history-tab'
import { SLAIndicatorBadge } from '@/components/tickets/sla-indicator-badge'
import { TicketDetail, TicketStatus, TeamPermissions } from './ticket-types'
import type { BusinessHoursConfig } from '@/lib/utils/business-hours-sla'

interface ContextualSidebarProps {
    ticket: TicketDetail
    teamPermissions: TeamPermissions
    isAssignedToMe: boolean
    hasPendingTransfer: boolean
    useTeamSLA: boolean
    businessHours: BusinessHoursConfig | null
    userRole?: string
    loadingAssignment: boolean
    collapsed: boolean
    onToggleCollapse: () => void
    onClaim: () => void
    onAssign: () => void
    onMarkSolved: () => void
    onEscalate: () => void
    onExtensionRequest: () => void
    onTransfer: () => void
    onClose: () => void
    onRefresh: () => void
    className?: string
}

export function ContextualSidebar({
    ticket,
    teamPermissions,
    isAssignedToMe,
    hasPendingTransfer,
    useTeamSLA,
    businessHours,
    userRole,
    loadingAssignment,
    collapsed,
    onToggleCollapse,
    onClaim,
    onAssign,
    onMarkSolved,
    onEscalate,
    onExtensionRequest,
    onTransfer,
    onClose,
    onRefresh,
    className,
}: ContextualSidebarProps) {
    const isReadOnly =
        ticket.status === 'closed' ||
        ticket.status === 'solved' ||
        ticket.status === 'resolved'

    const isManager =
        userRole === 'support_manager' || userRole === 'system_admin'

    const canClaim = !ticket.assignee && !isReadOnly
    const canSolve = ticket.status === 'in_progress' && isAssignedToMe
    const canTransfer = isAssignedToMe && !isReadOnly
    const canClose = !isReadOnly

    return (
        <aside
            className={cn(
                // Layer 2 Surface
                'bg-card shadow-card-soft rounded-2xl flex flex-col overflow-hidden',
                'transition-spring',
                'animate-slide-in-right',
                collapsed && 'hidden lg:flex',
                className
            )}
            aria-label="لوحة السياق"
        >
            {/* Sidebar header with collapse toggle */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
                <span className="text-sm font-semibold text-foreground">التفاصيل والإجراءات</span>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground transition-colors-smooth lg:hidden"
                    onClick={onToggleCollapse}
                    aria-label="إغلاق الشريط الجانبي"
                >
                    <X className="h-4 w-4" />
                </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <section
                    className="bg-muted/40 rounded-xl p-3 space-y-2.5"
                    aria-label="معلومات العميل"
                    data-testid="customer-summary"
                >
                    <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        العميل
                    </h2>

                    {/* AI Failure warning */}
                    {ticket.metadata?.ai_failure && (
                        <div className="flex items-start gap-2 px-2 py-1.5 rounded-lg bg-warning/10 border border-warning/20 text-warning text-xs">
                            <span className="shrink-0 mt-0.5">⚠️</span>
                            <span>فشل المساعد الذكي في معالجة الرسالة</span>
                        </div>
                    )}

                    <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage
                                src={ticket.requester?.avatar_url ?? undefined}
                                alt={ticket.requester?.full_name ?? ''}
                            />
                            <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                {ticket.requester?.full_name?.charAt(0) ?? '؟'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                            <p className="font-medium text-sm text-foreground truncate">
                                {ticket.requester?.full_name ?? 'مستخدم مجهول'}
                            </p>
                            {ticket.requester?.email ? (
                                <a
                                    href={`mailto:${ticket.requester.email}`}
                                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors-smooth truncate"
                                >
                                    <Mail className="h-3 w-3 shrink-0" />
                                    {ticket.requester.email}
                                </a>
                            ) : (
                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Mail className="h-3 w-3 shrink-0" />
                                    لا يوجد بريد إلكتروني
                                </span>
                            )}
                            {/* WhatsApp contact ID from metadata */}
                            {ticket.metadata?.whatsapp_contact_id && (
                                <p className="text-xs text-muted-foreground mt-0.5 truncate font-mono">
                                    WA: {String(ticket.metadata.whatsapp_contact_id).slice(0,12)}…
                                </p>
                            )}
                        </div>
                    </div>
                </section>

                {/* ── Contextual Actions ───────────────────────── */}
                <ContextualActions
                    ticket={ticket}
                    isManager={isManager}
                    isAssignedToMe={isAssignedToMe}
                    hasPendingTransfer={hasPendingTransfer}
                    canClaim={canClaim}
                    canSolve={canSolve}
                    canTransfer={canTransfer}
                    canClose={canClose}
                    isReadOnly={isReadOnly}
                    loadingAssignment={loadingAssignment}
                    teamPermissions={teamPermissions}
                    onClaim={onClaim}
                    onAssign={onAssign}
                    onMarkSolved={onMarkSolved}
                    onEscalate={onEscalate}
                    onExtensionRequest={onExtensionRequest}
                    onTransfer={onTransfer}
                    onClose={onClose}
                />

                {/* ── Dual SLA Timer ───────────────────────────── */}
                {(ticket.sla_deadline || ticket.response_due_at || ticket.resolution_due_at) && (
                    <DualSLATimer
                        ticketId={ticket.id}
                        ticketSubject={ticket.subject}
                        ticketStatus={ticket.status}
                        responseDueAt={ticket.response_due_at || ticket.sla_deadline}
                        resolutionDueAt={ticket.resolution_due_at || ticket.sla_deadline}
                        firstResponseAt={ticket.first_response_at}
                        resolvedAt={ticket.resolved_at}
                        createdAt={ticket.created_at}
                        showExtensionButton={
                            isAssignedToMe &&
                            ticket.status !== 'resolved' &&
                            ticket.status !== 'closed'
                        }
                        businessHours={businessHours}
                    />
                )}

                {/* ── Ticket Details (collapsible) ─────────────── */}
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <TicketDetailsSection ticket={ticket as any} />

                {/* ── Escalation History ───────────────────────── */}
                <CollapsibleSection
                    title="سجل التصعيد"
                    icon={<AlertCircle className="h-4 w-4" />}
                    defaultExpanded={false}
                >
                    <EscalationHistory ticketId={ticket.id} />
                </CollapsibleSection>

                {/* ── Pending Incoming Transfers ───────────────── */}
                <CollapsibleSection
                    title="التحويلات الواردة"
                    icon={<Users className="h-4 w-4" />}
                    defaultExpanded={false}
                >
                    <PendingTransfersPanel onTransferProcessed={onRefresh} />
                </CollapsibleSection>

                {/* ── My Transfer Requests ─────────────────────── */}
                <CollapsibleSection
                    title="طلبات التحويل الصادرة"
                    icon={<UserX className="h-4 w-4" />}
                    defaultExpanded={false}
                >
                    <MyTransferRequestsPanel
                        ticketId={ticket.id}
                        onRequestCancelled={onRefresh}
                    />
                </CollapsibleSection>

                {/* ── Chat History ─────────────────────────────── */}
                {ticket.chat_session_id && (
                    <CollapsibleSection
                        title="سجل المحادثة"
                        icon={<MessageSquare className="h-4 w-4" />}
                        defaultExpanded={false}
                    >
                        <ChatHistoryTab ticketId={ticket.id} />
                    </CollapsibleSection>
                )}
            </div>
        </aside>
    )
}

// ──────────────────────────────────────────────────────────
// Contextual Actions sub-component
// ──────────────────────────────────────────────────────────

interface ContextualActionsProps {
    ticket: TicketDetail
    isManager: boolean
    isAssignedToMe: boolean
    hasPendingTransfer: boolean
    canClaim: boolean
    canSolve: boolean
    canTransfer: boolean
    canClose: boolean
    isReadOnly: boolean
    loadingAssignment: boolean
    teamPermissions: TeamPermissions
    onClaim: () => void
    onAssign: () => void
    onMarkSolved: () => void
    onEscalate: () => void
    onExtensionRequest: () => void
    onTransfer: () => void
    onClose: () => void
}

function ContextualActions({
    ticket,
    isManager,
    isAssignedToMe,
    hasPendingTransfer,
    canClaim,
    canSolve,
    canTransfer,
    canClose,
    isReadOnly,
    loadingAssignment,
    onClaim,
    onAssign,
    onMarkSolved,
    onEscalate,
    onExtensionRequest,
    onTransfer,
    onClose,
}: ContextualActionsProps) {
    // No actions available if read-only and not manager
    const hasAnyAction =
        canClaim || (isManager) || canSolve || !isReadOnly

    if (!hasAnyAction) return null

    return (
        <section aria-label="الإجراءات السريعة">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 px-1">
                الإجراءات
            </h2>
            <div className="space-y-2">
                {/* Claim — only when unassigned */}
                {canClaim && (
                    <Button
                        id="btn-claim-ticket"
                        className="w-full justify-start gap-2 bg-success hover:bg-success/90 text-success-foreground transition-spring"
                        onClick={onClaim}
                        disabled={loadingAssignment}
                        aria-label="استلام التذكرة"
                    >
                        {loadingAssignment ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <CheckCircle2 className="h-4 w-4" />
                        )}
                        استلام التذكرة
                    </Button>
                )}

                {/* Assign — managers only */}
                {isManager && (
                    <Button
                        id="btn-assign-ticket"
                        variant="outline"
                        className="w-full justify-start gap-2 transition-spring"
                        onClick={onAssign}
                        aria-label="تعيين موظف"
                    >
                        <UserPlus className="h-4 w-4" />
                        تعيين موظف
                    </Button>
                )}

                {/* Mark Solved — only in_progress + assigned to me */}
                {canSolve && (
                    <Button
                        id="btn-mark-solved"
                        className="w-full justify-start gap-2 bg-primary hover:bg-primary/90 text-primary-foreground transition-spring"
                        onClick={onMarkSolved}
                        aria-label="وضع علامة محلولة"
                    >
                        <Sparkles className="h-4 w-4" />
                        وضع علامة محلولة
                    </Button>
                )}

                {/* Escalate — always available unless read-only */}
                {!isReadOnly && (
                    <Button
                        id="btn-escalate-ticket"
                        variant="outline"
                        className="w-full justify-start gap-2 transition-spring"
                        onClick={onEscalate}
                        aria-label="تصعيد التذكرة"
                    >
                        <AlertCircle className="h-4 w-4" />
                        تصعيد
                    </Button>
                )}

                {/* SLA Extension */}
                {!isReadOnly && (
                    <Button
                        id="btn-sla-extension"
                        variant="outline"
                        className="w-full justify-start gap-2 transition-spring"
                        onClick={onExtensionRequest}
                        aria-label="طلب تمديد SLA"
                    >
                        <Clock className="h-4 w-4" />
                        طلب تمديد SLA
                    </Button>
                )}

                {/* Transfer */}
                {!isReadOnly && (
                    <Button
                        id="btn-transfer-ticket"
                        variant="outline"
                        className="w-full justify-start gap-2 transition-spring"
                        onClick={onTransfer}
                        disabled={!canTransfer || hasPendingTransfer}
                        aria-label={hasPendingTransfer ? 'تحويل معلق' : 'تحويل التذكرة'}
                    >
                        <UserX className="h-4 w-4" />
                        {hasPendingTransfer ? 'تحويل معلق' : 'تحويل'}
                    </Button>
                )}

                {/* Close */}
                {canClose && (
                    <Button
                        id="btn-close-ticket"
                        variant="outline"
                        className="w-full justify-start gap-2 text-destructive hover:text-destructive border-destructive/30 hover:border-destructive/60 transition-spring"
                        onClick={onClose}
                        aria-label="إغلاق التذكرة"
                    >
                        <X className="h-4 w-4" />
                        إغلاق التذكرة
                    </Button>
                )}
            </div>
        </section>
    )
}
