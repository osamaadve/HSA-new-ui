import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'

export async function middleware(req: NextRequest) {
  const res = NextResponse.next()
  const supabase = createMiddlewareClient({ req, res })

  // Get the hostname from the request
  const hostname = req.headers.get('host') || ''
  const url = req.nextUrl.clone()

  // Extract subdomain
  const subdomain = hostname.split('.')[0]
  
  // Skip middleware for:
  // - API routes
  // - Static files
  // - Main domain (www, admin, or no subdomain)
  // - Local development patterns
  if (
    req.nextUrl.pathname.startsWith('/api/') ||
    req.nextUrl.pathname.startsWith('/_next/') ||
    req.nextUrl.pathname.startsWith('/favicon') ||
    req.nextUrl.pathname.startsWith('/images/') ||
    subdomain === 'www' ||
    subdomain === 'admin' ||
    subdomain === 'localhost' ||
    hostname.includes('localhost') ||
    hostname.includes('127.0.0.1') ||
    !subdomain
  ) {
    return res
  }

  try {
    // Get current session
    const {
      data: { session },
    } = await supabase.auth.getSession()

    // For tenant subdomains, get tenant information
    const { data: tenant } = await supabase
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
    res.headers.set('x-tenant-id', tenant.id)
    res.headers.set('x-tenant-name', tenant.name)
    res.headers.set('x-tenant-schema', tenant.schema_name)
    res.headers.set('x-tenant-mode', tenant.mode)
    res.headers.set('x-tenant-tier', tenant.subscription_tier)
    res.headers.set('x-tenant-settings', JSON.stringify(tenant.settings))
    res.headers.set('x-tenant-features', JSON.stringify(tenant.features))
    res.headers.set('x-tenant-limits', JSON.stringify(tenant.limits))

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

    // Check user permissions for the tenant
    if (session) {
      try {
        // Verify user has access to this tenant
        const { data: userAccess } = await supabase
          .from('users')
          .select('id, role, status')
          .eq('id', session.user.id)
          .eq('status', 'active')
          .single()

        if (!userAccess) {
          console.log(`User ${session.user.id} does not have access to tenant ${tenant.id}`)
          
          // Clear session and redirect to login
          await supabase.auth.signOut()
          url.pathname = '/login'
          url.searchParams.set('error', 'access_denied')
          return NextResponse.redirect(url)
        }

        // Set user context headers
        res.headers.set('x-user-id', userAccess.id)
        res.headers.set('x-user-role', userAccess.role)

      } catch (userError) {
        console.error('Error checking user access:', userError)
        // Continue anyway - let the app handle authorization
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
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public (public files)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|public).*)',
  ],
}
