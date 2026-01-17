import { NextResponse, NextRequest } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { checkRateLimit, getRateLimitIdentifier, getRateLimitConfig, getRateLimitHeaders } from '@/lib/security/rate-limiter'
import { canAccessRoute, isPublicRoute as checkPublicRoute, getDefaultPathForRole, getUnauthorizedRedirect } from '@/lib/auth/route-config'

// =====================================================
// REQUEST-SCOPED CACHE FOR PERFORMANCE OPTIMIZATION
// =====================================================
class RequestCache {
  private cache: Map<string, any> = new Map()

  get<T>(key: string): T | undefined {
    return this.cache.get(key)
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
  session: any
): string {
  if (isSystemAdmin) return 'system_admin'
  if (jwtClaims?.tenant_role) return jwtClaims.tenant_role
  if (session?.user?.app_metadata?.tenant_role) return session.user.app_metadata.tenant_role
  if (session?.user?.user_metadata?.role) return session.user.user_metadata.role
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
  const supabase = createMiddlewareClient({ req, res })

  // Add rate limit headers to response
  Object.entries(getRateLimitHeaders(rateLimitResult)).forEach(([key, value]) => {
    res.headers.set(key, value)
  })

  // Get the hostname from the request
  const hostname = req.headers.get('host') || ''
  const url = req.nextUrl.clone()

  // Extract subdomain
  const subdomain = hostname.split('.')[0]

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
        const cached = requestCache.get<{ isAdmin: boolean; data: any }>(cacheKey)
        isSystemAdmin = cached!.isAdmin
        systemAdminData = cached!.data
      } else {
        const { data: adminCheck } = await supabase
          .from('system_admins')
          .select('id, admin_level, is_active, status, permissions')
          .eq('auth_user_id', session.user.id)
          .eq('is_active', true)
          .eq('status', 'active')
          .single()

        if (adminCheck) {
          isSystemAdmin = true
          systemAdminData = adminCheck
        }
        
        // Cache the result for this request
        requestCache.set(cacheKey, { isAdmin: isSystemAdmin, data: systemAdminData })
      }
    }

    // ✅ LOCALHOST/ADMIN: For localhost or admin subdomain, set admin headers and skip tenant checks
    const isLocalhost = hostname.includes('localhost') || hostname.includes('127.0.0.1')
    const isAdminSubdomain = subdomain === 'admin' || subdomain === 'www' || !subdomain

    if (isLocalhost || isAdminSubdomain) {
      // Set system admin headers if applicable
      if (isSystemAdmin && systemAdminData && session) {
        console.log(`✅ System admin access: ${session.user.email} (${systemAdminData.admin_level})`)

        // For API routes, pass headers via request so they can be read by API handlers
        if (req.nextUrl.pathname.startsWith('/api/')) {
          const requestHeaders = new Headers(req.headers)
          requestHeaders.set('x-user-id', session.user.id)
          requestHeaders.set('x-user-role', 'system_admin')
          requestHeaders.set('x-admin-level', systemAdminData.admin_level)
          requestHeaders.set('x-admin-permissions', JSON.stringify(systemAdminData.permissions))

          // Return NextResponse with modified request headers
          return NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          })
        }

        // For non-API routes, set response headers
        res.headers.set('x-user-id', session.user.id)
        res.headers.set('x-user-role', 'system_admin')
        res.headers.set('x-admin-level', systemAdminData.admin_level)
        res.headers.set('x-admin-permissions', JSON.stringify(systemAdminData.permissions))
      }

      // For API routes without admin, return early
      if (req.nextUrl.pathname.startsWith('/api/')) {
        return res
      }

      // Handle authentication for protected routes
      const isAuthRoute = req.nextUrl.pathname.startsWith('/auth/')
      const isPublicRoute = checkPublicRoute(req.nextUrl.pathname) || ['/login', '/signup', '/forgot-password'].includes(req.nextUrl.pathname)

      if (!session && !isAuthRoute && !isPublicRoute) {
        url.pathname = '/login'
        url.searchParams.set('returnUrl', req.nextUrl.pathname)
        return NextResponse.redirect(url)
      }

      if (session && isAuthRoute) {
        // Redirect to role-appropriate default path
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)
        url.pathname = getDefaultPathForRole(userRole)
        return NextResponse.redirect(url)
      }

      // ✅ RBAC: Route-based access control for authenticated users
      if (session) {
        // Determine user role from: system_admin check, JWT claims, or session metadata
        const userRole = getUserRole(isSystemAdmin, jwtClaims, session)

        console.log(`[RBAC] User ${session.user.email} has role: ${userRole}`)

        // Check if user can access this route
        if (!canAccessRoute(userRole, req.nextUrl.pathname)) {
          const redirectPath = getUnauthorizedRedirect(userRole, req.nextUrl.pathname)
          console.warn(`[RBAC] Access denied: ${userRole} cannot access ${req.nextUrl.pathname}, redirecting to ${redirectPath}`)
          url.pathname = redirectPath
          return NextResponse.redirect(url)
        }

        // ✅ TENANT: For localhost development, lookup tenant from user's JWT claims
        const userTenantId = jwtClaims?.tenant_id || session.user?.app_metadata?.tenant_id || session.user?.user_metadata?.tenant_id

        if (userTenantId && !isSystemAdmin) {
          // Check cache first
          const cacheKey = `tenant:${userTenantId}`
          let userTenant
          
          if (requestCache.has(cacheKey)) {
            userTenant = requestCache.get(cacheKey)
          } else {
            const { data } = await supabase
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
            
            userTenant = data
            // Cache the result for this request
            if (userTenant) {
              requestCache.set(cacheKey, userTenant)
            }
          }

          if (userTenant) {
            console.log(`[TENANT] Found tenant for localhost user: ${userTenant.name} (${userTenant.schema_name})`)

            // Set tenant context headers for realtime and other features
            // Use encodeURIComponent for non-ASCII characters (like Arabic names)
            res.headers.set('x-tenant-id', userTenant.id)
            res.headers.set('x-tenant-name', encodeURIComponent(userTenant.name || ''))
            res.headers.set('x-tenant-schema', userTenant.schema_name)
            res.headers.set('x-tenant-mode', userTenant.mode || 'single')
            res.headers.set('x-tenant-tier', userTenant.subscription_tier || 'basic')
            res.headers.set('x-tenant-settings', encodeURIComponent(JSON.stringify(userTenant.settings || {})))
            res.headers.set('x-tenant-features', encodeURIComponent(JSON.stringify(userTenant.features || {})))
            res.headers.set('x-tenant-limits', encodeURIComponent(JSON.stringify(userTenant.limits || {})))
          }
        }
      }

      return res
    }

    // For tenant subdomains, get tenant information with caching
    const cacheKey = `tenant:subdomain:${subdomain}`
    let tenant
    
    if (requestCache.has(cacheKey)) {
      tenant = requestCache.get(cacheKey)
    } else {
      const { data } = await supabase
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
      
      tenant = data
      // Cache the result for this request
      if (tenant) {
        requestCache.set(cacheKey, tenant)
      }
    }

    // Validate JWT claims against tenant if user is authenticated
    // ✅ SYSTEM ADMIN: Skip validation for system admins
    if (session && jwtClaims && tenant && !isSystemAdmin) {
      const isValidClaim = await validateTenantAccess(supabase, {
        authUserId: session.user.id,
        tenantId: tenant.id,
        schemaName: tenant.schema_name,
        claimedTenantId: jwtClaims?.tenant_id,
        claimedSchemaName: jwtClaims?.schema_name
      })

      if (!isValidClaim) {
        console.warn(`JWT claims validation failed for user ${session.user.id} on tenant ${tenant.id}`)

        // Redirect to login with error - don't call signOut() as it adds more API calls
        // The invalid session will be cleared when user logs in again
        url.pathname = '/login'
        url.searchParams.set('error', 'invalid_tenant_access')
        return NextResponse.redirect(url)
      }
    }

    // ✅ SYSTEM ADMIN: Log admin access for audit
    if (isSystemAdmin && tenant) {
      console.log(`System admin ${session?.user.email} accessing tenant: ${tenant.name} (${tenant.id})`)
    }

    // Handle tenant not found or inactive
    if (!tenant) {
      console.log(`Tenant not found for subdomain: ${subdomain}`)

      // Redirect to main domain with error
      url.hostname = process.env.NEXT_PUBLIC_DOMAIN || 'localhost:3000'
      url.pathname = '/tenant-not-found'
      url.searchParams.set('subdomain', subdomain)
      return NextResponse.redirect(url)
    }

    // Handle suspended tenants
    if (tenant.status === 'suspended') {
      url.pathname = '/suspended'
      return NextResponse.rewrite(url)
    }

    // Set tenant context headers for the application
    // Use encodeURIComponent for non-ASCII characters (like Arabic names)
    res.headers.set('x-tenant-id', tenant.id)
    res.headers.set('x-tenant-name', encodeURIComponent(tenant.name || ''))
    res.headers.set('x-tenant-schema', tenant.schema_name)
    res.headers.set('x-tenant-mode', tenant.mode)
    res.headers.set('x-tenant-tier', tenant.subscription_tier)
    res.headers.set('x-tenant-settings', encodeURIComponent(JSON.stringify(tenant.settings || {})))
    res.headers.set('x-tenant-features', encodeURIComponent(JSON.stringify(tenant.features || {})))
    res.headers.set('x-tenant-limits', encodeURIComponent(JSON.stringify(tenant.limits || {})))

    // Set JWT claims headers if available
    if (jwtClaims) {
      res.headers.set('x-jwt-tenant-verified', String(jwtClaims.tenant_verified || false))
      res.headers.set('x-jwt-tenant-role', jwtClaims.tenant_role || '')
      res.headers.set('x-jwt-claims-valid', 'true')
    } else {
      res.headers.set('x-jwt-claims-valid', 'false')
    }

    // Set tenant context in Supabase for this request
    try {
      await supabase.rpc('set_tenant_context', {
        tenant_schema_name: tenant.schema_name
      })
    } catch (contextError) {
      console.error('Failed to set tenant context:', contextError)
      // Continue anyway - context will be set by API calls
    }

    // Handle authentication for protected routes
    const isAuthRoute = req.nextUrl.pathname.startsWith('/auth/')
    const isPublicRoute = ['/login', '/signup', '/forgot-password'].includes(req.nextUrl.pathname)

    if (!session && !isAuthRoute && !isPublicRoute) {
      // Redirect to login with returnUrl
      url.pathname = '/login'
      url.searchParams.set('returnUrl', req.nextUrl.pathname)
      return NextResponse.redirect(url)
    }

    // If user is logged in but accessing auth routes, redirect to dashboard
    if (session && isAuthRoute) {
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }

    // Check user permissions and set headers
    if (session) {
      // ✅ SYSTEM ADMIN: Set admin role in headers for API routes
      if (isSystemAdmin && systemAdminData) {
        res.headers.set('x-user-id', session.user.id)
        res.headers.set('x-user-role', 'system_admin')
        res.headers.set('x-admin-level', systemAdminData.admin_level)
        res.headers.set('x-admin-permissions', JSON.stringify(systemAdminData.permissions))

        console.log(`System admin access: ${session.user.email} (${systemAdminData.admin_level})`)
      } else {
        // Regular user: Verify tenant access with caching
        try {
          const cacheKey = `user_access:${session.user.id}`
          let userAccess
          
          if (requestCache.has(cacheKey)) {
            userAccess = requestCache.get(cacheKey)
          } else {
            const { data } = await supabase
              .from('users')
              .select('id, role, status')
              .eq('id', session.user.id)
              .eq('status', 'active')
              .single()
            
            userAccess = data
            // Cache the result for this request
            if (userAccess) {
              requestCache.set(cacheKey, userAccess)
            }
          }

          if (!userAccess) {
            console.log(`User ${session.user.id} does not have access to tenant ${tenant.id}`)

            // Redirect to login with error - don't call signOut() to avoid API rate limiting
            // The session will be cleared when user logs in again
            url.pathname = '/login'
            url.searchParams.set('error', 'access_denied')
            return NextResponse.redirect(url)
          }

          // Set user context headers
          res.headers.set('x-user-id', userAccess.id)
          res.headers.set('x-user-role', userAccess.role)

          // ✅ RBAC: Route-based access control for tenant users
          if (!canAccessRoute(userAccess.role, req.nextUrl.pathname)) {
            const redirectPath = getUnauthorizedRedirect(userAccess.role, req.nextUrl.pathname)
            console.warn(`[RBAC] Access denied: ${userAccess.role} cannot access ${req.nextUrl.pathname}, redirecting to ${redirectPath}`)
            url.pathname = redirectPath
            return NextResponse.redirect(url)
          }

        } catch (userError) {
          console.error('Error checking user access:', userError)
          // Continue anyway - let the app handle authorization
        }
      }
    }

    // Add tenant branding to the response if available
    if (tenant.settings?.branding) {
      res.headers.set('x-tenant-branding', JSON.stringify(tenant.settings.branding))
    }

    // Log tenant access for analytics
    console.log(`Tenant access: ${subdomain} (${tenant.name}) - User: ${session?.user?.id || 'anonymous'}`)

    return res

  } catch (error) {
    console.error('Middleware error:', error)

    // On error, redirect to main domain
    url.hostname = process.env.NEXT_PUBLIC_DOMAIN || 'localhost:3000'
    url.pathname = '/error'
    url.searchParams.set('message', 'middleware_error')
    return NextResponse.redirect(url)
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

interface JWTClaims {
  tenant_id?: string
  schema_name?: string
  tenant_role?: string
  tenant_verified?: boolean
  [key: string]: any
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
    console.error('Error parsing JWT payload in middleware:', error)
    return {}
  }
}

/**
 * Validate tenant access using JWT claims
 */
async function validateTenantAccess(
  supabase: any,
  validation: TenantAccessValidation
): Promise<boolean> {
  try {
    const { authUserId, tenantId, schemaName, claimedTenantId, claimedSchemaName } = validation

    // Basic claim validation
    if (claimedTenantId !== tenantId || claimedSchemaName !== schemaName) {
      console.warn('JWT claims mismatch:', { claimedTenantId, tenantId, claimedSchemaName, schemaName })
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
      console.error('Error validating JWT claims:', error)
      return false
    }

    return isValid === true

  } catch (error) {
    console.error('Tenant access validation error:', error)
    return false
  }
}
