/**
 * SWR Configuration
 * 
 * Global configuration for SWR (stale-while-revalidate) data fetching.
 * Implements intelligent caching with automatic revalidation.
 */

import { SWRConfiguration } from 'swr'

/** Extended Error with HTTP response info for SWR error handling */
interface FetchError extends Error {
  info?: Record<string, unknown>
  status?: number
}

/** Allowed value types for SWR cache key parameters */
type SWRKeyParamValue = string | number | boolean | null | undefined

/**
 * Default fetcher function for SWR
 * Handles API requests with proper error handling
 */
export const defaultFetcher = async (url: string) => {
  const response = await fetch(url, {
    credentials: 'include', // Include cookies for authentication
    headers: {
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const error = new Error('An error occurred while fetching the data.')
    // Attach extra info to the error object
    const errorInfo = await response.json().catch(() => ({}))
    ;(error as FetchError).info = errorInfo
    ;(error as FetchError).status = response.status
    throw error
  }

  return response.json()
}

/**
 * SWR configuration presets for different data types
 */
export const swrPresets = {
  /**
   * Dashboard data - frequent updates, short cache
   * - 30 second deduplication
   * - No revalidate on focus (use real-time subscriptions instead)
   * - Revalidate on reconnect
   */
  dashboard: {
    dedupingInterval: 30000, // 30 seconds
    revalidateOnFocus: false, // Use real-time subscriptions for updates
    revalidateOnReconnect: true,
    focusThrottleInterval: 60000, // 1 minute throttle if focus revalidation is needed
    refreshInterval: 0, // No automatic polling
    errorRetryCount: 3,
    errorRetryInterval: 5000,
    shouldRetryOnError: true,
    keepPreviousData: true, // Show stale data while revalidating
  } as SWRConfiguration,

  /**
   * Static data - infrequent updates, long cache
   * - 5 minute deduplication
   * - No revalidation on focus
   * - Revalidate on reconnect only
   */
  static: {
    dedupingInterval: 300000, // 5 minutes
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    refreshInterval: 0,
    errorRetryCount: 2,
    errorRetryInterval: 10000,
    shouldRetryOnError: true,
    keepPreviousData: true,
  } as SWRConfiguration,

  /**
   * Real-time data - very frequent updates, minimal cache
   * - 10 second deduplication
   * - Revalidate on focus
   * - Automatic polling every 30 seconds
   */
  realtime: {
    dedupingInterval: 10000, // 10 seconds
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    refreshInterval: 30000, // Poll every 30 seconds
    errorRetryCount: 5,
    errorRetryInterval: 3000,
    shouldRetryOnError: true,
    keepPreviousData: true,
  } as SWRConfiguration,

  /**
   * User-specific data - moderate updates, medium cache
   * - 1 minute deduplication
   * - No revalidate on focus (throttled)
   * - Revalidate on reconnect
   */
  userSpecific: {
    dedupingInterval: 60000, // 1 minute
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    focusThrottleInterval: 120000, // 2 minute throttle
    refreshInterval: 0,
    errorRetryCount: 3,
    errorRetryInterval: 5000,
    shouldRetryOnError: true,
    keepPreviousData: true,
  } as SWRConfiguration,

  /**
   * No cache - always fetch fresh data
   * - No deduplication
   * - Always revalidate
   */
  noCache: {
    dedupingInterval: 0,
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    revalidateOnMount: true,
    refreshInterval: 0,
    errorRetryCount: 1,
    errorRetryInterval: 1000,
    shouldRetryOnError: false,
    keepPreviousData: false,
  } as SWRConfiguration,
}

/**
 * Global SWR configuration
 * Applied to all useSWR hooks unless overridden
 * 
 * Performance optimizations:
 * - revalidateOnFocus: false - prevents burst of requests on tab switch
 * - focusThrottleInterval: 60000 - throttles focus refetches to once per minute
 */
export const globalSWRConfig: SWRConfiguration = {
  fetcher: defaultFetcher,
  dedupingInterval: 30000, // Default 30 second deduplication
  revalidateOnFocus: false, // Disabled to prevent tab-switch refetch bursts
  revalidateOnReconnect: true,
  focusThrottleInterval: 60000, // Throttle focus refetches to once per minute
  shouldRetryOnError: true,
  errorRetryCount: 3,
  errorRetryInterval: 5000,
  keepPreviousData: true, // Show stale data while revalidating
  
  // Error handling
  onError: (error, key) => {
    console.error(`SWR Error for key "${key}":`, error)
    
    // Handle specific error cases
    if (error.status === 401) {
      // Unauthorized - redirect to login
      console.warn('Unauthorized access, redirecting to login')
      // Don't redirect here - let the auth provider handle it
    } else if (error.status === 403) {
      // Forbidden - show error message
      console.warn('Access forbidden')
    } else if (error.status >= 500) {
      // Server error - show error message
      console.error('Server error occurred')
    }
  },

  // Success handling
  onSuccess: (data, key) => {
    // Optional: Log successful fetches in development
    if (process.env.NODE_ENV === 'development') {
      console.log(`SWR Success for key "${key}"`)
    }
  },

  // Loading state handling
  onLoadingSlow: (key) => {
    console.warn(`SWR loading slowly for key "${key}"`)
  },
}

/**
 * Helper to create SWR key with parameters
 * Ensures consistent key generation for cache management
 */
export function createSWRKey(
  endpoint: string,
  params?: Record<string, SWRKeyParamValue>
): string {
  if (!params || Object.keys(params).length === 0) {
    return endpoint
  }

  // Sort params for consistent key generation
  const sortedParams = Object.keys(params)
    .sort()
    .reduce((acc, key) => {
      acc[key] = params[key]
      return acc
    }, {} as Record<string, SWRKeyParamValue>)

  const queryString = new URLSearchParams(
    Object.entries(sortedParams).map(([key, value]) => [
      key,
      String(value),
    ])
  ).toString()

  return `${endpoint}?${queryString}`
}

/**
 * Helper to invalidate SWR cache by pattern
 * Useful for cache invalidation after mutations
 */
export function invalidateSWRPattern(
  cache: Map<string, unknown>,
  pattern: string | RegExp
): void {
  const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern

  Array.from(cache.keys()).forEach((key) => {
    if (regex.test(key)) {
      cache.delete(key)
    }
  })
}

/**
 * Helper to get all cached keys matching a pattern
 */
export function getCachedKeys(
  cache: Map<string, unknown>,
  pattern?: string | RegExp
): string[] {
  if (!pattern) {
    return Array.from(cache.keys())
  }

  const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern
  return Array.from(cache.keys()).filter((key) => regex.test(key))
}

/**
 * Helper to clear all SWR cache
 */
export function clearSWRCache(cache: Map<string, unknown>): void {
  cache.clear()
}

/**
 * Helper to get cache statistics
 */
export function getSWRCacheStats(cache: Map<string, unknown>): {
  size: number
  keys: string[]
  memoryEstimate: number
} {
  const keys = Array.from(cache.keys())
  
  // Rough memory estimate (not accurate, just for monitoring)
  const memoryEstimate = keys.reduce((total, key) => {
    const value = cache.get(key)
    const keySize = key.length * 2 // Approximate bytes for string
    const valueSize = JSON.stringify(value).length * 2 // Approximate bytes
    return total + keySize + valueSize
  }, 0)

  return {
    size: cache.size,
    keys,
    memoryEstimate,
  }
}

/**
 * Dashboard-specific SWR configuration
 * Optimized for dashboard data with 30-second cache
 */
export const dashboardSWRConfig: SWRConfiguration = {
  ...swrPresets.dashboard,
  fetcher: defaultFetcher,
}

/**
 * Cache keys for common data types
 * Provides consistent key naming for cache invalidation
 */
export const cacheKeys = {
  agentDashboard: '/api/agent/dashboard',
  managerDashboard: '/api/manager/dashboard',
  agentQueue: '/api/agent/queue',
  managerAnalytics: (range: string) => `/api/manager/analytics?range=${range}`,
  teamPerformance: (teamId?: string) => 
    teamId ? `/api/manager/team/${teamId}/performance` : '/api/manager/metrics',
  tickets: '/api/tickets',
  notifications: '/api/notifications',
  unreadCount: '/api/notifications/unread-count',
  categories: '/api/categories',
  priorities: '/api/priorities',
  teams: '/api/teams',
  users: '/api/users',
  profile: '/api/profile',
}
