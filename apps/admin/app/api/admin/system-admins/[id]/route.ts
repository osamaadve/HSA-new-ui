// =====================================================
// SYSTEM ADMIN INDIVIDUAL MANAGEMENT API
// =====================================================
// Endpoints for managing individual system administrators
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'
import type { UpdateSystemAdminRequest } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins/[id]
 * Get system admin details
 */
export const GET = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id
    
    // Context already validates super admin access
    // Get admin details
    const { data: admin, error } = await supabase
      .from('system_admins')
      .select('*')
      .eq('id', adminId)
      .is('deleted_at', null)
      .single()

    if (error || !admin) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: admin
    })

  } catch (error) {
    console.error('Get system admin error:', error)
    return errorResponse(error, 500)
  }
})

/**
 * PATCH /api/admin/system-admins/[id]
 * Update system admin
 */
export const PATCH = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id
    
    // Context already validates super admin access
    const body: UpdateSystemAdminRequest = await request.json()

    // Call database function
    const { data, error } = await supabase
      .rpc('update_system_admin', {
        admin_id_param: adminId,
        full_name_param: body.full_name || null,
        admin_level_param: body.admin_level || null,
        permissions_param: body.permissions ? JSON.stringify(body.permissions) : null,
        is_active_param: body.is_active ?? null,
        status_param: body.status || null,
        updated_by_param: context.userId
      })
      .single()

    if (error || !data) {
      console.error('Error updating system admin:', error)
      return errorResponse(error, 500)
    }

    const result = data as { success: boolean; message: string }

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      )
    }

    // Log the activity
    await supabase.rpc('log_admin_activity', {
      admin_id_param: context.adminId,
      action_param: 'SYSTEM_ADMIN_UPDATED',
      resource_type_param: 'system_admins',
      resource_id_param: adminId,
      details_param: {
        updated_fields: Object.keys(body).filter(k => body[k as keyof UpdateSystemAdminRequest] !== undefined)
      },
      success_param: true
    })

    return NextResponse.json({
      success: true,
      message: result.message
    })

  } catch (error) {
    console.error('Update system admin error:', error)
    return errorResponse(error, 500)
  }
})

/**
 * DELETE /api/admin/system-admins/[id]
 * Revoke system admin access (soft delete)
 */
export const DELETE = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id
    
    // Context already validates super admin access
    // Prevent self-deletion
    if (context.adminId === adminId) {
      return NextResponse.json(
        { error: 'Cannot revoke your own admin access' },
        { status: 400 }
      )
    }

    // Call database function
    const { data, error } = await supabase
      .rpc('revoke_system_admin', {
        admin_id_param: adminId,
        revoked_by_param: context.userId
      })
      .single()

    if (error || !data) {
      console.error('Error revoking system admin:', error)
      return errorResponse(error, 500)
    }

    const result = data as { success: boolean; message: string }

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      )
    }

    // Log the activity
    await supabase.rpc('log_admin_activity', {
      admin_id_param: context.adminId,
      action_param: 'SYSTEM_ADMIN_REVOKED',
      resource_type_param: 'system_admins',
      resource_id_param: adminId,
      details_param: { revoked_admin_id: adminId },
      success_param: true
    })

    return NextResponse.json({
      success: true,
      message: result.message
    })

  } catch (error) {
    console.error('Revoke system admin error:', error)
    return errorResponse(error, 500)
  }
})
