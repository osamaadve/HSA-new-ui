import { NextResponse, NextRequest } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { checkRateLimit, getRateLimitIdentifier, getRateLimitConfig, getRateLimitHeaders } from '@/lib/security/rate-limiter'
import { canAccessRoute, isPublicRoute as checkPublicRoute, getDefaultPathForRole, getUnauthorizedRedirect } from '@/lib/auth/route-config'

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

  // Extract subdomain
  let subdomain = hostname.split('.')[0]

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
        devLog(`[CUSTOM-DOMAIN] Resolved ${hostname} → tenant subdomain: ${tenantSubdomain}`)
        
        // Override subdomain so tenant resolution works correctly for custom domains downstream
        subdomain = tenantSubdomain
        
        // Only rewrite to the landing page if they are accessing the root path
        if (pathname === '/' || pathname === '' || pathname.startsWith('/landing')) {
          url.pathname = `/landing/${tenantSubdomain}`
          const rewriteRes = NextResponse.rewrite(url)
          // Set header so the landing page knows it's served via custom domain
          rewriteRes.headers.set('x-custom-domain', hostname)
          return rewriteRes
        }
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

    // ✅ LOCALHOST/ADMIN: For localhost or admin subdomain, set admin headers and skip tenant checks
    const isLocalhost = hostname.includes('localhost') || hostname.includes('127.0.0.1')
    // Ensure custom domains are not mistakenly treated as the admin subdomain
    const isAdminSubdomain = !isCustomDomain && (subdomain === 'admin' || subdomain === 'www' || !subdomain || hostname === platformDomain)
    // ✅ VERCEL: Detect Vercel deployment URLs (e.g., admin-rho-tan.vercel.app)
    const isVercelDeployment = hostname.includes('.vercel.app')

    if (isLocalhost || isAdminSubdomain || isVercelDeployment) {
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
      if (req.nextUrl.pathname.startsWith('/api/')) {
        // Apply batched headers to response
        headerBatch.forEach((value, key) => {
          res.headers.set(key, value)
        })
        return res
      }

      // Handle authentication for protected routes
      const isAuthRoute = req.nextUrl.pathname.startsWith('/auth/')
      const isPublicRoute = checkPublicRoute(req.nextUrl.pathname) || ['/login', '/signup', '/forgot-password'].includes(req.nextUrl.pathname)

      if (!session && !isAuthRoute && !isPublicRoute) {
        // Redirect to landing page (/) which has its own login form
        url.pathname = '/'
        url.searchParams.set('returnUrl', req.nextUrl.pathname)
        return NextResponse.redirect(url)
      }

      if (session && isAuthRoute) {
        // Redirect to role-appropriate default path
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getDefaultPathForRole(userRole)
        return NextResponse.redirect(url)
      }

      // ✅ FIX: Redirect authenticated users away from login/signup pages
      if (session && ['/login', '/signup'].includes(req.nextUrl.pathname)) {
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getDefaultPathForRole(userRole)
        return NextResponse.redirect(url)
      }

      // ✅ FIX: Redirect authenticated users from root path to their dashboard
      if (session && req.nextUrl.pathname === '/') {
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getDefaultPathForRole(userRole)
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

        // ✅ OPTIMIZATION 7: Fast-fail on unauthorized access
        if (!canAccessRoute(userRole, req.nextUrl.pathname)) {
          const redirectPath = getUnauthorizedRedirect(userRole)
          devWarn(`[RBAC] Access denied: ${userRole} cannot access ${req.nextUrl.pathname}, redirecting to ${redirectPath}`)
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
      headerBatch.forEach((value, key) => {
        res.headers.set(key, value)
      })

      return res
    }

    // ✅ LANDING PAGE: For tenant subdomains, check if this is a public landing page request
    // If user is NOT authenticated and accessing root "/", serve the tenant's landing page
    const isRootPath = pathname === '/' || pathname === ''
    if (isRootPath && !session) {
      devLog(`[LANDING] Unauthenticated access to tenant subdomain: ${subdomain}, serving landing page`)
      url.pathname = `/landing/${subdomain}`
      return NextResponse.rewrite(url)
    }

    // For tenant subdomains, get tenant information with caching
    const cacheKey = `tenant:subdomain:${subdomain}`
    let tenant: TenantData | null | undefined
    
    if (requestCache.has(cacheKey)) {
      tenant = requestCache.get<TenantData | null>(cacheKey)
    } else {
      // ✅ OPTIMIZATION 11: Fast-fail on tenant lookup errors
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
          .eq('subdomain', subdomain)
          .eq('status', 'active')
          .single()
        
        // Fast-fail: If query fails, treat as tenant not found
        if (!error && data) {
          tenant = data
          requestCache.set(cacheKey, tenant)
        } else {
          requestCache.set(cacheKey, null)
        }
      } catch (dbError) {
        // Fast-fail: Log error and treat as tenant not found
        devWarn('Tenant lookup failed:', dbError)
        requestCache.set(cacheKey, null)
      }
    }

    // Validate JWT claims against tenant if user is authenticated
    // ✅ SYSTEM ADMIN: Skip validation for system admins
    if (session && jwtClaims && tenant && !isSystemAdmin) {
      // ✅ OPTIMIZATION 12: Fast-fail on JWT validation errors
      try {
        const isValidClaim = await validateTenantAccess(supabase, {
          authUserId: session.user.id,
          tenantId: tenant.id,
          schemaName: tenant.schema_name,
          claimedTenantId: jwtClaims?.tenant_id,
          claimedSchemaName: jwtClaims?.schema_name
        })

        if (!isValidClaim) {
          devWarn(`JWT claims validation failed for user ${session.user.id} on tenant ${tenant.id}`)

          // Fast-fail: Redirect immediately without further processing
          url.pathname = '/login'
          url.searchParams.set('error', 'invalid_tenant_access')
          return NextResponse.redirect(url)
        }
      } catch (validationError) {
        // Fast-fail: Log error and redirect to login
        devError('JWT validation error:', validationError)
        url.pathname = '/login'
        url.searchParams.set('error', 'validation_error')
        return NextResponse.redirect(url)
      }
    }

    // ✅ SYSTEM ADMIN: Log admin access for audit
    if (isSystemAdmin && tenant) {
      devLog(`System admin ${session?.user.email} accessing tenant: ${tenant.name} (${tenant.id})`)
    }

    // Handle tenant not found or inactive
    if (!tenant) {
      devLog(`Tenant not found for subdomain: ${subdomain}`)

      // Fast-fail: Redirect immediately
      url.hostname = process.env.NEXT_PUBLIC_DOMAIN || 'localhost:3000'
      url.pathname = '/tenant-not-found'
      url.searchParams.set('subdomain', subdomain)
      return NextResponse.redirect(url)
    }

    // Handle suspended tenants
    if (tenant.status === 'suspended') {
      // Fast-fail: Rewrite immediately
      url.pathname = '/suspended'
      return NextResponse.rewrite(url)
    }

    // ✅ OPTIMIZATION 13: Batch all tenant context headers
    headerBatch.set('x-tenant-id', tenant.id)
    headerBatch.set('x-tenant-name', encodeURIComponent(tenant.name || ''))
    headerBatch.set('x-tenant-schema', tenant.schema_name)
    headerBatch.set('x-tenant-mode', tenant.mode)
    headerBatch.set('x-tenant-tier', tenant.subscription_tier)
    headerBatch.set('x-tenant-settings', encodeURIComponent(JSON.stringify(tenant.settings || {})))
    headerBatch.set('x-tenant-features', encodeURIComponent(JSON.stringify(tenant.features || {})))
    headerBatch.set('x-tenant-limits', encodeURIComponent(JSON.stringify(tenant.limits || {})))

    // Set JWT claims headers if available
    if (jwtClaims) {
      headerBatch.set('x-jwt-tenant-verified', String(jwtClaims.tenant_verified || false))
      headerBatch.set('x-jwt-tenant-role', jwtClaims.tenant_role || '')
      headerBatch.set('x-jwt-claims-valid', 'true')
    } else {
      headerBatch.set('x-jwt-claims-valid', 'false')
    }

    // Set tenant context in Supabase for this request
    // ✅ OPTIMIZATION 14: Fast-fail on context setting errors
    try {
      await supabase.rpc('set_tenant_context', {
        tenant_schema_name: tenant.schema_name
      })
    } catch (contextError) {
      // Fast-fail: Log error but continue - context will be set by API calls
      devWarn('Failed to set tenant context, continuing:', contextError)
    }

    // Handle authentication for protected routes
    const isAuthRoute = req.nextUrl.pathname.startsWith('/auth/')
    const isPublicRoute = ['/login', '/signup', '/forgot-password'].includes(req.nextUrl.pathname)

    if (!session && !isAuthRoute && !isPublicRoute) {
      // Redirect to landing page (/) which has its own login form
      url.pathname = '/'
      url.searchParams.set('returnUrl', req.nextUrl.pathname)
      return NextResponse.redirect(url)
    }

    // If user is logged in but accessing auth routes, redirect to dashboard
    if (session && isAuthRoute) {
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }

    // ✅ FIX: Redirect authenticated users away from login/signup pages
    if (session && ['/login', '/signup'].includes(req.nextUrl.pathname)) {
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }

    // Check user permissions and set headers
    if (session) {
      // ✅ SYSTEM ADMIN: Set admin role in headers for API routes
      if (isSystemAdmin && systemAdminData) {
        headerBatch.set('x-user-id', session.user.id)
        headerBatch.set('x-user-role', 'system_admin')
        headerBatch.set('x-admin-level', (systemAdminData as Record<string, string>).admin_level)
        headerBatch.set('x-admin-permissions', JSON.stringify((systemAdminData as Record<string, unknown>).permissions))

        devLog(`System admin access: ${session.user.email} (${(systemAdminData as Record<string, string>).admin_level})`)
      } else {
        // Regular user: Verify tenant access with caching
        // ✅ OPTIMIZATION 15: Fast-fail on user access check errors
        try {
          const cacheKey = `user_access:${session.user.id}`
          let userAccess: UserAccess | null | undefined
          
          if (requestCache.has(cacheKey)) {
            userAccess = requestCache.get<UserAccess | null>(cacheKey)
          } else {
            const { data, error } = await supabase
              .from('users')
              .select('id, role, status')
              .eq('id', session.user.id)
              .eq('status', 'active')
              .single()
            
            // Fast-fail: If query fails, treat as no access
            if (!error && data) {
              userAccess = data
              requestCache.set(cacheKey, userAccess)
            } else {
              requestCache.set(cacheKey, null)
            }
          }

          if (!userAccess) {
            devLog(`User ${session.user.id} does not have access to tenant ${tenant.id}`)

            // Fast-fail: Redirect immediately
            url.pathname = '/login'
            url.searchParams.set('error', 'access_denied')
            return NextResponse.redirect(url)
          }

          // Batch user context headers
          headerBatch.set('x-user-id', userAccess.id)
          headerBatch.set('x-user-role', userAccess.role)

          // ✅ RBAC: Route-based access control for tenant users
          if (!canAccessRoute(userAccess.role, req.nextUrl.pathname)) {
            const redirectPath = getUnauthorizedRedirect(userAccess.role)
            devWarn(`[RBAC] Access denied: ${userAccess.role} cannot access ${req.nextUrl.pathname}, redirecting to ${redirectPath}`)
            url.pathname = redirectPath
            // Fast-fail: Return immediately
            return NextResponse.redirect(url)
          }

        } catch (userError) {
          // Fast-fail: Log error but continue - let the app handle authorization
          devWarn('Error checking user access, continuing:', userError)
        }
      }
    }

    // Add tenant branding to the batch if available
    if (tenant.settings?.branding) {
      headerBatch.set('x-tenant-branding', JSON.stringify(tenant.settings.branding))
    }

    // ✅ OPTIMIZATION 16: Apply all batched headers at once
    headerBatch.forEach((value, key) => {
      res.headers.set(key, value)
    })

    // Log tenant access for analytics
    devLog(`Tenant access: ${subdomain} (${tenant.name}) - User: ${session?.user?.id || 'anonymous'}`)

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






