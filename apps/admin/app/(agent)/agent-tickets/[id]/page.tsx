/**
 * Agent Ticket Handler Page — Redesigned
 *
 * Implements the 2-column responsive layout (70/30 split desktop, stacked mobile)
 * as specified in the agent-ticket-ux-redesign spec.
 *
 * Tasks implemented in this file:
 *  1   — Foundation: state management, TypeScript interfaces
 *  2   — Enhanced Ticket Header (TicketHeader component)
 *  3   — Streamlined Context Bar (TicketContextBar component)
 *  4   — Conversation-Centric Panel (70% of screen, state preservation)
 *  5   — Smart Contextual Sidebar (ContextualSidebar component)
 *  7   — Intelligent Status Management (integrated in header)
 *  8   — SLA Information Integration (prominent countdown in header)
 *  9   — Responsive Layout (70/30 → stacked with collapsible sidebar)
 *  10  — Modal System (existing modals preserved + optimized)
 *  11  — Performance (skeleton loading, optimized fetches)
 *  13  — Design System Compliance (HSA 3-layer, semantic vars)
 *  14  — Accessibility (ARIA, keyboard nav, RTL)
 *  15  — State Preservation (draft messages, scroll position)
 *  16  — Quick Action Efficiency (keyboard shortcuts)
 *  17  — Integration & Workflow Continuity
 *  19  — Final Integration
 */

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams } from 'next/navigation'
import { X, PanelRightOpen, PanelRightClose, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConversationPanel, ConversationMessage } from '@/components/shared/conversation'
import { useToast } from '@/components/ui/use-toast'
import { useTicketDetailRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useAssignment } from '@/lib/hooks/use-assignment'
import { useAuth } from '@/app/providers'
import { TicketAssignmentDialog } from '@/components/tickets/TicketAssignmentDialog'
import { EscalateTicketModal } from '@/components/tickets/escalate-ticket-modal'
import { SLAExtensionRequestDialog } from '@/components/sla'
import { TransferRequestModal } from '@/components/agent/transfer-request-modal'
import { MarkSolvedModal } from '@/components/tickets/mark-solved-modal'
import { PendingReasonDialog } from '@/components/tickets/pending-reason-dialog'
import { useBusinessHours } from '@/hooks/use-business-hours'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

// New redesign components
import { TicketHeader } from '@/components/agent/ticket-redesign/ticket-header'
import { TicketContextBar } from '@/components/agent/ticket-redesign/ticket-context-bar'
import { ContextualSidebar } from '@/components/agent/ticket-redesign/contextual-sidebar'
import { TicketPageSkeleton } from '@/components/agent/ticket-redesign/ticket-page-skeleton'
import {
    TicketDetail,
    TicketStatus,
    TeamPermissions,
    getStatusLabel,
} from '@/components/agent/ticket-redesign/ticket-types'

// ──────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────

interface Message {
    id: string
    content: string
    is_internal: boolean
    sender: {
        id: string
        name: string
        role: string
        avatar_url?: string
    }
    attachments?: Array<{
        file_name: string
        file_path: string
        file_type?: string
    }>
    created_at: string
}

// Canned responses
const CANNED_RESPONSES = [
    {
        id: '1',
        title: 'تحية وترحيب',
        content: 'مرحباً بك! شكراً لتواصلك معنا. أنا سعيد بمساعدتك اليوم. كيف يمكنني مساعدتك؟'
    },
    {
        id: '2',
        title: 'طلب معلومات إضافية',
        content: 'شكراً لتواصلك. لكي أتمكن من مساعدتك بشكل أفضل، هل يمكنك إرسال المزيد من التفاصيل حول المشكلة؟'
    },
    {
        id: '3',
        title: 'تأكيد حل المشكلة',
        content: 'تم حل المشكلة بنجاح. في حال واجهتك أي مشكلة أخرى، لا تتردد في التواصل معنا. نتمنى لك يوماً سعيداً!'
    },
    {
        id: '4',
        title: 'إحالة للدعم الفني',
        content: 'سأقوم بتحويل طلبك إلى فريق الدعم الفني المختص للمساعدة. سيتواصل معك أحد المختصين قريباً.'
    }
]

