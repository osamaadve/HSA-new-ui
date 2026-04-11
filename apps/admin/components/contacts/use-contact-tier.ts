'use client'

import { useState, useCallback } from 'react'
import type { ContactTier } from './ContactTierBadge'

interface ContactTierData {
  tier: ContactTier
  contact_id: string
  platform: string
  recognized_list_id?: string
  recognized_list_name?: string
  recognized_tags?: string[]
  user_id?: string
  user_name?: string
  user_email?: string
  total_messages: number
  total_tickets: number
  last_message_at: string | null
}

interface UseContactTierReturn {
  tierData: ContactTierData | null
  isLoading: boolean
  error: string | null
  fetchTier: () => Promise<void>
  recognize: (tags?: string[], customFields?: Record<string, unknown>) => Promise<boolean>
  unrecognize: () => Promise<boolean>
}

export function useContactTier(contactId: string, platform: string): UseContactTierReturn {
  const [tierData, setTierData] = useState<ContactTierData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Portal users have no social contact — skip all API calls
  const isPortalOrInvalid = !contactId || !platform || platform === 'portal'

  const fetchTier = useCallback(async () => {
    if (isPortalOrInvalid) return
    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch(
        `/api/manager/social-contacts/${contactId}/tier?platform=${platform}`
      )
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to fetch tier')
      }
      const data = await res.json()
      setTierData(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setIsLoading(false)
    }
  }, [contactId, platform, isPortalOrInvalid])

  const recognize = useCallback(async (tags?: string[], customFields?: Record<string, unknown>): Promise<boolean> => {
    if (isPortalOrInvalid) return false
    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/manager/social-contacts/recognize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_id: contactId,
          platform,
          tags,
          custom_fields: customFields,
        }),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to recognize contact')
      }

      // Refresh tier data
      await fetchTier()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
      return false
    } finally {
      setIsLoading(false)
    }
  }, [contactId, platform, fetchTier, isPortalOrInvalid])

  const unrecognize = useCallback(async (): Promise<boolean> => {
    if (isPortalOrInvalid) return false
    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/manager/social-contacts/recognize', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_id: contactId,
          platform,
        }),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to unrecognize contact')
      }

      // Refresh tier data
      await fetchTier()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
      return false
    } finally {
      setIsLoading(false)
    }
  }, [contactId, platform, fetchTier, isPortalOrInvalid])

  return { tierData, isLoading, error, fetchTier, recognize, unrecognize }
}
