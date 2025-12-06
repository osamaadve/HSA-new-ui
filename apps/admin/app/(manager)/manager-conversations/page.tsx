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
import { motion, AnimatePresence } from 'framer-motion'
import {
    MessageSquare, Search, RefreshCw, ChevronDown,
    User, Clock, Lock, Send, ArrowRight, UserPlus, AlertTriangle,
    Users, Eye, PenLine, X, ArrowLeft, Filter, MessageCircle
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
    active: { label: 'نشطة', color: 'bg-emerald-500', textColor: 'text-emerald-600', bgLight: 'bg-emerald-50' },
    pending: { label: 'معلقة', color: 'bg-amber-500', textColor: 'text-amber-600', bgLight: 'bg-amber-50' },
    resolved: { label: 'محلولة', color: 'bg-slate-400', textColor: 'text-slate-600', bgLight: 'bg-slate-50' },
}

const priorityConfig = {
    low: { label: 'منخفضة', color: 'bg-slate-500' },
    medium: { label: 'متوسطة', color: 'bg-blue-500' },
    high: { label: 'عالية', color: 'bg-orange-500' },
    critical: { label: 'حرجة', color: 'bg-rose-500' },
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

    const messagesEndRef = useRef<HTMLDivElement>(null)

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

            try {
                const response = await fetch('/api/manager/conversations')
                if (response.ok) {
                    const data = await response.json()
                    setConversations(data.data || [])
                    return
                }
            } catch {
                // API not implemented
            }

            setConversations(generateMockConversations())
        } catch (error) {
            console.error('Error loading conversations:', error)
            setConversations(generateMockConversations())
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }

    const loadMessages = async (conversationId: string) => {
        setLoadingMessages(true)
        try {
            try {
                const response = await fetch(`/api/manager/conversations/${conversationId}`)
                if (response.ok) {
                    const data = await response.json()
                    setMessages(data.messages || [])
                    return
                }
            } catch {
                // API not implemented
            }

            setMessages(generateMockMessages())
        } catch (error) {
            console.error('Error loading messages:', error)
            setMessages(generateMockMessages())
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
        <motion.div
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
                <Card className="bg-gradient-to-br from-blue-500/10 to-transparent border-blue-200/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">إجمالي المحادثات</p>
                                <p className="text-2xl font-bold text-blue-600">{stats.total}</p>
                            </div>
                            <MessageCircle className="h-8 w-8 text-blue-500/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-emerald-500/10 to-transparent border-emerald-200/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">نشطة الآن</p>
                                <p className="text-2xl font-bold text-emerald-600">{stats.active}</p>
                            </div>
                            <MessageSquare className="h-8 w-8 text-emerald-500/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-amber-500/10 to-transparent border-amber-200/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">معلقة</p>
                                <p className="text-2xl font-bold text-amber-600">{stats.pending}</p>
                            </div>
                            <Clock className="h-8 w-8 text-amber-500/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-rose-500/10 to-transparent border-rose-200/50">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">غير مقروءة</p>
                                <p className="text-2xl font-bold text-rose-600">{stats.unread}</p>
                            </div>
                            <div className="relative">
                                <MessageSquare className="h-8 w-8 text-rose-500/50" />
                                {stats.unread > 0 && (
                                    <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-rose-500 animate-pulse" />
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
                            <motion.div
                                key={conv.id}
                                layout
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ delay: index * 0.05 }}
                            >
                                <Card
                                    className={cn(
                                        'cursor-pointer transition-all hover:shadow-lg hover:-translate-y-1',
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
                            </motion.div>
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
                                                <DropdownMenuItem>
                                                    <Eye className="ml-2 h-4 w-4" />
                                                    عرض التذكرة
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>
                                                    <UserPlus className="ml-2 h-4 w-4" />
                                                    إعادة تعيين
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>
                                                    <ArrowRight className="ml-2 h-4 w-4" />
                                                    تولي المحادثة
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="text-orange-600">
                                                    <AlertTriangle className="ml-2 h-4 w-4" />
                                                    تصعيد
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
                                ) : (
                                    <>
                                        {messages.map((message) => (
                                            <motion.div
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
                                                            ? 'bg-amber-100 dark:bg-amber-900/30 border-2 border-amber-300 dark:border-amber-700'
                                                            : message.sender.role === 'customer'
                                                                ? 'bg-white dark:bg-card shadow-sm'
                                                                : 'bg-primary text-primary-foreground'
                                                    )}>
                                                        {message.is_internal && (
                                                            <div className="flex items-center gap-1 mb-2 text-xs text-amber-700 dark:text-amber-400 font-medium">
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
                                            </motion.div>
                                        ))}
                                        <div ref={messagesEndRef} />
                                    </>
                                )}
                            </div>

                            {/* Internal Note Input */}
                            <div className="p-4 border-t bg-amber-50/80 dark:bg-amber-900/20 shrink-0">
                                <div className="flex items-center gap-2 mb-3">
                                    <Lock className="h-4 w-4 text-amber-600" />
                                    <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
                                        إضافة ملاحظة داخلية (لا يراها العميل)
                                    </span>
                                </div>
                                <div className="flex gap-3">
                                    <Textarea
                                        value={noteContent}
                                        onChange={(e) => setNoteContent(e.target.value)}
                                        placeholder="اكتب ملاحظة داخلية للفريق..."
                                        className="min-h-[80px] resize-none bg-white dark:bg-background"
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
        </motion.div>
    )
}

