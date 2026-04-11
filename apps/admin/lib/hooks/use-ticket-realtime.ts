'use client'

import { useEffect, useCallback, useRef } from 'react'
import { useRealtimeSubscription, RealtimePayload } from '@/lib/realtime'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/app/providers'

// =====================================================
// Ticket Realtime Hook
// =====================================================
// Provides real-time updates for ticket-related pages
// with toast notifications and auto-refresh callbacks
// =====================================================

interface TicketRecord {
  id: string
  ticket_number?: string
  subject?: string
  status?: string
  assignee_id?: string | null
  requester_id?: string
  team_id?: string
  is_escalated?: boolean
  [key: string]: unknown
}

interface MessageRecord {
  id: string
  ticket_id: string
  sender_id?: string
  content?: string
  [key: string]: unknown
}

interface TicketRealtimeOptions {
  // For single ticket pages (detail view)
  ticketId?: string

  // Callbacks for different events
  onTicketUpdate?: (ticket: TicketRecord) => void
  onStatusChange?: (ticket: TicketRecord, oldStatus: string, newStatus: string) => void
  onNewMessage?: (message: MessageRecord) => void
  onAssignment?: (ticket: TicketRecord) => void
  onNewTicket?: (ticket: TicketRecord) => void
  onEscalation?: (ticket: TicketRecord) => void

  // Options
  enableToasts?: boolean
  enabled?: boolean
}

interface TicketRealtimeResult {
  isConnected: boolean
}

export function useTicketRealtime(options: TicketRealtimeOptions = {}): TicketRealtimeResult {
  const {
    ticketId,
    onTicketUpdate,
    onStatusChange,
    onNewMessage,
    onAssignment,
    onNewTicket,
    onEscalation,
    enableToasts = true,
    enabled = true
  } = options

  const { toast } = useToast()
  const { user } = useAuth()
  const isConnectedRef = useRef(false)

  // Hook initialized - ready for realtime events

  // Ticket table subscription callback
  const handleTicketChange = useCallback((payload: RealtimePayload<TicketRecord>) => {
    const ticket = payload.new
    const oldTicket = payload.old

    console.log('🎫 Ticket change received:', payload.eventType, ticket?.id, { ticketId, matches: ticket?.id === ticketId })

    if (!ticket) return

    // If ticketId is specified, only handle that ticket
    if (ticketId && ticket.id !== ticketId) return

    console.log('🎫 Processing ticket event:', payload.eventType)

    // Handle different event types
    switch (payload.eventType) {
      case 'INSERT':
        // New ticket created
        onNewTicket?.(ticket)

        // Toast for new queue tickets (agents)
        if (enableToasts && !ticket.assignee_id && user?.role === 'support_agent') {
          toast({
            title: 'تذكرة جديدة في الطابور',
            description: `#${ticket.ticket_number}: ${ticket.subject}`,
          })
        }
        break

      case 'UPDATE':
        // General update callback
        onTicketUpdate?.(ticket)

        // Status change detection
        if (oldTicket?.status !== ticket.status) {
          onStatusChange?.(ticket, oldTicket?.status || '', ticket.status || '')

          if (enableToasts) {
            const statusLabels: Record<string, string> = {
              open: 'مفتوحة',
              in_progress: 'قيد المعالجة',
              pending: 'معلقة',
              resolved: 'تم الحل',
              closed: 'مغلقة'
            }
            toast({
              title: 'تحديث حالة التذكرة',
              description: `#${ticket.ticket_number}: ${statusLabels[ticket.status || ''] || ticket.status}`,
            })
          }
        }

        // Assignment detection
        if (oldTicket?.assignee_id !== ticket.assignee_id && ticket.assignee_id === user?.id) {
          onAssignment?.(ticket)

          if (enableToasts) {
            toast({
              title: 'تم تعيين تذكرة لك',
              description: `#${ticket.ticket_number}: ${ticket.subject}`,
            })
          }
        }

        // Escalation detection
        if (!oldTicket?.is_escalated && ticket.is_escalated) {
          onEscalation?.(ticket)

          if (enableToasts && (user?.role === 'support_manager' || user?.role === 'system_admin')) {
            toast({
              title: 'تصعيد جديد',
              description: `#${ticket.ticket_number}: ${ticket.subject}`,
              variant: 'destructive',
            })
          }
        }
        break

      case 'DELETE':
        // Ticket deleted (rarely used)
        onTicketUpdate?.(ticket)
        break
    }
  }, [ticketId, onTicketUpdate, onStatusChange, onAssignment, onNewTicket, onEscalation, enableToasts, toast, user])

  // Message table subscription callback
  const handleMessageChange = useCallback((payload: RealtimePayload<MessageRecord>) => {
    const message = payload.new

    if (!message) return

    // If ticketId is specified, only handle messages for that ticket
    if (ticketId && message.ticket_id !== ticketId) return

    console.log('💬 Message realtime event:', payload.eventType, message.id)

    if (payload.eventType === 'INSERT') {
      onNewMessage?.(message)

      // Don't toast for own messages
      if (enableToasts && message.sender_id !== user?.id) {
        toast({
          title: 'رسالة جديدة',
          description: (message.content?.substring(0, 50) || '') + ((message.content?.length || 0) > 50 ? '...' : ''),
        })
      }
    }
  }, [ticketId, onNewMessage, enableToasts, toast, user])

  // Subscribe to tickets table
  const ticketSubscription = useRealtimeSubscription(
    'tickets',
    handleTicketChange as (payload: RealtimePayload) => void,    {
      enabled: enabled && !!user,
      filter: ticketId ? `id=eq.${ticketId}` : undefined
    }
  )

  // Subscribe to messages table (only if ticketId is specified or we need message events)
  const messageSubscription = useRealtimeSubscription(
    'ticket_messages',
    handleMessageChange as (payload: RealtimePayload) => void,    {
      enabled: enabled && !!user && (!!ticketId || !!onNewMessage),
      filter: ticketId ? `ticket_id=eq.${ticketId}` : undefined
    }
  )

  // Track connection status
  useEffect(() => {
    isConnectedRef.current = !!(ticketSubscription || messageSubscription)
  }, [ticketSubscription, messageSubscription])

  return {
    isConnected: isConnectedRef.current
  }
}

