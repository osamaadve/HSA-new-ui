/**
 * API Route Wrapper with Automatic Schema Context
 * 
 * Wraps API route handlers to automatically set and clear schema-based tenant context.
 * Compatible with Phase 1 (RLS) and Phase 2 (schema isolation).
 */

import { NextRequest, NextResponse } from 'next/server'
import { schemaContextManager } from '@/lib/context/schema-context-manager'
import { ContextNotSetError } from '@/lib/context/schema-context-types'
import { logFailedAttempt, AuditAction } from '@/lib/audit/audit-logger'

// Helper type for extracting route params safely
export type RouteParams = { params?: { id?: string;[key: string]: string | undefined }; id?: string;[key: string]: unknown }

// Helper function to extract ID from params safely
// Note: In Next.js 15+, params are already resolved when passed to this function
export function getRouteId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as RouteParams | undefined
  return p?.params?.id || p?.id
}

/**
 * Resolve params for Next.js 15 compatibility
 * 
 * In Next.js 15, route params are async: { params: Promise<{ id: string }> }
 * When wrapped with withPermissionCheck, this becomes:
 *   { admin, supabase, params: Promise<{ id: string }> }
 * 
 * This function awaits the params.params Promise if present, returning:
 *   { params: { id: string } }
 * 
 * Which can then be used by getRouteId() to extract the ID.
 */
async function resolveParams(params: Record<string, unknown> | undefined): Promise<Record<string, unknown> | undefined> {
  if (!params) return undefined

  // In Next.js 15, the second argument to route handlers is { params: Promise<{...}> }
  // We need to await the params property if it's a Promise
  if ('params' in params && params.params instanceof Promise) {
    const resolvedParams = await params.params
    return { params: resolvedParams }
  }

  // Already resolved or legacy format
  return params
}

export type ApiHandler = (
  request: NextRequest,
  context: {
    tenantId: string
    schemaName: string
    userId?: string
    userRole?: string
  },
  params?: Record<string, unknown>  // Third parameter for Next.js dynamic routes
) => Promise<NextResponse> | NextResponse

export interface WithSchemaContextOptions {
  requireContext?: boolean
  validate?: boolean
  allowedRoles?: string[]
}

/**
 * Get tenant context from request headers
 */
function getContextFromHeaders(request: NextRequest): {
  tenantId: string | null
  schemaName: string | null
  userId: string | null
  userRole: string | null
} {
  return {
    tenantId: request.headers.get('x-tenant-id'),
    schemaName: request.headers.get('x-tenant-schema'),
    userId: request.headers.get('x-user-id'),
    userRole: request.headers.get('x-user-role')
  }
}

/**
 * Wraps an API route handler with automatic schema-based tenant context management
 * 
 * Usage:
 * ```typescript
 * export const GET = withSchemaContext(async (req, context) => {
 *   // context.tenantId and context.schemaName are automatically set
 *   // Database queries go to tenant schema automatically
 *   const data = await fetchDataForTenant()
 *   return NextResponse.json(data)
 * })
 * ```
 */
