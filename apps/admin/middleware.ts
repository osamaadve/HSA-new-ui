import { NextResponse, NextRequest } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { checkRateLimit, getRateLimitIdentifier, getRateLimitConfig, getRateLimitHeaders } from '@/lib/security/rate-limiter'
import { canAccessRoute, isPublicRoute as checkPublicRoute, knownRoutePrefixes, parseTenantScopedPath, getTenantAwareDefaultPath } from '@/lib/auth/route-config'

// =====================================================
// PERFORMANCE: Development-only logging
// =====================================================
const isDev = process.env.NODE_ENV === 'development'

// Conditional logging - only logs in development
const devLog = (message: string, ...args: unknown[]) => {
  if (isDev) console.log(message, ...args)
}
const devWarn = (message: string, ...args: unknown[]) => {
  if (isDev) console.warn(message, ...args)
}
const devError = (message: string, ...args: unknown[]) => {
  if (isDev) console.error(message, ...args)
}

// =====================================================
// REQUEST-SCOPED CACHE FOR PERFORMANCE OPTIMIZATION
// =====================================================
class RequestCache {
  private cache: Map<string, unknown> = new Map()

  get<T>(key: string): T | undefined {
    return this.cache.get(key) as T | undefined
  }

  set<T>(key: string, value: T): void {
    this.cache.set(key, value)
  }

  has(key: string): boolean {
    return this.cache.has(key)
  }

  clear(): void {
    this.cache.clear()
  }
}

// Helper to determine user role from various sources (avoids duplication)
function getUserRole(
  isSystemAdmin: boolean,
  jwtClaims: JWTClaims | null,
  session: unknown
): string {
  if (isSystemAdmin) return 'system_admin'
  if (jwtClaims?.tenant_role) return jwtClaims.tenant_role
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((session as any)?.user?.app_metadata?.tenant_role) return (session as any).user.app_metadata.tenant_role
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((session as any)?.user?.user_metadata?.role) return (session as any).user.user_metadata.role
  return 'customer'
}

// Helper to check if path is a static asset - optimized for early return
function isStaticAsset(pathname: string): boolean {
  // Check file extensions first (fastest check)
  if (pathname.match(/\.(ico|png|jpg|jpeg|svg|css|js|woff|woff2|ttf|eot|json|webp|gif)$/)) {
    return true
  }
  
  // Check Next.js internal paths
  if (pathname.startsWith('/_next/')) {
    return true
  }
  
  // Check common static paths
  if (pathname.startsWith('/favicon') || pathname.startsWith('/images/')) {
    return true
  }
  
  return false
}

// Helper to check if path is an API route
function isApiRoute(pathname: string): boolean {
  return pathname.startsWith('/api/')
}

// Helper to check if path is a public auth page
function isPublicAuthPage(pathname: string): boolean {
  return ['/login', '/signup', '/forgot-password', '/auth/callback'].some(
    p => pathname === p || pathname.startsWith(p)
  )
}

// Helper to check if request has session cookies
function hasSessionCookie(req: NextRequest): boolean {
  return req.cookies.has('sb-access-token') ||
    Array.from(req.cookies.getAll()).some(c => c.name.includes('supabase') || c.name.includes('sb-'))
}

// =====================================================
// PATH-BASED TENANT LANDING PAGE DETECTION
// =====================================================
// Checks if a pathname could be a tenant landing page path (e.g., /acmecorp)
// Must be a single-segment path that doesn't match any known admin route
function isTenantLandingPath(pathname: string): string | null {
  // Must start with / and have exactly one segment (no nested paths)
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length !== 1) return null

  const slug = segments[0]

  // Skip known admin/system route prefixes
  if (knownRoutePrefixes.has(`/${slug}`)) return null

  // Skip paths that look like files or system paths
  if (slug.includes('.') || slug.startsWith('_') || slug.startsWith('api')) return null

  // Skip common system paths not in routeConfig
  const systemPaths = ['error', 'tenant-not-found', 'suspended', 'public', 'favicon']
  if (systemPaths.includes(slug)) return null

  return slug
}

