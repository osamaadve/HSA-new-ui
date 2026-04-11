import { NextRequest, NextResponse } from 'next/server'
import { withPermissionCheck, logAdminActivity } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schemas
const assignTenantsSchema = z.object({
  tenant_ids: z.array(z.string().uuid()).min(1, 'At least one tenant ID is required'),
  notes: z.string().max(500).optional(),
})

const unassignTenantsSchema = z.object({
  tenant_ids: z.array(z.string().uuid()).min(1, 'At least one tenant ID is required'),
})

/**
 * GET /api/admin/system-admins/[id]/tenants
 * Get tenants assigned to a specific system admin
 * Requires: system_admins.view permission
 */
export const GET = withPermissionCheck(
  'system_admins.view',
  async (request: NextRequest, { supabase }) => {
    try {
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantsIdx = pathParts.indexOf('tenants')
      const adminId = pathParts[tenantsIdx - 1]

      if (!adminId) {
        return NextResponse.json(
          { error: 'Admin ID is required' },
          { status: 400 }
        )
      }

      const { data: result, error } = await supabase.rpc('get_admin_tenant_assignments', {
        admin_id_param: adminId,
      })

      if (error) {
        console.error('Error fetching admin tenant assignments:', error)
        return NextResponse.json(
          { error: 'Failed to fetch tenant assignments' },
          { status: 500 }
        )
      }

      return NextResponse.json(result)
    } catch (error) {
      console.error('Admin tenant assignments GET error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  }
)

/**
 * POST /api/admin/system-admins/[id]/tenants
 * Assign tenants to a system admin
 * Requires: system_admins.manage_tenant_assignments permission
 */
export const POST = withPermissionCheck(
  'system_admins.manage_tenant_assignments',
  async (request: NextRequest, { admin, supabase }) => {
    try {
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantsIdx = pathParts.indexOf('tenants')
      const targetAdminId = pathParts[tenantsIdx - 1]

      if (!targetAdminId) {
        return NextResponse.json(
          { error: 'Admin ID is required' },
          { status: 400 }
        )
      }

      const body = await request.json()
      const validated = assignTenantsSchema.parse(body)

      const { data: result, error } = await supabase.rpc('assign_tenants_to_admin', {
        admin_id_param: targetAdminId,
        tenant_ids_param: validated.tenant_ids,
        assigned_by_param: admin.id,
      })

      if (error) {
        console.error('Error assigning tenants:', error)
        return NextResponse.json(
          { error: 'Failed to assign tenants' },
          { status: 500 }
        )
      }

      if (!result?.success) {
        return NextResponse.json(
          { error: result?.message || 'Failed to assign tenants' },
          { status: 400 }
        )
      }

      // Log activity
      await logAdminActivity(supabase, admin.id, 'TENANTS_ASSIGNED', {
        resourceType: 'system_admin',
        resourceId: targetAdminId,
        details: {
          tenant_ids: validated.tenant_ids,
          assigned_count: result.assigned_count,
          skipped_count: result.skipped_count,
          notes: validated.notes,
        },
        success: true,
      })

      return NextResponse.json(result, { status: 201 })
    } catch (error) {
      console.error('Assign tenants POST error:', error)

      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation failed', details: error.errors },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  }
)

/**
 * DELETE /api/admin/system-admins/[id]/tenants
 * Unassign tenants from a system admin
 * Requires: system_admins.manage_tenant_assignments permission
 */
export const DELETE = withPermissionCheck(
  'system_admins.manage_tenant_assignments',
  async (request: NextRequest, { admin, supabase }) => {
    try {
      const pathParts = request.nextUrl.pathname.split('/')
      const tenantsIdx = pathParts.indexOf('tenants')
      const targetAdminId = pathParts[tenantsIdx - 1]

      if (!targetAdminId) {
        return NextResponse.json(
          { error: 'Admin ID is required' },
          { status: 400 }
        )
      }

      const body = await request.json()
      const validated = unassignTenantsSchema.parse(body)

      const { data: result, error } = await supabase.rpc('unassign_tenants_from_admin', {
        admin_id_param: targetAdminId,
        tenant_ids_param: validated.tenant_ids,
      })

      if (error) {
        console.error('Error unassigning tenants:', error)
        return NextResponse.json(
          { error: 'Failed to unassign tenants' },
          { status: 500 }
        )
      }

      // Log activity
      await logAdminActivity(supabase, admin.id, 'TENANTS_UNASSIGNED', {
        resourceType: 'system_admin',
        resourceId: targetAdminId,
        details: {
          tenant_ids: validated.tenant_ids,
          removed_count: result?.removed_count,
        },
        success: true,
      })

      return NextResponse.json(result)
    } catch (error) {
      console.error('Unassign tenants DELETE error:', error)

      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Validation failed', details: error.errors },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  }
)
