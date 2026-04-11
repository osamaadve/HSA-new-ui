'use client'

import { useEffect, useCallback, useRef, useState } from 'react'
import { useRealtimeSubscription, RealtimePayload } from '@/lib/realtime'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/app/providers'
import { useBrowserNotifications } from './use-browser-notifications'

// =====================================================
// AI Conversation Real-Time Hook
// =====================================================
// Provides real-time updates for AI conversation management
// with support for both list and detail views.
//
// Features:
//   - Session updates (mode changes, new sessions, ended sessions)
//   - Message updates (new messages, delivery status)
//   - Alert notifications (keyword matches)
//   - Tag changes
//   - Browser notifications
//   - Optimistic update helpers
// =====================================================

// Types
export interface AIConversation {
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
  mode: string
  mode_changed_at: string | null
  mode_changed_by: string | null
  last_user_message_at: string | null
  window_open: boolean
  tags: Array<{ id: string; name: string; color: string }>
}

export interface AIConversationMessage {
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

export interface AIConversationAlert {
  id: string
  rule_id: string | null
  session_id: string
  contact_id: string | null
  channel: string
  alert_type: string
  title: string
  body: string | null
  matched_keywords: string[]
  created_at: string
}

// Platform labels for toasts
const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: 'واتساب',
  messenger: 'ماسنجر',
  instagram: 'انستغرام',
  telegram: 'تليجرام',
  tiktok: 'تيك توك',
  web: 'ويب',
}

// =====================================================
// Main Hook Options
// =====================================================

export interface UseAIConversationRealtimeOptions {
  // For detail view: filter to specific session
  sessionId?: string

  // Callbacks for different events
  onNewSession?: (session: Partial<AIConversation>) => void
  onSessionUpdate?: (newSession: Partial<AIConversation>, oldSession: Partial<AIConversation>) => void
  onSessionEnded?: (sessionId: string) => void
  onModeChange?: (sessionId: string, newMode: string, agentId: string | null) => void

  onNewMessage?: (message: AIConversationMessage) => void
  onMessageUpdate?: (message: Partial<AIConversationMessage>) => void
  onDeliveryStatusChange?: (messageId: string, newStatus: string) => void

  onNewAlert?: (alert: AIConversationAlert) => void
  onTagChange?: (sessionId: string, tagId: string, action: 'added' | 'removed') => void

  // Options
  enableToasts?: boolean
  enableBrowserNotifications?: boolean
  enabled?: boolean
}

export interface UseAIConversationRealtimeResult {
  isConnected: boolean
}

// =====================================================
// Main Hook Implementation
// =====================================================

