'use client'

import { useState, useEffect, useCallback } from 'react'
import { BusinessHoursConfig } from '@/lib/utils/business-hours-sla'

interface UseBusinessHoursResult {
  businessHours: BusinessHoursConfig | null
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
}

/**
 * Hook to fetch and cache business hours settings for the current tenant
 */
export function useBusinessHours(): UseBusinessHoursResult {
  const [businessHours, setBusinessHours] = useState<BusinessHoursConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchBusinessHours = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      
      const response = await fetch('/api/business-hours')
      
      if (!response.ok) {
        throw new Error('Failed to fetch business hours')
      }
      
      const data = await response.json()
      setBusinessHours(data)
    } catch (err) {
      console.error('Error fetching business hours:', err)
      setError(err instanceof Error ? err.message : 'Unknown error')
      // Set default business hours on error
      setBusinessHours(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchBusinessHours()
  }, [fetchBusinessHours])

  return {
    businessHours,
    loading,
    error,
    refetch: fetchBusinessHours
  }
}
