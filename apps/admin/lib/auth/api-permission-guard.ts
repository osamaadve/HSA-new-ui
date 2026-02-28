// =====================================================
// API PERMISSION GUARD MIDDLEWARE
// =====================================================
// Middleware for protecting API routes with admin permissions
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import type { AdminPermissions, SystemAdmin } from '@/lib/types/system-admin'
import type { SupabaseClient } from '@supabase/supabase-js'

type PermissionKey = keyof AdminPermissions

export interface AdminContextData {
  id: string
  auth_user_id: string
  full_name: string
  email: string
  admin_level: string
  permissions: AdminPermissions
  can_access_all_data: boolean
}

export interface PermissionContext {
  admin: AdminContextData
  supabase: SupabaseClient
}

// RouteHandler accepts any second parameter to be compatible with:
// 1. Direct handler receiving PermissionContext
// 2. Wrapped handlers (e.g., from withSystemAdminContext) receiving params
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RouteHandler = (req: NextRequest, context?: any) => Promise<NextResponse>

interface PermissionCheckOptions {
  /** Require ALL permissions (default: ANY) */
  requireAll?: boolean
  /** Log access attempts */
  logAccess?: boolean
}

/**
 * Wrap API route handlers with permission checking
 * 
 * This wrapper handles two use cases:
 * 1. Direct handlers: receive { admin, supabase } context for DB operations
 * 2. Wrapped handlers (e.g., withSystemAdminContext): receive route params via spread
 * 
 * In Next.js 15, route params are passed as { params: Promise<{id: string}> }.
 * These are spread into the context so wrapped handlers can resolve them.
 * 
 * @example
 * // Direct handler - receives { admin, supabase }
 * export const GET = withPermissionCheck('tenants.view', async (req, { admin, supabase }) => {
 *   const { data } = await supabase.from('tenants').select('*')
 *   return NextResponse.json({ success: true, data })
 * })
 * 
 * @example
 * // Wrapped handler - route params are passed through to inner wrapper
 * export const GET = withPermissionCheck(
 *   'tenant_settings.teams',
 *   withSystemAdminContext(async (req, context, routeParams) => {
 *     const tenantId = getRouteId(routeParams) // extracts params.id
 *     // ...
 *   })
 * )
 */
export function withPermissionCheck(
  permission: PermissionKey | PermissionKey[],
  handler: RouteHandler,
  options?: PermissionCheckOptions
) {
  // Accept both request and route params (Next.js 15 passes params as second argument)
  return async (req: NextRequest, routeParams?: Record<string, unknown>): Promise<NextResponse> => {
    try {
      // Create Supabase client
      // Note: cookies() is sync in Next.js 14, but types expect async - using type assertion
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const supabase = createRouteHandlerClient({ cookies } as any)
      
      // Get current user
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      
      if (authError || !user) {
        return NextResponse.json(
          { success: false, message: 'Unauthorized', code: 'UNAUTHORIZED' },
          { status: 401 }
        )
      }

      // Get admin details with permissions
      const { data: adminData, error: adminError } = await supabase
        .from('system_admins')
        .select('id, auth_user_id, full_name, email, admin_level, permissions, can_access_all_data')
        .eq('auth_user_id', user.id)
        .eq('is_active', true)
        .is('deleted_at', null)
        .single()

      if (adminError || !adminData) {
        return NextResponse.json(
          { success: false, message: 'Not a system admin', code: 'NOT_ADMIN' },
          { status: 403 }
        )
      }

      // Cast to proper type
      const admin = adminData as AdminContextData

      // Check permissions
      const permissions = Array.isArray(permission) ? permission : [permission]
      const requireAll = options?.requireAll ?? false

      // Super admin with can_access_all_data bypasses checks
      const isSuperWithFullAccess = 
        admin.admin_level === 'super_admin' && admin.can_access_all_data

      if (!isSuperWithFullAccess) {
        const adminPerms = admin.permissions
        const hasPermission = requireAll
          ? permissions.every(p => adminPerms[p] === true)
          : permissions.some(p => adminPerms[p] === true)

        if (!hasPermission) {
          // Log denied access attempt if enabled
          if (options?.logAccess) {
            try {
              await logAdminActivity(supabase, admin.id, 'ACCESS_DENIED', {
                details: {
                  required_permissions: permissions,
                  path: req.nextUrl.pathname,
                  method: req.method,
                },
                success: false,
                errorMessage: 'Permission denied',
              })
            } catch (logError) {
              console.error('Failed to log access denial:', logError)
            }
          }

          return NextResponse.json(
            { 
              success: false, 
              message: 'Permission denied',
              code: 'PERMISSION_DENIED',
              required: permissions,
            },
            { status: 403 }
          )
        }
      }

      // Call the actual handler with context
      // Pass both admin/supabase (for direct handlers) AND route params (for wrapped handlers)
      // The routeParams are spread so wrapped handlers like withSystemAdminContext receive them
      return handler(req, { 
        admin, 
        supabase,
        // Include route params for Next.js dynamic routes
        ...routeParams
      })

    } catch (error) {
      console.error('Permission check error:', error)
      return NextResponse.json(
        { success: false, message: 'Internal server error', code: 'INTERNAL_ERROR' },
        { status: 500 }
      )
    }
  }
}

/**
 * Check permission without wrapping handler (for use inside handlers)
 */
export async function checkAdminPermission(
  supabase: SupabaseClient,
  userId: string,
  permission: PermissionKey | PermissionKey[],
  options?: { requireAll?: boolean }
): Promise<{ allowed: boolean; admin: SystemAdmin | null; error?: string }> {
  try {
    // Get admin details
    const { data, error } = await supabase
      .from('system_admins')
      .select('*')
      .eq('auth_user_id', userId)
      .eq('is_active', true)
      .is('deleted_at', null)
      .single()

    if (error || !data) {
      return { allowed: false, admin: null, error: 'Not a system admin' }
    }

    const admin = data as SystemAdmin
    const permissions = Array.isArray(permission) ? permission : [permission]
    const requireAll = options?.requireAll ?? false

    // Super admin with can_access_all_data bypasses checks
    if (admin.admin_level === 'super_admin' && admin.can_access_all_data) {
      return { allowed: true, admin }
    }

    const adminPerms = admin.permissions as AdminPermissions
    const hasPermission = requireAll
      ? permissions.every(p => adminPerms[p] === true)
      : permissions.some(p => adminPerms[p] === true)

    return { 
      allowed: hasPermission, 
      admin,
      error: hasPermission ? undefined : 'Permission denied'
    }
  } catch (err) {
    console.error('Permission check error:', err)
    return { allowed: false, admin: null, error: 'Failed to check permission' }
  }
}

/**
 * Log admin activity helper
 */
export async function logAdminActivity(
  supabase: SupabaseClient,
  adminId: string,
  action: string,
  details: {
    resourceType?: string
    resourceId?: string
    details?: Record<string, unknown>
    success?: boolean
    errorMessage?: string
    ipAddress?: string
    userAgent?: string
  }
) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).rpc('log_admin_activity', {
      admin_id_param: adminId,
      action_param: action,
      resource_type_param: details.resourceType || null,
      resource_id_param: details.resourceId || null,
      details_param: details.details || {},
      ip_address_param: details.ipAddress || null,
      user_agent_param: details.userAgent || null,
      success_param: details.success ?? true,
      error_message_param: details.errorMessage || null,
    })
  } catch (err) {
    console.error('Failed to log admin activity:', err)
  }
}
