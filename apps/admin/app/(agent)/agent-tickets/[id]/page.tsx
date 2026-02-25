/**
 * Agent Ticket Handler Page
 * 
 * Full ticket management interface for agents with:
 * - Enhanced conversation UI
 * - Message thread (public + internal notes)
 * - Response composer with canned responses
 * - Status changer
 * - SLA timer
 * - Customer info sidebar
 * - Quick actions (escalate, transfer, close)
 */

'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { ArrowRight, AlertCircle, UserX, X, RefreshCw, Loader2, MessageSquare, Clock, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { ConversationPanel, ConversationMessage } from '@/components/shared/conversation'
import { useToast } from '@/components/ui/use-toast'
import { useTicketDetailRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useAssignment } from '@/lib/hooks/use-assignment'
import { useAuth } from '@/app/providers'
import { CheckCircle2, UserPlus } from 'lucide-react'
import { TicketAssignmentDialog } from '@/components/tickets/TicketAssignmentDialog'
import { ChatHistoryTab } from '@/components/tickets/chat-history-tab'
import { EscalateTicketModal } from '@/components/tickets/escalate-ticket-modal'
import { EscalationHistory } from '@/components/tickets/escalation-history'
import { SLAExtensionRequestDialog, DualSLATimer } from '@/components/sla'
import { TransferRequestModal } from '@/components/agent/transfer-request-modal'
import { PendingTransfersPanel } from '@/components/agent/pending-transfers-panel'
import { MyTransferRequestsPanel } from '@/components/agent/my-transfer-requests-panel'
import { MarkSolvedModal } from '@/components/tickets/mark-solved-modal'
import { PendingReasonDialog } from '@/components/tickets/pending-reason-dialog'
import { SLAIndicatorBadge } from '@/components/tickets/sla-indicator-badge'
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

interface TicketDetail {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'solved' | 'closed'
    priority: { id: string; name: string; color: string; level: number; resolution_time_hours?: number } | null
    category: { id: string; name: string } | null
    requester: { id: string; full_name: string; email: string; avatar_url?: string } | null
    assignee?: { id: string; full_name: string; email?: string } | null
    team_id?: string
    sla_deadline: string | null
    response_due_at?: string | null
    resolution_due_at?: string | null
    first_response_at?: string | null
    resolved_at?: string | null
    is_breached: boolean
    created_at: string
    updated_at: string
    chat_session_id?: string | null
}

// Sample canned responses for agents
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

