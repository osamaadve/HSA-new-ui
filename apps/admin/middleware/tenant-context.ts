/**
 * Tenant Context Middleware
 * 
 * Automatically extracts and sets tenant context for incoming requests
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export interface TenantContextHeaders {
  'x-tenant-id'?: string
  'x-user-id'?: string
  'x-user-role'?: string
}

/**
 * Extract tenant information from request
 */
export async function extractTenantContext(request: NextRequest): Promise<{
  tenantId: string | null
  userId: string | null
  userRole: string | null
}> {
  try {
    // Try to get from headers first (for API routes)
    const headerTenantId = request.headers.get('x-tenant-id')
    if (headerTenantId) {
      return {
        tenantId: headerTenantId,
        userId: request.headers.get('x-user-id'),
        userRole: request.headers.get('x-user-role')
      }
    }

    // Get auth token
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return { tenantId: null, userId: null, userRole: null }
    }

    const token = authHeader.substring(7)

    // Create Supabase client
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          persistSession: false
        }
      }
    )

    // Verify token and get user
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return { tenantId: null, userId: null, userRole: null }
    }

    // Look up user's tenant mapping
    const { data: mapping, error: mappingError } = await supabase
      .from('user_tenant_mapping')
      .select('tenant_id, role')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .single()

    if (mappingError || !mapping) {
      console.warn(`No tenant mapping found for user ${user.id}`)
      return { tenantId: null, userId: user.id, userRole: null }
    }

    return {
      tenantId: mapping.tenant_id,
      userId: user.id,
      userRole: mapping.role
    }
  } catch (error) {
    console.error('Error extracting tenant context:', error)
    return { tenantId: null, userId: null, userRole: null }
  }
}

/**
 * Middleware function to inject tenant context headers
 */
export async function tenantContextMiddleware(request: NextRequest): Promise<NextResponse> {
  // Skip for public routes
  const publicPaths = ['/login', '/signup', '/auth', '/api/auth']
  if (publicPaths.some(path => request.nextUrl.pathname.startsWith(path))) {
    return NextResponse.next()
  }

  try {
    // Extract context
    const { tenantId, userId, userRole } = await extractTenantContext(request)

    // Create response
    const response = NextResponse.next()

    // Inject headers if context found
    if (tenantId) {
      response.headers.set('x-tenant-id', tenantId)
    }
    if (userId) {
      response.headers.set('x-user-id', userId)
    }
    if (userRole) {
      response.headers.set('x-user-role', userRole)
    }

    return response
  } catch (error) {
    console.error('Tenant context middleware error:', error)
    return NextResponse.next()
  }
}

/**
 * Helper to get tenant context from request headers
 */
export function getTenantContextFromHeaders(
  headers: Headers
): {
  tenantId: string | null
  userId: string | null
  userRole: string | null
} {
  return {
    tenantId: headers.get('x-tenant-id'),
    userId: headers.get('x-user-id'),
    userRole: headers.get('x-user-role')
  }
}