export async function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname
  
  // ✅ OPTIMIZATION 1: Early return for static assets - NO Supabase client creation
  // This is the fastest path - check before ANY other operations
  if (isStaticAsset(pathname)) {
    return NextResponse.next()
  }
  
  // ✅ OPTIMIZATION 2: Early return for API routes - they handle their own auth
  if (isApiRoute(pathname)) {
    return NextResponse.next()
  }

  // ✅ OPTIMIZATION 2b: Early return for landing pages - they are public
  // Landing pages handle their own data fetching via API and don't need middleware auth
  if (pathname.startsWith('/landing/')) {
    return NextResponse.next()
  }
  
  // ✅ OPTIMIZATION 3: Skip auth checks on public pages without session cookies
  // This prevents "Invalid Refresh Token" errors on login/signup pages
  if (isPublicAuthPage(pathname) && !hasSessionCookie(req)) {
    return NextResponse.next()
  }

  // Initialize request-scoped cache for this request
  const requestCache = new RequestCache()

  // ✅ SECURITY: Rate limiting check
  const rateLimitIdentifier = getRateLimitIdentifier(req, req.nextUrl.pathname)
  const rateLimitConfig = getRateLimitConfig(req.nextUrl.pathname)
  const rateLimitResult = checkRateLimit(rateLimitIdentifier, rateLimitConfig)

  if (!rateLimitResult.allowed) {
    const headers = getRateLimitHeaders(rateLimitResult)
    return new NextResponse(
      JSON.stringify({
        error: 'Too many requests',
        message: 'Please try again later',
        retryAfter: rateLimitResult.retryAfter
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

  const res = NextResponse.next()
  // @ts-expect-error - Type mismatch between monorepo Next.js versions
  const supabase = createMiddlewareClient({ req, res })

  // ✅ OPTIMIZATION 4: Batch header operations for better performance
  const headerBatch = new Map<string, string>()
  
  // Add rate limit headers to batch
  Object.entries(getRateLimitHeaders(rateLimitResult)).forEach(([key, value]) => {
    headerBatch.set(key, value)
  })

  // Get the hostname from the request
  const hostname = req.headers.get('host') || ''
  const url = req.nextUrl.clone()

  // ✅ CUSTOM DOMAIN: Check if hostname is a custom domain (not platform domain)
  const platformDomain = process.env.NEXT_PUBLIC_DOMAIN || ''
  const isCustomDomain = !hostname.includes('localhost') 
    && !hostname.includes('127.0.0.1')
    && !hostname.includes('.vercel.app')
    && platformDomain 
    && !hostname.endsWith(platformDomain)
    && hostname !== platformDomain

  if (isCustomDomain) {
    // Resolve custom domain to tenant via RPC
    try {
      const cdnRes = NextResponse.next()
      // @ts-expect-error - Type mismatch between monorepo Next.js versions
      const cdnSupabase = createMiddlewareClient({ req, res: cdnRes })
      
      const { data: domainResult, error: domainError } = await cdnSupabase.rpc('resolve_custom_domain', {
        p_domain: hostname,
      })

      if (!domainError && domainResult && domainResult.length > 0 && domainResult[0].domain_verified) {
        const tenantSubdomain = domainResult[0].tenant_subdomain
        const tenantId = domainResult[0].tenant_id
        const tenantName = domainResult[0].tenant_name
        devLog(`[CUSTOM-DOMAIN] Resolved ${hostname} → tenant subdomain: ${tenantSubdomain}`)
        
        // Rewrite to the landing page for root path or any landing-related path
        if (pathname === '/' || pathname === '' || pathname.startsWith('/landing')) {
          url.pathname = `/landing/${tenantSubdomain}`
          const rewriteRes = NextResponse.rewrite(url)
          // Set header so the landing page knows it's served via custom domain
          rewriteRes.headers.set('x-custom-domain', hostname)
          return rewriteRes
        }
        
        // ✅ CUSTOM DOMAIN NON-LANDING: Handle all other paths on custom domain
        // e.g. customdomain.com/manager-dashboard, customdomain.com/login
        // Inject tenant context headers so downstream components know which tenant this is
        devLog(`[CUSTOM-DOMAIN] Non-landing path ${pathname} on ${hostname}, injecting tenant context`)
        headerBatch.set('x-tenant-id', tenantId)
        headerBatch.set('x-tenant-slug', tenantSubdomain)
        headerBatch.set('x-tenant-name', encodeURIComponent(tenantName || ''))
        headerBatch.set('x-custom-domain', hostname)
        // Don't return here — fall through to auth/RBAC checks below
      } else {
        devLog(`[CUSTOM-DOMAIN] No verified domain found for: ${hostname}`)
      }
    } catch (cdnError) {
      devWarn('[CUSTOM-DOMAIN] Resolution failed:', cdnError)
    }
  }

  try {
    // Get current session with JWT claims
    const {
      data: { session },
    } = await supabase.auth.getSession()

    // Extract JWT claims if session exists
    let jwtClaims: JWTClaims | null = null
    if (session?.access_token) {
      jwtClaims = parseJWTPayload(session.access_token)
    }

    // ✅ SYSTEM ADMIN: Check if user is a system admin from public.system_admins table
    let isSystemAdmin = false
    let systemAdminData = null

    if (session?.user?.id) {
      // Check cache first
      const cacheKey = `system_admin:${session.user.id}`
      if (requestCache.has(cacheKey)) {
        const cached = requestCache.get<{ isAdmin: boolean; data: unknown }>(cacheKey)
        isSystemAdmin = cached!.isAdmin
        systemAdminData = cached!.data
      } else {
        // ✅ OPTIMIZATION 5: Fast-fail on database query errors
        try {
          const { data: adminCheck, error } = await supabase
            .from('system_admins')
            .select('id, admin_level, is_active, status, permissions')
            .eq('auth_user_id', session.user.id)
            .eq('is_active', true)
            .eq('status', 'active')
            .single()

          // Fast-fail: If query fails, treat as non-admin and continue
          if (!error && adminCheck) {
            isSystemAdmin = true
            systemAdminData = adminCheck
          }
          
          // Cache the result for this request (even if null)
          requestCache.set(cacheKey, { isAdmin: isSystemAdmin, data: systemAdminData })
        } catch (dbError) {
          // Fast-fail: Log error but don't block request
          devWarn('System admin check failed, continuing as non-admin:', dbError)
          requestCache.set(cacheKey, { isAdmin: false, data: null })
        }
      }
    }

    // ✅ PLATFORM DOMAIN: Detect if request is on the platform domain (localhost, main domain, or Vercel)
    const isLocalhost = hostname.includes('localhost') || hostname.includes('127.0.0.1')
    const isPlatformDomain = !isCustomDomain && (hostname === platformDomain || hostname.startsWith('www.'))
    // ✅ VERCEL: Detect Vercel deployment URLs (e.g., admin-rho-tan.vercel.app)
    const isVercelDeployment = hostname.includes('.vercel.app')

    // Track the effective path (after tenant prefix stripping) and resolved tenant slug
    // These are used by downstream auth/RBAC checks instead of raw req.nextUrl.pathname
    let effectivePath = pathname
    let resolvedTenantSlug: string | null = headerBatch.get('x-tenant-slug') || null

    if (isLocalhost || isPlatformDomain || isVercelDeployment) {
      // ✅ PATH-BASED TENANT LANDING PAGE: Check if path is /{tenantSlug} (public landing page)
      // This must come BEFORE auth checks since landing pages are public
      const tenantSlug = isTenantLandingPath(pathname)
      if (tenantSlug) {
        // Rewrite directly to the landing page route — the landing page component
        // handles invalid slugs gracefully via its own public API call.
        // No DB lookup here to avoid RLS issues for unauthenticated visitors.
        devLog(`[LANDING-PATH] Rewriting /${tenantSlug} → /landing/${tenantSlug}`)
        url.pathname = `/landing/${tenantSlug}`
        return NextResponse.rewrite(url)
      }

      // ✅ TENANT-SCOPED PATH: Check for /{tenantSlug}/{subpath} patterns
      // e.g. /acmecorp/manager-dashboard, /acmecorp/login, /acmecorp/my-tickets
      const tenantScoped = parseTenantScopedPath(pathname)
      if (tenantScoped) {
        const isTenantAuthPage = ['/login', '/signup', '/register', '/forgot-password'].some(
          p => tenantScoped.cleanPath === p || tenantScoped.cleanPath.startsWith(p + '/')
        )

        // For public auth pages without a session, skip DB lookup to avoid RLS issues
        // and rewrite directly — the auth page fetches tenant context via its own API.
        if (isTenantAuthPage && !hasSessionCookie(req)) {
          devLog(`[TENANT-SCOPED] Public auth page /${tenantScoped.tenantSlug}${tenantScoped.cleanPath} → rewrite to ${tenantScoped.cleanPath}`)
          url.pathname = tenantScoped.cleanPath
          headerBatch.set('x-tenant-slug', tenantScoped.tenantSlug)
          const rewriteRes = NextResponse.rewrite(url)
          headerBatch.forEach((value, key) => {
            rewriteRes.headers.set(key, value)
          })
          return rewriteRes
        }

        // For authenticated/protected routes, do the DB lookup (user has session → RLS works)
        try {
          const { data: tenantCheck, error: tenantCheckError } = await supabase
            .from('tenants')
            .select('id, subdomain, name')
            .eq('subdomain', tenantScoped.tenantSlug)
            .eq('status', 'active')
            .single()

          if (!tenantCheckError && tenantCheck) {
            devLog(`[TENANT-SCOPED] Resolved /${tenantScoped.tenantSlug}${tenantScoped.cleanPath} → rewrite to ${tenantScoped.cleanPath}`)
            
            // Update effective path and tenant slug for downstream checks
            effectivePath = tenantScoped.cleanPath
            resolvedTenantSlug = tenantScoped.tenantSlug
            
            // Inject tenant context headers
            headerBatch.set('x-tenant-id', tenantCheck.id)
            headerBatch.set('x-tenant-slug', tenantCheck.subdomain)
            headerBatch.set('x-tenant-name', encodeURIComponent(tenantCheck.name || ''))
            
            // Rewrite the URL to the clean path (strip tenant prefix)
            url.pathname = tenantScoped.cleanPath
            
            // For auth pages with a session, redirect to their dashboard
            if (isTenantAuthPage) {
              const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
              url.pathname = getTenantAwareDefaultPath(userRole, resolvedTenantSlug)
              return NextResponse.redirect(url)
            }
            
            // For other paths, fall through to auth/RBAC checks below
            // The URL is already rewritten, headers will be applied at the end
          }
        } catch (lookupError) {
          devWarn('[TENANT-SCOPED] Tenant lookup failed:', lookupError)
        }
      }

      // Set system admin headers if applicable
      if (isSystemAdmin && systemAdminData && session) {
        devLog(`✅ System admin access: ${session.user.email} (${(systemAdminData as Record<string, string>).admin_level})`)

        // ✅ OPTIMIZATION 6: Batch admin headers
        headerBatch.set('x-user-id', session.user.id)
        headerBatch.set('x-user-role', 'system_admin')
        headerBatch.set('x-admin-level', (systemAdminData as Record<string, string>).admin_level)
        headerBatch.set('x-admin-permissions', JSON.stringify((systemAdminData as Record<string, unknown>).permissions))

        // For API routes, pass headers via request so they can be read by API handlers
        if (req.nextUrl.pathname.startsWith('/api/')) {
          const requestHeaders = new Headers(req.headers)
          // Apply batched headers to request
          headerBatch.forEach((value, key) => {
            requestHeaders.set(key, value)
          })

          // Return NextResponse with modified request headers
          return NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          })
        }
      }

      // For API routes without admin, apply batched headers and return early
      if (effectivePath.startsWith('/api/')) {
        // Apply batched headers to response
        headerBatch.forEach((value, key) => {
          res.headers.set(key, value)
        })
        return res
      }

      // Handle authentication for protected routes
      // Use effectivePath (clean path after tenant prefix stripping) for all checks
      const isAuthRoute = effectivePath.startsWith('/auth/')
      const isPublicRoute = checkPublicRoute(effectivePath) || ['/login', '/signup', '/forgot-password'].includes(effectivePath)

      if (!session && !isAuthRoute && !isPublicRoute) {
        // Redirect to tenant-scoped login if we have a tenant slug, otherwise root
        if (resolvedTenantSlug) {
          url.pathname = `/${resolvedTenantSlug}/login`
          url.searchParams.set('returnUrl', effectivePath)
        } else {
          url.pathname = '/'
          url.searchParams.set('returnUrl', effectivePath)
        }
        return NextResponse.redirect(url)
      }

      if (session && isAuthRoute) {
        // Redirect to role-appropriate default path (tenant-aware)
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getTenantAwareDefaultPath(userRole, resolvedTenantSlug)
        return NextResponse.redirect(url)
      }

      // ✅ FIX: Redirect authenticated users away from login/signup pages
      if (session && ['/login', '/signup'].includes(effectivePath)) {
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getTenantAwareDefaultPath(userRole, resolvedTenantSlug)
        return NextResponse.redirect(url)
      }

      // ✅ FIX: Redirect authenticated users from root path to their dashboard
      if (session && effectivePath === '/') {
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getTenantAwareDefaultPath(userRole, resolvedTenantSlug)
        return NextResponse.redirect(url)
      }

      // ✅ RBAC: Route-based access control for authenticated users
      if (session) {
        // Determine user role from: system_admin check, JWT claims, or session metadata
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)

        devLog(`[RBAC] User ${session.user.email} has role: ${userRole}`)

        // ✅ FIX: Set user headers for ALL authenticated users on localhost (not just system_admin)
        // This is required for layouts to identify the user and avoid redirect loops
        if (!isSystemAdmin) {
          headerBatch.set('x-user-id', session.user.id)
          headerBatch.set('x-user-role', userRole)
        }

        // ✅ OPTIMIZATION 7: Fast-fail on unauthorized access (use effectivePath for RBAC)
        if (!canAccessRoute(userRole, effectivePath)) {
          const redirectPath = getTenantAwareDefaultPath(userRole, resolvedTenantSlug)
          devWarn(`[RBAC] Access denied: ${userRole} cannot access ${effectivePath}, redirecting to ${redirectPath}`)
          url.pathname = redirectPath
          // Fast-fail: Return immediately without further processing
          return NextResponse.redirect(url)
        }

        // ✅ TENANT: For localhost development, lookup tenant from user's JWT claims
        const userTenantId = jwtClaims?.tenant_id || session.user?.app_metadata?.tenant_id || session.user?.user_metadata?.tenant_id

        if (userTenantId && !isSystemAdmin) {
          // Check cache first
          const cacheKey = `tenant:${userTenantId}`
          let userTenant: TenantData | null | undefined
          
          if (requestCache.has(cacheKey)) {
            userTenant = requestCache.get<TenantData | null>(cacheKey)
          } else {
            // ✅ OPTIMIZATION 8: Fast-fail on tenant lookup errors
            try {
              const { data, error } = await supabase
                .from('tenants')
                .select(`
                  id,
                  name,
                  schema_name,
                  status,
                  mode,
                  subscription_tier,
                  settings,
                  features,
                  limits
                `)
                .eq('id', userTenantId)
                .eq('status', 'active')
                .single()
              
              // Fast-fail: If query fails, continue without tenant context
              if (!error && data) {
                userTenant = data
                requestCache.set(cacheKey, userTenant)
              } else {
                requestCache.set(cacheKey, null)
              }
            } catch (dbError) {
              // Fast-fail: Log error but don't block request
              devWarn('Tenant lookup failed, continuing without tenant context:', dbError)
              requestCache.set(cacheKey, null)
            }
          }

          if (userTenant) {
            devLog(`[TENANT] Found tenant for localhost user: ${userTenant.name} (${userTenant.schema_name})`)

            // ✅ OPTIMIZATION 9: Batch tenant context headers
            headerBatch.set('x-tenant-id', userTenant.id)
            headerBatch.set('x-tenant-name', encodeURIComponent(userTenant.name || ''))
            headerBatch.set('x-tenant-schema', userTenant.schema_name)
            headerBatch.set('x-tenant-mode', userTenant.mode || 'single')
            headerBatch.set('x-tenant-tier', userTenant.subscription_tier || 'basic')
            headerBatch.set('x-tenant-settings', encodeURIComponent(JSON.stringify(userTenant.settings || {})))
            headerBatch.set('x-tenant-features', encodeURIComponent(JSON.stringify(userTenant.features || {})))
            headerBatch.set('x-tenant-limits', encodeURIComponent(JSON.stringify(userTenant.limits || {})))
          }
        }
      }

      // ✅ OPTIMIZATION 10: Apply all batched headers at once
      // If the path was rewritten (tenant prefix stripped), use a rewrite response
      if (effectivePath !== pathname) {
        const rewriteRes = NextResponse.rewrite(url)
        headerBatch.forEach((value, key) => {
          rewriteRes.headers.set(key, value)
        })
        return rewriteRes
      }

      headerBatch.forEach((value, key) => {
        res.headers.set(key, value)
      })

      return res
    }

    // ✅ FALLBACK: If we reach here, the hostname is not recognized as platform or custom domain
    // This shouldn't happen in normal operation, but handle gracefully
    devWarn(`[MIDDLEWARE] Unrecognized hostname: ${hostname}, pathname: ${pathname}`)
    return res

  } catch (error) {
    // ✅ OPTIMIZATION 17: Fast-fail error handling
    devError('Middleware error:', error)

    // Fast-fail: Don't retry - redirect immediately to error page
    url.hostname = process.env.NEXT_PUBLIC_DOMAIN || 'localhost:3000'
    url.pathname = '/error'
    url.searchParams.set('message', 'middleware_error')
    return NextResponse.redirect(url)
  } finally {
    // Clear request cache to prevent memory leaks
    requestCache.clear()
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next (Next.js internals)
     * - favicon.ico (favicon file)
     * - public (public files)
     * - static assets
     */
    '/((?!api|_next|favicon.ico|.*\\..*|public).*)',
  ],
}