export function withSchemaContext(
  handler: ApiHandler,
  options: WithSchemaContextOptions = {}
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  const {
    requireContext = true,
    validate = true,
    allowedRoles
  } = options

  return async (request: NextRequest, params?: Record<string, unknown>): Promise<NextResponse> => {
    try {
      // Get Supabase client to check session directly
      const { createSupabaseRouteHandlerClient } = await import('@/lib/supabase')
      const supabase = createSupabaseRouteHandlerClient()

      // Get session directly (more reliable than middleware headers for API routes)
      const { data: { session } } = await supabase.auth.getSession()

      // Extract context from headers (set by middleware)
      let { tenantId, schemaName, userId, userRole } = getContextFromHeaders(request)

      // If we have a session but missing context, try to extract from JWT claims / session metadata
      if (session?.user?.id && (!userId || !userRole || !tenantId)) {
        const user = session.user

        // Try to get user info from session if not in headers
        if (!userId) {
          userId = user.id
        }

        // Try to get role from JWT claims (app_metadata) or user_metadata
        if (!userRole) {
          userRole = user.app_metadata?.tenant_role ||
            user.user_metadata?.role ||
            null
        }

        // Try to get tenant context from JWT claims
        if (!tenantId) {
          tenantId = user.app_metadata?.tenant_id ||
            user.user_metadata?.tenant_id ||
            null
        }

        if (!schemaName) {
          schemaName = user.app_metadata?.schema_name ||
            user.user_metadata?.schema_name ||
            null
        }
      }

      // For system admin routes, check system_admins table directly if no role found yet
      if (allowedRoles?.includes('system_admin') && !userRole && session?.user?.id) {
        const { data: adminCheck } = await supabase
          .from('system_admins')
          .select('id, admin_level, is_active, status')
          .eq('auth_user_id', session.user.id)
          .eq('is_active', true)
          .eq('status', 'active')
          .single()

        if (adminCheck) {
          userRole = 'system_admin'
          userId = session.user.id
          console.log(`✅ System admin verified in API route: ${session.user.email}`)
        }
      }

      // For non-system-admin users without role, check user_tenant_mapping
      if (!userRole && session?.user?.id) {
        // If we have tenantId, use it to filter
        let query = supabase
          .from('user_tenant_mapping')
          .select('role, tenant_id, tenants!inner(schema_name)')
          .eq('user_id', session.user.id)
          .eq('is_active', true)

        if (tenantId) {
          query = query.eq('tenant_id', tenantId)
        }

        const { data: mapping } = await query.single()

        if (mapping) {
          userRole = mapping.role
          userId = session.user.id

          // Also set tenant context if not already set
          if (!tenantId) {
            tenantId = mapping.tenant_id
          }
          if (!schemaName && mapping.tenants) {
            const tenants = mapping.tenants as unknown
            if (Array.isArray(tenants) && tenants.length > 0) {
              schemaName = (tenants[0] as { schema_name: string }).schema_name
            } else if (tenants && typeof tenants === 'object' && 'schema_name' in tenants) {
              schemaName = (tenants as { schema_name: string }).schema_name
            }
          }

          console.log(`✅ User role from tenant mapping: ${userRole}, tenant: ${tenantId}`)
        }
      }

      // Debug: Log received context for system admin routes
      if (allowedRoles?.includes('system_admin')) {
        console.log('🔍 API Route Context:', {
          userId,
          userRole,
          tenantId,
          schemaName,
          hasSession: !!session,
          allowedRoles,
          requireContext,
          url: request.url
        })
      }

      // Check role-based access first
      if (allowedRoles && userRole && !allowedRoles.includes(userRole)) {
        // Dynamically import to avoid circular deps at module load time
        const { createSupabaseAdminClient } = await import('@/lib/supabase')
        void logFailedAttempt({
          supabase: createSupabaseAdminClient(),
          tenantId,
          userId,
          action: userRole === 'customer' || userRole === 'support_agent'
            ? AuditAction.PRIVILEGE_ESCALATION_ATTEMPT
            : AuditAction.ACCESS_DENIED,
          tableName: undefined,
          changes: {
            role: userRole,
            required_roles: allowedRoles,
            url: request.url,
          },
          errorMessage: `Role '${userRole}' is not allowed. Required: ${allowedRoles.join(', ')}`,
          request,
        })
        return NextResponse.json(
          {
            error: 'Insufficient permissions',
            message: `This endpoint requires one of the following roles: ${allowedRoles.join(', ')}`
          },
          { status: 403 }
        )
      }

      // For routes that require roles, if no role is provided, return 401
      if (allowedRoles && !userRole) {
        console.log('❌ No user role found for protected route')
        const { createSupabaseAdminClient } = await import('@/lib/supabase')
        void logFailedAttempt({
          supabase: createSupabaseAdminClient(),
          tenantId,
          userId,
          action: AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT,
          tableName: undefined,
          changes: { url: request.url },
          errorMessage: 'No authenticated session or role',
          request,
        })
        return NextResponse.json(
          {
            error: 'Authentication required',
            message: 'Authentication required. Please log in.'
          },
          { status: 401 }
        )
      }

      // Check if context is required (system admins can skip tenant context)
      const isSystemAdmin = userRole === 'system_admin'
      if (requireContext && (!tenantId || !schemaName) && !isSystemAdmin) {
        return NextResponse.json(
          {
            error: 'Tenant context not set',
            message: 'This endpoint requires tenant context. Please ensure you are authenticated and accessing from a tenant subdomain.'
          },
          { status: 401 }
        )
      }

      // Set schema context if tenant ID and schema are present
      if (tenantId && schemaName) {
        await schemaContextManager.setSchemaContext({
          tenantId,
          schemaName,
          userId: userId || undefined,
          userRole: userRole as 'system_admin' | 'support_manager' | 'support_agent' | 'customer' | undefined,
          validate
        })
      }

      // Resolve params (handles Next.js 15 async params)
      const resolvedParams = await resolveParams(params)

      // Execute handler
      const response = await handler(
        request,
        {
          tenantId: tenantId || '',
          schemaName: schemaName || '',
          userId: userId || undefined,
          userRole: userRole || undefined
        },
        resolvedParams  // Pass resolved params as 3rd argument for Next.js dynamic routes
      )

      // Clear context after execution
      if (tenantId && schemaName) {
        await schemaContextManager.clearContext()
      }

      return response
    } catch (error) {
      // Clear context on error
      try {
        await schemaContextManager.clearContext()
      } catch (clearError) {
        console.error('Error clearing context:', clearError)
      }

      // Handle specific errors
      if (error instanceof ContextNotSetError) {
        return NextResponse.json(
          {
            error: 'Context not set',
            message: error.message
          },
          { status: 401 }
        )
      }

      // Log error
      console.error('API handler error:', error)

      // Return error response
      return NextResponse.json(
        {
          error: 'Internal server error',
          message: error instanceof Error ? error.message : 'An unexpected error occurred'
        },
        { status: 500 }
      )
    }
  }
}

