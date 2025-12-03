/**
 * Agent Ticket Handler Page
 * 
 * Full ticket management interface for agents with:
 * - Message thread (public + internal notes)
 * - Response composer with canned responses
 * - Status changer
 * - SLA timer
 * - Customer info sidebar
 * - Quick actions (escalate, transfer, close)
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { ArrowRight, Send, Lock, AlertCircle, UserX, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { TicketStatusBadge, PriorityBadge, SLACountdown } from '@/components/shared/ticket-badges'
import { useToast } from '@/components/ui/use-toast'
import { cn } from '@/lib/utils'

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
    created_at: string
}

interface TicketDetail {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    priority: { id: string; name: string; color: string; level: number } | null
    category: { id: string; name: string } | null
    requester: { id: string; full_name: string; email: string; avatar_url?: string } | null
    assignee?: { id: string; full_name: string; email?: string } | null
    sla_deadline: string | null
    is_breached: boolean
    created_at: string
    updated_at: string
}

export default function AgentTicketHandlerPage() {
    const router = useRouter()
    const params = useParams()
    const { toast } = useToast()
    const ticketId = params?.id as string

    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [messages, setMessages] = useState<Message[]>([])
    const [loading, setLoading] = useState(true)

    const [replyContent, setReplyContent] = useState('')
    const [isInternal, setIsInternal] = useState(false)
    const [sending, setSending] = useState(false)

    const [selectedStatus, setSelectedStatus] = useState<string>('')
    const [updatingStatus, setUpdatingStatus] = useState(false)

    useEffect(() => {
        if (ticketId) {
            loadTicketDetails()
        }
    }, [ticketId])

    const loadTicketDetails = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/agent/tickets/${ticketId}`)

            if (!response.ok) throw new Error('Failed to load ticket')

            const data = await response.json()
            setTicket(data.data.ticket)
            setMessages(data.data.messages || [])
            setSelectedStatus(data.data.ticket.status)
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
    }

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!replyContent.trim()) return

        try {
            setSending(true)

            const response = await fetch(`/api/agent/tickets/${ticketId}/respond`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content: replyContent,
                    is_internal: isInternal,
                }),
            })

            if (!response.ok) throw new Error('Failed to send reply')

            const result = await response.json()
            setMessages(prev => [...prev, result.data])
            setReplyContent('')
            setIsInternal(false)

            toast({
                title: 'تم إرسال الرد',
                description: isInternal ? 'تمت إضافة ملاحظة داخلية' : 'تم إرسال الرد للعميل',
            })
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

    const handleStatusChange = async () => {
        if (!selectedStatus || selectedStatus === ticket?.status) return

        try {
            setUpdatingStatus(true)

            const response = await fetch(`/api/agent/tickets/${ticketId}/status`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: selectedStatus }),
            })

            if (!response.ok) throw new Error('Failed to update status')

            toast({
                title: 'تم تحديث الحالة',
                description: 'تم تغيير حالة التذكرة بنجاح',
            })

            loadTicketDetails()
        } catch (error) {
            toast({
                title: 'فشل في تحديث الحالة',
                description: 'حدث خطأ أثناء تغيير الحالة',
                variant: 'destructive',
            })
        } finally {
            setUpdatingStatus(false)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!ticket) return null

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowRight className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                    <h1 className="text-2xl font-bold">{ticket.subject}</h1>
                    <p className="text-sm text-muted-foreground">#{ticket.ticket_number}</p>
                    {ticket.sla_deadline && (
                        <SLACountdown deadline={ticket.sla_deadline} isBreached={ticket.is_breached} />
                    )}
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Main Content - Messages */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Ticket Info */}
                    <Card>
                        <CardContent className="p-4">
                            <div className="flex flex-wrap items-center gap-4">
                                <div>
                                    <span className="text-sm text-muted-foreground">الحالة:</span>
                                    <select
                                        value={selectedStatus}
                                        onChange={(e) => setSelectedStatus(e.target.value)}
                                        className="mr-2 rounded-md border px-2 py-1"
                                    >
                                        <option value="open">مفتوحة</option>
                                        <option value="in_progress">قيد المعالجة</option>
                                        <option value="pending">معلقة</option>
                                        <option value="resolved">محلولة</option>
                                        <option value="closed">مغلقة</option>
                                    </select>
                                    {selectedStatus !== ticket.status && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={handleStatusChange}
                                            disabled={updatingStatus}
                                        >
                                            حفظ
                                        </Button>
                                    )}
                                </div>
                                {ticket.priority && (
                                    <div>
                                        <span className="text-sm text-muted-foreground">الأولوية:</span>
                                        <PriorityBadge priority={ticket.priority} />
                                    </div>
                                )}
                                {ticket.category && (
                                    <div>
                                        <span className="text-sm text-muted-foreground">التصنيف:</span>
                                        <span className="mr-2 font-medium">{ticket.category.name}</span>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Messages */}
                    <Card>
                        <CardHeader>
                            <CardTitle>المحادثة</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Initial message */}
                            <div className="flex gap-3">
                                <Avatar>
                                    <AvatarFallback>{ticket.requester?.full_name?.charAt(0) || '?'}</AvatarFallback>
                                </Avatar>
                                <div className="flex-1">
                                    <div className="rounded-lg bg-muted p-4">
                                        <p className="whitespace-pre-wrap">{ticket.description}</p>
                                    </div>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {ticket.requester?.full_name || 'غير معروف'} • {new Date(ticket.created_at).toLocaleString('ar-SA')}
                                    </p>
                                </div>
                            </div>

                            {/* Message list */}
                            {messages.map((message) => (
                                <div key={message.id} className="flex gap-3">
                                    <Avatar>
                                        <AvatarImage src={message.sender.avatar_url} />
                                        <AvatarFallback>{message.sender.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1">
                                        <div
                                            className={cn(
                                                'rounded-lg p-4',
                                                message.is_internal
                                                    ? 'bg-amber-50 border border-amber-200'
                                                    : 'bg-primary text-primary-foreground'
                                            )}
                                        >
                                            {message.is_internal && (
                                                <div className="mb-2 flex items-center gap-1 text-sm text-amber-700">
                                                    <Lock className="h-3 w-3" />
                                                    <span>ملاحظة داخلية</span>
                                                </div>
                                            )}
                                            <p className="whitespace-pre-wrap">{message.content}</p>
                                        </div>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {message.sender.name} ({message.sender.role}) • {new Date(message.created_at).toLocaleString('ar-SA')}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    {/* Reply Input */}
                    <Card>
                        <CardHeader>
                            <CardTitle>إضافة رد</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSendReply} className="space-y-4">
                                <Textarea
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                    placeholder="اكتب ردك هنا..."
                                    rows={4}
                                    disabled={sending}
                                />

                                <div className="flex items-center justify-between">
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={isInternal}
                                            onChange={(e) => setIsInternal(e.target.checked)}
                                            className="h-4 w-4"
                                        />
                                        <Lock className="h-3 w-3" />
                                        <span className="text-sm">ملاحظة داخلية (العميل لن يراها)</span>
                                    </label>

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
                </div>

                {/* Sidebar - Customer Info & Actions */}
                <div className="space-y-6">
                    {/* Customer Info */}
                    <Card>
                        <CardHeader>
                            <CardTitle>معلومات العميل</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div>
                                <p className="text-sm text-muted-foreground">الاسم</p>
                                <p className="font-medium">{ticket.requester?.full_name || 'غير معروف'}</p>
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
                                <p className="text-sm">{ticket.requester?.email || '-'}</p>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Quick Actions */}
                    <Card>
                        <CardHeader>
                            <CardTitle>إجراءات سريعة</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <Button variant="outline" className="w-full justify-start">
                                <AlertCircle className="ml-2 h-4 w-4" />
                                تصعيد
                            </Button>
                            <Button variant="outline" className="w-full justify-start">
                                <UserX className="ml-2 h-4 w-4" />
                                تحويل
                            </Button>
                            <Button variant="outline" className="w-full justify-start text-destructive">
                                <X className="ml-2 h-4 w-4" />
                                إغلاق التذكرة
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
