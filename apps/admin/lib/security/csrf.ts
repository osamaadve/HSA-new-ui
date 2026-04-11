// =====================================================
// CSRF PROTECTION
// =====================================================
// Implements Cross-Site Request Forgery protection
// =====================================================

import crypto from 'crypto'

const CSRF_TOKEN_NAME = 'csrf-token'
const CSRF_HEADER_NAME = 'x-csrf-token'

/**
 * Generate a cryptographically secure CSRF token
 */
export function generateCSRFToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

/**
 * Set CSRF token in HTTP-only cookie
 * Uses dynamic import to avoid next/headers at module level
 */
export async function setCSRFToken(): Promise<string> {
  const { cookies } = await import('next/headers')
  const token = generateCSRFToken()
  
  cookies().set(CSRF_TOKEN_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 3600, // 1 hour
    path: '/',
  })
  
  return token
}

/**
 * Get CSRF token from cookie
 * Uses dynamic import to avoid next/headers at module level
 */
export async function getCSRFToken(): Promise<string | undefined> {
  const { cookies } = await import('next/headers')
  return cookies().get(CSRF_TOKEN_NAME)?.value
}

/**
 * Validate CSRF token from request
 */
export async function validateCSRFToken(providedToken: string): Promise<boolean> {
  const storedToken = await getCSRFToken()
  
  if (!storedToken || !providedToken) {
    return false
  }
  
  // Use constant-time comparison to prevent timing attacks
  return crypto.timingSafeEqual(
    Buffer.from(storedToken),
    Buffer.from(providedToken)
  )
}

/**
 * Validate CSRF token from request headers
 */
export async function validateCSRFFromHeaders(headers: Headers): Promise<boolean> {
  const token = headers.get(CSRF_HEADER_NAME)
  
  if (!token) {
    return false
  }
  
  return validateCSRFToken(token)
}

/**
 * Clear CSRF token
 */
export async function clearCSRFToken(): Promise<void> {
  const { cookies } = await import('next/headers')
  cookies().delete(CSRF_TOKEN_NAME)
}

/**
 * Check if request method requires CSRF protection
 */
export function requiresCSRFProtection(method: string): boolean {
  return ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method.toUpperCase())
}

/**
 * Verify request origin matches allowed origins
 */
export function verifyOrigin(
  origin: string | null,
  allowedOrigins: string[]
): boolean {
  if (!origin) {
    return false
  }
  
  try {
    const originUrl = new URL(origin)
    return allowedOrigins.some(allowed => {
      const allowedUrl = new URL(allowed)
      return originUrl.origin === allowedUrl.origin
    })
  } catch {
    return false
  }
}

/**
 * Get allowed origins from environment
 */
export function getAllowedOrigins(): string[] {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const domain = process.env.NEXT_PUBLIC_DOMAIN || 'localhost:3000'
  
  // In development, allow common local ports
  const isDevelopment = process.env.NODE_ENV !== 'production'
  
  const origins = [
    appUrl,
    `https://${domain}`,
    `http://${domain}`,
  ]

  // ✅ PLATFORM CUSTOM DOMAIN: Add platform-level custom domain if configured
  // e.g. NEXT_PUBLIC_PLATFORM_DOMAIN=www.enovasupra.com
  const platformCustomDomain = process.env.NEXT_PUBLIC_PLATFORM_DOMAIN
  if (platformCustomDomain) {
    origins.push(`https://${platformCustomDomain}`)
    origins.push(`http://${platformCustomDomain}`)
  }
  
  // Add common development ports
  if (isDevelopment) {
    origins.push(
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3002',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:3001',
      'http://127.0.0.1:3002'
    )
  }
  
  return origins
}

/**
 * Check if origin is a valid Vercel deployment URL
 */
export function isVercelDeploymentOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    return url.hostname.endsWith('.vercel.app')
  } catch {
    return false
  }
}

/**
 * CSRF middleware helper for API routes
 */
export async function validateCSRFForAPIRoute(request: Request): Promise<{
  valid: boolean
  error?: string
}> {
  const method = request.method
  
  // GET, HEAD, OPTIONS don't need CSRF protection
  if (!requiresCSRFProtection(method)) {
    return { valid: true }
  }
  
  const headers = request.headers
  
  // Validate CSRF token
  const isValid = await validateCSRFFromHeaders(headers)
  if (!isValid) {
    if (process.env.NODE_ENV === 'development') {
      console.error('CSRF validation failed: Invalid or missing CSRF token')
      console.error('Token in header:', headers.get(CSRF_HEADER_NAME))
      console.error('Token in cookie:', await getCSRFToken())
    }
    return { valid: false, error: 'Invalid or missing CSRF token' }
  }
  
  // Validate origin
  const origin = headers.get('origin')
  const allowedOrigins = getAllowedOrigins()
  
  // Allow Vercel deployment URLs (*.vercel.app)
  const isVercelOrigin = origin ? isVercelDeploymentOrigin(origin) : false
  
  if (origin && !isVercelOrigin && !verifyOrigin(origin, allowedOrigins)) {
    // Check if it's a verified custom domain before failing
    try {
      const { cookies } = await import('next/headers')
      const { createRouteHandlerClient } = await import('@supabase/auth-helpers-nextjs')
      const supabase = createRouteHandlerClient({ cookies })
      
      const originHost = new URL(origin).hostname
      
      const { data, error } = await supabase.rpc('resolve_custom_domain', {
        p_domain: originHost
      })
      
      if (!error && data && data.length > 0 && data[0].domain_verified) {
        // It's a valid verified custom domain!
        return { valid: true }
      }
    } catch (dbError) {
      console.error('Error verifying custom domain for CSRF:', dbError)
    }

    if (process.env.NODE_ENV === 'development') {
      console.error('CSRF origin validation failed')
      console.error('Request origin:', origin)
      console.error('Allowed origins:', allowedOrigins)
    }
    return { valid: false, error: 'Invalid origin' }
  }
  
  return { valid: true }
}

/**
 * Add CSRF token to response headers (for client-side use)
 */
export async function addCSRFToResponse(headers: Headers): Promise<void> {
  let token = await getCSRFToken()
  if (!token) {
    token = await setCSRFToken()
  }
  headers.set('X-CSRF-Token', token)
}
