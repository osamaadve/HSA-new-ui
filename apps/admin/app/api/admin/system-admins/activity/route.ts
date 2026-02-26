// =====================================================
// SYSTEM ADMIN ACTIVITY LOG API (Global)
// =====================================================
// Endpoints for viewing all admin activity logs
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/system-admins/activity
 * Get all system admin activity logs
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const GET = withSuperAdminContext(async (request, _context) => {
  try {
    const supabase = createSupabaseAdminClient()

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const adminId = searchParams.get('admin_id') || undefined
    const action = searchParams.get('action') || undefined
    const fromDate = searchParams.get('from_date') || undefined
    const toDate = searchParams.get('to_date') || undefined
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)

    // Get activity log
    const { data: activities, error } = await supabase
      .rpc('get_admin_activity_log', {
        admin_id_param: adminId || null,
        action_filter: action || null,
        from_date_param: fromDate || null,
        to_date_param: toDate || null,
        limit_param: Math.min(limit, 100), // Cap at 100 for performance
        offset_param: offset
      })
      .returns<Array<{
        id: string
        admin_id: string
        admin_name: string
        admin_email: string
        action: string
        resource_type: string | null
        resource_id: string | null
        details: Record<string, unknown>
        ip_address: string | null
        success: boolean
        error_message: string | null
        created_at: string
      }>>()

    if (error) {
      console.error('Error fetching activity log:', error)
      return errorResponse(error, 500)
    }

    // Get total count for pagination
    const { data: totalCount, error: countError } = await supabase
      .rpc('get_admin_activity_count', {
        admin_id_param: adminId || null,
        action_filter: action || null,
        from_date_param: fromDate || null,
        to_date_param: toDate || null
      })

    if (countError) {
      console.error('Error fetching activity count:', countError)
    }

    return NextResponse.json({
      success: true,
      data: activities || [],
      pagination: {
        total: totalCount || 0,
        limit,
        offset,
        hasMore: (offset + limit) < (totalCount || 0)
      }
    })

  } catch (error) {
    console.error('Get activity log error:', error)
    return errorResponse(error, 500)
  }
})
