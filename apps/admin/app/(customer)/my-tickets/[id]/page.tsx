/**
 * Customer Ticket Detail Page - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware colors for proper dark mode support
 */

'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { ArrowRight, Send, RefreshCw, Copy, Check, MessageSquare, AlertTriangle, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'
import { useTicketDetailRealtime } from '@/lib/hooks/use-ticket-realtime'
import { EvaluationBanner, type EvaluationData } from '@/components/tickets/evaluation-banner'
import { MessageBubble } from '@/components/customer/message-bubble'
import { getStatusColor } from '@/lib/design-tokens/customer'

interface Message {
    id: string
    content: string
    is_from_customer: boolean
    sender: {
        id: string
        name: string
        avatar_url?: string
    }
    attachments?: Array<{
        id: string
        file_name: string
        file_path: string
    }>
    created_at: string
}

interface TicketDetail {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: 'open' | 'in_progress' | 'pending' | 'solved' | 'resolved' | 'closed'
    priority: {
        id: string
        name: string
        color: string
        level: number
    }
    category: {
        id: string
        name: string
    }
    created_at: string
    updated_at: string
}

export default function CustomerTicketDetailPage() {
    const router = useRouter()
    const params = useParams()
    const { toast } = useToast()
    const ticketId = params?.id as string

    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [messages, setMessages] = useState<Message[]>([])
    const [loading, setLoading] = useState(true)
    const [replyContent, setReplyContent] = useState('')
    const [sending, setSending] = useState(false)
    const [reopening, setReopening] = useState(false)
    const [solutionSummary, setSolutionSummary] = useState('')
    const [copied, setCopied] = useState(false)
    const [showDetails, setShowDetails] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)

    const loadTicketDetails = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/customer/tickets/${ticketId}`)

            if (!response.ok) {
                if (response.status === 404) {
                    toast({
                        title: 'التذكرة غير موجودة',
                        description: 'لا يمكن العثور على هذه التذكرة',
                        variant: 'destructive',
                    })
                    router.replace('/my-tickets')
                    return
                }
                throw new Error('Failed to load ticket')
            }

            const data = await response.json()
            const ticketData = data.data
            const { messages: ticketMessages, ...ticketInfo } = ticketData
            setTicket(ticketInfo)

            const sortedMessages = (ticketMessages || []).sort(
                (a: Message, b: Message) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            )
            setMessages(sortedMessages)

            if (ticketInfo.status === 'solved' || ticketInfo.status === 'resolved') {
                try {
                    const historyResponse = await fetch(`/api/tickets/${ticketId}/status-history`)
                    if (historyResponse.ok) {
                        const historyData = await historyResponse.json()
                        const solvedEntry = historyData.data?.find(
                            (h: { to_status: string }) => h.to_status === 'solved' || h.to_status === 'resolved'
                        )
                        if (solvedEntry?.solution_summary) {
                            setSolutionSummary(solvedEntry.solution_summary)
                        }
                    }
                } catch (error) {
                    console.error('Failed to fetch solution summary:', error)
                }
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
    }, [ticketId, toast, router])

    const fetchMessageWithSender = useCallback(async (messageId: string): Promise<Message | null> => {
        try {
            const response = await fetch(`/api/customer/tickets/${ticketId}/messages/${messageId}`)
            if (!response.ok) return null
            const data = await response.json()
            return data.data
        } catch {
            return null
        }
    }, [ticketId])

    const handleTicketUpdate = useCallback(() => {
        fetch(`/api/customer/tickets/${ticketId}`)
            .then(res => res.json())
            .then(data => {
                if (data.data) {
                    const {...ticketInfo } = data.data
                    setTicket(ticketInfo)
                }
            })
            .catch(console.error)
    }, [ticketId])

    const handleNewMessage = useCallback(async (rawMessage?: { id: string; [key: string]: unknown }) => {
        if (!rawMessage) return
        if (messages.some(m => m.id === rawMessage.id)) return

        const fullMessage = await fetchMessageWithSender(rawMessage.id as string)

        if (fullMessage) {
            setMessages(prev => {
                if (prev.some(m => m.id === fullMessage.id)) return prev
                return [...prev, fullMessage]
            })
        }

        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }, 100)
    }, [messages, fetchMessageWithSender])

    useTicketDetailRealtime(ticketId, handleTicketUpdate, handleNewMessage)

    useEffect(() => {
        if (ticketId) {
            loadTicketDetails()
        }
    }, [ticketId, loadTicketDetails])

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!replyContent.trim()) {
            toast({
                title: 'خطأ',
                description: 'يرجى كتابة رد قبل الإرسال',
                variant: 'destructive',
            })
            return
        }

        try {
            setSending(true)

            const response = await fetch(`/api/customer/tickets/${ticketId}/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: replyContent }),
            })

            if (!response.ok) {
                throw new Error('Failed to send reply')
            }

            const result = await response.json()
            setMessages(prev => [...prev, result.data])
            setReplyContent('')

            toast({
                title: 'تم إرسال الرد',
                description: 'تم إضافة ردك بنجاح',
            })

            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
            }, 100)
        } catch (error) {
            toast({
                title: 'فشل في إرسال الرد',
                description: 'حدث خطأ أثناء إرسال الرد',
                variant: 'destructive',
            })
        } finally {
            setSending(false)
        }
    }

    const formatDate = (date: string) => {
        const d = new Date(date)
        return d.toLocaleDateString('ar-SA', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    const handleEvaluate = async (evaluation: 'accepted' | 'rejected', data: EvaluationData) => {
        try {
            const response = await fetch(`/api/tickets/${ticketId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    new_status: evaluation === 'accepted' ? 'closed' : 'in_progress',
                    client_evaluation: evaluation,
                    client_evaluation_rating: data.rating,
                    client_evaluation_notes: data.comments || data.rejectionReason
                })
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || 'Failed to submit evaluation')
            }

            await loadTicketDetails()
        } catch (error: unknown) {
            throw error
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!ticket) {
        return null
    }

    const statusLabels = {
        open: 'مفتوحة',
        in_progress: 'قيد المعالجة',
        pending: 'معلقة',
        solved: 'محلولة',
        resolved: 'تم الحل',
        closed: 'مغلقة',
    }

    const handleCopyTicketNumber = () => {
        navigator.clipboard.writeText(`#${ticket.ticket_number}`)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
        toast({
            title: 'تم النسخ',
            description: 'تم نسخ رقم التذكرة',
        })
    }

    const statusColor = getStatusColor(ticket.status)
    const needsEvaluation = ticket.status === 'solved' || ticket.status === 'resolved'

    return (
        <div className="max-w-7xl mx-auto px-4 pb-28">
            {/* Header with Collapsible Details */}
            <div className="mb-4 space-y-2">
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => router.back()}>
                        <ArrowRight className="h-4 w-4" />
                    </Button>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg font-bold text-foreground truncate">{ticket.subject}</h1>
                            <Badge
                                variant="secondary"
                                className="text-xs h-5"
                                style={{
                                    backgroundColor: `${statusColor}20`,
                                    color: statusColor,
                                }}
                            >
                                {statusLabels[ticket.status]}
                            </Badge>
                        </div>
                        <button
                            onClick={handleCopyTicketNumber}
                            className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1"
                        >
                            #{ticket.ticket_number}
                            {copied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                        </button>
                    </div>

                    {/* Toggle Details Button */}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowDetails(!showDetails)}
                        className="gap-1.5 text-xs"
                    >
                        <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                        />
                        التفاصيل
                    </Button>
                </div>

                {/* Collapsible Ticket Details */}
                {showDetails && (
                    <Card className="bg-muted/50 border-border">
                        <CardContent className="p-3">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div>
                                    <span className="text-muted-foreground block mb-0.5">رقم التذكرة</span>
                                    <span className="font-mono text-xs font-medium text-foreground">#{ticket.ticket_number}</span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block mb-0.5">الأولوية</span>
                                    <span className="font-medium text-foreground">{ticket.priority?.name || '-'}</span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block mb-0.5">التصنيف</span>
                                    <span className="font-medium text-foreground truncate block" title={ticket.category?.name}>
                                        {ticket.category?.name || '-'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground block mb-0.5">تاريخ الإنشاء</span>
                                    <span className="font-medium text-foreground">
                                        {new Date(ticket.created_at).toLocaleDateString('ar-SA', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric'
                                        })}
                                    </span>
                                </div>
                            </div>

                            {/* Reopen Button in Details */}
                            {needsEvaluation && (
                                <div className="mt-3 pt-3 border-t border-border">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="w-full sm:w-auto h-7 border-amber-500 dark:border-amber-400 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-xs text-amber-900 dark:text-amber-200"
                                        disabled={reopening}
                                        onClick={async () => {
                                            try {
                                                setReopening(true)
                                                const response = await fetch(`/api/customer/tickets/${ticketId}/reopen`, {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ reason: 'المشكلة لم تُحل' })
                                                })
                                                if (!response.ok) throw new Error('Failed')
                                                toast({ title: 'تم إعادة الفتح' })
                                                loadTicketDetails()
                                            } catch {
                                                toast({ title: 'فشل', variant: 'destructive' })
                                            } finally {
                                                setReopening(false)
                                            }
                                        }}
                                    >
                                        {reopening ? <RefreshCw className="ml-1 h-3 w-3 animate-spin" /> : <RefreshCw className="ml-1 h-3 w-3" />}
                                        إعادة فتح التذكرة - المشكلة قائمة
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>

            {/* Full-Width Conversation */}
            <Card>
                <CardHeader className="pb-2 pt-3 px-4">
                    <CardTitle className="text-sm flex items-center gap-1.5 text-foreground">
                        <MessageSquare className="h-4 w-4" />
                        المحادثة
                    </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-3 max-h-[500px] overflow-y-auto">
                    {/* Initial Message */}
                    <div className="pb-2 border-b border-border">
                        <p className="text-xs text-muted-foreground mb-1">{formatDate(ticket.created_at)}</p>
                        <p className="text-sm whitespace-pre-wrap text-foreground">{ticket.description}</p>
                    </div>

                    {/* Messages */}
                    {messages.map((message) => (
                        <MessageBubble key={message.id} message={message} />
                    ))}

                    {/* Evaluation Banner - INSIDE Conversation */}
                    {needsEvaluation && (
                        <div className="pt-2">
                            <EvaluationBanner
                                ticketId={ticket.id}
                                ticketNumber={parseInt(ticket.ticket_number) || 0}
                                solutionSummary={solutionSummary}
                                isRequester={true}
                                onEvaluate={handleEvaluate}
                            />
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </CardContent>
            </Card>

            {/* Floating Reply - BLOCKED when evaluation needed */}
            {ticket.status !== 'closed' && (
                <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border shadow-lg z-50">
                    <div className="max-w-7xl mx-auto px-4 py-2.5">
                        {needsEvaluation ? (
                            <div className="flex items-center justify-center gap-2 py-2 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded px-3">
                                <AlertTriangle className="h-4 w-4" />
                                <p className="text-sm font-medium">
                                    يرجى تقييم الحل أولاً قبل إرسال رسائل جديدة
                                </p>
                            </div>
                        ) : (
                            <form onSubmit={handleSendReply} className="flex gap-2">
                                <Textarea
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                    placeholder="اكتب ردك..."
                                    rows={1}
                                    disabled={sending}
                                    className="resize-none text-sm h-9 py-2"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault()
                                            handleSendReply(e as unknown as React.FormEvent)
                                        }
                                    }}
                                />
                                <Button type="submit" disabled={sending || !replyContent.trim()} size="sm" className="h-9">
                                    {sending ? 'إرسال...' : (
                                        <>
                                            <Send className="ml-1 h-3 w-3" />
                                            إرسال
                                        </>
                                    )}
                                </Button>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {ticket.status === 'closed' && (
                <div className="fixed bottom-0 left-0 right-0 bg-muted border-t border-border z-50">
                    <div className="max-w-7xl mx-auto px-4 py-2 text-center text-xs text-muted-foreground">
                        التذكرة مغلقة
                    </div>
                </div>
            )}
        </div>
    )
}