// =====================================================
// Specialized hooks for specific use cases
// =====================================================

// Hook for ticket list pages (Customer/Agent My Tickets) with debouncing
export function useTicketListRealtime(onRefresh: () => void) {
  const lastRefreshRef = useRef<number>(0)
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  // User context available for future role-based filtering
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { user } = useAuth()

  const handleRefresh = useCallback(() => {
    const now = Date.now()

    // Debounce: prevent refreshing more than once every 3 seconds
    if (now - lastRefreshRef.current < 3000) {
      // Schedule a delayed refresh if not already scheduled
      if (!debounceTimeoutRef.current) {
        debounceTimeoutRef.current = setTimeout(() => {
          console.log('🎫 Ticket list: Debounced refresh triggered')
          lastRefreshRef.current = Date.now()
          debounceTimeoutRef.current = null
          onRefresh()
        }, 3000)
      }
      return
    }

    console.log('🎫 Ticket list: Refreshing...')
    lastRefreshRef.current = now
    onRefresh()
  }, [onRefresh])

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current)
      }
    }
  }, [])

  return useTicketRealtime({
    onTicketUpdate: handleRefresh,
    onStatusChange: handleRefresh,
    onAssignment: handleRefresh,
    enableToasts: false  // Disable toasts here - let NotificationToastProvider handle it
  })
}