/**
 * Wrapper for public API routes that don't require tenant context
 */
export function withoutSchemaContext(
  handler: (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> | NextResponse
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return async (request: NextRequest, params?: Record<string, unknown>): Promise<NextResponse> => {
    try {
      return await handler(request, params)
    } catch (error) {
      console.error('API handler error:', error)
      return NextResponse.json(
        {
          error: 'Internal server error',
          message: error instanceof Error ? error.message : 'An unexpected error occurred'
        },
        { status: 500 }
      )
    }
  }
}

/**
 * Wrapper specifically for system admin routes
 * System admins don't need tenant context - they operate across all tenants
 */
export function withSystemAdminContext(
  handler: ApiHandler
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return withSchemaContext(handler, {
    requireContext: false,  // System admins don't need tenant context
    validate: false,        // Skip validation for system admins
    allowedRoles: ['system_admin']
  })
}

/**
 * Wrapper for manager/admin routes
 */
export function withManagerContext(
  handler: ApiHandler
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return withSchemaContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin', 'support_manager']
  })
}

/**
 * Wrapper for agent routes
 */
export function withAgentContext(
  handler: ApiHandler
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return withSchemaContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin', 'support_manager', 'support_agent']
  })
}

/**
 * Wrapper for any authenticated user (including customers)
 */
export function withAuthenticatedContext(
  handler: ApiHandler
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return withSchemaContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer']
  })
}

/**
 * Super Admin Context Handler Type
 * For platform-level operations that don't require tenant context
 */
export type SuperAdminHandler = (
  request: NextRequest,
  context: {
    userId: string
    adminId: string
    adminLevel: string
    email: string
  },
  params?: Record<string, unknown>
) => Promise<NextResponse> | NextResponse

/**
 * Wrapper for super admin operations (managing other admins, platform settings)
 * Does NOT require tenant context - these are global operations
 * 
 * Usage:
 * ```typescript
 * export const GET = withSuperAdminContext(async (req, context) => {
 *   // context.userId, context.adminId are automatically validated
 *   // Only super_admins can access this route
 *   const admins = await listAllAdmins()
 *   return NextResponse.json(admins)
 * })
 * ```
 */
export function withSuperAdminContext(
  handler: SuperAdminHandler
): (request: NextRequest, params?: Record<string, unknown>) => Promise<NextResponse> {
  return async (request: NextRequest, params?: Record<string, unknown>): Promise<NextResponse> => {
    try {
      // Import dynamically to avoid issues with Next.js
      const { createSupabaseServerClient } = await import('@/lib/supabase')
      const supabase = await createSupabaseServerClient()

      // Get authenticated user
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError || !user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }

      // Get system admin record
      const { data: adminData, error: adminError } = await supabase
        .rpc('get_system_admin_by_auth_user', { auth_user_id_param: user.id })
        .single()

      if (adminError || !adminData) {
        return NextResponse.json(
          { error: 'System admin access required' },
          { status: 403 }
        )
      }

      // Extract admin info from the response
      const admin = adminData as { id: string; admin_level: string; email: string }

      // Check if user is a super admin
      const isSuperAdmin = admin.admin_level === 'super_admin' ||
        user.user_metadata?.admin_level === 'super_admin' ||
        user.app_metadata?.admin_level === 'super_admin'

      if (!isSuperAdmin) {
        return NextResponse.json(
          {
            error: 'Super admin access required',
            message: 'This operation requires super administrator privileges'
          },
          { status: 403 }
        )
      }

      // Build context for handler
      const context = {
        userId: user.id,
        adminId: admin.id,
        adminLevel: admin.admin_level,
        email: user.email || admin.email
      }

      // Execute handler
      return await handler(request, context, params)

    } catch (error) {
      // Log error
      console.error('Super admin context error:', error)

      // Return error response
      return NextResponse.json(
        {
          error: 'Internal server error',
          message: error instanceof Error ? error.message : 'An unexpected error occurred'
        },
        { status: 500 }
      )
    }
  }
}
