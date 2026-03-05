'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Bell } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { createSupabaseClient } from '@/lib/supabase'
import { cn } from '@/lib/utils'

interface AIAlertsBadgeProps {
  className?: string
  showLabel?: boolean
  onClick?: () => void
}

/**
 * AI Alerts Badge — shows unread alert count.
 * 
 * Uses Supabase Realtime to listen for new alerts on the ai_conversation_alerts table,
 * with a 60s fallback poll as a safety net. Previous 30s polling was causing excessive
 * API requests, especially with React Strict Mode double-mounts.
 */
export default function AIAlertsBadge({
  className,
  showLabel = false,
  onClick,
}: AIAlertsBadgeProps) {
  const [count, setCount] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const supabaseRef = useRef(createSupabaseClient())

  const fetchCount = useCallback(async () => {
    try {
      const res = await fetch('/api/manager/ai-alerts/unread-count')
      if (res.ok) {
        const data = await res.json()
        setCount(data.total || 0)
      }
    } catch {
      // silent
    }
  }, [])

  // Realtime subscription for ai_conversation_alerts (instant updates)
  useEffect(() => {
    const supabase = supabaseRef.current

    // Subscribe to new alerts via realtime
    const channel = supabase
      .channel('ai-alerts-badge')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: '*', // tenant schema is dynamic
          table: 'ai_conversation_alerts',
        },
        () => {
          // New alert inserted — refetch count immediately
          fetchCount()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchCount])

  // Fallback poll every 60s (safety net only, realtime is primary)
  // Guard against duplicate intervals from React Strict Mode
  useEffect(() => {
    fetchCount() // Initial fetch

    // Clear any existing interval before creating new one
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }

    intervalRef.current = setInterval(fetchCount, 60000) // 60s fallback

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [fetchCount])

  if (count === 0 && !showLabel) return null

  return (
    <button
      onClick={onClick}
      className={cn('relative inline-flex items-center gap-1.5', className)}
      title={`${count} تنبيه جديد`}
    >
      <Bell className="h-5 w-5 text-muted-foreground" />
      {count > 0 && (
        <Badge
          variant="destructive"
          className="absolute -top-1.5 -right-1.5 h-4 min-w-[16px] px-1 text-[10px] flex items-center justify-center"
        >
          {count > 99 ? '99+' : count}
        </Badge>
      )}
      {showLabel && (
        <span className="text-sm text-muted-foreground">
          {count > 0 ? `${count} تنبيه` : 'لا توجد تنبيهات'}
        </span>
      )}
    </button>
  )
}
