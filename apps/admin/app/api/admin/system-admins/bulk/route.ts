// =====================================================
// SYSTEM ADMIN BULK OPERATIONS API
// =====================================================
// Endpoints for bulk operations on system administrators
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

interface BulkOperationRequest {
  admin_ids: string[]
  action: 'activate' | 'suspend' | 'delete'
}

/**
 * POST /api/admin/system-admins/bulk
 * Perform bulk operations on multiple system admins
 */
export const POST = withSuperAdminContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()
    const body: BulkOperationRequest = await request.json()

    // Validate request
    if (!body.admin_ids || !Array.isArray(body.admin_ids) || body.admin_ids.length === 0) {
      return NextResponse.json(
        { error: 'admin_ids array is required and must not be empty' },
        { status: 400 }
      )
    }

    if (!['activate', 'suspend', 'delete'].includes(body.action)) {
      return NextResponse.json(
        { error: 'Invalid action. Must be: activate, suspend, or delete' },
        { status: 400 }
      )
    }

    // Prevent self-action
    if (body.admin_ids.includes(context.adminId)) {
      return NextResponse.json(
        { error: 'Cannot perform bulk action on your own account' },
        { status: 400 }
      )
    }

    // Limit bulk operations to prevent abuse
    if (body.admin_ids.length > 50) {
      return NextResponse.json(
        { error: 'Cannot process more than 50 admins at once' },
        { status: 400 }
      )
    }

    // Handle activate/suspend using bulk RPC function
    if (body.action === 'activate' || body.action === 'suspend') {
      const isActive = body.action === 'activate'
      const status = isActive ? 'active' : 'suspended'

      const { data: bulkResult, error: bulkError } = await supabase
        .rpc('bulk_update_admin_status', {
          admin_ids_param: body.admin_ids,
          is_active_param: isActive,
          status_param: status,
          updated_by_param: context.userId
        })
        .single()

      if (bulkError) {
        console.error('Bulk update error:', bulkError)
        return NextResponse.json(
          { error: 'Failed to perform bulk operation', details: bulkError.message },
          { status: 500 }
        )
      }

      const result = bulkResult as {
        success: boolean
        message: string
        updated_count: number
        failed_count: number
        results: { id: string; success: boolean; message: string }[]
      }

      return NextResponse.json({
        success: result.success,
        message: result.message,
        results: result.results,
        summary: {
          total: body.admin_ids.length,
          successful: result.updated_count,
          failed: result.failed_count
        }
      })
    }

    // Handle delete - must be done individually as it involves auth cleanup
    const results: { id: string; success: boolean; message: string }[] = []
    let successCount = 0
    let failCount = 0

    for (const adminId of body.admin_ids) {
      try {
        const { data: deleteData, error: deleteError } = await supabase
          .rpc('revoke_system_admin', {
            admin_id_param: adminId,
            revoked_by_param: context.userId
          })
          .single()

        if (deleteError) {
          results.push({ id: adminId, success: false, message: deleteError.message })
          failCount++
        } else {
          const result = deleteData as { success: boolean; message: string }
          results.push({ id: adminId, ...result })
          if (result.success) successCount++
          else failCount++
        }
      } catch (err) {
        results.push({
          id: adminId,
          success: false,
          message: err instanceof Error ? err.message : 'Unknown error'
        })
        failCount++
      }
    }

    // Log the bulk delete activity
    await supabase.rpc('log_admin_activity', {
      admin_id_param: context.adminId,
      action_param: 'BULK_DELETE',
      resource_type_param: 'system_admins',
      resource_id_param: null,
      details_param: {
        action: body.action,
        total_count: body.admin_ids.length,
        success_count: successCount,
        fail_count: failCount,
        admin_ids: body.admin_ids
      },
      success_param: failCount === 0
    })

    return NextResponse.json({
      success: failCount === 0,
      message: `Processed ${body.admin_ids.length} admins: ${successCount} successful, ${failCount} failed`,
      results,
      summary: {
        total: body.admin_ids.length,
        successful: successCount,
        failed: failCount
      }
    })

  } catch (error) {
    console.error('Bulk operation error:', error)
    return errorResponse(error, 500)
  }
})