// Generate mock conversations
function generateMockConversations(): Conversation[] {
    const teams = ['فريق الدعم الفني', 'فريق المبيعات', 'فريق الاستفسارات']
    const agents = ['أحمد محمد', 'سارة علي', 'محمد خالد', 'فاطمة أحمد']
    const customers = ['عبدالله السعيد', 'نورة الأحمد', 'خالد العتيبي', 'مريم الشمري', 'سعود الدوسري', 'هند المالكي', 'فيصل القحطاني', 'لمياء السبيعي']
    const subjects = [
        'مشكلة في تسجيل الدخول',
        'استفسار عن الفاتورة',
        'طلب استرداد مبلغ',
        'مشكلة تقنية في التطبيق',
        'تحديث بيانات الحساب',
        'استفسار عن الخدمات',
        'شكوى من جودة الخدمة',
        'طلب ترقية الاشتراك'
    ]
    const lastMessages = [
        'شكراً لتواصلكم، سأتحقق من المشكلة',
        'تم حل المشكلة، هل تحتاج مساعدة أخرى؟',
        'أرجو إرسال رقم الطلب للتحقق',
        'تم إرسال رابط إعادة تعيين كلمة المرور',
        'سأقوم بتحويل طلبك للقسم المختص',
        'مرحباً، كيف يمكنني مساعدتك؟',
        'هل يمكنك تزويدي بمزيد من التفاصيل؟',
        'تم معالجة طلبك بنجاح'
    ]

    return Array.from({ length: 12 }, (_, i) => ({
        id: `conv-${i + 1}`,
        ticket_id: `ticket-${i + 1}`,
        ticket_number: `TKT-${1000 + i}`,
        subject: subjects[i % subjects.length],
        status: (['active', 'active', 'active', 'pending', 'pending', 'resolved'] as const)[i % 6],
        customer: {
            id: `customer-${i}`,
            name: customers[i % customers.length],
            email: `customer${i}@example.com`
        },
        assignee: {
            id: `agent-${i % agents.length}`,
            name: agents[i % agents.length],
            team_name: teams[i % teams.length]
        },
        team_name: teams[i % teams.length],
        last_message: lastMessages[i % lastMessages.length],
        last_message_at: new Date(Date.now() - i * 1800000 * (i + 1)).toISOString(),
        message_count: 3 + Math.floor(Math.random() * 12),
        has_unread: i < 4,
        priority: (['low', 'medium', 'medium', 'high', 'critical'] as const)[i % 5]
    }))
}

// Generate mock messages
function generateMockMessages(): Message[] {
    return [
        {
            id: 'msg-1',
            content: 'مرحباً، لدي مشكلة في تسجيل الدخول للنظام. حاولت عدة مرات لكن لا تعمل. أرجو المساعدة.',
            is_internal: false,
            sender: { id: 'customer-1', name: 'عبدالله السعيد', role: 'customer' },
            created_at: new Date(Date.now() - 3600000 * 2).toISOString()
        },
        {
            id: 'msg-2',
            content: 'أهلاً وسهلاً عبدالله، أنا أحمد من فريق الدعم الفني. سأكون سعيداً بمساعدتك. هل يمكنك إخباري برسالة الخطأ التي تظهر لك؟',
            is_internal: false,
            sender: { id: 'agent-1', name: 'أحمد محمد', role: 'agent' },
            created_at: new Date(Date.now() - 3600000 * 1.5).toISOString()
        },
        {
            id: 'msg-3',
            content: 'تم التحقق من الحساب في النظام - هذا عميل VIP ويجب إعطاء أولوية عالية. حسابه مفعل وليس هناك مشاكل من طرفنا.',
            is_internal: true,
            sender: { id: 'agent-1', name: 'أحمد محمد', role: 'agent' },
            created_at: new Date(Date.now() - 3600000 * 1.4).toISOString()
        },
        {
            id: 'msg-4',
            content: 'تظهر رسالة "كلمة المرور غير صحيحة" رغم أنني متأكد تماماً من كلمة المرور. استخدمتها أمس بدون مشاكل.',
            is_internal: false,
            sender: { id: 'customer-1', name: 'عبدالله السعيد', role: 'customer' },
            created_at: new Date(Date.now() - 3600000).toISOString()
        },
        {
            id: 'msg-5',
            content: 'شكراً لتوضيحك. قمت بإرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني المسجل. يرجى التحقق من البريد الوارد والبريد المزعج، وإعلامي فور استلامه.',
            is_internal: false,
            sender: { id: 'agent-1', name: 'أحمد محمد', role: 'agent' },
            created_at: new Date(Date.now() - 1800000).toISOString()
        },
        {
            id: 'msg-6',
            content: 'تم إرسال الرابط بنجاح. في انتظار رد العميل.',
            is_internal: true,
            sender: { id: 'agent-1', name: 'أحمد محمد', role: 'agent' },
            created_at: new Date(Date.now() - 1700000).toISOString()
        }
    ]
}