export function useAIConversationRealtime(
  options: UseAIConversationRealtimeOptions = {}
): UseAIConversationRealtimeResult {
  const {
    sessionId,
    onNewSession,
    onSessionUpdate,
    onSessionEnded,
    onModeChange,
    onNewMessage,
    onMessageUpdate,
    onDeliveryStatusChange,
    onNewAlert,
    onTagChange,
    enableToasts = true,
    enableBrowserNotifications = false,
    enabled = true,
  } = options

  const { toast } = useToast()
  const { user } = useAuth()
  const { notify, hasPermission } = useBrowserNotifications()
  const [isConnected, setIsConnected] = useState(false)

  // Latch: once user is loaded, keep isReady true to prevent enabled toggling
  // from false→true during initial render, which causes subscription churn.
  const userReadyRef = useRef(false)
  if (user) userReadyRef.current = true
  const isReady = enabled && userReadyRef.current

  // Debug: Log hook initialization (only once per sessionId change)
  useEffect(() => {
    console.log('🤖 AI RT Hook: Initialized', {
      enabled,
      isReady,
      userId: user?.id,
      sessionId: sessionId || 'all',
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  // Store callbacks in refs to avoid re-subscribing
  const callbacksRef = useRef({
    onNewSession,
    onSessionUpdate,
    onSessionEnded,
    onModeChange,
    onNewMessage,
    onMessageUpdate,
    onDeliveryStatusChange,
    onNewAlert,
    onTagChange,
  })

  // Update refs when callbacks change
  useEffect(() => {
    callbacksRef.current = {
      onNewSession,
      onSessionUpdate,
      onSessionEnded,
      onModeChange,
      onNewMessage,
      onMessageUpdate,
      onDeliveryStatusChange,
      onNewAlert,
      onTagChange,
    }
  }, [
    onNewSession,
    onSessionUpdate,
    onSessionEnded,
    onModeChange,
    onNewMessage,
    onMessageUpdate,
    onDeliveryStatusChange,
    onNewAlert,
    onTagChange,
  ])

  // =====================================================
  // Session Changes Handler
  // =====================================================

  const handleSessionChange = useCallback(
    (payload: RealtimePayload) => {
      const newSession = payload.new as (Partial<AIConversation> & { id?: string }) | undefined
      const oldSession = payload.old as (Partial<AIConversation> & { id?: string }) | undefined

      // chat_sessions table uses 'id' as primary key, not 'session_id'
      const newId = (newSession?.id || newSession?.session_id) as string | undefined
      const oldId = (oldSession?.id || oldSession?.session_id) as string | undefined

      // Filter by sessionId if specified (detail view)
      if (sessionId && newId !== sessionId && oldId !== sessionId) {
        return
      }

      const sessionIdValue = (newId || oldId) as string

      switch (payload.eventType) {
        case 'INSERT':
          if (newSession) {
            console.log('🤖 RT: New session', sessionIdValue)
            callbacksRef.current.onNewSession?.(newSession)

            if (enableToasts) {
              const channel = newSession.channel as string
              toast({
                title: `🆕 محادثة جديدة${channel ? ` عبر ${CHANNEL_LABELS[channel] || channel}` : ''}`,
                description: (newSession.contact_name as string) || 'جهة اتصال جديدة',
              })
            }

            if (enableBrowserNotifications && hasPermission) {
              notify(
                'محادثة جديدة',
                `${newSession.contact_name || 'جهة اتصال جديدة'} عبر ${CHANNEL_LABELS[newSession.channel || ''] || ''}`
              )
            }
          }
          break

        case 'UPDATE':
          if (newSession && oldSession) {
            console.log('🤖 RT: Session update', sessionIdValue)
            callbacksRef.current.onSessionUpdate?.(newSession, oldSession)

            // Detect mode change
            if (newSession.mode !== oldSession.mode) {
              const agentId = (newSession.mode_changed_by as string) || null
              console.log('🤖 RT: Mode change', oldSession.mode, '→', newSession.mode)
              callbacksRef.current.onModeChange?.(sessionIdValue, newSession.mode as string, agentId)

              if (enableToasts) {
                if (newSession.mode === 'human') {
                  toast({ title: '👤 تم تولي المحادثة', description: 'تم التبديل إلى الوضع اليدوي' })
                } else if (newSession.mode === 'ai' && oldSession.mode === 'human') {
                  toast({ title: '🤖 تم إعادة المحادثة للذكاء الاصطناعي' })
                }
              }
            }

            // Detect session ended
            if (!oldSession.ended_at && newSession.ended_at) {
              callbacksRef.current.onSessionEnded?.(sessionIdValue)

              if (enableToasts) {
                toast({
                  title: '✅ انتهت المحادثة',
                  description: (newSession.contact_name as string) || '',
                })
              }
            }
          }
          break

        case 'DELETE':
          if (oldSession) {
            console.log('🤖 RT: Session deleted', sessionIdValue)
            callbacksRef.current.onSessionEnded?.(sessionIdValue)
          }
          break
      }
    },
    [sessionId, enableToasts, enableBrowserNotifications, hasPermission, toast, notify]
  )

  // =====================================================
  // Message Changes Handler
  // =====================================================

  const handleMessageChange = useCallback(
    (payload: RealtimePayload) => {
      const message = payload.new as Partial<AIConversationMessage> | undefined
      const oldMessage = payload.old as Partial<AIConversationMessage> | undefined

      if (!message) return

      // Filter by sessionId if specified
      if (sessionId && message.session_id !== sessionId) return

      // Social channels for toast notifications
      const socialChannels = ['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok', 'web']
      const isSocialChannel = message.channel && socialChannels.includes(message.channel)

      switch (payload.eventType) {
        case 'INSERT':
          console.log('🤖 RT: New message', message.id, 'role:', message.role, 'channel:', message.channel)
          callbacksRef.current.onNewMessage?.(message as AIConversationMessage)

          // Show toasts only for social channel user messages
          if (enableToasts && message.role === 'user' && isSocialChannel) {
            const preview = message.content
              ? message.content.length > 60
                ? message.content.substring(0, 60) + '...'
                : message.content
              : ''
            toast({
              title: `💬 رسالة جديدة عبر ${CHANNEL_LABELS[message.channel || ''] || message.channel}`,
              description: preview || 'رسالة جديدة',
            })
          }

          if (enableBrowserNotifications && hasPermission && message.role === 'user' && isSocialChannel) {
            notify(
              `رسالة جديدة - ${CHANNEL_LABELS[message.channel || ''] || ''}`,
              message.content?.substring(0, 100) || ''
            )
          }
          break

        case 'UPDATE':
          if (message && oldMessage) {
            callbacksRef.current.onMessageUpdate?.(message)

            // Detect delivery status change
            if (message.delivery_status !== oldMessage.delivery_status) {
              console.log('🤖 RT: Delivery status', message.id, '→', message.delivery_status)
              callbacksRef.current.onDeliveryStatusChange?.(
                message.id as string,
                message.delivery_status as string
              )
            }
          }
          break
      }
    },
    [sessionId, enableToasts, enableBrowserNotifications, hasPermission, toast, notify]
  )

  // =====================================================
  // Alert Changes Handler
  // =====================================================

  const handleAlertChange = useCallback(
    (payload: RealtimePayload) => {
      if (payload.eventType !== 'INSERT') return

      const alert = payload.new as AIConversationAlert | undefined
      if (!alert) return

      console.log('🤖 RT: New alert', alert.id, alert.alert_type)
      callbacksRef.current.onNewAlert?.(alert)

      if (enableToasts) {
        toast({
          title: alert.title || '🔔 تنبيه جديد',
          description: alert.body || '',
          variant: 'destructive',
        })
      }

      if (enableBrowserNotifications && hasPermission) {
        notify(alert.title || 'تنبيه', alert.body || '')
      }
    },
    [enableToasts, enableBrowserNotifications, hasPermission, toast, notify]
  )

  // =====================================================
  // Tag Changes Handler
  // =====================================================

  const handleTagChange = useCallback(
    (payload: RealtimePayload) => {
      const newTag = payload.new as { session_id: string; tag_id: string } | undefined
      const oldTag = payload.old as { session_id: string; tag_id: string } | undefined

      // Filter by sessionId if specified
      const targetSessionId = newTag?.session_id || oldTag?.session_id
      if (sessionId && targetSessionId !== sessionId) return

      if (payload.eventType === 'INSERT' && newTag) {
        console.log('🤖 RT: Tag added', newTag.tag_id, 'to', newTag.session_id)
        callbacksRef.current.onTagChange?.(newTag.session_id, newTag.tag_id, 'added')
      } else if (payload.eventType === 'DELETE' && oldTag) {
        console.log('🤖 RT: Tag removed', oldTag.tag_id, 'from', oldTag.session_id)
        callbacksRef.current.onTagChange?.(oldTag.session_id, oldTag.tag_id, 'removed')
      }
    },
    [sessionId]
  )

  // =====================================================
  // Subscriptions
  // =====================================================

  // Subscribe to chat_sessions
  const sessionSubscription = useRealtimeSubscription(
    'chat_sessions',
    handleSessionChange,
    {
      enabled: isReady,
      filter: sessionId ? `id=eq.${sessionId}` : undefined,
    }
  )

  // Subscribe to chat_messages
  const messageSubscription = useRealtimeSubscription(
    'chat_messages',
    handleMessageChange,
    {
      enabled: isReady,
      filter: sessionId ? `session_id=eq.${sessionId}` : undefined,
    }
  )

  // Subscribe to ai_conversation_alerts
  const alertSubscription = useRealtimeSubscription(
    'ai_conversation_alerts',
    handleAlertChange,
    {
      enabled: isReady && enableToasts,
    }
  )

  // Subscribe to conversation_session_tags
  const tagSubscription = useRealtimeSubscription(
    'conversation_session_tags',
    handleTagChange,
    {
      enabled: isReady && !!callbacksRef.current.onTagChange,
      filter: sessionId ? `session_id=eq.${sessionId}` : undefined,
    }
  )

  // Track connection status
  useEffect(() => {
    const connected = !!(
      sessionSubscription ||
      messageSubscription ||
      alertSubscription ||
      tagSubscription
    )
    setIsConnected(connected)
    console.log('🤖 AI RT Hook: Connection status', {
      connected,
      sessions: !!sessionSubscription,
      messages: !!messageSubscription,
      alerts: !!alertSubscription,
      tags: !!tagSubscription,
    })
  }, [sessionSubscription, messageSubscription, alertSubscription, tagSubscription])

  return {
    isConnected,
  }
}

/**
 * Hook for AI conversation list view (manager/agent pages)
 * Provides debounced refresh and in-place list updates
 */
export function useAIConversationListRealtime(
  onRefresh: () => void,
  options?: {
    onNewMessageForList?: (message: AIConversationMessage) => void
    onSessionUpdateForList?: (session: Partial<AIConversation>, oldSession: Partial<AIConversation>) => void
    enableToasts?: boolean
  }
) {
  const lastRefreshRef = useRef<number>(0)
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const onRefreshRef = useRef(onRefresh)

  onRefreshRef.current = onRefresh

  const debouncedRefresh = useCallback(() => {
    const now = Date.now()
    if (now - lastRefreshRef.current < 3000) {
      if (!debounceTimeoutRef.current) {
        debounceTimeoutRef.current = setTimeout(() => {
          console.log('🤖 AI List: Debounced refresh')
          lastRefreshRef.current = Date.now()
          debounceTimeoutRef.current = null
          onRefreshRef.current()
        }, 3000)
      }
      return
    }
    console.log('🤖 AI List: Immediate refresh')
    lastRefreshRef.current = now
    onRefreshRef.current()
  }, [])

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current)
      }
    }
  }, [])

  return useAIConversationRealtime({
    onNewSession: debouncedRefresh,
    onSessionUpdate: options?.onSessionUpdateForList || debouncedRefresh,
    onNewMessage: options?.onNewMessageForList,
    enableToasts: options?.enableToasts ?? true,
  })
}

/**
 * Hook for AI conversation detail view (modal/page)
 * Provides real-time message updates and mode sync
 */
export function useAIConversationDetailRealtime(
  sessionId: string,
  options?: {
    onNewMessage?: (message: AIConversationMessage) => void
    onModeChange?: (mode: string, agentId: string | null) => void
    onDeliveryStatusChange?: (messageId: string, status: string) => void
    enableToasts?: boolean
  }
) {
  // Disable subscriptions when no sessionId to avoid conflicts with list hook
  const hasSession = !!sessionId && sessionId.length > 0
  
  return useAIConversationRealtime({
    sessionId: hasSession ? sessionId : undefined,
    enabled: hasSession, // Only subscribe when we have a valid session
    onNewMessage: options?.onNewMessage,
    onModeChange: options?.onModeChange
      ? (sid, mode, agentId) => {
          if (sid === sessionId) {
            options.onModeChange?.(mode, agentId)
          }
        }
      : undefined,
    onDeliveryStatusChange: options?.onDeliveryStatusChange,
    enableToasts: options?.enableToasts ?? false, // Disable toasts in detail view by default
  })
}

export default useAIConversationRealtime
