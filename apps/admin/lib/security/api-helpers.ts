// =====================================================
// API SECURITY HELPERS
// =====================================================
// Reusable security wrappers for API routes
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getRateLimitIdentifier, getRateLimitHeaders } from './rate-limiter'
import { validateCSRFForAPIRoute } from './csrf'

/**
 * Wrap API route handler with rate limiting
 */
export function withRateLimit(
  handler: (req: NextRequest) => Promise<NextResponse>,
  config?: { limit: number; windowMs: number }
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    // Skip rate limiting in development mode
    if (process.env.NODE_ENV === 'development') {
      console.log('⚠️ Rate limiting skipped (development mode):', req.nextUrl.pathname)
      return handler(req)
    }

    const identifier = getRateLimitIdentifier(req, req.nextUrl.pathname)
    const rateLimitConfig = config || { limit: 60, windowMs: 60000 }
    const result = checkRateLimit(identifier, rateLimitConfig)

    if (!result.allowed) {
      const headers = getRateLimitHeaders(result)
      return new NextResponse(
        JSON.stringify({
          error: 'Too many requests',
          message: 'Please try again later',
          retryAfter: result.retryAfter
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            ...headers
          }
        }
      )
    }

    // Call original handler
    const response = await handler(req)
    
    // Add rate limit headers to response
    Object.entries(getRateLimitHeaders(result)).forEach(([key, value]) => {
      response.headers.set(key, value)
    })

    return response
  }
}

/**
 * Wrap API route handler with CSRF protection
 */
export function withCSRF(
  handler: (req: NextRequest) => Promise<NextResponse>
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    // Skip CSRF validation in development mode
    if (process.env.NODE_ENV === 'development') {
      console.log('⚠️ CSRF validation skipped (development mode):', req.nextUrl.pathname)
      return handler(req)
    }

    const validation = await validateCSRFForAPIRoute(req)

    if (!validation.valid) {
      console.error('🛡️ CSRF validation failed:', {
        path: req.nextUrl.pathname,
        method: req.method,
        error: validation.error,
        origin: req.headers.get('origin'),
        hasCSRFHeader: !!req.headers.get('x-csrf-token')
      })
      
      return NextResponse.json(
        { error: validation.error || 'CSRF validation failed' },
        { status: 403 }
      )
    }

    console.log('✅ CSRF validation passed for:', req.nextUrl.pathname)
    return handler(req)
  }
}

/**
 * Wrap API route with both rate limiting and CSRF protection
 */
export function withSecurity(
  handler: (req: NextRequest) => Promise<NextResponse>,
  options?: {
    rateLimit?: { limit: number; windowMs: number }
    csrf?: boolean
  }
) {
  let wrappedHandler = handler

  // Apply CSRF protection first (innermost)
  if (options?.csrf !== false) {
    wrappedHandler = withCSRF(wrappedHandler)
  }

  // Apply rate limiting (outermost)
  wrappedHandler = withRateLimit(wrappedHandler, options?.rateLimit)

  return wrappedHandler
}

/**
 * Sanitize error for client response
 * Removes sensitive information from errors
 */
export function sanitizeError(error: unknown): { 
  error: string 
  message: string 
} {
  if (process.env.NODE_ENV === 'development') {
    // In development, provide more details
    return {
      error: 'Request failed',
      message: error instanceof Error ? error.message : 'An error occurred'
    }
  }

  // In production, generic message only
  return {
    error: 'Request failed',
    message: 'An unexpected error occurred. Please try again.'
  }
}

/**
 * Create standardized error response
 */
export function errorResponse(
  error: unknown,
  status: number = 500
): NextResponse {
  const sanitized = sanitizeError(error)
  
  // Log error server-side
  console.error('API Error:', error)
  
  return NextResponse.json(sanitized, { status })
}

/**
 * Create standardized success response
 */
export function successResponse<T>(
  data: T,
  meta?: Record<string, unknown>
): NextResponse {
  return NextResponse.json({
    data,
    ...(meta && { meta })
  })
}

/**
 * Validate request body has required fields
 */
export function validateRequiredFields<T extends Record<string, unknown>>(
  body: T,
  requiredFields: (keyof T)[]
): { valid: boolean; missing?: string[] } {
  const missing = requiredFields.filter(field => !body[field])
  
  if (missing.length > 0) {
    return { valid: false, missing: missing as string[] }
  }
  
  return { valid: true }
}

/**
 * Sanitize user input to prevent XSS
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .trim()
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Get client IP from request
 */
export function getClientIP(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    req.ip ||
    'unknown'
  )
}

/**
 * Log security event for audit
 */
export async function logSecurityEvent(params: {
  action: string
  userId?: string
  tenantId?: string
  ipAddress: string
  userAgent?: string
  details?: Record<string, unknown>
}) {
  try {
    // This would integrate with your audit logging system
    console.log('[SECURITY EVENT]', {
      timestamp: new Date().toISOString(),
      ...params
    })
    
    // TODO: Insert into audit_logs table
    // await supabase.from('audit_logs').insert(...)
  } catch (error) {
    console.error('Failed to log security event:', error)
  }
}
