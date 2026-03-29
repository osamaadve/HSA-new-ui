'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  MessageSquare, Search, RefreshCw, ChevronDown, ChevronLeft, ChevronRight,
  Bot, User, Shield, Send, Filter, MessageCircle, Phone,
  Instagram, Music2, ArrowLeft, Loader2, CheckCheck, Check, AlertTriangle,
  Eye, Wifi, WifiOff,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  useAIConversationListRealtime,
  useAIConversationDetailRealtime,
  AIConversationMessage,
  AIConversation,
} from '@/lib/hooks/use-ai-conversation-realtime'

// =====================================================
// TYPES
// =====================================================

interface Conversation {
  session_id: string
  channel: string
  started_at: string
  last_message_at: string
  ended_at: string | null
  contact_id: string
  contact_name: string | null
  platform_identifier: string | null
  auth_status: string
  linked_user_id: string | null
  contact_total_messages: number
  contact_avatar_url: string | null
  contact_username: string | null
  session_message_count: number
  last_message_content: string | null
  last_message_role: string | null
  is_active: boolean
  mode?: string
  mode_changed_at?: string | null
  mode_changed_by?: string | null
  tags?: Array<{ id: string; name: string; color: string }>
}

interface ConversationDetail extends Conversation {
  contact_total_sessions: number
  linked_user_name: string | null
  linked_user_email: string | null
}

interface Message {
  id: string
  session_id: string
  role: string
  content: string
  channel: string
  delivery_status: string | null
  external_message_id: string | null
  agent_id: string | null
  sources: unknown
  metadata: Record<string, unknown> | null
  feedback: string | null
  created_at: string
}

// =====================================================
// PLATFORM CONFIG
// =====================================================

const platformConfig: Record<string, {
  icon: typeof MessageCircle
  color: string
  bgColor: string
  borderColor: string
  label: string
}> = {
  whatsapp: { icon: Phone, color: 'text-success', bgColor: 'bg-success/10 dark:bg-success/30', borderColor: 'border-success/30 dark:border-success', label: 'واتساب' },
  messenger: { icon: MessageCircle, color: 'text-primary', bgColor: 'bg-primary/10 dark:bg-primary/30', borderColor: 'border-primary/30 dark:border-primary', label: 'ماسنجر' },
  instagram: { icon: Instagram, color: 'text-primary', bgColor: 'bg-primary/10 dark:bg-primary/30', borderColor: 'border-primary/30 dark:border-primary', label: 'انستغرام' },
  telegram: { icon: Send, color: 'text-primary', bgColor: 'bg-primary/10 dark:bg-primary/30', borderColor: 'border-primary/30 dark:border-primary', label: 'تليجرام' },
  tiktok: { icon: Music2, color: 'text-foreground dark:text-muted-foreground/50', bgColor: 'bg-background /30', borderColor: 'border-border dark:border-foreground/70', label: 'تيك توك' },
}

function PlatformIcon({ channel, className }: { channel: string; className?: string }) {
  const config = platformConfig[channel]
  if (!config) return <MessageSquare className={className} />
  const Icon = config.icon
  return <Icon className={cn(className, config.color)} />
}

function PlatformBadge({ channel }: { channel: string }) {
  const config = platformConfig[channel]
  if (!config) return <Badge variant="secondary">{channel}</Badge>
  return (
    <Badge variant="outline" className={cn('gap-1.5 font-medium', config.bgColor, config.borderColor)}>
      <PlatformIcon channel={channel} className="h-3 w-3" />
      {config.label}
    </Badge>
  )
}

function DeliveryStatusIcon({ status }: { status: string | null }) {
  switch (status) {
    case 'read': return <CheckCheck className="h-3.5 w-3.5 text-primary" />
    case 'delivered': return <CheckCheck className="h-3.5 w-3.5 text-muted-foreground" />
    case 'sent': return <Check className="h-3.5 w-3.5 text-muted-foreground" />
    case 'failed': return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
    default: return null
  }
}

// =====================================================
// MAIN PAGE (READ-ONLY FOR AGENTS)
// =====================================================