export default function AgentTicketHandlerPage() {
    const router = useRouter()
    const params = useParams()
    const { toast } = useToast()
    const ticketId = params?.id as string
    const { businessHours } = useBusinessHours()

    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [messages, setMessages] = useState<Message[]>([])
    const [loading, setLoading] = useState(true)
    const [currentUserId, setCurrentUserId] = useState<string>('')

    const [selectedStatus, setSelectedStatus] = useState<string>('')
    const [updatingStatus, setUpdatingStatus] = useState(false)

    // Escalation modal state
    const [escalateDialogOpen, setEscalateDialogOpen] = useState(false)
    const [assignDialogOpen, setAssignDialogOpen] = useState(false)
    const [showChatHistory, setShowChatHistory] = useState(false)
    const [extensionDialogOpen, setExtensionDialogOpen] = useState(false)
    const [transferDialogOpen, setTransferDialogOpen] = useState(false)
    const [hasPendingTransfer, setHasPendingTransfer] = useState(false)
    const [showSolvedModal, setShowSolvedModal] = useState(false)
    const [showCloseDialog, setShowCloseDialog] = useState(false)
    const [showPendingDialog, setShowPendingDialog] = useState(false)
    const [teamPermissions, setTeamPermissions] = useState<{
        allow_agent_pending: boolean
        allow_agent_close: boolean
    }>({ allow_agent_pending: true, allow_agent_close: false })
    const [useTeamSLA, setUseTeamSLA] = useState(false)

    // Assignment Logic
    const { claimTicket, assignTicket, isLoading: loadingAssignment } = useAssignment({
        ticketId,
        onAssign: () => {
            loadTicketDetails()
        }
    })

    const handleClaim = async () => {
        try {
            await claimTicket()
        } catch (error) {
            // Error handled in hook
        }
    }

    const { user } = useAuth()

    const loadTicketDetails = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/agent/tickets/${ticketId}`)

            if (!response.ok) throw new Error('Failed to load ticket')

            const data = await response.json()
            setTicket(data.data.ticket)
            // Sort messages chronologically (oldest first) to ensure correct display order
            const sortedMessages = (data.data.messages || []).sort(
                (a: Message, b: Message) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            )
            setMessages(sortedMessages)
            setSelectedStatus(data.data.ticket.status)

            // Get current user ID from assignee or first agent message
            if (data.data.ticket.assignee?.id) {
                setCurrentUserId(data.data.ticket.assignee.id)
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
        }
    }, [ticketId, toast])

    // Check if this ticket has a pending outgoing transfer
    const checkPendingTransfer = useCallback(async () => {
        try {
            const response = await fetch('/api/agent/transfer/my-requests')
            const data = await response.json()
            if (data.success && data.requests) {
                const hasPending = data.requests.some(
                    (r: { ticket_id: string; status: string }) =>
                        r.ticket_id === ticketId && r.status === 'pending'
                )
                setHasPendingTransfer(hasPending)
            }
        } catch (error) {
            console.error('Error checking pending transfer:', error)
        }
    }, [ticketId])

    // Fetch team permissions for current agent
    const fetchTeamPermissions = useCallback(async () => {
        try {
            const response = await fetch('/api/agent/team-permissions')
            const data = await response.json()
            if (data.success && data.permissions) {
                setTeamPermissions(data.permissions)
            }
        } catch (error) {
            console.error('Error fetching team permissions:', error)
        }
    }, [])

    // Check if ticket's team uses custom SLA settings
    const fetchTeamSLASettings = useCallback(async (teamId: string | undefined) => {
        if (!teamId) {
            setUseTeamSLA(false)
            return
        }
        
        try {
            const response = await fetch(`/api/agent/teams/${teamId}/sla-settings`)
            if (!response.ok) {
                setUseTeamSLA(false)
                return
            }
            
            const data = await response.json()
            setUseTeamSLA(data?.use_team_sla_settings || false)
        } catch (error) {
            console.error('Error fetching team SLA settings:', error)
            setUseTeamSLA(false)
        }
    }, [])

    // Fetch a single message with sender info
    const fetchMessageWithSender = useCallback(async (messageId: string): Promise<Message | null> => {
        try {
            const response = await fetch(`/api/agent/tickets/${ticketId}/messages/${messageId}`)
            if (!response.ok) return null
            const data = await response.json()
            return data.data
        } catch {
            return null
        }
    }, [ticketId])

    // Realtime update handlers
    const handleTicketUpdate = useCallback(() => {
        // Only refresh ticket info, not messages
        fetch(`/api/agent/tickets/${ticketId}`)
            .then(res => res.json())
            .then(data => {
                if (data.data?.ticket) {
                    setTicket(data.data.ticket)
                    setSelectedStatus(data.data.ticket.status)
                }
            })
            .catch(console.error)
    }, [ticketId])

    const handleNewMessage = useCallback(async (rawMessage?: { id: string; [key: string]: unknown }) => {
        if (!rawMessage) return
        // Skip own messages (already added when sent) and duplicates
        if (messages.some(m => m.id === rawMessage.id)) return
        if (rawMessage.sender_id === currentUserId) return

        // Try to fetch full message with sender info
        const fullMessage = await fetchMessageWithSender(rawMessage.id as string)

        if (fullMessage) {
            setMessages(prev => {
                if (prev.some(m => m.id === fullMessage.id)) return prev
                return [...prev, fullMessage]
            })
        } else {
            // Fallback: create message from raw data
            setMessages(prev => {
                if (prev.some(m => m.id === rawMessage.id)) return prev
                return [...prev, {
                    id: rawMessage.id as string,
                    content: rawMessage.content as string,
                    is_internal: (rawMessage.is_internal as boolean) || false,
                    sender: {
                        id: rawMessage.sender_id as string,
                        name: 'عميل',
                        role: 'customer',
                        avatar_url: undefined
                    },
                    attachments: [],
                    created_at: (rawMessage.created_at as string) || new Date().toISOString()
                }]
            })
        }
    }, [messages, currentUserId, fetchMessageWithSender])

    // Realtime updates for ticket and message changes
    useTicketDetailRealtime(ticketId, {
        onTicketUpdate: handleTicketUpdate,
        onNewMessage: handleNewMessage
    })

    useEffect(() => {
        if (ticketId) {
            loadTicketDetails()
            checkPendingTransfer()
            fetchTeamPermissions()
        }
    }, [ticketId, loadTicketDetails, checkPendingTransfer, fetchTeamPermissions])

    // Fetch team SLA settings when ticket data changes
    useEffect(() => {
        if (ticket?.team_id) {
            fetchTeamSLASettings(ticket.team_id)
        }
    }, [ticket?.team_id, fetchTeamSLASettings])

    const handleSendMessage = async (data: { content: string; is_internal: boolean; attachments?: File[] }) => {
        if (!data.content.trim()) return

        try {
            const response = await fetch(`/api/agent/tickets/${ticketId}/respond`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: data.content,
                    is_internal: data.is_internal,
                }),
            })

            if (!response.ok) throw new Error('Failed to send reply')

            const result = await response.json()
            setMessages(prev => [...prev, result.data])

            toast({
                title: 'تم إرسال الرد',
                description: data.is_internal ? 'تمت إضافة ملاحظة داخلية' : 'تم إرسال الرد للعميل',
            })
        } catch (error) {
            toast({
                title: 'فشل في إرسال الرد',
                description: 'حدث خطأ أثناء إرسال الرد',
                variant: 'destructive',
            })
            throw error
        }
    }

    const handleMarkSolved = async (solutionSummary: string) => {
        try {
            const response = await fetch(`/api/tickets/${ticketId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    new_status: 'solved',
                    solution_summary: solutionSummary
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to mark as solved')
            }

            toast({
                title: 'تم',
                description: 'تم وضع علامة محلولة على التذكرة. تم إشعار العميل للتقييم.',
            })

            setShowSolvedModal(false)
            loadTicketDetails()
        } catch (error: unknown) {
            toast({
                title: 'فشل في وضع علامة محلولة',
                description: error instanceof Error ? error.message : 'حدث خطأ',
                variant: 'destructive',
            })
            throw error
        }
    }

    // Helper: Get allowed status transitions for agent
    const getAgentAllowedStatuses = (currentStatus: string): { value: string; label: string }[] => {
        const statuses: { value: string; label: string }[] = []

        switch (currentStatus) {
            case 'open':
                statuses.push({ value: 'in_progress', label: 'قيد المعالجة' })
                break
            case 'in_progress':
                // Only show pending if team allows it
                if (teamPermissions.allow_agent_pending) {
                    statuses.push({ value: 'pending', label: 'معلقة' })
                }
                // Only show close if team allows it
                if (teamPermissions.allow_agent_close) {
                    statuses.push({ value: 'closed', label: 'مغلقة' })
                }
                // solved is handled via "Mark Solved" button
                break
            case 'pending':
                statuses.push({ value: 'in_progress', label: 'قيد المعالجة' })
                // Only show close if team allows it
                if (teamPermissions.allow_agent_close) {
                    statuses.push({ value: 'closed', label: 'مغلقة' })
                }
                // solved is handled via "Mark Solved" button
                break
            case 'solved':
            case 'resolved':
            case 'closed':
                return [] // Agent cannot change these
            default:
                return []
        }

        return statuses
    }

    // Check if ticket is read-only for agent
    const isReadOnlyForAgent = ticket?.status === 'closed' || ticket?.status === 'solved' || ticket?.status === 'resolved'

    const handleStatusChange = async () => {
        if (!selectedStatus || selectedStatus === ticket?.status) return

        // Prevent direct transition to solved via dropdown
        if (selectedStatus === 'solved') {
            toast({
                title: 'تنبيه',
                description: 'يرجى استخدام زر "وضع علامة محلولة" لتقديم ملخص الحل',
                variant: 'default',
            })
            setSelectedStatus(ticket?.status || '')
            return
        }

        // If pending, show dialog for reason
        if (selectedStatus === 'pending') {
            setShowPendingDialog(true)
            return
        }

        try {
            setUpdatingStatus(true)

            const response = await fetch(`/api/tickets/${ticketId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ new_status: selectedStatus }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to update status')
            }

            toast({
                title: 'تم تحديث الحالة',
                description: 'تم تغيير حالة التذكرة بنجاح',
            })

            loadTicketDetails()
        } catch (error: unknown) {
            toast({
                title: 'فشل في تحديث الحالة',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء تغيير الحالة',
                variant: 'destructive',
            })
            setSelectedStatus(ticket?.status || '')
        } finally {
            setUpdatingStatus(false)
        }
    }

    // Handle pending status with reason
    const handlePendingConfirm = async (reason: string) => {
        const response = await fetch(`/api/tickets/${ticketId}/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                new_status: 'pending',
                reason: reason
            }),
        })

        if (!response.ok) {
            const error = await response.json()
            throw new Error(error.error || 'Failed to update status')
        }

        toast({
            title: 'تم تعليق التذكرة',
            description: 'تم إشعار المدير بتعليق التذكرة',
        })

        loadTicketDetails()
    }

    const handleCloseTicket = async (reason: string) => {
        try {
            const response = await fetch(`/api/tickets/${ticketId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    new_status: 'closed',
                    reason: reason
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to close ticket')
            }

            toast({
                title: 'تم',
                description: 'تم إغلاق التذكرة',
            })

            setShowCloseDialog(false)
            loadTicketDetails()
        } catch (error: unknown) {
            toast({
                title: 'فشل في إغلاق التذكرة',
                description: error instanceof Error ? error.message : 'حدث خطأ',
                variant: 'destructive',
            })
        }
    }

    const handleEscalateSuccess = () => {
        toast({
            title: 'تم التصعيد بنجاح',
            description: 'تم تحويل التذكرة إلى الفريق المختص',
            variant: 'success',
        })
        // Redirect to agent tickets list since ticket now belongs to another team
        router.push('/agent-tickets')
    }

    // Transform messages for conversation panel
    const conversationMessages: ConversationMessage[] = messages.map(msg => ({
        id: msg.id,
        content: msg.content,
        is_internal: msg.is_internal,
        type: msg.is_internal ? 'note' : 'reply',
        sender: {
            id: msg.sender.id,
            name: msg.sender.name,
            role: msg.sender.role as ConversationMessage['sender']['role'],
            avatar_url: msg.sender.avatar_url
        },
        attachments: msg.attachments,
        created_at: msg.created_at,
        status: 'sent'
    }))

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!ticket) return null

    // Check if current user is assigned to this ticket
    const isAssignedToMe = ticket.assignee?.id === user?.id

    return (
        <div className="h-[calc(100vh-120px)] flex flex-col gap-4">
            {/* Header */}
            <div className="flex items-center gap-4 shrink-0">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowRight className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                    <div className="flex items-center gap-3">
                        <h1 className="text-xl font-bold">{ticket.subject}</h1>
                        <span className="text-sm text-muted-foreground">#{ticket.ticket_number}</span>
                    </div>
                    {ticket.sla_deadline && (
                        <div className="flex items-center gap-2">
                            <SLACountdown deadline={ticket.sla_deadline} isBreached={ticket.is_breached} businessHours={businessHours} />
                            <SLAIndicatorBadge useTeamSLA={useTeamSLA} variant="compact" />
                        </div>
                    )}
                </div>
                <Button variant="outline" size="sm" onClick={loadTicketDetails}>
                    <RefreshCw className="h-4 w-4 ml-1" />
                    تحديث
                </Button>
            </div>

            <div className="flex-1 grid gap-4 lg:grid-cols-3 min-h-0">
                {/* Main Content - Conversation */}
                <div className="lg:col-span-2 flex flex-col gap-4 min-h-0">
                    {/* Ticket Info Bar */}
                    <Card className="shrink-0">
                        <CardContent className="p-3">
                            <div className="flex flex-wrap items-center gap-4 text-sm">
                                <div className="flex items-center gap-2">
                                    <span className="text-muted-foreground">الحالة:</span>
                                    {isReadOnlyForAgent ? (
                                        // Show read-only badge for closed/solved tickets
                                        <div className="flex items-center gap-2">
                                            <span className={`px-2 py-1 rounded-md text-sm font-medium ${ticket.status === 'closed'
                                                ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                                }`}>
                                                {ticket.status === 'closed' ? 'مغلقة' : 'محلولة'}
                                            </span>
                                            <span className="text-xs text-muted-foreground">(للقراءة فقط)</span>
                                        </div>
                                    ) : (
                                        // Show dropdown for editable statuses
                                        <>
                                            <select
                                                value={selectedStatus}
                                                onChange={(e) => setSelectedStatus(e.target.value)}
                                                className="rounded-md border px-2 py-1 text-sm bg-background disabled:opacity-50"
                                                disabled={!isAssignedToMe || updatingStatus}
                                            >
                                                {/* Current status as first option */}
                                                <option value={ticket.status}>
                                                    {ticket.status === 'open' ? 'مفتوحة' :
                                                        ticket.status === 'in_progress' ? 'قيد المعالجة' :
                                                            ticket.status === 'pending' ? 'معلقة' : ticket.status}
                                                </option>
                                                {/* Allowed transitions */}
                                                {getAgentAllowedStatuses(ticket.status).map(opt => (
                                                    <option key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>
                                            {selectedStatus !== ticket.status && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={handleStatusChange}
                                                    disabled={updatingStatus}
                                                    className="h-7"
                                                >
                                                    حفظ
                                                </Button>
                                            )}
                                        </>
                                    )}
                                </div>
                                {ticket.priority && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground">الأولوية:</span>
                                        <PriorityBadge priority={ticket.priority} />
                                    </div>
                                )}
                                {ticket.priority?.resolution_time_hours && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground">وقت الحل SLA:</span>
                                        <span className="font-medium">{ticket.priority.resolution_time_hours} ساعة</span>
                                        <SLAIndicatorBadge useTeamSLA={useTeamSLA} variant="compact" />
                                    </div>
                                )}
                                {ticket.category && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-muted-foreground">التصنيف:</span>
                                        <span className="font-medium">{ticket.category.name}</span>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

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
                        disabledMessage={!isAssignedToMe ? 'استلم التذكرة أولاً للرد' : undefined}
                        className="flex-1 min-h-0"
                        initialMessage={{
                            content: ticket.description,
                            sender: {
                                id: ticket.requester?.id || 'unknown',
                                name: ticket.requester?.full_name || 'عميل',
                                role: 'customer',
                                avatar_url: ticket.requester?.avatar_url
                            },
                            created_at: ticket.created_at
                        }}
                    />
                </div>

                {/* Sidebar - Customer Info & Actions */}
                <div className="space-y-4 overflow-y-auto">
                    {/* Customer Info */}
                    <Card>
                        <CardHeader className="py-3">
                            <CardTitle className="text-base">معلومات العميل</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="flex items-center gap-3">
                                <Avatar>
                                    <AvatarImage src={ticket.requester?.avatar_url} />
                                    <AvatarFallback>
                                        {ticket.requester?.full_name?.charAt(0) || '?'}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-medium">{ticket.requester?.full_name || 'غير معروف'}</p>
                                    <p className="text-sm text-muted-foreground">{ticket.requester?.email || '-'}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Ticket Details */}
                    <Card>
                        <CardHeader className="py-3">
                            <CardTitle className="text-base">تفاصيل التذكرة</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">رقم التذكرة</span>
                                <span className="font-mono">#{ticket.ticket_number}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">تاريخ الإنشاء</span>
                                <span>{new Date(ticket.created_at).toLocaleDateString('ar-SA')}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">آخر تحديث</span>
                                <span>{new Date(ticket.updated_at).toLocaleDateString('ar-SA')}</span>
                            </div>
                            {ticket.assignee && (
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">المُسند إليه</span>
                                    <span>{ticket.assignee.full_name}</span>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Dual SLA Timer - Response & Resolution */}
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
                            showExtensionButton={isAssignedToMe && ticket.status !== 'resolved' && ticket.status !== 'closed'}
                            businessHours={businessHours}
                        />
                    )}

                    {/* Escalation History */}
                    <EscalationHistory ticketId={ticketId} />

                    {/* Pending Incoming Transfers (for Agent B) */}
                    <PendingTransfersPanel onTransferProcessed={loadTicketDetails} />

                    {/* My Transfer Requests (for Agent A) */}
                    <MyTransferRequestsPanel
                        ticketId={ticketId}
                        onRequestCancelled={() => {
                            setHasPendingTransfer(false)
                            loadTicketDetails()
                        }}
                    />

                    {/* Chat History (if ticket came from chat) */}
                    {ticket.chat_session_id && (
                        <Card>
                            <CardHeader className="py-3">
                                <CardTitle className="text-base flex items-center justify-between">
                                    <span className="flex items-center gap-2">
                                        <MessageSquare className="h-4 w-4" />
                                        سجل المحادثة
                                    </span>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setShowChatHistory(!showChatHistory)}
                                    >
                                        {showChatHistory ? 'إخفاء' : 'عرض'}
                                    </Button>
                                </CardTitle>
                            </CardHeader>
                            {showChatHistory && (
                                <CardContent>
                                    <ChatHistoryTab ticketId={ticketId} />
                                </CardContent>
                            )}
                        </Card>
                    )}

                    {/* Quick Actions */}
                    <Card>
                        <CardHeader className="py-3">
                            <CardTitle className="text-base">إجراءات سريعة</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {/* Assignment Actions */}
                            {!ticket.assignee && (
                                <Button
                                    className="w-full justify-start bg-emerald-600 hover:bg-emerald-700 text-white"
                                    onClick={handleClaim}
                                    disabled={loadingAssignment}
                                >
                                    {loadingAssignment ? (
                                        <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="ml-2 h-4 w-4" />
                                    )}
                                    استلام التذكرة
                                </Button>
                            )}

                            {/* Manager Actions (Assign) - Only for managers/admins */}
                            {(user?.role === 'support_manager' || user?.role === 'system_admin') && (
                                <Button
                                    variant="outline"
                                    className="w-full justify-start"
                                    onClick={() => setAssignDialogOpen(true)}
                                >
                                    <UserPlus className="ml-2 h-4 w-4" />
                                    تعيين موظف
                                </Button>
                            )}

                            {/* Mark as Solved Button - Only show for in_progress tickets assigned to current user */}
                            {ticket.status === 'in_progress' && isAssignedToMe && (
                                <Button
                                    className="w-full justify-start bg-purple-600 hover:bg-purple-700 text-white"
                                    onClick={() => setShowSolvedModal(true)}
                                >
                                    <Sparkles className="ml-2 h-4 w-4" />
                                    وضع علامة محلولة
                                </Button>
                            )}

                            <Button
                                variant="outline"
                                className="w-full justify-start"
                                onClick={() => setEscalateDialogOpen(true)}
                            >
                                <AlertCircle className="ml-2 h-4 w-4" />
                                تصعيد
                            </Button>
                            <Button
                                variant="outline"
                                className="w-full justify-start"
                                onClick={() => setExtensionDialogOpen(true)}
                            >
                                <Clock className="ml-2 h-4 w-4" />
                                طلب تمديد SLA
                            </Button>
                            <Button
                                variant="outline"
                                className="w-full justify-start"
                                onClick={() => setTransferDialogOpen(true)}
                                disabled={!isAssignedToMe || ticket.status === 'closed' || hasPendingTransfer}
                            >
                                <UserX className="ml-2 h-4 w-4" />
                                {hasPendingTransfer ? 'تحويل معلق' : 'تحويل'}
                            </Button>

                            {/* Close Button - Hidden for solved/resolved tickets */}
                            {ticket.status !== 'closed' && ticket.status !== 'solved' && ticket.status !== 'resolved' && (
                                <Button
                                    variant="outline"
                                    className="w-full justify-start text-destructive hover:text-destructive"
                                    onClick={() => setShowCloseDialog(true)}
                                >
                                    <X className="ml-2 h-4 w-4" />
                                    إغلاق التذكرة
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Escalation Modal - with team selection */}
            <EscalateTicketModal
                ticket={{
                    id: ticket.id,
                    ticket_number: ticket.ticket_number,
                    subject: ticket.subject,
                    team_id: ticket.team_id,
                }}
                open={escalateDialogOpen}
                onOpenChange={setEscalateDialogOpen}
                onSuccess={handleEscalateSuccess}
            />
            {/* Assignment Dialog */}
            <TicketAssignmentDialog
                open={assignDialogOpen}
                onOpenChange={setAssignDialogOpen}
                onAssign={async (assigneeId) => {
                    await assignTicket(assigneeId, null)
                }}
                currentAssigneeId={ticket.assignee?.id}
            />
            {/* SLA Extension Request Dialog */}
            <SLAExtensionRequestDialog
                open={extensionDialogOpen}
                onOpenChange={setExtensionDialogOpen}
                ticketId={ticket.id}
                ticketSubject={ticket.subject}
                responseDueAt={ticket.sla_deadline}
                resolutionDueAt={ticket.sla_deadline}
                onSuccess={() => loadTicketDetails()}
            />
            {/* Transfer Request Modal */}
            <TransferRequestModal
                ticketId={ticket.id}
                ticketNumber={'TKT-' + String(ticket.ticket_number).padStart(6, '0')}
                open={transferDialogOpen}
                onOpenChange={setTransferDialogOpen}
                onSuccess={() => {
                    setHasPendingTransfer(true)
                    loadTicketDetails()
                }}
            />

            {/* Mark as Solved Modal */}
            <MarkSolvedModal
                ticketId={ticket.id}
                ticketNumber={ticket.ticket_number}
                open={showSolvedModal}
                onOpenChange={setShowSolvedModal}
                onSubmit={handleMarkSolved}
            />

            {/* Close Ticket Dialog */}
            <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>إغلاق التذكرة؟</DialogTitle>
                        <DialogDescription>
                            هل أنت متأكد من إغلاق التذكرة <strong>#{ticket.ticket_number}</strong>؟
                            {(user?.role === 'support_manager' || user?.role === 'system_admin') && (
                                <>
                                    <br /><br />
                                    يرجى تقديم سبب لإغلاق التذكرة:
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    {(user?.role === 'support_manager' || user?.role === 'system_admin') ? (
                        <>
                            <Textarea
                                placeholder="سبب إغلاق التذكرة..."
                                id="close-reason"
                                className="min-h-[100px]"
                            />
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setShowCloseDialog(false)}>
                                    إلغاء
                                </Button>
                                <Button
                                    onClick={() => {
                                        const reason = (document.getElementById('close-reason') as HTMLTextAreaElement)?.value
                                        if (reason && reason.trim().length >= 20) {
                                            handleCloseTicket(reason)
                                        } else {
                                            toast({
                                                title: 'خطأ',
                                                description: 'يجب أن يكون السبب 20 حرفاً على الأقل',
                                                variant: 'destructive'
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
                            <Button variant="outline" onClick={() => setShowCloseDialog(false)}>
                                إلغاء
                            </Button>
                            <Button onClick={() => handleCloseTicket('Closed by agent')}>
                                إغلاق التذكرة
                            </Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>

            {/* Pending Reason Dialog */}
            <PendingReasonDialog
                open={showPendingDialog}
                onOpenChange={(open) => {
                    setShowPendingDialog(open)
                    if (!open) {
                        setSelectedStatus(ticket?.status || '')
                    }
                }}
                onConfirm={handlePendingConfirm}
                ticketNumber={ticket?.ticket_number?.toString()}
            />
        </div>
    )
}
