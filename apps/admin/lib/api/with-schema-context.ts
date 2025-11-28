/**
 * API Route Wrapper with Automatic Schema Context
 * 
 * Wraps API route handlers to automatically set and clear schema-based tenant context.
 * Compatible with Phase 1 (RLS) and Phase 2 (schema isolation).
 */

import { NextRequest, NextResponse } from 'next/server'
import { schemaContextManager } from '@/lib/context/schema-context-manager'
import { ContextNotSetError } from '@/lib/context/schema-context-types'

export type ApiHandler = (
  request: NextRequest,
  context: {
    tenantId: string
    schemaName: string
    userId?: string
    userRole?: string
  },
  params?: any  // Third parameter for Next.js dynamic routes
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
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  const {
    requireContext = true,
    validate = true,
    allowedRoles
  } = options

  return async (request: NextRequest, params?: any): Promise<NextResponse> => {
    try {
      // Extract context from headers (set by middleware)
      const { tenantId, schemaName, userId, userRole } = getContextFromHeaders(request)

      // Check if context is required
      if (requireContext && (!tenantId || !schemaName)) {
        return NextResponse.json(
          {
            error: 'Tenant context not set',
            message: 'This endpoint requires tenant context. Please ensure you are authenticated and accessing from a tenant subdomain.'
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

      // Set schema context if tenant ID and schema are present
      if (tenantId && schemaName) {
        await schemaContextManager.setSchemaContext({
          tenantId,
          schemaName,
          userId: userId || undefined,
          userRole: userRole as any,
          validate
        })
      }

      // Execute handler
      const response = await handler(
        request,
        {
          tenantId: tenantId!,
          schemaName: schemaName!,
          userId: userId || undefined,
          userRole: userRole || undefined
        },
        params  // Pass params as 3rd argument for Next.js dynamic routes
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
  return withSchemaContext(handler, {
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
): (request: NextRequest, params?: any) => Promise<NextResponse> {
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
): (request: NextRequest, params?: any) => Promise<NextResponse> {
  return withSchemaContext(handler, {
    requireContext: true,
    validate: true,
    allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer']
  })
}
