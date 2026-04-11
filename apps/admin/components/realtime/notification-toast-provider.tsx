'use client'

import { useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { toast } from '@/components/ui/use-toast'

/**
 * Notification type for toast display
 */
interface SimpleNotification {
  id: string
  title: string
  content: string
  type: string
  priority: string
  is_read: boolean
  data?: {
    ticket_id?: string
    [key: string]: unknown
  }
  created_at: string
}

/**
 * NotificationToastProvider
 * 
 * Shows toast notifications when new notifications arrive.
 * 
 * IMPORTANT: This component now ONLY listens and displays toasts.
 * It does NOT do its own API polling - it receives data from
 * the useNotifications hook via a global event system.
 */
export function NotificationToastProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { user } = useAuth()
  const lastNotificationIdRef = useRef<string | null>(null)

  // Listen for new notification events (dispatched by useNotifications hook)
  useEffect(() => {
    if (!user) return

    const handleNewNotification = (event: CustomEvent<SimpleNotification>) => {
      const notification = event.detail
      
      // Show toast if this is a new notification (different from last one shown)
      if (notification.id !== lastNotificationIdRef.current && !notification.is_read) {
        lastNotificationIdRef.current = notification.id
        showNotificationToast(notification, router, user.role)
      }
    }

    window.addEventListener('newNotification', handleNewNotification as EventListener)

    return () => {
      window.removeEventListener('newNotification', handleNewNotification as EventListener)
    }
  }, [user, router])

  return <>{children}</>
}

/**
 * Dispatch new notification event (called by useNotifications hook)
 */
export function dispatchNewNotificationEvent(notification: SimpleNotification) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('newNotification', { detail: notification }))
  }
}

/**
 * Shows a toast notification
 */
function showNotificationToast(
  notification: SimpleNotification, 
  router: ReturnType<typeof useRouter>,
  userRole?: string
) {
  const variant = notification.priority === 'urgent' ? 'destructive' : 'default'
  
  // Get role-specific path
  const ticketPath = notification.data?.ticket_id 
    ? getTicketPath(notification.data.ticket_id, userRole)
    : null

  toast({
    title: notification.title,
    description: notification.content,
    variant,
    duration: notification.priority === 'urgent' ? 8000 : 5000,
    action: ticketPath ? (
      <button
        onClick={() => router.push(ticketPath)}
        className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-transparent px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
      >
        عرض
      </button>
    ) : undefined,
  })
}

/**
 * Get role-specific ticket path
 */
function getTicketPath(ticketId: string, userRole?: string): string {
  switch (userRole) {
    case 'customer':
      return `/my-tickets/${ticketId}`
    case 'support_agent':
      return `/agent-tickets/${ticketId}`
    case 'support_manager':
    case 'system_admin':
      return `/manager-tickets/${ticketId}`
    default:
      return `/tickets/${ticketId}`
  }
}
