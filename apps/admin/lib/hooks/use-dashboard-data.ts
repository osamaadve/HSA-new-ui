/**
 * Dashboard Data Hooks
 * 
 * Custom SWR hooks for fetching dashboard data with optimized caching.
 * Implements stale-while-revalidate pattern for better performance.
 */

import useSWR, { SWRConfiguration } from 'swr'
import { dashboardSWRConfig, cacheKeys } from '../swr-config'

/**
 * Fetcher function for API requests
 */
async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const error: Error & { info?: unknown; status?: number } = new Error('An error occurred while fetching the data.')
    // Attach extra info to the error object
    error.info = await response.json()
    error.status = response.status
    throw error
  }

  const data = await response.json()
  return data.data || data
}

/**
 * Agent Dashboard Data Hook
 * 
 * Fetches agent dashboard statistics with 30-second cache and background revalidation.
 * 
 * @returns SWR response with dashboard data, loading state, and error
 */
export function useAgentDashboard(config?: SWRConfiguration) {
  const { data, error, isLoading, mutate } = useSWR(
    '/api/agent/dashboard',
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    dashboard: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Manager Dashboard Data Hook
 * 
 * Fetches manager dashboard statistics with 30-second cache and background revalidation.
 * 
 * @returns SWR response with dashboard data, loading state, and error
 */
export function useManagerDashboard(config?: SWRConfiguration) {
  const { data, error, isLoading, mutate } = useSWR(
    '/api/manager/dashboard',
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    dashboard: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Agent Queue Data Hook
 * 
 * Fetches agent ticket queue with optimized caching.
 * 
 * @returns SWR response with queue data, loading state, and error
 */
export function useAgentQueue(config?: SWRConfiguration) {
  const { data, error, isLoading, mutate } = useSWR(
    '/api/agent/queue',
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    queue: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Manager Analytics Data Hook
 * 
 * Fetches manager analytics with optimized caching.
 * 
 * @param timeRange - Time range for analytics (e.g., '7d', '30d', '90d')
 * @returns SWR response with analytics data, loading state, and error
 */
export function useManagerAnalytics(
  timeRange: string = '7d',
  config?: SWRConfiguration
) {
  const { data, error, isLoading, mutate } = useSWR(
    `/api/manager/analytics?range=${timeRange}`,
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    analytics: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Team Performance Data Hook
 * 
 * Fetches team performance metrics with optimized caching.
 * 
 * @param teamId - Optional team ID to filter by specific team
 * @returns SWR response with team performance data, loading state, and error
 */
export function useTeamPerformance(
  teamId?: string,
  config?: SWRConfiguration
) {
  const url = teamId 
    ? `/api/manager/team/${teamId}/performance`
    : '/api/manager/metrics'

  const { data, error, isLoading, mutate } = useSWR(
    url,
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    performance: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Dashboard Stats Hook (Generic)
 * 
 * Generic hook for fetching any dashboard stats endpoint.
 * 
 * @param endpoint - API endpoint to fetch from
 * @param config - Optional SWR configuration overrides
 * @returns SWR response with stats data, loading state, and error
 */
export function useDashboardStats<T = unknown>(
  endpoint: string,
  config?: SWRConfiguration
) {
  const { data, error, isLoading, mutate } = useSWR<T>(
    endpoint,
    fetcher,
    {
      ...dashboardSWRConfig,
      ...config,
    }
  )

  return {
    stats: data,
    isLoading,
    isError: error,
    mutate,
  }
}

/**
 * Prefetch dashboard data
 * 
 * Utility function to prefetch dashboard data before navigation.
 * Useful for optimizing perceived performance.
 * 
 * @param endpoint - API endpoint to prefetch
 */
export async function prefetchDashboard(endpoint: string): Promise<void> {
  try {
    await fetcher(endpoint)
  } catch (error) {
    console.error('Prefetch error:', error)
  }
}
