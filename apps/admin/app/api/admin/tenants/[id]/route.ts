import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for tenant updates
const updateTenantSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  status: z.enum(['active', 'suspended', 'archived']).optional(),
  subscription_tier: z.enum(['starter', 'professional', 'enterprise']).optional(),
  settings: z.record(z.unknown()).optional(),
  features: z.record(z.unknown()).optional(),
})

/**
 * GET /api/admin/tenants/[id]
 * Get detailed information about a specific tenant (system admin only)
 * Requires: tenants.view permission
 */
export const GET = withPermissionCheck(
  'tenants.view',
  async (request, { admin, supabase }) => {
    try {
      // Extract tenant ID from URL path
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantId = pathParts[pathParts.length - 1]

      if (!tenantId) {
        return NextResponse.json(
          { error: 'Tenant ID is required' },
          { status: 400 }
        )
      }

      // Use database function for tenant retrieval
      const { data: result, error } = await supabase.rpc('get_tenant_by_id', {
        tenant_id_param: tenantId,
        requesting_user_id: admin.auth_user_id
      })

      if (error) {
        console.error('Error fetching tenant:', error)
        return NextResponse.json(
          { error: 'Failed to fetch tenant' },
          { status: 500 }
        )
      }

      if (!result.success) {
        return NextResponse.json(
          { error: result.error || 'Tenant not found' },
          { status: 404 }
        )
      }

      // Get pending invitations count using database function
      const { data: invitationCount } = await supabase.rpc('get_pending_invitations_count', {
        tenant_id_param: tenantId
      })

      return NextResponse.json({
        tenant: {
          ...result.tenant,
          pendingInvitations: invitationCount || 0
        }
      })

    } catch (error) {
      console.error('Tenant fetch error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * PATCH /api/admin/tenants/[id]
 * Update tenant information (system admin only)
 * Requires: tenants.edit permission
 */
export const PATCH = withPermissionCheck(
  'tenants.edit',
  async (request, { admin, supabase }) => {
    try {
      // Extract tenant ID from URL path
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantId = pathParts[pathParts.length - 1]

      if (!tenantId) {
        return NextResponse.json(
          { error: 'Tenant ID is required' },
          { status: 400 }
        )
      }

      // Parse and validate request body
      const body = await request.json()
      const validatedData = updateTenantSchema.parse(body)

      // Use database function for tenant update (includes validation and audit logging)
      const { data: result, error } = await supabase.rpc('update_tenant', {
        tenant_id_param: tenantId,
        name_param: validatedData.name || null,
        status_param: validatedData.status || null,
        subscription_tier_param: validatedData.subscription_tier || null,
        settings_param: validatedData.settings || null,
        requesting_user_id: admin.auth_user_id
      })

      if (error) {
        console.error('Error updating tenant:', error)
        return NextResponse.json(
          { error: 'Failed to update tenant' },
          { status: 500 }
        )
      }

      if (!result.success) {
        return NextResponse.json(
          { error: result.error || 'Failed to update tenant' },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        message: result.message,
        tenant: result.tenant
      })

    } catch (error) {
      console.error('Tenant update error:', error)
      
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { 
            error: 'Validation failed',
            details: error.errors
          },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Failed to update tenant' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * DELETE /api/admin/tenants/[id]
 * Soft delete a tenant (system admin only)
 * This sets the tenant status to 'deleted' with safety checks
 * Requires: tenants.delete permission
 */
export const DELETE = withPermissionCheck(
  'tenants.delete',
  async (request, { admin, supabase }) => {
    try {
      // Extract tenant ID from URL path
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantId = pathParts[pathParts.length - 1]

      if (!tenantId) {
        return NextResponse.json(
          { error: 'Tenant ID is required' },
          { status: 400 }
        )
      }

      // Check for force delete flag
      const { searchParams } = new URL(request.url)
      const forceDelete = searchParams.get('force') === 'true'

      // Use database function for tenant deletion (includes safety checks and audit logging)
      const { data: result, error } = await supabase.rpc('delete_tenant', {
        tenant_id_param: tenantId,
        force_delete: forceDelete,
        requesting_user_id: admin.auth_user_id
      })

      if (error) {
        console.error('Error deleting tenant:', error)
        return NextResponse.json(
          { error: 'Failed to delete tenant' },
          { status: 500 }
        )
      }

      if (!result.success) {
        // Check if it's an active tenant error
        if (result.error?.includes('active tenant')) {
          return NextResponse.json(
            { 
              error: result.error,
              hint: 'Use ?force=true to override, or suspend the tenant first'
            },
            { status: 400 }
          )
        }
        
        return NextResponse.json(
          { error: result.error || 'Failed to delete tenant' },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        message: result.message,
        details: result.details
      })

    } catch (error) {
      console.error('Tenant deletion error:', error)
      return NextResponse.json(
        { error: 'Failed to delete tenant' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
