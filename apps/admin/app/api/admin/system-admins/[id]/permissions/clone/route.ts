// =====================================================
// CLONE ADMIN PERMISSIONS API
// =====================================================
// Endpoint for cloning permissions from one admin to another
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

interface ClonePermissionsRequest {
  target_admin_id: string
}

/**
 * POST /api/admin/system-admins/[id]/permissions/clone
 * Clone permissions from source admin (id) to target admin
 */
export const POST = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const sourceAdminId = routeParams?.params?.id || routeParams?.id

    if (!sourceAdminId) {
      return NextResponse.json(
        { error: 'Source admin ID is required' },
        { status: 400 }
      )
    }

    const body: ClonePermissionsRequest = await request.json()

    if (!body.target_admin_id) {
      return NextResponse.json(
        { error: 'target_admin_id is required' },
        { status: 400 }
      )
    }

    // Clone permissions using the RPC function
    const { data: result, error } = await supabase
      .rpc('clone_admin_permissions', {
        source_admin_id_param: sourceAdminId,
        target_admin_id_param: body.target_admin_id,
        cloned_by_param: context.userId
      })
      .single()

    if (error) {
      console.error('Error cloning permissions:', error)
      return errorResponse(error, 500)
    }

    const cloneResult = result as { success: boolean; message: string }

    if (!cloneResult.success) {
      return NextResponse.json(
        { error: cloneResult.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: cloneResult.message
    })

  } catch (error) {
    console.error('Clone permissions error:', error)
    return errorResponse(error, 500)
  }
})
