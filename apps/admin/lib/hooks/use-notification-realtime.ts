'use client'

import { useCallback, useRef, useEffect, useState } from 'react'
import { useAuth } from '@/app/providers'
import { createSupabaseClient } from '@/lib/supabase'
import { RealtimeChannel } from '@supabase/supabase-js'

/**
 * Notification type for realtime updates
 */
export interface RealtimeNotification {
    id: string
    user_id: string
    type: string
    title: string
    content: string
    priority: 'low' | 'medium' | 'high' | 'urgent'
    is_read: boolean
    data: Record<string, unknown>
    created_at: string
}

export type NotificationEventType = 'INSERT' | 'UPDATE' | 'DELETE'

interface UseNotificationRealtimeOptions {
    onInsert?: (notification: RealtimeNotification) => void
    onUpdate?: (notification: RealtimeNotification, old: Partial<RealtimeNotification>) => void
    onDelete?: (id: string) => void
    enabled?: boolean
}

/**
 * useNotificationRealtime
 * 
 * Listens for notification events via Supabase Broadcast.
 * 
 * Since postgres_changes doesn't work with RPC/dynamic SQL,
 * we use Broadcast events sent by the server after creating notifications.
 */
export function useNotificationRealtime(options: UseNotificationRealtimeOptions = {}) {
    const { onInsert, onUpdate, onDelete, enabled = true } = options
    const { user } = useAuth()
    const [isConnected, setIsConnected] = useState(false)
    const channelRef = useRef<RealtimeChannel | null>(null)

    // Store callbacks in refs to avoid re-subscribing on every render
    const onInsertRef = useRef(onInsert)
    const onUpdateRef = useRef(onUpdate)
    const onDeleteRef = useRef(onDelete)
    
    useEffect(() => {
        onInsertRef.current = onInsert
        onUpdateRef.current = onUpdate
        onDeleteRef.current = onDelete
    }, [onInsert, onUpdate, onDelete])

    // Subscribe to broadcast channel for this user
    useEffect(() => {
        if (!user || !enabled) {
            setIsConnected(false)
            return
        }

        const supabase = createSupabaseClient()
        
        // Create a broadcast channel for this user's notifications
        const channelName = `notifications:${user.id}`
        
        const channel = supabase.channel(channelName)
        
        // Listen for INSERT broadcast events
        channel.on('broadcast', { event: 'INSERT' }, (payload) => {
            if (payload.payload) {
                onInsertRef.current?.(payload.payload as RealtimeNotification)
            }
        })

        // Listen for UPDATE broadcast events
        channel.on('broadcast', { event: 'UPDATE' }, (payload) => {
            if (payload.payload) {
                onUpdateRef.current?.(
                    payload.payload as RealtimeNotification,
                    {}
                )
            }
        })

        // Listen for DELETE broadcast events
        channel.on('broadcast', { event: 'DELETE' }, (payload) => {
            if (payload.payload?.id) {
                onDeleteRef.current?.(payload.payload.id)
            }
        })

        // Subscribe and track connection status
        channel.subscribe((status) => {
            setIsConnected(status === 'SUBSCRIBED')
        })

        channelRef.current = channel

        return () => {
            supabase.removeChannel(channel)
            channelRef.current = null
            setIsConnected(false)
        }
    }, [user, enabled])

    return {
        isConnected
    }
}

export default useNotificationRealtime
