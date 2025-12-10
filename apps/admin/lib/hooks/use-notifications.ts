'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/app/providers'
import { useRealtimeSubscription } from '@/lib/realtime'

export interface Notification {
    id: string
    user_id: string
    type: 'ticket_created' | 'ticket_assigned' | 'ticket_updated' | 'ticket_status_changed' | 'message_received' | 'sla_breach' | 'sla_warning' | 'team_assignment' | 'priority_changed' | 'system'
    title: string
    content: string
    priority: 'low' | 'medium' | 'high' | 'urgent'
    is_read: boolean
    data: Record<string, any>
    created_at: string
}

interface UseNotificationsOptions {
    limit?: number
    unreadOnly?: boolean
    autoRefresh?: boolean
}

export function useNotifications(options: UseNotificationsOptions = {}) {
    const { limit = 50, unreadOnly = false, autoRefresh = true } = options
    const { user } = useAuth()

    const [notifications, setNotifications] = useState<Notification[]>([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    // Fetch notifications from API
    const fetchNotifications = useCallback(async () => {
        if (!user) return

        try {
            const params = new URLSearchParams({
                limit: limit.toString(),
                unread_only: unreadOnly.toString()
            })

            const response = await fetch(`/api/notifications?${params}`)
            if (!response.ok) {
                throw new Error('Failed to fetch notifications')
            }

            const result = await response.json()
            setNotifications(result.data || [])
            setError(null)
        } catch (err) {
            console.error('Error fetching notifications:', err)
            setError(err instanceof Error ? err.message : 'Unknown error')
        } finally {
            setLoading(false)
        }
    }, [user, limit, unreadOnly])

    // Fetch unread count
    const fetchUnreadCount = useCallback(async () => {
        if (!user) return

        try {
            const response = await fetch('/api/notifications/unread-count')
            if (!response.ok) {
                throw new Error('Failed to fetch unread count')
            }

            const result = await response.json()
            setUnreadCount(result.count || 0)
        } catch (err) {
            console.error('Error fetching unread count:', err)
        }
    }, [user])

    // Initial load
    useEffect(() => {
        fetchNotifications()
        fetchUnreadCount()
    }, [fetchNotifications, fetchUnreadCount])

    // Subscribe to real-time notifications
    useRealtimeSubscription(
        'notifications',
        (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
                const newNotification = payload.new as Notification

                // Add to notifications list
                setNotifications(prev => [newNotification, ...prev].slice(0, limit))

                // Update unread count
                if (!newNotification.is_read) {
                    setUnreadCount(prev => prev + 1)
                }

                // Play notification sound
                playNotificationSound(newNotification.priority)

                // Show browser notification for high priority
                if (newNotification.priority === 'high' || newNotification.priority === 'urgent') {
                    showBrowserNotification(newNotification)
                }
            }

            if (payload.eventType === 'UPDATE' && payload.new) {
                const updatedNotification = payload.new as Notification

                // Update in list
                setNotifications(prev =>
                    prev.map(n => n.id === updatedNotification.id ? updatedNotification : n)
                )

                // Update unread count if read status changed
                if (payload.old?.is_read === false && payload.new?.is_read === true) {
                    setUnreadCount(prev => Math.max(0, prev - 1))
                }
            }

            if (payload.eventType === 'DELETE' && payload.old) {
                const deletedId = payload.old.id

                // Remove from list
                setNotifications(prev => prev.filter(n => n.id !== deletedId))

                // Update unread count if it was unread
                if (payload.old.is_read === false) {
                    setUnreadCount(prev => Math.max(0, prev - 1))
                }
            }
        },
        {
            filter: user ? `user_id=eq.${user.id}` : undefined,
            enabled: !!user && autoRefresh
        }
    )

    // Mark notification as read
    const markAsRead = useCallback(async (notificationId: string) => {
        try {
            const response = await fetch(`/api/notifications/${notificationId}`, {
                method: 'PATCH'
            })

            if (!response.ok) {
                throw new Error('Failed to mark as read')
            }

            // Optimistically update UI
            setNotifications(prev =>
                prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
            )
            setUnreadCount(prev => Math.max(0, prev - 1))

            return true
        } catch (err) {
            console.error('Error marking notification as read:', err)
            return false
        }
    }, [])

    // Mark all as read
    const markAllAsRead = useCallback(async () => {
        try {
            const response = await fetch('/api/notifications/mark-all-read', {
                method: 'POST'
            })

            if (!response.ok) {
                throw new Error('Failed to mark all as read')
            }

            // Optimistically update UI
            setNotifications(prev =>
                prev.map(n => ({ ...n, is_read: true }))
            )
            setUnreadCount(0)

            return true
        } catch (err) {
            console.error('Error marking all as read:', err)
            return false
        }
    }, [])

    // Delete notification
    const deleteNotification = useCallback(async (notificationId: string) => {
        try {
            const response = await fetch(`/api/notifications/${notificationId}`, {
                method: 'DELETE'
            })

            if (!response.ok) {
                throw new Error('Failed to delete notification')
            }

            // Optimistically update UI
            const notification = notifications.find(n => n.id === notificationId)
            setNotifications(prev => prev.filter(n => n.id !== notificationId))

            if (notification && !notification.is_read) {
                setUnreadCount(prev => Math.max(0, prev - 1))
            }

            return true
        } catch (err) {
            console.error('Error deleting notification:', err)
            return false
        }
    }, [notifications])

    // Refresh notifications manually
    const refresh = useCallback(() => {
        fetchNotifications()
        fetchUnreadCount()
    }, [fetchNotifications, fetchUnreadCount])

    return {
        notifications,
        unreadCount,
        loading,
        error,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        refresh
    }
}

// Helper: Play notification sound using Web Audio API
function playNotificationSound(priority: string) {
    try {
        if (typeof window === 'undefined' || !window.AudioContext) return

        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()

        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)

        // Different sounds for different priorities
        if (priority === 'urgent') {
            // Urgent: three quick high beeps
            oscillator.frequency.value = 880
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.1, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.3)
        } else if (priority === 'high') {
            // High: two medium beeps
            oscillator.frequency.value = 660
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.08, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.25)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.25)
        } else {
            // Normal: soft single tone
            oscillator.frequency.value = 440
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.05, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.15)
        }
    } catch (error) {
        // Ignore sound errors - audio may not be available
    }
}

// Helper: Show browser notification
function showBrowserNotification(notification: Notification) {
    if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
            new Notification(notification.title, {
                body: notification.content,
                icon: '/favicon.ico',
                badge: '/favicon.ico',
                tag: notification.id
            })
        }
    }
}
