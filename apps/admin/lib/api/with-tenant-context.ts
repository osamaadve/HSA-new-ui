/**
 * API Route Wrapper with Automatic Tenant Context
 * 
 * Wraps API route handlers to automatically set and clear tenant context
 */

import { NextRequest, NextResponse } from 'next/server'
import { tenantContextManager } from '@/lib/context/tenant-context-manager'
import { getTenantContextFromHeaders } from '@/middleware/tenant-context'
import { ContextNotSetError } from '@/lib/context/tenant-context-types'

export type ApiHandler = (
  request: NextRequest,
  context: {
    tenantId: string
    userId?: string
    userRole?: string
    params?: any
  }
) => Promise<NextResponse> | NextResponse

export interface WithContextOptions {
  requireContext?: boolean
  validate?: boolean
  allowedRoles?: string[]
}

/**
 * Wraps an API route handler with automatic tenant context management
 * 
 * Usage:
 * ```typescript
 * export const GET = withTenantContext(async (req, context) => {
 *   // context.tenantId is automatically set
 *   const data = await fetchDataForTenant()
 *   return NextResponse.json(data)
 * })
 * ```
 */
export function withTenantContext(
  handler: ApiHandler,
  options: WithContextOptions = {}
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  const {
    requireContext = true,
    validate = true,
    allowedRoles
  } = options

  return async (request: NextRequest, params?: any): Promise<NextResponse> => {
    try {
      // Extract context from headers
      const { tenantId, userId, userRole } = getTenantContextFromHeaders(request.headers)

      // Check if context is required
      if (requireContext && !tenantId) {
        return NextResponse.json(
          {
            error: 'Tenant context not set',
            message: 'This endpoint requires tenant context. Please ensure you are authenticated.'
          },
          { status: 401 }
        )
      }

      // Check role-based access
      if (allowedRoles && userRole && !allowedRoles.includes(userRole)) {
        return NextResponse.json(
          {
            error: 'Insufficient permissions',
            message: `This endpoint requires one of the following roles: ${allowedRoles.join(', ')}`
          },
          { status: 403 }
        )
      }

      // Set context if tenant ID is present
      if (tenantId) {
        await tenantContextManager.setContext({
          tenantId,
          userId: userId || undefined,
          userRole: userRole as any,
          validate
        })
      }

      // Execute handler
      const response = await handler(request, {
        tenantId: tenantId!,
        userId: userId || undefined,
        userRole: userRole || undefined,
        params
      })

      // Clear context after execution
      if (tenantId) {
        await tenantContextManager.clearContext()
      }

      return response
    } catch (error) {
      // Clear context on error
      try {
        await tenantContextManager.clearContext()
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
export function withoutTenantContext(
  handler: (request: NextRequest, params?: any) => Promise<NextResponse> | NextResponse
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return async (request: NextRequest, params?: any): Promise<NextResponse> => {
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
 */
export function withSystemAdminContext(
  handler: ApiHandler
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return withTenantContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin']
  })
}

/**
 * Wrapper for manager/admin routes
 */
export function withManagerContext(
  handler: ApiHandler
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return withTenantContext(handler, {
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
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return withTenantContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin', 'support_manager', 'support_agent']
  })
}
