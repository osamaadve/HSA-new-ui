// =====================================================
// RATE LIMITING MIDDLEWARE
// =====================================================
// Implements IP-based rate limiting to prevent brute force attacks
// =====================================================

import { NextRequest } from 'next/server'

interface RateLimitRecord {
  count: number
  resetTime: number
  violations: number
}

// In-memory store (use Redis in production)
const rateLimitStore = new Map<string, RateLimitRecord>()

// Configuration
export const RATE_LIMIT_CONFIG = {
  login: { limit: 5, windowMs: 15 * 60 * 1000 }, // 5 attempts per 15 min
  register: { limit: 3, windowMs: 60 * 60 * 1000 }, // 3 attempts per hour
  forgotPassword: { limit: 3, windowMs: 60 * 60 * 1000 }, // 3 attempts per hour
  api: { limit: 100, windowMs: 60 * 1000 }, // 100 requests per minute
  default: { limit: 60, windowMs: 60 * 1000 }, // 60 requests per minute
}

/**
 * Check if request exceeds rate limit
 */
export function checkRateLimit(
  identifier: string,
  config: { limit: number; windowMs: number }
): {
  allowed: boolean
  remaining: number
  resetTime: number
  retryAfter?: number
} {
  const now = Date.now()
  const record = rateLimitStore.get(identifier)

  // No record or window expired
  if (!record || now > record.resetTime) {
    const resetTime = now + config.windowMs
    rateLimitStore.set(identifier, {
      count: 1,
      resetTime,
      violations: 0
    })
    
    return {
      allowed: true,
      remaining: config.limit - 1,
      resetTime
    }
  }

  // Within limit
  if (record.count < config.limit) {
    record.count++
    return {
      allowed: true,
      remaining: config.limit - record.count,
      resetTime: record.resetTime
    }
  }

  // Exceeded limit
  record.violations++
  
  return {
    allowed: false,
    remaining: 0,
    resetTime: record.resetTime,
    retryAfter: Math.ceil((record.resetTime - now) / 1000)
  }
}

/**
 * Get rate limit identifier from request
 */
export function getRateLimitIdentifier(
  req: NextRequest,
  prefix: string = 'global'
): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
             req.headers.get('x-real-ip') ||
             req.ip ||
             'unknown'
  
  return `${prefix}:${ip}`
}

/**
 * Get rate limit config for endpoint
 */
export function getRateLimitConfig(pathname: string): { limit: number; windowMs: number } {
  if (pathname.includes('/api/auth/login')) return RATE_LIMIT_CONFIG.login
  if (pathname.includes('/api/auth/register')) return RATE_LIMIT_CONFIG.register
  if (pathname.includes('/api/auth/forgot-password')) return RATE_LIMIT_CONFIG.forgotPassword
  if (pathname.startsWith('/api/')) return RATE_LIMIT_CONFIG.api
  
  return RATE_LIMIT_CONFIG.default
}

/**
 * Clean up expired records (call periodically)
 */
export function cleanupRateLimitStore(): void {
  const now = Date.now()
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) {
      rateLimitStore.delete(key)
    }
  }
}

/**
 * Get violations count for monitoring
 */
export function getViolations(identifier: string): number {
  const record = rateLimitStore.get(identifier)
  return record?.violations || 0
}

/**
 * Clear rate limit for specific identifier (admin use)
 */
export function clearRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier)
}

// Cleanup task - run every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupRateLimitStore, 5 * 60 * 1000)
}

/**
 * Format rate limit headers
 */
export function getRateLimitHeaders(result: {
  allowed: boolean
  remaining: number
  resetTime: number
  retryAfter?: number
}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': new Date(result.resetTime).toISOString(),
  }

  if (!result.allowed && result.retryAfter) {
    headers['Retry-After'] = result.retryAfter.toString()
  }

  return headers
}