export default function AgentAIConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedChannel, setSelectedChannel] = useState<string>('all')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [selectedConversation, setSelectedConversation] = useState<ConversationDetail | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Refs for real-time callbacks (avoids stale closure issues)
  const selectedConvRef = useRef(selectedConversation)
  selectedConvRef.current = selectedConversation
  const loadConversationsRef = useRef<typeof loadConversations | null>(null)

  // Real-time updates for conversation list
  const { isConnected } = useAIConversationListRealtime(
    useCallback(() => {
      loadConversationsRef.current?.(true)
    }, []),
    {
      onNewMessageForList: useCallback((message: AIConversationMessage) => {
        const sessionId = message.session_id
        if (!sessionId) return
        setConversations(prev => {
          const idx = prev.findIndex(c => c.session_id === sessionId)
          if (idx === -1) return prev
          const updated = [...prev]
          updated[idx] = {
            ...updated[idx],
            last_message_content: message.content,
            last_message_role: message.role,
            last_message_at: message.created_at,
            session_message_count: updated[idx].session_message_count + 1,
          }
          // Re-sort by last_message_at descending
          updated.sort((a, b) =>
            new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
          )
          return updated
        })
      }, []),
      onSessionUpdateForList: useCallback((newSession: Partial<AIConversation>) => {
        const sessionId = newSession.session_id
        if (!sessionId) return
        setConversations(prev => {
          const idx = prev.findIndex(c => c.session_id === sessionId)
          if (idx === -1) return prev
          const updated = [...prev]
          updated[idx] = {
            ...updated[idx],
            ...(newSession.last_message_at && { last_message_at: newSession.last_message_at }),
            ...(newSession.mode && { mode: newSession.mode }),
            ...(newSession.ended_at !== undefined && { ended_at: newSession.ended_at }),
            ...(newSession.is_active !== undefined && { is_active: newSession.is_active }),
          }
          updated.sort((a, b) =>
            new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
          )
          return updated
        })
      }, []),
      enableToasts: false, // Agents get read-only view, fewer toasts
    }
  )

  // Real-time updates for conversation detail (when modal is open)
  useAIConversationDetailRealtime(
    selectedConversation?.session_id || '',
    {
      onNewMessage: useCallback((message: AIConversationMessage) => {
        const currentConv = selectedConvRef.current
        if (currentConv && message.session_id === currentConv.session_id) {
          setMessages(prev => {
            if (prev.some(m => m.id === message.id)) return prev
            return [...prev, message as Message]
          })
        }
      }, []),
      onDeliveryStatusChange: useCallback((messageId: string, status: string) => {
        setMessages(prev => prev.map(m =>
          m.id === messageId ? { ...m, delivery_status: status } : m
        ))
      }, []),
      enableToasts: false,
    }
  )

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 400)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => { setPage(1) }, [selectedChannel, debouncedSearch])

  const loadConversations = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      const params = new URLSearchParams()
      if (selectedChannel !== 'all') params.set('channel', selectedChannel)
      if (debouncedSearch) params.set('search', debouncedSearch)
      params.set('page', page.toString())
      params.set('limit', '30')
      const response = await fetch(`/api/agent/social-conversations?${params}`)
      if (!response.ok) throw new Error('Failed to load')
      const data = await response.json()
      setConversations(data.data || [])
      setTotalPages(data.meta?.totalPages || 1)
      setTotalCount(data.meta?.total || 0)
    } catch { setConversations([]) }
    finally { setLoading(false); setRefreshing(false) }
  }, [selectedChannel, debouncedSearch, page])

  // Keep ref in sync for real-time callbacks
  loadConversationsRef.current = loadConversations

  useEffect(() => { loadConversations() }, [loadConversations])

  const openConversation = async (conv: Conversation) => {
    setModalOpen(true)
    setLoadingMessages(true)
    setMessages([])
    try {
      const response = await fetch(`/api/agent/social-conversations/${conv.session_id}`)
      if (!response.ok) throw new Error('Failed')
      const data = await response.json()
      setSelectedConversation(data.conversation || null)
      setMessages(data.messages || [])
    } catch { setSelectedConversation(null) }
    finally { setLoadingMessages(false) }
  }

  useEffect(() => {
    if (modalOpen && messages.length > 0) {
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    }
  }, [messages, modalOpen])

  const platformStats = useMemo(() => {
    const stats: Record<string, number> = {}
    conversations.forEach(c => { stats[c.channel] = (stats[c.channel] || 0) + 1 })
    return stats
  }, [conversations])

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return ''
    const date = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(minutes / 60)
    if (minutes < 1) return 'الآن'
    if (minutes < 60) return `منذ ${minutes} د`
    if (hours < 24) return `منذ ${hours} س`
    return date.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' })
  }

  if (loading && conversations.length === 0) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-heading font-bold tracking-tight flex items-center gap-3">
            <Bot className="h-8 w-8 text-primary" />
            محادثات المساعد الذكي
          </h1>
          <p className="text-muted-foreground mt-1">عرض تفاعلات المساعد الذكي مع العملاء (قراءة فقط)</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Real-time connection indicator */}
          <div className={cn(
            'flex items-center gap-1.5 text-xs px-2 py-1 rounded-full',
            isConnected ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
          )}>
            {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isConnected ? 'مباشر' : 'غير متصل'}
          </div>
          <Button variant="outline" onClick={() => loadConversations(true)} disabled={refreshing} className="gap-2">
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            تحديث
          </Button>
        </div>
      </div>

      {/* Platform tabs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok'] as const).map(ch => {
          const config = platformConfig[ch]
          const count = platformStats[ch] || 0
          return (
            <Card
              key={ch}
              className={cn('cursor-pointer transition-all hover:shadow-card-soft', selectedChannel === ch && 'ring-2 ring-primary', config.bgColor, config.borderColor)}
              onClick={() => setSelectedChannel(selectedChannel === ch ? 'all' : ch)}
            >
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-1">
                  <PlatformIcon channel={ch} className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold">{config.label}</p>
                <p className="text-xl font-bold">{count}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Search & Filter */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[250px]">
              <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="بحث..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pe-10" />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <Filter className="h-4 w-4" />
                  {selectedChannel === 'all' ? 'جميع المنصات' : platformConfig[selectedChannel]?.label}
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setSelectedChannel('all')}>جميع المنصات</DropdownMenuItem>
                <DropdownMenuSeparator />
                {Object.entries(platformConfig).map(([key, cfg]) => (
                  <DropdownMenuItem key={key} onClick={() => setSelectedChannel(key)}>
                    <PlatformIcon channel={key} className="ms-2 h-4 w-4" />{cfg.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardContent>
      </Card>

      <div className="text-sm text-muted-foreground">عرض {conversations.length} من {totalCount} محادثة</div>

      {/* Conversation List */}
      {conversations.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Bot className="h-16 w-16 text-muted-foreground/30 mb-4" />
            <p className="text-lg font-medium">لا توجد محادثات</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {conversations.map(conv => (
            <Card
              key={conv.session_id}
              className={cn('cursor-pointer transition-all hover:shadow-card-soft hover:bg-accent/30', conv.is_active && 'border-s-4 border-s-emerald-500')}
              onClick={() => openConversation(conv)}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <div className="relative shrink-0">
                    <Avatar className="h-12 w-12">
                      <AvatarImage src={conv.contact_avatar_url || undefined} />
                      <AvatarFallback className={cn('text-lg', platformConfig[conv.channel]?.bgColor)}>
                        {(conv.contact_name || conv.platform_identifier || '?').charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className={cn('absolute -bottom-1 -end-1 h-5 w-5 rounded-full border-2 border-background flex items-center justify-center', platformConfig[conv.channel]?.bgColor || 'bg-muted')}>
                      <PlatformIcon channel={conv.channel} className="h-3 w-3" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold truncate">{conv.contact_name || conv.contact_username || conv.platform_identifier || 'مجهول'}</h3>
                        {conv.auth_status === 'authenticated' && <Shield className="h-3.5 w-3.5 text-success shrink-0" />}
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0 me-2">{formatTime(conv.last_message_at)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-1">
                      {conv.last_message_role === 'assistant' && <Bot className="inline h-3.5 w-3.5 ms-1 text-primary" />}
                      {conv.last_message_role === 'user' && <User className="inline h-3.5 w-3.5 ms-1" />}
                      {conv.last_message_content || 'لا توجد رسائل'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <PlatformBadge channel={conv.channel} />
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><MessageSquare className="h-3 w-3" />{conv.session_message_count}</span>
                      {conv.is_active ? (
                        <Badge variant="outline" className="bg-success/10 text-success border-success/30 text-[10px] px-1.5">نشطة</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-1.5">منتهية</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="text-sm text-muted-foreground">صفحة {page} من {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Conversation Detail Modal (Read-Only) */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl h-[80vh] flex flex-col p-0 gap-0">
          {loadingMessages && !selectedConversation ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : selectedConversation ? (
            <>
              <DialogHeader className="p-5 pb-4 border-b shrink-0">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" onClick={() => setModalOpen(false)}>
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <Avatar className="h-11 w-11">
                    <AvatarImage src={selectedConversation.contact_avatar_url || undefined} />
                    <AvatarFallback className={platformConfig[selectedConversation.channel]?.bgColor}>
                      {(selectedConversation.contact_name || '?').charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <DialogTitle className="text-lg flex items-center gap-2">
                      {selectedConversation.contact_name || selectedConversation.platform_identifier || 'مجهول'}
                      {selectedConversation.auth_status === 'authenticated' && <Shield className="h-4 w-4 text-success" />}
                    </DialogTitle>
                    <div className="flex items-center gap-2 mt-0.5">
                      <PlatformBadge channel={selectedConversation.channel} />
                      <Badge variant="outline" className="text-xs">قراءة فقط</Badge>
                    </div>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex-1 flex overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                      <MessageSquare className="h-12 w-12 mb-2 opacity-30" />
                      <p>لا توجد رسائل</p>
                    </div>
                  ) : (
                    messages.map(msg => {
                      const isUser = msg.role === 'user'
                      const isAssistant = msg.role === 'assistant'
                      const isSystem = msg.role === 'system'
                      const isInternal = msg.metadata?.type === 'manager_note'

                      if (isSystem || isInternal) {
                        return (
                          <div key={msg.id} className="flex justify-center">
                            <div className="bg-warning/10 dark:bg-warning/30 border border-warning/30 rounded-lg px-4 py-2 max-w-md text-center">
                              <p className="text-xs font-medium text-warning mb-0.5">ملاحظة داخلية</p>
                              <p className="text-sm">{msg.content}</p>
                            </div>
                          </div>
                        )
                      }

                      return (
                        <div key={msg.id} className={cn('flex gap-2', isUser ? 'justify-end' : 'justify-start')}>
                          {!isUser && (
                            <Avatar className="h-8 w-8 shrink-0 mt-1">
                              <AvatarFallback className="bg-primary/10 text-primary text-xs"><Bot className="h-4 w-4" /></AvatarFallback>
                            </Avatar>
                          )}
                          <div className={cn('max-w-[70%] rounded-2xl px-4 py-2.5', isUser ? 'bg-primary text-primary-foreground rounded-ee-md' : 'bg-muted rounded-es-md')}>
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                            <div className={cn('flex items-center gap-1.5 mt-1', isUser ? 'justify-start' : 'justify-end')}>
                              <span className={cn('text-[10px]', isUser ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                                {new Date(msg.created_at).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              {isAssistant && <DeliveryStatusIcon status={msg.delivery_status} />}
                            </div>
                          </div>
                          {isUser && (
                            <Avatar className="h-8 w-8 shrink-0 mt-1">
                              <AvatarImage src={selectedConversation.contact_avatar_url || undefined} />
                              <AvatarFallback className="text-xs"><User className="h-4 w-4" /></AvatarFallback>
                            </Avatar>
                          )}
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Contact Info Sidebar */}
                <div className="w-64 border-e bg-muted/30 overflow-y-auto p-4 space-y-4 hidden lg:block">
                  <div>
                    <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><User className="h-4 w-4" />جهة الاتصال</h3>
                    <div className="space-y-2 text-sm">
                      <div><p className="text-xs text-muted-foreground">الاسم</p><p className="font-medium">{selectedConversation.contact_name || 'غير معروف'}</p></div>
                      {selectedConversation.contact_username && <div><p className="text-xs text-muted-foreground">المستخدم</p><p className="font-medium">@{selectedConversation.contact_username}</p></div>}
                      <div><p className="text-xs text-muted-foreground">المعرف</p><p className="font-mono text-xs break-all">{selectedConversation.platform_identifier || '-'}</p></div>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><Eye className="h-4 w-4" />إحصائيات</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-background rounded-lg p-2 text-center"><p className="text-lg font-bold">{selectedConversation.contact_total_messages}</p><p className="text-[10px] text-muted-foreground">رسائل</p></div>
                      <div className="bg-background rounded-lg p-2 text-center"><p className="text-lg font-bold">{selectedConversation.contact_total_sessions}</p><p className="text-[10px] text-muted-foreground">جلسات</p></div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center"><p className="text-muted-foreground">لم يتم العثور على المحادثة</p></div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