// =====================================================
// JWT CLAIMS UTILITIES FOR MIDDLEWARE
// =====================================================

interface TenantData {
  id: string
  name: string
  schema_name: string
  status: string
  mode: string
  subscription_tier: string
  settings: Record<string, unknown>
  features: Record<string, unknown>
  limits: Record<string, unknown>
}

interface UserAccess {
  id: string
  role: string
  status: string
}

interface JWTClaims {
  tenant_id?: string
  schema_name?: string
  tenant_role?: string
  tenant_verified?: boolean
  [key: string]: unknown
}

interface TenantAccessValidation {
  authUserId: string
  tenantId: string
  schemaName: string
  claimedTenantId?: string
  claimedSchemaName?: string
}

/**
 * Parse JWT payload in middleware context
 */
function parseJWTPayload(token: string): JWTClaims {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return JSON.parse(jsonPayload)
  } catch (error) {
    devError('Error parsing JWT payload in middleware:', error)
    return {}
  }
}

/**
 * Validate tenant access using JWT claims
 */
async function validateTenantAccess(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  validation: TenantAccessValidation
): Promise<boolean> {
  try {
    const { authUserId, tenantId, schemaName, claimedTenantId, claimedSchemaName } = validation

    // Basic claim validation
    if (claimedTenantId !== tenantId || claimedSchemaName !== schemaName) {
      devWarn('JWT claims mismatch:', { claimedTenantId, tenantId, claimedSchemaName, schemaName })
      return false
    }

    // Validate against database
    const { data: isValid, error } = await supabase
      .rpc('validate_jwt_claims', {
        auth_user_id_param: authUserId,
        tenant_id_param: tenantId,
        schema_name_param: schemaName
      })

    if (error) {
      devError('Error validating JWT claims:', error)
      return false
    }

    return isValid === true

  } catch (error) {
    devError('Tenant access validation error:', error)
    return false
  }
}






