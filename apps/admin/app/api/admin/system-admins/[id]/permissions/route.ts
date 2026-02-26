// =====================================================
// SYSTEM ADMIN PERMISSIONS API
// =====================================================
// Endpoints for managing system admin permissions
// Protected: Requires super_admin role
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'
import type { AdminPermissions } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins/[id]/permissions
 * Get system admin permissions
 */
export const GET = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id

    if (!adminId) {
      return NextResponse.json(
        { error: 'Admin ID is required' },
        { status: 400 }
      )
    }

    // Get admin permissions
    const { data, error } = await supabase
      .rpc('get_admin_permissions', {
        admin_id_param: adminId
      })
      .single<{
        admin_id: string
        admin_level: string
        permissions: AdminPermissions
        can_create_tenants: boolean
        can_delete_tenants: boolean
        can_manage_billing: boolean
        can_access_all_data: boolean
      }>()

    if (error) {
      console.error('Error fetching admin permissions:', error)
      return errorResponse(error, 500)
    }

    if (!data) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        admin_id: data.admin_id,
        admin_level: data.admin_level,
        permissions: data.permissions,
        can_create_tenants: data.can_create_tenants,
        can_delete_tenants: data.can_delete_tenants,
        can_manage_billing: data.can_manage_billing,
        can_access_all_data: data.can_access_all_data
      }
    })

  } catch (error) {
    console.error('Get admin permissions error:', error)
    return errorResponse(error, 500)
  }
})

/**
 * PATCH /api/admin/system-admins/[id]/permissions
 * Update system admin permissions
 */
export const PATCH = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id

    if (!adminId) {
      return NextResponse.json(
        { error: 'Admin ID is required' },
        { status: 400 }
      )
    }

    const body: { permissions: Partial<AdminPermissions> } = await request.json()

    if (!body.permissions || typeof body.permissions !== 'object') {
      return NextResponse.json(
        { error: 'Permissions object is required' },
        { status: 400 }
      )
    }

    // Get current permissions to merge with updates
    const { data: currentAdmin, error: fetchError } = await supabase
      .from('system_admins')
      .select('permissions')
      .eq('id', adminId)
      .is('deleted_at', null)
      .single()

    if (fetchError || !currentAdmin) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    // Merge current permissions with updates
    const mergedPermissions = {
      ...currentAdmin.permissions,
      ...body.permissions
    }

    // Call database function
    const { data, error } = await supabase
      .rpc('update_admin_permissions', {
        admin_id_param: adminId,
        permissions_param: mergedPermissions,
        updated_by_param: context.userId
      })
      .single()

    if (error) {
      console.error('Error updating admin permissions:', error)
      return errorResponse(error, 500)
    }

    const result = data as { success: boolean; message: string }

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      data: {
        permissions: mergedPermissions
      }
    })

  } catch (error) {
    console.error('Update admin permissions error:', error)
    return errorResponse(error, 500)
  }
})