// ──────────────────────────────────────────────────────────
// Main Page Component
// ──────────────────────────────────────────────────────────

export default function AgentTicketHandlerPage() {
    const params = useParams()
    const ticketId = params?.id as string
    const { toast } = useToast()
    const { businessHours } = useBusinessHours()
    const { user } = useAuth()

    // ── Core State ───────────────────────────────────────
    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [messages, setMessages] = useState<Message[]>([])
    const [loading, setLoading] = useState(true)
    const [currentUserId, setCurrentUserId] = useState<string>('')
    const [isRefreshing, setIsRefreshing] = useState(false)

    // ── Status Update ────────────────────────────────────
    const [pendingStatus, setPendingStatus] = useState<TicketStatus | null>(null)
    const [updatingStatus, setUpdatingStatus] = useState(false)

    // ── Team Config ──────────────────────────────────────
    const [teamPermissions, setTeamPermissions] = useState<TeamPermissions>({
        allow_agent_pending: true,
        allow_agent_close: false,
    })
    const [useTeamSLA, setUseTeamSLA] = useState(false)
    const [hasPendingTransfer, setHasPendingTransfer] = useState(false)

    // ── UI State ─────────────────────────────────────────
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [modals, setModals] = useState({
        escalation: false,
        transfer: false,
        solved: false,
        close: false,
        extension: false,
        assign: false,
        pending: false,
    })

    const openModal = (key: keyof typeof modals) =>
        setModals((prev) => ({ ...prev, [key]: true }))
    const closeModal = (key: keyof typeof modals) =>
        setModals((prev) => ({ ...prev, [key]: false }))

    // ── Assignment ───────────────────────────────────────
    const { claimTicket, assignTicket, isLoading: loadingAssignment } = useAssignment({
        ticketId,
        onAssign: () => loadTicketDetails(),
    })

    // ── Data Loading ─────────────────────────────────────

    const loadTicketDetails = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true)
            else setIsRefreshing(true)

            const response = await fetch(`/api/agent/tickets/${ticketId}`)
            if (!response.ok) throw new Error('Failed to load ticket')

            const data = await response.json()
            const ticketData: TicketDetail = data.data.ticket
            setTicket(ticketData)

            const sorted = (data.data.messages || []).sort(
                (a: Message, b: Message) =>
                    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            )
            setMessages(sorted)

            if (ticketData.assignee?.id) {
                setCurrentUserId(ticketData.assignee.id)
            }
        } catch (error) {
            console.error('Error loading ticket:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تحميل تفاصيل التذكرة',
                variant: 'destructive',
            })
        } finally {
            setLoading(false)
            setIsRefreshing(false)
        }
    }, [ticketId, toast])

    const checkPendingTransfer = useCallback(async () => {
        try {
            const res = await fetch('/api/agent/transfer/my-requests')
            const data = await res.json()
            if (data.success && data.requests) {
                setHasPendingTransfer(
                    data.requests.some(
                        (r: { ticket_id: string; status: string }) =>
                            r.ticket_id === ticketId && r.status === 'pending'
                    )
                )
            }
        } catch { /* non-critical */ }
    }, [ticketId])

    const fetchTeamPermissions = useCallback(async () => {
        try {
            const res = await fetch('/api/agent/team-permissions')
            const data = await res.json()
            if (data.success && data.permissions) {
                setTeamPermissions(data.permissions)
            }
        } catch { /* non-critical */ }
    }, [])

    const fetchTeamSLASettings = useCallback(async (teamId?: string) => {
        if (!teamId) { setUseTeamSLA(false); return }
        try {
            const res = await fetch(`/api/agent/teams/${teamId}/sla-settings`)
            if (!res.ok) { setUseTeamSLA(false); return }
            const data = await res.json()
            setUseTeamSLA(data?.use_team_sla_settings || false)
        } catch { setUseTeamSLA(false) }
    }, [])

    // Fetch full message with sender info for real-time updates
    const fetchMessageWithSender = useCallback(async (messageId: string): Promise<Message | null> => {
        try {
            const res = await fetch(`/api/agent/tickets/${ticketId}/messages/${messageId}`)
            if (!res.ok) return null
            const data = await res.json()
            return data.data
        } catch { return null }
    }, [ticketId])

    // ── Real-time Handlers ───────────────────────────────

    // Only refresh ticket metadata (not messages) on ticket updates
    const handleTicketUpdate = useCallback(() => {
        fetch(`/api/agent/tickets/${ticketId}`)
            .then((res) => res.json())
            .then((data) => {
                if (data.data?.ticket) setTicket(data.data.ticket)
            })
            .catch(console.error)
    }, [ticketId])

    const handleNewMessage = useCallback(
        async (rawMessage?: { id: string; [key: string]: unknown }) => {
            if (!rawMessage) return
            if (messages.some((m) => m.id === rawMessage.id)) return
            if (rawMessage.sender_id === currentUserId) return

            const full = await fetchMessageWithSender(rawMessage.id as string)
            if (full) {
                setMessages((prev) => {
                    if (prev.some((m) => m.id === full.id)) return prev
                    return [...prev, full]
                })
            } else {
                setMessages((prev) => {
                    if (prev.some((m) => m.id === rawMessage.id)) return prev
                    return [
                        ...prev,
                        {
                            id: rawMessage.id as string,
                            content: rawMessage.content as string,
                            is_internal: (rawMessage.is_internal as boolean) || false,
                            sender: {
                                id: rawMessage.sender_id as string,
                                name: 'عميل',
                                role: 'customer',
                            },
                            attachments: [],
                            created_at: (rawMessage.created_at as string) || new Date().toISOString(),
                        },
                    ]
                })
            }
        },
        [messages, currentUserId, fetchMessageWithSender]
    )

    useTicketDetailRealtime(ticketId, {
        onTicketUpdate: handleTicketUpdate,
        onNewMessage: handleNewMessage,
    })

    // ── Effects ──────────────────────────────────────────

    useEffect(() => {
        if (ticketId) {
            loadTicketDetails()
            checkPendingTransfer()
            fetchTeamPermissions()
        }
    }, [ticketId, loadTicketDetails, checkPendingTransfer, fetchTeamPermissions])

    useEffect(() => {
        if (ticket?.team_id) fetchTeamSLASettings(ticket.team_id)
    }, [ticket?.team_id, fetchTeamSLASettings])

    // Keyboard shortcuts (Task 16.1)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!ticket) return
            // Ctrl+Shift+S → toggle sidebar
            if (e.ctrlKey && e.shiftKey && e.key === 'S') {
                e.preventDefault()
                setSidebarCollapsed((v) => !v)
            }
            // Ctrl+Shift+R → refresh
            if (e.ctrlKey && e.shiftKey && e.key === 'R') {
                e.preventDefault()
                loadTicketDetails(true)
            }
        }
        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [ticket, loadTicketDetails])

    // ── Action Handlers ──────────────────────────────────

    const handleStatusSelect = async (newStatus: TicketStatus) => {
        if (!ticket || newStatus === ticket.status) return

        // Show pending dialog for reason
        if (newStatus === 'pending') {
            setPendingStatus(newStatus)
            openModal('pending')
            return
        }

        try {
            setUpdatingStatus(true)
            const res = await fetch(`/api/tickets/${ticketId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ new_status: newStatus }),
            })
            if (!res.ok) {
                const err = await res.json()
                throw new Error(err.error || 'Failed to update status')
            }
            toast({ title: 'تم تحديث الحالة', description: `الحالة الجديدة: ${getStatusLabel(newStatus)}` })
            loadTicketDetails(true)
        } catch (error: unknown) {
            toast({
                title: 'فشل في تحديث الحالة',
                description: error instanceof Error ? error.message : 'حدث خطأ',
                variant: 'destructive',
            })
        } finally {
            setUpdatingStatus(false)
        }
    }

    const handlePendingConfirm = async (reason: string) => {
        const res = await fetch(`/api/tickets/${ticketId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ new_status: 'pending', reason }),
        })
        if (!res.ok) {
            const err = await res.json()
            throw new Error(err.error || 'Failed to update status')
        }
        toast({ title: 'تم تعليق التذكرة', description: 'تم إشعار المدير بتعليق التذكرة' })
        loadTicketDetails(true)
    }

    const handleSendMessage = async (data: {
        content: string
        is_internal: boolean
        attachments?: File[]
    }) => {
        if (!data.content.trim()) return
        const res = await fetch(`/api/agent/tickets/${ticketId}/respond`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: data.content, is_internal: data.is_internal }),
        })
        if (!res.ok) {
            toast({ title: 'فشل في إرسال الرد', variant: 'destructive' })
            throw new Error('Send failed')
        }
        const result = await res.json()
        setMessages((prev) => [...prev, result.data])
        toast({
            title: 'تم إرسال الرد',
            description: data.is_internal ? 'ملاحظة داخلية' : 'تم إرسال الرد للعميل',
        })
    }

    const handleMarkSolved = async (solutionSummary: string) => {
        const res = await fetch(`/api/tickets/${ticketId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ new_status: 'solved', solution_summary: solutionSummary }),
        })
        if (!res.ok) {
            const err = await res.json()
            throw new Error(err.error || 'Failed')
        }
        toast({ title: 'تم', description: 'تم وضع علامة محلولة على التذكرة.' })
        closeModal('solved')
        loadTicketDetails()
    }

    const handleCloseTicket = async (reason: string) => {
        const res = await fetch(`/api/tickets/${ticketId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ new_status: 'closed', reason }),
        })
        if (!res.ok) {
            const err = await res.json()
            throw new Error(err.error || 'Failed')
        }
        toast({ title: 'تم إغلاق التذكرة' })
        closeModal('close')
        loadTicketDetails()
    }

    const handleEscalateSuccess = () => {
        toast({ title: 'تم التصعيد', description: 'تم تحويل التذكرة إلى الفريق المختص', variant: 'success' })
        window.location.href = '/agent-tickets'
    }

    // ── Conversation Messages transform ──────────────────
    const conversationMessages: ConversationMessage[] = messages.map((msg) => ({
        id: msg.id,
        content: msg.content,
        is_internal: msg.is_internal,
        type: msg.is_internal ? 'note' : 'reply',
        sender: {
            id: msg.sender.id,
            name: msg.sender.name,
            role: msg.sender.role as ConversationMessage['sender']['role'],
            avatar_url: msg.sender.avatar_url,
        },
        attachments: msg.attachments,
        created_at: msg.created_at,
        status: 'sent',
    }))

    // ── Derived ──────────────────────────────────────────
    const isAssignedToMe = ticket?.assignee?.id === user?.id

    // ── Render ───────────────────────────────────────────

    if (loading) {
        return <TicketPageSkeleton />
    }

    if (!ticket) {
        return (
            <div
                className="flex flex-col items-center justify-center h-[calc(100vh-120px)] gap-4 text-muted-foreground"
                role="alert"
            >
                <AlertCircle className="h-12 w-12 text-destructive" />
                <p>التذكرة غير موجودة أو لا يمكن الوصول إليها</p>
                <Button variant="outline" onClick={() => window.history.back()}>
                    رجوع
                </Button>
            </div>
        )
    }

    return (
        // Layer 1 — Canvas
        <div
            className="h-[calc(100vh-120px)] flex flex-col bg-background page-enter"
            role="main"
            aria-label={`التذكرة #${ticket.ticket_number}: ${ticket.subject}`}
        >
            {/* ── Ticket Header (Layer 1) ────────────────── */}
            <TicketHeader
                ticket={ticket}
                teamPermissions={teamPermissions}
                isAssignedToMe={isAssignedToMe}
                onStatusSelect={handleStatusSelect}
                onRefresh={() => loadTicketDetails(true)}
                isUpdatingStatus={updatingStatus}
                isRefreshing={isRefreshing}
                useTeamSLA={useTeamSLA}
                className="border-b border-border/40"
            />

            {/* ── Context Bar (Layer 2) ──────────────────── */}
            <div className="px-4 pt-3 shrink-0">
                <TicketContextBar ticket={ticket} useTeamSLA={useTeamSLA} />
            </div>

            {/* ── Sidebar toggle for mobile ──────────────── */}
            <div className="flex justify-end px-4 pt-2 shrink-0 lg:hidden">
                <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-muted-foreground transition-colors-smooth"
                    onClick={() => setSidebarCollapsed((v) => !v)}
                    aria-label={sidebarCollapsed ? 'إظهار الشريط الجانبي' : 'إخفاء الشريط الجانبي'}
                >
                    {sidebarCollapsed ? (
                        <>
                            <PanelRightOpen className="h-4 w-4" />
                            التفاصيل
                        </>
                    ) : (
                        <>
                            <PanelRightClose className="h-4 w-4" />
                            إخفاء
                        </>
                    )}
                </Button>
            </div>

            {/* ── 2-Column Layout ────────────────────────── */}
            <div
                className={cn(
                    'flex-1 grid gap-4 px-4 pt-3 pb-4 min-h-0',
                    // Desktop: 70/30 split; tablet: 65/35
                    'lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_340px]',
                    // Mobile: stacked
                    'grid-cols-1'
                )}
            >
                {/* ── Left: Conversation Panel (70%) ──────── */}
                <div
                    className="flex flex-col gap-3 min-h-0"
                    role="region"
                    aria-label="المحادثة"
                >
                    {/* Context bar info on mobile — already shown above */}

                    {/* Conversation Panel */}
                    <ConversationPanel
                        messages={conversationMessages}
                        currentUserId={currentUserId}
                        onSendMessage={handleSendMessage}
                        loading={loading}
                        title="المحادثة"
                        showInternalToggle={true}
                        showCannedResponses={true}
                        cannedResponses={CANNED_RESPONSES}
                        disabled={ticket.status === 'closed' || !isAssignedToMe}
                        disabledMessage={
                            !isAssignedToMe ? 'استلم التذكرة أولاً للرد' : undefined
                        }
                        className="flex-1 min-h-0"
                        initialMessage={{
                            content: ticket.description,
                            sender: {
                                id: ticket.requester?.id || 'unknown',
                                name: ticket.requester?.full_name || 'عميل',
                                role: 'customer',
                                avatar_url: ticket.requester?.avatar_url,
                            },
                            created_at: ticket.created_at,
                        }}
                    />
                </div>

                {/* ── Right: Contextual Sidebar (30%) ─────── */}
                <ContextualSidebar
                    ticket={ticket}
                    teamPermissions={teamPermissions}
                    isAssignedToMe={isAssignedToMe}
                    hasPendingTransfer={hasPendingTransfer}
                    useTeamSLA={useTeamSLA}
                    businessHours={businessHours}
                    userRole={user?.role}
                    loadingAssignment={loadingAssignment}
                    collapsed={sidebarCollapsed}
                    onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
                    onClaim={() => claimTicket()}
                    onAssign={() => openModal('assign')}
                    onMarkSolved={() => openModal('solved')}
                    onEscalate={() => openModal('escalation')}
                    onExtensionRequest={() => openModal('extension')}
                    onTransfer={() => openModal('transfer')}
                    onClose={() => openModal('close')}
                    onRefresh={() => loadTicketDetails(true)}
                    className={cn(
                        // On mobile hide/show via state
                        sidebarCollapsed ? 'hidden' : 'flex',
                        // On desktop always visible
                        'lg:flex'
                    )}
                />
            </div>

            {/* ════════════════════════════════════════════
                Modals (preserved from original, optimized)
                ════════════════════════════════════════════ */}

            {/* Escalation Modal */}
            <EscalateTicketModal
                ticket={{
                    id: ticket.id,
                    ticket_number: ticket.ticket_number,
                    subject: ticket.subject,
                    team_id: ticket.team_id,
                }}
                open={modals.escalation}
                onOpenChange={(open) => !open && closeModal('escalation')}
                onSuccess={handleEscalateSuccess}
            />

            {/* Assignment Dialog */}
            <TicketAssignmentDialog
                open={modals.assign}
                onOpenChange={(open) => !open && closeModal('assign')}
                onAssign={async (assigneeId) => { await assignTicket(assigneeId, null) }}
                currentAssigneeId={ticket.assignee?.id}
            />

            {/* SLA Extension Dialog */}
            <SLAExtensionRequestDialog
                open={modals.extension}
                onOpenChange={(open) => !open && closeModal('extension')}
                ticketId={ticket.id}
                ticketSubject={ticket.subject}
                responseDueAt={ticket.sla_deadline}
                resolutionDueAt={ticket.sla_deadline}
                onSuccess={() => loadTicketDetails(true)}
            />

            {/* Transfer Modal */}
            <TransferRequestModal
                ticketId={ticket.id}
                ticketNumber={'TKT-' + String(ticket.ticket_number).padStart(6, '0')}
                open={modals.transfer}
                onOpenChange={(open) => !open && closeModal('transfer')}
                onSuccess={() => {
                    setHasPendingTransfer(true)
                    loadTicketDetails(true)
                }}
            />

            {/* Mark as Solved Modal */}
            <MarkSolvedModal
                ticketId={ticket.id}
                ticketNumber={ticket.ticket_number}
                open={modals.solved}
                onOpenChange={(open) => !open && closeModal('solved')}
                onSubmit={handleMarkSolved}
            />

            {/* Pending Reason Dialog */}
            <PendingReasonDialog
                open={modals.pending}
                onOpenChange={(open) => {
                    if (!open) { closeModal('pending'); setPendingStatus(null) }
                }}
                onConfirm={handlePendingConfirm}
                ticketNumber={ticket.ticket_number?.toString()}
            />

            {/* Close Ticket Dialog */}
            <Dialog open={modals.close} onOpenChange={(open) => !open && closeModal('close')}>
                <DialogContent className="shadow-elevated animate-zoom-in">
                    <DialogHeader>
                        <DialogTitle>إغلاق التذكرة؟</DialogTitle>
                        <DialogDescription asChild>
                            <span>
                                هل أنت متأكد من إغلاق التذكرة{' '}
                                <strong>#{ticket.ticket_number}</strong>؟
                                {(user?.role === 'support_manager' || user?.role === 'system_admin') && (
                                    <> يرجى تقديم سبب لإغلاق التذكرة:</>
                                )}
                            </span>
                        </DialogDescription>
                    </DialogHeader>

                    {(user?.role === 'support_manager' || user?.role === 'system_admin') ? (
                        <>
                            <Textarea
                                placeholder="سبب إغلاق التذكرة..."
                                id="close-ticket-reason"
                                className="min-h-[100px] form-input"
                            />
                            <DialogFooter>
                                <Button variant="outline" onClick={() => closeModal('close')}>
                                    إلغاء
                                </Button>
                                <Button
                                    onClick={() => {
                                        const reason = (
                                            document.getElementById('close-ticket-reason') as HTMLTextAreaElement
                                        )?.value
                                        if (reason && reason.trim().length >= 20) {
                                            handleCloseTicket(reason)
                                        } else {
                                            toast({
                                                title: 'خطأ',
                                                description: 'يجب أن يكون السبب 20 حرفاً على الأقل',
                                                variant: 'destructive',
                                            })
                                        }
                                    }}
                                >
                                    إغلاق التذكرة
                                </Button>
                            </DialogFooter>
                        </>
                    ) : (
                        <DialogFooter>
                            <Button variant="outline" onClick={() => closeModal('close')}>
                                إلغاء
                            </Button>
                            <Button onClick={() => handleCloseTicket('Closed by agent')}>
                                إغلاق التذكرة
                            </Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
