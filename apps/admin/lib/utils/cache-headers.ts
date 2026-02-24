/**
 * Cache Headers Utility
 * 
 * Provides utilities for setting appropriate cache headers on API responses.
 * Implements best practices for HTTP caching with stale-while-revalidate.
 */

import { NextResponse } from 'next/server'

/**
 * Cache control directives
 */
export interface CacheOptions {
  /**
   * Maximum age in seconds that the response is considered fresh
   */
  maxAge?: number
  
  /**
   * Time in seconds during which stale content can be served while revalidating
   */
  staleWhileRevalidate?: number
  
  /**
   * Time in seconds during which stale content can be served if origin is unavailable
   */
  staleIfError?: number
  
  /**
   * Whether the response can be cached by shared caches (CDN, proxy)
   */
  public?: boolean
  
  /**
   * Whether the response can only be cached by private caches (browser)
   */
  private?: boolean
  
  /**
   * Whether the cache must revalidate with origin before serving stale content
   */
  mustRevalidate?: boolean
  
  /**
   * Whether the response should not be cached at all
   */
  noCache?: boolean
  
  /**
   * Whether the response should not be stored at all
   */
  noStore?: boolean
}

/**
 * Build Cache-Control header value from options
 */
function buildCacheControl(options: CacheOptions): string {
  const directives: string[] = []

  if (options.noStore) {
    directives.push('no-store')
    return directives.join(', ')
  }

  if (options.noCache) {
    directives.push('no-cache')
    return directives.join(', ')
  }

  if (options.public) {
    directives.push('public')
  } else if (options.private) {
    directives.push('private')
  }

  if (options.maxAge !== undefined) {
    directives.push(`max-age=${options.maxAge}`)
  }

  if (options.staleWhileRevalidate !== undefined) {
    directives.push(`stale-while-revalidate=${options.staleWhileRevalidate}`)
  }

  if (options.staleIfError !== undefined) {
    directives.push(`stale-if-error=${options.staleIfError}`)
  }

  if (options.mustRevalidate) {
    directives.push('must-revalidate')
  }

  return directives.join(', ')
}

/**
 * Add cache headers to a NextResponse
 * 
 * @param response - NextResponse to add headers to
 * @param options - Cache options
 * @returns Modified NextResponse with cache headers
 */
export function withCacheHeaders(
  response: NextResponse,
  options: CacheOptions
): NextResponse {
  const cacheControl = buildCacheControl(options)
  response.headers.set('Cache-Control', cacheControl)
  
  // Add ETag for conditional requests (if not already present)
  if (!response.headers.has('ETag')) {
    const etag = generateETag(response)
    if (etag) {
      response.headers.set('ETag', etag)
    }
  }
  
  return response
}

/**
 * Create a JSON response with cache headers
 * 
 * @param data - Data to return in response
 * @param options - Cache options
 * @param status - HTTP status code (default: 200)
 * @returns NextResponse with cache headers
 */
export function cachedJsonResponse(
  data: unknown,
  options: CacheOptions,
  status: number = 200
): NextResponse {
  const response = NextResponse.json(data, { status })
  return withCacheHeaders(response, options)
}

/**
 * Preset cache configurations for common use cases
 */
export const cachePresets = {
  /**
   * Dashboard data - 30 second cache with 60 second stale-while-revalidate
   */
  dashboard: {
    private: true,
    maxAge: 30,
    staleWhileRevalidate: 60,
    staleIfError: 300,
  } as CacheOptions,

  /**
   * Static data - 5 minute cache with 10 minute stale-while-revalidate
   */
  static: {
    private: true,
    maxAge: 300,
    staleWhileRevalidate: 600,
    staleIfError: 3600,
  } as CacheOptions,

  /**
   * Real-time data - 10 second cache with 20 second stale-while-revalidate
   */
  realtime: {
    private: true,
    maxAge: 10,
    staleWhileRevalidate: 20,
    staleIfError: 60,
  } as CacheOptions,

  /**
   * User-specific data - 1 minute cache with 2 minute stale-while-revalidate
   */
  userSpecific: {
    private: true,
    maxAge: 60,
    staleWhileRevalidate: 120,
    staleIfError: 300,
  } as CacheOptions,

  /**
   * No cache - for sensitive or always-fresh data
   */
  noCache: {
    noStore: true,
  } as CacheOptions,

  /**
   * Public static assets - 1 hour cache
   */
  publicStatic: {
    public: true,
    maxAge: 3600,
    staleWhileRevalidate: 7200,
  } as CacheOptions,
}

/**
 * Generate ETag from response body
 * Simple hash-based ETag generation
 */
function generateETag(response: NextResponse): string | null {
  try {
    // Get response body as text
    const body = response.body
    if (!body) return null

    // Simple hash function for ETag
    // In production, consider using a proper hash function
    const hash = simpleHash(JSON.stringify(body))
    return `"${hash}"`
  } catch (error) {
    console.error('Error generating ETag:', error)
    return null
  }
}

/**
 * Simple hash function for ETag generation
 */
function simpleHash(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36)
}

/**
 * Check if request has matching ETag (for 304 Not Modified responses)
 * 
 * @param request - Incoming request
 * @param etag - Current ETag value
 * @returns true if ETags match
 */
export function hasMatchingETag(
  request: Request,
  etag: string
): boolean {
  const ifNoneMatch = request.headers.get('If-None-Match')
  return ifNoneMatch === etag
}

/**
 * Create a 304 Not Modified response
 */
export function notModifiedResponse(): NextResponse {
  return new NextResponse(null, {
    status: 304,
    headers: {
      'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
    },
  })
}

/**
 * Middleware helper to add cache headers based on route patterns
 * 
 * @param pathname - Request pathname
 * @returns Cache options for the route, or null if no caching
 */
export function getCacheOptionsForRoute(pathname: string): CacheOptions | null {
  // Dashboard routes
  if (pathname.includes('/dashboard')) {
    return cachePresets.dashboard
  }

  // Static data routes (categories, priorities, teams)
  if (
    pathname.includes('/categories') ||
    pathname.includes('/priorities') ||
    pathname.includes('/teams')
  ) {
    return cachePresets.static
  }

  // Real-time routes (notifications, unread counts)
  if (
    pathname.includes('/notifications') ||
    pathname.includes('/unread-count')
  ) {
    return cachePresets.realtime
  }

  // User-specific routes
  if (pathname.includes('/users/') || pathname.includes('/profile')) {
    return cachePresets.userSpecific
  }

  // Auth routes - no cache
  if (pathname.includes('/auth/') || pathname.includes('/login')) {
    return cachePresets.noCache
  }

  // Default: no specific caching
  return null
}

/**
 * Helper to create a cached response with automatic preset selection
 * 
 * @param data - Response data
 * @param pathname - Request pathname (for automatic preset selection)
 * @param status - HTTP status code
 * @returns NextResponse with appropriate cache headers
 */
export function autoCachedResponse(
  data: unknown,
  pathname: string,
  status: number = 200
): NextResponse {
  const cacheOptions = getCacheOptionsForRoute(pathname)
  
  if (cacheOptions) {
    return cachedJsonResponse(data, cacheOptions, status)
  }
  
  // Default response without specific caching
  return NextResponse.json(data, { status })
}

