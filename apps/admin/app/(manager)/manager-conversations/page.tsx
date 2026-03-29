/**
 * Conversation Monitoring Page - Redesigned
 * 
 * Full-width conversation list with modal for viewing:
 * - All conversations in a spacious card layout
 * - Click to open conversation in modal
 * - Add internal notes from modal
 * - Filter and search across all conversations
 */

'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { MotionDiv, AnimatePresence } from '@/components/lazy'
import {
    MessageSquare, Search, RefreshCw, ChevronDown,
    Clock, Lock, UserPlus,
    Users, Eye, PenLine, ArrowLeft, Filter, MessageCircle, Tag
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useConversationsRealtime } from '@/lib/hooks/use-ticket-realtime'

interface Conversation {
    id: string
    ticket_id: string
    ticket_number: string
    subject: string
    status: 'active' | 'pending' | 'resolved'
    customer: {
        id: string
        name: string
        email: string
        avatar_url?: string
    }
    assignee?: {
        id: string
        name: string
        team_name?: string
        avatar_url?: string
    }
    team_name?: string
    last_message: string
    last_message_at: string
    message_count: number
    has_unread: boolean
    priority: 'low' | 'medium' | 'high' | 'critical'
}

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

// Status configuration
const statusConfig = {
    active: { label: 'نشطة', color: 'bg-success', textColor: 'text-success', bgLight: 'bg-success/10' },
    pending: { label: 'معلقة', color: 'bg-warning', textColor: 'text-warning', bgLight: 'bg-warning/10' },
    resolved: { label: 'محلولة', color: 'bg-slate-400', textColor: 'text-muted-foreground', bgLight: 'bg-background' },
}

