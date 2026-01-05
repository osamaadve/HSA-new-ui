/**
 * Customer Ticket Detail Page
 * 
 * Full ticket view with conversation thread and reply capability.
 * Only accessible if ticket belongs to the current customer (requester_id check).
 */

'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { ArrowRight, Send, Paperclip, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { TicketStatusBadge, PriorityBadge } from '@/components/shared/ticket-badges'
import { useToast } from '@/components/ui/use-toast'
import { cn } from '@/lib/utils'
import { useTicketDetailRealtime } from '@/lib/hooks/use-ticket-realtime'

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
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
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
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Define loadTicketDetails first so callbacks can reference it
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
            console.log('Ticket data received:', data)
            
            // API returns { data: { ...ticket, messages: [] } }
            const ticketData = data.data
            const { messages: ticketMessages, ...ticketInfo } = ticketData
            setTicket(ticketInfo)
            // Sort messages chronologically (oldest first) to ensure correct display order
            const sortedMessages = (ticketMessages || []).sort(
                (a: Message, b: Message) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            )
            setMessages(sortedMessages)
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

    // Fetch a single message with sender info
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

    // Memoized callbacks for realtime
    const handleTicketUpdate = useCallback(() => {
        // Only reload ticket info, not messages
        fetch(`/api/customer/tickets/${ticketId}`)
            .then(res => res.json())
            .then(data => {
                if (data.data) {
                    const { messages: _, ...ticketInfo } = data.data
                    setTicket(ticketInfo)
                }
            })
            .catch(console.error)
    }, [ticketId])

    const handleNewMessage = useCallback(async (rawMessage: any) => {
        // Skip if message already exists (avoid duplicates)
        if (messages.some(m => m.id === rawMessage.id)) return

        // Try to fetch full message with sender info
        const fullMessage = await fetchMessageWithSender(rawMessage.id)
        
        if (fullMessage) {
            setMessages(prev => {
                // Check again for duplicates
                if (prev.some(m => m.id === fullMessage.id)) return prev
                return [...prev, fullMessage]
            })
        } else {
            // Fallback: create message from raw data
            setMessages(prev => {
                if (prev.some(m => m.id === rawMessage.id)) return prev
                return [...prev, {
                    id: rawMessage.id,
                    content: rawMessage.content,
                    is_from_customer: false, // Agent message
                    sender: {
                        id: rawMessage.sender_id,
                        name: 'الدعم الفني',
                        avatar_url: undefined
                    },
                    attachments: [],
                    created_at: rawMessage.created_at || new Date().toISOString()
                }]
            })
        }

        // Auto-scroll to new message
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        }, 100)
    }, [messages, fetchMessageWithSender])

    // Real-time subscription for this ticket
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

            // Add new message to list
            setMessages(prev => [...prev, result.data])
            setReplyContent('')

            toast({
                title: 'تم إرسال الرد',
                description: 'تم إضافة ردك بنجاح',
            })

            // Scroll to bottom
            setTimeout(() => {
                window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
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
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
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

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowRight className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                    <h1 className="text-2xl font-bold">{ticket.subject}</h1>
                    <p className="text-sm text-muted-foreground">#{ticket.ticket_number}</p>
                </div>
            </div>

            {/* Ticket Info */}
            <Card>
                <CardContent className="p-6">
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">الحالة:</span>
                            <TicketStatusBadge status={ticket.status} />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">الأولوية:</span>
                            <PriorityBadge priority={ticket.priority} />
                        </div>
                        <div>
                            <span className="text-sm text-muted-foreground">التصنيف:</span>
                            <span className="mr-2 font-medium">{ticket.category.name}</span>
                        </div>
                        <div className="mr-auto">
                            <span className="text-sm text-muted-foreground">
                                تم الإنشاء: {formatDate(ticket.created_at)}
                            </span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Messages Thread */}
            <Card>
                <CardHeader>
                    <CardTitle>المحادثة</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Initial message (ticket description) */}
                    <div className="flex gap-3">
                        <Avatar className="h-10 w-10">
                            <AvatarFallback>أنت</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                            <div className="rounded-lg bg-primary p-4 text-primary-foreground">
                                <p className="whitespace-pre-wrap">{ticket.description}</p>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {formatDate(ticket.created_at)}
                            </p>
                        </div>
                    </div>

                    {/* Message list */}
                    {messages.map((message) => {
                        const isFromCustomer = message.is_from_customer

                        return (
                            <div
                                key={message.id}
                                className={cn(
                                    'flex gap-3',
                                    isFromCustomer ? 'flex-row-reverse' : 'flex-row'
                                )}
                            >
                                <Avatar className="h-10 w-10">
                                    <AvatarImage src={message.sender.avatar_url} />
                                    <AvatarFallback>
                                        {message.sender.name.charAt(0)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className={cn('flex-1', isFromCustomer ? 'items-end' : 'items-start')}>
                                    <div
                                        className={cn(
                                            'inline-block max-w-[70%] rounded-lg p-4',
                                            isFromCustomer
                                                ? 'bg-primary text-primary-foreground'
                                                : 'bg-muted'
                                        )}
                                    >
                                        <p className="whitespace-pre-wrap">{message.content}</p>
                                        {message.attachments?.length ? (
                                            <div className="mt-2 space-y-1">
                                                {message.attachments.map((att) => (
                                                    <a
                                                        key={att.id}
                                                        href={att.file_path}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center gap-2 text-sm underline"
                                                    >
                                                        <Paperclip className="h-3 w-3" />
                                                        {att.file_name}
                                                    </a>
                                                ))}
                                            </div>
                                        ) : null}
                                    </div>
                                    <p className={cn(
                                        'mt-1 text-xs text-muted-foreground',
                                        isFromCustomer ? 'text-left' : 'text-right'
                                    )}>
                                        {message.sender.name} • {formatDate(message.created_at)}
                                    </p>
                                </div>
                            </div>
                        )
                    })}
                </CardContent>
            </Card>

            {/* Reply Input */}
            {ticket.status !== 'closed' && (
                <Card>
                    <CardContent className="p-6">
                        <form onSubmit={handleSendReply} className="space-y-4">
                            <Textarea
                                value={replyContent}
                                onChange={(e) => setReplyContent(e.target.value)}
                                placeholder="اكتب ردك هنا..."
                                rows={4}
                                disabled={sending}
                            />
                            <div className="flex justify-end gap-2">
                                <Button type="submit" disabled={sending || !replyContent.trim()}>
                                    {sending ? 'جارٍ الإرسال...' : (
                                        <>
                                            <Send className="ml-2 h-4 w-4" />
                                            إرسال
                                        </>
                                    )}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            )}

            {ticket.status === 'closed' && (
                <Card>
                    <CardContent className="p-6 text-center text-muted-foreground">
                        <p>هذه التذكرة مغلقة. لا يمكن إضافة ردود جديدة.</p>
                    </CardContent>
                </Card>
            )}

            {/* Reopen Button for Resolved Tickets */}
            {ticket.status === 'resolved' && (
                <Card className="border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-900/20">
                    <CardContent className="p-6">
                        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
                            <div>
                                <p className="font-medium">هل المشكلة ما زالت قائمة؟</p>
                                <p className="text-sm text-muted-foreground">
                                    إذا لم يتم حل المشكلة، يمكنك إعادة فتح التذكرة
                                </p>
                            </div>
                            <Button
                                variant="outline"
                                className="border-yellow-400 hover:bg-yellow-100"
                                disabled={reopening}
                                onClick={async () => {
                                    try {
                                        setReopening(true)
                                        const response = await fetch(`/api/customer/tickets/${ticketId}/reopen`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ reason: 'المشكلة لم تُحل' })
                                        })
                                        if (!response.ok) {
                                            const error = await response.json()
                                            throw new Error(error.error || 'Failed to reopen')
                                        }
                                        toast({
                                            title: 'تم إعادة فتح التذكرة',
                                            description: 'سيتم مراجعة المشكلة مرة أخرى'
                                        })
                                        loadTicketDetails()
                                    } catch (error: any) {
                                        toast({
                                            title: 'فشل في إعادة الفتح',
                                            description: error.message || 'حدث خطأ',
                                            variant: 'destructive'
                                        })
                                    } finally {
                                        setReopening(false)
                                    }
                                }}
                            >
                                {reopening ? (
                                    <RefreshCw className="ml-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <RefreshCw className="ml-2 h-4 w-4" />
                                )}
                                إعادة فتح التذكرة
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
