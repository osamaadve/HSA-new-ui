'use client'

import { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  MessageSquare, Search, RefreshCw, ChevronDown, ChevronLeft, ChevronRight,
  Clock, Bot, User, Shield, Send, X, AlertTriangle, Download, Ticket,
  // Shield kept for linked account section icon
  Eye, PenLine, Filter, MessageCircle, Phone, Hash, Globe,
  Instagram, Music2, ArrowLeft, Loader2, CheckCheck, Check,
  ThumbsUp, ThumbsDown, FileText, Wifi, WifiOff, Megaphone,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/components/ui/use-toast'
import { ContactTierBadge } from '@/components/contacts/ContactTierBadge'
import { ContactTierManager } from '@/components/contacts/ContactTierManager'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import {
  useAIConversationListRealtime,
  useAIConversationDetailRealtime,
  AIConversationMessage,
  AIConversation,
} from '@/lib/hooks/use-ai-conversation-realtime'
import TemplatePicker from './components/TemplatePicker'
import type { TemplateSelectMeta } from './components/TemplatePicker'
import MessagingWindowIndicator from './components/MessagingWindowIndicator'
import { useTenant } from '@/lib/tenant-context'
import WhatsAppTemplatePreview from '@/components/whatsapp/WhatsAppTemplatePreview'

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
  // Phase 7 fields
  mode: string
  mode_changed_at: string | null
  mode_changed_by: string | null
  last_user_message_at: string | null
  window_open: boolean
  tags: Array<{ id: string; name: string; color: string }>
  contact_tier?: string
}

interface ConversationDetail extends Conversation {
  contact_total_sessions: number
  linked_user_name: string | null
  linked_user_email: string | null
  // Phase 7 detail fields
  mode_agent_name: string | null
  window_hours: number
  window_expires_at: string | null
  remaining_minutes: number
  contact_tier?: string
}

interface ConversationTag {
  id: string
  name: string
  color: string
  sort_order: number
  usage_count: number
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

interface ChannelStatus {
  channel_type: string
  is_enabled: boolean
  provider_type: string
  config: Record<string, unknown>
  updated_at: string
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
  whatsapp: {
    icon: Phone,
    color: 'text-success',
    bgColor: 'bg-success/10 dark:bg-success/30',
    borderColor: 'border-success/30 dark:border-success',
    label: 'واتساب',
  },
  messenger: {
    icon: MessageCircle,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    borderColor: 'border-primary/30 dark:border-primary',
    label: 'ماسنجر',
  },
  instagram: {
    icon: Instagram,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    borderColor: 'border-primary/30 dark:border-primary',
    label: 'انستغرام',
  },
  telegram: {
    icon: Send,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    borderColor: 'border-primary/30 dark:border-primary',
    label: 'تليجرام',
  },
  tiktok: {
    icon: Music2,
    color: 'text-foreground dark:text-muted-foreground/50',
    bgColor: 'bg-background /30',
    borderColor: 'border-border dark:border-foreground/70',
    label: 'تيك توك',
  },
  web: {
    icon: Globe,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    borderColor: 'border-primary/30 dark:border-primary',
    label: 'محادثة الويب',
  },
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
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-medium', config.bgColor, config.borderColor)}
    >
      <PlatformIcon channel={channel} className="h-3 w-3" />
      {config.label}
    </Badge>
  )
}

function DeliveryStatusIcon({ status }: { status: string | null }) {
  switch (status) {
    case 'read':
      return <CheckCheck className="h-3.5 w-3.5 text-primary" />
    case 'delivered':
      return <CheckCheck className="h-3.5 w-3.5 text-muted-foreground" />
    case 'sent':
      return <Check className="h-3.5 w-3.5 text-muted-foreground" />
    case 'failed':
      return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
    default:
      return null
  }
}

// =====================================================
// MAIN PAGE COMPONENT
// =====================================================

