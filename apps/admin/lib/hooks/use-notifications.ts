'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from '@/app/providers'
import { useNotificationRealtime, RealtimeNotification } from './use-notification-realtime'
import { dispatchNewNotificationEvent } from '@/components/realtime/notification-toast-provider'

export interface Notification {
    id: string
    user_id: string
    type: 'ticket_created' | 'ticket_assigned' | 'ticket_updated' | 'ticket_status_changed' | 'message_received' | 'sla_breach' | 'sla_warning' | 'team_assignment' | 'priority_changed' | 'system' | 'escalated'
    title: string
    content: string
    priority: 'low' | 'medium' | 'high' | 'urgent'
    is_read: boolean
    data: Record<string, unknown>
    created_at: string
}

interface UseNotificationsOptions {
    limit?: number
    unreadOnly?: boolean
    autoRefresh?: boolean
    pollInterval?: number
}

export function useNotifications(options: UseNotificationsOptions = {}) {
    const { 
        limit = 50, 
        unreadOnly = false, 
        autoRefresh = true,
        pollInterval = 30000
    } = options
    const { user } = useAuth()

    const [notifications, setNotifications] = useState<Notification[]>([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    
    const lastNotificationIdRef = useRef<string | null>(null)
    const pollIntervalRef = useRef<NodeJS.Timeout | null>(null)
    const isFirstLoadRef = useRef(true)

    // Handle new notification from realtime
    const handleInsert = useCallback((notification: RealtimeNotification) => {
        console.log('🔔 New notification received:', notification.id)
        
        setNotifications(prev => [notification as Notification, ...prev].slice(0, limit))
        
        if (!notification.is_read) {
            setUnreadCount(prev => prev + 1)
        }

        playNotificationSound(notification.priority)
        dispatchNewNotificationEvent(notification)
        
        if (notification.priority === 'high' || notification.priority === 'urgent') {
            showBrowserNotification(notification as Notification)
        }
    }, [limit])

    // Handle notification update from realtime
    const handleUpdate = useCallback((notification: RealtimeNotification, old: Partial<RealtimeNotification>) => {
        console.log('🔔 Notification updated:', notification.id)
        
        setNotifications(prev => 
            prev.map(n => n.id === notification.id ? notification as Notification : n)
        )
        
        if (old.is_read === false && notification.is_read === true) {
            setUnreadCount(prev => Math.max(0, prev - 1))
        } else if (old.is_read === true && notification.is_read === false) {
            setUnreadCount(prev => prev + 1)
        }
    }, [])

    // Handle notification delete from realtime
    const handleDelete = useCallback((id: string) => {
        console.log('🔔 Notification deleted:', id)
        
        const notification = notifications.find(n => n.id === id)
        setNotifications(prev => prev.filter(n => n.id !== id))
        
        if (notification && !notification.is_read) {
            setUnreadCount(prev => Math.max(0, prev - 1))
        }
    }, [notifications])

    // Subscribe to realtime updates
    const { isConnected: realtimeConnected } = useNotificationRealtime({
        onInsert: handleInsert,
        onUpdate: handleUpdate,
        onDelete: handleDelete,
        enabled: !!user && autoRefresh
    })

    // Fetch notifications from API
    const fetchNotifications = useCallback(async (silent = false) => {
        if (!user) return

        try {
            if (!silent) {
                setLoading(true)
            }

            const params = new URLSearchParams({
                limit: limit.toString(),
                unread_only: unreadOnly.toString()
            })

            const response = await fetch(`/api/notifications?${params}`)
            if (!response.ok) {
                throw new Error('Failed to fetch notifications')
            }

            const result = await response.json()
            const newNotifications = result.data || []
            

            
            // Check for new notifications
            if (newNotifications.length > 0) {
                const latestId = newNotifications[0]?.id
                const previousId = lastNotificationIdRef.current
                
                if (isFirstLoadRef.current) {
                    lastNotificationIdRef.current = latestId
                    isFirstLoadRef.current = false
                } 
                else if (latestId && latestId !== previousId) {
                    const newNotification = newNotifications[0]
                    lastNotificationIdRef.current = latestId
                    
                    if (!newNotification.is_read) {
                        playNotificationSound(newNotification.priority)
                        dispatchNewNotificationEvent(newNotification)
                        if (newNotification.priority === 'high' || newNotification.priority === 'urgent') {
                            showBrowserNotification(newNotification)
                        }
                    }
                }
            }
            
            setNotifications(newNotifications)
            setError(null)
        } catch (err) {
            console.error('Error fetching notifications:', err)
            setError(err instanceof Error ? err.message : 'Unknown error')
        } finally {
            if (!silent) {
                setLoading(false)
            }
        }
    }, [user, limit, unreadOnly])

    // Fetch unread count from API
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
        if (user && isFirstLoadRef.current) {
            fetchNotifications()
            fetchUnreadCount()
        }
    }, [user, fetchNotifications, fetchUnreadCount])

    // Fallback polling - ONLY when broadcast is disconnected
    useEffect(() => {
        if (!user || !autoRefresh) return

        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current)
            pollIntervalRef.current = null
        }

        // Only poll as fallback when broadcast is NOT connected
        if (!realtimeConnected) {
            pollIntervalRef.current = setInterval(() => {
                fetchNotifications(true)
                fetchUnreadCount()
            }, pollInterval)
        }

        return () => {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current)
                pollIntervalRef.current = null
            }
        }
    }, [user, autoRefresh, realtimeConnected, pollInterval, fetchNotifications, fetchUnreadCount])

    // Mark notification as read
    const markAsRead = useCallback(async (notificationId: string) => {
        try {
            const response = await fetch(`/api/notifications/${notificationId}`, {
                method: 'PATCH'
            })

            if (!response.ok) {
                throw new Error('Failed to mark as read')
            }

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
        isConnected: realtimeConnected,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        refresh
    }
}

// Helper: Play notification sound
function playNotificationSound(priority: string) {
    try {
        if (typeof window === 'undefined' || !window.AudioContext) return

        const audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()

        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)

        if (priority === 'urgent') {
            oscillator.frequency.value = 880
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.1, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.3)
        } else if (priority === 'high') {
            oscillator.frequency.value = 660
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.08, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.25)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.25)
        } else {
            oscillator.frequency.value = 440
            oscillator.type = 'sine'
            gainNode.gain.setValueAtTime(0.05, audioContext.currentTime)
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15)
            oscillator.start(audioContext.currentTime)
            oscillator.stop(audioContext.currentTime + 0.15)
        }
    } catch (error) {
        // Ignore sound errors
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
