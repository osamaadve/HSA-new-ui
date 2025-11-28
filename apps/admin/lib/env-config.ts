/**
 * Environment Configuration
 * Centralized environment-based configuration
 */

export const ENV = {
  isDevelopment: process.env.NODE_ENV === 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
} as const

export const SECURITY_CONFIG = {
  // Strict CSP only in production
  strictCSP: ENV.isProduction,
  
  // CSRF protection (always enabled)
  enableCSRF: true,
  
  // Rate limiting (relaxed in development)
  rateLimit: {
    enabled: true,
    strict: ENV.isProduction,
    // Development: 100 requests per minute
    // Production: 60 requests per minute
    maxRequests: ENV.isDevelopment ? 100 : 60,
    windowMs: 60 * 1000, // 1 minute
  },
  
  // Session timeouts
  session: {
    // Development: 24 hours
    // Production: 2 hours (unless "remember me")
    defaultTimeout: ENV.isDevelopment ? 24 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000,
    rememberMeTimeout: 7 * 24 * 60 * 60 * 1000, // 7 days
  },
} as const

export const FEATURE_FLAGS = {
  // Enable detailed logging in development
  verboseLogging: ENV.isDevelopment,
  
  // Show debug info in development
  showDebugInfo: ENV.isDevelopment,
  
  // Analytics only in production
  enableAnalytics: ENV.isProduction,
  
  // Error reporting
  enableErrorReporting: ENV.isProduction,
} as const

/**
 * Get CSP directives based on environment
 */
export function getCSPDirectives(): string[] {
  const baseDirectives = [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]

  // Development: More relaxed
  if (ENV.isDevelopment) {
    return [
      ...baseDirectives,
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com ws://localhost:* http://localhost:*",
      "img-src 'self' data: https: http://localhost:* https://www.googletagmanager.com",
    ]
  }

  // Production: Strict CSP
  return [
    ...baseDirectives,
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com",
    "img-src 'self' data: https: https://www.googletagmanager.com",
  ]
}

/**
 * Log configuration on startup (development only)
 */
if (ENV.isDevelopment && typeof window === 'undefined') {
  console.log('🔧 Environment Configuration:')
  console.log('  - Mode:', process.env.NODE_ENV)
  console.log('  - Strict CSP:', SECURITY_CONFIG.strictCSP)
  console.log('  - Rate Limit:', SECURITY_CONFIG.rateLimit.maxRequests, 'req/min')
  console.log('  - Analytics:', FEATURE_FLAGS.enableAnalytics)
}