function AIConversationsPageContent() {
  const { toast } = useToast()
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialSessionId = searchParams.get('session')
  const [initialSessionHandled, setInitialSessionHandled] = useState(false)
  const { tenant } = useTenant()
  
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [channelStatuses, setChannelStatuses] = useState<ChannelStatus[]>([])

  // Pagination
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  // Filters — initialize from URL params for cross-linking support
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '')
  const [selectedChannel, setSelectedChannel] = useState<string>(searchParams.get('channel') || 'all')
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('search') || '')
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)
  const [availableTags, setAvailableTags] = useState<ConversationTag[]>([])

  // Modal search
  const [modalSearchQuery, setModalSearchQuery] = useState('')
  const [modalSearchResults, setModalSearchResults] = useState<Array<{ message_id: string; content: string; role: string; created_at: string }>>([])
  const [modalSearching, setModalSearching] = useState(false)

  // Modal state
  const [selectedConversation, setSelectedConversation] = useState<ConversationDetail | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [noteContent, setNoteContent] = useState('')
  const [sendingNote, setSendingNote] = useState(false)

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkMode, setBulkMode] = useState(false)

  // Escalation dialog
  const [escalateOpen, setEscalateOpen] = useState(false)
  const [escalateSubject, setEscalateSubject] = useState('')
  const [escalating, setEscalating] = useState(false)

  // Template message stats for contact
  const [contactTemplateStats, setContactTemplateStats] = useState<{
    total_messages: number
    marketing_messages: number
    utility_messages: number
    broadcast_messages: number
    ai_chat_messages: number
    delivered_count: number
    failed_count: number
    last_template_sent_at: string | null
  } | null>(null)

  // Export
  const [exporting, setExporting] = useState(false)

  // AI Quality scoring
  const [scoringMessageId, setScoringMessageId] = useState<string | null>(null)

  // Linked ticket state (for showing ticket link in chat detail)
  const [linkedTicket, setLinkedTicket] = useState<{ id: string; ticket_number: string; subject: string; status: string } | null>(null)

  // Takeover state
  const [takeoverActive, setTakeoverActive] = useState(false)
  const [takeoverLoading, setTakeoverLoading] = useState(false)
  const [replyContent, setReplyContent] = useState('')
  const [sendingReply, setSendingReply] = useState(false)
  const [pendingTemplateMeta, setPendingTemplateMeta] = useState<TemplateSelectMeta | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Refs for real-time callbacks (avoids stale closure issues)
  const selectedConvRef = useRef(selectedConversation)
  selectedConvRef.current = selectedConversation
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const loadConversationsRef = useRef<any>(null)

  // Relative time refresh ticker — forces re-render every 30s to keep "منذ X د" labels fresh
  const [, setTimeTick] = useState(0)
  useEffect(() => {
    const interval = setInterval(() => setTimeTick(t => t + 1), 30000)
    return () => clearInterval(interval)
  }, [])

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
            // When a user message arrives, the 24h window just reopened
            ...(message.role === 'user' && {
              window_open: true,
              last_user_message_at: new Date().toISOString(),
            }),
          }
          updated.sort((a, b) =>
            new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
          )
          return updated
        })
      }, []),
      onSessionUpdateForList: useCallback((newSession: Partial<AIConversation> & { id?: string }, oldSession: Partial<AIConversation> & { id?: string }) => {
        // chat_sessions table uses 'id' as primary key
        const sessionId = newSession.id || newSession.session_id || oldSession.id || oldSession.session_id
        if (!sessionId) return
        
        // Update list
        setConversations(prev => {
          const idx = prev.findIndex(c => c.session_id === sessionId)
          if (idx === -1) return prev
          const updated = [...prev]
          updated[idx] = {
            ...updated[idx],
            ...(newSession.last_message_at && { last_message_at: newSession.last_message_at }),
            ...(newSession.mode && { mode: newSession.mode }),
            ...(newSession.mode_changed_at !== undefined && { mode_changed_at: newSession.mode_changed_at }),
            ...(newSession.mode_changed_by !== undefined && { mode_changed_by: newSession.mode_changed_by }),
            ...(newSession.ended_at !== undefined && { ended_at: newSession.ended_at }),
            ...(newSession.is_active !== undefined && { is_active: newSession.is_active }),
          }
          updated.sort((a, b) =>
            new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
          )
          return updated
        })

        // Update modal if open
        const currentConv = selectedConvRef.current
        if (currentConv && sessionId === currentConv.session_id) {
          if (newSession.mode !== oldSession.mode) {
            setTakeoverActive(newSession.mode === 'human')
          }
          setSelectedConversation(prev => prev ? {
            ...prev,
            ...(newSession.mode && { mode: newSession.mode }),
            ...(newSession.ended_at !== undefined && { ended_at: newSession.ended_at }),
            ...(newSession.is_active !== undefined && { is_active: newSession.is_active }),
          } : prev)
        }
      }, []),
      enableToasts: true,
    }
  )

  // Real-time updates for conversation detail (when modal is open)
  useAIConversationDetailRealtime(
    selectedConversation?.session_id || '',
    {
      onNewMessage: useCallback((message: AIConversationMessage) => {
        const currentConv = selectedConvRef.current
        console.log('📩 Page onNewMessage:', {
          messageId: message.id,
          role: message.role,
          sessionId: message.session_id,
          currentConvId: currentConv?.session_id,
          isMatch: currentConv?.session_id === message.session_id,
        })
        if (currentConv && message.session_id === currentConv.session_id) {
          setMessages(prev => {
            // Dedup by exact ID match
            if (prev.some(m => m.id === message.id)) return prev
            // Dedup by external_message_id (platform message ID)
            if (message.external_message_id && prev.some(m => m.external_message_id === message.external_message_id)) {
              return prev
            }
            console.log('📩 Adding message to UI:', message.id, message.role)
            return [...prev, message as Message]
          })

          // Door-opener flow: when a USER message arrives, the 24h window just reopened.
          // Update window_open so the UI unlocks the free-text textarea immediately.
          if (message.role === 'user') {
            const now = new Date().toISOString()
            setSelectedConversation(prev => prev ? {
              ...prev,
              window_open: true,
              last_user_message_at: now,
              remaining_minutes: currentConv.channel === 'telegram' ? 999999 : 24 * 60,
            } : prev)
            // Clear template meta — agent can now type freely
            setPendingTemplateMeta(null)
            setReplyContent('')
            // Also update the conversation list sidebar
            setConversations(prev => prev.map(c =>
              c.session_id === currentConv.session_id
                ? { ...c, window_open: true, last_user_message_at: now }
                : c
            ))
          }
        }
      }, []),
      onDeliveryStatusChange: useCallback((messageId: string, status: string) => {
        setMessages(prev => prev.map(m =>
          m.id === messageId ? { ...m, delivery_status: status } : m
        ))
      }, []),
      onModeChange: useCallback((mode: string) => {
        setTakeoverActive(mode === 'human')
        setSelectedConversation(prev => prev ? { ...prev, mode } : prev)
      }, []),
      enableToasts: false,
    }
  )

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 400)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Reset page when filters change
  useEffect(() => {
    setPage(1)
  }, [selectedChannel, debouncedSearch])

  // Load conversations
  const loadConversations = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)

      const params = new URLSearchParams()
      if (selectedChannel !== 'all') params.set('channel', selectedChannel)
      if (debouncedSearch) params.set('search', debouncedSearch)
      if (selectedTagId) params.set('tag_id', selectedTagId)
      params.set('page', page.toString())
      params.set('limit', '30')

      const response = await fetch(`/api/manager/social-conversations?${params}`)
      if (!response.ok) throw new Error('Failed to load conversations')

      const data = await response.json()
      setConversations(data.data || [])
      setTotalPages(data.meta?.totalPages || 1)
      setTotalCount(data.meta?.total || 0)
    } catch (error) {
      console.error('Error loading conversations:', error)
      setConversations([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedChannel, debouncedSearch, page, selectedTagId])

  // Keep ref in sync (ref is declared above, before loadConversations)
  loadConversationsRef.current = loadConversations

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  // Load channel statuses + tags
  useEffect(() => {
    async function loadStatuses() {
      if (!tenant?.id) return
      try {
        const response = await fetch(`/api/manager/channel-status?tenantId=${tenant.id}`)
        if (response.ok) {
          const data = await response.json()
          // API returns flat array of channel objects
          setChannelStatuses(Array.isArray(data) ? data : data.data || [])
        }
      } catch { /* Non-critical */ }
    }
    async function loadTags() {
      try {
        const response = await fetch('/api/manager/social-conversations/tags')
        if (response.ok) {
          const data = await response.json()
          setAvailableTags(data.data || [])
        }
      } catch { /* Non-critical */ }
    }
    loadStatuses()
    loadTags()
  }, [tenant?.id])

  // Auto-open conversation from URL session parameter (e.g., from ticket detail modal link)
  useEffect(() => {
    if (initialSessionId && !initialSessionHandled && !loading) {
      setInitialSessionHandled(true)
      // Directly fetch and open the conversation by session ID
      const openSessionFromUrl = async () => {
        try {
          setModalOpen(true)
          setLoadingMessages(true)
          setMessages([])
          
          const response = await fetch(`/api/manager/social-conversations/${initialSessionId}`)
          if (!response.ok) {
            toast({
              title: 'خطأ',
              description: 'فشل تحميل المحادثة المطلوبة',
              variant: 'destructive',
            })
            setModalOpen(false)
            return
          }

          const data = await response.json()
          setSelectedConversation(data.conversation || null)
          setMessages(data.messages || [])

          // Clear the session param from URL without reload
          router.replace('/manager-ai-conversations', { scroll: false })
        } catch (error) {
          console.error('Error loading conversation from URL:', error)
          setModalOpen(false)
        } finally {
          setLoadingMessages(false)
        }
      }
      openSessionFromUrl()
    }
  }, [initialSessionId, initialSessionHandled, loading, router, toast])

  // Modal message search
  const searchMessages = useCallback(async (query: string) => {
    if (!query || query.length < 2 || !selectedConversation) {
      setModalSearchResults([])
      return
    }
    setModalSearching(true)
    try {
      const res = await fetch(`/api/manager/social-conversations/search?q=${encodeURIComponent(query)}&channel=${selectedConversation.channel}`)
      if (res.ok) {
        const data = await res.json()
        // Filter to current session only
        const filtered = (data.data || []).filter((r: { session_id: string }) => r.session_id === selectedConversation.session_id)
        setModalSearchResults(filtered)
      }
    } catch { /* silent */ }
    finally { setModalSearching(false) }
  }, [selectedConversation])

  // Open conversation detail
  const openConversation = async (conv: Conversation) => {
    setModalOpen(true)
    setLoadingMessages(true)
    setMessages([])
    setNoteContent('')
    setModalSearchQuery('')
    setModalSearchResults([])
    setContactTemplateStats(null)
    setLinkedTicket(null)

    try {
      const response = await fetch(`/api/manager/social-conversations/${conv.session_id}`)
      if (!response.ok) throw new Error('Failed to load conversation')

      const data = await response.json()
      setSelectedConversation(data.conversation || null)
      setMessages(data.messages || [])

      // Fetch template message stats for the contact
      if (data.conversation?.contact_id) {
        fetch(`/api/manager/social-contacts/${data.conversation.contact_id}/template-history?limit=1`)
          .then(res => res.ok ? res.json() : null)
          .then(templateData => {
            if (templateData?.stats) setContactTemplateStats(templateData.stats)
          })
          .catch(() => { /* ignore template stats errors */ })
      }

      // Check if a ticket is linked to this conversation via chat_session_id
      fetch(`/api/manager/tickets?search=${conv.session_id}&limit=1`)
        .then(res => res.ok ? res.json() : null)
        .then(ticketData => {
          const tickets = ticketData?.data || []
          // Find ticket where chat_session_id matches
          const linked = tickets.find((t: { chat_session_id?: string }) => t.chat_session_id === conv.session_id)
          if (linked) {
            setLinkedTicket({
              id: linked.id,
              ticket_number: linked.ticket_number,
              subject: linked.subject,
              status: linked.status,
            })
          }
        })
        .catch(() => { /* ignore ticket lookup errors */ })
    } catch (error) {
      console.error('Error loading conversation:', error)
      setSelectedConversation(null)
    } finally {
      setLoadingMessages(false)
    }
  }

  // Polling fallback for chat detail modal (5s interval)
  // Messages are delivered in real-time via useAIConversationDetailRealtime's onNewMessage callback.
  // No polling needed — realtime subscriptions handle message delivery reliably.

  // Send internal note
  const sendNote = async () => {
    if (!noteContent.trim() || !selectedConversation) return

    setSendingNote(true)
    try {
      const response = await fetch(
        `/api/manager/social-conversations/${selectedConversation.session_id}/note`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: noteContent.trim() }),
        }
      )

      if (response.ok) {
        // Don't add note locally — realtime delivers it.
        setNoteContent('')
      }
    } catch (error) {
      console.error('Error sending note:', error)
    } finally {
      setSendingNote(false)
    }
  }

  // Escalate conversation to ticket
  const escalateToTicket = async () => {
    if (!escalateSubject.trim() || !selectedConversation) return
    setEscalating(true)
    try {
      const response = await fetch(
        `/api/manager/social-conversations/${selectedConversation.session_id}/escalate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subject: escalateSubject.trim() }),
        }
      )
      if (response.ok) {
        const data = await response.json()
        toast({ title: 'تم التصعيد بنجاح', description: `تم إنشاء تذكرة #${data.ticket?.ticket_number || ''}` })
        setEscalateOpen(false)
        setEscalateSubject('')
      } else {
        toast({ title: 'خطأ', description: 'فشل إنشاء التذكرة', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'خطأ', description: 'حدث خطأ أثناء التصعيد', variant: 'destructive' })
    } finally {
      setEscalating(false)
    }
  }

  // Export conversations CSV
  const exportConversations = async (singleSessionId?: string) => {
    setExporting(true)
    try {
      const params = new URLSearchParams()
      if (singleSessionId) {
        params.set('session_id', singleSessionId)
      } else {
        if (selectedChannel !== 'all') params.set('channel', selectedChannel)
      }
      const response = await fetch(`/api/manager/social-conversations/export?${params}`)
      if (response.ok) {
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = response.headers.get('content-disposition')?.split('filename=')[1]?.replace(/"/g, '') || 'export.csv'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        toast({ title: 'تم التصدير', description: 'تم تنزيل ملف CSV بنجاح' })
      }
    } catch {
      toast({ title: 'خطأ', description: 'فشل التصدير', variant: 'destructive' })
    } finally {
      setExporting(false)
    }
  }

  // Bulk selection helpers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === conversations.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(conversations.map(c => c.session_id)))
    }
  }

  // AI quality score feedback
  const scoreMessage = async (messageId: string, feedback: 'positive' | 'negative') => {
    setScoringMessageId(messageId)
    try {
      // Update feedback on the message via generic store_chat_message or direct API
      // For now use the existing update_message_feedback RPC if available
      const response = await fetch('/api/manager/social-conversations/' + selectedConversation?.session_id + '/note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: feedback === 'positive'
            ? `⭐ تم تقييم رد المساعد الذكي بـ "جيد"`
            : `⚠️ تم تقييم رد المساعد الذكي بـ "يحتاج تحسين"`,
        }),
      })
      if (response.ok) {
        // Update message feedback locally
        setMessages(prev => prev.map(m =>
          m.id === messageId ? { ...m, feedback } : m
        ))
        toast({
          title: feedback === 'positive' ? 'تقييم إيجابي' : 'تقييم سلبي',
          description: 'تم حفظ تقييم الرد',
        })
      }
    } catch {
      // silent
    } finally {
      setScoringMessageId(null)
    }
  }

  // Takeover: initiate (Phase 7 — atomic with conflict handling + optimistic update)
  const initiateTakeover = async () => {
    if (!selectedConversation) return
    setTakeoverLoading(true)

    // Optimistic update: immediately show takeover state
    const previousMode = selectedConversation.mode
    setTakeoverActive(true)
    setSelectedConversation(prev => prev ? { ...prev, mode: 'human' } : prev)
    setConversations(prev => prev.map(c =>
      c.session_id === selectedConversation.session_id ? { ...c, mode: 'human' } : c
    ))

    try {
      const res = await fetch(`/api/manager/social-conversations/${selectedConversation.session_id}/takeover`, { method: 'POST' })
      const data = await res.json()

      if (res.ok && data.success) {
        toast({ title: 'تم تولي المحادثة', description: 'يمكنك الآن إرسال ردود مباشرة للعميل' })
        // Reload messages to show system note
        const msgRes = await fetch(`/api/manager/social-conversations/${selectedConversation.session_id}`)
        if (msgRes.ok) { const d = await msgRes.json(); setMessages(d.messages || []); setSelectedConversation(d.conversation || selectedConversation) }
      } else if (res.status === 409) {
        // Conflict: rollback optimistic update
        setTakeoverActive(false)
        setSelectedConversation(prev => prev ? { ...prev, mode: previousMode || 'ai' } : prev)
        setConversations(prev => prev.map(c =>
          c.session_id === selectedConversation.session_id ? { ...c, mode: previousMode || 'ai' } : c
        ))
        const ownerName = data.current_agent_name || 'مستخدم آخر'
        toast({
          title: '⚠️ المحادثة محجوزة',
          description: `لا يمكن تولي المحادثة — محجوزة بواسطة ${ownerName}`,
          variant: 'destructive',
        })
      } else {
        // Rollback optimistic update on error
        setTakeoverActive(false)
        setSelectedConversation(prev => prev ? { ...prev, mode: previousMode || 'ai' } : prev)
        setConversations(prev => prev.map(c =>
          c.session_id === selectedConversation.session_id ? { ...c, mode: previousMode || 'ai' } : c
        ))
        toast({ title: 'خطأ', description: data.error || 'فشل تولي المحادثة', variant: 'destructive' })
      }
    } catch {
      // Rollback optimistic update on network error
      setTakeoverActive(false)
      setSelectedConversation(prev => prev ? { ...prev, mode: previousMode || 'ai' } : prev)
      setConversations(prev => prev.map(c =>
        c.session_id === selectedConversation.session_id ? { ...c, mode: previousMode || 'ai' } : c
      ))
      toast({ title: 'خطأ', description: 'حدث خطأ', variant: 'destructive' })
    }
    finally { setTakeoverLoading(false) }
  }

  // Takeover: release back to AI (with optimistic update)
  const releaseTakeover = async () => {
    if (!selectedConversation) return
    setTakeoverLoading(true)

    // Optimistic update: immediately show AI mode
    const previousMode = selectedConversation.mode
    setTakeoverActive(false)
    setReplyContent('')
    setSelectedConversation(prev => prev ? { ...prev, mode: 'ai', mode_changed_by: null } : prev)
    setConversations(prev => prev.map(c =>
      c.session_id === selectedConversation.session_id ? { ...c, mode: 'ai', mode_changed_by: null } : c
    ))

    try {
      const res = await fetch(`/api/manager/social-conversations/${selectedConversation.session_id}/takeover`, { method: 'DELETE' })
      if (res.ok) {
        toast({ title: 'تم إعادة المحادثة', description: 'المساعد الذكي سيتولى الردود مجدداً' })
        const msgRes = await fetch(`/api/manager/social-conversations/${selectedConversation.session_id}`)
        if (msgRes.ok) { const d = await msgRes.json(); setMessages(d.messages || []) }
      } else {
        // Rollback optimistic update on error
        setTakeoverActive(true)
        setSelectedConversation(prev => prev ? { ...prev, mode: previousMode || 'human' } : prev)
        setConversations(prev => prev.map(c =>
          c.session_id === selectedConversation.session_id ? { ...c, mode: previousMode || 'human' } : c
        ))
        toast({ title: 'خطأ', description: 'فشل إعادة المحادثة', variant: 'destructive' })
      }
    } catch {
      // Rollback optimistic update on network error
      setTakeoverActive(true)
      setSelectedConversation(prev => prev ? { ...prev, mode: previousMode || 'human' } : prev)
      setConversations(prev => prev.map(c =>
        c.session_id === selectedConversation.session_id ? { ...c, mode: previousMode || 'human' } : c
      ))
      toast({ title: 'خطأ', description: 'حدث خطأ', variant: 'destructive' })
    }
    finally { setTakeoverLoading(false) }
  }

  // Send reply to customer (during takeover)
  const sendReply = async () => {
    if (!replyContent.trim() || !selectedConversation) return
    setSendingReply(true)
    try {
      // Build request body — include template data if a WhatsApp template is selected
      const sendBody: Record<string, unknown> = { message: replyContent.trim() }
      if (pendingTemplateMeta) {
        sendBody.template_name = pendingTemplateMeta.template_name
        sendBody.template_params = pendingTemplateMeta.template_params
        sendBody.template_language = pendingTemplateMeta.template_language
        if (pendingTemplateMeta.template_header_params) {
          sendBody.template_header_params = pendingTemplateMeta.template_header_params
        }
      }

      const res = await fetch(`/api/manager/social-conversations/${selectedConversation.session_id}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sendBody),
      })
      if (res.ok) {
        // Don't add message locally — realtime subscription delivers it within ~1s.
        // Adding optimistically caused duplicates because the temp ID didn't match
        // the real DB UUID, making dedup impossible.
        const wasTemplate = !!pendingTemplateMeta
        setReplyContent('')
        setPendingTemplateMeta(null)
        // M02: Show post-send guidance for template sends
        if (wasTemplate) {
          toast({
            title: 'تم إرسال القالب بنجاح',
            description: 'انتظر رد العميل لفتح نافذة الرسائل المجانية',
          })
        }
      } else {
        const err = await res.json()
        const errorMsg = err.details || err.error || 'خطأ في إرسال الرسالة'
        // Provide specific guidance for template-related failures
        const isTemplateError = pendingTemplateMeta && (
          errorMsg.includes('template') || errorMsg.includes('Template') || errorMsg.includes('قالب')
        )
        toast({
          title: 'فشل الإرسال',
          description: isTemplateError
            ? `${errorMsg} — تحقق من اعتماد القالب في Meta أو زامن القوالب من صفحة «قوالب واتساب»`
            : errorMsg,
          variant: 'destructive',
          // M01: Add retry action for failed sends — template meta is preserved in state
          action: pendingTemplateMeta ? (
            <button
              className="text-xs underline hover:no-underline whitespace-nowrap"
              onClick={() => sendReply()}
            >
              إعادة المحاولة
            </button>
          ) : undefined,
        })
      }
    } catch { toast({ title: 'خطأ', description: 'فشل الإرسال', variant: 'destructive' }) }
    finally { setSendingReply(false) }
  }

  // Phase 7: Detect takeover state from mode column (not metadata)
  useEffect(() => {
    if (selectedConversation) {
      setTakeoverActive(selectedConversation.mode === 'human')
    }
  }, [selectedConversation])

  // Scroll to bottom when messages change
  useEffect(() => {
    if (modalOpen && messages.length > 0) {
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    }
  }, [messages, modalOpen])

  // Platform stats
  const platformStats = useMemo(() => {
    const stats: Record<string, number> = {}
    conversations.forEach((c) => {
      stats[c.channel] = (stats[c.channel] || 0) + 1
    })
    return stats
  }, [conversations])

  // Time formatting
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

  const formatFullDate = (dateStr: string | null) => {
    if (!dateStr) return ''
    return new Date(dateStr).toLocaleString('ar-SA', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  }

  // =====================================================
  // RENDER
  // =====================================================

  if (loading && conversations.length === 0) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground">جاري تحميل المحادثات...</p>
        </div>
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
            {/* Real-time connection indicator */}
            <span className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
              isConnected
                ? 'bg-success/10 text-success dark:bg-success/30 dark:text-success'
                : 'bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning'
            )}>
              {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isConnected ? 'مباشر' : 'غير متصل'}
            </span>
          </h1>
          <p className="text-muted-foreground mt-1">
            مراقبة ومراجعة تفاعلات المساعد الذكي مع العملاء عبر جميع المنصات
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {bulkMode && (
            <>
              <Button variant="ghost" size="sm" onClick={toggleSelectAll} className="gap-1 text-xs">
                {selectedIds.size === conversations.length ? 'إلغاء الكل' : 'تحديد الكل'}
              </Button>
              {selectedIds.size > 0 && (
                <span className="text-sm text-muted-foreground">
                  {selectedIds.size} محادثة محددة
                </span>
              )}
            </>
          )}
          <Button
            variant={bulkMode ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setBulkMode(!bulkMode); setSelectedIds(new Set()) }}
            className="gap-1.5"
          >
            <Checkbox className="h-4 w-4" checked={bulkMode} onCheckedChange={() => { setBulkMode(!bulkMode); setSelectedIds(new Set()) }} />
            تحديد
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportConversations()}
            disabled={exporting}
            className="gap-1.5"
          >
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            تصدير CSV
          </Button>
          <Link href="/manager-ai-conversations/templates">
            <Button variant="outline" size="sm" className="gap-1.5">
              <FileText className="h-4 w-4" />
              القوالب
            </Button>
          </Link>
          <Link href="/manager-ai-conversations/analytics">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Eye className="h-4 w-4" />
              التحليلات
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadConversations(true)}
            disabled={refreshing}
            className="gap-1.5"
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            تحديث
          </Button>
        </div>
      </div>

      {/* Channel Status Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok', 'web'] as const).map((ch) => {
          const config = platformConfig[ch]
          const status = channelStatuses.find((s) => s.channel_type === ch)
          const count = platformStats[ch] || 0
          const isEnabled = status?.is_enabled ?? false
          return (
            <Card
              key={ch}
              className={cn(
                'cursor-pointer transition-all hover:shadow-card-soft',
                selectedChannel === ch && 'ring-2 ring-primary',
                config.bgColor, config.borderColor
              )}
              onClick={() => setSelectedChannel(selectedChannel === ch ? 'all' : ch)}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <PlatformIcon channel={ch} className="h-6 w-6" />
                  <div className={cn(
                    'h-2 w-2 rounded-full',
                    isEnabled ? 'bg-success' : 'bg-muted'
                  )} />
                </div>
                <p className="text-sm font-semibold">{config.label}</p>
                <p className="text-2xl font-bold">{count}</p>
                <p className="text-xs text-muted-foreground">محادثة</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[250px]">
              <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث بالاسم، المعرف، أو اسم المستخدم..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pe-10"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <Filter className="h-4 w-4" />
                  {selectedChannel === 'all'
                    ? 'جميع المنصات'
                    : platformConfig[selectedChannel]?.label || selectedChannel}
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setSelectedChannel('all')}>
                  جميع المنصات
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {Object.entries(platformConfig).map(([key, cfg]) => (
                  <DropdownMenuItem key={key} onClick={() => setSelectedChannel(key)}>
                    <PlatformIcon channel={key} className="ms-2 h-4 w-4" />
                    {cfg.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* Tags filter */}
            {availableTags.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2">
                    <Hash className="h-4 w-4" />
                    {selectedTagId ? availableTags.find(t => t.id === selectedTagId)?.name || 'وسم' : 'الوسوم'}
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => setSelectedTagId(null)}>جميع الوسوم</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {availableTags.map(tag => (
                    <DropdownMenuItem key={tag.id} onClick={() => setSelectedTagId(tag.id === selectedTagId ? null : tag.id)}>
                      <span className="ms-2 h-2 w-2 rounded-full" style={{ backgroundColor: tag.color === 'gray' ? '#9ca3af' : tag.color }} />
                      {tag.name} ({tag.usage_count})
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {(selectedChannel !== 'all' || selectedTagId) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setSelectedChannel('all'); setSelectedTagId(null) }}
                className="gap-1 text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
                مسح الفلاتر
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results count */}
      <div className="text-sm text-muted-foreground">
        عرض {conversations.length} من {totalCount} محادثة
      </div>

      {/* Conversations List */}
      {conversations.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Bot className="h-16 w-16 text-muted-foreground/30 mb-4" />
            <p className="text-lg font-medium">لا توجد محادثات</p>
            <p className="text-sm text-muted-foreground">
              {debouncedSearch || selectedChannel !== 'all'
                ? 'جرب تغيير الفلاتر أو البحث'
                : 'لم يتم العثور على محادثات مع المساعد الذكي'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {conversations.map((conv) => (
            <Card
              key={conv.session_id}
              className={cn(
                'cursor-pointer transition-all hover:shadow-card-soft hover:bg-muted/30',
                conv.is_active && 'border-s-4 border-s-success'
              )}
              onClick={() => bulkMode ? toggleSelect(conv.session_id) : openConversation(conv)}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  {/* Bulk checkbox */}
                  {bulkMode && (
                    <Checkbox
                      checked={selectedIds.has(conv.session_id)}
                      onCheckedChange={() => toggleSelect(conv.session_id)}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0"
                    />
                  )}
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <Avatar className="h-12 w-12">
                      <AvatarImage src={conv.contact_avatar_url || undefined} />
                      <AvatarFallback className={cn('text-lg', platformConfig[conv.channel]?.bgColor)}>
                        {(conv.contact_name || conv.platform_identifier || '?').charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className={cn(
                      'absolute -bottom-1 -end-1 h-5 w-5 rounded-full border-2 border-background flex items-center justify-center',
                      platformConfig[conv.channel]?.bgColor || 'bg-muted'
                    )}>
                      <PlatformIcon channel={conv.channel} className="h-3 w-3" />
                    </div>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold truncate">
                          {conv.contact_name || conv.contact_username || conv.platform_identifier || 'مجهول'}
                        </h3>
                        <ContactTierBadge tier={(conv.contact_tier as 'anonymous' | 'recognized' | 'authenticated') || (conv.linked_user_id ? 'authenticated' : 'anonymous')} showLabel={false} />
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0 me-2">
                        {formatTime(conv.last_message_at)}
                      </span>
                    </div>

                    {conv.platform_identifier && (
                      <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                        <Hash className="h-3 w-3" />
                        {conv.platform_identifier}
                        {conv.contact_username && ` • @${conv.contact_username}`}
                      </p>
                    )}

                    <p className="text-sm text-muted-foreground line-clamp-1">
                      {conv.last_message_role === 'assistant' && (
                        <Bot className="inline h-3.5 w-3.5 ms-1 text-primary" />
                      )}
                      {conv.last_message_role === 'user' && (
                        <User className="inline h-3.5 w-3.5 ms-1" />
                      )}
                      {conv.last_message_content || 'لا توجد رسائل'}
                    </p>
                  </div>

                  {/* Right side info */}
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <PlatformBadge channel={conv.channel} />
                      {/* Mode indicator */}
                      {conv.mode === 'human' && (
                        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px] px-1.5 gap-0.5">
                          <User className="h-2.5 w-2.5" /> يدوي
                        </Badge>
                      )}
                      {conv.mode === 'paused' && (
                        <Badge variant="outline" className="bg-background text-muted-foreground border-border text-[10px] px-1.5">
                          متوقف
                        </Badge>
                      )}
                      {/* Window status dot */}
                      <MessagingWindowIndicator
                        channel={conv.channel}
                        windowOpen={conv.window_open}
                        remainingMinutes={0}
                        windowHours={conv.channel === 'telegram' ? 0 : 24}
                        compact
                      />
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {conv.session_message_count}
                      </span>
                      {conv.is_active ? (
                        <Badge variant="outline" className="bg-success/10 text-success border-success/30 text-[10px] px-1.5">
                          نشطة
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-1.5">
                          منتهية
                        </Badge>
                      )}
                    </div>
                    {/* Tags on card */}
                    {conv.tags?.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap mt-1">
                        {conv.tags.slice(0, 3).map(tag => (
                          <span key={tag.id} className="text-[9px] px-1.5 py-0.5 rounded-full bg-muted  text-muted-foreground dark:text-muted-foreground/70">
                            {tag.name}
                          </span>
                        ))}
                        {conv.tags.length > 3 && (
                          <span className="text-[9px] text-muted-foreground">+{conv.tags.length - 3}</span>
                        )}
                      </div>
                    )}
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
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="text-sm text-muted-foreground">
            صفحة {page} من {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* ================================================= */}
      {/* CONVERSATION DETAIL MODAL                          */}
      {/* ================================================= */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-5xl h-[85vh] flex flex-col p-0 gap-0">
          {loadingMessages && !selectedConversation ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : selectedConversation ? (
            <>
              {/* Modal Header */}
              <DialogHeader className="p-5 pb-4 border-b shrink-0">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setModalOpen(false)}
                      className="shrink-0"
                    >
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
                        {selectedConversation.auth_status === 'authenticated' && (
                          <Shield className="h-4 w-4 text-success" />
                        )}
                      </DialogTitle>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <PlatformBadge channel={selectedConversation.channel} />
                        {selectedConversation.is_active ? (
                          <Badge variant="outline" className="bg-success/10 text-success border-success/30 text-xs">
                            نشطة
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs">منتهية</Badge>
                        )}
                        {/* Mode badge */}
                        {selectedConversation.mode === 'human' && (
                          <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-xs gap-1">
                            <User className="h-3 w-3" /> يدوي
                            {selectedConversation.mode_agent_name && (
                              <span className="font-normal">— {selectedConversation.mode_agent_name}</span>
                            )}
                          </Badge>
                        )}
                        {selectedConversation.mode === 'paused' && (
                          <Badge variant="outline" className="bg-muted text-muted-foreground text-xs">متوقف</Badge>
                        )}
                        {/* Tags */}
                        {selectedConversation.tags?.length > 0 && selectedConversation.tags.map(tag => (
                          <Badge key={tag.id} variant="secondary" className="text-[10px] px-1.5" style={{ backgroundColor: `var(--${tag.color}-100, #f3f4f6)` }}>
                            {tag.name}
                          </Badge>
                        ))}
                      </div>
                      {/* Messaging window indicator */}
                      <MessagingWindowIndicator
                        channel={selectedConversation.channel}
                        windowOpen={selectedConversation.window_open}
                        remainingMinutes={selectedConversation.remaining_minutes || 0}
                        windowHours={selectedConversation.window_hours || 24}
                        className="mt-2"
                      />
                    </div>
                  </div>
                  {/* Modal action buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Takeover toggle */}
                    {takeoverActive ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-success border-success/30 hover:bg-success/10"
                        onClick={releaseTakeover}
                        disabled={takeoverLoading}
                      >
                        {takeoverLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
                        إعادة للذكاء الاصطناعي
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-primary border-primary/30 hover:bg-primary/10"
                        onClick={initiateTakeover}
                        disabled={takeoverLoading || !selectedConversation.is_active}
                      >
                        {takeoverLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <User className="h-3.5 w-3.5" />}
                        تولي المحادثة
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => exportConversations(selectedConversation.session_id)}
                      disabled={exporting}
                    >
                      {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                      تصدير
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-warning border-warning/30 hover:bg-warning/10"
                      onClick={() => {
                        setEscalateSubject(`[${platformConfig[selectedConversation.channel]?.label || selectedConversation.channel}] محادثة تحتاج تصعيد`)
                        setEscalateOpen(true)
                      }}
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      تصعيد لتذكرة
                    </Button>
                    {selectedConversation.contact_id && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-success border-success/30 hover:bg-success/10"
                        onClick={() => {
                          window.open(`/manager-customers?search=${encodeURIComponent(selectedConversation.platform_identifier || selectedConversation.contact_name || '')}`, '_blank')
                        }}
                      >
                        <User className="h-3.5 w-3.5" />
                        عرض ملف العميل
                      </Button>
                    )}
                  </div>
                </div>
              </DialogHeader>

              {/* Linked Ticket Banner */}
              {linkedTicket && (
                <div
                  className="px-4 py-2.5 bg-warning/10 dark:bg-warning/30 border-b border-warning/30 dark:border-warning flex items-center justify-between cursor-pointer hover:bg-warning/10 dark:hover:bg-warning/30 transition-colors"
                  onClick={() => {
                    setModalOpen(false)
                    router.push(`/manager-tickets?search=${linkedTicket.ticket_number}`)
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-warning" />
                    <span className="text-sm font-medium text-warning dark:text-warning">
                      تذكرة مرتبطة: #{linkedTicket.ticket_number}
                    </span>
                    <span className="text-xs text-warning dark:text-warning truncate max-w-[200px]">
                      {linkedTicket.subject}
                    </span>
                  </div>
                  <span className="text-xs text-warning">عرض التذكرة ←</span>
                </div>
              )}

              {/* Modal Body */}
              <div className="flex-1 flex overflow-hidden">
                {/* Messages Area */}
                <div className="flex-1 flex flex-col">
                  {/* Message search bar */}
                  <div className="border-b px-4 py-2 flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <Input
                      value={modalSearchQuery}
                      onChange={(e) => {
                        setModalSearchQuery(e.target.value)
                        if (e.target.value.length >= 2) searchMessages(e.target.value)
                        else setModalSearchResults([])
                      }}
                      placeholder="بحث في الرسائل..."
                      className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 px-0"
                    />
                    {modalSearching && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground shrink-0" />}
                    {modalSearchResults.length > 0 && (
                      <Badge variant="secondary" className="text-[10px] shrink-0">{modalSearchResults.length} نتيجة</Badge>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {loadingMessages ? (
                      <div className="flex items-center justify-center h-full">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                        <MessageSquare className="h-12 w-12 mb-2 opacity-30" />
                        <p>لا توجد رسائل</p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isUser = msg.role === 'user'
                        const isAssistant = msg.role === 'assistant'
                        const isSystem = msg.role === 'system'
                        const isInternal = msg.metadata?.type === 'manager_note' || msg.metadata?.is_internal
                        const isBroadcast = msg.metadata?.type === 'broadcast_message' || msg.metadata?.is_broadcast
                        const isWhatsAppTemplate = msg.metadata?.type === 'whatsapp_template' || msg.metadata?.is_template

                        // WhatsApp template messages: rich preview using shared component
                        if (isWhatsAppTemplate) {
                          const tplName = msg.metadata?.template_name ? String(msg.metadata.template_name) : undefined
                          const tplLang = msg.metadata?.template_language ? String(msg.metadata.template_language) : undefined
                          // Reconstruct body: use stored content if it's not a placeholder, otherwise show generic
                          const storedContent = msg.content
                          const isPlaceholder = storedContent.startsWith('[قالب واتساب')
                          const bodyText = isPlaceholder
                            ? 'تم إرسال قالب رسالة مدفوع للعميل'
                            : storedContent
                          return (
                            <div key={msg.id} className="flex justify-end">
                              <div className="max-w-sm space-y-1">
                                <WhatsAppTemplatePreview
                                  templateName={tplName}
                                  bodyText={bodyText}
                                  language={tplLang}
                                  compact
                                />
                                <div className="flex items-center justify-end gap-2 px-1">
                                  <p className="text-[10px] text-muted-foreground">
                                    {formatFullDate(msg.created_at)}
                                  </p>
                                  <DeliveryStatusIcon status={msg.delivery_status} />
                                </div>
                              </div>
                            </div>
                          )
                        }

                        // Broadcast messages: distinct purple/blue styling
                        if (isBroadcast) {
                          return (
                            <div key={msg.id} className="flex justify-center">
                              <div className="bg-primary/10 dark:bg-primary/30 border border-primary/30 dark:border-primary rounded-lg px-4 py-2.5 max-w-lg text-center">
                                <div className="flex items-center justify-center gap-1.5 mb-1">
                                  <Megaphone className="h-3 w-3 text-primary" />
                                  <span className="text-[10px] font-medium text-primary">
                                    رسالة حملة جماعية
                                    {!!msg.metadata?.broadcast_name && ` — ${String(msg.metadata.broadcast_name)}`}
                                  </span>
                                </div>
                                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  {formatFullDate(msg.created_at)}
                                </p>
                              </div>
                            </div>
                          )
                        }

                        if (isSystem || isInternal) {
                          return (
                            <div key={msg.id} className="flex justify-center">
                              <div className="bg-warning/10 dark:bg-warning/30 border border-warning/30 dark:border-warning rounded-lg px-4 py-2 max-w-md text-center">
                                <div className="flex items-center justify-center gap-1.5 mb-1">
                                  <PenLine className="h-3 w-3 text-warning" />
                                  <span className="text-[10px] font-medium text-warning">ملاحظة داخلية</span>
                                </div>
                                <p className="text-sm">{msg.content}</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  {formatFullDate(msg.created_at)}
                                </p>
                              </div>
                            </div>
                          )
                        }

                        return (
                          <div
                            key={msg.id}
                            className={cn('flex gap-2', isUser ? 'justify-end' : 'justify-start')}
                          >
                            {!isUser && (
                              <Avatar className="h-8 w-8 shrink-0 mt-1">
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                  <Bot className="h-4 w-4" />
                                </AvatarFallback>
                              </Avatar>
                            )}
                            <div
                              className={cn(
                                'max-w-[70%] rounded-2xl px-4 py-2.5',
                                isUser
                                  ? 'bg-primary text-primary-foreground rounded-ee-md'
                                  : isAssistant
                                    ? 'bg-muted rounded-es-md'
                                    : 'bg-muted/50 rounded-es-md'
                              )}
                            >
                              <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                              <div className={cn(
                                'flex items-center gap-1.5 mt-1',
                                isUser ? 'justify-start' : 'justify-end'
                              )}>
                                <span className={cn(
                                  'text-[10px]',
                                  isUser ? 'text-primary-foreground/70' : 'text-muted-foreground'
                                )}>
                                  {new Date(msg.created_at).toLocaleTimeString('ar-SA', {
                                    hour: '2-digit', minute: '2-digit',
                                  })}
                                </span>
                                {isAssistant && <DeliveryStatusIcon status={msg.delivery_status} />}
                              </div>
                              {/* AI Quality Scoring buttons for assistant messages */}
                              {isAssistant && (
                                <div className="flex items-center gap-1 mt-1.5">
                                  {msg.feedback ? (
                                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                                      {msg.feedback === 'positive' ? <ThumbsUp className="h-3 w-3 text-success" /> : <ThumbsDown className="h-3 w-3 text-warning" />}
                                      {msg.feedback === 'positive' ? 'جيد' : 'يحتاج تحسين'}
                                    </span>
                                  ) : (
                                    <>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); scoreMessage(msg.id, 'positive') }}
                                        disabled={scoringMessageId === msg.id}
                                        className="p-0.5 rounded hover:bg-success/10 dark:hover:bg-success/30 transition-colors"
                                        title="رد جيد"
                                      >
                                        <ThumbsUp className="h-3 w-3 text-muted-foreground hover:text-success" />
                                      </button>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); scoreMessage(msg.id, 'negative') }}
                                        disabled={scoringMessageId === msg.id}
                                        className="p-0.5 rounded hover:bg-warning/10 dark:hover:bg-warning/30 transition-colors"
                                        title="يحتاج تحسين"
                                      >
                                        <ThumbsDown className="h-3 w-3 text-muted-foreground hover:text-warning" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                            {isUser && (
                              <Avatar className="h-8 w-8 shrink-0 mt-1">
                                <AvatarImage src={selectedConversation.contact_avatar_url || undefined} />
                                <AvatarFallback className="text-xs">
                                  <User className="h-4 w-4" />
                                </AvatarFallback>
                              </Avatar>
                            )}
                          </div>
                        )
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Reply / Note Input Area */}
                  <div className="border-t p-4 shrink-0 space-y-3">
                    {/* Takeover: Direct Reply Input */}
                    {takeoverActive && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <User className="h-4 w-4 text-primary" />
                          <span className="text-xs font-medium text-primary">رد مباشر للعميل (وضع التولي)</span>
                        </div>
                        {/* Window closed warning - template required */}
                        {!selectedConversation.window_open && selectedConversation.channel !== 'telegram' && (
                          <div className="flex items-start gap-2 p-2.5 rounded-md bg-warning/10 dark:bg-warning/30 border border-warning/30 mb-2">
                            <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                            <div className="text-xs text-warning dark:text-warning">
                              <p className="font-medium">نافذة الرسائل المجانية منتهية</p>
                              <p className="mt-0.5">
                                {selectedConversation.channel === 'whatsapp'
                                  ? 'يتطلب إرسال قالب رسالة مدفوع من واتساب. استخدم زر «قوالب الردود» أدناه لاختيار قالب معتمد.'
                                  : selectedConversation.channel === 'messenger' || selectedConversation.channel === 'instagram'
                                    ? 'يمكن استخدام وسم human_agent للنافذة الممتدة (7 أيام). استخدم القوالب للرسائل العادية.'
                                    : 'لا يمكن إرسال رسائل خارج نافذة الرسائل. استخدم القوالب المعتمدة.'}
                              </p>
                            </div>
                          </div>
                        )}
                        {(() => {
                          const needsWaTemplate = !selectedConversation.window_open && selectedConversation.channel === 'whatsapp'
                          const hasTemplate = !!pendingTemplateMeta
                          const canSend = needsWaTemplate
                            ? hasTemplate && !!replyContent.trim()
                            : !!replyContent.trim()
                          return (
                            <div className="space-y-1.5">
                              {needsWaTemplate && !hasTemplate && (
                                <p className="text-[10px] text-destructive font-medium flex items-center gap-1">
                                  <AlertTriangle className="h-3 w-3" />
                                  اختر قالب واتساب أدناه أولاً — لا يمكن إرسال نص حر عندما تكون النافذة مغلقة
                                </p>
                              )}
                              {needsWaTemplate && hasTemplate && (
                                <p className="text-[10px] text-success font-medium flex items-center gap-1">
                                  <CheckCheck className="h-3 w-3" />
                                  قالب محدد: {pendingTemplateMeta?.template_name} — اضغط إرسال
                                </p>
                              )}
                              <div className="flex gap-2">
                                <Textarea
                                  value={replyContent}
                                  onChange={(e) => {
                                    setReplyContent(e.target.value)
                                    if (needsWaTemplate && !e.target.value.startsWith('[')) {
                                      setPendingTemplateMeta(null)
                                    }
                                  }}
                                  placeholder={needsWaTemplate
                                    ? "⬇️ اختر قالب واتساب من القائمة أدناه..."
                                    : "اكتب ردك للعميل..."}
                                  readOnly={needsWaTemplate}
                                  className={cn(
                                    "min-h-[44px] max-h-[100px] resize-none",
                                    needsWaTemplate
                                      ? "border-warning/30 bg-warning/10 cursor-not-allowed"
                                      : !selectedConversation.window_open && selectedConversation.channel !== 'telegram'
                                        ? "border-warning/30 focus:border-warning/30"
                                        : "border-primary/30 focus:border-primary/30"
                                  )}
                                  rows={1}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey && canSend) {
                                      e.preventDefault()
                                      sendReply()
                                    }
                                  }}
                                />
                                <Button
                                  size="icon"
                                  onClick={sendReply}
                                  disabled={!canSend || sendingReply}
                                  className={cn(
                                    "shrink-0",
                                    needsWaTemplate
                                      ? hasTemplate ? "bg-success hover:bg-success" : "bg-muted-foreground/20"
                                      : !selectedConversation.window_open && selectedConversation.channel !== 'telegram'
                                        ? "bg-warning hover:bg-warning"
                                        : "bg-primary hover:bg-primary"
                                  )}
                                  title={needsWaTemplate
                                    ? hasTemplate ? "إرسال قالب واتساب" : "اختر قالب أولاً"
                                    : "إرسال"}
                                >
                                  {sendingReply ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                </Button>
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                    )}

                    {/* Template Picker — auto-prominent when window is closed */}
                    {!selectedConversation.window_open && selectedConversation.channel !== 'telegram' ? (
                      <div className="border border-warning/30 rounded-lg p-2 bg-warning/10 dark:bg-warning/30">
                        <p className="text-[10px] text-warning font-medium mb-1.5 flex items-center gap-1">
                          <FileText className="h-3 w-3" />
                          {selectedConversation.channel === 'whatsapp'
                            ? 'اختر قالب رسالة معتمد (مطلوب — نافذة منتهية)'
                            : 'قوالب الردود المقترحة (نافذة منتهية)'}
                        </p>
                        <TemplatePicker
                          channel={selectedConversation.channel}
                          contactName={selectedConversation.contact_name}
                          ticketNumber={null}
                          windowOpen={selectedConversation.window_open}
                          onSelect={(content, meta) => {
                            // WhatsApp Business templates MUST go to reply (customer-facing),
                            // never to notes. Auto-activate takeover if needed.
                            if (meta?.type === 'whatsapp_template') {
                              if (!takeoverActive) {
                                setTakeoverActive(true)
                                // Trigger takeover on the server
                                fetch(`/api/manager/social-conversations/${selectedConversation.session_id}/takeover`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ action: 'start' }),
                                }).catch(() => {})
                              }
                              setReplyContent(content)
                              setPendingTemplateMeta(meta)
                            } else if (takeoverActive) {
                              setReplyContent(content)
                              setPendingTemplateMeta(meta || null)
                            } else {
                              setNoteContent(content)
                            }
                          }}
                          className="w-full"
                        />
                      </div>
                    ) : (
                      <TemplatePicker
                        channel={selectedConversation.channel}
                        contactName={selectedConversation.contact_name}
                        ticketNumber={null}
                        windowOpen={selectedConversation.window_open}
                        onSelect={(content, meta) => {
                          if (meta?.type === 'whatsapp_template' || takeoverActive) {
                            if (meta?.type === 'whatsapp_template' && !takeoverActive) {
                              setTakeoverActive(true)
                              fetch(`/api/manager/social-conversations/${selectedConversation.session_id}/takeover`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'start' }),
                              }).catch(() => {})
                            }
                            setReplyContent(content)
                            setPendingTemplateMeta(meta || null)
                          } else {
                            setNoteContent(content)
                          }
                        }}
                        className="w-full"
                      />
                    )}

                    <div className="flex items-center gap-2 mb-2">
                      <PenLine className="h-4 w-4 text-warning" />
                      <span className="text-xs font-medium text-warning">إضافة ملاحظة داخلية</span>
                    </div>
                    <div className="flex gap-2">
                      <Textarea
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        placeholder="اكتب ملاحظة داخلية للفريق..."
                        className="min-h-[44px] max-h-[100px] resize-none"
                        rows={1}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            sendNote()
                          }
                        }}
                      />
                      <Button
                        size="icon"
                        onClick={sendNote}
                        disabled={!noteContent.trim() || sendingNote}
                        className="shrink-0"
                      >
                        {sendingNote ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Contact Info Sidebar */}
                <div className="w-72 border-e bg-muted/30 overflow-y-auto p-5 space-y-5 hidden lg:block">
                  <div>
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <User className="h-4 w-4" />
                      معلومات جهة الاتصال
                    </h3>
                    <div className="space-y-2.5 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">الاسم</p>
                        <p className="font-medium">{selectedConversation.contact_name || 'غير معروف'}</p>
                      </div>
                      {selectedConversation.contact_username && (
                        <div>
                          <p className="text-xs text-muted-foreground">اسم المستخدم</p>
                          <p className="font-medium">@{selectedConversation.contact_username}</p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs text-muted-foreground">معرف المنصة</p>
                        <p className="font-mono text-xs break-all">{selectedConversation.platform_identifier || '-'}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">مستوى العميل</p>
                        <ContactTierManager
                          contact={{
                            contact_id: selectedConversation.contact_id || '',
                            platform: selectedConversation.channel,
                            display_name: selectedConversation.contact_name,
                            platform_identifier: selectedConversation.platform_identifier,
                          }}
                          authStatus={selectedConversation.auth_status === 'authenticated' ? 'authenticated' : 'unauthenticated'}
                          linkedUserId={selectedConversation.linked_user_id}
                          isRecognized={selectedConversation.contact_tier === 'recognized'}
                          variant="inline"
                          onTierChanged={() => {
                            // Reload conversation to reflect tier change
                            if (selectedConversation) {
                              openConversation(selectedConversation)
                            }
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {selectedConversation.linked_user_name && (
                    <div>
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        الحساب المرتبط
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div>
                          <p className="text-xs text-muted-foreground">الاسم</p>
                          <p className="font-medium">{selectedConversation.linked_user_name}</p>
                        </div>
                        {selectedConversation.linked_user_email && (
                          <div>
                            <p className="text-xs text-muted-foreground">البريد</p>
                            <p className="text-xs break-all">{selectedConversation.linked_user_email}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <Eye className="h-4 w-4" />
                      إحصائيات
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-background rounded-lg p-2.5 text-center">
                        <p className="text-lg font-bold">{selectedConversation.contact_total_messages}</p>
                        <p className="text-[10px] text-muted-foreground">إجمالي الرسائل</p>
                      </div>
                      <div className="bg-background rounded-lg p-2.5 text-center">
                        <p className="text-lg font-bold">{selectedConversation.contact_total_sessions}</p>
                        <p className="text-[10px] text-muted-foreground">الجلسات</p>
                      </div>
                      <div className="bg-background rounded-lg p-2.5 text-center col-span-2">
                        <p className="text-xs font-medium">{formatFullDate(selectedConversation.started_at)}</p>
                        <p className="text-[10px] text-muted-foreground">بداية الجلسة</p>
                      </div>
                    </div>
                  </div>

                  {/* Template Messages Stats */}
                  {contactTemplateStats && contactTemplateStats.total_messages > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        رسائل القوالب
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-success/10 dark:bg-success/30 rounded-lg p-2 text-center">
                          <p className="text-lg font-bold text-success">{contactTemplateStats.total_messages}</p>
                          <p className="text-[10px] text-muted-foreground">إجمالي</p>
                        </div>
                        <div className="bg-primary/10 dark:bg-primary/30 rounded-lg p-2 text-center">
                          <p className="text-lg font-bold text-primary">{contactTemplateStats.delivered_count}</p>
                          <p className="text-[10px] text-muted-foreground">مُسلّم</p>
                        </div>
                        <div className="bg-warning/10 dark:bg-warning/30 rounded-lg p-2 text-center">
                          <p className="text-lg font-bold text-warning">{contactTemplateStats.marketing_messages}</p>
                          <p className="text-[10px] text-muted-foreground">تسويقي</p>
                        </div>
                        <div className="bg-primary/10 dark:bg-primary/30 rounded-lg p-2 text-center">
                          <p className="text-lg font-bold text-primary">{contactTemplateStats.broadcast_messages}</p>
                          <p className="text-[10px] text-muted-foreground">بث</p>
                        </div>
                      </div>
                      {contactTemplateStats.last_template_sent_at && (
                        <p className="text-[10px] text-muted-foreground mt-2 text-center">
                          آخر قالب: {formatTime(contactTemplateStats.last_template_sent_at)}
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      معلومات الجلسة
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">رسائل الجلسة</p>
                        <p className="font-medium">{selectedConversation.session_message_count}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">آخر نشاط</p>
                        <p className="font-medium">{formatTime(selectedConversation.last_message_at)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-muted-foreground">لم يتم العثور على المحادثة</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Escalation Dialog */}
      <Dialog open={escalateOpen} onOpenChange={setEscalateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ticket className="h-5 w-5 text-warning" />
              تصعيد المحادثة إلى تذكرة
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">عنوان التذكرة</label>
              <Input
                value={escalateSubject}
                onChange={(e) => setEscalateSubject(e.target.value)}
                placeholder="أدخل عنوان التذكرة..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEscalateOpen(false)}>
                إلغاء
              </Button>
              <Button
                onClick={escalateToTicket}
                disabled={!escalateSubject.trim() || escalating}
                className="gap-1.5"
              >
                {escalating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ticket className="h-4 w-4" />}
                إنشاء تذكرة
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Wrapper with Suspense for useSearchParams
export default function AIConversationsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-full"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>}>
      <AIConversationsPageContent />
    </Suspense>
  )
}
