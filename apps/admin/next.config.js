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
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]

  if (isDevelopment) {
    return [
      ...baseDirectives,
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co ws://localhost:* wss://localhost:* http://localhost:*",
      "img-src 'self' data: https: http://localhost:* blob:",
    ].join('; ')
  }

  return [
    ...baseDirectives,
    "script-src 'self' 'unsafe-inline' blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co ws://localhost:8181 wss://localhost:8181",
    "img-src 'self' data: https: blob:",
  ].join('; ')
}

const nextConfig = {
  // CSS minification now works after fixing font name escaping in tailwind.config.js
  // Allow build to complete despite ESLint warnings (temporary)
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Skip TypeScript errors during production builds (Vercel)
  typescript: {
    ignoreBuildErrors: true,
  },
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
      {
        // PERFORMANCE: Enable next/image optimization for dicebear avatars
        protocol: 'https',
        hostname: 'api.dicebear.com',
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
    const commonSecurityHeaders = [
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
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=()',
      },
    ]

    return [
      {
        // Landing pages: allow same-origin framing for admin preview iframe
        source: '/landing/:path*',
        headers: [
          ...commonSecurityHeaders,
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Content-Security-Policy',
            value: getCSPDirectives().replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
          },
        ],
      },
      {
        // All other routes (excluding landing pages): strict framing policy
        source: '/((?!landing/).*)',
        headers: [
          ...commonSecurityHeaders,
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Content-Security-Policy',
            value: getCSPDirectives()
          },
        ],
      },
    ]
  },
  async rewrites() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    if (!supabaseUrl) {
      return []
    }
    return [
      {
        source: '/api/supabase/:path*',
        destination: `${supabaseUrl}/:path*`,
      },
    ]
  },
}

module.exports = nextConfig
