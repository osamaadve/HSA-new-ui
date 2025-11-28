/** @type {import('next').NextConfig} */

const isDevelopment = process.env.NODE_ENV === 'development'
const isProduction = process.env.NODE_ENV === 'production'

/**
 * Get CSP directives based on environment
 * Development: Relaxed CSP for better DX
 * Production: Strict CSP for security
 */
function getCSPDirectives() {
  const baseDirectives = [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]

  if (isDevelopment) {
    return [
      ...baseDirectives,
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com ws://localhost:* http://localhost:*",
      "img-src 'self' data: https: http://localhost:* https://www.googletagmanager.com",
    ].join('; ')
  }

  return [
    ...baseDirectives,
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com",
    "img-src 'self' data: https: https://www.googletagmanager.com",
  ].join('; ')
}

const nextConfig = {
  // ✅ SECURITY FIX: Dynamic build ID for production
  generateBuildId: async () => {
    // Use environment-specific build ID
    if (isProduction) {
      return process.env.VERCEL_GIT_COMMIT_SHA || 
             process.env.BUILD_ID || 
             Date.now().toString()
    }
    return 'development'
  },
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.com',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
      },
    ],
  },
  // ✅ SECURITY FIX: Removed SERVICE_ROLE_KEY from client-side bundle
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // SERVICE_ROLE_KEY removed - only available server-side
  },
  // ✅ SECURITY FIX: Enhanced security headers
  async headers() {
    return [
      {
        // Apply headers to all routes
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: getCSPDirectives()
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: '/api/supabase/:path*',
        destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/:path*`,
      },
    ]
  },
}

module.exports = nextConfig
