'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/app/providers'

export interface NotificationPreferences {
    email: boolean
    in_app: boolean
    push: boolean
    sms: boolean
    events: {
        ticket_created: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
        ticket_assigned: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
        ticket_updated: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
        message_received: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
        sla_breach: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
        sla_warning: {
            email: boolean
            in_app: boolean
            push: boolean
            sms: boolean
        }
    }
}

export function useNotificationPreferences() {
    const { user } = useAuth()

    const [preferences, setPreferences] = useState<NotificationPreferences | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    // Fetch preferences
    const fetchPreferences = useCallback(async () => {
        if (!user) return

        try {
            const response = await fetch('/api/notifications/preferences')
            if (!response.ok) {
                throw new Error('Failed to fetch notification preferences')
            }

            const result = await response.json()
            setPreferences(result.preferences)
            setError(null)
        } catch (err) {
            console.error('Error fetching notification preferences:', err)
            setError(err instanceof Error ? err.message : 'Unknown error')
        } finally {
            setLoading(false)
        }
    }, [user])

    // Initial load
    useEffect(() => {
        fetchPreferences()
    }, [fetchPreferences])

    // Update preferences
    const updatePreferences = useCallback(async (newPreferences: Partial<NotificationPreferences>) => {
        if (!user) return false

        setSaving(true)
        try {
            const response = await fetch('/api/notifications/preferences', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ preferences: newPreferences })
            })

            if (!response.ok) {
                throw new Error('Failed to update notification preferences')
            }

            const result = await response.json()
            setPreferences(result.preferences)
            setError(null)

            return true
        } catch (err) {
            console.error('Error updating notification preferences:', err)
            setError(err instanceof Error ? err.message : 'Unknown error')
            return false
        } finally {
            setSaving(false)
        }
    }, [user])

    return {
        preferences,
        loading,
        error,
        saving,
        updatePreferences,
        refresh: fetchPreferences
    }
}
