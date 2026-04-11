'use client'

import { useEffect, useCallback, useRef, useState } from 'react'
import { useRealtimeSubscription, RealtimePayload } from '@/lib/realtime'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/app/providers'

// =====================================================
// Broadcast Real-Time Hook
// =====================================================
// Provides real-time updates for broadcast management
// with support for both list and detail views.
//
// Features:
//   - Broadcast status changes (draft → sending → completed, auto-paused, failed)
//   - Progress counter updates (sent_count, failed_count, etc.)
//   - Toast notifications on status transitions
// =====================================================

// Status labels for toasts
const STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  scheduled: 'مجدول',
  sending: 'جاري الإرسال',
  paused: 'متوقف',
  completed: 'مكتمل',
  cancelled: 'ملغي',
  failed: 'فشل',
}

const STATUS_EMOJI: Record<string, string> = {
  sending: '📤',
  paused: '⏸',
  completed: '✅',
  cancelled: '🚫',
  failed: '❌',
  scheduled: '📅',
}

// =====================================================
// Types
// =====================================================

export interface BroadcastRealtimeData {
  id: string
  name?: string
  status?: string
  total_recipients?: number
  sent_count?: number
  delivered_count?: number
  read_count?: number
  failed_count?: number
  skipped_count?: number
  started_at?: string | null
  completed_at?: string | null
  paused_at?: string | null
}

export interface UseBroadcastRealtimeOptions {
  broadcastId?: string
  onStatusChange?: (broadcastId: string, newStatus: string, oldStatus: string) => void
  onProgressUpdate?: (broadcastId: string, data: Partial<BroadcastRealtimeData>) => void
  onBroadcastCompleted?: (broadcastId: string) => void
  onBroadcastFailed?: (broadcastId: string) => void
  onBroadcastPaused?: (broadcastId: string) => void
  enableToasts?: boolean
  enabled?: boolean
}

export interface UseBroadcastRealtimeResult {
  isConnected: boolean
}

// =====================================================
// Main Hook
// =====================================================

export function useBroadcastRealtime(
  options: UseBroadcastRealtimeOptions = {}
): UseBroadcastRealtimeResult {
  const {
    broadcastId,
    onStatusChange,
    onProgressUpdate,
    onBroadcastCompleted,
    onBroadcastFailed,
    onBroadcastPaused,
    enableToasts = true,
    enabled = true,
  } = options

  const { toast } = useToast()
  const { user } = useAuth()
  const [isConnected, setIsConnected] = useState(false)

  const userReadyRef = useRef(false)
  if (user) userReadyRef.current = true
  const isReady = enabled && userReadyRef.current

  const callbacksRef = useRef({
    onStatusChange,
    onProgressUpdate,
    onBroadcastCompleted,
    onBroadcastFailed,
    onBroadcastPaused,
  })

  useEffect(() => {
    callbacksRef.current = {
      onStatusChange,
      onProgressUpdate,
      onBroadcastCompleted,
      onBroadcastFailed,
      onBroadcastPaused,
    }
  }, [onStatusChange, onProgressUpdate, onBroadcastCompleted, onBroadcastFailed, onBroadcastPaused])

  // =====================================================
  // Broadcast Changes Handler
  // =====================================================

  const handleBroadcastChange = useCallback(
    (payload: RealtimePayload) => {
      const newData = payload.new as Partial<BroadcastRealtimeData> | undefined
      const oldData = payload.old as Partial<BroadcastRealtimeData> | undefined

      if (!newData) return

      const bId = newData.id || oldData?.id
      if (!bId) return

      // Filter by broadcastId if specified (detail view)
      if (broadcastId && bId !== broadcastId) return

      switch (payload.eventType) {
        case 'UPDATE': {
          // Always fire progress update for any change
          callbacksRef.current.onProgressUpdate?.(bId, newData)

          // Detect status change
          if (oldData && newData.status && oldData.status && newData.status !== oldData.status) {
            const newStatus = newData.status
            const oldStatus = oldData.status

            callbacksRef.current.onStatusChange?.(bId, newStatus, oldStatus)

            // Specific status callbacks
            if (newStatus === 'completed') {
              callbacksRef.current.onBroadcastCompleted?.(bId)
            } else if (newStatus === 'failed') {
              callbacksRef.current.onBroadcastFailed?.(bId)
            } else if (newStatus === 'paused') {
              callbacksRef.current.onBroadcastPaused?.(bId)
            }

            // Toast notifications
            if (enableToasts) {
              const emoji = STATUS_EMOJI[newStatus] || '📢'
              const label = STATUS_LABELS[newStatus] || newStatus
              const name = newData.name || oldData.name || ''
              const nameLabel = name ? ` "${name}"` : ''

              if (newStatus === 'completed') {
                toast({
                  title: `${emoji} اكتملت الحملة${nameLabel}`,
                  description: `تم إرسال ${newData.sent_count || 0} رسالة بنجاح${(newData.failed_count || 0) > 0 ? ` • ${newData.failed_count} فشل` : ''}`,
                })
              } else if (newStatus === 'failed') {
                toast({
                  variant: 'destructive',
                  title: `${emoji} فشلت الحملة${nameLabel}`,
                  description: 'تحقق من إعدادات القنوات وأعد المحاولة',
                })
              } else if (newStatus === 'paused' && oldStatus === 'sending') {
                toast({
                  title: `${emoji} تم إيقاف الحملة${nameLabel}`,
                  description: newData.paused_at ? 'تم الإيقاف المؤقت — يمكنك استئناف الإرسال' : 'تم إيقاف الإرسال مؤقتاً',
                })
              } else if (newStatus === 'sending' && (oldStatus === 'draft' || oldStatus === 'scheduled' || oldStatus === 'paused')) {
                toast({
                  title: `${emoji} بدأ إرسال الحملة${nameLabel}`,
                  description: `الإرسال إلى ${newData.total_recipients || 0} مستلم`,
                })
              } else if (newStatus === 'cancelled') {
                toast({
                  title: `${emoji} تم إلغاء الحملة${nameLabel}`,
                })
              } else {
                toast({
                  title: `${emoji} تغيرت حالة الحملة${nameLabel}`,
                  description: `${STATUS_LABELS[oldStatus] || oldStatus} ← ${label}`,
                })
              }
            }
          }
          break
        }

        case 'INSERT': {
          // New broadcast created
          callbacksRef.current.onProgressUpdate?.(bId, newData)
          break
        }

        case 'DELETE': {
          // Broadcast deleted — could trigger list refresh
          if (enableToasts) {
            toast({
              title: '🗑️ تم حذف حملة',
              description: oldData?.name || '',
            })
          }
          break
        }
      }
    },
    [broadcastId, enableToasts, toast]
  )

  // =====================================================
  // Subscription
  // =====================================================

  const subscription = useRealtimeSubscription(
    'broadcasts',
    handleBroadcastChange,
    {
      enabled: isReady,
      filter: broadcastId ? `id=eq.${broadcastId}` : undefined,
    }
  )

  useEffect(() => {
    setIsConnected(!!subscription)
  }, [subscription])

  return { isConnected }
}