// Hook for queue page (Agent)
export function useQueueRealtime(onRefresh: () => void) {
  // Wrap the callback with logging
  const handleNewTicket = useCallback((ticket: TicketRecord) => {
    console.log('🆕 Queue: New ticket detected, refreshing...', ticket?.id)
    onRefresh()
  }, [onRefresh])

  const handleAssignment = useCallback((ticket: TicketRecord) => {
    console.log('📋 Queue: Assignment changed, refreshing...', ticket?.id)
    onRefresh()
  }, [onRefresh])

  return useTicketRealtime({
    onNewTicket: handleNewTicket,
    onAssignment: handleAssignment,
    onTicketUpdate: handleNewTicket, // Also refresh on any update for queue
    enableToasts: true
  })
}

// Hook for ticket detail page
// Supports both positional args and options object
export function useTicketDetailRealtime(
  ticketId: string,
  optionsOrOnTicketUpdate?: { onTicketUpdate?: (ticket?: TicketRecord) => void; onNewMessage?: (message?: MessageRecord) => void } | ((ticket?: TicketRecord) => void),
  onNewMessage?: (message?: MessageRecord) => void
) {
  // Handle both calling conventions
  const options = typeof optionsOrOnTicketUpdate === 'function'
    ? { onTicketUpdate: optionsOrOnTicketUpdate, onNewMessage }
    : optionsOrOnTicketUpdate || {}

  return useTicketRealtime({
    ticketId,
    onTicketUpdate: options.onTicketUpdate,
    onNewMessage: options.onNewMessage,
    enableToasts: true
  })
}

// Hook for manager dashboard with debouncing to prevent infinite refresh loops
export function useManagerDashboardRealtime(onRefresh: () => void) {
  const lastRefreshRef = useRef<number>(0)
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const onRefreshRef = useRef(onRefresh)
  
  // Keep ref updated without triggering re-renders
  onRefreshRef.current = onRefresh

  const handleRefresh = useCallback(() => {
    const now = Date.now()

    // Debounce: prevent refreshing more than once every 5 seconds
    if (now - lastRefreshRef.current < 5000) {
      // Schedule a delayed refresh if not already scheduled
      if (!debounceTimeoutRef.current) {
        debounceTimeoutRef.current = setTimeout(() => {
          console.log('📊 Manager Dashboard: Debounced refresh triggered')
          lastRefreshRef.current = Date.now()
          debounceTimeoutRef.current = null
          onRefreshRef.current()
        }, 5000)
      }
      return
    }

    console.log('📊 Manager Dashboard: Refreshing...')
    lastRefreshRef.current = now
    onRefreshRef.current()
  }, []) // No dependencies - uses refs

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current)
      }
    }
  }, [])

  return useTicketRealtime({
    onTicketUpdate: handleRefresh,
    onNewTicket: handleRefresh,
    onEscalation: handleRefresh,
    enableToasts: false  // Disable toasts here - let NotificationToastProvider handle it
  })
}

// Hook for escalations page
export function useEscalationsRealtime(onRefresh: () => void) {
  return useTicketRealtime({
    onEscalation: onRefresh,
    enableToasts: true
  })
}

// Hook for manager conversations page with debouncing
export function useConversationsRealtime(onRefresh: () => void) {
  const lastRefreshRef = useRef<number>(0)
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleRefresh = useCallback(() => {
    const now = Date.now()

    // Debounce: prevent refreshing more than once every 2 seconds
    if (now - lastRefreshRef.current < 2000) {
      // Schedule a delayed refresh if not already scheduled
      if (!debounceTimeoutRef.current) {
        debounceTimeoutRef.current = setTimeout(() => {
          console.log('💬 Conversations: Debounced refresh triggered')
          lastRefreshRef.current = Date.now()
          debounceTimeoutRef.current = null
          onRefresh()
        }, 2000)
      }
      return
    }

    console.log('💬 Conversations: Activity detected, refreshing...')
    lastRefreshRef.current = now
    onRefresh()
  }, [onRefresh])

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current)
      }
    }
  }, [])

  return useTicketRealtime({
    onTicketUpdate: handleRefresh,
    onNewMessage: handleRefresh,
    onStatusChange: handleRefresh,
    enableToasts: false  // Disable toasts to avoid noise in conversation monitoring
  })
}

export default useTicketRealtime