export default function ConversationMonitoringPage() {
    const [conversations, setConversations] = useState<Conversation[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)

    // Modal state
    const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [messages, setMessages] = useState<Message[]>([])
    const [loadingMessages, setLoadingMessages] = useState(false)

    // Filters
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedTeam, setSelectedTeam] = useState<string>('all')
    const [selectedStatus, setSelectedStatus] = useState<string>('all')

    // Internal Note
    const [noteContent, setNoteContent] = useState('')
    const [sendingNote, setSendingNote] = useState(false)

    // Reassignment Dialog
    const [reassignDialogOpen, setReassignDialogOpen] = useState(false)
    const [agents, setAgents] = useState<{ id: string; name: string; email: string; ticket_count: number }[]>([])
    const [loadingAgents, setLoadingAgents] = useState(false)
    const [reassigning, setReassigning] = useState(false)

    // Priority Change Dialog
    const [priorityDialogOpen, setPriorityDialogOpen] = useState(false)
    const [priorities, setPriorities] = useState<{ id: string; name: string; color: string; level: number }[]>([])
    const [loadingPriorities, setLoadingPriorities] = useState(false)
    const [changingPriority, setChangingPriority] = useState(false)

    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Real-time updates for conversations
    useConversationsRealtime(() => loadConversations(true))

    useEffect(() => {
        loadConversations()
    }, [])

    useEffect(() => {
        if (selectedConversation && modalOpen) {
            loadMessages(selectedConversation.id)
        }
    }, [selectedConversation, modalOpen])

    useEffect(() => {
        if (modalOpen) {
            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
            }, 100)
        }
    }, [messages, modalOpen])

    const loadConversations = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/manager/conversations')
            if (!response.ok) {
                throw new Error('Failed to load conversations')
            }
            const data = await response.json()
            setConversations(data.data || [])
        } catch (error) {
            console.error('Error loading conversations:', error)
            setConversations([])
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }

    const loadMessages = async (conversationId: string) => {
        setLoadingMessages(true)
        try {
            const response = await fetch(`/api/manager/conversations/${conversationId}`)
            if (!response.ok) {
                throw new Error('Failed to load messages')
            }
            const data = await response.json()
            // Sort messages chronologically (oldest first) to ensure correct display order
            const sortedMessages = (data.messages || []).sort(
                (a: Message, b: Message) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            )
            setMessages(sortedMessages)
        } catch (error) {
            console.error('Error loading messages:', error)
            setMessages([])
        } finally {
            setLoadingMessages(false)
        }
    }

    const openConversation = (conv: Conversation) => {
        setSelectedConversation(conv)
        setModalOpen(true)
        setNoteContent('')
    }

    const closeModal = () => {
        setModalOpen(false)
        setSelectedConversation(null)
        setMessages([])
        setNoteContent('')
    }

    const sendInternalNote = async () => {
        if (!noteContent.trim() || !selectedConversation) return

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
                await fetch(`/api/manager/conversations/${selectedConversation.id}/note`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content: noteContent })
                })
            } catch {
                // API not implemented
            }
        } finally {
            setSendingNote(false)
        }
    }

    const loadAgents = async () => {
        setLoadingAgents(true)
        try {
            const response = await fetch('/api/manager/team')
            if (response.ok) {
                const data = await response.json()
                // Get ticket counts for each agent
                const agentsWithCounts = await Promise.all(
                    (data.data || []).map(async (agent: { id: string; full_name?: string; email: string; avatar_url?: string }) => {
                        try {
                            const countResponse = await fetch(`/api/manager/tickets?assignee=${agent.id}&page=1&limit=1`)
                            const countData = await countResponse.json()
                            return {
                                id: agent.id,
                                name: agent.full_name || agent.email,
                                email: agent.email,
                                ticket_count: countData.meta?.total || 0
                            }
                        } catch {
                            return {
                                id: agent.id,
                                name: agent.full_name || agent.email,
                                email: agent.email,
                                ticket_count: 0
                            }
                        }
                    })
                )
                setAgents(agentsWithCounts.sort((a, b) => a.ticket_count - b.ticket_count))
            }
        } catch (error) {
            console.error('Error loading agents:', error)
        } finally {
            setLoadingAgents(false)
        }
    }

    const loadPriorities = async () => {
        setLoadingPriorities(true)
        try {
            const response = await fetch('/api/manager/priorities')
            if (response.ok) {
                const data = await response.json()
                setPriorities(data.data || [])
            }
        } catch (error) {
            console.error('Error loading priorities:', error)
        } finally {
            setLoadingPriorities(false)
        }
    }

    const reassignTicket = async (agentId: string) => {
        if (!selectedConversation) return

        setReassigning(true)
        try {
            // TODO: Implement actual API call with agentId
            console.log('Reassigning to agent:', agentId)
            await new Promise(resolve => setTimeout(resolve, 1000))
            setReassignDialogOpen(false)
            loadConversations(true)
        } catch (error) {
            console.error('Error reassigning ticket:', error)
        } finally {
            setReassigning(false)
        }
    }

    const changePriority = async (priorityId: string) => {
        if (!selectedConversation) return

        // Get old and new priority names for the message
        const oldPriority = selectedConversation.priority
        const newPriority = priorities.find(p => p.id === priorityId)

        if (!newPriority) return

        setChangingPriority(true)
        try {
            // TODO: Implement actual API call
            await new Promise(resolve => setTimeout(resolve, 1000))

            // Add system message to conversation showing priority change
            const priorityLabels: Record<string, string> = {
                'critical': 'حرج',
                'high': 'عالي',
                'medium': 'متوسط',
                'low': 'منخفض'
            }

            const oldPriorityLabel = priorityLabels[oldPriority?.toLowerCase()] || oldPriority
            const newPriorityLabel = priorityLabels[newPriority.name.toLowerCase()] || newPriority.name

            const systemMessage: Message = {
                id: `priority_change_${Date.now()}`,
                content: `تم تغيير الأولوية من "${oldPriorityLabel}" إلى "${newPriorityLabel}"`,
                is_internal: false,
                sender: {
                    id: 'system',
                    name: 'النظام',
                    role: 'manager',
                },
                created_at: new Date().toISOString()
            }

            // Add the system message to the messages list
            setMessages(prev => [...prev, systemMessage])

            setPriorityDialogOpen(false)
            loadConversations(true)
        } catch (error) {
            console.error('Error changing priority:', error)
        } finally {
            setChangingPriority(false)
        }
    }

    // Get unique values for filters
    const uniqueTeams = useMemo(() => {
        const teams = new Set(conversations.map(c => c.team_name).filter(Boolean))
        return Array.from(teams) as string[]
    }, [conversations])

    // Filter conversations
    const filteredConversations = useMemo(() => {
        return conversations.filter(conv => {
            if (searchQuery) {
                const query = searchQuery.toLowerCase()
                if (!conv.subject.toLowerCase().includes(query) &&
                    !conv.customer.name.toLowerCase().includes(query) &&
                    !conv.ticket_number.toLowerCase().includes(query)) {
                    return false
                }
            }

            if (selectedTeam !== 'all' && conv.team_name !== selectedTeam) {
                return false
            }

            if (selectedStatus !== 'all' && conv.status !== selectedStatus) {
                return false
            }

            return true
        })
    }, [conversations, searchQuery, selectedTeam, selectedStatus])

    // Stats
    const stats = useMemo(() => ({
        total: conversations.length,
        active: conversations.filter(c => c.status === 'active').length,
        pending: conversations.filter(c => c.status === 'pending').length,
        unread: conversations.filter(c => c.has_unread).length,
    }), [conversations])

    const formatTime = (dateStr: string) => {
        const date = new Date(dateStr)
        const now = new Date()
        const diff = now.getTime() - date.getTime()
        const minutes = Math.floor(diff / 60000)
        const hours = Math.floor(minutes / 60)

        if (minutes < 1) return 'الآن'
        if (minutes < 60) return `منذ ${minutes} دقيقة`
        if (hours < 24) return `منذ ${hours} ساعة`
        return date.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' })
    }

    if (loading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <MotionDiv
            className="space-y-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
                        <MessageSquare className="h-8 w-8 text-primary" />
                        مراقبة المحادثات
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        متابعة جميع محادثات الفريق وإضافة ملاحظات داخلية
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => loadConversations(true)}
                    disabled={refreshing}
                    className="gap-2"
                >
                    <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                    تحديث
                </Button>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Card className="bg-gradient-to-br from-primary/10 to-transparent border-primary/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">إجمالي المحادثات</p>
                                <p className="text-2xl font-bold text-primary">{stats.total}</p>
                            </div>
                            <MessageCircle className="h-8 w-8 text-primary/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-success/10 to-transparent border-success/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">نشطة الآن</p>
                                <p className="text-2xl font-bold text-success">{stats.active}</p>
                            </div>
                            <MessageSquare className="h-8 w-8 text-success/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-warning/10 to-transparent border-warning/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">معلقة</p>
                                <p className="text-2xl font-bold text-warning">{stats.pending}</p>
                            </div>
                            <Clock className="h-8 w-8 text-warning/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-destructive/10 to-transparent border-destructive/30">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">غير مقروءة</p>
                                <p className="text-2xl font-bold text-destructive">{stats.unread}</p>
                            </div>
                            <div className="relative">
                                <MessageSquare className="h-8 w-8 text-destructive/50" />
                                {stats.unread > 0 && (
                                    <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-destructive animate-pulse" />
                                )}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-4">
                        {/* Search */}
                        <div className="relative flex-1 min-w-[250px]">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث بالموضوع، اسم العميل، أو رقم التذكرة..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        {/* Team Filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Users className="h-4 w-4" />
                                    {selectedTeam === 'all' ? 'كل الفرق' : selectedTeam}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem onClick={() => setSelectedTeam('all')}>
                                    كل الفرق
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {uniqueTeams.map(team => (
                                    <DropdownMenuItem key={team} onClick={() => setSelectedTeam(team)}>
                                        {team}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Status Filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Filter className="h-4 w-4" />
                                    {selectedStatus === 'all' ? 'كل الحالات' : statusConfig[selectedStatus as keyof typeof statusConfig]?.label}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem onClick={() => setSelectedStatus('all')}>
                                    كل الحالات
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {Object.entries(statusConfig).map(([key, cfg]) => (
                                    <DropdownMenuItem key={key} onClick={() => setSelectedStatus(key)}>
                                        <span className={cn('mr-2 h-2 w-2 rounded-full', cfg.color)} />
                                        {cfg.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </CardContent>
            </Card>

            {/* Results count */}
            <div className="text-sm text-muted-foreground">
                عرض {filteredConversations.length} من {conversations.length} محادثة
            </div>

            {/* Conversations Grid */}
            {filteredConversations.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-16">
                        <MessageSquare className="h-16 w-16 text-muted-foreground/30 mb-4" />
                        <p className="text-lg font-medium">لا توجد محادثات</p>
                        <p className="text-sm text-muted-foreground">جرب تغيير الفلاتر</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <AnimatePresence mode="popLayout">
                        {filteredConversations.map((conv, index) => (
                            <MotionDiv
                                key={conv.id}
                                layout
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ delay: index * 0.05 }}
                            >
                                <Card
                                    className={cn(
                                        'cursor-pointer transition-all hover:shadow-card-soft hover:-translate-y-1',
                                        conv.has_unread && 'ring-2 ring-primary/50'
                                    )}
                                    onClick={() => openConversation(conv)}
                                >
                                    <CardContent className="p-5">
                                        {/* Header */}
                                        <div className="flex items-start gap-3 mb-4">
                                            <div className="relative">
                                                <Avatar className="h-12 w-12">
                                                    <AvatarImage src={conv.customer.avatar_url} />
                                                    <AvatarFallback className="bg-primary/10 text-primary text-lg">
                                                        {conv.customer.name.charAt(0)}
                                                    </AvatarFallback>
                                                </Avatar>
                                                {conv.has_unread && (
                                                    <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                                                        <span className="text-[10px] text-primary-foreground font-bold">!</span>
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between mb-1">
                                                    <h3 className="font-semibold truncate">{conv.customer.name}</h3>
                                                    <span className="text-xs text-muted-foreground">{formatTime(conv.last_message_at)}</span>
                                                </div>
                                                <p className="text-sm text-muted-foreground">#{conv.ticket_number}</p>
                                            </div>
                                        </div>

                                        {/* Subject */}
                                        <p className="font-medium text-sm mb-2 line-clamp-1">{conv.subject}</p>

                                        {/* Last Message */}
                                        <p className="text-sm text-muted-foreground line-clamp-2 mb-4 min-h-[40px]">
                                            {conv.last_message}
                                        </p>

                                        {/* Footer */}
                                        <div className="flex items-center justify-between pt-3 border-t">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="outline" className={cn('text-xs', statusConfig[conv.status].bgLight)}>
                                                    <span className={cn('mr-1.5 h-2 w-2 rounded-full', statusConfig[conv.status].color)} />
                                                    {statusConfig[conv.status].label}
                                                </Badge>
                                                <Badge variant="secondary" className="text-xs">
                                                    {conv.message_count} رسالة
                                                </Badge>
                                            </div>
                                            {conv.assignee && (
                                                <div className="text-left">
                                                    <p className="text-xs font-medium">{conv.assignee.name}</p>
                                                    <p className="text-xs text-primary">{conv.team_name}</p>
                                                </div>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            </MotionDiv>
                        ))}
                    </AnimatePresence>
                </div>
            )}

            {/* Conversation Modal */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0 gap-0">
                    {selectedConversation && (
                        <>
                            {/* Modal Header */}
                            <DialogHeader className="p-6 pb-4 border-b shrink-0">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-4">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={closeModal}
                                            className="shrink-0"
                                        >
                                            <ArrowLeft className="h-5 w-5" />
                                        </Button>
                                        <Avatar className="h-12 w-12">
                                            <AvatarImage src={selectedConversation.customer.avatar_url} />
                                            <AvatarFallback className="bg-primary/10 text-primary">
                                                {selectedConversation.customer.name.charAt(0)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <DialogTitle className="text-xl">
                                                {selectedConversation.customer.name}
                                            </DialogTitle>
                                            <p className="text-sm text-muted-foreground">
                                                #{selectedConversation.ticket_number} • {selectedConversation.subject}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {selectedConversation.assignee && (
                                            <div className="text-left">
                                                <p className="text-xs text-muted-foreground">الوكيل المعين</p>
                                                <p className="text-sm font-medium">{selectedConversation.assignee.name}</p>
                                                <p className="text-xs text-primary">{selectedConversation.team_name}</p>
                                            </div>
                                        )}
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="outline" size="sm">
                                                    إجراءات
                                                    <ChevronDown className="h-4 w-4 mr-2" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>إجراءات المدير</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => {
                                                    if (selectedConversation) {
                                                        window.open(`/tickets/${selectedConversation.ticket_id}`, '_blank')
                                                    }
                                                }}>
                                                    <Eye className="ml-2 h-4 w-4" />
                                                    عرض التذكرة
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => {
                                                    setReassignDialogOpen(true)
                                                    loadAgents()
                                                }}>
                                                    <UserPlus className="ml-2 h-4 w-4" />
                                                    إعادة تعيين
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => {
                                                    setPriorityDialogOpen(true)
                                                    loadPriorities()
                                                }}>
                                                    <Tag className="ml-2 h-4 w-4" />
                                                    تغيير الأولوية
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                            </DialogHeader>

                            {/* Messages Area */}
                            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-muted/20">
                                {loadingMessages ? (
                                    <div className="flex items-center justify-center h-full">
                                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                                    </div>
                                ) : messages.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-center">
                                        <MessageSquare className="h-12 w-12 text-muted-foreground/30 mb-3" />
                                        <p className="text-sm font-medium text-muted-foreground">لا توجد رسائل بعد</p>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            أضف ملاحظة داخلية لبدء المحادثة
                                        </p>
                                        {selectedConversation.subject && (
                                            <div className="mt-4 p-3 bg-muted/50 rounded-lg max-w-md">
                                                <p className="text-xs text-muted-foreground mb-1">موضوع التذكرة:</p>
                                                <p className="text-sm">{selectedConversation.subject}</p>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        {messages.map((message) => {
                                            // Check if this is a system message (priority change, etc.)
                                            const isSystemMessage = message.sender.id === 'system'

                                            // Render system messages as dividers
                                            if (isSystemMessage) {
                                                return (
                                                    <MotionDiv
                                                        key={message.id}
                                                        initial={{ opacity: 0, y: 10 }}
                                                        animate={{ opacity: 1, y: 0 }}
                                                        className="flex items-center gap-3 my-4"
                                                    >
                                                        <div className="flex-1 border-t border-muted" />
                                                        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 dark:bg-primary/30 border border-primary/30 dark:border-primary">
                                                            <Tag className="h-4 w-4 text-primary dark:text-primary" />
                                                            <span className="text-sm font-medium text-primary dark:text-primary">
                                                                {message.content}
                                                            </span>
                                                        </div>
                                                        <div className="flex-1 border-t border-muted" />
                                                    </MotionDiv>
                                                )
                                            }

                                            // Regular messages
                                            return (
                                                <MotionDiv
                                                    key={message.id}
                                                    initial={{ opacity: 0, y: 10 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    className={cn(
                                                        'flex gap-3',
                                                        message.sender.role === 'customer' ? 'flex-row' : 'flex-row-reverse'
                                                    )}
                                                >
                                                    <Avatar className="h-10 w-10 shrink-0">
                                                        <AvatarImage src={message.sender.avatar_url} />
                                                        <AvatarFallback className={cn(
                                                            'text-sm',
                                                            message.sender.role === 'customer'
                                                                ? 'bg-muted text-muted-foreground'
                                                                : 'bg-primary/10 text-primary'
                                                        )}>
                                                            {message.sender.name.charAt(0)}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className={cn(
                                                        'max-w-[70%]',
                                                        message.sender.role !== 'customer' && 'text-left'
                                                    )}>
                                                        <div className={cn(
                                                            'rounded-2xl p-4',
                                                            message.is_internal
                                                                ? 'bg-warning/10 dark:bg-warning/30 border-2 border-warning/30 dark:border-warning'
                                                                : message.sender.role === 'customer'
                                                                    ? 'bg-card text-card-foreground dark:bg-card shadow-sm'
                                                                    : 'bg-primary text-primary-foreground'
                                                        )}>
                                                            {message.is_internal && (
                                                                <div className="flex items-center gap-1 mb-2 text-xs text-warning dark:text-warning font-medium">
                                                                    <Lock className="h-3 w-3" />
                                                                    <span>ملاحظة داخلية - لا يراها العميل</span>
                                                                </div>
                                                            )}
                                                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
                                                        </div>
                                                        <div className={cn(
                                                            'flex items-center gap-2 mt-2 text-xs text-muted-foreground px-2',
                                                            message.sender.role !== 'customer' && 'justify-start'
                                                        )}>
                                                            <span className="font-medium">{message.sender.name}</span>
                                                            <span>•</span>
                                                            <span>{formatTime(message.created_at)}</span>
                                                        </div>
                                                    </div>
                                                </MotionDiv>
                                            )
                                        })}
                                        <div ref={messagesEndRef} />
                                    </>
                                )}
                            </div>

                            {/* Internal Note Input */}
                            <div className="p-4 border-t bg-warning/10 dark:bg-warning/30 shrink-0">
                                <div className="flex items-center gap-2 mb-3">
                                    <Lock className="h-4 w-4 text-warning" />
                                    <span className="text-sm font-medium text-warning dark:text-warning">
                                        إضافة ملاحظة داخلية (لا يراها العميل)
                                    </span>
                                </div>
                                <div className="flex gap-3">
                                    <Textarea
                                        value={noteContent}
                                        onChange={(e) => setNoteContent(e.target.value)}
                                        placeholder="اكتب ملاحظة داخلية للفريق..."
                                        className="min-h-[80px] resize-none bg-card text-card-foreground dark:bg-background"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                                sendInternalNote()
                                            }
                                        }}
                                    />
                                    <Button
                                        onClick={sendInternalNote}
                                        disabled={!noteContent.trim() || sendingNote}
                                        className="self-end h-12 px-6"
                                    >
                                        {sendingNote ? (
                                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                        ) : (
                                            <>
                                                <PenLine className="h-4 w-4 ml-2" />
                                                إضافة
                                            </>
                                        )}
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground mt-2">
                                    اضغط Ctrl+Enter للإرسال السريع
                                </p>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Reassignment Dialog */}
            <Dialog open={reassignDialogOpen} onOpenChange={setReassignDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>إعادة تعيين التذكرة</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                        {loadingAgents ? (
                            <div className="flex items-center justify-center py-8">
                                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                            </div>
                        ) : agents.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                لا يوجد موظفون متاحون
                            </div>
                        ) : (
                            <div className="grid gap-3 max-h-[400px] overflow-y-auto">
                                {agents.map((agent) => (
                                    <button
                                        key={agent.id}
                                        onClick={() => reassignTicket(agent.id)}
                                        disabled={reassigning}
                                        className={cn(
                                            "flex items-center justify-between p-4 rounded-lg border-2 transition-all",
                                            "hover:border-primary hover:bg-primary/5",
                                            "disabled:opacity-50 disabled:cursor-not-allowed"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold">
                                                {agent.name.charAt(0)}
                                            </div>
                                            <div className="text-right">
                                                <p className="font-medium">{agent.name}</p>
                                                <p className="text-sm text-muted-foreground">{agent.email}</p>
                                            </div>
                                        </div>
                                        <div className="text-left">
                                            <div className="flex items-center gap-2">
                                                <Badge variant={agent.ticket_count > 10 ? "destructive" : agent.ticket_count > 5 ? "secondary" : "default"}>
                                                    {agent.ticket_count} تذكرة
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-muted-foreground mt-1">
                                                {agent.ticket_count === 0 ? 'متاح' : agent.ticket_count < 5 ? 'حمل منخفض' : agent.ticket_count < 10 ? 'حمل متوسط' : 'حمل مرتفع'}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Priority Change Dialog */}
            <Dialog open={priorityDialogOpen} onOpenChange={setPriorityDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>تغيير الأولوية</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        {loadingPriorities ? (
                            <div className="flex items-center justify-center py-8">
                                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                            </div>
                        ) : priorities.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                لا توجد أولويات متاحة
                            </div>
                        ) : (
                            priorities.map((priority) => {
                                const labels: Record<string, string> = {
                                    'critical': 'حرج',
                                    'high': 'عالي',
                                    'medium': 'متوسط',
                                    'low': 'منخفض'
                                }
                                const label = labels[priority.name.toLowerCase()] || priority.name

                                return (
                                    <button
                                        key={priority.id}
                                        onClick={() => changePriority(priority.id)}
                                        disabled={changingPriority}
                                        className={cn(
                                            "w-full flex items-center justify-between p-4 rounded-lg border-2 transition-all",
                                            "hover:border-primary hover:bg-primary/5",
                                            "disabled:opacity-50 disabled:cursor-not-allowed"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div
                                                className={cn("h-4 w-4 rounded-full")}
                                                style={{ backgroundColor: priority.color || '#64748b' }}
                                            />
                                            <span className="font-medium">{label}</span>
                                        </div>
                                        <Badge variant="outline">
                                            مستوى {priority.level}
                                        </Badge>
                                    </button>
                                )
                            })
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </MotionDiv>
    )
}