// =====================================================
// List View Hook
// =====================================================

export function useBroadcastListRealtime(
  onRefresh: () => void,
  options?: {
    enableToasts?: boolean
  }
) {
  const lastRefreshRef = useRef<number>(0)
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  const debouncedRefresh = useCallback(() => {
    const now = Date.now()
    if (now - lastRefreshRef.current < 2000) {
      if (!debounceTimeoutRef.current) {
        debounceTimeoutRef.current = setTimeout(() => {
          lastRefreshRef.current = Date.now()
          debounceTimeoutRef.current = null
          onRefreshRef.current()
        }, 2000)
      }
      return
    }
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

  return useBroadcastRealtime({
    onStatusChange: debouncedRefresh,
    onProgressUpdate: debouncedRefresh,
    enableToasts: options?.enableToasts ?? true,
  })
}

// =====================================================
// Detail View Hook
// =====================================================

export function useBroadcastDetailRealtime(
  broadcastId: string,
  options?: {
    onProgressUpdate?: (data: Partial<BroadcastRealtimeData>) => void
    onStatusChange?: (newStatus: string, oldStatus: string) => void
    onCompleted?: () => void
    onFailed?: () => void
    onPaused?: () => void
    enableToasts?: boolean
  }
) {
  const hasId = !!broadcastId && broadcastId.length > 0

  return useBroadcastRealtime({
    broadcastId: hasId ? broadcastId : undefined,
    enabled: hasId,
    onProgressUpdate: options?.onProgressUpdate
      ? (_id, data) => options.onProgressUpdate?.(data)
      : undefined,
    onStatusChange: options?.onStatusChange
      ? (_id, newStatus, oldStatus) => options.onStatusChange?.(newStatus, oldStatus)
      : undefined,
    onBroadcastCompleted: options?.onCompleted ? () => options.onCompleted?.() : undefined,
    onBroadcastFailed: options?.onFailed ? () => options.onFailed?.() : undefined,
    onBroadcastPaused: options?.onPaused ? () => options.onPaused?.() : undefined,
    enableToasts: options?.enableToasts ?? true,
  })
}

export default useBroadcastRealtime
